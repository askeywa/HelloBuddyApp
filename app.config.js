// app.config.js - Enhanced configuration for HelloBuddyApp
// Place this file in your root directory (same level as App.js)

// 🔒 SECURE: Enhanced environment variable validation
const validateEnvVars = () => {
  const requiredVars = [
    'FIREBASE_API_KEY',
    'FIREBASE_AUTH_DOMAIN', 
    'FIREBASE_PROJECT_ID',
    'FIREBASE_STORAGE_BUCKET',
    'FIREBASE_MESSAGING_SENDER_ID',
    'FIREBASE_APP_ID'
  ];

  const missing = requiredVars.filter(varName => !process.env[varName]);
  
  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:', missing.join(', '));
    console.error('📝 Please check your .env file and ensure all Firebase config variables are set.');
    
    // In development, show helpful message
    if (process.env.NODE_ENV === 'development') {
      console.log('\n📋 Required environment variables:');
      requiredVars.forEach(varName => {
        const value = process.env[varName];
        // 🔒 SECURE: Don't log actual API keys, only show if they exist
        if (varName === 'FIREBASE_API_KEY' && value) {
          console.log(`   ${varName}=${value.substring(0, 8)}...${value.substring(value.length - 4)}`);
        } else {
          console.log(`   ${varName}=${value || 'MISSING'}`);
        }
      });
      console.log('\n💡 Create a .env file in your project root with these variables.\n');
    }
  }
  
  return missing.length === 0;
};

// Validate environment variables
const hasValidEnv = validateEnvVars();

export default {
  expo: {
    name: "HelloBuddyApp",
    slug: "hello-buddy-app",
    version: "1.0.1",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic", // Supports dark/light mode
    splash: {
      image: "./assets/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#ffffff"
    },
    assetBundlePatterns: [
      "**/*"
    ],
    
    // 🔧 Enhanced iOS configuration
    ios: {
      supportsTablet: true,
      bundleIdentifier: "com.hellobuddyapp.gallery",
      // 🚀 Performance optimizations
      infoPlist: {
        NSAppTransportSecurity: {
          NSAllowsArbitraryLoads: false, // Secure network connections
          NSAllowsLocalNetworking: true // Allow local development
        },
        // Optimize image handling
        UIViewControllerBasedStatusBarAppearance: true,
        // Privacy descriptions (required for App Store)
        NSPhotoLibraryUsageDescription: "This app needs access to photo library to display your images",
        NSCameraUsageDescription: "This app needs camera access to take photos"
      }
    },
    
    // 🔧 Enhanced Android configuration  
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#FFFFFF"
      },
      package: "com.hellobuddyapp.gallery",
      permissions: [
        "INTERNET",
        "ACCESS_NETWORK_STATE",
        "READ_EXTERNAL_STORAGE",
        "WRITE_EXTERNAL_STORAGE",
        // 🔧 Additional permissions for better functionality
        "ACCESS_WIFI_STATE", // For network monitoring
        "WAKE_LOCK" // For background operations
      ],
      // 🚀 Performance optimizations
      allowBackup: false, // Security: prevent backup of sensitive data
      // Memory management
      largeHeap: true, // Allow larger heap for image processing
      // Network security config
      usesCleartextTraffic: false // Secure connections only
    },
    
    web: {
      favicon: "./assets/favicon.png",
      // 🔧 Web-specific optimizations
      bundler: "metro" // Use Metro bundler for consistency
    },
    
    // 🔧 Enhanced plugin configuration
    plugins: [
      "expo-file-system"
    ],
    
    // 🔒 SECURE: Environment variables for Firebase config
    extra: {
      // Firebase configuration
      firebaseApiKey: process.env.FIREBASE_API_KEY,
      firebaseAuthDomain: process.env.FIREBASE_AUTH_DOMAIN,
      firebaseProjectId: process.env.FIREBASE_PROJECT_ID,
      firebaseStorageBucket: process.env.FIREBASE_STORAGE_BUCKET,
      firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
      firebaseAppId: process.env.FIREBASE_APP_ID,
      
      // 🔧 Additional configuration
      apiUrl: process.env.API_URL,
      environment: process.env.NODE_ENV || "development",
      
      // 🚀 App-specific settings
      maxCacheSize: process.env.MAX_CACHE_SIZE || "500", // MB
      imageQuality: process.env.IMAGE_QUALITY || "medium",
      enableOfflineMode: process.env.ENABLE_OFFLINE_MODE !== "false",
      logLevel: process.env.LOG_LEVEL || (process.env.NODE_ENV === "development" ? "debug" : "info"),
      
      // 🔧 Feature flags
      enableImagePreloading: process.env.ENABLE_IMAGE_PRELOADING !== "false",
      enableCacheValidation: process.env.ENABLE_CACHE_VALIDATION !== "false",
      enablePerformanceMonitoring: process.env.ENABLE_PERFORMANCE_MONITORING === "true",
      
      // 🔒 Security settings
      enableSecureStorage: process.env.ENABLE_SECURE_STORAGE !== "false",
      enforceHttps: process.env.ENFORCE_HTTPS !== "false",
      
      // 🎯 Analytics and monitoring (optional)
      analyticsEnabled: process.env.ANALYTICS_ENABLED === "true",
      crashReportingEnabled: process.env.CRASH_REPORTING_ENABLED === "true",
      
      // Internal flags
      hasValidEnvironment: hasValidEnv,
      
      // 🔗 EAS Configuration
      eas: {
        projectId: "e68c8a0b-26d3-4d1a-8d89-098b841422d1"
      }
    },
    
    // 🚀 Performance and build optimizations
    jsEngine: "hermes", // Use Hermes for better performance
    
    // 🔧 Updates configuration
    updates: {
      enabled: true,
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0
    },
    
    // 🎨 UI/UX optimizations
    notification: {
      icon: "./assets/icon.png",
      color: "#ffffff"
    },
    
    // 🔧 Build hooks and scripts
    hooks: {
      postPublish: [
        // Add any post-publish hooks here
        {
          file: "sentry-expo/upload-sourcemaps",
          config: {
            organization: process.env.SENTRY_ORG,
            project: process.env.SENTRY_PROJECT
          }
        }
      ]
    }
  }
};