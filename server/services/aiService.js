const axios = require('axios');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

// Analyze report with AI (NLP + Computer Vision)
const analyzeReportWithAI = async (reportId) => {
  try {
    const Report = require('../models/Report');
    const report = await Report.findById(reportId);

    if (!report) {
      throw new Error('Report not found');
    }

    // Prepare data for AI analysis
    const analysisData = {
      text: `${report.title} ${report.description}`,
      category: report.category,
      severity: report.severity,
      media: report.media.map(media => ({
        url: media.url,
        type: media.type
      }))
    };

    // Call AI service
    const response = await axios.post(`${AI_SERVICE_URL}/analyze-report`, analysisData, {
      timeout: 30000 // 30 seconds timeout
    });

    const aiResults = response.data;

    // Update report with AI analysis
    report.aiAnalysis = {
      urgencyScore: aiResults.urgencyScore || 0,
      sentiment: aiResults.sentiment || 'neutral',
      keywords: aiResults.keywords || [],
      riskAssessment: aiResults.riskAssessment || 'unknown',
      confidence: aiResults.confidence || 0
    };

    // Update media with AI validation
    if (aiResults.mediaAnalysis) {
      report.media.forEach((media, index) => {
        if (aiResults.mediaAnalysis[index]) {
          media.aiValidation = {
            isValid: aiResults.mediaAnalysis[index].isValid,
            confidence: aiResults.mediaAnalysis[index].confidence,
            detectedObjects: aiResults.mediaAnalysis[index].detectedObjects || [],
            riskLevel: aiResults.mediaAnalysis[index].riskLevel || 'unknown'
          };
        }
      });
    }

    await report.save();

    console.log(`AI analysis completed for report ${reportId}`);
    return aiResults;

  } catch (error) {
    console.error('AI analysis error:', error);
    
    // Don't fail the report creation if AI analysis fails
    // Just log the error and continue
    return null;
  }
};

// Analyze social media trends
const analyzeSocialMediaTrends = async (keywords = [], location = null) => {
  try {
    const analysisData = {
      keywords,
      location,
      timeframe: '24h' // Last 24 hours
    };

    const response = await axios.post(`${AI_SERVICE_URL}/analyze-social-media`, analysisData, {
      timeout: 60000 // 60 seconds timeout
    });

    return response.data;

  } catch (error) {
    console.error('Social media analysis error:', error);
    throw new Error('Failed to analyze social media trends');
  }
};

// Predict disaster risk
const predictDisasterRisk = async (location, category, timeframe = '24h') => {
  try {
    const predictionData = {
      location: {
        coordinates: location.coordinates,
        address: location.address,
        city: location.city,
        state: location.state
      },
      category,
      timeframe
    };

    const response = await axios.post(`${AI_SERVICE_URL}/predict-risk`, predictionData, {
      timeout: 30000
    });

    return response.data;

  } catch (error) {
    console.error('Risk prediction error:', error);
    throw new Error('Failed to predict disaster risk');
  }
};

// Validate image content
const validateImageContent = async (imageUrl) => {
  try {
    const response = await axios.post(`${AI_SERVICE_URL}/validate-image`, {
      imageUrl
    }, {
      timeout: 30000
    });

    return response.data;

  } catch (error) {
    console.error('Image validation error:', error);
    throw new Error('Failed to validate image content');
  }
};

// Extract keywords from text
const extractKeywords = async (text) => {
  try {
    const response = await axios.post(`${AI_SERVICE_URL}/extract-keywords`, {
      text
    }, {
      timeout: 10000
    });

    return response.data;

  } catch (error) {
    console.error('Keyword extraction error:', error);
    throw new Error('Failed to extract keywords');
  }
};

// Analyze sentiment
const analyzeSentiment = async (text) => {
  try {
    const response = await axios.post(`${AI_SERVICE_URL}/analyze-sentiment`, {
      text
    }, {
      timeout: 10000
    });

    return response.data;

  } catch (error) {
    console.error('Sentiment analysis error:', error);
    throw new Error('Failed to analyze sentiment');
  }
};

// Health check for AI service
const checkAIServiceHealth = async () => {
  try {
    const response = await axios.get(`${AI_SERVICE_URL}/health`, {
      timeout: 5000
    });

    return response.data;

  } catch (error) {
    console.error('AI service health check failed:', error);
    return { status: 'unhealthy', error: error.message };
  }
};

module.exports = {
  analyzeReportWithAI,
  analyzeSocialMediaTrends,
  predictDisasterRisk,
  validateImageContent,
  extractKeywords,
  analyzeSentiment,
  checkAIServiceHealth
};
