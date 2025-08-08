// src/services/FirebaseService.js - FIXED: Prevents multiple image loads
import { initializeApp } from 'firebase/app';
import { getStorage, ref, listAll, getDownloadURL, getMetadata } from 'firebase/storage';
import { getFirestore, doc, writeBatch } from 'firebase/firestore';
import * as FileSystem from 'expo-file-system';
import Constants from 'expo-constants';
import Logger from '../utils/Logger';
import SentryService from './SentryService';

// SIMPLE: Secure Firebase configuration
const firebaseConfig = {
  apiKey: Constants.expoConfig?.extra?.firebaseApiKey,
  authDomain: Constants.expoConfig?.extra?.firebaseAuthDomain,
  projectId: Constants.expoConfig?.extra?.firebaseProjectId,
  storageBucket: Constants.expoConfig?.extra?.firebaseStorageBucket,
  messagingSenderId: Constants.expoConfig?.extra?.firebaseMessagingSenderId,
  appId: Constants.expoConfig?.extra?.firebaseAppId
};

// SIMPLE: Validate configuration
const requiredKeys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
for (const key of requiredKeys) {
  if (!firebaseConfig[key]) {
    throw new Error(`Missing required Firebase config: ${key}`);
  }
}

const app = initializeApp(firebaseConfig);
const storage = getStorage(app);
const db = getFirestore(app);

class FirebaseService {
  constructor() {
    // 🔧 UPDATED: Permanent caching structure (no time-based expiration)
    this.albumsCache = null;
    this.albumsCacheTime = null;
    this.imageCache = new Map(); // Cache for image metadata
    this.imageListCache = new Map(); // Cache for image lists by album
    
    // 🔧 UPDATED: No time-based cache expiration
    this.CACHE_DIR = `${FileSystem.cacheDirectory}images/`;
    
    // 🔧 FIX: Add URL cache file for persistence
    this.URL_CACHE_FILE = `${FileSystem.cacheDirectory}firebase_urls.json`;
    
    // 🔧 NEW: Data usage tracking
    this.DATA_USAGE_FILE = `${FileSystem.cacheDirectory}data_usage.json`;
    this.PERFORMANCE_FILE = `${FileSystem.cacheDirectory}performance_stats.json`;
    
    // 🔧 NEW: Data usage tracking variables
    this.dataUsage = {
      totalDataFetched: 0,
      firebaseDataFetched: 0,
      cacheDataFetched: 0,
      lastReset: Date.now()
    };
    
    // 🔧 NEW: Performance tracking variables
    this.performanceStats = {
      totalRequests: 0,
      cacheHits: 0,
      cacheMisses: 0,
      responseTimes: [],
      lastReset: Date.now()
    };
    
    // 🔧 NEW: Cache size management (500MB limit)
    this.MAX_CACHE_SIZE_BYTES = 500 * 1024 * 1024; // 500MB in bytes
    this.cacheOrder = []; // Track cache order for LRU (Least Recently Used)
    this.cacheMetadata = new Map(); // Track file sizes and timestamps
    
    // 🔧 NEW: Liked images functionality
    this.LIKED_CACHE_DIR = `${FileSystem.cacheDirectory}liked_images/`;
    this.LIKED_CACHE_SIZE_LIMIT = 100 * 1024 * 1024; // 100MB for liked images
    this.LIKES_FILE = `${FileSystem.cacheDirectory}user_likes.json`;
    this.pendingLikes = new Map();
    this.lastSyncTime = Date.now();
    this.syncInterval = 12 * 60 * 60 * 1000; // 12 hours
    
    // FIXED: Better request deduplication
    this.activeRequests = new Map();
    this.isMounted = true;
    
    this.initializeCacheDirectory();
    this.startPeriodicSync();
  }

