#!/bin/bash

# Disaster Connect Setup Script
echo "🌊 Setting up Disaster Connect - A Two-Way Disaster Management Platform"
echo "=================================================================="

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 16 or higher."
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "❌ Node.js version 16 or higher is required. Current version: $(node -v)"
    exit 1
fi

echo "✅ Node.js $(node -v) detected"

# Check if MongoDB is installed
if ! command -v mongod &> /dev/null; then
    echo "⚠️  MongoDB is not installed. Please install MongoDB or use Docker."
    echo "   You can install MongoDB from: https://docs.mongodb.com/manual/installation/"
fi

# Check if Python is installed (for AI services)
if ! command -v python3 &> /dev/null; then
    echo "⚠️  Python 3 is not installed. AI services will not work without Python."
    echo "   You can install Python from: https://www.python.org/downloads/"
fi

echo ""
echo "📦 Installing dependencies..."

# Install root dependencies
echo "Installing root dependencies..."
npm install

# Install server dependencies
echo "Installing server dependencies..."
cd server
npm install
cd ..

# Install client dependencies
echo "Installing client dependencies..."
cd client
npm install
cd ..

# Install AI services dependencies
echo "Installing AI services dependencies..."
cd ai-services
if command -v python3 &> /dev/null; then
    python3 -m pip install -r requirements.txt
else
    echo "⚠️  Skipping AI services dependencies (Python not found)"
fi
cd ..

echo ""
echo "🔧 Setting up environment files..."

# Create server .env file if it doesn't exist
if [ ! -f server/.env ]; then
    echo "Creating server/.env file..."
    cp server/env.example server/.env
    echo "⚠️  Please update server/.env with your actual configuration values"
fi

# Create client .env file if it doesn't exist
if [ ! -f client/.env ]; then
    echo "Creating client/.env file..."
    cat > client/.env << EOF
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
REACT_APP_CLOUDINARY_CLOUD_NAME=your-cloudinary-cloud-name
EOF
    echo "⚠️  Please update client/.env with your actual configuration values"
fi

echo ""
echo "🗄️  Setting up database..."

# Create MongoDB initialization script
mkdir -p server/scripts
cat > server/scripts/mongo-init.js << EOF
db = db.getSiblingDB('disaster-connect');

// Create collections
db.createCollection('users');
db.createCollection('reports');
db.createCollection('alerts');

// Create indexes
db.users.createIndex({ "email": 1 }, { unique: true });
db.users.createIndex({ "phone": 1 }, { unique: true });
db.users.createIndex({ "location": "2dsphere" });

db.reports.createIndex({ "location": "2dsphere" });
db.reports.createIndex({ "category": 1, "status": 1 });
db.reports.createIndex({ "createdAt": -1 });

db.alerts.createIndex({ "targetArea.coordinates": "2dsphere" });
db.alerts.createIndex({ "status": 1, "createdAt": -1 });

print('Database initialized successfully');
EOF

echo "✅ Database initialization script created"

echo ""
echo "🚀 Setup complete!"
echo ""
echo "Next steps:"
echo "1. Update environment files with your API keys:"
echo "   - server/.env"
echo "   - client/.env"
echo ""
echo "2. Start MongoDB (if not using Docker):"
echo "   mongod --dbpath /path/to/your/db"
echo ""
echo "3. Start the development servers:"
echo "   npm run dev"
echo ""
echo "4. Or use Docker Compose:"
echo "   docker-compose up"
echo ""
echo "🌐 Access the application:"
echo "   Frontend: http://localhost:3000"
echo "   Backend API: http://localhost:5000"
echo "   AI Services: http://localhost:8000"
echo ""
echo "📚 Documentation: README.md"
echo "🐛 Issues: Check the logs or create an issue on GitHub"
echo ""
echo "Happy coding! 🎉"
