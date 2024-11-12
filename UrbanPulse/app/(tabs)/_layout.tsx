// app/(tabs)/_layout.tsx
import React from 'react';
import { Image, Pressable } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Tabs } from 'expo-router';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';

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
        tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
        // Mantener el header mostrado
        headerShown: true,
        // Configuraciones generales del header
        headerStyle: {
          backgroundColor: '#333333', // Fondo gris oscuro
        },
        headerTitleAlign: 'left',
        headerTintColor: '#fff', // Color del texto en el header
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={color} />,
          // Personalizar el header de la pantalla 'index'
          headerTitle: (props) => (
            <Image
              source={require('../../assets/images/urbanpulse-high-resolution-logo-transparent.png')}
              style={{ width: 150, height: 30, resizeMode: 'contain' }}
            />
          ),
          headerRight: () => (
            <Pressable
              onPress={() => {
                // Aquí puedes manejar la acción al presionar el icono de perfil
                console.log('Perfil presionado');
              }}
              style={{ marginRight: 15 }}
            >
              <FontAwesome name="user-circle" size={25} color="#fff" />
            </Pressable>
          ),
          headerStyle: {
            backgroundColor: '#333333', // Fondo gris oscuro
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
        }}
      />
      <Tabs.Screen
        name="news"
        options={{
          title: 'Novedades',
          tabBarIcon: ({ color }) => <TabBarIcon name="newspaper-o" color={color} />,
        }}
      />
    </Tabs>
  );
}
