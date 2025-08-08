# 🚀 Production Setup & Publishing Guide

## 📋 Prerequisites

### Required Accounts
1. **Expo Account** - [expo.dev](https://expo.dev)
2. **Apple Developer Account** - [developer.apple.com](https://developer.apple.com) ($99/year)
3. **Google Play Console** - [play.google.com/console](https://play.google.com/console) ($25 one-time)
4. **Firebase Project** - [console.firebase.google.com](https://console.firebase.google.com)

### Required Tools
- **Expo CLI** (already installed)
- **Xcode** (for iOS builds - Mac only)
- **Android Studio** (for Android builds)

## 🔧 Step 1: Prepare Production Environment

### 1.1 Create Production .env File
Create a `.env.production` file in your project root:

```env
# Production Environment Variables
FIREBASE_API_KEY=your_production_firebase_api_key
FIREBASE_AUTH_DOMAIN=your_production_project_id.firebaseapp.com
FIREBASE_PROJECT_ID=your_production_project_id
FIREBASE_STORAGE_BUCKET=your_production_project_id.appspot.com
FIREBASE_MESSAGING_SENDER_ID=your_production_messaging_sender_id
FIREBASE_APP_ID=your_production_app_id

# App Configuration
API_URL=https://your-production-api-url.com
NODE_ENV=production

# Cache and Performance Settings
MAX_CACHE_SIZE=1000
IMAGE_QUALITY=high
ENABLE_OFFLINE_MODE=true
LOG_LEVEL=error

# Feature Flags
ENABLE_IMAGE_PRELOADING=true
ENABLE_CACHE_VALIDATION=true
ENABLE_PERFORMANCE_MONITORING=true

# Security Settings
ENABLE_SECURE_STORAGE=true
ENFORCE_HTTPS=true

# Analytics and Monitoring
ANALYTICS_ENABLED=true
CRASH_REPORTING_ENABLED=true

# Sentry Configuration
SENTRY_ORG=your_sentry_org
SENTRY_PROJECT=your_sentry_project
```

### 1.2 Update App Version
In `app.config.js`, update the version:
```javascript
version: "1.0.1", // Increment for each release
```

## 📱 Step 2: Build for Android

### 2.1 Install EAS CLI
```bash
npm install -g @expo/eas-cli
```

### 2.2 Login to Expo
```bash
eas login
```

### 2.3 Configure EAS Build
```bash
eas build:configure
```

### 2.4 Create eas.json Configuration
Create `eas.json` in your project root:

```json
{
  "cli": {
    "version": ">= 5.9.1"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "android": {
        "buildType": "aab"
      }
    }
  },
  "submit": {
    "production": {}
  }
}
```

### 2.5 Build Android APK (Preview)
```bash
eas build --platform android --profile preview
```

### 2.6 Build Android AAB (Production)
```bash
eas build --platform android --profile production
```

## 🍎 Step 3: Build for iOS

### 3.1 Build iOS IPA (Production)
```bash
eas build --platform ios --profile production
```

**Note**: iOS builds require:
- Apple Developer Account
- App Store Connect setup
- Certificates and provisioning profiles (EAS handles this automatically)

## 📦 Step 4: Create Setup Files

### 4.1 Android Setup File (APK)
After building, download the APK from EAS and create a setup guide:

**Android Setup Instructions:**
1. Download the APK file
2. Enable "Install from Unknown Sources" in Android settings
3. Tap the APK file to install
4. Grant necessary permissions when prompted

### 4.2 iOS Setup File (IPA)
For iOS, you'll need to distribute through:
- **TestFlight** (recommended for testing)
- **App Store** (for public release)

## 🚀 Step 5: Publish to App Stores

### 5.1 Google Play Store

#### 5.1.1 Create Google Play Console Account
1. Go to [play.google.com/console](https://play.google.com/console)
2. Pay $25 one-time registration fee
3. Complete account setup

#### 5.1.2 Create App Listing
1. Click "Create App"
2. Fill in app details:
   - **App name**: HelloBuddyApp
   - **Default language**: English
   - **App or game**: App
   - **Free or paid**: Free

#### 5.1.3 Upload AAB File
1. Go to "Production" track
2. Click "Create new release"
3. Upload the AAB file from EAS build
4. Add release notes

#### 5.1.4 Complete Store Listing
1. **App details**: Description, screenshots, etc.
2. **Content rating**: Complete questionnaire
3. **Pricing & distribution**: Set as free
4. **App access**: Public release

#### 5.1.5 Submit for Review
1. Review all sections
2. Click "Submit for review"
3. Wait 1-3 days for Google's review

### 5.2 Apple App Store

#### 5.2.1 App Store Connect Setup
1. Go to [appstoreconnect.apple.com](https://appstoreconnect.apple.com)
2. Create new app
3. Fill in app information

#### 5.2.2 Upload IPA File
1. Use Xcode or Application Loader
2. Upload the IPA file from EAS build
3. Add app metadata

#### 5.2.3 Submit for Review
1. Complete all required sections
2. Submit for App Store review
3. Wait 1-7 days for Apple's review

## 📋 Step 6: Distribution Options

### 6.1 Internal Testing
```bash
# Android internal testing
eas build --platform android --profile preview

# iOS TestFlight
eas build --platform ios --profile production
```

### 6.2 External Testing
- **Android**: Google Play internal testing
- **iOS**: TestFlight external testing

### 6.3 Public Release
- **Android**: Google Play Store
- **iOS**: App Store

## 🔧 Step 7: Post-Launch

### 7.1 Monitor Performance
- Set up Firebase Analytics
- Monitor crash reports in Sentry
- Track app store reviews

### 7.2 Update Process
1. Update version in `app.config.js`
2. Build new version with EAS
3. Submit update to app stores

### 7.3 Maintenance
- Regular security updates
- Performance monitoring
- User feedback integration

## 📞 Support & Resources

### Expo Documentation
- [EAS Build](https://docs.expo.dev/build/introduction/)
- [App Store Submission](https://docs.expo.dev/distribution/app-stores/)
- [Play Store Submission](https://docs.expo.dev/distribution/play-store/)

### Firebase Setup
- [Firebase Console](https://console.firebase.google.com)
- [Firebase Storage Rules](https://firebase.google.com/docs/storage/security)

### App Store Guidelines
- [Apple App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play Developer Program Policies](https://play.google.com/about/developer-content-policy/)

---

**Next Steps:**
1. Set up your production Firebase project
2. Create your app store accounts
3. Run your first EAS build
4. Submit for app store review

Need help with any specific step? Let me know!
