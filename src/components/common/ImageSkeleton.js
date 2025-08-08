import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { Colors } from '../../constants/Colors';

const ImageSkeleton = ({ width = 100, height = 100, style }) => {
  const shimmerValue = useRef(new Animated.Value(0)).current;
  const isMountedRef = useRef(true);

  // SIMPLE: Basic shimmer animation
  useEffect(() => {
    isMountedRef.current = true;
    
    // SIMPLE: Create basic loop animation
    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmerValue, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      })
    );
    
    shimmerAnimation.start();
    
    return () => {
      isMountedRef.current = false;
      shimmerAnimation.stop();
      // SIMPLE: Reset value safely
      try {
        shimmerValue.setValue(0);
      } catch (error) {
        // Ignore cleanup errors
      }
    };
  }, [shimmerValue]);

  // SIMPLE: Ensure we have valid dimensions
  const safeWidth = width && width > 0 ? width : 100;
  const safeHeight = height && height > 0 ? height : 100;

  // SIMPLE: Create shimmer effect
  const translateX = shimmerValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-safeWidth, safeWidth],
  });

  return (
    <View 
      style={[
        styles.container, 
        { width: safeWidth, height: safeHeight }, 
        style
      ]}
    >
      <View style={styles.background} />
      <Animated.View 
        style={[
          styles.shimmer,
          {
            width: safeWidth * 0.5,
            transform: [{ translateX }],
          }
        ]} 
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.border || '#E5E5E5',
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  background: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.border || '#E5E5E5',
  },
  shimmer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
    opacity: 0.6,
  },
});

// SIMPLE: Basic memoization
export default React.memo(ImageSkeleton);