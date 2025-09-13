const express = require('express');
const { query, validationResult } = require('express-validator');
const Report = require('../models/Report');
const Alert = require('../models/Alert');
const User = require('../models/User');
const { authenticateToken, authorizeRole } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/analytics/dashboard
// @desc    Get dashboard analytics (Government only)
// @access  Private (Government only)
router.get('/dashboard', [
  authenticateToken,
  authorizeRole('government', 'admin'),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601()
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

    const { startDate, endDate } = req.query;
    const dateFilter = {};

    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
      if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    // Get report statistics
    const reportStats = await Report.aggregate([
      { $match: { isActive: true, ...dateFilter } },
      {
        $group: {
          _id: null,
          totalReports: { $sum: 1 },
          verifiedReports: {
            $sum: { $cond: [{ $eq: ['$status', 'verified'] }, 1, 0] }
          },
          pendingReports: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
          },
          rejectedReports: {
            $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] }
          },
          resolvedReports: {
            $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] }
          }
        }
      }
    ]);

    // Get reports by category
    const reportsByCategory = await Report.aggregate([
      { $match: { isActive: true, ...dateFilter } },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          avgUrgency: { $avg: '$aiAnalysis.urgencyScore' }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Get reports by severity
    const reportsBySeverity = await Report.aggregate([
      { $match: { isActive: true, ...dateFilter } },
      {
        $group: {
          _id: '$severity',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Get reports by location (top cities)
    const reportsByLocation = await Report.aggregate([
      { $match: { isActive: true, ...dateFilter } },
      {
        $group: {
          _id: {
            city: '$location.city',
            state: '$location.state'
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    // Get user statistics
    const userStats = await User.aggregate([
      { $match: { isActive: true, ...dateFilter } },
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          avgReputation: { $avg: '$reputationScore' }
        }
      }
    ]);

    // Get alert statistics
    const alertStats = await Alert.aggregate([
      { $match: { isActive: true, ...dateFilter } },
      {
        $group: {
          _id: null,
          totalAlerts: { $sum: 1 },
          sentAlerts: {
            $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] }
          },
          scheduledAlerts: {
            $sum: { $cond: [{ $eq: ['$status', 'scheduled'] }, 1, 0] }
          }
        }
      }
    ]);

    // Get recent activity (last 7 days)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentActivity = await Report.aggregate([
      {
        $match: {
          isActive: true,
          createdAt: { $gte: sevenDaysAgo }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt'
            }
          },
          reports: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const analytics = {
      reports: reportStats[0] || {
        totalReports: 0,
        verifiedReports: 0,
        pendingReports: 0,
        rejectedReports: 0,
        resolvedReports: 0
      },
      reportsByCategory,
      reportsBySeverity,
      reportsByLocation,
      users: userStats,
      alerts: alertStats[0] || {
        totalAlerts: 0,
        sentAlerts: 0,
        scheduledAlerts: 0
      },
      recentActivity
    };

    res.json({
      success: true,
      data: { analytics }
    });

  } catch (error) {
    console.error('Dashboard analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard analytics'
    });
  }
});

// @route   GET /api/analytics/reports
// @desc    Get detailed report analytics
// @access  Private (Government only)
router.get('/reports', [
  authenticateToken,
  authorizeRole('government', 'admin'),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('category').optional().isIn(['flood', 'cyclone', 'tsunami', 'earthquake', 'fire', 'landslide', 'storm', 'drought', 'other']),
  query('severity').optional().isIn(['low', 'medium', 'high', 'critical'])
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

    const { startDate, endDate, category, severity } = req.query;
    const filter = { isActive: true };

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }
    if (category) filter.category = category;
    if (severity) filter.severity = severity;

    // Get verification rate over time
    const verificationRate = await Report.aggregate([
      { $match: filter },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m',
              date: '$createdAt'
            }
          },
          total: { $sum: 1 },
          verified: {
            $sum: { $cond: [{ $eq: ['$status', 'verified'] }, 1, 0] }
          }
        }
      },
      {
        $addFields: {
          verificationRate: {
            $multiply: [
              { $divide: ['$verified', '$total'] },
              100
            ]
          }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Get community validation statistics
    const communityValidation = await Report.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalUpvotes: { $sum: '$validation.communityVotes.upvotes' },
          totalDownvotes: { $sum: '$validation.communityVotes.downvotes' },
          reportsWithVotes: {
            $sum: {
              $cond: [
                { $gt: [{ $add: ['$validation.communityVotes.upvotes', '$validation.communityVotes.downvotes'] }, 0] },
                1,
                0
              ]
            }
          }
        }
      }
    ]);

    // Get AI analysis statistics
    const aiAnalysis = await Report.aggregate([
      { $match: { ...filter, 'aiAnalysis.urgencyScore': { $exists: true } } },
      {
        $group: {
          _id: null,
          avgUrgencyScore: { $avg: '$aiAnalysis.urgencyScore' },
          highUrgencyReports: {
            $sum: { $cond: [{ $gte: ['$aiAnalysis.urgencyScore', 70] }, 1, 0] }
          },
          sentimentBreakdown: {
            $push: '$aiAnalysis.sentiment'
          }
        }
      }
    ]);

    // Get top reporters
    const topReporters = await Report.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$reporter',
          reportCount: { $sum: 1 },
          verifiedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'verified'] }, 1, 0] }
          },
          avgUrgency: { $avg: '$aiAnalysis.urgencyScore' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $project: {
          name: '$user.name',
          email: '$user.email',
          reputationScore: '$user.reputationScore',
          reportCount: 1,
          verifiedCount: 1,
          verificationRate: {
            $multiply: [
              { $divide: ['$verifiedCount', '$reportCount'] },
              100
            ]
          },
          avgUrgency: 1
        }
      },
      { $sort: { reportCount: -1 } },
      { $limit: 10 }
    ]);

    const analytics = {
      verificationRate,
      communityValidation: communityValidation[0] || {
        totalUpvotes: 0,
        totalDownvotes: 0,
        reportsWithVotes: 0
      },
      aiAnalysis: aiAnalysis[0] || {
        avgUrgencyScore: 0,
        highUrgencyReports: 0,
        sentimentBreakdown: []
      },
      topReporters
    };

    res.json({
      success: true,
      data: { analytics }
    });

  } catch (error) {
    console.error('Report analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch report analytics'
    });
  }
});

