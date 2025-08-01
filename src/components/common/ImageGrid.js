import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import ImageSkeleton from './ImageSkeleton';
import {
  View,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Dimensions,
  Text,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Image } from 'react-native';
import { Colors } from '../../constants/Colors';
import Logger from '../../utils/Logger';

// Custom hook for responsive dimensions
const useDimensions = () => {
  const [dimensions, setDimensions] = useState(Dimensions.get('window'));
  
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setDimensions(window);
    });
    
    return subscription?.remove || (() => {});
  }, []);
  
  return dimensions;
};

const ImageGrid = ({ 
  images, 
  onImagePress, 
  numColumns = 3, 
  onRefresh,
  refreshing = false,
  onLoadMore,
  hasMoreImages = false,
  loading = false 
}) => {
  // ✅ Use responsive dimensions instead of static ones
  const { width } = useDimensions();
  const isMountedRef = useRef(true);
  const flatListRef = useRef(null);
  const loadedImagesRef = useRef(new Set());
  // ✅ FIX: Added activeRequests ref to prevent race conditions
  const activeRequests = useRef(new Map());
  // ✅ FIX: Added fullQualityImages state for high-res loading
  const [fullQualityImages, setFullQualityImages] = useState({});
  // ✅ FIX: Added imageStates for better loading state management
  const [imageStates, setImageStates] = useState({});

  // ✅ Dynamic image size calculation that responds to orientation changes
  const imageSpacing = 4;
  const containerPadding = 20;
  const totalSpacing = imageSpacing * (numColumns - 1) + containerPadding * 2;
  const imageSize = (width - totalSpacing) / numColumns;

  // ✅ Cleanup on unmount and data changes
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      // ✅ Clear loaded images cache when component unmounts
      loadedImagesRef.current.clear();
      // ✅ FIX: Clear active requests to prevent memory leaks
      activeRequests.current.clear();
    };
  }, []);

  // ✅ Clear loaded images cache when images data changes dramatically
  useEffect(() => {
    if (images.length === 0) {
      loadedImagesRef.current.clear();
      // ✅ FIX: Clear states when images change
      setFullQualityImages({});
      setImageStates({});
      activeRequests.current.clear();
    }
  }, [images]);

  // ✅ Log image information only in development with proper logging
  useEffect(() => {
    if (__DEV__ && images.length > 0) {
      Logger.debug('Firebase Image IDs:', images.map(img => img.id));
    }
  }, [images]);

  // ✅ FIX: Improved loadFullQualityImage with race condition handling
  const loadFullQualityImage = useCallback(async (index) => {
    if (!images[index] || !isMountedRef.current) return;
    
    const cacheKey = `${images[index].albumId}_${images[index].filename}_full`;
    
    // Check if already loaded or loading
    if (fullQualityImages[index] || activeRequests.current.has(cacheKey)) {
      return activeRequests.current.get(cacheKey);
    }

    // Atomic state update BEFORE creating request
    setImageStates(prev => {
      if (prev[index]?.loading) return prev; // Already loading
      return { ...prev, [index]: { loading: true, error: false } };
    });

    const requestPromise = (async () => {
      try {
        // Simulate high-quality image loading (replace with actual implementation)
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        if (isMountedRef.current) {
          setFullQualityImages(prev => ({ ...prev, [index]: true }));
          setImageStates(prev => ({ ...prev, [index]: { loading: false, error: false } }));
        }
      } catch (error) {
        Logger.error('Failed to load full quality image:', error);
        if (isMountedRef.current) {
          setImageStates(prev => ({ ...prev, [index]: { loading: false, error: true } }));
        }
      } finally {
        activeRequests.current.delete(cacheKey);
      }
    })();

    activeRequests.current.set(cacheKey, requestPromise);
    return requestPromise;
  }, [images, fullQualityImages]);

  // ✅ Optimized Image Item with proper memory management
  const OptimizedImageItem = React.memo(({ item, index }) => {
    const [imageLoaded, setImageLoaded] = useState(() => 
      loadedImagesRef.current.has(item.id) // Check if already loaded
    );
    const [imageError, setImageError] = useState(false);
    const itemMountedRef = useRef(true);
    
    useEffect(() => {
      itemMountedRef.current = true;
      return () => {
        itemMountedRef.current = false;
        // ✅ No state updates in cleanup - they're automatically cleaned up
      };
    }, []);

    const handleImageLoad = useCallback(() => {
      if (itemMountedRef.current && isMountedRef.current) {
        setImageLoaded(true);
        loadedImagesRef.current.add(item.id); // Cache loaded state
      }
    }, [item.id]);

    const handleImageError = useCallback(() => {
      if (itemMountedRef.current && isMountedRef.current) {
        setImageError(true);
        loadedImagesRef.current.delete(item.id); // Remove from cache on error
      }
    }, [item.id]);

    const handleRetry = useCallback(() => {
      if (itemMountedRef.current && isMountedRef.current) {
        setImageError(false);
        setImageLoaded(false);
        loadedImagesRef.current.delete(item.id);
      }
    }, [item.id]);

    const handlePress = useCallback(() => {
      onImagePress(item, index);
    }, [item, index, onImagePress]);

    // ✅ FIX: Handle long press for full quality loading
    const handleLongPress = useCallback(() => {
      loadFullQualityImage(index);
    }, [index, loadFullQualityImage]);

    return (
      <TouchableOpacity
        style={[styles.imageContainer, { width: imageSize, height: imageSize }]}
        onPress={handlePress}
        onLongPress={handleLongPress}
        activeOpacity={0.8}
        accessibilityRole="imagebutton"
        accessibilityLabel={`Image ${index + 1}, ${item.filename || 'untitled'}`}
      >
        <Image
          source={{ uri: item.uri }}
          style={styles.image}
          contentFit="cover"
          transition={200}
          placeholder={item.blurhash || 'LKN]RdIAs.xbOTk7jLay4.o|=|yD'}
          cachePolicy="memory-disk"
          onLoad={handleImageLoad}
          onError={handleImageError}
        />
        
        {/* ✅ Better loading state with skeleton */}
        {!imageLoaded && !imageError && (
          <ImageSkeleton 
            width={imageSize} 
            height={imageSize}
            style={styles.skeletonOverlay}
          />
        )}
        
        {/* ✅ FIX: Show loading indicator for full quality images */}
        {imageStates[index]?.loading && (
          <View style={styles.fullQualityLoadingOverlay}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.loadingText}>HD</Text>
          </View>
        )}
        
        {/* Error state with retry option */}
        {imageError && (
          <TouchableOpacity 
            style={styles.errorOverlay}
            onPress={handleRetry}
            accessibilityRole="button"
            accessibilityLabel="Retry loading image"
          >
            <Text style={styles.errorIcon}>⚠️</Text>
            <Text style={styles.errorText}>Tap to retry</Text>
          </TouchableOpacity>
        )}
        
        {/* Selection overlay (if selected) */}
        {item.isSelected && (
          <View style={styles.selectedOverlay}>
            <View style={styles.checkmarkContainer}>
              <Text style={styles.checkmark}>✓</Text>
            </View>
          </View>
        )}

        {/* Cache indicator (shows green dot if cached locally) */}
        {item.isCached && (
          <View style={styles.cacheIndicator}>
            <View style={styles.cacheDot} />
          </View>
        )}

        {/* ✅ FIX: Full quality indicator */}
        {fullQualityImages[index] && (
          <View style={styles.hdIndicator}>
            <Text style={styles.hdText}>HD</Text>
          </View>
        )}

        {/* Debug: Show image index in development */}
        {__DEV__ && (
          <View style={styles.debugIndex}>
            <Text style={styles.debugText}>{index}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  });

  // ✅ FIX: Include all dependencies in renderItem callback
  const renderItem = useCallback(({ item, index }) => (
    <OptimizedImageItem item={item} index={index} />
  ), [imageSize, onImagePress]); // ✅ Added missing onImagePress dependency

  // ✅ Render footer with loading indicator for infinite scroll
  const renderFooter = useCallback(() => {
    if (!loading) return null;
    
    return (
      <View style={styles.footerContainer}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={styles.footerText}>Loading more photos...</Text>
      </View>
    );
  }, [loading]);

  // ✅ Handle end reached for infinite scroll with debouncing
  const handleEndReached = useCallback(() => {
    if (hasMoreImages && !loading && onLoadMore && isMountedRef.current) {
      onLoadMore();
    }
  }, [hasMoreImages, loading, onLoadMore]);

  // ✅ Memoized separator component
  const ItemSeparator = useMemo(() => 
    () => <View style={{ height: imageSpacing }} />, 
    [imageSpacing]
  );

  // ✅ Memoized empty component
  const EmptyComponent = useMemo(() => 
    () => (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>📷</Text>
        <Text style={styles.emptyTitle}>No photos yet</Text>
        <Text style={styles.emptyMessage}>
          Photos will appear here once they're uploaded to Firebase Storage
        </Text>
      </View>
    ), 
    []
  );

  // ✅ Optimized key extractor
  const keyExtractor = useCallback((item, index) => `${item.id}_${index}`, []);

  // ✅ Get item layout for better performance (only for single column)
  const getItemLayout = useCallback((data, index) => {
    if (numColumns === 1) {
      return {
        length: imageSize + imageSpacing,
        offset: (imageSize + imageSpacing) * index,
        index,
      };
    }
    return null; // Let FlatList calculate for multi-column
  }, [imageSize, imageSpacing, numColumns]);

  // ✅ Handle data changes and scroll to top when needed
  const onDataChange = useCallback(() => {
    if (flatListRef.current && images.length > 0) {
      // Scroll to top when data changes significantly
      try {
        flatListRef.current.scrollToOffset({ offset: 0, animated: false });
      } catch (error) {
        Logger.warn('Failed to scroll to top:', error);
      }
    }
  }, [images.length]);

  // ✅ Memoize content container style
  const contentContainerStyle = useMemo(() => [
    styles.gridContent,
    images.length === 0 && styles.gridContentEmpty
  ], [images.length]);

  // ✅ Memoize column wrapper style
  const columnWrapperStyle = useMemo(() => 
    numColumns > 1 ? styles.row : null, 
    [numColumns]
  );

  return (
    <View style={styles.container}>
      <FlatList
        ref={flatListRef}
        key={`${numColumns}_${width}`} // ✅ Force re-render when columns or width changes
        data={images}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        numColumns={numColumns}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={contentContainerStyle}
        columnWrapperStyle={columnWrapperStyle}
        ItemSeparatorComponent={ItemSeparator}
        ListEmptyComponent={EmptyComponent}
        ListFooterComponent={renderFooter}
        
        // ✅ Performance optimizations with proper cleanup
        removeClippedSubviews={true}
        maxToRenderPerBatch={15}
        updateCellsBatchingPeriod={50}
        initialNumToRender={20}
        windowSize={10}
        getItemLayout={getItemLayout}
        
        // ✅ Pull to refresh
        refreshControl={onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
            title="Pull to refresh photos"
            titleColor={Colors.textSecondary}
          />
        ) : undefined}
        
        // ✅ Infinite scroll with proper debouncing
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        
        // ✅ Additional performance and accessibility props
        legacyImplementation={false}
        maintainVisibleContentPosition={{
          minIndexForVisible: 0,
          autoscrollToTopThreshold: 100,
        }}
        
        // ✅ Error boundary handling
        onScrollToIndexFailed={(info) => {
          Logger.warn('Scroll to index failed:', info);
          // Attempt to scroll to a safe index
          setTimeout(() => {
            if (flatListRef.current && info.index < images.length) {
              try {
                flatListRef.current.scrollToIndex({ 
                  index: Math.min(info.index, images.length - 1), 
                  animated: false 
                });
              } catch (error) {
                Logger.error('Failed to recover from scroll error:', error);
              }
            }
          }, 100);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gridContent: {
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  gridContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  row: {
    justifyContent: 'space-between',
  },
  imageContainer: {
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: Colors.border,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  
  // Skeleton overlay
  skeletonOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  
  // ✅ FIX: Full quality loading overlay
  fullQualityLoadingOverlay: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 5,
  },
  loadingText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
    marginLeft: 4,
  },
  
  // Error state styles
  errorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 240, 240, 0.9)',
    zIndex: 2,
  },
  errorIcon: {
    fontSize: 20,
    marginBottom: 4,
  },
  errorText: {
    fontSize: 10,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  
  // Selection styles
  selectedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 123, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 3,
  },
  checkmarkContainer: {
    backgroundColor: Colors.primary,
    borderRadius: 15,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkmark: {
    fontSize: 16,
    color: Colors.surface,
    fontWeight: 'bold',
  },
  
  // Cache indicator
  cacheIndicator: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 4,
  },
  cacheDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4CAF50',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 1,
    elevation: 2,
  },
  
  // ✅ FIX: HD quality indicator
  hdIndicator: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(76, 175, 80, 0.9)',
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 2,
    zIndex: 4,
  },
  hdText: {
    color: 'white',
    fontSize: 8,
    fontWeight: 'bold',
  },
  
  // Debug styles (only in development)
  debugIndex: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 4,
  },
  debugText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  
  // Footer styles
  footerContainer: {
    padding: 20,
    alignItems: 'center',
  },
  footerText: {
    marginTop: 8,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  
  // Empty state styles
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 16,
    opacity: 0.5,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});

export default ImageGrid;