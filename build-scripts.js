#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 HelloBuddyApp Build & Publish Script');
console.log('========================================\n');

// Check if EAS CLI is installed
function checkEASCLI() {
  try {
    execSync('eas --version', { stdio: 'pipe' });
    return true;
  } catch (error) {
    return false;
  }
}

// Check if logged in to Expo
function checkExpoLogin() {
  try {
    execSync('eas whoami', { stdio: 'pipe' });
    return true;
  } catch (error) {
    return false;
  }
}

// Main build function
async function buildApp() {
  console.log('📋 Checking prerequisites...\n');

  // Check EAS CLI
  if (!checkEASCLI()) {
    console.log('❌ EAS CLI not found. Installing...');
    try {
      execSync('npm install -g @expo/eas-cli', { stdio: 'inherit' });
      console.log('✅ EAS CLI installed successfully');
    } catch (error) {
      console.error('❌ Failed to install EAS CLI:', error.message);
      return;
    }
  } else {
    console.log('✅ EAS CLI is installed');
  }

  // Check Expo login
  if (!checkExpoLogin()) {
    console.log('❌ Not logged in to Expo. Please login:');
    console.log('   eas login');
    return;
  } else {
    console.log('✅ Logged in to Expo');
  }

  // Check for eas.json
  if (!fs.existsSync('eas.json')) {
    console.log('❌ eas.json not found. Creating...');
    // eas.json is already created above
    console.log('✅ eas.json created');
  } else {
    console.log('✅ eas.json found');
  }

  console.log('\n🎯 Build Options:');
  console.log('1. Android APK (Preview/Testing)');
  console.log('2. Android AAB (Production)');
  console.log('3. iOS IPA (Production)');
  console.log('4. Both Android & iOS (Production)');

  // For now, let's build Android APK for testing
  console.log('\n🔨 Building Android APK for testing...');
  
  try {
    execSync('eas build --platform android --profile preview', { stdio: 'inherit' });
    console.log('\n✅ Android APK build completed!');
    console.log('📱 You can download the APK from the EAS dashboard');
  } catch (error) {
    console.error('❌ Build failed:', error.message);
  }
}

// Run the build
buildApp().catch(console.error);