// @route   GET /api/analytics/geospatial
// @desc    Get geospatial analytics
// @access  Private (Government only)
router.get('/geospatial', [
  authenticateToken,
  authorizeRole('government', 'admin'),
  query('lat').isFloat({ min: -90, max: 90 }),
  query('lng').isFloat({ min: -180, max: 180 }),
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

    // Get reports in the area
    const reports = await Report.find({
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates
          },
          $maxDistance: parseFloat(radius) * 1000
        }
      },
      isActive: true
    }).select('location category severity status createdAt');

    // Get hotspot clusters
    const hotspots = await Report.aggregate([
      {
        $match: {
          location: {
            $near: {
              $geometry: {
                type: 'Point',
                coordinates
              },
              $maxDistance: parseFloat(radius) * 1000
            }
          },
          isActive: true
        }
      },
      {
        $group: {
          _id: {
            lat: { $round: [{ $arrayElemAt: ['$location.coordinates', 1] }, 2] },
            lng: { $round: [{ $arrayElemAt: ['$location.coordinates', 0] }, 2] }
          },
          count: { $sum: 1 },
          categories: { $addToSet: '$category' },
          avgSeverity: { $avg: { $indexOfArray: [['low', 'medium', 'high', 'critical'], '$severity'] } }
        }
      },
      {
        $match: { count: { $gte: 3 } } // Only clusters with 3+ reports
      },
      { $sort: { count: -1 } }
    ]);

    // Get risk assessment by area
    const riskAssessment = await Report.aggregate([
      {
        $match: {
          location: {
            $near: {
              $geometry: {
                type: 'Point',
                coordinates
              },
              $maxDistance: parseFloat(radius) * 1000
            }
          },
          isActive: true,
          'aiAnalysis.urgencyScore': { $exists: true }
        }
      },
      {
        $group: {
          _id: '$category',
          avgUrgency: { $avg: '$aiAnalysis.urgencyScore' },
          highRiskCount: {
            $sum: { $cond: [{ $gte: ['$aiAnalysis.urgencyScore', 70] }, 1, 0] }
          },
          totalCount: { $sum: 1 }
        }
      },
      {
        $addFields: {
          riskLevel: {
            $cond: [
              { $gte: ['$avgUrgency', 70] },
              'high',
              {
                $cond: [
                  { $gte: ['$avgUrgency', 40] },
                  'medium',
                  'low'
                ]
              }
            ]
          }
        }
      }
    ]);

    const analytics = {
      totalReports: reports.length,
      hotspots,
      riskAssessment,
      reports: reports.map(report => ({
        id: report._id,
        location: report.location,
        category: report.category,
        severity: report.severity,
        status: report.status,
        createdAt: report.createdAt
      }))
    };

    res.json({
      success: true,
      data: { analytics }
    });

  } catch (error) {
    console.error('Geospatial analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch geospatial analytics'
    });
  }
});

module.exports = router;
