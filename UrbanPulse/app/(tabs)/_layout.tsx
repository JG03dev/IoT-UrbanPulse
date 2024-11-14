// app/(tabs)/_layout.tsx
import React from 'react';
import { Image, Pressable } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Tabs, Link } from 'expo-router';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

function TabBarIcon(props: {
  name: React.ComponentProps<typeof FontAwesome>['name'];
  color: string;
}) {
  return <FontAwesome size={28} style={{ marginBottom: -3 }} {...props} />;
}

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#FFD700', // Color amarillo oscuro para el ícono activo
        headerShown: true,
        headerStyle: {
          backgroundColor: '#333333',
        },
        headerTitleAlign: 'left',
        headerTintColor: '#fff',
        headerTitle: () => (
          <Image
            source={require('../../assets/images/urbanpulse-high-resolution-logo-transparent.png')}
            style={{ width: 170, height: 50, resizeMode: 'contain' }}
          />
        ),
        headerRight: () => (
          <Link href="/profile" asChild>
            <Pressable style={{ marginRight: 15 }}>
              <FontAwesome name="user-circle" size={30} color="#fff" />
            </Pressable>
          </Link>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={color} />,
          headerStyle: {
            backgroundColor: '#333333', // Fondo gris oscuro
            height: 120, // Altura específica para el header del Home
          },
        }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: 'Favorites',
          tabBarIcon: ({ color }) => <TabBarIcon name="heart" color={color} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Stats',
          tabBarIcon: ({ color }) => <TabBarIcon name="line-chart" color={color} />,
          headerStyle: {
            backgroundColor: '#333333', // Fondo gris oscuro
            height: 120, // Altura específica para el header del Home
          },
        }}
      />
      <Tabs.Screen
        name="news"
        options={{
          title: 'Novedades',
          tabBarIcon: ({ color }) => <TabBarIcon name="newspaper-o" color={color} />,
          headerStyle: {
            backgroundColor: '#333333', // Fondo gris oscuro
            height: 120, // Altura específica para el header del Home
          },
        }}
      />
    </Tabs>
  );
}
