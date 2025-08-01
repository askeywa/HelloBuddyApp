import React, { useState, useEffect, useCallback, useRef, useMemo, useReducer } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  BackHandler,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import useNetworkStatus from '../hooks/useNetworkStatus';
import { Colors } from '../constants/Colors';
import ImageGrid from '../components/common/ImageGrid';
import GridHeader from '../components/common/GridHeader';
import ImageViewer from '../components/image/ImageViewer';
import FirebaseService from '../services/FirebaseService';
import Logger from '../utils/Logger';

// =============================================
// ERROR BOUNDARY COMPONENT
// =============================================
class GalleryErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    Logger.error('Gallery Screen Error Boundary', { error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.container}>
          <View style={styles.errorContainer}>
            <Text style={styles.errorIcon}>💥</Text>
            <Text style={styles.errorTitle}>Something went wrong</Text>
            <Text style={styles.errorMessage}>
              The gallery encountered an unexpected error. Please restart the app.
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
  images: [],
  loading: true,
  refreshing: false,
  loadingMore: false,
  error: null,
  gridSize: 3,
  cacheStats: null,
  selectedImages: new Set(),
};

const stateReducer = (state, action) => {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload, error: null };
    case 'SET_REFRESHING':
      return { ...state, refreshing: action.payload };
    case 'SET_LOADING_MORE':
      return { ...state, loadingMore: action.payload };
    case 'SET_IMAGES':
      return { 
        ...state, 
        images: action.payload, 
        loading: false, 
        refreshing: false, 
        loadingMore: false,
        error: null 
      };
    case 'SET_ERROR':
      return { 
        ...state, 
        error: action.payload, 
        loading: false, 
        refreshing: false, 
        loadingMore: false 
      };
    case 'SET_GRID_SIZE':
      return { ...state, gridSize: action.payload };
    case 'SET_CACHE_STATS':
      return { ...state, cacheStats: action.payload };
    case 'SET_SELECTED_IMAGES':
      return { ...state, selectedImages: action.payload };
    case 'TOGGLE_IMAGE_SELECTION':
      const newSelected = new Set(state.selectedImages);
      if (newSelected.has(action.payload)) {
        newSelected.delete(action.payload);
      } else {
        newSelected.add(action.payload);
      }
      return { ...state, selectedImages: newSelected };
    case 'SELECT_ALL':
      return { ...state, selectedImages: new Set(state.images.map(img => img.id)) };
    case 'DESELECT_ALL':
      return { ...state, selectedImages: new Set() };
    case 'RESET':
      return initialState;
    default:
      return state;
  }
};

