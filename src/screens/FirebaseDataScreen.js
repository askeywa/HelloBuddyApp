import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/Colors';
import FirebaseService from '../services/FirebaseService';
import Logger from '../utils/Logger';
import useNetworkStatus from '../hooks/useNetworkStatus';

const FirebaseDataScreen = ({ navigation }) => {
  const { isConnected, connectionType } = useNetworkStatus(1000);
  const insets = useSafeAreaInsets();
  const [dimensions, setDimensions] = useState(Dimensions.get('window'));
  
  // State for data analytics
  const [dataStats, setDataStats] = useState({
    totalDataFetched: 0,
    firebaseDataFetched: 0,
    cacheDataFetched: 0,
    totalRequests: 0,
    cacheHits: 0,
    cacheMisses: 0,
    averageResponseTime: 0,
    lastUpdated: null,
  });
  
  const [cacheStats, setCacheStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  
  const isMountedRef = useRef(true);

  // Handle dimension changes
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      if (isMountedRef.current) {
        setDimensions(window);
      }
    });
    return () => subscription?.remove();
  }, []);

  // Load data analytics
  const loadDataAnalytics = useCallback(async () => {
    if (!isMountedRef.current) return;

    try {
      setLoading(true);
      setError(null);

      // Get cache stats
      const cacheData = await FirebaseService.getCacheStats();
      
      // Get data usage stats
      const dataUsage = await FirebaseService.getDataUsageStats();
      
      // Get performance stats
      const performanceStats = await FirebaseService.getPerformanceStats();

      if (!isMountedRef.current) return;

      setCacheStats(cacheData);
      setDataStats({
        totalDataFetched: dataUsage.totalDataFetched || 0,
        firebaseDataFetched: dataUsage.firebaseDataFetched || 0,
        cacheDataFetched: dataUsage.cacheDataFetched || 0,
        totalRequests: performanceStats.totalRequests || 0,
        cacheHits: performanceStats.cacheHits || 0,
        cacheMisses: performanceStats.cacheMisses || 0,
        averageResponseTime: performanceStats.averageResponseTime || 0,
        lastUpdated: new Date().toISOString(),
      });

    } catch (error) {
      if (!isMountedRef.current) return;
      
      Logger.error('Failed to load data analytics', error);
      setError('Failed to load analytics data');
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  // Handle refresh
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDataAnalytics();
    setRefreshing(false);
  }, [loadDataAnalytics]);

  // Clear all data
  const handleClearAllData = useCallback(async () => {
    Alert.alert(
      'Clear All Data',
      'This will clear all cached data and reset analytics. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            try {
              await FirebaseService.clearAllData();
              await loadDataAnalytics();
              Alert.alert('Success', 'All data cleared successfully');
            } catch (error) {
              Logger.error('Failed to clear all data', error);
              Alert.alert('Error', 'Failed to clear data. Please try again.');
            }
          }
        }
      ]
    );
  }, [loadDataAnalytics]);

  // Initial load
  useEffect(() => {
    isMountedRef.current = true;
    loadDataAnalytics();
    
    return () => {
      isMountedRef.current = false;
    };
  }, [loadDataAnalytics]);

  // Format bytes to MB
  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
  };

  // Format percentage
  const formatPercentage = (value, total) => {
    if (total === 0) return '0%';
    return `${((value / total) * 100).toFixed(1)}%`;
  };

  // Render data card
  const renderDataCard = (title, value, subtitle, color = Colors.primary) => (
    <View style={[styles.dataCard, { borderLeftColor: color }]}>
      <Text style={styles.dataTitle}>{title}</Text>
      <Text style={styles.dataValue}>{value}</Text>
      {subtitle && <Text style={styles.dataSubtitle}>{subtitle}</Text>}
    </View>
  );

  // Render performance card
  const renderPerformanceCard = (title, value, subtitle, color = Colors.primary) => (
    <View style={[styles.performanceCard, { borderLeftColor: color }]}>
      <Text style={styles.performanceTitle}>{title}</Text>
      <Text style={styles.performanceValue}>{value}</Text>
      {subtitle && <Text style={styles.performanceSubtitle}>{subtitle}</Text>}
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { paddingBottom: insets.bottom }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading analytics...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { paddingBottom: insets.bottom }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Firebase Data Analytics</Text>
          <Text style={styles.headerSubtitle}>
            Network: {isConnected ? 'Connected' : 'Disconnected'} ({connectionType})
          </Text>
        </View>

        {/* Error Display */}
        {error && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* Data Usage Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Data Usage</Text>
          {renderDataCard(
            'Total Data Fetched',
            formatBytes(dataStats.totalDataFetched),
            'All data downloaded by the app'
          )}
          {renderDataCard(
            'Firebase Data',
            formatBytes(dataStats.firebaseDataFetched),
            `From Firebase (${formatPercentage(dataStats.firebaseDataFetched, dataStats.totalDataFetched)})`,
            '#FF6B6B'
          )}
          {renderDataCard(
            'Cache Data',
            formatBytes(dataStats.cacheDataFetched),
            `From local cache (${formatPercentage(dataStats.cacheDataFetched, dataStats.totalDataFetched)})`,
            '#4ECDC4'
          )}
        </View>

        {/* Performance Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Performance Metrics</Text>
          {renderPerformanceCard(
            'Total Requests',
            dataStats.totalRequests.toString(),
            'API calls made to Firebase'
          )}
          {renderPerformanceCard(
            'Cache Hits',
            dataStats.cacheHits.toString(),
            `Success rate: ${formatPercentage(dataStats.cacheHits, dataStats.totalRequests)}`,
            '#96CEB4'
          )}
          {renderPerformanceCard(
            'Cache Misses',
            dataStats.cacheMisses.toString(),
            `Miss rate: ${formatPercentage(dataStats.cacheMisses, dataStats.totalRequests)}`,
            '#FECA57'
          )}
          {renderPerformanceCard(
            'Avg Response Time',
            `${dataStats.averageResponseTime.toFixed(0)}ms`,
            'Average time for data requests'
          )}
        </View>

        {/* Cache Details Section */}
        {cacheStats && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cache Details</Text>
            {renderDataCard(
              'Cached Files',
              cacheStats.totalFiles.toString(),
              `${formatBytes(cacheStats.totalSizeBytes)} total size`
            )}
            {renderDataCard(
              'Cached URLs',
              cacheStats.urlCache?.cachedUrls?.toString() || '0',
              'Firebase URLs in memory'
            )}
            {cacheStats.urlCache?.urlCacheFile?.exists && (
              <View style={styles.cacheFileInfo}>
                <Text style={styles.cacheFileTitle}>URL Cache File</Text>
                <Text style={styles.cacheFileSize}>
                  Size: {cacheStats.urlCache.urlCacheFile.sizeKB} KB
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Last Updated */}
        {dataStats.lastUpdated && (
          <View style={styles.lastUpdatedContainer}>
            <Text style={styles.lastUpdatedText}>
              Last updated: {new Date(dataStats.lastUpdated).toLocaleString()}
            </Text>
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleRefresh}
            activeOpacity={0.7}
          >
            <Text style={styles.actionButtonText}>Refresh Data</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.actionButton, styles.clearButton]}
            onPress={handleClearAllData}
            activeOpacity={0.7}
          >
            <Text style={[styles.actionButtonText, styles.clearButtonText]}>
              Clear All Data
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingBottom: 120, // Increased padding for iOS home indicator + tab bar
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: Colors.textSecondary,
  },
  header: {
    marginBottom: 30,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 5,
  },
  headerSubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  errorContainer: {
    backgroundColor: '#FFE5E5',
    padding: 15,
    borderRadius: 8,
    marginBottom: 20,
  },
  errorText: {
    color: '#D32F2F',
    fontSize: 14,
  },
  section: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 15,
  },
  dataCard: {
    backgroundColor: Colors.surface,
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    borderLeftWidth: 4,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  dataTitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 5,
  },
  dataValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 3,
  },
  dataSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  performanceCard: {
    backgroundColor: Colors.surface,
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    borderLeftWidth: 4,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  performanceTitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 5,
  },
  performanceValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 3,
  },
  performanceSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  cacheFileInfo: {
    backgroundColor: Colors.surface,
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#6C5CE7',
  },
  cacheFileTitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 5,
  },
  cacheFileSize: {
    fontSize: 16,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  lastUpdatedContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  lastUpdatedText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  actionButton: {
    flex: 1,
    backgroundColor: Colors.primary,
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  actionButtonText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
  clearButton: {
    backgroundColor: '#FF6B6B',
  },
  clearButtonText: {
    color: Colors.white,
  },
});

export default FirebaseDataScreen; 