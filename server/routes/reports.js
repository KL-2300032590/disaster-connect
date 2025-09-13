const express = require('express');
const multer = require('multer');
const { body, validationResult, query } = require('express-validator');
const Report = require('../models/Report');
const User = require('../models/User');
const { authenticateToken, requireVerification, authorizeRole } = require('../middleware/auth');
const { uploadToCloudinary } = require('../services/cloudinaryService');
const { analyzeReportWithAI } = require('../services/aiService');

const router = express.Router();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image and video files are allowed'), false);
    }
  }
});

// @route   POST /api/reports
// @desc    Create a new disaster report
// @access  Private (Citizens only)
router.post('/', [
  authenticateToken,
  requireVerification,
  upload.array('media', 5), // Max 5 files
  body('title').trim().isLength({ min: 5, max: 100 }).withMessage('Title must be 5-100 characters'),
  body('description').trim().isLength({ min: 10, max: 1000 }).withMessage('Description must be 10-1000 characters'),
  body('category').isIn(['flood', 'cyclone', 'tsunami', 'earthquake', 'fire', 'landslide', 'storm', 'drought', 'other']).withMessage('Invalid category'),
  body('severity').isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid severity level'),
  body('location.coordinates').isArray({ min: 2, max: 2 }).withMessage('Coordinates must be [longitude, latitude]'),
  body('location.address').optional().trim().isLength({ max: 200 }),
  body('impact.peopleAffected').optional().isInt({ min: 0 }),
  body('impact.estimatedDamage').optional().isIn(['minimal', 'moderate', 'significant', 'severe']),
  body('tags').optional().isArray()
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
      description,
      category,
      severity,
      location,
      impact = {},
      tags = []
    } = req.body;

    // Upload media files to Cloudinary
    const mediaFiles = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        try {
          const uploadResult = await uploadToCloudinary(file, 'reports');
          mediaFiles.push({
            type: file.mimetype.startsWith('image/') ? 'image' : 'video',
            url: uploadResult.secure_url,
            cloudinaryId: uploadResult.public_id,
            size: file.size,
            ...(file.mimetype.startsWith('video/') && { duration: uploadResult.duration })
          });
        } catch (error) {
          console.error('Media upload error:', error);
          return res.status(500).json({
            success: false,
            message: 'Failed to upload media files'
          });
        }
      }
    }

    // Create report
    const report = new Report({
      reporter: req.user._id,
      title,
      description,
      category,
      severity,
      location: {
        type: 'Point',
        coordinates: location.coordinates,
        address: location.address,
        city: location.city,
        state: location.state,
        country: location.country,
        accuracy: location.accuracy
      },
      media: mediaFiles,
      impact,
      tags
    });

    // Add initial timeline entry
    report.timeline.push({
      status: 'pending',
      updatedBy: req.user._id,
      notes: 'Report created'
    });

    await report.save();

    // Analyze report with AI (async, don't wait)
    analyzeReportWithAI(report._id).catch(error => {
      console.error('AI analysis failed:', error);
    });

    // Update user reputation (small positive for reporting)
    await User.findByIdAndUpdate(req.user._id, {
      $inc: { reputationScore: 1 }
    });

    res.status(201).json({
      success: true,
      message: 'Report submitted successfully',
      data: { report }
    });

  } catch (error) {
    console.error('Create report error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create report'
    });
  }
});

// @route   GET /api/reports
// @desc    Get reports with filters
// @access  Public (with optional auth)
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('category').optional().isIn(['flood', 'cyclone', 'tsunami', 'earthquake', 'fire', 'landslide', 'storm', 'drought', 'other']),
  query('severity').optional().isIn(['low', 'medium', 'high', 'critical']),
  query('status').optional().isIn(['pending', 'verified', 'rejected', 'resolved']),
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
      category,
      severity,
      status,
      lat,
      lng,
      radius = 50
    } = req.query;

    // Build filter object
    const filter = { isActive: true };

    if (category) filter.category = category;
    if (severity) filter.severity = severity;
    if (status) filter.status = status;

    // Location-based filtering
    if (lat && lng) {
      filter.location = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(lng), parseFloat(lat)]
          },
          $maxDistance: parseFloat(radius) * 1000 // Convert km to meters
        }
      };
    }

    // Calculate pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get reports
    const reports = await Report.find(filter)
      .populate('reporter', 'name email reputationScore')
      .populate('validation.verifiedBy', 'name role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Report.countDocuments(filter);

    res.json({
      success: true,
      data: {
        reports,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
          total,
          limit: parseInt(limit)
        }
      }
    });

  } catch (error) {
    console.error('Get reports error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch reports'
    });
  }
});

// @route   GET /api/reports/:id
// @desc    Get a specific report
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const report = await Report.findById(req.params.id)
      .populate('reporter', 'name email reputationScore')
      .populate('validation.verifiedBy', 'name role')
      .populate('validation.communityVotes.voters.user', 'name');

    if (!report || !report.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Report not found'
      });
    }

    res.json({
      success: true,
      data: { report }
    });

  } catch (error) {
    console.error('Get report error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch report'
    });
  }
});

// @route   PUT /api/reports/:id/status
// @desc    Update report status (Government only)
// @access  Private (Government only)
router.put('/:id/status', [
  authenticateToken,
  authorizeRole('government', 'admin'),
  body('status').isIn(['pending', 'verified', 'rejected', 'resolved']).withMessage('Invalid status'),
  body('notes').optional().trim().isLength({ max: 500 })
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

    const { status, notes } = req.body;
    const report = await Report.findById(req.params.id);

    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Report not found'
      });
    }

    await report.updateStatus(status, req.user._id, notes);

    res.json({
      success: true,
      message: 'Report status updated successfully',
      data: { report }
    });

  } catch (error) {
    console.error('Update report status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update report status'
    });
  }
});

// @route   POST /api/reports/:id/vote
// @desc    Vote on a report (Community validation)
// @access  Private (Verified users only)
router.post('/:id/vote', [
  authenticateToken,
  requireVerification,
  body('vote').isIn(['up', 'down']).withMessage('Vote must be up or down')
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

    const { vote } = req.body;
    const report = await Report.findById(req.params.id);

    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Report not found'
      });
    }

    await report.addCommunityVote(req.user._id, vote);

    res.json({
      success: true,
      message: 'Vote recorded successfully',
      data: { report }
    });

  } catch (error) {
    console.error('Vote error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to record vote'
    });
  }
});

// @route   GET /api/reports/user/:userId
// @desc    Get reports by a specific user
// @access  Public
router.get('/user/:userId', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const reports = await Report.find({
      reporter: req.params.userId,
      isActive: true
    })
      .populate('reporter', 'name email reputationScore')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Report.countDocuments({
      reporter: req.params.userId,
      isActive: true
    });

    res.json({
      success: true,
      data: {
        reports,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
          total,
          limit: parseInt(limit)
        }
      }
    });

  } catch (error) {
    console.error('Get user reports error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user reports'
    });
  }
});

// @route   DELETE /api/reports/:id
// @desc    Delete a report (Owner or Admin only)
// @access  Private
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const report = await Report.findById(req.params.id);

    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Report not found'
      });
    }

    // Check if user is owner or admin
    if (report.reporter.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this report'
      });
    }

    // Soft delete
    report.isActive = false;
    await report.save();

    res.json({
      success: true,
      message: 'Report deleted successfully'
    });

  } catch (error) {
    console.error('Delete report error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete report'
    });
  }
});

module.exports = router;
