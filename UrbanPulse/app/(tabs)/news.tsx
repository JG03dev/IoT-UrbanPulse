// app/(tabs)/news.tsx
import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, StyleSheet } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';

export default function NewsScreen() {
  // Datos provisionales de las novedades
  const [newsData, setNewsData] = useState([]);
  const backendUrl = process.env.REACT_APP_BACKEND_URL;

  useEffect(() => {
    fetch(`https://traffic-api-759489771569.europe-southwest1.run.app/traffic/news`)
      .then(response => response.json())
      .then(data => {
        console.log("Fetched Data:", data); // Log the returned data
        setNewsData(data); // Set the state with the fetched data
      })
  }, []);


  // Función para obtener el icono adecuado para cada estado de tráfico
  const getStatusIcon = (status) => {
    switch (status) {
      case 'FLUIDO':
        return <FontAwesome name="car" size={24} color="green" />;
      case 'DENSO':
        return <FontAwesome name="car" size={24} color="orange" />;
      case 'PARADO':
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
              <Text style={styles.newsLocation}>{item.street_name}</Text>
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
