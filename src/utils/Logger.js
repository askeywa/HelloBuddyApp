// 🔧 FIX: Proper logging system instead of console.log everywhere
class Logger {
    constructor() {
      this.isDevelopment = __DEV__;
    }
  
    debug(message, ...args) {
      if (this.isDevelopment) {
        console.log(`[DEBUG] ${message}`, ...args);
      }
    }
  
    info(message, ...args) {
      if (this.isDevelopment) {
        console.info(`[INFO] ${message}`, ...args);
      }
    }
  
    warn(message, ...args) {
      if (this.isDevelopment) {
        console.warn(`[WARN] ${message}`, ...args);
      }
      // In production, you might want to send to crash reporting service
    }
  
    error(message, error, ...args) {
      if (this.isDevelopment) {
        console.error(`[ERROR] ${message}`, error, ...args);
      }
      // In production, send to crash reporting service like Crashlytics
    }
  
    performance(label, startTime) {
      if (this.isDevelopment) {
        const duration = Date.now() - startTime;
        console.log(`[PERF] ${label}: ${duration}ms`);
      }
    }
  }
  
  export default new Logger();