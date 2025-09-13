const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Alert = require('../models/Alert');
const User = require('../models/User');
const { authenticateToken, authorizeRole } = require('../middleware/auth');
const { sendAlert } = require('../services/notificationService');

const router = express.Router();

// @route   POST /api/alerts
// @desc    Create a new alert (Government only)
// @access  Private (Government only)
router.post('/', [
  authenticateToken,
  authorizeRole('government', 'admin'),
  body('title').trim().isLength({ min: 5, max: 100 }).withMessage('Title must be 5-100 characters'),
  body('message').trim().isLength({ min: 10, max: 500 }).withMessage('Message must be 10-500 characters'),
  body('type').isIn(['emergency', 'warning', 'advisory', 'information', 'evacuation', 'all-clear']).withMessage('Invalid alert type'),
  body('severity').isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid severity level'),
  body('category').isIn(['flood', 'cyclone', 'tsunami', 'earthquake', 'fire', 'landslide', 'storm', 'drought', 'general']).withMessage('Invalid category'),
  body('targetArea.type').isIn(['Point', 'Polygon', 'Circle']).withMessage('Invalid target area type'),
  body('targetArea.coordinates').notEmpty().withMessage('Target area coordinates are required'),
  body('recipients.allUsers').optional().isBoolean(),
  body('delivery.channels').isArray({ min: 1 }).withMessage('At least one delivery channel is required'),
  body('delivery.scheduledFor').optional().isISO8601().withMessage('Invalid scheduled date'),
  body('delivery.expiresAt').optional().isISO8601().withMessage('Invalid expiry date')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const {
      title,
      message,
      type,
      severity,
      category,
      targetArea,
      recipients,
      delivery,
      media = [],
      actions = [],
      relatedReports = [],
      tags = []
    } = req.body;

    // Create alert
    const alert = new Alert({
      title,
      message,
      type,
      severity,
      category,
      createdBy: req.user._id,
      targetArea,
      recipients: {
        allUsers: recipients.allUsers || false,
        specificUsers: recipients.specificUsers || [],
        userRoles: recipients.userRoles || ['citizen'],
        locationBased: recipients.locationBased || { enabled: false }
      },
      delivery: {
        channels: delivery.channels,
        scheduledFor: delivery.scheduledFor ? new Date(delivery.scheduledFor) : undefined,
        expiresAt: delivery.expiresAt ? new Date(delivery.expiresAt) : undefined,
        priority: delivery.priority || 'normal'
      },
      media,
      actions,
      relatedReports,
      tags
    });

    await alert.save();

    // If not scheduled, send immediately
    if (!delivery.scheduledFor) {
      try {
        // Get recipients based on alert configuration
        const recipientQuery = {};
        
        if (alert.recipients.allUsers) {
          // Get all users
        } else if (alert.recipients.specificUsers.length > 0) {
          recipientQuery._id = { $in: alert.recipients.specificUsers };
        } else if (alert.recipients.userRoles.length > 0) {
          recipientQuery.role = { $in: alert.recipients.userRoles };
        }

        // Add location-based filtering if enabled
        if (alert.recipients.locationBased.enabled && alert.targetArea.type === 'Circle') {
          recipientQuery['location.coordinates'] = {
            $near: {
              $geometry: {
                type: 'Point',
                coordinates: alert.targetArea.coordinates
              },
              $maxDistance: alert.recipients.locationBased.radius * 1000
            }
          };
        }

        const users = await User.find(recipientQuery).select('phone email fcmToken');
        
        if (users.length > 0) {
          const results = await sendAlert(users, alert);
          
          // Update alert statistics
          alert.statistics.totalSent = users.length;
          alert.statistics.delivered = results.sms.success + results.push.success + results.email.success;
          alert.statistics.failed = results.sms.failed + results.push.failed + results.email.failed;
          alert.status = 'sent';
          await alert.save();
        }
      } catch (error) {
        console.error('Alert sending failed:', error);
        alert.status = 'failed';
        await alert.save();
      }
    } else {
      alert.status = 'scheduled';
      await alert.save();
    }

    res.status(201).json({
      success: true,
      message: 'Alert created successfully',
      data: { alert }
    });

  } catch (error) {
    console.error('Create alert error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create alert'
    });
  }
});

