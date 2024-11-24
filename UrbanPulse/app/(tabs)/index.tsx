// app/(tabs)/index.tsx
import React, { useState, useEffect } from 'react';
import { View, Text, Image, FlatList, StyleSheet } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';

export default function HomeScreen() {
  const user = { name: 'Andrea', city: 'Sant Cugat' };
  const [trafficStatus, setTrafficStatus] = useState('');//PARADO / DENSO / FLUIDO
  const backendUrl = process.env.REACT_APP_BACKEND_URL;

  useEffect(() => {
    fetch(`https://traffic-api-759489771569.europe-southwest1.run.app/traffic/status`)
      .then(response => response.json())
      .then(data => setTrafficStatus(data.status));
  }, []);

  const trafficBannerImages = {
    FLUIDO: require('../../assets/images/fondo-fluido.png'),
    DENSO: require('../../assets/images/trafico-denso.png'),
    PARADO: require('../../assets/images/trafico-parado.png'),
  };

  const [newsData, setNewsData] = useState([]);

  useEffect(() => {
    fetch(`https://traffic-api-759489771569.europe-southwest1.run.app/traffic/news`)
      .then(response => response.json())
      .then(data => {
        console.log("Fetched Data:", data); // Log the returned data
        setNewsData(data); // Set the state with the fetched data
      })
  }, []);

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
      <Text style={styles.greeting}>Buenos días, {user.name.toUpperCase()}</Text>
      <Text style={styles.cityInfo}>Hoy el tráfico en {user.city} es...</Text>

      <View style={styles.bannerContainer}>
        <Image source={trafficBannerImages[trafficStatus]} style={styles.bannerImage} />
        <View style={styles.centeredTextContainer}>
          <Text style={styles.bannerText}>{trafficStatus}</Text>
        </View>
      </View>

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
    paddingTop: 20,
    backgroundColor: '#F5F5F5',
  },
  greeting: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 5,
    marginBottom: 5,
  },
  cityInfo: {
    fontSize: 14,
    color: '#777',
    marginBottom: 15,
  },
  bannerContainer: {
    position: 'relative',
    marginBottom: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerImage: {
    width: '100%',
    height: 150,
    borderRadius: 8,
  },
  centeredTextContainer: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    height: '100%',
  },
  bannerText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'yellow',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: -1, height: 1 },
    textShadowRadius: 10,
    textTransform: 'uppercase',
    borderWidth: 2,
    borderColor: 'black',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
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