// =============================================
// MAIN GALLERY SCREEN COMPONENT
// =============================================
const GalleryScreen = ({ route, navigation }) => {
  // Safe parameter extraction with validation
  const routeParams = route.params || {};
  const occasionName = routeParams.occasionName || 'Gallery';
  const occasionData = routeParams.occasionData || {};
  const occasionId = occasionData.id || routeParams.occasionId || 1;
  
  // Validate occasionId is a number
  const validOccasionId = typeof occasionId === 'number' ? occasionId : parseInt(occasionId) || 1;
  
  // Hooks
  const { isConnected, connectionType } = useNetworkStatus(1000); // 1 second debounce
  const insets = useSafeAreaInsets();
  const [dimensions, setDimensions] = useState(Dimensions.get('window'));
  
  // Refs to prevent stale closure issues and memory leaks
  const isMountedRef = useRef(true);
  const loadingTimeoutRef = useRef(null);
  const preloadTimeoutRef = useRef(null);
  const activeRequestsRef = useRef(new Map());
  
  // State management with useReducer
  const [state, dispatch] = useReducer(stateReducer, initialState);
  
  // Image viewer state
  const [imageViewer, setImageViewer] = useState({
    visible: false,
    currentIndex: 0,
  });

  if (__DEV__) {
    Logger.debug('GalleryScreen initialized', { 
      occasionName, 
      occasionId: validOccasionId, 
      isConnected, 
      connectionType 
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
      Logger.error('Error loading cache stats', error);
    }
  }, []);

  // =============================================
  // OPTIMIZED IMAGE LOADING WITH RACE CONDITION PROTECTION
  // =============================================
  const loadImages = useCallback(async (options = {}) => {
    const {
      isInitialLoad = false,
      forceRefresh = false,
      showLoading = true
    } = options;

    if (!isMountedRef.current) return;

    const requestKey = `gallery_${validOccasionId}_${isInitialLoad}_${forceRefresh}`;
    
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
      // Clear any existing loading timeout
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
        loadingTimeoutRef.current = null;
      }

      // Update loading state using dispatch
      if (showLoading) {
        if (isInitialLoad) {
          dispatch({ type: 'SET_LOADING', payload: true });
        } else if (forceRefresh) {
          dispatch({ type: 'SET_REFRESHING', payload: true });
        } else {
          dispatch({ type: 'SET_LOADING_MORE', payload: true });
        }
      }

      Logger.info(`Loading images for album ${validOccasionId}`, {
        isInitialLoad,
        forceRefresh,
        currentImageCount: state.images.length
      });

      // Enhanced Firebase call with proper options
      const newImages = await FirebaseService.getAlbumImages(validOccasionId, {
        quality: isConnected ? 'medium' : 'thumbnail',
        enableOfflineCache: true,
        limit: null
      });

      if (!isMountedRef.current) return;

      // Validate loaded images
      if (!Array.isArray(newImages)) {
        throw new Error('Invalid response from Firebase Service');
      }

      // Update images state using dispatch
      dispatch({ type: 'SET_IMAGES', payload: newImages });

      // Background tasks after successful load
      setTimeout(() => {
        if (isMountedRef.current) {
          loadCacheStats();
          
          // Preload high-quality versions for first few images
          if (newImages.length > 0 && isConnected) {
            preloadTimeoutRef.current = setTimeout(() => {
              FirebaseService.preloadImages(validOccasionId, Math.min(10, newImages.length))
                .catch(error => Logger.warn('Preload failed', error));
            }, 1000);
          }
        }
      }, 100);

      if (__DEV__) {
        Logger.performance('Image loading completed', startTime);
      }
      
    } catch (error) {
      if (!isMountedRef.current) return;
      
      Logger.error('Failed to load images', error);
      
      // Better error categorization and user messaging
      let userMessage = 'Failed to load photos. ';
      let errorDetails = '';
      
      if (!isConnected) {
        errorDetails = `No internet connection. Please check your ${connectionType || 'network'} connection and try again.`;
      } else if (error?.code === 'storage/unauthorized') {
        errorDetails = 'Access denied. Please check app permissions.';
      } else if (error?.code === 'storage/object-not-found') {
        errorDetails = 'Album not found. It may have been moved or deleted.';
      } else if (error?.message?.toLowerCase().includes('timeout')) {
        errorDetails = 'Request timed out. Please try again.';
      } else if (error?.message?.toLowerCase().includes('network')) {
        errorDetails = 'Network error. Please check your connection.';
      } else {
        errorDetails = 'An unexpected error occurred. Please try again.';
      }
      
      const fullErrorMessage = userMessage + errorDetails;
      
      dispatch({ type: 'SET_ERROR', payload: fullErrorMessage });

      // Only show alert if no images are loaded
      if (state.images.length === 0) {
        loadingTimeoutRef.current = setTimeout(() => {
          if (isMountedRef.current) {
            Alert.alert(
              'Loading Error',
              fullErrorMessage,
              [
                { 
                  text: 'Retry', 
                  onPress: () => loadImages({ isInitialLoad: true })
                },
                { 
                  text: 'Go Back', 
                  onPress: () => navigation.goBack(),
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
  }, [validOccasionId, isConnected, connectionType, loadCacheStats, state.images.length, navigation]);

  // =============================================
  // REFRESH HANDLER
  // =============================================
  const handleRefresh = useCallback(async () => {
    if (!isMountedRef.current || state.refreshing) return;
    
    Logger.info('Manual refresh triggered');
    
    // Force refresh albums cache first
    try {
      await FirebaseService.getAlbums(true);
    } catch (error) {
      Logger.warn('Failed to refresh albums cache', error);
    }
    
    await loadImages({ 
      isInitialLoad: false, 
      forceRefresh: true 
    });
  }, [loadImages, state.refreshing]);

  // =============================================
  // IMAGE INTERACTION HANDLERS
  // =============================================
  const handleImagePress = useCallback((image, index) => {
    if (!image || index < 0) {
      Logger.warn('Invalid image press', { image, index });
      return;
    }
    
    if (__DEV__) {
      Logger.debug('Image pressed', { filename: image.filename, index });
    }
    
    setImageViewer({
      visible: true,
      currentIndex: index
    });
  }, []);

  const handleCloseImageViewer = useCallback(() => {
    setImageViewer(prev => ({ ...prev, visible: false }));
  }, []);

  const handleImageChange = useCallback((newIndex) => {
    if (newIndex >= 0 && newIndex < state.images.length) {
      setImageViewer(prev => ({ ...prev, currentIndex: newIndex }));
    }
  }, [state.images.length]);

  // =============================================
  // SELECTION HANDLERS WITH DISPATCH
  // =============================================
  const toggleImageSelection = useCallback((imageId) => {
    dispatch({ type: 'TOGGLE_IMAGE_SELECTION', payload: imageId });
  }, []);

  const handleSelectAll = useCallback(() => {
    dispatch({ type: 'SELECT_ALL' });
  }, []);

  const handleDeselectAll = useCallback(() => {
    dispatch({ type: 'DESELECT_ALL' });
  }, []);

  // =============================================
  // GRID SIZE CHANGE HANDLER
  // =============================================
  const handleGridSizeChange = useCallback((newSize) => {
    if (newSize >= 2 && newSize <= 4) {
      dispatch({ type: 'SET_GRID_SIZE', payload: newSize });
      if (__DEV__) {
        Logger.debug('Grid size changed', { newSize });
      }
    }
  }, []);

  // =============================================
  // CACHE MANAGEMENT
  // =============================================
  const handleClearCache = useCallback(async () => {
    if (!state.cacheStats) return;
    
    Alert.alert(
      'Clear Cache',
      `This will clear ${state.cacheStats.totalSizeMB}MB of cached photos. You'll need to re-download them when viewing.`,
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
  // MAIN COMPONENT LIFECYCLE
  // =============================================
  useEffect(() => {
    isMountedRef.current = true;
    
    // Load images on mount
    loadImages({ isInitialLoad: true });
    
    // Handle Android back button
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (imageViewer.visible) {
        handleCloseImageViewer();
        return true;
      }
      return false;
    });

    return () => {
      isMountedRef.current = false;
      backHandler.remove();
      
      // Clear timeouts
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
        loadingTimeoutRef.current = null;
      }
      if (preloadTimeoutRef.current) {
        clearTimeout(preloadTimeoutRef.current);
        preloadTimeoutRef.current = null;
      }
      
      // Clear any active requests
      activeRequestsRef.current.clear();
      
      // Reset state
      dispatch({ type: 'RESET' });
    };
  }, [validOccasionId, imageViewer.visible, handleCloseImageViewer, loadImages]);

  // =============================================
  // MEMOIZED COMPUTED VALUES
  // =============================================
  const selectedCount = useMemo(() => state.selectedImages.size, [state.selectedImages]);
  
  const imagesWithSelection = useMemo(() => 
    state.images.map(image => ({
      ...image,
      isSelected: state.selectedImages.has(image.id)
    })), 
    [state.images, state.selectedImages]
  );

  // Dynamic styles with safe area handling
  const dynamicStyles = useMemo(() => ({
    container: {
      ...styles.container,
      paddingTop: insets.top,
    },
    offlineBar: {
      ...styles.offlineBar,
      paddingTop: insets.top + 8,
    },
    selectionActionBar: {
      ...styles.selectionActionBar,
      paddingBottom: insets.bottom + 16,
    }
  }), [insets]);

  // =============================================
  // RENDER STATES
  // =============================================
  
  // Loading state
  if (state.loading && state.images.length === 0) {
    return (
      <SafeAreaView style={dynamicStyles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading photos...</Text>
          <Text style={styles.loadingSubtext}>
            {state.cacheStats?.totalFiles > 0 
              ? `Checking cache (${state.cacheStats.totalFiles} photos cached)` 
              : 'Downloading photos from Firebase Storage'
            }
          </Text>
          
          <Text style={styles.connectionStatus}>
            📡 {isConnected 
              ? `Connected via ${connectionType}` 
              : 'Offline - Using cached photos'
            }
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // Error state with retry
  if (state.error && state.images.length === 0) {
    return (
      <SafeAreaView style={dynamicStyles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.errorTitle}>Failed to load photos</Text>
          <Text style={styles.errorMessage}>{state.error}</Text>
          
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadImages({ isInitialLoad: true })}
            disabled={state.loading}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Retry loading photos"
          >
            <Text style={styles.retryButtonText}>
              {state.loading ? 'Loading...' : 'Try Again'}
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.goBackButton}
            onPress={() => navigation.goBack()}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Go back to previous screen"
          >
            <Text style={styles.goBackButtonText}>← Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Empty album state
  if (!state.loading && state.images.length === 0) {
    return (
      <SafeAreaView style={dynamicStyles.container}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>📷</Text>
          <Text style={styles.emptyTitle}>No Photos Found</Text>
          <Text style={styles.emptyMessage}>
            This album appears to be empty. Add some photos to Firebase Storage in the "{occasionData.folderName || occasionName}" folder.
          </Text>
          
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={() => loadImages({ isInitialLoad: true, forceRefresh: true })}
            disabled={state.refreshing}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Refresh to check for new photos"
          >
            <Text style={styles.refreshButtonText}>
              {state.refreshing ? '🔄 Refreshing...' : '🔄 Refresh'}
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
      <GridHeader
        photoCount={state.images.length}
        selectedCount={selectedCount}
        onSelectAll={handleSelectAll}
        onDeselectAll={handleDeselectAll}
        gridSize={state.gridSize}
        onGridSizeChange={handleGridSizeChange}
      />
      
      {/* Enhanced Image Grid */}
      <ImageGrid
        images={imagesWithSelection}
        onImagePress={handleImagePress}
        numColumns={state.gridSize}
        onRefresh={handleRefresh}
        refreshing={state.refreshing}
        loading={state.loadingMore}
        toggleImageSelection={toggleImageSelection}
        dimensions={dimensions}
      />

      {/* Enhanced Image Viewer */}
      <ImageViewer
        visible={imageViewer.visible}
        images={state.images}
        initialIndex={imageViewer.currentIndex}
        onClose={handleCloseImageViewer}
        onImageChange={handleImageChange}
      />

      {/* Enhanced Cache Status */}
      {state.cacheStats && (
        <TouchableOpacity 
          style={styles.cacheStatusBar}
          onPress={handleClearCache}
          activeOpacity={0.8}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={`Cache info: ${state.cacheStats.totalFiles} files, ${state.cacheStats.totalSizeMB}MB. Tap to clear cache.`}
        >
          <Text style={styles.cacheStatusText}>
            📦 {state.cacheStats.totalFiles} • {state.cacheStats.totalSizeMB}MB
          </Text>
          {!isConnected && (
            <Text style={styles.offlineIndicator}>📴 Offline</Text>
          )}
        </TouchableOpacity>
      )}

      {/* Network status indicator */}
      {!isConnected && (
        <View style={dynamicStyles.offlineBar}>
          <Text style={styles.offlineText}>
            📴 You're offline - Showing cached photos only
          </Text>
        </View>
      )}

      {/* Loading more indicator */}
      {state.loadingMore && (
        <View style={styles.loadingMoreContainer}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.loadingMoreText}>Loading more photos...</Text>
        </View>
      )}

      {/* Selection action bar */}
      {selectedCount > 0 && (
        <View style={dynamicStyles.selectionActionBar}>
          <Text style={styles.selectionText}>
            {selectedCount} photo{selectedCount !== 1 ? 's' : ''} selected
          </Text>
          <View style={styles.selectionActions}>
            <TouchableOpacity 
              style={styles.actionButton}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`Share ${selectedCount} selected photos`}
            >
              <Text style={styles.actionButtonText}>Share</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.actionButton}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`Download ${selectedCount} selected photos`}
            >
              <Text style={styles.actionButtonText}>Download</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.actionButton}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${selectedCount} selected photos`}
            >
              <Text style={styles.actionButtonText}>Delete</Text>
            </TouchableOpacity>
          </View>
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
    lineHeight: 20,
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
    marginBottom: 12,
    minWidth: 120,
  },
  retryButtonText: {
    color: Colors.surface,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  goBackButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  goBackButtonText: {
    color: Colors.textSecondary,
    fontSize: 16,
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
  
  // Cache status bar
  cacheStatusBar: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
    maxWidth: 150,
  },
  cacheStatusText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  offlineIndicator: {
    color: '#FF9500',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 2,
  },
  
  // Offline bar
  offlineBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FF9500',
    paddingVertical: 8,
    paddingHorizontal: 16,
    zIndex: 1000,
  },
  offlineText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  
  // Loading more
  loadingMoreContainer: {
    position: 'absolute',
    bottom: 80,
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
  loadingMoreText: {
    marginTop: 4,
    color: Colors.textSecondary,
    fontSize: 12,
  },
  
  // Selection action bar
  selectionActionBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: 20,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 8,
  },
  selectionText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  selectionActions: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  actionButtonText: {
    color: Colors.surface,
    fontSize: 14,
    fontWeight: '500',
  },
});

// =============================================
// EXPORT WITH ERROR BOUNDARY
// =============================================
export default function GalleryScreenWithErrorBoundary(props) {
  return (
    <GalleryErrorBoundary>
      <GalleryScreen {...props} />
    </GalleryErrorBoundary>
  );
}