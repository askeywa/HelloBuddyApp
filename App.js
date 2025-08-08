import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import AppNavigator from './src/navigation/AppNavigator';
import ErrorBoundary from './src/components/common/ErrorBoundary'; // 🔧 FIX: Add error boundary
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, Dimensions } from 'react-native';
import SentryService from './src/services/SentryService';
import Logger from './src/utils/Logger';

export default function App() {
  // Initialize Sentry on app start
  React.useEffect(() => {
    try {
      const sentryInitialized = SentryService.initialize();
      if (sentryInitialized) {
        Logger.info('Sentry initialized successfully');
        
        // Track app launch
        SentryService.trackEvent('app_launched', {
          timestamp: new Date().toISOString(),
          platform: 'ios',
        });
        
        // Set app context
        SentryService.setContext('app', {
          version: '1.0.0',
          environment: __DEV__ ? 'development' : 'production',
        });
      }
    } catch (error) {
      Logger.error('Failed to initialize Sentry', error);
    }
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <AppNavigator />
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const { width, height } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#808080', // Grey color
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  text: {
    fontSize: Math.min(width * 0.08, height * 0.06), // Responsive font size
    fontWeight: 'bold',
    color: '#FFFFFF', // White text for contrast
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
});