// app/(tabs)/news.tsx
import React from 'react';
import { View, Text, FlatList, StyleSheet } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';

export default function NewsScreen() {
  // Datos provisionales de las novedades
  const newsData = [
    { id: '1', location: 'Rotonda Pere I', time: '9:55 - Hoy', status: 'denso' },
    { id: '2', location: 'AP-7 (Km 230)', time: '9:49 - Hoy', status: 'accidente' },
    { id: '3', location: 'C/ Costa i Llobera', time: '9:22 - Hoy', status: 'obras' },
    { id: '4', location: 'Rotonda Pere I', time: '9:55 - Hoy', status: 'fluido' },
    { id: '5', location: 'AP-7 (Km 200)', time: '9:49 - Hoy', status: 'accidente' },
    { id: '6', location: 'C/ Costa i Llobera', time: '9:22 - Hoy', status: 'obras' },
  ];

  // Función para obtener el icono adecuado para cada estado de tráfico
  const getStatusIcon = (status) => {
    switch (status) {
      case 'fluido':
        return <FontAwesome name="car" size={24} color="green" />;
      case 'denso':
        return <FontAwesome name="car" size={24} color="orange" />;
      case 'parado':
        return <FontAwesome name="car" size={24} color="red" />;
      case 'accidente':
        return <FontAwesome name="car" size={24} color="red" />;
      case 'obras':
        return <FontAwesome name="wrench" size={24} color="black" />;
      default:
        return null;
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Novedades</Text>
      <FlatList
        data={newsData}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.newsItem}>
            <View>
              <Text style={styles.newsLocation}>{item.location}</Text>
              <Text style={styles.newsTime}>{item.time}</Text>
            </View>
            <View style={styles.newsIcon}>{getStatusIcon(item.status)}</View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    backgroundColor: '#F5F5F5',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
  },
  newsItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
    elevation: 2,
  },
  newsLocation: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  newsTime: {
    fontSize: 12,
    color: '#777',
  },
  newsIcon: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
