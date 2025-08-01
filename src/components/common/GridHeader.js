import React, { useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors } from '../../constants/Colors';

// ✅ Move outside component to prevent recreation on every render
const GRID_SIZES = [
  { columns: 2, icon: '⊞', label: 'Large' },
  { columns: 3, icon: '⊡', label: 'Medium' },
  { columns: 4, icon: '⊟', label: 'Small' },
];

const GridHeader = ({ 
  photoCount, 
  selectedCount = 0, 
  onSelectAll, 
  onDeselectAll, 
  gridSize, 
  onGridSizeChange 
}) => {
  // ✅ Memoize expensive computations to prevent unnecessary re-renders
  const headerText = useMemo(() => {
    return selectedCount > 0 
      ? `${selectedCount} selected` 
      : `${photoCount} photos`;
  }, [selectedCount, photoCount]);

  // ✅ Memoize boolean states to prevent unnecessary re-renders
  const showDeselectAll = useMemo(() => selectedCount > 0, [selectedCount]);
  const showSelectAll = useMemo(() => selectedCount === 0 && photoCount > 0, [selectedCount, photoCount]);

  // ✅ Memoize accessibility label for select all button
  const selectAllLabel = useMemo(() => 
    `Select all ${photoCount} photos`, 
    [photoCount]
  );

  // ✅ FIX: Add missing useCallback dependencies for button handlers
  const handleSelectAll = useCallback(() => {
    onSelectAll?.();
  }, [onSelectAll]);

  const handleDeselectAll = useCallback(() => {
    onDeselectAll?.();
  }, [onDeselectAll]);

  // ✅ FIX: Memoize grid size change handler to prevent unnecessary re-renders
  const handleGridSizeChange = useCallback((columns) => {
    onGridSizeChange?.(columns);
  }, [onGridSizeChange]);

  // ✅ FIX: Memoize grid size buttons to prevent recreation on every render
  const gridSizeButtons = useMemo(() => {
    return GRID_SIZES.map((size) => (
      <TouchableOpacity
        key={size.columns}
        style={[
          styles.sizeButton,
          gridSize === size.columns && styles.activeSizeButton,
        ]}
        onPress={() => handleGridSizeChange(size.columns)}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={`Switch to ${size.label} grid size with ${size.columns} columns`}
        accessibilityState={{ selected: gridSize === size.columns }}
        accessibilityHint={`Changes the photo grid to display ${size.columns} columns per row`}
        // ✅ FIX: Add better touch feedback
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        activeOpacity={0.7}
      >
        <Text
          style={[
            styles.sizeIcon,
            gridSize === size.columns && styles.activeSizeIcon,
          ]}
        >
          {size.icon}
        </Text>
      </TouchableOpacity>
    ));
  }, [gridSize, handleGridSizeChange]);

  // ✅ FIX: Memoize action button to prevent unnecessary re-renders
  const actionButton = useMemo(() => {
    if (showDeselectAll) {
      return (
        <TouchableOpacity 
          onPress={handleDeselectAll} 
          style={styles.actionButton}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Deselect all photos"
          accessibilityHint="Removes selection from all currently selected photos"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.8}
        >
          <Text style={styles.actionText}>Deselect All</Text>
        </TouchableOpacity>
      );
    }
    
    if (showSelectAll) {
      return (
        <TouchableOpacity 
          onPress={handleSelectAll} 
          style={styles.actionButton}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={selectAllLabel}
          accessibilityHint={`Selects all ${photoCount} photos in the current view`}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.8}
        >
          <Text style={styles.actionText}>Select All</Text>
        </TouchableOpacity>
      );
    }
    
    return null;
  }, [showDeselectAll, showSelectAll, handleDeselectAll, handleSelectAll, selectAllLabel, photoCount]);

  // ✅ FIX: Memoize container style to prevent recreation
  const containerStyle = useMemo(() => [
    styles.container,
    // Add dynamic styling if needed based on selection state
    selectedCount > 0 && styles.selectionModeContainer
  ], [selectedCount]);

  return (
    <View style={containerStyle}>
      <View style={styles.leftSection}>
        <Text 
          style={styles.photoCount}
          accessibilityRole="text"
          accessibilityLabel={headerText}
        >
          {headerText}
        </Text>
        
        {actionButton}
      </View>

      <View style={styles.rightSection}>
        <View 
          style={styles.gridSizeToggle}
          accessibilityRole="tablist"
          accessibilityLabel="Grid size options"
        >
          {gridSizeButtons}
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
  // ✅ FIX: Add selection mode styling
  selectionModeContainer: {
    backgroundColor: Colors.primaryLight || Colors.surface,
    borderBottomColor: Colors.primary,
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
    // ✅ Add better touch feedback
    minHeight: 32,
    justifyContent: 'center',
    alignItems: 'center',
    // ✅ FIX: Add subtle shadow for better visual feedback
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
    elevation: 2,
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
    // ✅ FIX: Add subtle border for better definition
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sizeButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 4,
    // ✅ Add minimum touch target size for accessibility
    minWidth: 32,
    minHeight: 32,
    justifyContent: 'center',
    alignItems: 'center',
    // ✅ FIX: Add transition for smooth state changes
    backgroundColor: 'transparent',
  },
  activeSizeButton: {
    backgroundColor: Colors.primary,
    // ✅ FIX: Add subtle shadow for active state
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.15,
    shadowRadius: 1.0,
    elevation: 1,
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

// ✅ Memoize entire component to prevent unnecessary re-renders
export default React.memo(GridHeader);