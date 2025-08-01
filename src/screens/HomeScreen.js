import React, { useState, useEffect, useCallback, useRef, useMemo, useReducer } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Dimensions,
  FlatList,
  Alert,
  ActivityIndicator,
  RefreshControl,
  AppState,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { Colors } from '../constants/Colors';
import ViewToggle from '../components/common/ViewToggle';
import FirebaseService from '../services/FirebaseService';
import Logger from '../utils/Logger';
import useNetworkStatus from '../hooks/useNetworkStatus';

// =============================================
// ERROR BOUNDARY COMPONENT
// =============================================
class HomeErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    Logger.error('Home Screen Error Boundary', { error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.container}>
          <View style={styles.errorContainer}>
            <Text style={styles.errorIcon}>💥</Text>
            <Text style={styles.errorTitle}>Something went wrong</Text>
            <Text style={styles.errorMessage}>
              The home screen encountered an unexpected error. Please restart the app.
            </Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => this.setState({ hasError: false, error: null })}
            >
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}

// =============================================
// STATE REDUCER FOR BETTER STATE MANAGEMENT
// =============================================
const initialState = {
  viewMode: 'list',
  occasions: [],
  loading: true,
  refreshing: false,
  error: null,
  lastRefresh: null,
  cacheStats: null,
};

const stateReducer = (state, action) => {
  switch (action.type) {
    case 'SET_VIEW_MODE':
      return { ...state, viewMode: action.payload };
    case 'SET_LOADING':
      return { ...state, loading: action.payload, error: null };
    case 'SET_REFRESHING':
      return { ...state, refreshing: action.payload };
    case 'SET_OCCASIONS':
      return { 
        ...state, 
        occasions: action.payload, 
        loading: false, 
        refreshing: false,
        error: null,
        lastRefresh: new Date().toISOString()
      };
    case 'SET_ERROR':
      return { 
        ...state, 
        error: action.payload, 
        loading: false, 
        refreshing: false 
      };
    case 'SET_CACHE_STATS':
      return { ...state, cacheStats: action.payload };
    case 'SET_LAST_REFRESH':
      return { ...state, lastRefresh: action.payload };
    case 'RESET':
      return initialState;
    default:
      return state;
  }
};

