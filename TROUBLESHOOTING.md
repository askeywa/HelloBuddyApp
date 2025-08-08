# 🔧 Troubleshooting Guide

## Common Issues and Solutions

### 1. Missing Environment Variables Error

**Error**: `Missing required Firebase config: apiKey`

**Solution**: 
1. The `.env` file already exists in your project root
2. Edit the `.env` file and replace placeholder values with your actual Firebase configuration
3. Get your Firebase config from: https://console.firebase.google.com/

### 2. Firebase Configuration Setup

**Steps to get Firebase configuration**:
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project or select existing one
3. Go to Project Settings > General
4. Scroll down to "Your apps" section
5. Click "Add app" > Web app
6. Copy the configuration values to your `.env` file

### 3. Package Version Warnings

**Warning**: `The following packages should be updated for best compatibility`

**Solution**: Update packages to recommended versions:
```bash
npm install @sentry/react-native@~6.14.0 expo-image@~2.4.0
```

### 4. Missing Assets Error

**Error**: `Unable to resolve asset "./assets/notification-icon.png"`

**Solution**: ✅ **FIXED** - The app now uses the existing icon.png file

### 5. FileSystem Import Errors

**Error**: `Property 'getInfoAsync' doesn't exist`

**Solution**: ✅ **FIXED** - All FileSystem methods now properly use the `FileSystem.` prefix

### 6. App Not Loading Images

**Possible Causes**:
- Firebase Storage not configured
- Incorrect Firebase configuration
- Network connectivity issues
- Storage security rules too restrictive

**Solutions**:
1. Verify Firebase Storage is enabled in your project
2. Check Firebase Storage security rules
3. Ensure network connectivity
4. Verify Firebase configuration in `.env` file

### 7. Cache Issues

**To clear all cache**:
```javascript
// In the app, go to Analytics screen and use the clear cache option
// Or programmatically:
await FirebaseService.clearCache();
```

### 8. Performance Issues

**Solutions**:
1. Enable debug logging: Set `LOG_LEVEL=debug` in `.env`
2. Check cache statistics in the Analytics screen
3. Clear cache if it's too large
4. Check network connectivity

### 9. Sentry Configuration (Optional)

**To enable crash reporting**:
1. Create a Sentry account at [Sentry.io](https://sentry.io/)
2. Create a new project for React Native
3. Update `SENTRY_ORG` and `SENTRY_PROJECT` in `.env`
4. Set `CRASH_REPORTING_ENABLED=true`

### 10. Development vs Production

**Development mode**:
- More verbose logging
- Debug information shown
- Performance monitoring enabled

**Production mode**:
- Reduced logging
- Optimized performance
- Error reporting enabled

## Getting Help

If you're still experiencing issues:

1. Check the console logs for specific error messages
2. Verify your Firebase configuration
3. Ensure all dependencies are installed: `npm install`
4. Clear cache and restart: `npm start -- --clear`
5. Check the [README.md](README.md) for detailed setup instructions

## Log Levels

You can control logging verbosity by setting `LOG_LEVEL` in your `.env` file:
- `debug`: Most verbose (development)
- `info`: Standard information
- `warn`: Warnings only
- `error`: Errors only
