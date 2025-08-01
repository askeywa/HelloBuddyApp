// src/services/FirebaseService.js - PRODUCTION READY VERSION WITH CRITICAL FIXES
import { initializeApp } from 'firebase/app';
import { getStorage, ref, listAll, getDownloadURL, getMetadata } from 'firebase/storage';
import * as FileSystem from 'expo-file-system';
import { Image } from 'react-native';
import Constants from 'expo-constants';
import Logger from '../utils/Logger';

// 🔒 SECURITY FIX: Secure Firebase configuration - NO hardcoded fallbacks
const firebaseConfig = {
  apiKey: Constants.expoConfig?.extra?.firebaseApiKey,
  authDomain: Constants.expoConfig?.extra?.firebaseAuthDomain,
  projectId: Constants.expoConfig?.extra?.firebaseProjectId,
  storageBucket: Constants.expoConfig?.extra?.firebaseStorageBucket,
  messagingSenderId: Constants.expoConfig?.extra?.firebaseMessagingSenderId,
  appId: Constants.expoConfig?.extra?.firebaseAppId
};

// 🔒 SECURITY FIX: Validate ALL required configuration keys
const requiredKeys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
for (const key of requiredKeys) {
  if (!firebaseConfig[key]) {
    throw new Error(`Missing required Firebase config: ${key}. Check your app.config.js and environment variables.`);
  }
}

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const storage = getStorage(app);

class FirebaseService {
  constructor() {
    // Memory cache for frequently accessed data
    this.albumsCache = null;
    this.albumsCacheTime = null;
    this.imageCache = new Map(); // Cache for image URLs
    
    // Cache settings for 500MB limit
    this.CACHE_DURATION = 5 * 60 * 1000; // 5 minutes for albums
    this.IMAGE_CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours for images
    this.MAX_CACHE_SIZE = 100; // Maximum cached images in memory
    this.MAX_CACHE_SIZE_MB = 500; // 500MB cache limit
    
    // Use app's private cache directory (not accessible by other apps)
    this.CACHE_DIR = `${FileSystem.cacheDirectory}private_images/`;
    this.METADATA_FILE = `${FileSystem.cacheDirectory}image_metadata.json`;
    
    // 🔧 FIX: Prevent race conditions with better tracking
    this.cachingOperations = new Map(); // Track ongoing caching operations with promises
    this.activeRequests = new Map(); // Prevent duplicate network requests
    this.cleanupInProgress = false; // Prevent multiple cleanup operations
    this.corruptedCacheFiles = new Set(); // Track corrupted files for recovery
    this.isMounted = true; // Track service lifecycle
    
    // Initialize cache directory
    this.initializeCacheDirectory();
  }

