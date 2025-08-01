import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Colors } from '../../constants/Colors';

const ViewToggle = ({ viewMode, onViewModeChange }) => {
  return (
    <View style={styles.container}>
      {/* List View Button */}
      <TouchableOpacity
        style={[
          styles.toggleButton,
          styles.leftButton,
          viewMode === 'list' && styles.activeButton,
        ]}
        onPress={() => onViewModeChange('list')}
        activeOpacity={0.7}
      >
        <Text style={styles.toggleIcon}>☰</Text>
        <Text
          style={[
            styles.toggleText,
            viewMode === 'list' && styles.activeText,
          ]}
        >
          List
        </Text>
      </TouchableOpacity>

      {/* Grid View Button */}
      <TouchableOpacity
        style={[
          styles.toggleButton,
          styles.rightButton,
          viewMode === 'grid' && styles.activeButton,
        ]}
        onPress={() => onViewModeChange('grid')}
        activeOpacity={0.7}
      >
        <Text style={styles.toggleIcon}>⊞</Text>
        <Text
          style={[
            styles.toggleText,
            viewMode === 'grid' && styles.activeText,
          ]}
        >
          Grid
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: Colors.background,
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: Colors.border,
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
    backgroundColor: Colors.primary,
  },
  toggleIcon: {
    fontSize: 14,
    marginRight: 4,
    color: Colors.textSecondary,
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  activeText: {
    color: Colors.surface,
  },
});

export default ViewToggle;