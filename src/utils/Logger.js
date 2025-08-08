// src/utils/Logger.js - Enhanced logging for debugging image loading issues
class Logger {
  static info(message, data = null) {
    if (__DEV__) {
      console.log(`[INFO] ${message}`, data || '');
    }
  }

  static warn(message, data = null) {
    if (__DEV__) {
      console.warn(`[WARN] ${message}`, data || '');
    }
  }

  static error(message, error = null) {
    if (__DEV__) {
      console.error(`[ERROR] ${message}`, error || '');
    }
  }

  static debug(message, data = null) {
    if (__DEV__) {
      console.log(`[DEBUG] ${message}`, data || '');
    }
  }

  // FIXED: Add performance logging for image loading
  static performance(action, startTime) {
    if (__DEV__) {
      const duration = Date.now() - startTime;
      console.log(`[PERF] ${action} took ${duration}ms`);
    }
  }
}

export default Logger;