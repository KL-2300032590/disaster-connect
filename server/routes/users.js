const express = require('express');
const { body, validationResult, query } = require('express-validator');
const User = require('../models/User');
const Report = require('../models/Report');
const { authenticateToken, authorizeRole } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/users
// @desc    Get users with filters (Admin/Government only)
// @access  Private (Admin/Government only)
router.get('/', [
  authenticateToken,
  authorizeRole('government', 'admin'),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('role').optional().isIn(['citizen', 'government', 'admin']),
  query('isVerified').optional().isBoolean(),
  query('isActive').optional().isBoolean()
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
      role,
      isVerified,
      isActive
    } = req.query;

    // Build filter object
    const filter = {};
    if (role) filter.role = role;
    if (isVerified !== undefined) filter.isVerified = isVerified === 'true';
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    // Calculate pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get users
    const users = await User.find(filter)
      .select('-password -verificationCode')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await User.countDocuments(filter);

    res.json({
      success: true,
      data: {
        users,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
          total,
          limit: parseInt(limit)
        }
      }
    });

  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users'
    });
  }
});

// @route   GET /api/users/:id
// @desc    Get a specific user
// @access  Private
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password -verificationCode');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Only allow users to see their own profile or admin/government to see any profile
    if (req.user._id.toString() !== req.params.id && 
        !['admin', 'government'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this profile'
      });
    }

    res.json({
      success: true,
      data: { user }
    });

  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user'
    });
  }
});

// @route   GET /api/users/:id/reports
// @desc    Get reports by a specific user
// @access  Public
router.get('/:id/reports', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['pending', 'verified', 'rejected', 'resolved'])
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

    const { page = 1, limit = 20, status } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Build filter
    const filter = {
      reporter: req.params.id,
      isActive: true
    };
    if (status) filter.status = status;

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
    console.error('Get user reports error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user reports'
    });
  }
});

// @route   GET /api/users/:id/stats
// @desc    Get user statistics
// @access  Private
router.get('/:id/stats', authenticateToken, async (req, res) => {
  try {
    // Only allow users to see their own stats or admin/government to see any stats
    if (req.user._id.toString() !== req.params.id && 
        !['admin', 'government'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this data'
      });
    }

    const userId = req.params.id;

    // Get report statistics
    const reportStats = await Report.aggregate([
      { $match: { reporter: userId, isActive: true } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get total reports
    const totalReports = await Report.countDocuments({
      reporter: userId,
      isActive: true
    });

    // Get verified reports
    const verifiedReports = await Report.countDocuments({
      reporter: userId,
      status: 'verified',
      isActive: true
    });

    // Get community votes received
    const communityVotes = await Report.aggregate([
      { $match: { reporter: userId, isActive: true } },
      {
        $group: {
          _id: null,
          totalUpvotes: { $sum: '$validation.communityVotes.upvotes' },
          totalDownvotes: { $sum: '$validation.communityVotes.downvotes' }
        }
      }
    ]);

    // Get recent activity (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentReports = await Report.countDocuments({
      reporter: userId,
      createdAt: { $gte: thirtyDaysAgo },
      isActive: true
    });

    const stats = {
      totalReports,
      verifiedReports,
      verificationRate: totalReports > 0 ? (verifiedReports / totalReports * 100).toFixed(2) : 0,
      reportStatusBreakdown: reportStats.reduce((acc, stat) => {
        acc[stat._id] = stat.count;
        return acc;
      }, {}),
      communityVotes: communityVotes[0] || { totalUpvotes: 0, totalDownvotes: 0 },
      recentActivity: {
        reportsLast30Days: recentReports
      }
    };

    res.json({
      success: true,
      data: { stats }
    });

  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user statistics'
    });
  }
});

// @route   PUT /api/users/:id/status
// @desc    Update user status (Admin/Government only)
// @access  Private (Admin/Government only)
router.put('/:id/status', [
  authenticateToken,
  authorizeRole('admin', 'government'),
  body('isActive').isBoolean().withMessage('isActive must be a boolean'),
  body('reason').optional().trim().isLength({ max: 200 })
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

    const { isActive, reason } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    user.isActive = isActive;
    if (reason) {
      user.statusChangeReason = reason;
      user.statusChangedBy = req.user._id;
      user.statusChangedAt = new Date();
    }

    await user.save();

    res.json({
      success: true,
      message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
      data: { user: user.getPublicProfile() }
    });

  } catch (error) {
    console.error('Update user status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update user status'
    });
  }
});

// @route   PUT /api/users/:id/reputation
// @desc    Update user reputation score (Admin/Government only)
// @access  Private (Admin/Government only)
router.put('/:id/reputation', [
  authenticateToken,
  authorizeRole('admin', 'government'),
  body('score').isInt({ min: -100, max: 100 }).withMessage('Score must be between -100 and 100'),
  body('reason').optional().trim().isLength({ max: 200 })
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

    const { score, reason } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    await user.updateReputation(score);

    // Log reputation change
    user.reputationHistory = user.reputationHistory || [];
    user.reputationHistory.push({
      score,
      reason,
      changedBy: req.user._id,
      changedAt: new Date()
    });

    await user.save();

    res.json({
      success: true,
      message: 'Reputation score updated successfully',
      data: { user: user.getPublicProfile() }
    });

  } catch (error) {
    console.error('Update reputation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update reputation score'
    });
  }
});

module.exports = router;
