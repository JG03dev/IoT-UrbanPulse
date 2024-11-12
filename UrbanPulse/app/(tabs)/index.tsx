// app/(tabs)/index.tsx
import React from 'react';
import { View, Text, Image, FlatList, StyleSheet } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';

export default function HomeScreen() {
  // Datos temporales
  const user = { name: 'Andrea', city: 'Sant Cugat' };
  const trafficStatus = 'PARADO'; // Datos provisionales: FLUIDO, DENSO, PARADO
  const trafficBannerImages = {
    FLUIDO: require('../../assets/images/fondo-fluido.png'),
    DENSO: require('../../assets/images/trafico-denso.png'),
    PARADO: require('../../assets/images/trafico-parado.png'),
  };
  const newsData = [
    { id: '1', location: 'Rotonda Pere I', time: 'Aprox. 9:55 - Hoy', status: 'denso' },
    { id: '2', location: 'AP-7 (Km 230)', time: 'Aprox. 9:49 - Hoy', status: 'accidente' },
    { id: '3', location: 'C/ Costa i Llobera', time: 'Aprox. 9:22 - Hoy', status: 'obras' },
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
      {/* Saludo usuario */}
      <Text style={styles.greeting}>Good morning, {user.name.toUpperCase()}</Text>
      <Text style={styles.cityInfo}>Hoy el tráfico en {user.city} es...</Text>

      {/* Banner de Estado del Tráfico */}
      <View style={styles.bannerContainer}>
        <Image source={trafficBannerImages[trafficStatus]} style={styles.bannerImage} />
        <Text style={styles.bannerText}>{trafficStatus}</Text>
      </View>

      {/* Novedades Cerca de Ti */}
      <Text style={styles.sectionTitle}>Novedades cerca de ti</Text>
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
    paddingTop: 20, // Reducimos el padding top ya que el header se encarga del espacio superior
    backgroundColor: '#F5F5F5',
  },
  greeting: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 10, // Añadimos margen superior para separar del header
  },
  cityInfo: {
    fontSize: 14,
    color: '#777',
    marginBottom: 15,
  },
  bannerContainer: {
    position: 'relative',
    marginBottom: 20,
  },
  bannerImage: {
    width: '100%',
    height: 150,
    borderRadius: 8,
  },
  bannerText: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -50 }, { translateY: -50 }],
    fontSize: 24,
    fontWeight: 'bold',
    color: 'yellow',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: -1, height: 1 },
    textShadowRadius: 10,
    textTransform: 'uppercase',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  newsItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    // Estilos de sombra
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
