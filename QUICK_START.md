# 🚀 Quick Start: Build & Publish HelloBuddyApp

## ⚡ Fast Track (5 Minutes)

### Step 1: Install EAS CLI
```bash
npm install -g @expo/eas-cli
```

### Step 2: Login to Expo
```bash
eas login
```

### Step 3: Build Android APK (Testing)
```bash
npm run build:android:preview
```

### Step 4: Download & Test
- Go to [expo.dev](https://expo.dev)
- Find your build in the dashboard
- Download the APK file
- Install on Android device

## 📱 Complete Publishing Process

### For Android (Google Play Store)

#### 1. Build Production AAB
```bash
npm run build:android:production
```

#### 2. Create Google Play Console Account
- Go to [play.google.com/console](https://play.google.com/console)
- Pay $25 registration fee
- Complete account setup

#### 3. Upload to Play Store
- Download AAB from EAS dashboard
- Upload to Google Play Console
- Complete store listing
- Submit for review

### For iOS (App Store)

#### 1. Build Production IPA
```bash
npm run build:ios:production
```

#### 2. Apple Developer Account
- Sign up at [developer.apple.com](https://developer.apple.com)
- Pay $99/year fee
- Set up App Store Connect

#### 3. Upload to App Store
- Download IPA from EAS dashboard
- Upload via App Store Connect
- Complete app metadata
- Submit for review

## 🔧 Build Commands

### Development Builds
```bash
# Android APK (for testing)
npm run build:android:preview

# iOS Simulator build
eas build --platform ios --profile development
```

### Production Builds
```bash
# Android AAB (Play Store)
npm run build:android:production

# iOS IPA (App Store)
npm run build:ios:production

# Both platforms
npm run build:all
```

### Publishing Commands
```bash
# Submit to Google Play Store
npm run publish:android

# Submit to App Store
npm run publish:ios
```

## 📋 Prerequisites Checklist

### Required Accounts
- [ ] Expo Account (free)
- [ ] Apple Developer Account ($99/year) - iOS only
- [ ] Google Play Console ($25 one-time) - Android only
- [ ] Firebase Project (free)

### Required Setup
- [ ] Production Firebase configuration
- [ ] App store listings prepared
- [ ] App icons and screenshots ready
- [ ] Privacy policy and terms of service

## 🎯 Next Steps

1. **Test your app thoroughly** before publishing
2. **Prepare app store assets** (screenshots, descriptions)
3. **Set up analytics** (Firebase Analytics, Sentry)
4. **Plan your launch strategy**

## 📞 Need Help?

- **Expo Documentation**: [docs.expo.dev](https://docs.expo.dev)
- **EAS Build**: [docs.expo.dev/build](https://docs.expo.dev/build)
- **App Store Guidelines**: [developer.apple.com/app-store/review/guidelines](https://developer.apple.com/app-store/review/guidelines)
- **Play Store Policies**: [play.google.com/about/developer-content-policy](https://play.google.com/about/developer-content-policy)

---

**Ready to publish? Start with building an Android APK for testing!**
