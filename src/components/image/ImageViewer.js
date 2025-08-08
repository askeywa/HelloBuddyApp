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
  Image as RNImage,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Logger from '../../utils/Logger';

const ImageViewer = ({ 
  visible = false, 
  images = [], 
  initialIndex = 0, 
  onClose = () => {}, 
  onImageChange = () => {},
  showLikeButton = false,
  onLikeToggle = null,
  isProfileImageSelection = false,
  onProfileImageSelect = null
}) => {
  const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
  const insets = useSafeAreaInsets();
  
  // SIMPLE: Always ensure images is an array
  const safeImages = useMemo(() => {
    return Array.isArray(images) ? images : [];
  }, [images]);
  
  const totalImages = safeImages.length;
  
  // SIMPLE: Ensure index is valid
  const safeInitialIndex = useMemo(() => {
    return Math.max(0, Math.min(initialIndex || 0, totalImages - 1));
  }, [initialIndex, totalImages]);
  
  const [currentIndex, setCurrentIndex] = useState(safeInitialIndex);
  const [imageStates, setImageStates] = useState({});
  const [hasScrolledToInitialRef, setHasScrolledToInitialRef] = useState(false);
  const [preloadedImages, setPreloadedImages] = useState(new Set());
  
  const scrollViewRef = useRef(null);
  const isMountedRef = useRef(true);
  const previousVisibleRef = useRef(false);

  // FIXED: Only reset when visible changes from false to true
  useEffect(() => {
    if (visible && !previousVisibleRef.current) {
      const validIndex = Math.max(0, Math.min(initialIndex || 0, totalImages - 1));
      setCurrentIndex(validIndex);
      setHasScrolledToInitialRef(false);
      Logger.info(`ImageViewer opened at index: ${validIndex}`, { 
        totalImages, 
        initialIndex 
      });
    }
    previousVisibleRef.current = visible;
  }, [visible, initialIndex, totalImages]);

  // FIXED: Scroll to initial position when modal opens
  useEffect(() => {
    if (visible && !hasScrolledToInitialRef && scrollViewRef.current) {
      const targetIndex = Math.max(0, Math.min(initialIndex || 0, totalImages - 1));
      setTimeout(() => {
        if (scrollViewRef.current && isMountedRef.current) {
          scrollViewRef.current.scrollTo({ 
            x: targetIndex * screenWidth, 
            animated: false 
          });
          setHasScrolledToInitialRef(true);
          Logger.info(`Scrolled to initial position: ${targetIndex}`);
        }
      }, 100); // Small delay to ensure modal is fully rendered
    }
  }, [visible, hasScrolledToInitialRef, initialIndex, totalImages, screenWidth]);

  // NEW: Progressive image preloading
  const preloadAdjacentImages = useCallback((centerIndex) => {
    if (!isMountedRef.current) return;
    
    const indicesToPreload = [];
    // Preload 2 images before and 2 images after current index
    for (let i = Math.max(0, centerIndex - 2); i <= Math.min(totalImages - 1, centerIndex + 2); i++) {
      if (i !== centerIndex && !preloadedImages.has(i)) {
        indicesToPreload.push(i);
      }
    }
    
    indicesToPreload.forEach(index => {
      const image = safeImages[index];
      if (image && image.uri) {
        // Use expo-image's preload functionality
        Image.prefetch(image.uri).then(() => {
          if (isMountedRef.current) {
            setPreloadedImages(prev => new Set([...prev, index]));
            Logger.info(`Preloaded image at index: ${index}`);
          }
        }).catch(error => {
          Logger.warn(`Failed to preload image at index: ${index}`, error);
        });
      }
    });
  }, [safeImages, totalImages, preloadedImages]);

  // FIXED: Stable navigation functions
  const goToNext = useCallback(() => {
    if (currentIndex < totalImages - 1) {
      const newIndex = currentIndex + 1;
      setCurrentIndex(newIndex);
      onImageChange(newIndex);
      
      // Preload adjacent images
      preloadAdjacentImages(newIndex);
      
      if (scrollViewRef.current) {
        scrollViewRef.current.scrollTo({ x: newIndex * screenWidth, animated: true });
      }
    }
  }, [currentIndex, totalImages, onImageChange, screenWidth, preloadAdjacentImages]);

  const goToPrevious = useCallback(() => {
    if (currentIndex > 0) {
      const newIndex = currentIndex - 1;
      setCurrentIndex(newIndex);
      onImageChange(newIndex);
      
      // Preload adjacent images
      preloadAdjacentImages(newIndex);
      
      if (scrollViewRef.current) {
        scrollViewRef.current.scrollTo({ x: newIndex * screenWidth, animated: true });
      }
    }
  }, [currentIndex, onImageChange, screenWidth, preloadAdjacentImages]);

  // FIXED: Stable scroll handler
  const handleScrollEnd = useCallback((event) => {
    const newIndex = Math.round(event.nativeEvent.contentOffset.x / screenWidth);
    if (newIndex !== currentIndex && newIndex >= 0 && newIndex < totalImages) {
      setCurrentIndex(newIndex);
      onImageChange(newIndex);
      
      // Preload adjacent images
      preloadAdjacentImages(newIndex);
    }
  }, [currentIndex, totalImages, onImageChange, screenWidth, preloadAdjacentImages]);

  // FIXED: Separate ImageItem component to prevent recreation
  const ImageItem = React.memo(({ image, index }) => {
    const [isLoading, setIsLoading] = useState(() => {
      // FIXED: Check if image is already loaded in global state
      return !imageStates[index]?.loaded;
    });
    const [hasError, setHasError] = useState(() => {
      return imageStates[index]?.error || false;
    });
    const [isPreloaded, setIsPreloaded] = useState(() => {
      return preloadedImages.has(index);
    });
    
    if (!image || !image.uri) {
      return (
        <View style={[styles.imageWrapper, { width: screenWidth }]}>
          <View style={styles.imageErrorOverlay}>
            <Text style={styles.errorText}>Invalid image</Text>
          </View>
        </View>
      );
    }

    const handleImageLoad = useCallback(() => {
      if (isMountedRef.current) {
        setIsLoading(false);
        setHasError(false);
        // FIXED: Update global state only if not already loaded
        setImageStates(prev => {
          if (prev[index]?.loaded) return prev; // Don't update if already loaded
          return {
            ...prev,
            [index]: { loaded: true, error: false }
          };
        });
      }
    }, [index]);

    const handleImageError = useCallback(() => {
      if (isMountedRef.current) {
        setIsLoading(false);
        setHasError(true);
        // FIXED: Update global state only if not already marked as error
        setImageStates(prev => {
          if (prev[index]?.error) return prev; // Don't update if already marked as error
          return {
            ...prev,
            [index]: { loaded: false, error: true }
          };
        });
      }
    }, [index]);

    const handleRetry = useCallback(() => {
      setIsLoading(true);
      setHasError(false);
      // FIXED: Reset global state for retry
      setImageStates(prev => ({
        ...prev,
        [index]: { loaded: false, error: false }
      }));
    }, [index]);

    // NEW: Progressive loading with placeholder
    const renderProgressiveImage = () => {
      return (
        <View style={styles.imageWrapper}>
          {/* Placeholder/Thumbnail */}
          {isLoading && !hasError && (
            <View style={styles.placeholderContainer}>
              <ActivityIndicator size="large" color="white" />
              <Text style={styles.loadingText}>
                {isPreloaded ? 'Loading...' : 'Preloading...'}
              </Text>
            </View>
          )}
          
          {/* Main Image with Progressive Loading */}
          <Image
            source={{ uri: image.uri }}
            style={[styles.image, { width: screenWidth, height: screenHeight * 0.7 }]}
            contentFit="contain"
            transition={200}
            placeholder={isPreloaded ? null : { blurhash: 'L6PZ0Si_.AyE_3t7t7R**0o#DgR4' }}
            onLoad={handleImageLoad}
            onError={handleImageError}
            onLoadStart={() => {
              // FIXED: Only set loading if not already loaded
              if (!imageStates[index]?.loaded) {
                setIsLoading(true);
              }
            }}
            cachePolicy="memory-disk"
            priority={isPreloaded ? 'high' : 'normal'}
          />
          
          {hasError && (
            <View style={styles.imageErrorOverlay}>
              <Text style={styles.errorText}>Failed to load image</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleRetry}
              >
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      );
    };
    
    return (
      <ScrollView
        style={[styles.zoomScrollView, { width: screenWidth }]}
        contentContainerStyle={styles.zoomContainer}
        maximumZoomScale={3}
        minimumZoomScale={1}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
        {renderProgressiveImage()}
      </ScrollView>
    );
  });

  // FIXED: Memoized image items to prevent re-creation
  const imageItems = useMemo(() => {
    return safeImages.map((image, index) => (
      <ImageItem key={`${image.id || image.uri}_${index}`} image={image} index={index} />
    ));
  }, [safeImages]); // FIXED: Removed ImageItem dependency

  // SIMPLE: Don't render if no images or not visible
  if (!visible || totalImages === 0) {
    return null;
  }

  const currentImage = safeImages[currentIndex];
  if (!currentImage) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <StatusBar hidden />
      <View style={styles.container}>
        <SafeAreaView style={[styles.header, { paddingTop: insets.top }]}>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          
          <Text style={styles.imageCounter}>
            {currentIndex + 1} of {totalImages}
          </Text>
          
          {showLikeButton && onLikeToggle && (
            <TouchableOpacity 
              style={[styles.likeButton, safeImages[currentIndex]?.isLiked && styles.likedButton]} 
              onPress={() => {
                const currentImage = safeImages[currentIndex];
                if (currentImage && currentImage.id) {
                  onLikeToggle(currentImage.id, currentImage);
                }
              }}
            >
              <Text style={[styles.likeButtonText, safeImages[currentIndex]?.isLiked && styles.likedButtonText]}>
                {safeImages[currentIndex]?.isLiked ? '❤️' : '🤍'}
              </Text>
            </TouchableOpacity>
          )}
          
          {isProfileImageSelection && onProfileImageSelect && (
            <TouchableOpacity 
              style={styles.profileImageButton} 
              onPress={() => {
                const currentImage = safeImages[currentIndex];
                if (currentImage && currentImage.id) {
                  onProfileImageSelect(currentImage);
                }
              }}
            >
              <Text style={styles.profileImageButtonText}>
                📷 Set as Profile
              </Text>
            </TouchableOpacity>
          )}
          
          {!showLikeButton && !isProfileImageSelection && <View style={styles.placeholder} />}
        </SafeAreaView>

        <View style={styles.imageContainer}>
          <ScrollView
            ref={scrollViewRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleScrollEnd}
            style={styles.imageScrollView}
          >
            {imageItems}
          </ScrollView>
        </View>

        <SafeAreaView style={[styles.bottomControls, { paddingBottom: insets.bottom }]}>
          <View style={styles.controlsRow}>
            <TouchableOpacity 
              style={[styles.navButton, currentIndex === 0 && styles.disabledButton]}
              onPress={goToPrevious}
              disabled={currentIndex === 0}
            >
              <Text style={[styles.navButtonText, currentIndex === 0 && styles.disabledText]}>
                ← Previous
              </Text>
            </TouchableOpacity>

            <Text style={styles.imageIndexText}>
              {currentIndex + 1} / {totalImages}
            </Text>

            <TouchableOpacity 
              style={[styles.navButton, currentIndex === totalImages - 1 && styles.disabledButton]}
              onPress={goToNext}
              disabled={currentIndex === totalImages - 1}
            >
              <Text style={[styles.navButtonText, currentIndex === totalImages - 1 && styles.disabledText]}>
                Next →
              </Text>
            </TouchableOpacity>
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
  likeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  likeButtonText: {
    fontSize: 18,
  },
  likedButton: {
    backgroundColor: 'rgba(255, 192, 203, 0.3)',
  },
  likedButtonText: {
    fontSize: 18,
  },
  profileImageButton: {
    backgroundColor: 'rgba(76, 175, 80, 0.8)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileImageButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  imageCounter: {
    flex: 1,
    textAlign: 'center',
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  placeholder: {
    width: 44,
    height: 44,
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
  image: {},
  placeholderContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    zIndex: 1,
  },
  loadingText: {
    color: 'white',
    fontSize: 14,
    marginTop: 12,
  },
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
  errorText: {
    color: 'white',
    fontSize: 16,
    marginBottom: 16,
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
});

export default ImageViewer;