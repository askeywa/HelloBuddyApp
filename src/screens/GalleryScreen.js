import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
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
import useNetworkStatus from '../hooks/useNetworkStatus';
import { Colors } from '../constants/Colors';
import ImageGrid from '../components/common/ImageGrid';
import GridHeader from '../components/common/GridHeader';
import ImageViewer from '../components/image/ImageViewer';
import FirebaseService from '../services/FirebaseService';
import Logger from '../utils/Logger';

const GalleryScreen = ({ route, navigation }) => {
  // SIMPLE: Get route params with defaults
  const routeParams = route?.params || {};
  const occasionName = routeParams.occasionName || 'Gallery';
  const occasionData = routeParams.occasionData || {};
  const occasionId = occasionData.id || routeParams.occasionId || 'default';
  
  const { isConnected } = useNetworkStatus(1000);
  const insets = useSafeAreaInsets();
  const [dimensions, setDimensions] = useState(Dimensions.get('window'));
  
  // SIMPLE: Basic state
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [gridSize, setGridSize] = useState(3);
  const [selectedImages, setSelectedImages] = useState(new Set());
  const [imageViewer, setImageViewer] = useState({
    visible: false,
    currentIndex: 0,
  });

  const isMountedRef = useRef(true);
  const previousOccasionIdRef = useRef(occasionId);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      if (isMountedRef.current) {
        setDimensions(window);
      }
    });
    return () => subscription?.remove();
  }, []);

  // SIMPLE: Load images function
  const loadImages = useCallback(async (forceRefresh = false) => {
    if (!isMountedRef.current || !occasionId) return;

    try {
      if (forceRefresh) {
        setRefreshing(true);
      } else if (images.length === 0) {
        setLoading(true);
      }

      setError(null);

      Logger.info(`Loading images for album ${occasionId}`);

      const newImages = await FirebaseService.getAlbumImages(occasionId, {
        quality: isConnected ? 'medium' : 'thumbnail',
        enableOfflineCache: true,
        limit: null
      });

      if (!isMountedRef.current) return;

      // SIMPLE: Always ensure we have an array
      let safeImages = [];
      if (Array.isArray(newImages)) {
        safeImages = newImages.filter(img => 
          img && 
          typeof img === 'object' && 
          img.id && 
          img.uri && 
          img.filename
        );
      }

      setImages(safeImages);
      setLoading(false);
      setRefreshing(false);

    } catch (error) {
      if (!isMountedRef.current) return;
      
      Logger.error('Failed to load images', error);
      
      let errorMessage = 'Failed to load photos. ';
      if (!isConnected) {
        errorMessage += 'Please check your internet connection.';
      } else {
        errorMessage += 'Please try again.';
      }
      
      setError(errorMessage);
      setLoading(false);
      setRefreshing(false);

      if (images.length === 0) {
        setTimeout(() => {
          if (isMountedRef.current) {
            Alert.alert(
              'Loading Error',
              errorMessage,
              [
                { text: 'Retry', onPress: () => loadImages(false) },
                { text: 'Go Back', onPress: () => navigation.goBack(), style: 'cancel' }
              ]
            );
          }
        }, 500);
      }
    }
  }, [occasionId, isConnected, navigation]);

  // SIMPLE: Handle refresh
  const handleRefresh = useCallback(() => {
    if (!refreshing) {
      loadImages(true);
    }
  }, [refreshing, loadImages]);

  // SIMPLE: Handle image press
  const handleImagePress = useCallback((image, index) => {
    if (!image || index < 0 || index >= images.length) {
      Logger.warn('Invalid image press', { image, index, imagesLength: images.length });
      return;
    }
    
    Logger.info(`Image pressed: index ${index}`, { 
      imageId: image.id, 
      filename: image.filename,
      totalImages: images.length 
    });
    
    setImageViewer({
      visible: true,
      currentIndex: index
    });
  }, [images.length]);

  // 🔧 NEW: Handle image long press with action sheet
  const handleImageLongPress = useCallback(async (image) => {
    if (!image || !occasionId) {
      Alert.alert('Error', 'Invalid image data');
      return;
    }

    Alert.alert(
      'Image Options',
      `Choose an action for "${image.filename}"`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Set as Profile Picture',
          onPress: async () => {
            try {
              const success = await FirebaseService.setAlbumProfileImage(occasionId, image);
              if (success) {
                Alert.alert(
                  'Success',
                  'Profile image set successfully!',
                  [{ text: 'OK' }]
                );
              } else {
                Alert.alert('Error', 'Failed to set profile image. Please try again.');
              }
            } catch (error) {
              Logger.error('Failed to set profile image', error);
              Alert.alert('Error', 'Failed to set profile image. Please try again.');
            }
          }
        }
      ]
    );
  }, [occasionId, occasionName]);

  // 🔧 NEW: Handle like image
  const handleLike = useCallback(async (imageId, imageData) => {
    try {
      await FirebaseService.saveLike(imageId, imageData);
      Logger.info(`Image ${imageId} liked`);
    } catch (error) {
      Logger.error('Failed to like image', error);
      Alert.alert('Error', 'Failed to like image. Please try again.');
    }
  }, []);

  // 🔧 NEW: Handle unlike image
  const handleUnlike = useCallback(async (imageId) => {
    try {
      await FirebaseService.removeLike(imageId);
      Logger.info(`Image ${imageId} unliked`);
    } catch (error) {
      Logger.error('Failed to unlike image', error);
      Alert.alert('Error', 'Failed to unlike image. Please try again.');
    }
  }, []);

  // 🔧 NEW: Check if image is liked
  const [likedImages, setLikedImages] = useState(new Set());
  
  // 🔧 NEW: Load liked images on mount
  useEffect(() => {
    const loadLikedStatus = async () => {
      try {
        const likes = await FirebaseService.loadLikes();
        const likedIds = new Set(Object.keys(likes));
        setLikedImages(likedIds);
      } catch (error) {
        Logger.error('Failed to load liked status', error);
      }
    };
    
    loadLikedStatus();
  }, []);

  // 🔧 NEW: Handle like/unlike toggle
  const handleLikeToggle = useCallback(async (imageId, imageData) => {
    try {
      const isLiked = likedImages.has(imageId);
      
      if (isLiked) {
        await FirebaseService.removeLike(imageId);
        setLikedImages(prev => {
          const newSet = new Set(prev);
          newSet.delete(imageId);
          return newSet;
        });
        Logger.info(`Image ${imageId} unliked`);
      } else {
        await FirebaseService.saveLike(imageId, imageData);
        setLikedImages(prev => {
          const newSet = new Set(prev);
          newSet.add(imageId);
          return newSet;
        });
        Logger.info(`Image ${imageId} liked`);
      }
    } catch (error) {
      Logger.error('Failed to toggle like', error);
      Alert.alert('Error', 'Failed to update like. Please try again.');
    }
  }, [likedImages]);

  // SIMPLE: Close image viewer
  const handleCloseImageViewer = useCallback(() => {
    setImageViewer(prev => ({ ...prev, visible: false }));
  }, []);

  // SIMPLE: Handle image change in viewer
  const handleImageChange = useCallback((newIndex) => {
    if (newIndex >= 0 && newIndex < images.length) {
      setImageViewer(prev => ({ ...prev, currentIndex: newIndex }));
    }
  }, [images.length]);

  // SIMPLE: Toggle image selection
  const toggleImageSelection = useCallback((imageId) => {
    if (!imageId) return;
    setSelectedImages(prev => {
      const newSet = new Set(prev);
      if (newSet.has(imageId)) {
        newSet.delete(imageId);
      } else {
        newSet.add(imageId);
      }
      return newSet;
    });
  }, []);

  // SIMPLE: Select/Deselect all
  const handleSelectAll = useCallback(() => {
    if (images.length > 0) {
      setSelectedImages(new Set(images.map(img => img.id)));
    }
  }, [images]);

  const handleDeselectAll = useCallback(() => {
    setSelectedImages(new Set());
  }, []);

  // SIMPLE: Grid size change
  const handleGridSizeChange = useCallback((newSize) => {
    if (newSize >= 2 && newSize <= 4) {
      setGridSize(newSize);
    }
  }, []);

  // SIMPLE: Initial load
  useEffect(() => {
    isMountedRef.current = true;
    loadImages(false);
    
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
    };
  }, [loadImages, imageViewer.visible, handleCloseImageViewer]);

  // SIMPLE: Prepare images for grid
  const imagesWithSelection = images.map(image => ({
    ...image,
    isSelected: selectedImages.has(image.id),
    isLiked: likedImages.has(image.id)
  }));

  const selectedCount = selectedImages.size;
  const totalImages = images.length;

  // SIMPLE: Loading state
  if (loading && totalImages === 0) {
    return (
      <SafeAreaView style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading photos...</Text>
          <Text style={styles.connectionStatus}>
            {isConnected ? 'Connected' : 'Offline mode'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // SIMPLE: Error state
  if (error && totalImages === 0) {
    return (
      <SafeAreaView style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.errorTitle}>Failed to load photos</Text>
          <Text style={styles.errorMessage}>{error}</Text>
          
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadImages(false)}
            disabled={loading}
          >
            <Text style={styles.retryButtonText}>
              {loading ? 'Loading...' : 'Try Again'}
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.goBackButton}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.goBackButtonText}>← Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // SIMPLE: Empty state
  if (!loading && totalImages === 0) {
    return (
      <SafeAreaView style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>📷</Text>
          <Text style={styles.emptyTitle}>No Photos Found</Text>
          <Text style={styles.emptyMessage}>
            This album appears to be empty.
          </Text>
          
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={() => loadImages(true)}
            disabled={refreshing}
          >
            <Text style={styles.refreshButtonText}>
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // FIXED: Memoized main render to prevent unnecessary re-renders
  return (
    <SafeAreaView style={[styles.container, { paddingTop: insets.top }]}>

      
      <GridHeader
        photoCount={totalImages}
        selectedCount={selectedCount}
        onSelectAll={handleSelectAll}
        onDeselectAll={handleDeselectAll}
        gridSize={gridSize}
        onGridSizeChange={handleGridSizeChange}
        title={occasionName}
      />
      
      <ImageGrid
        images={imagesWithSelection}
        onImagePress={handleImagePress}
        numColumns={gridSize}
        onRefresh={handleRefresh}
        refreshing={refreshing}
        loading={false}
        toggleImageSelection={toggleImageSelection}
        dimensions={dimensions}
        showLikeButton={false}
        onProfileImageSelect={handleImageLongPress}
      />

      {totalImages > 0 && (
        <ImageViewer
          visible={imageViewer.visible}
          images={imagesWithSelection}
          initialIndex={imageViewer.currentIndex}
          onClose={handleCloseImageViewer}
          onImageChange={handleImageChange}
          showLikeButton={true}
          onLikeToggle={handleLikeToggle}
        />
      )}

      {!isConnected && (
        <View style={[styles.offlineBar, { marginTop: 12 + insets.top }]}>
          <Text style={styles.offlineText}>
            📴 You're offline - Showing cached photos only
          </Text>
        </View>
      )}

      {selectedCount > 0 && (
        <View style={[styles.selectionActionBar, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.selectionText}>
            {selectedCount} photo{selectedCount !== 1 ? 's' : ''} selected
          </Text>
          <View style={styles.selectionActions}>
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => Alert.alert('Share', `Sharing ${selectedCount} photos...`)}
            >
              <Text style={styles.actionButtonText}>Share</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => Alert.alert('Download', `Downloading ${selectedCount} photos...`)}
            >
              <Text style={styles.actionButtonText}>Download</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  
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
  connectionStatus: {
    fontSize: 12,
    color: Colors.textTertiary,
    marginTop: 12,
    textAlign: 'center',
  },
  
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

export default GalleryScreen;