// =============================================
// MAIN HOME SCREEN COMPONENT
// =============================================
const HomeScreen = ({ navigation }) => {
  // Hooks with debouncing
  const { isConnected, connectionType } = useNetworkStatus(1000); // 1 second debounce
  const insets = useSafeAreaInsets();
  const [dimensions, setDimensions] = useState(Dimensions.get('window'));
  
  // Refs to prevent memory leaks and stale closures
  const isMountedRef = useRef(true);
  const refreshTimeoutRef = useRef(null);
  const backgroundRefreshRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);
  const activeRequestsRef = useRef(new Map());
  
  // State management with useReducer
  const [state, dispatch] = useReducer(stateReducer, initialState);
  const [appState, setAppState] = useState(AppState.currentState);

  if (__DEV__) {
    Logger.debug('HomeScreen initialized', { 
      isConnected, 
      connectionType, 
      viewMode: state.viewMode 
    });
  }

  // =============================================
  // DIMENSION CHANGE HANDLER
  // =============================================
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setDimensions(window);
    });

    return () => subscription?.remove();
  }, []);

  // =============================================
  // CACHE STATS LOADER
  // =============================================
  const loadCacheStats = useCallback(async () => {
    if (!isMountedRef.current) return;
    
    try {
      const stats = await FirebaseService.getCacheStats();
      if (isMountedRef.current) {
        dispatch({ type: 'SET_CACHE_STATS', payload: stats });
      }
    } catch (error) {
      Logger.warn('Failed to load cache stats', error);
    }
  }, []);

  // =============================================
  // OPTIMIZED ALBUM LOADING WITH RACE CONDITION PROTECTION
  // =============================================
  const loadAlbums = useCallback(async (options = {}) => {
    const {
      forceRefresh = false,
      showLoading = true,
      silentRefresh = false
    } = options;

    if (!isMountedRef.current) return;

    const requestKey = `home_albums_${forceRefresh}_${silentRefresh}`;
    
    // Race condition protection: Prevent duplicate requests
    if (activeRequestsRef.current.has(requestKey)) {
      if (__DEV__) {
        Logger.debug('Request already in progress, skipping duplicate');
      }
      return;
    }
    
    activeRequestsRef.current.set(requestKey, true);

    const startTime = Date.now();
    
    try {
      // Clear any existing timeout
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }

      // Update loading state using dispatch
      if (showLoading && !silentRefresh) {
        if (state.occasions.length === 0) {
          dispatch({ type: 'SET_LOADING', payload: true });
        } else {
          dispatch({ type: 'SET_REFRESHING', payload: true });
        }
      }

      Logger.info('Loading albums from Firebase', { 
        forceRefresh, 
        silentRefresh,
        cachedCount: state.occasions.length 
      });

      // Load albums with proper error handling
      const albums = await FirebaseService.getAlbums(forceRefresh);

      if (!isMountedRef.current) return;

      // Validate response
      if (!Array.isArray(albums)) {
        throw new Error('Invalid response format from Firebase Service');
      }

      // Sort albums consistently
      const sortedAlbums = albums.sort((a, b) => {
        // Sort by name, but put albums with more photos first if names are similar
        const nameComparison = a.name.localeCompare(b.name);
        if (nameComparison === 0) {
          return b.count - a.count; // More photos first
        }
        return nameComparison;
      });

      dispatch({ type: 'SET_OCCASIONS', payload: sortedAlbums });

      // Background tasks after successful load
      setTimeout(() => {
        if (isMountedRef.current) {
          // Load cache stats
          loadCacheStats();
          
          // Preload thumbnails for first few albums
          if (sortedAlbums.length > 0 && isConnected) {
            backgroundRefreshRef.current = setTimeout(() => {
              sortedAlbums.slice(0, 5).forEach(album => {
                FirebaseService.preloadImages(album.id, 3)
                  .catch(error => {
                    if (__DEV__) {
                      Logger.debug('Thumbnail preload failed', error);
                    }
                  });
              });
            }, 2000);
          }
        }
      }, 100);

      if (__DEV__) {
        Logger.performance('Album loading completed', startTime);
      }

    } catch (error) {
      if (!isMountedRef.current) return;

      Logger.error('Failed to load albums', error);

      // Better error categorization
      let userMessage = 'Failed to load albums. ';
      let errorDetails = '';
      
      if (!isConnected) {
        errorDetails = `No internet connection. Please check your ${connectionType || 'network'} connection.`;
      } else if (error?.code === 'storage/unauthorized') {
        errorDetails = 'Access denied. Please check Firebase permissions.';
      } else if (error?.code === 'storage/object-not-found') {
        errorDetails = 'Storage location not found. Please check Firebase configuration.';
      } else if (error?.message?.toLowerCase().includes('timeout')) {
        errorDetails = 'Request timed out. Please try again.';
      } else if (error?.message?.toLowerCase().includes('network')) {
        errorDetails = 'Network error occurred. Please check your connection.';
      } else {
        errorDetails = 'An unexpected error occurred. Please try again.';
      }

      const fullErrorMessage = userMessage + errorDetails;

      dispatch({ type: 'SET_ERROR', payload: fullErrorMessage });

      // Only show alert for critical errors, not during silent refresh
      if (!silentRefresh && state.occasions.length === 0) {
        refreshTimeoutRef.current = setTimeout(() => {
          if (isMountedRef.current) {
            Alert.alert(
              'Loading Error',
              fullErrorMessage,
              [
                { 
                  text: 'Retry', 
                  onPress: () => loadAlbums({ forceRefresh: true })
                },
                { 
                  text: 'Cancel', 
                  style: 'cancel' 
                }
              ]
            );
          }
        }, 500);
      }
    } finally {
      // Clear the active request
      activeRequestsRef.current.delete(requestKey);
    }
  }, [isConnected, connectionType, state.occasions.length, loadCacheStats]);

  // =============================================
  // REFRESH HANDLER
  // =============================================
  const handleRefresh = useCallback(async () => {
    if (!isMountedRef.current || state.refreshing) return;
    
    Logger.info('Manual refresh triggered');
    await loadAlbums({ forceRefresh: true, showLoading: true });
  }, [loadAlbums, state.refreshing]);

  // =============================================
  // VIEW MODE CHANGE HANDLER
  // =============================================
  const handleViewModeChange = useCallback((newMode) => {
    if (['list', 'grid'].includes(newMode) && newMode !== state.viewMode) {
      dispatch({ type: 'SET_VIEW_MODE', payload: newMode });
      if (__DEV__) {
        Logger.debug('View mode changed', { newMode });
      }
    }
  }, [state.viewMode]);

  // =============================================
  // NAVIGATION HANDLER
  // =============================================
  const navigateToGallery = useCallback((occasion) => {
    if (!occasion || !occasion.id) {
      Logger.error('Invalid occasion data', occasion);
      Alert.alert('Error', 'Invalid album data. Please try refreshing.');
      return;
    }

    Logger.info('Navigating to gallery', { 
      albumId: occasion.id, 
      albumName: occasion.name 
    });

    navigation.navigate('Gallery', {
      occasionId: occasion.id,
      occasionName: occasion.name,
      occasionData: occasion,
    });
  }, [navigation]);

  // =============================================
  // CACHE MANAGEMENT
  // =============================================
  const handleClearCache = useCallback(async () => {
    if (!state.cacheStats || state.cacheStats.totalFiles === 0) {
      Alert.alert('Info', 'No cache to clear.');
      return;
    }

    Alert.alert(
      'Clear Cache',
      `This will clear ${state.cacheStats.totalSizeMB}MB of cached data. You'll need to re-download images when viewing albums.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Cache',
          style: 'destructive',
          onPress: async () => {
            try {
              await FirebaseService.clearCache();
              await loadCacheStats();
              Alert.alert('Success', 'Cache cleared successfully');
            } catch (error) {
              Logger.error('Failed to clear cache', error);
              Alert.alert('Error', 'Failed to clear cache. Please try again.');
            }
          }
        }
      ]
    );
  }, [state.cacheStats, loadCacheStats]);

  // =============================================
  // APP STATE CHANGE HANDLER
  // =============================================
  const handleAppStateChange = useCallback((nextAppState) => {
    if (!isMountedRef.current) return;

    const previousAppState = appStateRef.current;
    appStateRef.current = nextAppState;
    setAppState(nextAppState);

    // App came to foreground from background
    if (previousAppState.match(/inactive|background/) && nextAppState === 'active') {
      if (__DEV__) {
        Logger.debug('App returned to foreground');
      }
      
      // Check if we should refresh (if last refresh was more than 5 minutes ago)
      if (state.lastRefresh) {
        const timeSinceRefresh = Date.now() - new Date(state.lastRefresh).getTime();
        const FIVE_MINUTES = 5 * 60 * 1000;
        
        if (timeSinceRefresh > FIVE_MINUTES && isConnected) {
          Logger.info('Auto-refreshing after background return');
          loadAlbums({ silentRefresh: true });
        }
      }
    }
  }, [state.lastRefresh, isConnected, loadAlbums]);

  // =============================================
  // COMPONENT LIFECYCLE MANAGEMENT
  // =============================================
  useEffect(() => {
    isMountedRef.current = true;
    
    // Initial load
    loadAlbums({ showLoading: true });
    
    // Set up app state listener
    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
    
    // Handle Android back button
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      // Allow default back behavior (exit app)
      return false;
    });

    return () => {
      isMountedRef.current = false;
      appStateSubscription?.remove();
      backHandler.remove();
      
      // Clear timeouts
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
      if (backgroundRefreshRef.current) {
        clearTimeout(backgroundRefreshRef.current);
        backgroundRefreshRef.current = null;
      }
      
      // Clear any active requests
      activeRequestsRef.current.clear();
      
      // Reset state
      dispatch({ type: 'RESET' });
    };
  }, [loadAlbums, handleAppStateChange]);

  // =============================================
  // MEMOIZED COMPONENTS AND VALUES
  // =============================================
  
  // Dynamic styles with safe area handling
  const dynamicStyles = useMemo(() => ({
    container: {
      ...styles.container,
      paddingTop: insets.top,
    },
    offlineBar: {
      ...styles.offlineBar,
      marginTop: 12 + insets.top,
    }
  }), [insets]);

  // Memoized list card renderer
  const renderListCard = useCallback((occasion) => (
    <TouchableOpacity
      key={`list_${occasion.id}`}
      style={[styles.listCard, { borderLeftColor: occasion.color || Colors.primary }]}
      onPress={() => navigateToGallery(occasion)}
      activeOpacity={0.7}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={`Open ${occasion.name} album with ${occasion.count} photos`}
    >
      <View style={styles.albumContent}>
        <View style={styles.albumHeader}>
          <View style={[styles.albumIcon, { backgroundColor: occasion.color || Colors.primary }]}>
            <Text style={styles.albumIconText}>📸</Text>
          </View>
          <View style={styles.albumInfo}>
            <Text style={styles.albumName} numberOfLines={2}>
              {occasion.name}
            </Text>
            <Text style={styles.albumDescription} numberOfLines={2}>
              {occasion.description || `${occasion.count} beautiful memories`}
            </Text>
          </View>
        </View>
        
        <View style={styles.albumFooter}>
          <Text style={styles.photoCount}>
            {occasion.count} photo{occasion.count !== 1 ? 's' : ''}
          </Text>
          <Text style={styles.albumDate}>
            {occasion.date || 'Recent'}
          </Text>
        </View>
        
        {/* Show cached indicator */}
        {occasion.isCached && (
          <View style={styles.cachedIndicator}>
            <Text style={styles.cachedText}>📦</Text>
          </View>
        )}
      </View>
      
      <View style={styles.arrowContainer}>
        <Text style={styles.arrow}>›</Text>
      </View>
    </TouchableOpacity>
  ), [navigateToGallery]);

  // Memoized grid card renderer with proper key
  const renderGridCard = useCallback(({ item: occasion, index }) => {
    const cardWidth = (dimensions.width - 60) / 2; // 2 columns with margins
    
    return (
      <TouchableOpacity
        key={`grid_${occasion.id}_${index}`}
        style={[styles.gridCard, { 
          width: cardWidth, 
          backgroundColor: occasion.color || Colors.primary 
        }]}
        onPress={() => navigateToGallery(occasion)}
        activeOpacity={0.8}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={`Open ${occasion.name} album with ${occasion.count} photos`}
      >
        <View style={styles.gridCardOverlay}>
          <Text style={styles.gridIcon}>📸</Text>
          <Text style={styles.gridAlbumName} numberOfLines={2}>
            {occasion.name}
          </Text>
          <Text style={styles.gridPhotoCount}>
            {occasion.count} photo{occasion.count !== 1 ? 's' : ''}
          </Text>
          
          {/* Cached indicator */}
          {occasion.isCached && (
            <View style={styles.gridCachedIndicator}>
              <Text style={styles.gridCachedText}>📦</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  }, [navigateToGallery, dimensions.width]);

  // Memoized add album card
  const AddAlbumCard = useMemo(() => (
    <TouchableOpacity 
      style={styles.addAlbumCard}
      onPress={() => {
        Alert.alert(
          'Create Album',
          'To create a new album, add a folder with photos to your Firebase Storage.',
          [{ text: 'OK' }]
        );
      }}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel="Create new album"
    >
      <Text style={styles.addAlbumIcon}>＋</Text>
      <Text style={styles.addAlbumText}>Create New Album</Text>
    </TouchableOpacity>
  ), []);

  // Memoized empty state
  const EmptyState = useMemo(() => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>📱</Text>
      <Text style={styles.emptyTitle}>No Albums Found</Text>
      <Text style={styles.emptyMessage}>
        Add some photo folders to your Firebase Storage to see them here.
      </Text>
      <TouchableOpacity
        style={styles.refreshButton}
        onPress={() => loadAlbums({ forceRefresh: true })}
        disabled={state.loading || state.refreshing}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel="Refresh to check for albums"
      >
        <Text style={styles.refreshButtonText}>
          {state.loading || state.refreshing ? '🔄 Loading...' : '🔄 Refresh'}
        </Text>
      </TouchableOpacity>
    </View>
  ), [loadAlbums, state.loading, state.refreshing]);

  // Memoized key extractor and item separator
  const keyExtractor = useCallback((item, index) => `${item.id}_${index}`, []);
  const ItemSeparator = useMemo(() => () => <View style={{ height: 16 }} />, []);

  // =============================================
  // RENDER STATES
  // =============================================
  
  // Loading state
  if (state.loading && state.occasions.length === 0) {
    return (
      <SafeAreaView style={dynamicStyles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading your albums...</Text>
          <Text style={styles.loadingSubtext}>
            {state.cacheStats?.totalFiles > 0 
              ? `Checking ${state.cacheStats.totalFiles} cached photos`
              : 'Fetching albums from Firebase Storage'
            }
          </Text>
          
          <Text style={styles.connectionStatus}>
            📡 {isConnected 
              ? `Connected via ${connectionType}` 
              : 'Offline mode'
            }
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // Error state
  if (state.error && state.occasions.length === 0) {
    return (
      <SafeAreaView style={dynamicStyles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.errorTitle}>Failed to Load Albums</Text>
          <Text style={styles.errorMessage}>{state.error}</Text>
          
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadAlbums({ forceRefresh: true })}
            disabled={state.loading}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Retry loading albums"
          >
            <Text style={styles.retryButtonText}>
              {state.loading ? 'Loading...' : 'Try Again'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // =============================================
  // MAIN RENDER
  // =============================================
  return (
    <SafeAreaView style={dynamicStyles.container}>
      {/* Enhanced Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.headerLeft}>
            <Text style={styles.welcomeText}>Welcome back! 👋</Text>
            <Text style={styles.subtitle}>
              Your memories are waiting
              {!isConnected && ' (Offline)'}
            </Text>
          </View>
          <ViewToggle viewMode={state.viewMode} onViewModeChange={handleViewModeChange} />
        </View>

        {/* Cache info bar */}
        {state.cacheStats && state.cacheStats.totalFiles > 0 && (
          <TouchableOpacity 
            style={styles.cacheInfoBar}
            onPress={handleClearCache}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={`Cache info: ${state.cacheStats.totalFiles} photos, ${state.cacheStats.totalSizeMB}MB. Tap to clear cache.`}
          >
            <Text style={styles.cacheInfoText}>
              📦 {state.cacheStats.totalFiles} photos cached ({state.cacheStats.totalSizeMB}MB)
            </Text>
            <Text style={styles.cacheInfoAction}>Tap to clear</Text>
          </TouchableOpacity>
        )}

        {/* Offline indicator */}
        {!isConnected && (
          <View style={styles.offlineBar}>
            <Text style={styles.offlineText}>
              📴 You're offline - Showing cached albums only
            </Text>
          </View>
        )}
      </View>

      {/* Content based on view mode */}
      {state.viewMode === 'list' ? (
        // List View
        <ScrollView
          style={styles.albumList}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            state.occasions.length === 0 && styles.scrollContentEmpty
          ]}
          refreshControl={
            <RefreshControl
              refreshing={state.refreshing}
              onRefresh={handleRefresh}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
              title="Pull to refresh albums"
              titleColor={Colors.textSecondary}
            />
          }
        >
          {state.occasions.length > 0 ? (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Your Albums</Text>
                <Text style={styles.albumCount}>
                  {state.occasions.length} album{state.occasions.length !== 1 ? 's' : ''}
                </Text>
              </View>

              {state.occasions.map(renderListCard)}
              {AddAlbumCard}
            </>
          ) : (
            EmptyState
          )}
        </ScrollView>
      ) : (
        // Grid View
        <View style={styles.gridContainer}>
          {state.occasions.length > 0 ? (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Your Albums</Text>
                <Text style={styles.albumCount}>
                  {state.occasions.length} album{state.occasions.length !== 1 ? 's' : ''}
                </Text>
              </View>
              
              <FlatList
                data={state.occasions}
                renderItem={renderGridCard}
                keyExtractor={keyExtractor}
                numColumns={2}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.gridContent}
                columnWrapperStyle={styles.gridRow}
                ItemSeparatorComponent={ItemSeparator}
                refreshControl={
                  <RefreshControl
                    refreshing={state.refreshing}
                    onRefresh={handleRefresh}
                    colors={[Colors.primary]}
                    tintColor={Colors.primary}
                  />
                }
                ListFooterComponent={() => (
                  <TouchableOpacity 
                    style={[styles.addGridCard, { width: (dimensions.width - 60) / 2 }]}
                    onPress={() => {
                      Alert.alert(
                        'Create Album',
                        'To create a new album, add a folder with photos to your Firebase Storage.',
                        [{ text: 'OK' }]
                      );
                    }}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Create new album"
                  >
                    <Text style={styles.addGridIcon}>＋</Text>
                    <Text style={styles.addGridText}>New Album</Text>
                  </TouchableOpacity>
                )}
                // Performance optimizations
                removeClippedSubviews={true}
                maxToRenderPerBatch={10}
                updateCellsBatchingPeriod={50}
                windowSize={10}
                getItemLayout={(data, index) => ({
                  length: (dimensions.width - 60) / 2,
                  offset: ((dimensions.width - 60) / 2 + 16) * Math.floor(index / 2),
                  index,
                })}
              />
            </>
          ) : (
            EmptyState
          )}
        </View>
      )}

      {/* Loading overlay for refresh */}
      {state.refreshing && state.occasions.length > 0 && (
        <View style={styles.refreshOverlay}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.refreshOverlayText}>Refreshing albums...</Text>
        </View>
      )}
    </SafeAreaView>
  );
};

// =============================================
// STYLES
// =============================================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  
  // Loading states
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  loadingText: {
    fontSize: 16,
    color: Colors.textPrimary,
    marginTop: 16,
    fontWeight: '500',
  },
  loadingSubtext: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  connectionStatus: {
    fontSize: 12,
    color: Colors.textTertiary,
    marginTop: 12,
    textAlign: 'center',
  },
  
  // Error states
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  errorMessage: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  retryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    minWidth: 120,
  },
  retryButtonText: {
    color: Colors.surface,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  
  // Header styles
  header: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    backgroundColor: Colors.surface,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flex: 1,
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  
  // Cache info bar
  cacheInfoBar: {
    backgroundColor: Colors.background,
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cacheInfoText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  cacheInfoAction: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: '500',
  },
  
  // Offline bar
  offlineBar: {
    backgroundColor: '#FF9500',
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  offlineText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  
  // List View Styles
  albumList: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  scrollContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  albumCount: {
    fontSize: 14,
    color: Colors.textTertiary,
  },
  listCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    marginBottom: 16,
    borderLeftWidth: 4,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    position: 'relative',
  },
  albumContent: {
    flex: 1,
    padding: 16,
  },
  albumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  albumIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  albumIconText: {
    fontSize: 18,
  },
  albumInfo: {
    flex: 1,
  },
  albumName: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  albumDescription: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  albumFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  photoCount: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.primary,
  },
  albumDate: {
    fontSize: 12,
    color: Colors.textTertiary,
  },
  cachedIndicator: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  cachedText: {
    fontSize: 10,
  },
  arrowContainer: {
    paddingRight: 20,
  },
  arrow: {
    fontSize: 24,
    color: Colors.textTertiary,
  },
  addAlbumCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    marginTop: 8,
  },
  addAlbumIcon: {
    fontSize: 24,
    color: Colors.textTertiary,
    marginBottom: 8,
  },
  addAlbumText: {
    fontSize: 16,
    color: Colors.textTertiary,
    fontWeight: '500',
  },

  // Grid View Styles
  gridContainer: {
    flex: 1,
    paddingHorizontal: 20,
  },
  gridContent: {
    paddingBottom: 20,
  },
  gridRow: {
    justifyContent: 'space-between',
  },
  gridCard: {
    aspectRatio: 1,
    borderRadius: 12,
    padding: 16,
    justifyContent: 'flex-end',
    marginBottom: 8,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  gridCardOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  gridIcon: {
    fontSize: 24,
    marginBottom: 8,
  },
  gridAlbumName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.surface,
    textAlign: 'center',
    marginBottom: 4,
  },
  gridPhotoCount: {
    fontSize: 12,
    color: Colors.surface,
    opacity: 0.9,
  },
  gridCachedIndicator: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(76, 175, 80, 0.8)',
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  gridCachedText: {
    fontSize: 8,
  },
  addGridCard: {
    aspectRatio: 1,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    marginTop: 8,
  },
  addGridIcon: {
    fontSize: 20,
    color: Colors.textTertiary,
    marginBottom: 4,
  },
  addGridText: {
    fontSize: 12,
    color: Colors.textTertiary,
    fontWeight: '500',
  },

  // Empty state
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
    opacity: 0.5,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  refreshButton: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    minWidth: 140,
  },
  refreshButtonText: {
    color: Colors.primary,
    fontSize: 16,
    fontWeight: '500',
    textAlign: 'center',
  },

  // Refresh overlay
  refreshOverlay: {
    position: 'absolute',
    top: 100,
    left: 0,
    right: 0,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingVertical: 12,
    borderRadius: 20,
    marginHorizontal: 40,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  refreshOverlayText: {
    marginTop: 4,
    color: Colors.textSecondary,
    fontSize: 12,
  },
});

// =============================================
// EXPORT WITH ERROR BOUNDARY
// =============================================
export default function HomeScreenWithErrorBoundary(props) {
  return (
    <HomeErrorBoundary>
      <HomeScreen {...props} />
    </HomeErrorBoundary>
  );
}