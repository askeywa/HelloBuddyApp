import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  BackHandler,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/Colors';
import ViewToggle from '../components/common/ViewToggle';
import FirebaseService from '../services/FirebaseService';
import Logger from '../utils/Logger';
import useNetworkStatus from '../hooks/useNetworkStatus';

const HomeScreen = ({ navigation }) => {
  const { isConnected, connectionType } = useNetworkStatus(1000);
  const insets = useSafeAreaInsets();
  const [dimensions, setDimensions] = useState(Dimensions.get('window'));
  
  // SIMPLE: Basic state
  const [viewMode, setViewMode] = useState('list');
  const [occasions, setOccasions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [cacheStats, setCacheStats] = useState(null);
  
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

  // SIMPLE: Load cache stats
  const loadCacheStats = useCallback(async () => {
    if (!isMountedRef.current) return;
    
    try {
      const stats = await FirebaseService.getCacheStats();
      if (isMountedRef.current && stats) {
        setCacheStats(stats);
      }
    } catch (error) {
      Logger.warn('Failed to load cache stats', error);
    }
  }, []);

  // SIMPLE: Load albums function
  const loadAlbums = useCallback(async (forceRefresh = false) => {
    if (!isMountedRef.current) return;

    try {
      if (forceRefresh) {
        setRefreshing(true);
      } else if (occasions.length === 0) {
        setLoading(true);
      }

      setError(null);

      Logger.info('Loading albums from Firebase', { forceRefresh });

      const albums = await FirebaseService.getAlbums(forceRefresh);

      if (!isMountedRef.current) return;

      // SIMPLE: Always ensure we have an array
      let safeAlbums = [];
      if (Array.isArray(albums)) {
        safeAlbums = albums.filter(album => {
          return album && 
            typeof album === 'object' && 
            album.id && 
            album.name && 
            typeof album.count === 'number' &&
            album.count >= 0;
        });
      }

      // SIMPLE: Sort albums
      safeAlbums.sort((a, b) => {
        const nameComparison = String(a.name || '').localeCompare(String(b.name || ''));
        if (nameComparison === 0) {
          return (b.count || 0) - (a.count || 0);
        }
        return nameComparison;
      });

      // 🔧 NEW: Load profile images for albums
      const albumsWithProfileImages = await Promise.all(
        safeAlbums.map(async (album) => {
          try {
            const profileImage = await FirebaseService.getAlbumProfileImage(album.id);
            return {
              ...album,
              profileImage: profileImage
            };
          } catch (error) {
            Logger.warn(`Failed to load profile image for album ${album.id}`, error);
            return album;
          }
        })
      );

      setOccasions(albumsWithProfileImages);
      setLoading(false);
      setRefreshing(false);

      // Load cache stats after loading albums
      setTimeout(() => {
        if (isMountedRef.current) {
          loadCacheStats();
        }
      }, 100);

    } catch (error) {
      if (!isMountedRef.current) return;

      Logger.error('Failed to load albums', error);

      let errorMessage = 'Failed to load albums. ';
      if (!isConnected) {
        errorMessage += `No internet connection. Please check your ${connectionType || 'network'} connection.`;
      } else if (error?.code === 'storage/unauthorized') {
        errorMessage += 'Access denied. Please check Firebase permissions.';
      } else if (error?.message?.toLowerCase().includes('timeout')) {
        errorMessage += 'Request timed out. Please try again.';
      } else if (error?.code === 'storage/unknown') {
        errorMessage += 'Firebase Storage error. Please check your configuration and Storage rules.';
      } else {
        errorMessage += 'An unexpected error occurred. Please try again.';
      }

      setError(errorMessage);
      setLoading(false);
      setRefreshing(false);

      if (occasions.length === 0) {
        setTimeout(() => {
          if (isMountedRef.current) {
            Alert.alert(
              'Loading Error',
              errorMessage,
              [
                { text: 'Retry', onPress: () => loadAlbums(true) },
                { text: 'Cancel', style: 'cancel' }
              ]
            );
          }
        }, 500);
      }
    }
  }, [isConnected, connectionType, occasions.length, loadCacheStats]);

  // SIMPLE: Handle refresh
  const handleRefresh = useCallback(() => {
    if (!refreshing) {
      Logger.info('Manual refresh triggered');
      loadAlbums(true);
    }
  }, [refreshing, loadAlbums]);

  // SIMPLE: Handle view mode change
  const handleViewModeChange = useCallback((newMode) => {
    if (['list', 'grid'].includes(newMode) && newMode !== viewMode) {
      setViewMode(newMode);
    }
  }, [viewMode]);

  // SIMPLE: Navigate to gallery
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

    // Navigate to Gallery screen with proper navigation
    navigation.navigate('Gallery', {
      occasionId: occasion.id,
      occasionName: occasion.name || 'Unknown Album',
      occasionData: occasion,
    });
  }, [navigation]);



  // SIMPLE: Handle cache clearing
  const handleClearCache = useCallback(async () => {
    if (!cacheStats || cacheStats.totalFiles === 0) {
      Alert.alert('Info', 'No cache to clear.');
      return;
    }

    Alert.alert(
      'Clear Cache',
      `This will clear ${cacheStats.totalSizeMB}MB of cached data. You'll need to re-download images when viewing albums.`,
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
  }, [cacheStats, loadCacheStats]);

  // SIMPLE: Initial load
  useEffect(() => {
    isMountedRef.current = true;
    loadAlbums(false);
    
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      return false;
    });

    return () => {
      isMountedRef.current = false;
      backHandler.remove();
    };
  }, [loadAlbums]);

  // SIMPLE: Render list card
  const renderListCard = useCallback((occasion) => {
    if (!occasion || !occasion.id) {
      return null;
    }
    
    return (
      <TouchableOpacity
        key={occasion.id}
        style={[styles.listCard, { borderLeftColor: occasion.color || Colors.primary }]}
        onPress={() => navigateToGallery(occasion)}
        activeOpacity={0.7}
      >
        <View style={styles.albumContent}>
          <View style={styles.albumHeader}>
            <View style={[styles.albumIcon, { backgroundColor: occasion.color || Colors.primary }]}>
              {occasion.profileImage ? (
                <Image 
                  source={{ uri: occasion.profileImage.uri }} 
                  style={styles.albumProfileImage}
                  resizeMode="cover"
                />
              ) : (
                <Text style={styles.albumIconText}>📸</Text>
              )}
            </View>
            <View style={styles.albumInfo}>
              <Text style={styles.albumName} numberOfLines={2}>
                {occasion.name || 'Unknown Album'}
              </Text>
              <Text style={styles.albumDescription} numberOfLines={2}>
                {occasion.description || `${occasion.count || 0} beautiful memories`}
              </Text>
            </View>
          </View>
          
          <View style={styles.albumFooter}>
            <Text style={styles.photoCount}>
              {occasion.count || 0} photo{(occasion.count || 0) !== 1 ? 's' : ''}
            </Text>
            <Text style={styles.albumDate}>
              {occasion.date || 'Recent'}
            </Text>
          </View>
          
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
    );
  }, [navigateToGallery]);

  // SIMPLE: Render grid card
  const renderGridCard = useCallback(({ item: occasion, index }) => {
    if (!occasion || !occasion.id) {
      return null;
    }
    
    const cardWidth = (dimensions.width - 60) / 2;
    
    return (
      <TouchableOpacity
        key={occasion.id}
        style={[styles.gridCard, { 
          width: cardWidth, 
          backgroundColor: occasion.color || Colors.primary 
        }]}
        onPress={() => navigateToGallery(occasion)}
        activeOpacity={0.8}
      >
        <View style={styles.gridCardOverlay}>
          {occasion.profileImage ? (
            <Image 
              source={{ uri: occasion.profileImage.uri }} 
              style={styles.gridProfileImage}
              resizeMode="cover"
            />
          ) : (
            <Text style={styles.gridIcon}>📸</Text>
          )}
          <Text style={styles.gridAlbumName} numberOfLines={2}>
            {occasion.name || 'Unknown Album'}
          </Text>
          <Text style={styles.gridPhotoCount}>
            {occasion.count || 0} photo{(occasion.count || 0) !== 1 ? 's' : ''}
          </Text>
          
          {occasion.isCached && (
            <View style={styles.gridCachedIndicator}>
              <Text style={styles.gridCachedText}>📦</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  }, [navigateToGallery, dimensions.width]);

  // SIMPLE: Key extractor for FlatList
  const keyExtractor = useCallback((item, index) => {
    return item && item.id ? String(item.id) : `item_${index}`;
  }, []);

  const totalOccasions = occasions.length;

  // SIMPLE: Loading state
  if (loading && totalOccasions === 0) {
    return (
      <SafeAreaView style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading your albums...</Text>
          <Text style={styles.loadingSubtext}>
            {cacheStats?.totalFiles > 0 
              ? `Checking ${cacheStats.totalFiles} cached photos`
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

  // SIMPLE: Error state
  if (error && totalOccasions === 0) {
    return (
      <SafeAreaView style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.errorTitle}>Failed to Load Albums</Text>
          <Text style={styles.errorMessage}>{error}</Text>
          
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadAlbums(true)}
            disabled={loading}
          >
            <Text style={styles.retryButtonText}>
              {loading ? 'Loading...' : 'Try Again'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // SIMPLE: Main render
  return (
    <SafeAreaView style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.headerLeft}>
            <Text style={styles.welcomeText}>Welcome back! 👋</Text>
            <Text style={styles.subtitle}>
              Your memories are waiting
              {!isConnected && ' (Offline)'}
            </Text>
          </View>
                      <View style={styles.headerRight}>
              <ViewToggle viewMode={viewMode} onViewModeChange={handleViewModeChange} />
            </View>
        </View>

        {cacheStats && cacheStats.totalFiles > 0 && (
          <TouchableOpacity 
            style={styles.cacheInfoBar}
            onPress={handleClearCache}
          >
            <Text style={styles.cacheInfoText}>
              📦 {cacheStats.totalFiles} photos cached ({cacheStats.totalSizeMB}MB)
            </Text>
            <Text style={styles.cacheInfoAction}>Tap to clear</Text>
          </TouchableOpacity>
        )}

        {!isConnected && (
          <View style={styles.offlineBar}>
            <Text style={styles.offlineText}>
              📴 You're offline - Showing cached albums only
            </Text>
          </View>
        )}
      </View>

      {viewMode === 'list' ? (
        <ScrollView
          style={styles.albumList}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            totalOccasions === 0 && styles.scrollContentEmpty
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
        >
          {totalOccasions > 0 ? (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Your Albums</Text>
                <Text style={styles.albumCount}>
                  {totalOccasions} album{totalOccasions !== 1 ? 's' : ''}
                </Text>
              </View>

              {occasions.map(renderListCard)}
            </>
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>📱</Text>
              <Text style={styles.emptyTitle}>No Albums Found</Text>
              <Text style={styles.emptyMessage}>
                Add some photo folders to your Firebase Storage to see them here.
              </Text>
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={() => loadAlbums(true)}
                disabled={loading || refreshing}
              >
                <Text style={styles.refreshButtonText}>
                  {loading || refreshing ? '🔄 Loading...' : '🔄 Refresh'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      ) : (
        <View style={styles.gridContainer}>
          {totalOccasions > 0 ? (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Your Albums</Text>
                <Text style={styles.albumCount}>
                  {totalOccasions} album{totalOccasions !== 1 ? 's' : ''}
                </Text>
              </View>
              
              <FlatList
                data={occasions}
                renderItem={renderGridCard}
                keyExtractor={keyExtractor}
                numColumns={2}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.gridContent}
                columnWrapperStyle={styles.gridRow}
                ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    colors={[Colors.primary]}
                    tintColor={Colors.primary}
                  />
                }
              />
            </>
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>📱</Text>
              <Text style={styles.emptyTitle}>No Albums Found</Text>
              <Text style={styles.emptyMessage}>
                Add some photo folders to your Firebase Storage to see them here.
              </Text>
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={() => loadAlbums(true)}
                disabled={loading || refreshing}
              >
                <Text style={styles.refreshButtonText}>
                  {loading || refreshing ? '🔄 Loading...' : '🔄 Refresh'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {refreshing && totalOccasions > 0 && (
        <View style={styles.refreshOverlay}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.refreshOverlayText}>Refreshing albums...</Text>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingBottom: 120, // Increased padding for iOS home indicator + tab bar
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
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  
  albumList: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 140, // Increased padding for iOS home indicator + tab bar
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
  albumProfileImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
  gridProfileImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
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

export default HomeScreen;