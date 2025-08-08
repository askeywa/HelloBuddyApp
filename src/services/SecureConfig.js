// src/services/SecureConfig.js
// 🔒 Secure Configuration Management for Firebase
import Constants from 'expo-constants';
import Logger from '../utils/Logger';

class SecureConfig {
  constructor() {
    this.config = null;
    this.isValidated = false;
  }

  // 🔒 Get Firebase configuration with validation
  getFirebaseConfig() {
    if (this.config && this.isValidated) {
      return this.config;
    }

    const config = {
      apiKey: Constants.expoConfig?.extra?.firebaseApiKey,
      authDomain: Constants.expoConfig?.extra?.firebaseAuthDomain,
      projectId: Constants.expoConfig?.extra?.firebaseProjectId,
      storageBucket: Constants.expoConfig?.extra?.firebaseStorageBucket,
      messagingSenderId: Constants.expoConfig?.extra?.firebaseMessagingSenderId,
      appId: Constants.expoConfig?.extra?.firebaseAppId
    };

    // 🔒 Validate configuration
    if (!this.validateConfig(config)) {
      throw new Error('Invalid Firebase configuration. Please check your environment variables.');
    }

    this.config = config;
    this.isValidated = true;
    
    Logger.info('Firebase configuration loaded successfully');
    return config;
  }

  // 🔒 Validate Firebase configuration
  validateConfig(config) {
    const requiredKeys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
    
    for (const key of requiredKeys) {
      if (!config[key] || config[key] === 'your_firebase_api_key_here') {
        Logger.error(`Missing or invalid Firebase config: ${key}`);
        return false;
      }
    }

    // 🔒 Additional security checks
    if (config.apiKey && config.apiKey.length < 20) {
      Logger.error('Firebase API key appears to be invalid (too short)');
      return false;
    }

    if (config.projectId && !config.projectId.includes('-') && config.projectId.length < 5) {
      Logger.error('Firebase project ID appears to be invalid');
      return false;
    }

    return true;
  }

  // 🔒 Get environment-specific configuration
  getEnvironmentConfig() {
    const env = Constants.expoConfig?.extra?.environment || 'development';
    
    return {
      environment: env,
      isProduction: env === 'production',
      isDevelopment: env === 'development',
      logLevel: Constants.expoConfig?.extra?.logLevel || 'info',
      enableSecureStorage: Constants.expoConfig?.extra?.enableSecureStorage !== false,
      enforceHttps: Constants.expoConfig?.extra?.enforceHttps !== false
    };
  }

  // 🔒 Get cache configuration
  getCacheConfig() {
    return {
      maxCacheSize: parseInt(Constants.expoConfig?.extra?.maxCacheSize || '500'),
      imageQuality: Constants.expoConfig?.extra?.imageQuality || 'medium',
      enableOfflineMode: Constants.expoConfig?.extra?.enableOfflineMode !== false,
      enableImagePreloading: Constants.expoConfig?.extra?.enableImagePreloading !== false,
      enableCacheValidation: Constants.expoConfig?.extra?.enableCacheValidation !== false
    };
  }

  // 🔒 Get monitoring configuration
  getMonitoringConfig() {
    return {
      analyticsEnabled: Constants.expoConfig?.extra?.analyticsEnabled === true,
      crashReportingEnabled: Constants.expoConfig?.extra?.crashReportingEnabled === true,
      enablePerformanceMonitoring: Constants.expoConfig?.extra?.enablePerformanceMonitoring === true
    };
  }

  // 🔒 Validate environment variables
  validateEnvironment() {
    const hasValidEnv = Constants.expoConfig?.extra?.hasValidEnvironment;
    
    if (!hasValidEnv) {
      Logger.error('Environment validation failed. Please check your .env file.');
      return false;
    }

    return true;
  }

  // 🔒 Get all configuration
  getAllConfig() {
    return {
      firebase: this.getFirebaseConfig(),
      environment: this.getEnvironmentConfig(),
      cache: this.getCacheConfig(),
      monitoring: this.getMonitoringConfig()
    };
  }
}

export default new SecureConfig();
