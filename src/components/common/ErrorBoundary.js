import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors } from '../../constants/Colors';
import SentryService from '../../services/SentryService';
import Logger from '../../utils/Logger';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // 🔧 FIX: Log error for debugging
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    
    // NEW: Send error to Sentry for crash reporting
    try {
      SentryService.captureException(error, {
        tags: {
          component: 'ErrorBoundary',
          error_type: 'react_error_boundary',
        },
        extra: {
          errorInfo: errorInfo,
          componentStack: errorInfo.componentStack,
          timestamp: new Date().toISOString(),
        },
      });
      
      // Track error occurrence
      SentryService.trackEvent('error_boundary_triggered', {
        error_message: error.message,
        error_name: error.name,
        component_stack: errorInfo.componentStack,
      });
      
      Logger.error('Error captured by ErrorBoundary and sent to Sentry', {
        error: error.message,
        componentStack: errorInfo.componentStack,
      });
    } catch (sentryError) {
      Logger.error('Failed to send error to Sentry', sentryError);
    }
  }

  handleRetry = () => {
    try {
      // Track retry attempt
      SentryService.trackEvent('error_boundary_retry', {
        previous_error: this.state.error?.message,
        timestamp: new Date().toISOString(),
      });
      
      // Reset error state
      this.setState({ hasError: false, error: null });
      
      Logger.info('ErrorBoundary retry attempted');
    } catch (error) {
      Logger.error('Failed to handle ErrorBoundary retry', error);
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.message}>
            The app encountered an unexpected error. Please restart the app.
          </Text>
          <TouchableOpacity
            style={styles.button}
            onPress={this.handleRetry}
          >
            <Text style={styles.buttonText}>Try Again</Text>
          </TouchableOpacity>
          
          {/* NEW: Additional error details in development */}
          {__DEV__ && this.state.error && (
            <View style={styles.debugContainer}>
              <Text style={styles.debugTitle}>Debug Information:</Text>
              <Text style={styles.debugText}>
                Error: {this.state.error.message}
              </Text>
              <Text style={styles.debugText}>
                Type: {this.state.error.name}
              </Text>
            </View>
          )}
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: Colors.background,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
  },
  button: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  buttonText: {
    color: Colors.surface,
    fontSize: 16,
    fontWeight: '600',
  },
  // NEW: Debug styles for development
  debugContainer: {
    marginTop: 20,
    padding: 16,
    backgroundColor: Colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    maxWidth: '100%',
  },
  debugTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  debugText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 4,
    fontFamily: 'monospace',
  },
});

export default ErrorBoundary;