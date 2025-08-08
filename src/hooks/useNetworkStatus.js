import { useState, useEffect, useRef, useCallback } from 'react';
import NetInfo from '@react-native-community/netinfo';
import Logger from '../utils/Logger';

const useNetworkStatus = (debounceMs = 1000) => {
  // SIMPLE: Basic state with safe defaults
  const [isConnected, setIsConnected] = useState(true);
  const [connectionType, setConnectionType] = useState('unknown');
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  
  const isMountedRef = useRef(true);
  const debounceTimeoutRef = useRef(null);

  // SIMPLE: Update network state with null safety - FIXED: Remove from dependencies
  const updateNetworkState = useCallback((state, immediate = false) => {
    if (!isMountedRef.current || !state) {
      return;
    }

    // SIMPLE: Clear any existing timeout
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = null;
    }

    // SIMPLE: Extract safe values
    const safeIsConnected = state.isConnected === true;
    const safeConnectionType = state.type || 'unknown';

    const applyUpdate = () => {
      if (isMountedRef.current) {
        setIsConnected(safeIsConnected);
        setConnectionType(safeConnectionType);
        setIsInitialLoad(false);
        
        Logger.info('Network state updated:', {
          isConnected: safeIsConnected,
          type: safeConnectionType
        });
      }
    };

    if (immediate) {
      applyUpdate();
    } else {
      debounceTimeoutRef.current = setTimeout(applyUpdate, debounceMs);
    }
  }, [debounceMs]); // FIXED: Only include primitive values

  // SIMPLE: Get initial network state
  const getInitialState = useCallback(async () => {
    try {
      const state = await NetInfo.fetch();
      updateNetworkState(state, true);
    } catch (error) {
      Logger.error('Failed to get initial network state:', error);
      // SIMPLE: Fallback to connected state
      if (isMountedRef.current) {
        setIsConnected(true);
        setConnectionType('unknown');
        setIsInitialLoad(false);
      }
    }
  }, [updateNetworkState]);

  // SIMPLE: Setup network listener - FIXED: Remove function dependencies
  useEffect(() => {
    isMountedRef.current = true;
    
    // FIXED: Call getInitialState directly without dependency
    const initNetwork = async () => {
      try {
        const state = await NetInfo.fetch();
        updateNetworkState(state, true);
      } catch (error) {
        Logger.error('Failed to get initial network state:', error);
        if (isMountedRef.current) {
          setIsConnected(true);
          setConnectionType('unknown');
          setIsInitialLoad(false);
        }
      }
    };
    
    initNetwork();
    
    // Setup listener with null safety
    const unsubscribe = NetInfo.addEventListener(state => {
      if (isMountedRef.current && state) {
        updateNetworkState(state, false);
      }
    });

    return () => {
      isMountedRef.current = false;
      
      // SIMPLE: Clear timeout
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
        debounceTimeoutRef.current = null;
      }
      
      // SIMPLE: Unsubscribe safely
      if (unsubscribe && typeof unsubscribe === 'function') {
        try {
          unsubscribe();
        } catch (error) {
          Logger.warn('Error during network cleanup:', error);
        }
      }
    };
  }, []); // FIXED: Empty dependency array

  // SIMPLE: Manual refresh function
  const refreshNetworkState = useCallback(async () => {
    try {
      const state = await NetInfo.fetch();
      if (state) {
        updateNetworkState(state, true);
      }
      return state;
    } catch (error) {
      Logger.error('Failed to refresh network state:', error);
      throw error;
    }
  }, [updateNetworkState]);

  // SIMPLE: Helper functions with null safety
  const getConnectionQuality = useCallback(() => {
    if (!isConnected) return 'offline';
    
    switch (connectionType) {
      case 'wifi':
      case 'ethernet':
        return 'excellent';
      case 'cellular':
        return 'good';
      case 'bluetooth':
        return 'poor';
      default:
        return 'fair';
    }
  }, [isConnected, connectionType]);

  const getConnectionSpeed = useCallback(() => {
    if (!isConnected) return 'offline';
    
    switch (connectionType) {
      case 'wifi':
      case 'ethernet':
        return 'fast';
      case 'cellular':
        return 'medium';
      default:
        return 'slow';
    }
  }, [isConnected, connectionType]);

  // SIMPLE: Return object with null safety
  return {
    isConnected: Boolean(isConnected),
    connectionType: connectionType || 'unknown',
    isInitialLoad: Boolean(isInitialLoad),
    isConnectionStable: !isInitialLoad && connectionType !== 'unknown',
    connectionQuality: getConnectionQuality(),
    connectionSpeed: getConnectionSpeed(),
    isConnectionMetered: connectionType === 'cellular',
    refreshNetworkState,
  };
};

export default useNetworkStatus;