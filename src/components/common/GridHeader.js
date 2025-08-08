import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors } from '../../constants/Colors';

// SIMPLE: Grid size options
const GRID_SIZES = [
  { columns: 2, icon: '⊞', label: 'Large' },
  { columns: 3, icon: '⊡', label: 'Medium' },
  { columns: 4, icon: '⊟', label: 'Small' },
];

const GridHeader = ({ 
  photoCount = 0, 
  selectedCount = 0, 
  onSelectAll, 
  onDeselectAll, 
  gridSize = 3, 
  onGridSizeChange 
}) => {
  // SIMPLE: Null safety for all props
  const safePhotoCount = Math.max(0, photoCount || 0);
  const safeSelectedCount = Math.max(0, selectedCount || 0);
  const safeGridSize = gridSize || 3;

  // SIMPLE: Header text
  const headerText = safeSelectedCount > 0 
    ? `${safeSelectedCount} selected` 
    : `${safePhotoCount} photos`;

  // SIMPLE: Handle select all
  const handleSelectAll = () => {
    if (onSelectAll && typeof onSelectAll === 'function') {
      onSelectAll();
    }
  };

  // SIMPLE: Handle deselect all
  const handleDeselectAll = () => {
    if (onDeselectAll && typeof onDeselectAll === 'function') {
      onDeselectAll();
    }
  };

  // SIMPLE: Handle grid size change
  const handleGridSizeChange = (columns) => {
    if (onGridSizeChange && typeof onGridSizeChange === 'function') {
      onGridSizeChange(columns);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.leftSection}>
        <Text style={styles.photoCount}>
          {headerText}
        </Text>
        
        {/* SIMPLE: Show action buttons only when needed */}
        {safeSelectedCount > 0 ? (
          <TouchableOpacity 
            onPress={handleDeselectAll} 
            style={styles.actionButton}
          >
            <Text style={styles.actionText}>Deselect All</Text>
          </TouchableOpacity>
        ) : safePhotoCount > 0 ? (
          <TouchableOpacity 
            onPress={handleSelectAll} 
            style={styles.actionButton}
          >
            <Text style={styles.actionText}>Select All</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.rightSection}>
        <View style={styles.gridSizeToggle}>
          {GRID_SIZES.map((size) => (
            <TouchableOpacity
              key={size.columns}
              style={[
                styles.sizeButton,
                safeGridSize === size.columns && styles.activeSizeButton,
              ]}
              onPress={() => handleGridSizeChange(size.columns)}
            >
              <Text
                style={[
                  styles.sizeIcon,
                  safeGridSize === size.columns && styles.activeSizeIcon,
                ]}
              >
                {size.icon}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  photoCount: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginRight: 16,
  },
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: Colors.primary,
    borderRadius: 6,
  },
  actionText: {
    fontSize: 14,
    color: Colors.surface,
    fontWeight: '500',
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  gridSizeToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.background,
    borderRadius: 6,
    padding: 2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sizeButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 4,
    minWidth: 32,
    minHeight: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeSizeButton: {
    backgroundColor: Colors.primary,
  },
  sizeIcon: {
    fontSize: 16,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  activeSizeIcon: {
    color: Colors.surface,
    fontWeight: '600',
  },
});

export default GridHeader;