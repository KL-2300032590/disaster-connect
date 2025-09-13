from flask import Flask, request, jsonify
from flask_cors import CORS
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

app = Flask(__name__)
CORS(app)

# Health check endpoint
@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'service': 'disaster-connect-ai',
        'version': '1.0.0'
    })

# Analyze report with AI
@app.route('/analyze-report', methods=['POST'])
def analyze_report():
    try:
        data = request.get_json()
        
        # Mock AI analysis - replace with actual AI models
        analysis_result = {
            'urgencyScore': 75,
            'sentiment': 'negative',
            'keywords': ['flood', 'emergency', 'help', 'water'],
            'riskAssessment': 'high',
            'confidence': 0.85,
            'mediaAnalysis': [
                {
                    'isValid': True,
                    'confidence': 0.9,
                    'detectedObjects': ['water', 'flood', 'damage'],
                    'riskLevel': 'high'
                }
            ]
        }
        
        return jsonify(analysis_result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Analyze social media trends
@app.route('/analyze-social-media', methods=['POST'])
def analyze_social_media():
    try:
        data = request.get_json()
        
        # Mock social media analysis
        trends_result = {
            'trending_keywords': ['flood', 'emergency', 'help'],
            'sentiment_score': -0.7,
            'urgency_level': 'high',
            'related_incidents': 5,
            'confidence': 0.8
        }
        
        return jsonify(trends_result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Predict disaster risk
@app.route('/predict-risk', methods=['POST'])
def predict_risk():
    try:
        data = request.get_json()
        
        # Mock risk prediction
        risk_result = {
            'risk_level': 'medium',
            'probability': 0.65,
            'factors': ['weather', 'location', 'historical_data'],
            'recommendations': ['monitor closely', 'prepare evacuation plan'],
            'confidence': 0.8
        }
        
        return jsonify(risk_result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Validate image content
@app.route('/validate-image', methods=['POST'])
def validate_image():
    try:
        data = request.get_json()
        image_url = data.get('imageUrl')
        
        # Mock image validation
        validation_result = {
            'isValid': True,
            'confidence': 0.9,
            'detectedObjects': ['water', 'flood', 'damage'],
            'riskLevel': 'high',
            'description': 'Image shows flooding with visible water damage'
        }
        
        return jsonify(validation_result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Extract keywords from text
@app.route('/extract-keywords', methods=['POST'])
def extract_keywords():
    try:
        data = request.get_json()
        text = data.get('text', '')
        
        # Mock keyword extraction
        keywords_result = {
            'keywords': ['flood', 'emergency', 'help', 'water', 'damage'],
            'categories': ['disaster', 'emergency'],
            'sentiment': 'negative',
            'urgency': 'high'
        }
        
        return jsonify(keywords_result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Analyze sentiment
@app.route('/analyze-sentiment', methods=['POST'])
def analyze_sentiment():
    try:
        data = request.get_json()
        text = data.get('text', '')
        
        # Mock sentiment analysis
        sentiment_result = {
            'sentiment': 'negative',
            'score': -0.7,
            'confidence': 0.85,
            'emotions': ['fear', 'urgency', 'concern']
        }
        
        return jsonify(sentiment_result)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8000))
    app.run(host='0.0.0.0', port=port, debug=True)