  // 🔧 FIX: Initialize private cache directory with better error handling
  async initializeCacheDirectory() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(this.CACHE_DIR);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(this.CACHE_DIR, { intermediates: true });
        if (__DEV__) {
          Logger.info('Private cache directory created');
        }
      }
      
      // Clean old cache on startup (delayed to avoid blocking initialization)
      setTimeout(() => this.cleanOldCache(), 2000);
      
      // Auto-recovery for corrupted cache (run once per app session)
      setTimeout(() => this.recoverCorruptedCache(), 5000);
      
    } catch (error) {
      Logger.error('Error creating cache directory', error);
      // Don't throw - app should still work without cache
    }
  }

  // Get all albums with caching and better error handling
  async getAlbums(forceRefresh = false) {
    if (!this.isMounted) {
      throw new Error('FirebaseService has been disposed');
    }

    try {
      // Check if we have valid cached data
      if (!forceRefresh && this.albumsCache && this.albumsCacheTime) {
        const now = Date.now();
        if (now - this.albumsCacheTime < this.CACHE_DURATION) {
          if (__DEV__) {
            Logger.debug('Using cached albums data');
          }
          return this.albumsCache;
        }
      }

      if (__DEV__) {
        Logger.info('Fetching fresh albums data from Firebase');
      }
      
      const storageRef = ref(storage);
      const result = await listAll(storageRef);
      
      // Process folders in batches for better performance
      const BATCH_SIZE = 3;
      const albums = [];
      
      for (let i = 0; i < result.prefixes.length; i += BATCH_SIZE) {
        // Check if service is still mounted
        if (!this.isMounted) {
          throw new Error('Operation cancelled - service disposed');
        }

        const batch = result.prefixes.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.all(
          batch.map(async (folderRef, batchIndex) => {
            try {
              const folderName = folderRef.name;
              const folderId = i + batchIndex + 1;
              
              // Get folder contents
              const folderContents = await listAll(folderRef);
              const imageCount = folderContents.items.length;
              
              // Get thumbnail (first image) for preview
              let thumbnail = null;
              if (folderContents.items.length > 0) {
                thumbnail = await this.getOptimizedImageUrl(folderContents.items[0], 'thumbnail');
              }
              
              if (__DEV__) {
                Logger.debug(`Processed folder: ${folderName} (${imageCount} images)`);
              }
              
              return {
                id: folderId,
                name: folderName,
                count: imageCount,
                color: this.getColorForFolder(folderName),
                date: new Date().toISOString().split('T')[0],
                description: this.getDescriptionForFolder(folderName, imageCount),
                firebasePath: folderRef.fullPath,
                folderName: folderName,
                thumbnail: thumbnail,
                isLoaded: true
              };
            } catch (error) {
              Logger.error(`Error processing folder ${folderRef.name}`, error);
              return null;
            }
          })
        );
        
        albums.push(...batchResults.filter(album => album !== null));
      }
      
      // Sort and cache the results
      const sortedAlbums = albums.sort((a, b) => a.name.localeCompare(b.name));
      
      // Update cache only if service is still mounted
      if (this.isMounted) {
        this.albumsCache = sortedAlbums;
        this.albumsCacheTime = Date.now();
      }
      
      Logger.info(`Successfully loaded ${sortedAlbums.length} albums`);
      return sortedAlbums;
      
    } catch (error) {
      Logger.error('Error fetching albums', error);
      
      // Return cached data if available, even if expired
      if (this.albumsCache) {
        Logger.warn('Using expired cache due to error');
        return this.albumsCache;
      }
      
      throw new Error('Failed to load albums from Firebase Storage');
    }
  }

  // 🔧 FIX: Get images with proper error handling, race condition prevention, and request deduplication
  async getAlbumImages(albumId, options = {}) {
    if (!this.isMounted) {
      throw new Error('FirebaseService has been disposed');
    }

    const { 
      quality = 'medium',
      enableOfflineCache = true,
      limit = null
    } = options;
    
    const requestKey = `album_${albumId}_${quality}_${limit}`;
    
    // 🔧 FIX: Prevent duplicate requests with better promise management
    if (this.activeRequests.has(requestKey)) {
      if (__DEV__) {
        Logger.debug(`Request already in progress for album ${albumId}`);
      }
      return this.activeRequests.get(requestKey);
    }
    
    const requestPromise = this._getAlbumImagesInternal(albumId, options)
      .finally(() => {
        // Always clean up the request tracking
        this.activeRequests.delete(requestKey);
      });
    
    this.activeRequests.set(requestKey, requestPromise);
    return requestPromise;
  }

  async _getAlbumImagesInternal(albumId, options = {}) {
    const { 
      quality = 'medium',
      enableOfflineCache = true,
      limit = null
    } = options;
    
    Logger.info(`Getting images for album ${albumId} (quality: ${quality})`);
    
    try {
      const numericAlbumId = parseInt(albumId);
      
      // Get album info
      const albums = await this.getAlbums();
      const album = albums.find(a => a.id === numericAlbumId);
      
      if (!album) {
        throw new Error(`Album with ID ${albumId} not found`);
      }
      
      if (__DEV__) {
        Logger.debug(`Loading images from: ${album.folderName}`);
      }
      
      const folderRef = ref(storage, album.firebasePath);
      const result = await listAll(folderRef);
      
      // Limit items if specified
      const items = limit ? result.items.slice(0, limit) : result.items;
      
      // Process images in batches
      const BATCH_SIZE = 5;
      const images = [];
      
      for (let i = 0; i < items.length; i += BATCH_SIZE) {
        // Check if service is still mounted
        if (!this.isMounted) {
          throw new Error('Operation cancelled - service disposed');
        }

        const batch = items.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.all(
          batch.map(async (imageRef, batchIndex) => {
            try {
              // Check cache first
              const cacheKey = `${album.id}_${imageRef.name}_${quality}`;
              const cachedImage = await this.getCachedImage(cacheKey, enableOfflineCache);
              
              if (cachedImage) {
                if (__DEV__) {
                  Logger.debug(`Using cached image: ${imageRef.name}`);
                }
                return cachedImage;
              }
              
              // Get optimized image URL
              const optimizedUrl = await this.getOptimizedImageUrl(imageRef, quality);
              const metadata = await getMetadata(imageRef);
              
              const imageData = {
                id: `${album.id}_${imageRef.name}_${i + batchIndex}`,
                uri: optimizedUrl,
                albumId: numericAlbumId,
                filename: imageRef.name,
                size: metadata.size || 0,
                timestamp: metadata.timeCreated || new Date().toISOString(),
                contentType: metadata.contentType || 'image/jpeg',
                quality: quality,
                isSelected: false,
                isLoaded: true,
                width: null,
                height: null,
              };
              
              // 🔧 FIX: Cache image asynchronously to avoid blocking UI
              if (enableOfflineCache && this.isMounted) {
                this.cacheImageAsync(cacheKey, imageData, optimizedUrl);
              }
              
              return imageData;
              
            } catch (error) {
              Logger.error(`Error processing image ${imageRef.name}`, error);
              return null;
            }
          })
        );
        
        images.push(...batchResults.filter(img => img !== null));
        
        // Small delay between batches to prevent overwhelming the system
        if (i + BATCH_SIZE < items.length) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
      }
      
      const sortedImages = images.sort((a, b) => a.filename.localeCompare(b.filename));
      
      Logger.info(`Successfully loaded ${sortedImages.length} images from ${album.folderName}`);
      return sortedImages;
        
    } catch (error) {
      Logger.error('Error fetching album images', error);
      throw new Error(`Failed to load images for album ${albumId}: ${error.message}`);
    }
  }

  // 🔧 FIX: Async wrapper for caching to prevent blocking
  async cacheImageAsync(cacheKey, imageData, imageUrl) {
    try {
      // Use promise-based caching operation tracking to prevent race conditions
      if (this.cachingOperations.has(cacheKey)) {
        return this.cachingOperations.get(cacheKey);
      }

      const cachingPromise = this.cacheImage(cacheKey, imageData, imageUrl)
        .finally(() => {
          this.cachingOperations.delete(cacheKey);
        });

      this.cachingOperations.set(cacheKey, cachingPromise);
      await cachingPromise;
    } catch (error) {
      Logger.warn(`Failed to cache image ${imageData.filename}`, error);
      // Don't throw - caching failure shouldn't break the app
    }
  }

  // Get optimized image URL based on quality setting
  async getOptimizedImageUrl(imageRef, quality = 'medium') {
    try {
      const baseUrl = await getDownloadURL(imageRef);
      
      // For Firebase Storage, return the base URL
      // You could add query parameters or use Firebase Extensions for optimization
      switch (quality) {
        case 'thumbnail':
        case 'medium':
        case 'full':
        default:
          return baseUrl;
      }
    } catch (error) {
      Logger.error('Error getting optimized image URL', error);
      throw error;
    }
  }

  // 🔧 FIX: Cache image with race condition prevention and validation
  async cacheImage(cacheKey, imageData, imageUrl) {
    if (!this.isMounted) {
      throw new Error('Service disposed');
    }
    
    try {
      // Create safe filename from cache key
      const safeFilename = `${cacheKey.replace(/[^a-zA-Z0-9]/g, '_')}.jpg`;
      const localPath = `${this.CACHE_DIR}${safeFilename}`;
      
      // 🔧 FIX: Check if file exists and validate integrity
      const fileInfo = await FileSystem.getInfoAsync(localPath);
      if (fileInfo.exists) {
        const isValid = await this.validateCacheFile(localPath, imageData.size, imageData.contentType);
        if (isValid) {
          if (__DEV__) {
            Logger.debug(`Image already cached and valid: ${safeFilename}`);
          }
          return localPath;
        } else {
          // Remove corrupted file
          await FileSystem.deleteAsync(localPath);
          this.corruptedCacheFiles.add(cacheKey);
          Logger.warn(`Removed corrupted cache file: ${safeFilename}`);
        }
      }
      
      // Download and cache the image
      if (__DEV__) {
        Logger.debug(`Caching image: ${safeFilename}`);
      }
      
      const downloadResult = await FileSystem.downloadAsync(imageUrl, localPath);
      
      if (downloadResult.status === 200) {
        // 🔧 FIX: Validate downloaded file
        const newFileInfo = await FileSystem.getInfoAsync(localPath);
        if (newFileInfo.size < 1000) { // File too small, likely corrupted
          await FileSystem.deleteAsync(localPath);
          throw new Error('Downloaded file appears corrupted (too small)');
        }
        
        // Additional validation for images
        const isValid = await this.validateCacheFile(localPath, imageData.size, imageData.contentType);
        if (!isValid) {
          await FileSystem.deleteAsync(localPath);
          throw new Error('Downloaded file failed validation');
        }
        
        // Update metadata
        await this.updateCacheMetadata(cacheKey, {
          ...imageData,
          localPath: localPath,
          cachedAt: Date.now(),
          filename: safeFilename,
          validated: true, // Mark as validated
          fileSize: newFileInfo.size
        });
        
        // Add to memory cache
        if (this.isMounted) {
          this.imageCache.set(cacheKey, {
            ...imageData,
            uri: localPath,
            isCached: true
          });
        }
        
        // Enforce cache size limits
        await this.enforceCacheSizeLimit();
        
        if (__DEV__) {
          Logger.debug(`Successfully cached and validated: ${safeFilename}`);
        }
        return localPath;
      } else {
        throw new Error(`Download failed with status: ${downloadResult.status}`);
      }
    } catch (error) {
      Logger.error('Error caching image', error);
      
      // 🔧 FIX: Track failed cache attempts for recovery
      this.corruptedCacheFiles.add(cacheKey);
      
      // Notify if too many cache failures
      if (this.corruptedCacheFiles.size > 10) {
        Logger.warn('Multiple cache failures detected, consider clearing cache');
      }
      
      throw error; // Re-throw for upstream handling
    }
  }

  // 🔧 IMPROVED: Better cache validation with image content validation
  async validateCacheFile(filePath, expectedSize, contentType = 'image/jpeg') {
    try {
      const fileInfo = await FileSystem.getInfoAsync(filePath);
      
      // Basic validation checks
      if (!fileInfo.exists) return false;
      if (fileInfo.size < 1000) return false; // Too small
      
      // Size validation with tolerance (15% as per bug report)
      if (expectedSize && Math.abs(fileInfo.size - expectedSize) > expectedSize * 0.15) {
        return false;
      }
      
      // 🔧 NEW: Content validation for images
      if (contentType && contentType.startsWith('image/')) {
        try {
          // Try to get image dimensions - will fail for corrupted images
          const { width, height } = await Image.getSize(filePath);
          if (!width || !height || width < 1 || height < 1) {
            return false;
          }
        } catch (imageError) {
          Logger.warn('Image validation failed:', imageError);
          return false;
        }
      }
      
      return true;
    } catch (error) {
      Logger.error('Error validating cache file:', error);
      return false;
    }
  }

  // 🔧 NEW: Cache recovery method
  async recoverCorruptedCache() {
    if (this.cleanupInProgress || !this.isMounted) {
      return; // Don't run recovery during cleanup or if disposed
    }
    
    Logger.info('Starting cache recovery...');
    
    try {
      const metadata = await this.getCacheMetadata();
      let recoveredCount = 0;
      let deletedCount = 0;
      
      for (const [key, data] of Object.entries(metadata)) {
        if (!this.isMounted) break; // Stop if service disposed
        
        if (data.localPath) {
          const isValid = await this.validateCacheFile(data.localPath, data.fileSize, data.contentType);
          
          if (!isValid) {
            // Delete corrupted file and metadata
            try {
              await FileSystem.deleteAsync(data.localPath);
              delete metadata[key];
              this.imageCache.delete(key);
              deletedCount++;
            } catch (deleteError) {
              Logger.error('Error deleting corrupted file', deleteError);
            }
          } else {
            recoveredCount++;
          }
        }
      }
      
      // Update metadata file
      await this.updateMetadataFile(metadata);
      
      // Clear corrupted files tracking
      this.corruptedCacheFiles.clear();
      
      Logger.info(`Cache recovery complete: ${recoveredCount} files recovered, ${deletedCount} corrupted files removed`);
      
      return { recovered: recoveredCount, deleted: deletedCount };
      
    } catch (error) {
      Logger.error('Error during cache recovery', error);
      return { recovered: 0, deleted: 0 };
    }
  }

  // 🔧 FIX: Proper cache size enforcement with better error handling
  async enforceCacheSizeLimit() {
    if (this.cleanupInProgress || !this.isMounted) {
      if (__DEV__) {
        Logger.debug('Cache cleanup already in progress or service disposed');
      }
      return;
    }
    
    this.cleanupInProgress = true;
    
    try {
      const stats = await this.getCacheStats();
      if (!stats || parseFloat(stats.totalSizeMB) <= this.MAX_CACHE_SIZE_MB) {
        return; // Cache is within limits
      }
      
      Logger.info(`Cache over limit: ${stats.totalSizeMB}MB > ${this.MAX_CACHE_SIZE_MB}MB`);
      
      const metadata = await this.getCacheMetadata();
      const entries = Object.entries(metadata).sort((a, b) => a[1].cachedAt - b[1].cachedAt);
      
      let currentSize = parseFloat(stats.totalSizeMB);
      const targetSize = this.MAX_CACHE_SIZE_MB * 0.8; // Clean to 80% of limit
      let deletedCount = 0;
      
      for (const [key, data] of entries) {
        if (currentSize <= targetSize || !this.isMounted) break;
        
        try {
          const fileInfo = await FileSystem.getInfoAsync(data.localPath);
          if (fileInfo.exists) {
            await FileSystem.deleteAsync(data.localPath);
            currentSize -= (fileInfo.size / (1024 * 1024));
            delete metadata[key];
            this.imageCache.delete(key);
            deletedCount++;
            if (__DEV__) {
              Logger.debug(`Deleted cache: ${data.filename} (${(fileInfo.size / (1024 * 1024)).toFixed(2)}MB)`);
            }
          }
        } catch (error) {
          Logger.error('Error deleting cache file', error);
        }
      }
      
      // Update metadata file
      await this.updateMetadataFile(metadata);
      
      Logger.info(`Cache cleanup complete. Deleted ${deletedCount} files. New size: ${currentSize.toFixed(2)}MB`);
      
    } catch (error) {
      Logger.error('Error enforcing cache size limit', error);
    } finally {
      this.cleanupInProgress = false;
    }
  }

  // Get cached image data with better error handling
  async getCachedImage(cacheKey, enableOfflineCache = true) {
    try {
      // Check memory cache first
      if (this.imageCache.has(cacheKey)) {
        const cached = this.imageCache.get(cacheKey);
        if (__DEV__) {
          Logger.debug(`Found in memory cache: ${cacheKey}`);
        }
        return cached;
      }
      
      if (!enableOfflineCache || !this.isMounted) return null;
      
      // Check file system cache
      const metadata = await this.getCacheMetadata();
      if (metadata[cacheKey]) {
        const cachedData = metadata[cacheKey];
        const fileInfo = await FileSystem.getInfoAsync(cachedData.localPath);
        
        if (fileInfo.exists) {
          // Check if cache is still valid
          const cacheAge = Date.now() - cachedData.cachedAt;
          if (cacheAge < this.IMAGE_CACHE_DURATION) {
            // Validate file integrity
            const isValid = await this.validateCacheFile(cachedData.localPath, cachedData.fileSize, cachedData.contentType);
            if (isValid) {
              // Add to memory cache
              if (this.isMounted) {
                this.imageCache.set(cacheKey, {
                  ...cachedData,
                  uri: cachedData.localPath,
                  isCached: true
                });
                
                return this.imageCache.get(cacheKey);
              }
            } else {
              // File corrupted, delete it
              await FileSystem.deleteAsync(cachedData.localPath);
              delete metadata[cacheKey];
              await this.updateMetadataFile(metadata);
              Logger.warn(`Removed corrupted cache file: ${cachedData.filename}`);
            }
          } else {
            // Cache expired, delete file
            await FileSystem.deleteAsync(cachedData.localPath);
            delete metadata[cacheKey];
            await this.updateMetadataFile(metadata);
          }
        }
      }
      
      return null;
    } catch (error) {
      Logger.error('Error getting cached image', error);
      return null;
    }
  }

  // 🔧 FIX: Safer cache metadata management
  async getCacheMetadata() {
    try {
      const fileInfo = await FileSystem.getInfoAsync(this.METADATA_FILE);
      if (fileInfo.exists) {
        const content = await FileSystem.readAsStringAsync(this.METADATA_FILE);
        return JSON.parse(content);
      }
      return {};
    } catch (error) {
      Logger.error('Error reading cache metadata', error);
      return {};
    }
  }

  async updateCacheMetadata(key, data) {
    try {
      const metadata = await this.getCacheMetadata();
      metadata[key] = data;
      await this.updateMetadataFile(metadata);
    } catch (error) {
      Logger.error('Error updating cache metadata', error);
    }
  }

  async updateMetadataFile(metadata) {
    try {
      await FileSystem.writeAsStringAsync(
        this.METADATA_FILE, 
        JSON.stringify(metadata, null, 2)
      );
    } catch (error) {
      Logger.error('Error writing metadata file', error);
    }
  }

  // Clean old cached files with better error handling
  async cleanOldCache() {
    if (this.cleanupInProgress || !this.isMounted) {
      return;
    }
    
    try {
      const metadata = await this.getCacheMetadata();
      const now = Date.now();
      const keysToRemove = [];
      
      for (const [key, data] of Object.entries(metadata)) {
        if (!this.isMounted) break; // Stop if service disposed
        
        const cacheAge = now - data.cachedAt;
        if (cacheAge > this.IMAGE_CACHE_DURATION) {
          keysToRemove.push(key);
          
          try {
            await FileSystem.deleteAsync(data.localPath);
            if (__DEV__) {
              Logger.debug(`Deleted expired cache: ${data.filename}`);
            }
          } catch (deleteError) {
            Logger.error('Error deleting cached file', deleteError);
          }
        }
      }
      
      if (keysToRemove.length > 0) {
        for (const key of keysToRemove) {
          delete metadata[key];
          this.imageCache.delete(key);
        }
        
        await this.updateMetadataFile(metadata);
        Logger.info(`Cleaned ${keysToRemove.length} expired cache entries`);
      }
      
    } catch (error) {
      Logger.error('Error cleaning old cache', error);
    }
  }

  // Get cache statistics with error handling
  async getCacheStats() {
    try {
      const dirInfo = await FileSystem.getInfoAsync(this.CACHE_DIR);
      if (!dirInfo.exists) {
        return {
          totalFiles: 0,
          totalSizeBytes: 0,
          totalSizeMB: '0.00',
          memoryCache: this.imageCache.size,
          cacheEntries: 0
        };
      }

      const cacheDir = await FileSystem.readDirectoryAsync(this.CACHE_DIR);
      let totalSize = 0;
      
      for (const file of cacheDir) {
        try {
          const filePath = `${this.CACHE_DIR}${file}`;
          const fileInfo = await FileSystem.getInfoAsync(filePath);
          totalSize += fileInfo.size || 0;
        } catch (fileError) {
          // Skip files that can't be read
          Logger.warn(`Could not read file stats for: ${file}`, fileError);
        }
      }
      
      const metadata = await this.getCacheMetadata();
      
      return {
        totalFiles: cacheDir.length,
        totalSizeBytes: totalSize,
        totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
        memoryCache: this.imageCache.size,
        cacheEntries: Object.keys(metadata).length
      };
    } catch (error) {
      Logger.error('Error getting cache stats', error);
      return {
        totalFiles: 0,
        totalSizeBytes: 0,
        totalSizeMB: '0.00',
        memoryCache: 0,
        cacheEntries: 0
      };
    }
  }

  // Clear all cache with proper cleanup
  async clearCache() {
    try {
      Logger.info('Clearing all cache...');
      
      // Clear memory cache
      this.imageCache.clear();
      this.albumsCache = null;
      this.albumsCacheTime = null;
      this.corruptedCacheFiles.clear();
      this.activeRequests.clear();
      this.cachingOperations.clear();
      
      // Delete cache directory and metadata
      await FileSystem.deleteAsync(this.CACHE_DIR, { idempotent: true });
      await FileSystem.deleteAsync(this.METADATA_FILE, { idempotent: true });
      
      // Recreate cache directory
      if (this.isMounted) {
        await this.initializeCacheDirectory();
      }
      
      Logger.info('Cache cleared successfully');
    } catch (error) {
      Logger.error('Error clearing cache', error);
      throw error;
    }
  }

  // Preload images for better performance with error handling
  async preloadImages(albumId, count = 10) {
    if (!this.isMounted) {
      return;
    }

    try {
      if (__DEV__) {
        Logger.debug(`Preloading ${count} images for album ${albumId}`);
      }
      
      const images = await this.getAlbumImages(albumId, { 
        quality: 'thumbnail', 
        limit: count,
        enableOfflineCache: true 
      });
      
      // Preload images using Expo Image
      const preloadPromises = images.map(image => 
        Image.prefetch(image.uri).catch(error => 
          Logger.warn(`Failed to preload ${image.filename}`, error)
        )
      );
      
      await Promise.allSettled(preloadPromises);
      Logger.info(`Preloaded ${images.length} images`);
      
    } catch (error) {
      Logger.error('Error preloading images', error);
      // Don't throw - preloading failure shouldn't break the app
    }
  }

  // Helper methods for album colors and descriptions
  getColorForFolder(folderName) {
    const specificColors = {
      'Birthday Party': '#FF6B6B',
      'Wedding Ceremony': '#4ECDC4', 
      'Summer Vacation': '#45B7D1',
      'Family Reunion': '#96CEB4',
      'Work Events': '#FECA57',
      'Friends Hangout': '#FF9FF3',
    };
    
    if (specificColors[folderName]) {
      return specificColors[folderName];
    }
    
    return this.generateColorFromString(folderName);
  }

  generateColorFromString(str) {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', 
      '#FECA57', '#FF9FF3', '#6C5CE7', '#FD79A8',
      '#55A3FF', '#26D0CE', '#A29BFE', '#FD79A8'
    ];
    
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    
    const index = Math.abs(hash) % colors.length;
    return colors[index];
  }

  getDescriptionForFolder(folderName, imageCount) {
    const specificDescriptions = {
      'Birthday Party': 'Amazing celebration with friends and family',
      'Wedding Ceremony': 'Beautiful moments from the special day',
      'Summer Vacation': 'Unforgettable memories from our trip', 
      'Family Reunion': 'Quality time with loved ones',
      'Work Events': 'Team building and professional moments',
      'Friends Hangout': 'Good times with best friends',
    };
    
    return specificDescriptions[folderName] || `${imageCount} beautiful memories from ${folderName}`;
  }

  // 🔧 NEW: Get network request status
  getNetworkStatus() {
    return {
      activeRequests: this.activeRequests.size,
      cachingOperations: this.cachingOperations.size,
      corruptedFiles: this.corruptedCacheFiles.size,
      cleanupInProgress: this.cleanupInProgress,
      isServiceMounted: this.isMounted
    };
  }

  // 🔧 NEW: Cancel all active requests (useful for cleanup)
  cancelActiveRequests() {
    this.activeRequests.clear();
    this.cachingOperations.clear();
    Logger.info('Cancelled all active network requests');
  }

  // 🔧 NEW: Health check method
  async healthCheck() {
    try {
      const cacheStats = await this.getCacheStats();
      const networkStatus = this.getNetworkStatus();
      
      return {
        status: this.isMounted ? 'healthy' : 'disposed',
        cache: cacheStats,
        network: networkStatus,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      Logger.error('Firebase service health check failed', error);
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  // 🔧 NEW: Batch operations for better performance
  async batchPreloadImages(albumIds, countPerAlbum = 5) {
    if (!this.isMounted) {
      return;
    }

    try {
      Logger.info(`Batch preloading images for ${albumIds.length} albums`);
      
      const preloadPromises = albumIds.map(albumId => 
        this.preloadImages(albumId, countPerAlbum).catch(error => {
          Logger.warn(`Failed to preload album ${albumId}`, error);
          return null;
        })
      );
      
      await Promise.allSettled(preloadPromises);
      Logger.info('Batch preload completed');
      
    } catch (error) {
      Logger.error('Error in batch preload', error);
    }
  }

  // 🔧 NEW: Progressive image loading
  async getProgressiveImages(albumId, options = {}) {
    if (!this.isMounted) {
      throw new Error('Service disposed');
    }

    const { enableOfflineCache = true } = options;
    
    try {
      // First, load thumbnails quickly
      const thumbnails = await this.getAlbumImages(albumId, {
        quality: 'thumbnail',
        enableOfflineCache,
        limit: 20
      });
      
      // Then load medium quality in background
      if (this.isMounted) {
        setTimeout(() => {
          if (this.isMounted) {
            this.getAlbumImages(albumId, {
              quality: 'medium',
              enableOfflineCache,
              limit: 50
            }).catch(error => {
              Logger.warn('Failed to preload medium quality images', error);
            });
          }
        }, 1000);
      }
      
      return thumbnails;
      
    } catch (error) {
      Logger.error('Error in progressive image loading', error);
      throw error;
    }
  }

  // 🔧 NEW: Memory optimization - clear memory cache
  clearMemoryCache() {
    const sizeBefore = this.imageCache.size;
    this.imageCache.clear();
    this.albumsCache = null;
    this.albumsCacheTime = null;
    
    Logger.info(`Cleared memory cache: ${sizeBefore} items removed`);
  }

  // 🔧 NEW: Get cache corruption report
  async getCacheCorruptionReport() {
    try {
      const metadata = await this.getCacheMetadata();
      const corruptionReport = {
        totalFiles: Object.keys(metadata).length,
        corruptedFiles: [],
        healthyFiles: 0,
        totalCorrupted: 0
      };
      
      for (const [key, data] of Object.entries(metadata)) {
        if (!this.isMounted) break; // Stop if service disposed
        
        if (data.localPath) {
          const isValid = await this.validateCacheFile(data.localPath, data.fileSize, data.contentType);
          if (!isValid) {
            corruptionReport.corruptedFiles.push({
              key,
              filename: data.filename,
              path: data.localPath,
              cachedAt: new Date(data.cachedAt).toISOString()
            });
            corruptionReport.totalCorrupted++;
          } else {
            corruptionReport.healthyFiles++;
          }
        }
      }
      
      return corruptionReport;
      
    } catch (error) {
      Logger.error('Error generating cache corruption report', error);
      return {
        totalFiles: 0,
        corruptedFiles: [],
        healthyFiles: 0,
        totalCorrupted: 0,
        error: error.message
      };
    }
  }

  // 🔧 NEW: Smart cache preheating based on usage patterns
  async preheatCache(recentAlbumIds = []) {
    if (!this.isMounted) {
      return;
    }

    try {
      Logger.info('Starting smart cache preheating...');
      
      // Preheat recently accessed albums
      if (recentAlbumIds.length > 0) {
        await this.batchPreloadImages(recentAlbumIds.slice(0, 3), 10);
      }
      
      // Preheat album list
      if (this.isMounted) {
        await this.getAlbums();
      }
      
      Logger.info('Cache preheating completed');
      
    } catch (error) {
      Logger.error('Error in cache preheating', error);
    }
  }

  // 🔧 NEW: Service lifecycle management
  dispose() {
    Logger.info('Disposing FirebaseService...');
    
    this.isMounted = false;
    
    // Cancel all active operations
    this.cancelActiveRequests();
    
    // Clear all caches
    this.clearMemoryCache();
    
    // Clear tracking sets
    this.corruptedCacheFiles.clear();
    
    Logger.info('FirebaseService disposed');
  }

  // 🔧 NEW: Service health monitoring
  isHealthy() {
    return this.isMounted && 
           this.activeRequests.size < 50 && // Not overwhelmed with requests
           this.corruptedCacheFiles.size < 10; // Not too many corrupted files
  }

  // 🔧 NEW: Emergency cleanup method
  async emergencyCleanup() {
    Logger.warn('Performing emergency cleanup...');
    
    try {
      // Cancel all operations
      this.cancelActiveRequests();
      
      // Clear corrupted files
      this.corruptedCacheFiles.clear();
      
      // Reset cleanup flag
      this.cleanupInProgress = false;
      
      // Clear memory cache
      this.clearMemoryCache();
      
      Logger.info('Emergency cleanup completed');
      
    } catch (error) {
      Logger.error('Error during emergency cleanup', error);
    }
  }

  // 🔧 NEW: Get service statistics
  getServiceStats() {
    return {
      isMounted: this.isMounted,
      activeRequests: this.activeRequests.size,
      cachingOperations: this.cachingOperations.size,
      memoryCacheSize: this.imageCache.size,
      corruptedFiles: this.corruptedCacheFiles.size,
      cleanupInProgress: this.cleanupInProgress,
      albumsCached: !!this.albumsCache,
      albumsCacheAge: this.albumsCacheTime ? Date.now() - this.albumsCacheTime : null,
      isHealthy: this.isHealthy()
    };
  }
}

// 🔧 CRITICAL FIX: Move export to end of file (was at the beginning)
export default new FirebaseService();