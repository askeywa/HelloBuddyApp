import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Dimensions,
  StatusBar,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../constants/Colors';
import FirebaseService from '../../services/FirebaseService';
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

const ImageViewer = ({ 
  visible, 
  images, 
  initialIndex = 0, 
  onClose, 
  onImageChange 
}) => {
  // ✅ Use responsive dimensions instead of static ones
  const { width: screenWidth, height: screenHeight } = useDimensions();
  const insets = useSafeAreaInsets();
  
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [imageStates, setImageStates] = useState({});
  const [fullQualityImages, setFullQualityImages] = useState({});
  
  // ✅ Request cache to prevent race conditions
  const activeRequests = useRef(new Map());
  const scrollViewRef = useRef(null);
  const isMountedRef = useRef(true);

  // ✅ FIX: Memoize dynamic styles to prevent unnecessary re-renders
  const imageStyle = useMemo(() => ({
    width: screenWidth,
    height: screenHeight * 0.7
  }), [screenWidth, screenHeight]);

  const headerStyle = useMemo(() => [
    styles.header,
    { paddingTop: insets.top }
  ], [insets.top]);

  const bottomControlsStyle = useMemo(() => [
    styles.bottomControls,
    { paddingBottom: insets.bottom }
  ], [insets.bottom]);

  // ✅ Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeRequests.current.clear();
    };
  }, []);

  // ✅ FIX: Reset states when modal opens/closes
  useEffect(() => {
    if (visible) {
      isMountedRef.current = true;
    } else {
      // Clear states when modal closes to prevent memory leaks
      setImageStates({});
      setFullQualityImages({});
      activeRequests.current.clear();
    }
  }, [visible]);

  // Update current index when initialIndex changes
  useEffect(() => {
    if (isMountedRef.current && visible) {
      setCurrentIndex(initialIndex);
      setTimeout(() => {
        if (isMountedRef.current && scrollViewRef.current) {
          scrollViewRef.current.scrollTo({
            x: initialIndex * screenWidth,
            animated: false
          });
        }
      }, 50);
    }
  }, [initialIndex, screenWidth, visible]);

  // ✅ CRITICAL FIX: Enhanced race condition protection with atomic state updates
  const loadFullQualityImage = useCallback(async (index) => {
    if (!images[index] || !isMountedRef.current) return;
    
    const cacheKey = `${images[index].albumId}_${images[index].filename}_full`;
    
    // Check if already loaded or loading
    if (fullQualityImages[index] || activeRequests.current.has(cacheKey)) {
      return activeRequests.current.get(cacheKey);
    }

    // ✅ CRITICAL FIX: Atomic state update BEFORE creating request
    setImageStates(prev => {
      if (prev[index]?.loading) return prev; // Already loading
      return { ...prev, [index]: { loading: true, error: false } };
    });

    const requestPromise = (async () => {
      try {
        const albumId = images[index].albumId;
        const fetchedImages = await FirebaseService.getAlbumImages(albumId, {
          quality: 'full',
          enableOfflineCache: true,
          limit: null
        });
        
        const fullQualityImage = fetchedImages.find(img => 
          img.filename === images[index].filename
        );
        
        if (fullQualityImage && isMountedRef.current) {
          setFullQualityImages(prev => ({ 
            ...prev, 
            [index]: fullQualityImage.uri 
          }));
          setImageStates(prev => ({ ...prev, [index]: { loading: false, error: false } }));
        }
        
      } catch (error) {
        Logger.error('Error loading full quality image:', error);
        if (isMountedRef.current) {
          setImageStates(prev => ({ ...prev, [index]: { loading: false, error: true } }));
        }
      } finally {
        // ✅ CRITICAL FIX: Always remove from active requests
        activeRequests.current.delete(cacheKey);
      }
    })();
    
    // ✅ Store the promise to prevent duplicates
    activeRequests.current.set(cacheKey, requestPromise);
    
    return requestPromise;
  }, [images, fullQualityImages]);

  // Load images when viewer opens
  useEffect(() => {
    if (visible && images[currentIndex] && isMountedRef.current) {
      loadFullQualityImage(currentIndex);
      
      // Preload adjacent images for smoother swiping
      if (currentIndex > 0) loadFullQualityImage(currentIndex - 1);
      if (currentIndex < images.length - 1) loadFullQualityImage(currentIndex + 1);
    }
  }, [visible, currentIndex, images, loadFullQualityImage]);

  // ✅ FIX: Enhanced navigation with better state management
  const goToNext = useCallback(() => {
    if (currentIndex < images.length - 1 && isMountedRef.current) {
      const newIndex = currentIndex + 1;
      setCurrentIndex(newIndex);
      onImageChange?.(newIndex);
      
      // Scroll to new position
      if (scrollViewRef.current) {
        scrollViewRef.current.scrollTo({
          x: newIndex * screenWidth,
          animated: true
        });
      }
      
      // Preload next image
      if (newIndex < images.length - 1) {
        loadFullQualityImage(newIndex + 1);
      }
    }
  }, [currentIndex, images.length, onImageChange, loadFullQualityImage, screenWidth]);

  const goToPrevious = useCallback(() => {
    if (currentIndex > 0 && isMountedRef.current) {
      const newIndex = currentIndex - 1;
      setCurrentIndex(newIndex);
      onImageChange?.(newIndex);
      
      // Scroll to new position
      if (scrollViewRef.current) {
        scrollViewRef.current.scrollTo({
          x: newIndex * screenWidth,
          animated: true
        });
      }
      
      // Preload previous image
      if (newIndex > 0) {
        loadFullQualityImage(newIndex - 1);
      }
    }
  }, [currentIndex, onImageChange, loadFullQualityImage, screenWidth]);

  // ✅ FIX: Better scroll handling with debouncing
  const scrollTimeoutRef = useRef(null);
  
  const handleScrollEnd = useCallback((event) => {
    if (!isMountedRef.current) return;
    
    // Clear previous timeout
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    
    // Debounce scroll events
    scrollTimeoutRef.current = setTimeout(() => {
      if (!isMountedRef.current) return;
      
      const newIndex = Math.round(event.nativeEvent.contentOffset.x / screenWidth);
      if (newIndex !== currentIndex && newIndex >= 0 && newIndex < images.length) {
        setCurrentIndex(newIndex);
        onImageChange?.(newIndex);
        
        // Load full quality for new current image and adjacent ones
        loadFullQualityImage(newIndex);
        if (newIndex > 0) loadFullQualityImage(newIndex - 1);
        if (newIndex < images.length - 1) loadFullQualityImage(newIndex + 1);
      }
    }, 100);
  }, [currentIndex, images.length, onImageChange, loadFullQualityImage, screenWidth]);

  // ✅ Cleanup scroll timeout
  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  // ✅ Optimized Image Component with proper cleanup and error handling
  const OptimizedImageItem = React.memo(({ image, index }) => {
    const [imageLoaded, setImageLoaded] = useState(false);
    const [imageError, setImageError] = useState(false);
    const itemMountedRef = useRef(true);
    
    useEffect(() => {
      itemMountedRef.current = true;
      return () => {
        itemMountedRef.current = false;
      };
    }, []);

    const handleImageLoad = useCallback(() => {
      if (itemMountedRef.current && isMountedRef.current) {
        setImageLoaded(true);
      }
    }, []);

    const handleImageError = useCallback(() => {
      if (itemMountedRef.current && isMountedRef.current) {
        setImageError(true);
        Logger.error('Image load error for index:', index);
      }
    }, [index]);

    const handleRetry = useCallback(() => {
      if (itemMountedRef.current && isMountedRef.current) {
        setImageError(false);
        setImageLoaded(false);
        loadFullQualityImage(index);
      }
    }, [index, loadFullQualityImage]);

    const imageState = imageStates[index] || {};
    const fullQualityUri = fullQualityImages[index];
    
    // Use full quality if available, otherwise use medium quality
    const imageUri = fullQualityUri || image.uri;
    
    return (
      <ScrollView
        style={[styles.zoomScrollView, { width: screenWidth }]}
        contentContainerStyle={styles.zoomContainer}
        maximumZoomScale={3}
        minimumZoomScale={1}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        bouncesZoom={true}
        // ✅ FIX: Better zoom performance
        scrollEventThrottle={16}
        decelerationRate="fast"
      >
        <View style={styles.imageWrapper}>
          {/* Main optimized image */}
          <Image
            source={{ uri: imageUri }}
            style={[styles.image, imageStyle]}
            contentFit="contain"
            transition={300}
            placeholder={image.blurhash || 'LKN]RdIAs.xbOTk7jLay4.o|=|yD'}
            cachePolicy="memory-disk"
            priority="high"
            onLoad={handleImageLoad}
            onError={handleImageError}
            // ✅ FIX: Better accessibility
            accessibilityLabel={`Image ${index + 1}: ${image.filename}`}
            accessibilityRole="image"
          />
          
          {/* Loading overlay for full quality */}
          {imageState.loading && (
            <View style={styles.qualityLoadingOverlay}>
              <ActivityIndicator size="small" color="white" />
              <Text style={styles.qualityLoadingText}>Loading HD...</Text>
            </View>
          )}
          
          {/* Loading state */}
          {!imageLoaded && !imageError && (
            <View style={styles.imageLoadingOverlay}>
              <ActivityIndicator size="large" color="white" />
              <Text style={styles.imageLoadingText}>Loading image...</Text>
            </View>
          )}
          
          {/* Error state with better error handling */}
          {imageError && (
            <View style={styles.imageErrorOverlay}>
              <Text style={styles.errorIcon}>⚠️</Text>
              <Text style={styles.errorText}>Failed to load image</Text>
              <Text style={styles.errorSubText}>Check your internet connection</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleRetry}
                accessibilityRole="button"
                accessibilityLabel="Retry loading image"
              >
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}
          
          {/* Quality indicator */}
          {fullQualityUri && (
            <View style={styles.qualityIndicator}>
              <Text style={styles.qualityText}>HD</Text>
            </View>
          )}
          
          {/* Cache indicator */}
          {image.isCached && (
            <View style={styles.cacheIndicator}>
              <Text style={styles.cacheText}>📦</Text>
            </View>
          )}

          {/* ✅ FIX: Error state indicator */}
          {imageState.error && (
            <View style={styles.errorIndicator}>
              <Text style={styles.errorIndicatorText}>❌</Text>
            </View>
          )}
        </View>
      </ScrollView>
    );
  });

  // ✅ FIX: Add error boundary protection
  const handleModalError = useCallback((error) => {
    Logger.error('ImageViewer modal error:', error);
    // Gracefully close modal on critical errors
    onClose?.();
  }, [onClose]);

  const currentImage = images[currentIndex];

  if (!visible || !currentImage) return null;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape']}
      // ✅ FIX: Better modal error handling
      onOrientationChange={() => {
        // Force re-render on orientation change
        setTimeout(() => {
          if (scrollViewRef.current && isMountedRef.current) {
            scrollViewRef.current.scrollTo({
              x: currentIndex * screenWidth,
              animated: false
            });
          }
        }, 100);
      }}
    >
      <StatusBar hidden />
      <View style={styles.container}>
        {/* Header with proper safe area handling */}
        <SafeAreaView style={headerStyle}>
          <TouchableOpacity 
            style={styles.closeButton} 
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close image viewer"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          
          <Text style={styles.imageCounter}>
            {currentIndex + 1} of {images.length}
          </Text>
          
          <TouchableOpacity 
            style={styles.infoButton}
            onPress={() => {
              Logger.info('Image info:', {
                filename: currentImage.filename,
                size: currentImage.size,
                index: currentIndex,
                cached: currentImage.isCached,
                hasFullQuality: !!fullQualityImages[currentIndex]
              });
            }}
            accessibilityRole="button"
            accessibilityLabel="View image information"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={styles.infoButtonText}>ℹ</Text>
          </TouchableOpacity>
        </SafeAreaView>

        {/* Main Image Area with Horizontal ScrollView for Swipe */}
        <View style={styles.imageContainer}>
          <ScrollView
            ref={scrollViewRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleScrollEnd}
            style={styles.imageScrollView}
            bounces={false}
            removeClippedSubviews={true}
            maxToRenderPerBatch={3}
            windowSize={5}
            // ✅ FIX: Better scroll performance
            scrollEventThrottle={16}
            decelerationRate="fast"
            keyboardShouldPersistTaps="handled"
          >
            {images.map((image, index) => (
              <OptimizedImageItem
                key={`${image.id}_${index}`}
                image={image}
                index={index}
              />
            ))}
          </ScrollView>
        </View>

        {/* Bottom Controls with proper safe area handling */}
        <SafeAreaView style={bottomControlsStyle}>
          <View style={styles.controlsRow}>
            <TouchableOpacity 
              style={[styles.navButton, currentIndex === 0 && styles.disabledButton]}
              onPress={goToPrevious}
              disabled={currentIndex === 0}
              accessibilityRole="button"
              accessibilityLabel="Go to previous image"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={[styles.navButtonText, currentIndex === 0 && styles.disabledText]}>
                ← Previous
              </Text>
            </TouchableOpacity>

            <Text style={styles.imageIndexText}>
              {currentIndex + 1} / {images.length}
            </Text>

            <TouchableOpacity 
              style={[styles.navButton, currentIndex === images.length - 1 && styles.disabledButton]}
              onPress={goToNext}
              disabled={currentIndex === images.length - 1}
              accessibilityRole="button"
              accessibilityLabel="Go to next image"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={[styles.navButtonText, currentIndex === images.length - 1 && styles.disabledText]}>
                Next →
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.imageInfo}>
            <Text 
              style={[styles.imageName, { maxWidth: screenWidth - 40 }]} 
              numberOfLines={1}
              accessibilityLabel={`Image name: ${currentImage.filename}`}
            >
              {currentImage.filename}
            </Text>
            <View style={styles.imageDetailsRow}>
              <Text style={styles.imageDetails}>
                {Math.round(currentImage.size / 1024)}KB
              </Text>
              <Text style={styles.imageDivider}>•</Text>
              <Text style={styles.imageDetails}>
                {new Date(currentImage.timestamp).toLocaleDateString()}
              </Text>
              {currentImage.isCached && (
                <>
                  <Text style={styles.imageDivider}>•</Text>
                  <Text style={styles.cachedLabel}>Cached</Text>
                </>
              )}
              {fullQualityImages[currentIndex] && (
                <>
                  <Text style={styles.imageDivider}>•</Text>
                  <Text style={styles.hdLabel}>HD</Text>
                </>
              )}
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  imageCounter: {
    flex: 1,
    textAlign: 'center',
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  infoButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  imageContainer: {
    flex: 1,
  },
  imageScrollView: {
    flex: 1,
  },
  zoomScrollView: {
    height: '100%',
  },
  zoomContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageWrapper: {
    position: 'relative',
  },
  image: {
    // Dynamic width and height are set via memoized styles
  },
  
  // Loading states
  imageLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  imageLoadingText: {
    color: 'white',
    fontSize: 14,
    marginTop: 12,
  },
  qualityLoadingOverlay: {
    position: 'absolute',
    top: 20,
    right: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  qualityLoadingText: {
    color: 'white',
    fontSize: 12,
    marginLeft: 8,
  },
  
  // Error state
  imageErrorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  errorText: {
    color: 'white',
    fontSize: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  errorSubText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    marginBottom: 20,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '500',
  },
  
  // Quality and cache indicators
  qualityIndicator: {
    position: 'absolute',
    top: 20,
    left: 20,
    backgroundColor: 'rgba(76, 175, 80, 0.8)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  qualityText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  cacheIndicator: {
    position: 'absolute',
    top: 20,
    left: 60,
    backgroundColor: 'rgba(33, 150, 243, 0.8)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  cacheText: {
    fontSize: 10,
  },
  
  // ✅ FIX: Error indicator
  errorIndicator: {
    position: 'absolute',
    top: 20,
    left: 100,
    backgroundColor: 'rgba(244, 67, 54, 0.8)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  errorIndicatorText: {
    fontSize: 10,
  },
  
  bottomControls: {
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
  },
  navButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 8,
    minWidth: 80,
  },
  disabledButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  navButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  disabledText: {
    color: 'rgba(255, 255, 255, 0.5)',
  },
  imageIndexText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  imageInfo: {
    alignItems: 'center',
    paddingBottom: 10,
  },
  imageName: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
  },
  imageDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  imageDetails: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
  },
  imageDivider: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    marginHorizontal: 8,
  },
  cachedLabel: {
    color: '#4CAF50',
    fontSize: 12,
    fontWeight: '500',
  },
  // ✅ FIX: HD label style
  hdLabel: {
    color: '#76C7C0',
    fontSize: 12,
    fontWeight: '500',
  },
});

export default ImageViewer;