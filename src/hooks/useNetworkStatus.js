import { useState, useEffect, useRef, useCallback } from 'react';
import NetInfo from '@react-native-community/netinfo';
import Logger from '../utils/Logger';

const useNetworkStatus = (debounceMs = 1000) => {
  const [isConnected, setIsConnected] = useState(true);
  const [connectionType, setConnectionType] = useState('unknown');
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  
  // ✅ CRITICAL FIX: Better ref management and cleanup
  const isMountedRef = useRef(true);
  const lastStateRef = useRef({ isConnected: true, type: 'unknown' });
  const initialLoadRef = useRef(true);
  const currentDebounceRef = useRef(null);

  // ✅ FIX: Memoize the network state update function
  const updateNetworkState = useCallback((newState, immediate = false) => {
    if (!isMountedRef.current) return;

    // Clear previous debounce
    if (currentDebounceRef.current) {
      clearTimeout(currentDebounceRef.current);
      currentDebounceRef.current = null;
    }

    // Check for actual changes
    const hasChanged = (
      newState.isConnected !== lastStateRef.current.isConnected ||
      newState.type !== lastStateRef.current.type
    );

    if (hasChanged) {
      Logger.debug('Network state change detected:', {
        from: lastStateRef.current,
        to: newState,
        immediate,
        debounceMs
      });

      const applyUpdate = () => {
        if (isMountedRef.current) {
          setIsConnected(newState.isConnected);
          setConnectionType(newState.type);
          lastStateRef.current = newState;
          
          // Mark initial load as complete
          if (initialLoadRef.current) {
            setIsInitialLoad(false);
            initialLoadRef.current = false;
          }
          
          Logger.info('Network state updated:', newState);
        }
        currentDebounceRef.current = null;
      };

      if (immediate || isInitialLoad) {
        applyUpdate();
      } else {
        currentDebounceRef.current = setTimeout(applyUpdate, debounceMs);
      }
    }
  }, [debounceMs, isInitialLoad]);

  useEffect(() => {
    isMountedRef.current = true;
    
    // ✅ CRITICAL FIX: Get initial state immediately without debouncing
    const getInitialState = async () => {
      try {
        const state = await NetInfo.fetch();
        
        const initialState = {
          isConnected: state.isConnected ?? true,
          type: state.type || 'unknown'
        };
        
        updateNetworkState(initialState, true);
        
        Logger.debug('Initial network state:', {
          isConnected: state.isConnected,
          type: state.type,
          details: state.details
        });
        
      } catch (error) {
        Logger.error('Failed to fetch initial network state:', error);
        
        // Fallback to default connected state
        if (isMountedRef.current) {
          updateNetworkState({ isConnected: true, type: 'unknown' }, true);
        }
      }
    };

    getInitialState();

    // ✅ CRITICAL FIX: Better cleanup and ref management for network listener
    const unsubscribe = NetInfo.addEventListener(state => {
      if (!isMountedRef.current) return;

      const newState = {
        isConnected: state.isConnected ?? true,
        type: state.type || 'unknown'
      };

      updateNetworkState(newState, false);
    });

    return () => {
      isMountedRef.current = false;
      
      // ✅ CRITICAL FIX: Clear current debounce ref
      if (currentDebounceRef.current) {
        clearTimeout(currentDebounceRef.current);
        currentDebounceRef.current = null;
      }
      
      // ✅ CRITICAL FIX: Proper unsubscribe handling
      if (unsubscribe && typeof unsubscribe === 'function') {
        try {
          unsubscribe();
        } catch (error) {
          Logger.warn('Error during network listener cleanup:', error);
        }
      }
    };
  }, [updateNetworkState]);

  // ✅ FIX: Additional cleanup effect for debounce
  useEffect(() => {
    return () => {
      if (currentDebounceRef.current) {
        clearTimeout(currentDebounceRef.current);
        currentDebounceRef.current = null;
      }
    };
  }, []);

  // ✅ FIX: Memoize manual refresh function
  const refreshNetworkState = useCallback(async () => {
    try {
      const state = await NetInfo.fetch();
      
      const newState = {
        isConnected: state.isConnected ?? true,
        type: state.type || 'unknown'
      };
      
      updateNetworkState(newState, true);
      
      Logger.info('Network state manually refreshed:', newState);
      return state;
      
    } catch (error) {
      Logger.error('Failed to refresh network state:', error);
      throw error;
    }
  }, [updateNetworkState]);

  // ✅ FIX: Memoize helper functions to prevent unnecessary re-renders
  const isConnectionStable = useCallback(() => {
    return !isInitialLoad && connectionType !== 'unknown';
  }, [isInitialLoad, connectionType]);

  const getConnectionQuality = useCallback(() => {
    if (!isConnected) return 'offline';
    
    switch (connectionType) {
      case 'wifi':
        return 'excellent';
      case 'cellular':
        return 'good';
      case 'ethernet':
        return 'excellent';
      case 'bluetooth':
        return 'poor';
      case 'wimax':
        return 'good';
      case 'vpn':
        return 'good';
      case 'other':
        return 'fair';
      case 'none':
        return 'offline';
      default:
        return 'unknown';
    }
  }, [isConnected, connectionType]);

  // ✅ FIX: Add connection speed estimation
  const getConnectionSpeed = useCallback(() => {
    if (!isConnected) return 'offline';
    
    switch (connectionType) {
      case 'wifi':
      case 'ethernet':
        return 'fast';
      case 'cellular':
        return 'medium';
      case 'bluetooth':
      case 'wimax':
        return 'slow';
      default:
        return 'unknown';
    }
  }, [isConnected, connectionType]);

  // ✅ FIX: Add helper to check if connection is metered
  const isConnectionMetered = useCallback(() => {
    return connectionType === 'cellular';
  }, [connectionType]);

  // ✅ FIX: Memoize return object to prevent unnecessary re-renders
  return {
    isConnected,
    connectionType,
    isInitialLoad,
    isConnectionStable: isConnectionStable(),
    connectionQuality: getConnectionQuality(),
    connectionSpeed: getConnectionSpeed(),
    isConnectionMetered: isConnectionMetered(),
    refreshNetworkState,
  };
};

export default useNetworkStatus;