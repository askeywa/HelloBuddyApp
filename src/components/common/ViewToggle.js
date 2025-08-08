import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Colors } from '../../constants/Colors';

const ViewToggle = ({ viewMode = 'list', onViewModeChange }) => {
  // SIMPLE: Null safety for props
  const safeViewMode = viewMode || 'list';
  const safeOnChange = onViewModeChange || (() => {});

  // SIMPLE: Handle button press
  const handlePress = (mode) => {
    if (mode && mode !== safeViewMode) {
      safeOnChange(mode);
    }
  };

  return (
    <View style={styles.container}>
      {/* List View Button */}
      <TouchableOpacity
        style={[
          styles.toggleButton,
          styles.leftButton,
          safeViewMode === 'list' && styles.activeButton,
        ]}
        onPress={() => handlePress('list')}
        activeOpacity={0.7}
      >
        <Text style={[
          styles.toggleIcon,
          safeViewMode === 'list' && styles.activeIcon,
        ]}>
          ☰
        </Text>
        <Text style={[
          styles.toggleText,
          safeViewMode === 'list' && styles.activeText,
        ]}>
          List
        </Text>
      </TouchableOpacity>

      {/* Grid View Button */}
      <TouchableOpacity
        style={[
          styles.toggleButton,
          styles.rightButton,
          safeViewMode === 'grid' && styles.activeButton,
        ]}
        onPress={() => handlePress('grid')}
        activeOpacity={0.7}
      >
        <Text style={[
          styles.toggleIcon,
          safeViewMode === 'grid' && styles.activeIcon,
        ]}>
          ⊞
        </Text>
        <Text style={[
          styles.toggleText,
          safeViewMode === 'grid' && styles.activeText,
        ]}>
          Grid
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: Colors.background || '#FFFFFF',
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: Colors.border || '#E5E5E5',
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  leftButton: {
    marginRight: 1,
  },
  rightButton: {
    marginLeft: 1,
  },
  activeButton: {
    backgroundColor: Colors.primary || '#007AFF',
  },
  toggleIcon: {
    fontSize: 14,
    marginRight: 4,
    color: Colors.textSecondary || '#666666',
  },
  activeIcon: {
    color: Colors.surface || '#FFFFFF',
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textSecondary || '#666666',
  },
  activeText: {
    color: Colors.surface || '#FFFFFF',
  },
});

// SIMPLE: Export with memo for performance
export default React.memo(ViewToggle);