#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('🔧 HelloBuddyApp Environment Setup');
console.log('=====================================\n');

// Check if .env file already exists
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  console.log('⚠️  .env file already exists!');
  console.log('   If you want to recreate it, please delete the existing .env file first.\n');
  process.exit(0);
}

// Template for .env file
const envTemplate = `# Firebase Configuration
# Replace these placeholder values with your actual Firebase project credentials
FIREBASE_API_KEY=your_firebase_api_key_here
FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
FIREBASE_PROJECT_ID=your_project_id
FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
FIREBASE_APP_ID=your_app_id

# App Configuration
API_URL=https://your-api-url.com
NODE_ENV=development

# Cache and Performance Settings
MAX_CACHE_SIZE=500
IMAGE_QUALITY=medium
ENABLE_OFFLINE_MODE=true
LOG_LEVEL=debug

# Feature Flags
ENABLE_IMAGE_PRELOADING=true
ENABLE_CACHE_VALIDATION=true
ENABLE_PERFORMANCE_MONITORING=true

# Security Settings
ENABLE_SECURE_STORAGE=true
ENFORCE_HTTPS=true

# Analytics and Monitoring (Optional)
ANALYTICS_ENABLED=false
CRASH_REPORTING_ENABLED=false

# Sentry Configuration (Optional)
SENTRY_ORG=your_sentry_org
SENTRY_PROJECT=your_sentry_project
`;

try {
  // Write the .env file
  fs.writeFileSync(envPath, envTemplate);
  
  console.log('✅ .env file created successfully!');
  console.log('\n📝 Next steps:');
  console.log('1. Open the .env file in your editor');
  console.log('2. Replace the placeholder values with your actual Firebase configuration');
  console.log('3. Get your Firebase config from: https://console.firebase.google.com/');
  console.log('4. Run "npm start" to start the app');
  console.log('\n🔗 Firebase Setup Guide:');
  console.log('1. Go to https://console.firebase.google.com/');
  console.log('2. Create a new project or select existing one');
  console.log('3. Go to Project Settings > General');
  console.log('4. Scroll down to "Your apps" section');
  console.log('5. Click "Add app" > Web app');
  console.log('6. Copy the configuration values to your .env file');
  console.log('\n⚠️  Important: Never commit your .env file to version control!');
  
} catch (error) {
  console.error('❌ Error creating .env file:', error.message);
  process.exit(1);
}
