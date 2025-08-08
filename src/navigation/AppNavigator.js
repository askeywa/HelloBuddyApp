import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';
import { Text } from 'react-native';

// Import screens
import HomeScreen from '../screens/HomeScreen';
import GalleryScreen from '../screens/GalleryScreen';
import FirebaseDataScreen from '../screens/FirebaseDataScreen';
import LikedImagesScreen from '../screens/LikedImagesScreen';

// Import colors
import { Colors } from '../constants/Colors';

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

// Main tab navigator
const MainTabs = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;

          if (route.name === 'Home') {
            iconName = '🏠';
          } else if (route.name === 'Liked') {
            iconName = '❤️';
          } else if (route.name === 'Analytics') {
            iconName = '📊';
          }

          return (
            <Text style={{ 
              fontSize: focused ? 24 : 20, 
              color: focused ? Colors.primary : color,
              opacity: focused ? 1 : 0.7
            }}>
              {iconName}
            </Text>
          );
        },
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textSecondary,
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopWidth: 1,
          borderTopColor: Colors.border,
          paddingBottom: 20, // Increased for iOS home indicator
          paddingTop: 8,
          height: 80, // Increased height
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.1,
          shadowRadius: 4,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
        headerStyle: {
          backgroundColor: Colors.surface,
          elevation: 0,
          shadowOpacity: 0,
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
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: 'Albums',
          headerLeft: null,
        }}
      />
      <Tab.Screen
        name="Liked"
        component={LikedImagesScreen}
        options={{
          title: 'Liked Images',
        }}
      />
      <Tab.Screen
        name="Analytics"
        component={FirebaseDataScreen}
        options={{
          title: 'Analytics',
        }}
      />
    </Tab.Navigator>
  );
};

const AppNavigator = () => {
  return (
    <>
      <StatusBar style="dark" backgroundColor={Colors.background} />
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{
            headerStyle: {
              backgroundColor: Colors.surface,
              elevation: 0,
              shadowOpacity: 0,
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
            gestureEnabled: true,
            gestureDirection: 'horizontal',
          }}
        >
          <Stack.Screen
            name="MainTabs"
            component={MainTabs}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Gallery"
            component={GalleryScreen}
            options={({ route }) => ({
              title: route.params?.occasionName || 'Gallery',
              headerBackTitleVisible: false,
            })}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
};

export default AppNavigator;