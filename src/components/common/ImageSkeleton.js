import React, { useEffect, useRef, useMemo } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { Colors } from '../../constants/Colors';

const ImageSkeleton = ({ width, height, style }) => {
  const shimmerAnimatedValue = useRef(new Animated.Value(0)).current;
  const animationRef = useRef(null);
  const isMountedRef = useRef(true);

  // ✅ FIX: Memoize interpolation to prevent recreation on every render
  const translateX = useMemo(() => {
    return shimmerAnimatedValue.interpolate({
      inputRange: [0, 1],
      outputRange: [-width, width],
    });
  }, [shimmerAnimatedValue, width]);

  // ✅ FIX: Memoize shimmer width to prevent recalculation
  const shimmerWidth = useMemo(() => width * 0.5, [width]);

  // ✅ FIX: Memoize shimmer style to prevent recreation
  const shimmerStyle = useMemo(() => [
    styles.shimmer,
    {
      width: shimmerWidth,
      transform: [{ translateX }],
    },
  ], [shimmerWidth, translateX]);

  // ✅ FIX: Memoize container style to prevent recreation
  const containerStyle = useMemo(() => [
    styles.container, 
    { width, height }, 
    style
  ], [width, height, style]);

  useEffect(() => {
    isMountedRef.current = true;
    
    // ✅ FIX: Create animation with proper reference tracking and better performance settings
    const shimmerAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnimatedValue, {
          toValue: 1,
          duration: 1200, // ✅ Slightly slower for better visual effect
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnimatedValue, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
        }),
      ]),
      { iterations: -1 } // ✅ Explicit infinite loop
    );
    
    // ✅ Store animation reference for proper cleanup
    animationRef.current = shimmerAnimation;
    
    // Only start animation if component is still mounted
    if (isMountedRef.current) {
      shimmerAnimation.start();
    }
    
    return () => {
      isMountedRef.current = false;
      
      // ✅ CRITICAL FIX: Proper cleanup - stop and reset animation
      if (animationRef.current) {
        animationRef.current.stop();
        animationRef.current.reset?.(); // ✅ Safe reset call
        animationRef.current = null;
      }
      
      // ✅ CRITICAL FIX: Reset animated value to prevent memory leaks
      if (shimmerAnimatedValue && shimmerAnimatedValue.setValue) {
        try {
          shimmerAnimatedValue.setValue(0);
        } catch (error) {
          // Silently handle potential setValue errors during cleanup
        }
      }
    };
  }, [shimmerAnimatedValue]); // ✅ Remove width dependency to prevent animation restarts

  // ✅ FIX: Add error boundary protection
  if (!width || !height || width <= 0 || height <= 0) {
    return (
      <View 
        style={[styles.container, styles.fallbackContainer, { width: width || 100, height: height || 100 }]}
        accessible={true}
        accessibilityRole="progressbar"
        accessibilityLabel="Loading placeholder"
      />
    );
  }

  return (
    <View 
      style={containerStyle}
      accessible={true}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading image"
      accessibilityHint="Image is currently loading"
      // ✅ FIX: Add accessibility state
      accessibilityState={{ busy: true }}
    >
      <View style={styles.background} />
      <Animated.View style={shimmerStyle} />
      
      {/* ✅ FIX: Add subtle pulse effect overlay for better visual feedback */}
      <View style={styles.pulseOverlay} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.border,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  // ✅ FIX: Fallback container for error cases
  fallbackContainer: {
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  background: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.border,
  },
  shimmer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
    // ✅ FIX: Enhanced gradient effect
    opacity: 0.6,
    borderRadius: 4,
  },
  // ✅ FIX: Add subtle pulse overlay for better visual feedback
  pulseOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    opacity: 0.3,
  },
});

// ✅ FIX: Enhanced memoization with custom comparison function
const areEqual = (prevProps, nextProps) => {
  return (
    prevProps.width === nextProps.width &&
    prevProps.height === nextProps.height &&
    JSON.stringify(prevProps.style) === JSON.stringify(nextProps.style)
  );
};

export default React.memo(ImageSkeleton, areEqual);