// @route   GET /api/alerts
// @desc    Get alerts with filters
// @access  Public
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('type').optional().isIn(['emergency', 'warning', 'advisory', 'information', 'evacuation', 'all-clear']),
  query('severity').optional().isIn(['low', 'medium', 'high', 'critical']),
  query('category').optional().isIn(['flood', 'cyclone', 'tsunami', 'earthquake', 'fire', 'landslide', 'storm', 'drought', 'general']),
  query('status').optional().isIn(['draft', 'scheduled', 'sent', 'delivered', 'failed', 'cancelled']),
  query('lat').optional().isFloat({ min: -90, max: 90 }),
  query('lng').optional().isFloat({ min: -180, max: 180 }),
  query('radius').optional().isFloat({ min: 0.1, max: 1000 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const {
      page = 1,
      limit = 20,
      type,
      severity,
      category,
      status,
      lat,
      lng,
      radius = 50
    } = req.query;

    // Build filter object
    const filter = { isActive: true, isPublic: true };

    if (type) filter.type = type;
    if (severity) filter.severity = severity;
    if (category) filter.category = category;
    if (status) filter.status = status;

    // Location-based filtering
    if (lat && lng) {
      filter['targetArea.coordinates'] = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(lng), parseFloat(lat)]
          },
          $maxDistance: parseFloat(radius) * 1000
        }
      };
    }

    // Calculate pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get alerts
    const alerts = await Alert.find(filter)
      .populate('createdBy', 'name role')
      .populate('relatedReports', 'title category severity')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Alert.countDocuments(filter);

    res.json({
      success: true,
      data: {
        alerts,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
          total,
          limit: parseInt(limit)
        }
      }
    });

  } catch (error) {
    console.error('Get alerts error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch alerts'
    });
  }
});

// @route   GET /api/alerts/active
// @desc    Get active alerts for a location
// @access  Public
router.get('/active', [
  query('lat').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude required'),
  query('lng').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude required'),
  query('radius').optional().isFloat({ min: 0.1, max: 1000 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { lat, lng, radius = 50 } = req.query;
    const coordinates = [parseFloat(lng), parseFloat(lat)];

    const alerts = await Alert.findActive().find({
      'targetArea.coordinates': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates
          },
          $maxDistance: parseFloat(radius) * 1000
        }
      }
    })
      .populate('createdBy', 'name role')
      .sort({ severity: -1, createdAt: -1 });

    res.json({
      success: true,
      data: { alerts }
    });

  } catch (error) {
    console.error('Get active alerts error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch active alerts'
    });
  }
});

// @route   GET /api/alerts/:id
// @desc    Get a specific alert
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const alert = await Alert.findById(req.params.id)
      .populate('createdBy', 'name role')
      .populate('relatedReports', 'title category severity');

    if (!alert || !alert.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found'
      });
    }

    res.json({
      success: true,
      data: { alert }
    });

  } catch (error) {
    console.error('Get alert error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch alert'
    });
  }
});

// @route   PUT /api/alerts/:id/status
// @desc    Update alert status
// @access  Private (Government only)
router.put('/:id/status', [
  authenticateToken,
  authorizeRole('government', 'admin'),
  body('status').isIn(['draft', 'scheduled', 'sent', 'delivered', 'failed', 'cancelled']).withMessage('Invalid status')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { status } = req.body;
    const alert = await Alert.findById(req.params.id);

    if (!alert) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found'
      });
    }

    alert.status = status;
    await alert.save();

    res.json({
      success: true,
      message: 'Alert status updated successfully',
      data: { alert }
    });

  } catch (error) {
    console.error('Update alert status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update alert status'
    });
  }
});

// @route   DELETE /api/alerts/:id
// @desc    Delete an alert
// @access  Private (Government only)
router.delete('/:id', [
  authenticateToken,
  authorizeRole('government', 'admin')
], async (req, res) => {
  try {
    const alert = await Alert.findById(req.params.id);

    if (!alert) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found'
      });
    }

    // Soft delete
    alert.isActive = false;
    await alert.save();

    res.json({
      success: true,
      message: 'Alert deleted successfully'
    });

  } catch (error) {
    console.error('Delete alert error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete alert'
    });
  }
});

module.exports = router;
