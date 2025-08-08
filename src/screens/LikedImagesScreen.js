import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/Colors';
import FirebaseService from '../services/FirebaseService';
import Logger from '../utils/Logger';
import useNetworkStatus from '../hooks/useNetworkStatus';
import ImageGrid from '../components/common/ImageGrid';
import ImageViewer from '../components/image/ImageViewer';

const LikedImagesScreen = ({ navigation }) => {
  const { isConnected } = useNetworkStatus(1000);
  const insets = useSafeAreaInsets();
  const [dimensions, setDimensions] = useState(Dimensions.get('window'));
  
  // State for liked images
  const [likedImages, setLikedImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [imageViewer, setImageViewer] = useState({
    visible: false,
    currentIndex: 0,
  });
  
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

  // Load liked images
  const loadLikedImages = useCallback(async () => {
    if (!isMountedRef.current) return;

    try {
      setLoading(true);
      setError(null);

      Logger.info('Loading liked images');

      const images = await FirebaseService.getLikedImages();

      if (!isMountedRef.current) return;

      // Filter out any invalid images
      const validImages = images.filter(img => 
        img && 
        typeof img === 'object' && 
        img.id && 
        img.uri && 
        img.filename
      );

      setLikedImages(validImages);
      setLoading(false);

    } catch (error) {
      if (!isMountedRef.current) return;
      
      Logger.error('Failed to load liked images', error);
      setError('Failed to load liked images');
      setLoading(false);
    }
  }, []);

  // Handle refresh
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadLikedImages();
    setRefreshing(false);
  }, [loadLikedImages]);

  // Handle image press
  const handleImagePress = useCallback((image, index) => {
    setImageViewer({
      visible: true,
      currentIndex: index,
    });
  }, []);

  // Handle like toggle from image viewer
  const handleLikeToggleFromViewer = useCallback(async (imageId, imageData) => {
    try {
      await FirebaseService.removeLike(imageId);
      
      // Update the current image in viewer
      setImageViewer(prev => ({
        ...prev,
        currentIndex: Math.max(0, prev.currentIndex - 1)
      }));
      
      // Refresh the list
      await loadLikedImages();
      
      Logger.info(`Image ${imageId} unliked from viewer`);
    } catch (error) {
      Logger.error('Failed to unlike image from viewer', error);
      Alert.alert('Error', 'Failed to unlike image. Please try again.');
    }
  }, [loadLikedImages]);

  // Close image viewer
  const handleCloseViewer = useCallback(() => {
    setImageViewer({
      visible: false,
      currentIndex: 0,
    });
  }, []);

  // Initial load
  useEffect(() => {
    isMountedRef.current = true;
    loadLikedImages();
    
    return () => {
      isMountedRef.current = false;
    };
  }, [loadLikedImages]);

  // Loading state
  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { paddingBottom: insets.bottom }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading liked images...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { paddingBottom: insets.bottom }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Liked Images</Text>
        <Text style={styles.headerSubtitle}>
          {likedImages.length} image{likedImages.length !== 1 ? 's' : ''} liked
        </Text>
      </View>

      {/* Error Display */}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Empty State */}
      {likedImages.length === 0 && !loading && (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>❤️</Text>
          <Text style={styles.emptyTitle}>No Liked Images</Text>
          <Text style={styles.emptyMessage}>
            Images you like will appear here. Start liking some images from your albums!
          </Text>
          <TouchableOpacity
            style={styles.browseButton}
            onPress={() => navigation.navigate('Home')}
          >
            <Text style={styles.browseButtonText}>Browse Albums</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Liked Images Grid */}
      {likedImages.length > 0 && (
        <View style={styles.imagesContainer}>
                     <ImageGrid
             images={likedImages}
             onImagePress={handleImagePress}
             numColumns={3}
             onRefresh={handleRefresh}
             refreshing={refreshing}
             dimensions={dimensions}
             showLikeButton={false}
           />
        </View>
      )}

      {/* Cache Info */}
      {likedImages.length > 0 && (
        <View style={styles.cacheInfoContainer}>
          <Text style={styles.cacheInfoText}>
            💾 Liked images are cached separately and won't be deleted when main cache is cleared
          </Text>
        </View>
      )}

      {/* Image Viewer */}
             <ImageViewer
         visible={imageViewer.visible}
         images={likedImages}
         initialIndex={imageViewer.currentIndex}
         onClose={handleCloseViewer}
         onLikeToggle={handleLikeToggleFromViewer}
         showLikeButton={true}
       />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: 20,
    paddingBottom: 140, // Increased padding for iOS home indicator + tab bar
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
  browseButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  browseButtonText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
  imagesContainer: {
    flex: 1,
    marginTop: 20,
  },
  cacheInfoContainer: {
    backgroundColor: Colors.surface,
    padding: 15,
    borderRadius: 8,
    marginTop: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#4ECDC4',
  },
  cacheInfoText: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});

export default LikedImagesScreen; 