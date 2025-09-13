# 🌊 Disaster Connect - A Two-Way Disaster Management Platform

## 🎯 Problem Statement
During hazardous ocean and weather events (floods, surges, cyclones, etc.), communication between citizens and government agencies is fragmented. Citizens lack a unified way to report incidents, and governments struggle to validate information quickly.

## 💡 Solution
An integrated MERN-based platform with AI/ML add-ons that enables:
- Citizens to report disasters with geotagged photos/videos
- Real-time dashboards for government officials to view, validate, and respond
- Historical + predictive APIs for hazard awareness
- Two-way communication between citizens and government
- Offline-first design for low-connectivity zones

## 🛠️ Tech Stack
- **Frontend**: React.js, React Native (optional)
- **Backend**: Node.js + Express
- **Database**: MongoDB
- **AI/ML**: NLP, Computer Vision, Python microservices
- **APIs**: Google Maps, OpenWeatherMap, Twitter API
- **Notifications**: Twilio, Firebase Push
- **Hosting**: Vercel/Netlify (frontend), Render/Heroku/AWS (backend)

## 🚀 Quick Start

### Prerequisites
- Node.js (v16 or higher)
- MongoDB
- npm or yarn

### Installation
```bash
# Install all dependencies
npm run install-all

# Start development servers
npm run dev
```

### Environment Setup
1. Copy `.env.example` to `.env` in both `server/` and `client/` directories
2. Configure your MongoDB connection string
3. Add API keys for external services

## 📱 Modules

### Citizen Module
- Report submission with geotagged media
- Live map view with current hazards
- Alert notifications
- Offline mode support

### Government Module
- Real-time dashboard with report validation
- Analytics and social media trends
- Alert creation and distribution
- Hotspot clustering

## 🤖 AI/ML Features
- **NLP**: Hazard keyword detection, sentiment analysis, urgency classification
- **Computer Vision**: Auto-validate uploaded photos (detect flood, fire, debris)
- **Predictive Analytics**: Flood/tsunami forecasting
- **Social Media Analysis**: Twitter trend analysis

## 📊 Data Validation Strategy
- User validation with OTP and reputation scoring
- Geo-validation with GPS consistency checks
- AI-powered media validation
- Duplicate handling with clustering
- Community validation with upvotes
- Government validation for final approval

## 🏗️ Project Structure
```
disaster-connect/
├── client/          # React.js frontend
├── server/          # Express.js backend
├── ai-services/     # Python AI/ML microservices
├── docs/           # Documentation
└── shared/         # Shared utilities and types
```

## 🔧 Development
- Backend runs on `http://localhost:5000`
- Frontend runs on `http://localhost:3000`
- AI services run on `http://localhost:8000`

## 📄 License
MIT License - see LICENSE file for details
