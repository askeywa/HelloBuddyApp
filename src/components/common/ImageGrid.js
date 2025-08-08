import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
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
import { Image } from 'expo-image';
import { Colors } from '../../constants/Colors';
import Logger from '../../utils/Logger';
import ImageSkeleton from './ImageSkeleton';

const ImageGrid = ({ 
  images, 
  onImagePress, 
  numColumns = 3, 
  onRefresh,
  refreshing = false,
  loading = false,
  toggleImageSelection,
  dimensions,
  showLikeButton = false,
  onLikeToggle = null,
  onProfileImageSelect = null
}) => {
  // SIMPLE: Always ensure we have valid data
  const safeImages = useMemo(() => {
    return Array.isArray(images) ? images : [];
  }, [images]);

  const safeDimensions = dimensions || Dimensions.get('window');
  const safeNumColumns = Math.max(1, Math.min(numColumns || 3, 5));
  
  const [loadedImages, setLoadedImages] = useState(new Set());
  const isMountedRef = useRef(true);
  const previousImagesLengthRef = useRef(0);

  // SIMPLE: Calculate image size
  const imageSpacing = 4;
  const containerPadding = 20;
  const totalSpacing = imageSpacing * (safeNumColumns - 1) + containerPadding * 2;
  const imageSize = (safeDimensions.width - totalSpacing) / safeNumColumns;

  // SIMPLE: Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // FIXED: Only clear loaded cache when images actually change, not just when length changes
  useEffect(() => {
    const currentLength = safeImages.length;
    const previousLength = previousImagesLengthRef.current;
    
    // FIXED: Only clear if images array is completely empty or if we have a significant change
    if (currentLength === 0 && previousLength > 0) {
      setLoadedImages(new Set());
    }
    
    previousImagesLengthRef.current = currentLength;
  }, [safeImages.length]);

  // FIXED: Memoized Image item component to prevent re-creation
  const ImageItem = useMemo(() => React.memo(({ item, index }) => {
    // SIMPLE: Null safety
    if (!item || !item.id || !item.uri) {
      return (
        <View style={[styles.imageContainer, { width: imageSize, height: imageSize }]}>
          <View style={styles.errorOverlay}>
            <Text style={styles.errorText}>Invalid Image</Text>
          </View>
        </View>
      );
    }

    const [imageLoaded, setImageLoaded] = useState(() => 
      loadedImages.has(item.id)
    );
    const [imageError, setImageError] = useState(false);

    const handleImageLoad = useCallback(() => {
      if (isMountedRef.current) {
        setImageLoaded(true);
        setImageError(false);
        // FIXED: Only update loaded images if not already loaded
        setLoadedImages(prev => {
          if (prev.has(item.id)) return prev; // Don't update if already loaded
          return new Set([...prev, item.id]);
        });
      }
    }, [item.id]);

    const handleImageError = useCallback(() => {
      if (isMountedRef.current) {
        setImageError(true);
        setImageLoaded(false);
        // FIXED: Remove from loaded images on error
        setLoadedImages(prev => {
          const newSet = new Set(prev);
          newSet.delete(item.id);
          return newSet;
        });
      }
    }, [item.id]);

    const handlePress = useCallback(() => {
      if (onImagePress && typeof onImagePress === 'function') {
        onImagePress(item, index);
      }
    }, [item, index, onImagePress]);

    const handleLongPress = useCallback(() => {
      // Show action sheet with options
      if (onProfileImageSelect && typeof onProfileImageSelect === 'function') {
        onProfileImageSelect(item);
      }
    }, [item, onProfileImageSelect]);

    const handleRetry = useCallback(() => {
      setImageError(false);
      setImageLoaded(false);
      // FIXED: Remove from loaded images when retrying
      setLoadedImages(prev => {
        const newSet = new Set(prev);
        newSet.delete(item.id);
        return newSet;
      });
    }, [item.id]);

    return (
      <TouchableOpacity
        style={[styles.imageContainer, { width: imageSize, height: imageSize }]}
        onPress={handlePress}
        onLongPress={handleLongPress}
        activeOpacity={0.8}
      >
        <Image
          source={{ uri: item.uri }}
          style={styles.image}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
          onLoad={handleImageLoad}
          onError={handleImageError}
        />
        
        {/* SIMPLE: Loading state */}
        {!imageLoaded && !imageError && (
          <ImageSkeleton 
            width={imageSize} 
            height={imageSize}
            style={styles.skeletonOverlay}
          />
        )}
        
        {/* SIMPLE: Error state */}
        {imageError && (
          <TouchableOpacity 
            style={styles.errorOverlay}
            onPress={handleRetry}
          >
            <Text style={styles.errorIcon}>⚠️</Text>
            <Text style={styles.errorText}>Tap to retry</Text>
          </TouchableOpacity>
        )}
        
        {/* SIMPLE: Selection overlay */}
        {item.isSelected && (
          <View style={styles.selectedOverlay}>
            <View style={styles.checkmarkContainer}>
              <Text style={styles.checkmark}>✓</Text>
            </View>
          </View>
        )}

        {/* SIMPLE: Cache indicator */}
        {item.isCached && (
          <View style={styles.cacheIndicator}>
            <View style={styles.cacheDot} />
          </View>
        )}

        {/* SIMPLE: Like button - Only show when explicitly enabled */}
        {showLikeButton && onLikeToggle && (
          <TouchableOpacity
            style={[styles.likeButton, item.isLiked && styles.likedButton]}
            onPress={() => onLikeToggle(item.id, item)}
            activeOpacity={0.7}
          >
            <Text style={[styles.likeButtonText, item.isLiked && styles.likedButtonText]}>
              {item.isLiked ? '❤️' : '🤍'}
            </Text>
          </TouchableOpacity>
        )}


      </TouchableOpacity>
    );
  }), [imageSize, loadedImages, onImagePress, toggleImageSelection, onProfileImageSelect]);

  // FIXED: Stable render item function
  const renderItem = useCallback(({ item, index }) => {
    return <ImageItem item={item} index={index} />;
  }, [ImageItem]);

  // FIXED: Stable key extractor
  const keyExtractor = useCallback((item, index) => {
    if (!item || !item.id) {
      return `empty_${index}`;
    }
    // FIXED: Use more stable key that doesn't change on re-renders
    return `${item.id}`;
  }, []);

  // FIXED: Memoized empty component
  const EmptyComponent = useMemo(() => () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>📷</Text>
      <Text style={styles.emptyTitle}>No Photos</Text>
      <Text style={styles.emptyMessage}>
        Photos will appear here once uploaded
      </Text>
    </View>
  ), []);

  // FIXED: Memoized footer component
  const FooterComponent = useMemo(() => () => {
    if (!loading) return null;
    
    return (
      <View style={styles.footerContainer}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={styles.footerText}>Loading more photos...</Text>
      </View>
    );
  }, [loading]);

  // FIXED: Memoized content container style
  const contentContainerStyle = useMemo(() => [
    styles.gridContent,
    safeImages.length === 0 && styles.gridContentEmpty
  ], [safeImages.length]);

  // FIXED: Memoized column wrapper style
  const columnWrapperStyle = useMemo(() => 
    safeNumColumns > 1 ? styles.row : null, 
    [safeNumColumns]
  );

  // FIXED: Memoized refresh control
  const refreshControl = useMemo(() => {
    if (!onRefresh) return undefined;
    
    return (
      <RefreshControl
        refreshing={refreshing || false}
        onRefresh={onRefresh}
        colors={[Colors.primary]}
        tintColor={Colors.primary}
      />
    );
  }, [onRefresh, refreshing]);

  return (
    <View style={styles.container}>
      <FlatList
        key={`${safeNumColumns}_${safeDimensions.width}`}
        data={safeImages}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        numColumns={safeNumColumns}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={contentContainerStyle}
        columnWrapperStyle={columnWrapperStyle}
        ListEmptyComponent={EmptyComponent}
        ListFooterComponent={FooterComponent}
        
        // SIMPLE: Performance optimizations
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        initialNumToRender={15}
        windowSize={5}
        
        // FIXED: Memoized refresh control
        refreshControl={refreshControl}
        
        // SIMPLE: Error handling
        onScrollToIndexFailed={(info) => {
          Logger.warn('Scroll to index failed:', info);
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
  skeletonOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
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
  },
  likeButton: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 15,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  likeButtonText: {
    fontSize: 14,
  },
  likedButton: {
    backgroundColor: 'rgba(255, 192, 203, 0.9)',
  },
  likedButtonText: {
    fontSize: 14,
  },
  footerContainer: {
    padding: 20,
    alignItems: 'center',
  },
  footerText: {
    marginTop: 8,
    color: Colors.textSecondary,
    fontSize: 14,
  },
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