  // 🔧 FIXED: Initialize cache with data tracking
  async initializeCacheDirectory() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(this.CACHE_DIR);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(this.CACHE_DIR, { intermediates: true });
      }
      
      // 🔧 NEW: Initialize liked images cache directory
      const likedDirInfo = await FileSystem.getInfoAsync(this.LIKED_CACHE_DIR);
      if (!likedDirInfo.exists) {
        await FileSystem.makeDirectoryAsync(this.LIKED_CACHE_DIR, { intermediates: true });
      }
      
      // 🔧 FIX: Load cached URLs from disk on startup
      await this.loadCachedUrls();
      
      // 🔧 NEW: Load data usage and performance stats
      await this.loadDataUsageStats();
      await this.loadPerformanceStats();
      
      // 🔧 NEW: Load liked images data
      await this.loadLikedImages();
    } catch (error) {
      Logger.error('Error creating cache directory', error);
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: 'initializeCacheDirectory' }
      });
    }
  }

  // 🔧 UPDATED: Load cached URLs from disk (no time expiration)
  async loadCachedUrls() {
    try {
      const fileInfo = await FileSystem.getInfoAsync(this.URL_CACHE_FILE);
      if (fileInfo.exists) {
        const urlData = await FileSystem.readAsStringAsync(this.URL_CACHE_FILE);
        const cachedUrls = JSON.parse(urlData);
        
        let loadedCount = 0;
        // Load URLs into memory cache (no time-based expiration)
        for (const [key, data] of Object.entries(cachedUrls)) {
          this.imageCache.set(key, {
            url: data.url,
            metadata: data.metadata || {},
            timestamp: data.timestamp
          });
          loadedCount++;
          
          // Track cache order for LRU
          if (!this.cacheOrder.includes(key)) {
            this.cacheOrder.push(key);
          }
        }
        
        Logger.info(`Loaded ${loadedCount} cached URLs from disk (${this.imageCache.size} total in memory)`);
        
        // Track URL cache load
        SentryService.trackEvent('url_cache_loaded', {
          loadedCount,
          totalInMemory: this.imageCache.size,
          cacheFileSize: fileInfo.size
        });
      } else {
        Logger.info('No URL cache file found, starting fresh');
      }
    } catch (error) {
      Logger.warn('Error loading cached URLs', error);
      // Don't throw - app should still work without cached URLs
    }
  }

  // 🔧 UPDATED: Save URLs to disk cache
  async saveCachedUrls() {
    try {
      const urlData = {};
      for (const [key, data] of this.imageCache.entries()) {
        urlData[key] = {
          url: data.url,
          metadata: data.metadata,
          timestamp: data.timestamp
        };
      }
      
      await FileSystem.writeAsStringAsync(this.URL_CACHE_FILE, JSON.stringify(urlData));
      Logger.debug(`Saved ${this.imageCache.size} URLs to disk cache`);
    } catch (error) {
      Logger.warn('Error saving cached URLs', error);
    }
  }

  // 🔧 NEW: Get current cache size in bytes
  async getCurrentCacheSize() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(this.CACHE_DIR);
      if (!dirInfo.exists) {
        return 0;
      }

      const cacheDir = await FileSystem.readDirectoryAsync(this.CACHE_DIR);
      let totalSize = 0;
      
      for (const file of cacheDir) {
        try {
          const filePath = `${this.CACHE_DIR}${file}`;
          const fileInfo = await FileSystem.getInfoAsync(filePath);
          totalSize += fileInfo.size || 0;
        } catch (error) {
          continue;
        }
      }
      
      return totalSize;
    } catch (error) {
      Logger.error('Error calculating cache size', error);
      return 0;
    }
  }

  // 🔧 NEW: LRU cache management - remove oldest files when limit exceeded
  async enforceCacheSizeLimit() {
    try {
      const currentSize = await this.getCurrentCacheSize();
      
      if (currentSize <= this.MAX_CACHE_SIZE_BYTES) {
        return; // Within limit, no action needed
      }
      
      Logger.info(`Cache size ${(currentSize / (1024 * 1024)).toFixed(2)}MB exceeds ${(this.MAX_CACHE_SIZE_BYTES / (1024 * 1024)).toFixed(2)}MB limit`);
      
      // Get all cached files with their sizes and timestamps
      const cacheDir = await FileSystem.readDirectoryAsync(this.CACHE_DIR);
      const fileInfos = [];
      
      for (const file of cacheDir) {
        try {
          const filePath = `${this.CACHE_DIR}${file}`;
          const fileInfo = await FileSystem.getInfoAsync(filePath);
          if (fileInfo.exists) {
            fileInfos.push({
              name: file,
              path: filePath,
              size: fileInfo.size || 0,
              timestamp: fileInfo.modificationTime || 0
            });
          }
        } catch (error) {
          continue;
        }
      }
      
      // Sort by timestamp (oldest first) for LRU
      fileInfos.sort((a, b) => a.timestamp - b.timestamp);
      
      let removedSize = 0;
      let removedCount = 0;
      
      // Remove oldest files until we're under the limit
      for (const fileInfo of fileInfos) {
        if (currentSize - removedSize <= this.MAX_CACHE_SIZE_BYTES) {
          break; // We're under the limit now
        }
        
        try {
          await FileSystem.deleteAsync(fileInfo.path);
          removedSize += fileInfo.size;
          removedCount++;
          
          // Also remove from URL cache if it exists
          const cacheKey = fileInfo.name.replace('.jpg', '');
          if (this.imageCache.has(cacheKey)) {
            this.imageCache.delete(cacheKey);
          }
          
          // Remove from cache order
          const orderIndex = this.cacheOrder.indexOf(cacheKey);
          if (orderIndex > -1) {
            this.cacheOrder.splice(orderIndex, 1);
          }
          
          Logger.debug(`Removed old cache file: ${fileInfo.name} (${(fileInfo.size / 1024).toFixed(2)}KB)`);
        } catch (error) {
          Logger.warn(`Failed to remove cache file: ${fileInfo.name}`, error);
        }
      }
      
      if (removedCount > 0) {
        Logger.info(`LRU cleanup: Removed ${removedCount} files, freed ${(removedSize / (1024 * 1024)).toFixed(2)}MB`);
        
        // Save updated URL cache
        await this.saveCachedUrls();
      }
      
    } catch (error) {
      Logger.error('Error enforcing cache size limit', error);
    }
  }

  // 🔧 NEW: Load data usage stats from disk
  async loadDataUsageStats() {
    try {
      const fileInfo = await FileSystem.getInfoAsync(this.DATA_USAGE_FILE);
      if (fileInfo.exists) {
        const data = await FileSystem.readAsStringAsync(this.DATA_USAGE_FILE);
        const savedData = JSON.parse(data);
        
        // Only load if data is from today (reset daily)
        const today = new Date().toDateString();
        const savedDate = new Date(savedData.lastReset).toDateString();
        
        if (today === savedDate) {
          this.dataUsage = { ...savedData };
          Logger.info('Loaded data usage stats from disk');
        } else {
          Logger.info('Data usage stats expired, starting fresh');
        }
      }
    } catch (error) {
      Logger.warn('Error loading data usage stats', error);
    }
  }

  // 🔧 NEW: Save data usage stats to disk
  async saveDataUsageStats() {
    try {
      await FileSystem.writeAsStringAsync(this.DATA_USAGE_FILE, JSON.stringify(this.dataUsage));
      Logger.debug('Saved data usage stats to disk');
    } catch (error) {
      Logger.warn('Error saving data usage stats', error);
    }
  }

  // 🔧 NEW: Load performance stats from disk
  async loadPerformanceStats() {
    try {
      const fileInfo = await FileSystem.getInfoAsync(this.PERFORMANCE_FILE);
      if (fileInfo.exists) {
        const data = await FileSystem.readAsStringAsync(this.PERFORMANCE_FILE);
        const savedData = JSON.parse(data);
        
        // Only load if data is from today (reset daily)
        const today = new Date().toDateString();
        const savedDate = new Date(savedData.lastReset).toDateString();
        
        if (today === savedDate) {
          this.performanceStats = { ...savedData };
          Logger.info('Loaded performance stats from disk');
        } else {
          Logger.info('Performance stats expired, starting fresh');
        }
      }
    } catch (error) {
      Logger.warn('Error loading performance stats', error);
    }
  }

  // 🔧 NEW: Save performance stats to disk
  async savePerformanceStats() {
    try {
      await FileSystem.writeAsStringAsync(this.PERFORMANCE_FILE, JSON.stringify(this.performanceStats));
      Logger.debug('Saved performance stats to disk');
    } catch (error) {
      Logger.warn('Error saving performance stats', error);
    }
  }

  // 🔧 UPDATED: Prevent duplicate album requests (permanent cache)
  async getAlbums(forceRefresh = false) {
    if (!this.isMounted) {
      return [];
    }

    const startTime = Date.now();
    const transaction = SentryService.startTransaction('getAlbums', 'firebase');

    // FIXED: Check for existing request
    const requestKey = 'albums';
    if (this.activeRequests.has(requestKey)) {
      Logger.info('Albums request already in progress, waiting...');
      return this.activeRequests.get(requestKey);
    }

    try {
      // 🔧 UPDATED: Check cache first (no time expiration)
      if (!forceRefresh && this.albumsCache) {
        Logger.info('Returning cached albums');
        SentryService.trackPerformance('albums_cache_hit', Date.now() - startTime);
        return this.albumsCache;
      }

      Logger.info('Fetching albums from Firebase');
      
      // FIXED: Create and store the request promise
      const albumsPromise = this._fetchAlbumsFromFirebase();
      this.activeRequests.set(requestKey, albumsPromise);
      
      const albums = await albumsPromise;
      
      // FIXED: Cache the result and clear request
      if (this.isMounted && Array.isArray(albums)) {
        this.albumsCache = albums;
        this.albumsCacheTime = Date.now();
      }
      
      this.activeRequests.delete(requestKey);
      
      // Track performance
      const duration = Date.now() - startTime;
      SentryService.trackPerformance('albums_fetch_duration', duration);
      SentryService.trackEvent('albums_fetched', {
        count: albums.length,
        forceRefresh,
        duration,
      });
      
      if (transaction) {
        transaction.finish();
      }
      
      return albums;
      
    } catch (error) {
      this.activeRequests.delete(requestKey);
      Logger.error('Error fetching albums', error);
      
      // Track error
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: 'getAlbums' },
        extra: { forceRefresh, startTime }
      });
      
      if (transaction) {
        transaction.finish();
      }
      
      return this.albumsCache || [];
    }
  }

  // FIXED: Separate Firebase fetch logic
  async _fetchAlbumsFromFirebase() {
    const startTime = Date.now();
    
    try {
      const storageRef = ref(storage);
      const result = await listAll(storageRef);
      
      const prefixes = Array.isArray(result.prefixes) ? result.prefixes : [];
      const albums = [];
      
      for (let i = 0; i < prefixes.length; i++) {
        if (!this.isMounted) break;
        
        try {
          const folderRef = prefixes[i];
          if (!folderRef || !folderRef.name) continue;
          
          const folderContents = await listAll(folderRef);
          const items = Array.isArray(folderContents.items) ? folderContents.items : [];
          
          // Get profile image for this album
          let profileImage = null;
          if (items.length > 0) {
            try {
              const firstItem = items[0];
              const downloadURL = await getDownloadURL(firstItem);
              profileImage = {
                uri: downloadURL,
                id: firstItem.name,
                filename: firstItem.name,
                firebasePath: firstItem.fullPath
              };
            } catch (error) {
              Logger.warn(`Could not get profile image for album ${folderRef.name}`, error);
            }
          }

          albums.push({
            id: i + 1,
            name: folderRef.name || 'Unknown Album',
            count: items.length || 0,
            color: this.getColorForFolder(folderRef.name),
            date: new Date().toISOString().split('T')[0],
            description: this.getDescriptionForFolder(folderRef.name, items.length),
            firebasePath: folderRef.fullPath || '',
            folderName: folderRef.name || '',
            isLoaded: true,
            profileImage: profileImage
          });
        } catch (error) {
          Logger.error(`Error processing folder`, error);
          SentryService.captureException(error, {
            tags: { component: 'FirebaseService', method: '_fetchAlbumsFromFirebase' },
            extra: { folderIndex: i }
          });
          continue;
        }
      }
      
      const duration = Date.now() - startTime;
      SentryService.trackPerformance('firebase_albums_fetch', duration);
      
      return albums.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } catch (error) {
      const duration = Date.now() - startTime;
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: '_fetchAlbumsFromFirebase' },
        extra: { duration }
      });
      throw error;
    }
  }

  // 🔧 UPDATED: Prevent duplicate image requests with permanent caching
  async getAlbumImages(albumId, options = {}) {
    if (!this.isMounted) {
      return [];
    }

    const { quality = 'medium', enableOfflineCache = true, limit = null } = options;
    const startTime = Date.now();
    const transaction = SentryService.startTransaction('getAlbumImages', 'firebase');
    
    // FIXED: Create unique cache key for this specific request
    const cacheKey = `images_${albumId}`;
    const requestKey = `${cacheKey}_${quality}_${limit || 'all'}`;
    
    // 🔧 UPDATED: Check if we already have cached images for this album (no time expiration)
    if (this.imageListCache.has(cacheKey)) {
      const cachedData = this.imageListCache.get(cacheKey);
      Logger.info(`Returning cached images for album ${albumId}`);
      const images = cachedData.images;
      const result = limit ? images.slice(0, limit) : images;
      
      SentryService.trackPerformance('images_cache_hit', Date.now() - startTime);
      return result;
    }
    
    // FIXED: Check for active request
    if (this.activeRequests.has(requestKey)) {
      Logger.info(`Images request for album ${albumId} already in progress`);
      return this.activeRequests.get(requestKey);
    }

    try {
      // FIXED: Create and store the request promise
      const imagesPromise = this._fetchImagesFromFirebase(albumId, options);
      this.activeRequests.set(requestKey, imagesPromise);
      
      const images = await imagesPromise;
      
      // FIXED: Cache the full image list
      if (this.isMounted && Array.isArray(images)) {
        this.imageListCache.set(cacheKey, {
          images: images,
          timestamp: Date.now()
        });
      }
      
      this.activeRequests.delete(requestKey);
      
      // Track performance
      const duration = Date.now() - startTime;
      SentryService.trackPerformance('images_fetch_duration', duration);
      SentryService.trackEvent('images_fetched', {
        albumId,
        count: images.length,
        quality,
        duration,
      });
      
      if (transaction) {
        transaction.finish();
      }
      
      return images;
      
    } catch (error) {
      this.activeRequests.delete(requestKey);
      Logger.error('Error fetching album images', error);
      
      // Track error
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: 'getAlbumImages' },
        extra: { albumId, quality, limit, startTime }
      });
      
      if (transaction) {
        transaction.finish();
      }
      
      // FIXED: Return cached images if available, even if stale
      if (this.imageListCache.has(cacheKey)) {
        const cachedData = this.imageListCache.get(cacheKey);
        Logger.info(`Returning stale cached images for album ${albumId} due to error`);
        const images = cachedData.images;
        return limit ? images.slice(0, limit) : images;
      }
      
      return [];
    }
  }

  // FIXED: Separate image fetch logic - NO MORE QUALITY VARIATIONS
  async _fetchImagesFromFirebase(albumId, options) {
    const { limit = null } = options;
    const numericAlbumId = parseInt(albumId) || 0;
    const startTime = Date.now();
    
    try {
      // Get album info from cache first
      const albums = this.albumsCache || await this.getAlbums();
      const safeAlbums = Array.isArray(albums) ? albums : [];
      const album = safeAlbums.find(a => a && a.id === numericAlbumId);
      
      if (!album || !album.firebasePath) {
        Logger.warn(`Album ${albumId} not found`);
        return [];
      }
      
      Logger.info(`Loading images from: ${album.folderName}`);
      
      const folderRef = ref(storage, album.firebasePath);
      const result = await listAll(folderRef);
      
      const items = Array.isArray(result.items) ? result.items : [];
      const limitedItems = limit ? items.slice(0, limit) : items;
      
      const images = [];
      
      for (let i = 0; i < limitedItems.length; i++) {
        if (!this.isMounted) break;
        
        try {
          const imageRef = limitedItems[i];
          if (!imageRef || !imageRef.name) continue;
          
          // 🔧 FIXED: Check if we already have this image's URL cached (memory or disk)
          const imageCacheKey = `${album.firebasePath}/${imageRef.name}`;
          let imageUrl;
          let metadata = {};
          
          if (this.imageCache.has(imageCacheKey)) {
            const cachedImage = this.imageCache.get(imageCacheKey);
            imageUrl = cachedImage.url;
            metadata = cachedImage.metadata;
            Logger.debug(`Using cached URL for: ${imageRef.name}`);
            
            // 🔧 NEW: Update cache order for LRU (move to end)
            if (this.cacheOrder.includes(imageCacheKey)) {
              const index = this.cacheOrder.indexOf(imageCacheKey);
              this.cacheOrder.splice(index, 1);
              this.cacheOrder.push(imageCacheKey);
            }
            
            // 🔧 NEW: Track cache hit performance
            this.trackPerformanceMetrics(true, 0); // Cache hit has 0 response time
            
            // Track cache hit
            SentryService.trackEvent('url_cache_hit', {
              filename: imageRef.name,
              albumId: albumId
            });
          } else {
            // 🔧 FIXED: Only fetch if not cached
            const imageStartTime = Date.now();
            imageUrl = await getDownloadURL(imageRef);
            metadata = await getMetadata(imageRef).catch(() => ({}));
            
            // Track image load performance
            const imageDuration = Date.now() - imageStartTime;
            SentryService.trackImageLoad(imageUrl, imageDuration, true);
            
            // 🔧 NEW: Track cache miss performance and data usage
            this.trackPerformanceMetrics(false, imageDuration);
            this.trackDataUsage(metadata.size || 0, 'firebase');
            
            // 🔧 UPDATED: Cache the image URL and metadata (both memory and disk)
            const cacheData = {
              url: imageUrl,
              metadata: metadata,
              timestamp: Date.now()
            };
            this.imageCache.set(imageCacheKey, cacheData);
            
            // 🔧 NEW: Update cache order for LRU
            if (!this.cacheOrder.includes(imageCacheKey)) {
              this.cacheOrder.push(imageCacheKey);
            } else {
              // Move to end (most recently used)
              const index = this.cacheOrder.indexOf(imageCacheKey);
              this.cacheOrder.splice(index, 1);
              this.cacheOrder.push(imageCacheKey);
            }
            
            // 🔧 FIXED: Save to disk cache asynchronously (don't block the flow)
            this.saveCachedUrls().catch(error => 
              Logger.warn('Failed to save URL to disk cache', error)
            );
            
            Logger.debug(`Fetched and cached URL for: ${imageRef.name}`);
            
            // Track cache miss
            SentryService.trackEvent('url_cache_miss', {
              filename: imageRef.name,
              albumId: albumId,
              duration: imageDuration
            });
          }
          
          images.push({
            id: `${album.id}_${imageRef.name}_${i}`,
            uri: imageUrl || '',
            albumId: numericAlbumId,
            filename: imageRef.name || 'untitled',
            size: metadata.size || 0,
            timestamp: metadata.timeCreated || new Date().toISOString(),
            contentType: metadata.contentType || 'image/jpeg',
            isSelected: false,
            isLoaded: true,
            width: null,
            height: null,
          });
          
        } catch (error) {
          Logger.error(`Error processing image`, error);
          SentryService.captureException(error, {
            tags: { component: 'FirebaseService', method: '_fetchImagesFromFirebase' },
            extra: { albumId, imageIndex: i }
          });
          continue;
        }
      }
      
      const duration = Date.now() - startTime;
      SentryService.trackPerformance('firebase_images_fetch', duration);
      
      return images.sort((a, b) => (a.filename || '').localeCompare(b.filename || ''));
    } catch (error) {
      const duration = Date.now() - startTime;
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: '_fetchImagesFromFirebase' },
        extra: { albumId, duration }
      });
      throw error;
    }
  }

  // 🔧 UPDATED: Cache image locally with 500MB limit enforcement
  async cacheImage(cacheKey, imageData, imageUrl) {
    if (!this.isMounted || !cacheKey || !imageData || !imageUrl) {
      return null;
    }
    
    const startTime = Date.now();
    
    try {
      const safeFilename = `${cacheKey.replace(/[^a-zA-Z0-9]/g, '_')}.jpg`;
      const localPath = `${this.CACHE_DIR}${safeFilename}`;
      
      // FIXED: Check if file already exists locally
      const fileInfo = await FileSystem.getInfoAsync(localPath);
      if (fileInfo.exists) {
        Logger.info(`Image already cached locally: ${safeFilename}`);
        return localPath;
      }
      
      // 🔧 NEW: Check cache size before downloading
      const currentSize = await this.getCurrentCacheSize();
      const estimatedSize = parseInt(imageData.size || 0);
      
      if (currentSize + estimatedSize > this.MAX_CACHE_SIZE_BYTES) {
        Logger.info(`Cache would exceed ${(this.MAX_CACHE_SIZE_BYTES / (1024 * 1024)).toFixed(2)}MB limit, enforcing LRU cleanup`);
        await this.enforceCacheSizeLimit();
      }
      
      const downloadResult = await FileSystem.downloadAsync(imageUrl, localPath);
      
      if (downloadResult.status === 200) {
        Logger.info(`Image cached locally: ${safeFilename}`);
        
        const duration = Date.now() - startTime;
        const downloadedSize = parseInt(downloadResult.headers?.['content-length'] || 0);
        
        // 🔧 NEW: Track data usage for downloaded image
        this.trackDataUsage(downloadedSize, 'firebase');
        
        // 🔧 NEW: Update cache order (move to end for LRU)
        if (!this.cacheOrder.includes(cacheKey)) {
          this.cacheOrder.push(cacheKey);
        } else {
          // Move to end (most recently used)
          const index = this.cacheOrder.indexOf(cacheKey);
          this.cacheOrder.splice(index, 1);
          this.cacheOrder.push(cacheKey);
        }
        
        // 🔧 NEW: Store file metadata
        this.cacheMetadata.set(cacheKey, {
          size: downloadedSize,
          timestamp: Date.now(),
          filename: safeFilename
        });
        
        SentryService.trackPerformance('image_cache_download', duration);
        SentryService.trackEvent('image_cached', {
          filename: safeFilename,
          size: downloadedSize,
          duration,
        });
        
        return localPath;
      }
      
      return null;
    } catch (error) {
      Logger.error('Error caching image', error);
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: 'cacheImage' },
        extra: { cacheKey, imageUrl, startTime }
      });
      return null;
    }
  }

  // 🔧 FIXED: Enhanced cache stats with URL cache info
  async getCacheStats() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(this.CACHE_DIR);
      if (!dirInfo.exists) {
        return {
          totalFiles: 0,
          totalSizeBytes: 0,
          totalSizeMB: '0.00',
          memoryCache: {
            albums: this.albumsCache ? 1 : 0,
            images: this.imageCache.size,
            imageLists: this.imageListCache.size
          },
          urlCache: {
            cachedUrls: this.imageCache.size,
            urlCacheFile: await this.getUrlCacheFileInfo()
          }
        };
      }

      const cacheDir = await FileSystem.readDirectoryAsync(this.CACHE_DIR);
      const files = Array.isArray(cacheDir) ? cacheDir : [];
      let totalSize = 0;
      
      for (const file of files) {
        try {
          const filePath = `${this.CACHE_DIR}${file}`;
          const fileInfo = await FileSystem.getInfoAsync(filePath);
          totalSize += fileInfo.size || 0;
        } catch (error) {
          continue;
        }
      }
      
      const stats = {
        totalFiles: files.length,
        totalSizeBytes: totalSize,
        totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
        memoryCache: {
          albums: this.albumsCache ? 1 : 0,
          images: this.imageCache.size,
          imageLists: this.imageListCache.size
        },
        urlCache: {
          cachedUrls: this.imageCache.size,
          urlCacheFile: await this.getUrlCacheFileInfo()
        }
      };
      
      // Track cache stats
      SentryService.trackEvent('cache_stats_retrieved', {
        totalFiles: stats.totalFiles,
        totalSizeMB: stats.totalSizeMB,
        memoryCacheSize: stats.memoryCache.images + stats.memoryCache.imageLists,
        urlCacheSize: stats.urlCache.cachedUrls,
      });
      
      return stats;
    } catch (error) {
      Logger.error('Error getting cache stats', error);
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: 'getCacheStats' }
      });
      return {
        totalFiles: 0,
        totalSizeBytes: 0,
        totalSizeMB: '0.00',
        memoryCache: {
          albums: 0,
          images: 0,
          imageLists: 0
        },
        urlCache: {
          cachedUrls: 0,
          urlCacheFile: null
        }
      };
    }
  }

  // 🔧 NEW: Get URL cache file info
  async getUrlCacheFileInfo() {
    try {
      const fileInfo = await FileSystem.getInfoAsync(this.URL_CACHE_FILE);
      if (fileInfo.exists) {
        return {
          exists: true,
          size: fileInfo.size,
          sizeKB: (fileInfo.size / 1024).toFixed(2)
        };
      }
      return { exists: false, size: 0, sizeKB: '0.00' };
    } catch (error) {
      return { exists: false, size: 0, sizeKB: '0.00' };
    }
  }

  // 🔧 NEW: Track data usage
  trackDataUsage(bytes, source = 'firebase') {
    if (!this.isMounted) return;
    
    this.dataUsage.totalDataFetched += bytes;
    
    if (source === 'firebase') {
      this.dataUsage.firebaseDataFetched += bytes;
    } else if (source === 'cache') {
      this.dataUsage.cacheDataFetched += bytes;
    }
    
    // Log for debugging
    Logger.debug(`Data usage tracked: ${bytes} bytes from ${source}`);
    
    // Save to disk asynchronously
    this.saveDataUsageStats().catch(error => 
      Logger.warn('Failed to save data usage stats', error)
    );
  }

  // 🔧 NEW: Track performance metrics
  trackPerformanceMetrics(isCacheHit, responseTime) {
    if (!this.isMounted) return;
    
    this.performanceStats.totalRequests++;
    
    if (isCacheHit) {
      this.performanceStats.cacheHits++;
    } else {
      this.performanceStats.cacheMisses++;
    }
    
    // Keep only last 100 response times for average calculation
    this.performanceStats.responseTimes.push(responseTime);
    if (this.performanceStats.responseTimes.length > 100) {
      this.performanceStats.responseTimes.shift();
    }
    
    // Log for debugging
    Logger.debug(`Performance tracked: ${isCacheHit ? 'HIT' : 'MISS'} in ${responseTime}ms`);
    
    // Save to disk asynchronously
    this.savePerformanceStats().catch(error => 
      Logger.warn('Failed to save performance stats', error)
    );
  }

  // 🔧 NEW: Get data usage statistics
  async getDataUsageStats() {
    return {
      totalDataFetched: this.dataUsage.totalDataFetched,
      firebaseDataFetched: this.dataUsage.firebaseDataFetched,
      cacheDataFetched: this.dataUsage.cacheDataFetched,
      lastReset: this.dataUsage.lastReset
    };
  }

  // 🔧 NEW: Get performance statistics
  async getPerformanceStats() {
    const averageResponseTime = this.performanceStats.responseTimes.length > 0
      ? this.performanceStats.responseTimes.reduce((a, b) => a + b, 0) / this.performanceStats.responseTimes.length
      : 0;
    
    return {
      totalRequests: this.performanceStats.totalRequests,
      cacheHits: this.performanceStats.cacheHits,
      cacheMisses: this.performanceStats.cacheMisses,
      averageResponseTime: averageResponseTime,
      lastReset: this.performanceStats.lastReset
    };
  }

  // 🔧 NEW: Reset all statistics
  async resetAllStats() {
    this.dataUsage = {
      totalDataFetched: 0,
      firebaseDataFetched: 0,
      cacheDataFetched: 0,
      lastReset: Date.now()
    };
    
    this.performanceStats = {
      totalRequests: 0,
      cacheHits: 0,
      cacheMisses: 0,
      responseTimes: [],
      lastReset: Date.now()
    };
    
    // Save reset stats
    await Promise.all([
      this.saveDataUsageStats(),
      this.savePerformanceStats()
    ]);
    
    Logger.info('All statistics reset');
  }

  // 🔧 NEW: Liked images functionality
  async loadLikedImages() {
    try {
      const fileInfo = await FileSystem.getInfoAsync(this.LIKES_FILE);
      if (fileInfo.exists) {
        const data = await FileSystem.readAsStringAsync(this.LIKES_FILE);
        const likes = JSON.parse(data);
        
        // Load liked images into memory
        for (const [imageId, likeData] of Object.entries(likes)) {
          this.pendingLikes.set(imageId, likeData);
        }
        
        Logger.info(`Loaded ${this.pendingLikes.size} liked images from disk`);
      }
    } catch (error) {
      Logger.warn('Error loading liked images', error);
    }
  }

  // 🔧 NEW: Save like locally
  async saveLike(imageId, imageData) {
    try {
      // Save like data locally
      const likes = await this.loadLikes();
      likes[imageId] = {
        timestamp: Date.now(),
        imageData: imageData,
        albumId: imageData.albumId,
        filename: imageData.filename
      };
      
      // Save to local file
      await FileSystem.writeAsStringAsync(this.LIKES_FILE, JSON.stringify(likes));
      
      // Add to pending sync queue
      this.pendingLikes.set(imageId, likes[imageId]);
      
      // Cache liked image in separate cache
      await this.cacheLikedImage(imageId, imageData);
      
      Logger.info(`Image ${imageId} liked and saved locally`);
      return true;
    } catch (error) {
      Logger.error('Error saving like', error);
      return false;
    }
  }

  // 🔧 NEW: Remove like locally
  async removeLike(imageId) {
    try {
      const likes = await this.loadLikes();
      delete likes[imageId];
      
      // Save to local file
      await FileSystem.writeAsStringAsync(this.LIKES_FILE, JSON.stringify(likes));
      
      // Remove from pending sync queue
      this.pendingLikes.delete(imageId);
      
      // Remove from liked cache
      await this.removeLikedImage(imageId);
      
      Logger.info(`Image ${imageId} unliked and removed locally`);
      return true;
    } catch (error) {
      Logger.error('Error removing like', error);
      return false;
    }
  }

  // 🔧 NEW: Get all liked images
  async getLikedImages() {
    try {
      const likes = await this.loadLikes();
      const likedImages = [];
      
      for (const [imageId, likeData] of Object.entries(likes)) {
        // Try to get from liked cache first
        const likedImage = await this.getLikedImageFromCache(imageId);
        
        if (likedImage) {
          likedImages.push({
            id: imageId,
            ...likeData.imageData,
            likedAt: likeData.timestamp,
            isLiked: true
          });
        } else {
          // If not in liked cache, try to fetch from Firebase
          const fetchedImage = await this.fetchAndCacheLikedImage(imageId, likeData);
          if (fetchedImage) {
            likedImages.push(fetchedImage);
          }
        }
      }
      
      return likedImages.sort((a, b) => b.likedAt - a.likedAt); // Most recent first
    } catch (error) {
      Logger.error('Error getting liked images', error);
      return [];
    }
  }

  // 🔧 NEW: Check if image is liked
  async isImageLiked(imageId) {
    const likes = await this.loadLikes();
    return likes.hasOwnProperty(imageId);
  }

  // 🔧 NEW: Load likes from disk
  async loadLikes() {
    try {
      const fileInfo = await FileSystem.getInfoAsync(this.LIKES_FILE);
      if (fileInfo.exists) {
        const data = await FileSystem.readAsStringAsync(this.LIKES_FILE);
        return JSON.parse(data);
      }
      return {};
    } catch (error) {
      Logger.warn('Error loading likes', error);
      return {};
    }
  }

  // 🔧 NEW: Cache liked image in separate cache
  async cacheLikedImage(imageId, imageData) {
    try {
      const safeFilename = `${imageId.replace(/[^a-zA-Z0-9]/g, '_')}.jpg`;
      const localPath = `${this.LIKED_CACHE_DIR}${safeFilename}`;
      
      // Check if already cached
      const fileInfo = await FileSystem.getInfoAsync(localPath);
      if (fileInfo.exists) {
        return localPath;
      }
      
      // Get image URL from main cache or Firebase
      let imageUrl = null;
      if (this.imageCache.has(imageId)) {
        imageUrl = this.imageCache.get(imageId).url;
      } else {
        // Fetch from Firebase if not in main cache
        const album = await this.getAlbumById(imageData.albumId);
        if (album) {
          const imageRef = ref(storage, `${album.firebasePath}/${imageData.filename}`);
          imageUrl = await getDownloadURL(imageRef);
        }
      }
      
      if (imageUrl) {
        // Check liked cache size before downloading
        await this.enforceLikedCacheSizeLimit();
        
        // Download to liked cache
        const downloadResult = await FileSystem.downloadAsync(imageUrl, localPath);
        
        if (downloadResult.status === 200) {
          Logger.info(`Liked image cached: ${safeFilename}`);
          return localPath;
        }
      }
      
      return null;
    } catch (error) {
      Logger.error('Error caching liked image', error);
      return null;
    }
  }

  // 🔧 NEW: Get liked image from cache
  async getLikedImageFromCache(imageId) {
    try {
      const safeFilename = `${imageId.replace(/[^a-zA-Z0-9]/g, '_')}.jpg`;
      const localPath = `${this.LIKED_CACHE_DIR}${safeFilename}`;
      
      const fileInfo = await FileSystem.getInfoAsync(localPath);
      if (fileInfo.exists) {
        return {
          uri: localPath,
          isCached: true
        };
      }
      
      return null;
    } catch (error) {
      Logger.error('Error getting liked image from cache', error);
      return null;
    }
  }

  // 🔧 NEW: Fetch and cache liked image from Firebase
  async fetchAndCacheLikedImage(imageId, likeData) {
    try {
      const album = await this.getAlbumById(likeData.imageData.albumId);
      if (!album) return null;
      
      const imageRef = ref(storage, `${album.firebasePath}/${likeData.imageData.filename}`);
      const imageUrl = await getDownloadURL(imageRef);
      
      // Cache in liked cache
      const cachedPath = await this.cacheLikedImage(imageId, likeData.imageData);
      
      if (cachedPath) {
        return {
          id: imageId,
          ...likeData.imageData,
          likedAt: likeData.timestamp,
          isLiked: true,
          uri: cachedPath
        };
      }
      
      return null;
    } catch (error) {
      Logger.error('Error fetching and caching liked image', error);
      return null;
    }
  }

  // 🔧 NEW: Remove liked image from cache
  async removeLikedImage(imageId) {
    try {
      const safeFilename = `${imageId.replace(/[^a-zA-Z0-9]/g, '_')}.jpg`;
      const localPath = `${this.LIKED_CACHE_DIR}${safeFilename}`;
      
      await FileSystem.deleteAsync(localPath, { idempotent: true });
      Logger.info(`Removed liked image from cache: ${safeFilename}`);
    } catch (error) {
      Logger.error('Error removing liked image from cache', error);
    }
  }

  // 🔧 NEW: Enforce liked cache size limit
  async enforceLikedCacheSizeLimit() {
    try {
      const currentSize = await this.getLikedCacheSize();
      
      if (currentSize <= this.LIKED_CACHE_SIZE_LIMIT) {
        return; // Within limit
      }
      
      Logger.info(`Liked cache size ${(currentSize / (1024 * 1024)).toFixed(2)}MB exceeds ${(this.LIKED_CACHE_SIZE_LIMIT / (1024 * 1024)).toFixed(2)}MB limit`);
      
      // Get all liked cache files
      const cacheDir = await FileSystem.readDirectoryAsync(this.LIKED_CACHE_DIR);
      const fileInfos = [];
      
      for (const file of cacheDir) {
        try {
          const filePath = `${this.LIKED_CACHE_DIR}${file}`;
          const fileInfo = await FileSystem.getInfoAsync(filePath);
          if (fileInfo.exists) {
            fileInfos.push({
              name: file,
              path: filePath,
              size: fileInfo.size || 0,
              timestamp: fileInfo.modificationTime || 0
            });
          }
        } catch (error) {
          continue;
        }
      }
      
      // Sort by timestamp (oldest first) for LRU
      fileInfos.sort((a, b) => a.timestamp - b.timestamp);
      
      let removedSize = 0;
      let removedCount = 0;
      
      // Remove oldest files until under limit
      for (const fileInfo of fileInfos) {
        if (currentSize - removedSize <= this.LIKED_CACHE_SIZE_LIMIT) {
          break;
        }
        
        try {
          await FileSystem.deleteAsync(fileInfo.path);
          removedSize += fileInfo.size;
          removedCount++;
          
          Logger.debug(`Removed old liked cache file: ${fileInfo.name}`);
        } catch (error) {
          Logger.warn(`Failed to remove liked cache file: ${fileInfo.name}`, error);
        }
      }
      
      if (removedCount > 0) {
        Logger.info(`Liked cache cleanup: Removed ${removedCount} files, freed ${(removedSize / (1024 * 1024)).toFixed(2)}MB`);
      }
      
    } catch (error) {
      Logger.error('Error enforcing liked cache size limit', error);
    }
  }

  // 🔧 NEW: Get liked cache size
  async getLikedCacheSize() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(this.LIKED_CACHE_DIR);
      if (!dirInfo.exists) {
        return 0;
      }

      const cacheDir = await FileSystem.readDirectoryAsync(this.LIKED_CACHE_DIR);
      let totalSize = 0;
      
      for (const file of cacheDir) {
        try {
          const filePath = `${this.LIKED_CACHE_DIR}${file}`;
          const fileInfo = await FileSystem.getInfoAsync(filePath);
          totalSize += fileInfo.size || 0;
        } catch (error) {
          continue;
        }
      }
      
      return totalSize;
    } catch (error) {
      Logger.error('Error calculating liked cache size', error);
      return 0;
    }
  }

  // 🔧 NEW: Get album by ID
  async getAlbumById(albumId) {
    const albums = this.albumsCache || await this.getAlbums();
    return albums.find(album => album.id === parseInt(albumId));
  }

  // 🔧 NEW: Set profile image for an album
  async setAlbumProfileImage(albumId, imageData) {
    try {
      // Load existing profile images
      const profileImages = await this.loadProfileImages();
      
      // Update the profile image for this album
      profileImages[albumId] = {
        uri: imageData.uri,
        id: imageData.id,
        filename: imageData.filename,
        firebasePath: imageData.firebasePath,
        timestamp: Date.now()
      };
      
      // Save to disk
      await this.saveProfileImages(profileImages);
      
      // Update cache
      if (this.albumsCache) {
        const albumIndex = this.albumsCache.findIndex(album => album.id === parseInt(albumId));
        if (albumIndex !== -1) {
          this.albumsCache[albumIndex].profileImage = profileImages[albumId];
        }
      }
      
      Logger.info(`Profile image set for album ${albumId}`);
      return true;
    } catch (error) {
      Logger.error('Error setting profile image', error);
      return false;
    }
  }

  // 🔧 NEW: Load profile images from disk
  async loadProfileImages() {
    try {
      const profileImagesFile = `${this.CACHE_DIR}profile_images.json`;
      const fileInfo = await FileSystem.getInfoAsync(profileImagesFile);
      
      if (fileInfo.exists) {
        const content = await FileSystem.readAsStringAsync(profileImagesFile);
        return JSON.parse(content);
      }
    } catch (error) {
      Logger.warn('Error loading profile images', error);
    }
    return {};
  }

  // 🔧 NEW: Save profile images to disk
  async saveProfileImages(profileImages) {
    try {
      const profileImagesFile = `${this.CACHE_DIR}profile_images.json`;
      await FileSystem.writeAsStringAsync(profileImagesFile, JSON.stringify(profileImages));
    } catch (error) {
      Logger.error('Error saving profile images', error);
    }
  }

  // 🔧 NEW: Get profile image for an album (with fallback)
  async getAlbumProfileImage(albumId) {
    try {
      // Check custom profile images first
      const profileImages = await this.loadProfileImages();
      if (profileImages[albumId]) {
        return profileImages[albumId];
      }
      
      // Fallback to default profile image from album data
      const album = await this.getAlbumById(albumId);
      return album?.profileImage || null;
    } catch (error) {
      Logger.error('Error getting profile image', error);
      return null;
    }
  }

  // 🔧 NEW: Start periodic sync
  startPeriodicSync() {
    setInterval(() => {
      this.forceSyncIfNeeded();
    }, this.syncInterval);
  }

  // 🔧 NEW: Force sync if needed
  async forceSyncIfNeeded() {
    const timeSinceLastSync = Date.now() - this.lastSyncTime;
    
    if (timeSinceLastSync >= this.syncInterval && this.pendingLikes.size > 0) {
      Logger.info('12-hour sync triggered');
      await this.syncLikes();
      this.lastSyncTime = Date.now();
    }
  }

  // 🔧 NEW: Sync likes to Firebase
  async syncLikes() {
    if (this.pendingLikes.size === 0) return;

    try {
      const batch = writeBatch(db);
      const userId = 'anonymous'; // For now, use anonymous user
      
      for (const [imageId, data] of this.pendingLikes) {
        const docRef = doc(db, 'userLikes', `${userId}_${imageId}`);
        batch.set(docRef, data);
      }

      await batch.commit();
      Logger.info(`Synced ${this.pendingLikes.size} likes to Firebase`);
      this.pendingLikes.clear();
    } catch (error) {
      Logger.error('Sync failed, will retry on next cycle', error);
    }
  }

  // 🔧 NEW: On logout sync
  async onLogout() {
    if (this.pendingLikes.size > 0) {
      Logger.info('Logout sync triggered');
      await this.syncLikes();
    }
  }

  // 🔧 FIXED: Enhanced clear cache
  async clearCache() {
    try {
      // FIXED: Clear all caches
      this.imageCache.clear();
      this.imageListCache.clear();
      this.albumsCache = null;
      this.albumsCacheTime = null;
      this.activeRequests.clear();
      
      await FileSystem.deleteAsync(this.CACHE_DIR, { idempotent: true });
      await FileSystem.deleteAsync(this.URL_CACHE_FILE, { idempotent: true }); // Clear URL cache
      
      if (this.isMounted) {
        await this.initializeCacheDirectory();
      }
      
      Logger.info('All caches cleared successfully');
      
      // Track cache clear event
      SentryService.trackEvent('cache_cleared', {
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      Logger.error('Error clearing cache', error);
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: 'clearCache' }
      });
      throw error;
    }
  }

  // 🔧 NEW: Clear all data including statistics
  async clearAllData() {
    try {
      // Clear caches
      await this.clearCache();
      
      // Clear statistics files
      await FileSystem.deleteAsync(this.DATA_USAGE_FILE, { idempotent: true });
      await FileSystem.deleteAsync(this.PERFORMANCE_FILE, { idempotent: true });
      
      // Reset statistics in memory
      await this.resetAllStats();
      
      Logger.info('All data cleared successfully');
      
      // Track data clear event
      SentryService.trackEvent('all_data_cleared', {
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      Logger.error('Error clearing all data', error);
      SentryService.captureException(error, {
        tags: { component: 'FirebaseService', method: 'clearAllData' }
      });
      throw error;
    }
  }

  // 🔧 FIXED: Add method to clear only memory cache (keep files and URL cache)
  clearMemoryCache() {
    this.imageCache.clear();
    this.imageListCache.clear();
    this.albumsCache = null;
    this.albumsCacheTime = null;
    this.activeRequests.clear();
    Logger.info('Memory cache cleared (URL cache preserved)');
    
    // Track memory cache clear
    SentryService.trackEvent('memory_cache_cleared', {
      timestamp: new Date().toISOString(),
    });
  }

  // SIMPLE: Helper methods
  getColorForFolder(folderName) {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', 
      '#FECA57', '#FF9FF3', '#6C5CE7', '#FD79A8'
    ];
    
    if (!folderName) return colors[0];
    
    let hash = 0;
    for (let i = 0; i < folderName.length; i++) {
      hash = folderName.charCodeAt(i) + ((hash << 5) - hash);
    }
    
    return colors[Math.abs(hash) % colors.length];
  }

  getDescriptionForFolder(folderName, imageCount) {
    const count = imageCount || 0;
    return `${count} beautiful memories from ${folderName || 'this album'}`;
  }

  // 🔧 FIXED: Enhanced service management
  async dispose() {
    this.isMounted = false;
    this.activeRequests.clear();
    
    // 🔧 FIXED: Save URLs to disk before clearing memory cache
    if (this.imageCache.size > 0) {
      await this.saveCachedUrls();
    }
    
    this.imageCache.clear();
    this.imageListCache.clear();
    this.albumsCache = null;
    this.albumsCacheTime = null;
    
    // Track service disposal
    SentryService.trackEvent('firebase_service_disposed', {
      timestamp: new Date().toISOString(),
    });
  }
}

export default new FirebaseService();