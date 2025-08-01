import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';

// Import screens
import HomeScreen from '../screens/HomeScreen';
import GalleryScreen from '../screens/GalleryScreen';

// Import colors
import { Colors } from '../constants/Colors';

const Stack = createStackNavigator();

const AppNavigator = () => {
  return (
    <>
      <StatusBar style="dark" backgroundColor={Colors.background} />
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Home"
          screenOptions={{
            headerStyle: {
              backgroundColor: Colors.surface,
              elevation: 0, // Remove shadow on Android
              shadowOpacity: 0, // Remove shadow on iOS
              borderBottomWidth: 1,
              borderBottomColor: Colors.border,
            },
            headerTitleStyle: {
              fontWeight: '600',
              fontSize: 18,
              color: Colors.textPrimary,
            },
            headerTintColor: Colors.primary,
            cardStyle: {
              backgroundColor: Colors.background,
            },
            // Enable gesture handling
            gestureEnabled: true,
            gestureDirection: 'horizontal',
          }}
        >
          <Stack.Screen
            name="Home"
            component={HomeScreen}
            options={{
              title: 'Photo Gallery',
              headerLeft: null, // Remove back button on home screen
            }}
          />
          <Stack.Screen
            name="Gallery"
            component={GalleryScreen}
            options={({ route }) => ({
              title: route.params?.occasionName || 'Gallery',
              headerBackTitleVisible: false, // Hide "Back" text on iOS
            })}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
};

export default AppNavigator;