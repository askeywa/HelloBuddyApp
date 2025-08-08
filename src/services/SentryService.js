// src/services/SentryService.js - Analytics and crash reporting service
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import Logger from '../utils/Logger';

class SentryService {
  constructor() {
    this.isInitialized = false;
    this.config = Constants.expoConfig?.extra || {};
  }

  // Initialize Sentry with configuration
  initialize() {
    try {
      // Only initialize if enabled and we have valid configuration
      if (!this.config.crashReportingEnabled || !this.config.sentryOrg || !this.config.sentryProject) {
        Logger.info('Sentry disabled or missing configuration');
        return false;
      }

      const dsn = `https://${this.config.sentryOrg}.ingest.sentry.io/${this.config.sentryProject}`;
      
      Sentry.init({
        dsn: dsn,
        debug: __DEV__,
        environment: this.config.environment || 'development',
        enableAutoSessionTracking: true,
        // Performance monitoring
        tracesSampleRate: __DEV__ ? 1.0 : 0.2,
        // Session tracking
        autoSessionTracking: true,
        // Breadcrumbs for better debugging
        beforeBreadcrumb(breadcrumb) {
          // Filter out sensitive information
          if (breadcrumb.category === 'http') {
            delete breadcrumb.data?.url;
          }
          return breadcrumb;
        },
        // Custom context
        initialScope: {
          tags: {
            app_version: this.config.version || '1.0.0',
            platform: 'react-native',
          },
          user: {
            id: 'anonymous',
          },
        },
      });

      this.isInitialized = true;
      Logger.info('Sentry initialized successfully');
      return true;
    } catch (error) {
      Logger.error('Failed to initialize Sentry', error);
      return false;
    }
  }

  // Capture errors
  captureException(error, context = {}) {
    if (!this.isInitialized) return;
    
    try {
      Sentry.captureException(error, {
        tags: {
          ...context.tags,
          component: context.component || 'unknown',
        },
        extra: {
          ...context.extra,
          timestamp: new Date().toISOString(),
        },
      });
      Logger.info('Error captured by Sentry', { error: error.message });
    } catch (sentryError) {
      Logger.error('Failed to capture exception in Sentry', sentryError);
    }
  }

  // Capture messages
  captureMessage(message, level = 'info', context = {}) {
    if (!this.isInitialized) return;
    
    try {
      Sentry.captureMessage(message, {
        level: level,
        tags: {
          ...context.tags,
          component: context.component || 'unknown',
        },
        extra: {
          ...context.extra,
          timestamp: new Date().toISOString(),
        },
      });
      Logger.info('Message captured by Sentry', { message, level });
    } catch (sentryError) {
      Logger.error('Failed to capture message in Sentry', sentryError);
    }
  }

  // Track user actions
  trackEvent(eventName, properties = {}) {
    if (!this.isInitialized) return;
    
    try {
      Sentry.addBreadcrumb({
        category: 'user_action',
        message: eventName,
        data: properties,
        level: 'info',
      });
      Logger.info('Event tracked by Sentry', { eventName, properties });
    } catch (sentryError) {
      Logger.error('Failed to track event in Sentry', sentryError);
    }
  }

  // Track performance
  startTransaction(name, operation = 'default') {
    if (!this.isInitialized) return null;
    
    try {
      const transaction = Sentry.startTransaction({
        name: name,
        op: operation,
      });
      
      Sentry.getCurrentHub().configureScope(scope => {
        scope.setSpan(transaction);
      });
      
      Logger.info('Performance transaction started', { name, operation });
      return transaction;
    } catch (sentryError) {
      Logger.error('Failed to start transaction in Sentry', sentryError);
      return null;
    }
  }

  // Set user context
  setUser(userId, userData = {}) {
    if (!this.isInitialized) return;
    
    try {
      Sentry.setUser({
        id: userId,
        ...userData,
      });
      Logger.info('User context set in Sentry', { userId });
    } catch (sentryError) {
      Logger.error('Failed to set user context in Sentry', sentryError);
    }
  }

  // Set additional context
  setContext(name, context) {
    if (!this.isInitialized) return;
    
    try {
      Sentry.setContext(name, context);
      Logger.info('Context set in Sentry', { name });
    } catch (sentryError) {
      Logger.error('Failed to set context in Sentry', sentryError);
    }
  }

  // Track app performance metrics
  trackPerformance(metricName, value, unit = 'ms') {
    if (!this.isInitialized) return;
    
    try {
      Sentry.addBreadcrumb({
        category: 'performance',
        message: metricName,
        data: {
          value: value,
          unit: unit,
        },
        level: 'info',
      });
      Logger.info('Performance metric tracked', { metricName, value, unit });
    } catch (sentryError) {
      Logger.error('Failed to track performance metric in Sentry', sentryError);
    }
  }

  // Track network requests
  trackNetworkRequest(url, method, statusCode, duration) {
    if (!this.isInitialized) return;
    
    try {
      Sentry.addBreadcrumb({
        category: 'http',
        message: `${method} ${url}`,
        data: {
          url: url,
          method: method,
          status_code: statusCode,
          duration: duration,
        },
        level: statusCode >= 400 ? 'error' : 'info',
      });
      Logger.info('Network request tracked', { url, method, statusCode, duration });
    } catch (sentryError) {
      Logger.error('Failed to track network request in Sentry', sentryError);
    }
  }

  // Track image loading performance
  trackImageLoad(imageUrl, duration, success = true) {
    if (!this.isInitialized) return;
    
    try {
      Sentry.addBreadcrumb({
        category: 'image',
        message: `Image ${success ? 'loaded' : 'failed'}`,
        data: {
          url: imageUrl,
          duration: duration,
          success: success,
        },
        level: success ? 'info' : 'error',
      });
      Logger.info('Image load tracked', { imageUrl, duration, success });
    } catch (sentryError) {
      Logger.error('Failed to track image load in Sentry', sentryError);
    }
  }

  // Flush pending events
  async flush() {
    if (!this.isInitialized) return;
    
    try {
      await Sentry.flush(2000); // Wait up to 2 seconds
      Logger.info('Sentry events flushed');
    } catch (sentryError) {
      Logger.error('Failed to flush Sentry events', sentryError);
    }
  }

  // Close Sentry
  close() {
    if (!this.isInitialized) return;
    
    try {
      Sentry.close();
      this.isInitialized = false;
      Logger.info('Sentry closed');
    } catch (sentryError) {
      Logger.error('Failed to close Sentry', sentryError);
    }
  }
}

export default new SentryService(); 