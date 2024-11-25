// app/(tabs)/stats.tsx
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Dimensions, ScrollView, TextInput } from 'react-native';
import { BarChart, LineChart } from 'react-native-chart-kit';
import { FontAwesome } from '@expo/vector-icons';
import { Calendar } from 'react-native-calendars';

const screenWidth = Dimensions.get('window').width;

interface Street {
  id: number;
  name: string;
  city: string;
  density: number;
}

const MONTH_LABELS = [
  'ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 
  'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'
];

export default function StatsScreen() {
  const [showMonthlyDensity, setShowMonthlyDensity] = useState(false);
  const [showDailyDensity, setShowDailyDensity] = useState(false);
  const [selectedDay, setSelectedDay] = useState('2024-10-01');
  const [selectedMonth, setSelectedMonth] = useState(10);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<Street[]>([]);
  const [selectedStreet, setSelectedStreet] = useState<Street | null>(null);
  const [showSearchResults, setShowSearchResults] = useState(false);

  const toggleMonthlyDensity = () => setShowMonthlyDensity(!showMonthlyDensity);
  const toggleDailyDensity = () => setShowDailyDensity(!showDailyDensity);
  
  const API_BASE_URL = 'https://traffic-api-759489771569.europe-southwest1.run.app';

  // Street search effect
  useEffect(() => {
    if (search.length >= 2) {
      fetch(`${API_BASE_URL}/traffic/streets/search?query=${encodeURIComponent(search)}`)
        .then(response => response.json())
        .then(data => {
          setSearchResults(data);
          setShowSearchResults(true);
        })
        .catch(error => console.error('Error searching streets:', error));
    } else {
      setSearchResults([]);
      setShowSearchResults(false);
    }
  }, [search]);

  // Monthly stats effect
  const [monthlyData, setMonthlyData] = useState(null);
  
  useEffect(() => {
    if (selectedStreet) {
      fetch(`${API_BASE_URL}/traffic/stats/monthly?month=${selectedMonth}&street_id=${selectedStreet.id}`)
        .then(response => response.json())
        .then(data => {
          console.log("Fetched monthly Data:", data);
          setMonthlyData(data);
        })
        .catch(error => console.error('Error fetching monthly stats:', error));
    }
  }, [selectedMonth, selectedStreet]);

  // Daily stats effect
  const [dailyData, setDailyData] = useState(null);

  useEffect(() => {
    if (selectedStreet) {
      fetch(`${API_BASE_URL}/traffic/stats/daily?day=${selectedDay}&street_id=${selectedStreet.id}`)
        .then(response => response.json())
        .then(data => {
          console.log("Fetched daily data:", data);
          setDailyData(data);
        })
        .catch(error => console.error('Error fetching daily stats:', error));
    }
  }, [selectedDay, selectedStreet]);

  const handleStreetSelect = (street: Street) => {
    setSelectedStreet(street);
    setSearch(street.name);
    setShowSearchResults(false);
  };

  const chartConfig = {
    backgroundColor: "#ffffff",
    backgroundGradientFrom: "#ffffff",
    backgroundGradientTo: "#ffffff",
    decimalPlaces: 0,
    color: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
    barPercentage: 0.5,
    fillShadowGradient: "#007AFF",
    fillShadowGradientOpacity: 1,
    propsForBackgroundLines: {
      strokeWidth: 1,
      stroke: "#e3e3e3",
      paddingRight: 20,
      marginRight: 20,
    },
    propsForVerticalLabels: {
      translateY: -5,
    },
  };

  const dailyChartConfig = {
    ...chartConfig,
    propsForVerticalLabels: {
      translateY: -5,
      rotation: 45,
      fontSize: 10,
    },
  };

  const months = [1,2,3,4,5,6,7,8,9,10,11,12];  

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Nuestros datos</Text>

      {/* Search Input and Results */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar una calle..."
          placeholderTextColor="#555"
          value={search}
          onChangeText={setSearch}
        />
        {showSearchResults && searchResults.length > 0 && (
          <View style={styles.searchResults}>
            {searchResults.map((street) => (
              <TouchableOpacity
                key={street.id}
                style={styles.searchResultItem}
                onPress={() => handleStreetSelect(street)}
              >
                <Text style={styles.searchResultText}>{street.name}</Text>
                <Text style={styles.searchResultCity}>{street.city}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {selectedStreet ? (
        <>
          <Text style={styles.streetTitle}>{selectedStreet.name}</Text>
          <Text style={styles.cityText}>{selectedStreet.city}</Text>

          {/* Monthly Density Section */}
          <TouchableOpacity style={styles.card} onPress={toggleMonthlyDensity}>
            <Text style={styles.cardTitle}>Densidad media de tráfico por mes</Text>
            <FontAwesome name={showMonthlyDensity ? "chevron-up" : "chevron-down"} size={20} />
          </TouchableOpacity>
          {showMonthlyDensity && monthlyData && (
            <View style={styles.chartContainer}>
              <FlatList
                data={months}
                horizontal
                showsHorizontalScrollIndicator={false}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[
                      styles.monthItem,
                      item === selectedMonth && styles.selectedMonthItem,
                    ]}
                    onPress={() => setSelectedMonth(item)}
                  >
                    <Text style={[
                      styles.monthText,
                      item === selectedMonth && styles.selectedMonthText,
                    ]}>
                      {MONTH_LABELS[item - 1]}
                    </Text>
                  </TouchableOpacity>
                )}
                keyExtractor={(item) => item.toString()}
                contentContainerStyle={styles.monthList}
              />
              <View style={styles.innerChartContainer}>
                <BarChart
                  data={monthlyData}
                  width={screenWidth * 0.85}
                  height={220}
                  yAxisLabel=""
                  yAxisSuffix=""
                  chartConfig={chartConfig}
                  verticalLabelRotation={30}
                  style={styles.chart}
                />
              </View>
            </View>
          )}

          {/* Daily Density Section */}
          <TouchableOpacity style={styles.card} onPress={toggleDailyDensity}>
            <Text style={styles.cardTitle}>Densidad del tráfico por horas/día</Text>
            <FontAwesome name={showDailyDensity ? "chevron-up" : "chevron-down"} size={20} />
          </TouchableOpacity>
          {showDailyDensity && dailyData && (
            <View>
              <Calendar
                onDayPress={(day: { dateString: string }) => setSelectedDay(day.dateString)}
                markedDates={{
                  [selectedDay]: { selected: true, selectedColor: '#FFD700' },
                }}
                theme={{
                  selectedDayBackgroundColor: '#007AFF',
                  selectedDayTextColor: '#ffffff',
                  todayTextColor: '#00adf5',
                  arrowColor: 'black',
                  monthTextColor: 'black',
                }}
                style={styles.calendar}
              />
              
              <Text style={styles.selectedDayText}>Densidad para {selectedDay}</Text>
              <View style={styles.innerChartContainer}>
                <LineChart
                  data={dailyData}
                  width={screenWidth * 0.85}
                  height={220}
                  yAxisLabel=""
                  yAxisSuffix=""
                  chartConfig={dailyChartConfig}
                  style={styles.chart}
                />
              </View>
            </View>
          )}
        </>
      ) : (
        <Text style={styles.noStreetText}>Por favor, busca y selecciona una calle para ver sus estadísticas.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#F5F5F5',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
  },
  searchContainer: {
    position: 'relative',
    zIndex: 1000,
  },
  searchInput: {
    height: 40,
    borderColor: '#ccc',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 15,
    marginBottom: 25,
    backgroundColor: '#fff',
  },
  searchResults: {
    position: 'absolute',
    top: 45,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderRadius: 10,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    zIndex: 1000,
  },
  searchResultItem: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  searchResultText: {
    fontSize: 16,
    color: '#333',
  },
  searchResultCity: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  streetTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 5,
    textAlign: 'center',
  },
  cityText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
  },
  noStreetText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginTop: 40,
  },
  card: {
    backgroundColor: '#E0F7FA',
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  chartContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  innerChartContainer: {
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 16,
    marginTop: 10,
    marginHorizontal: 5,
    paddingLeft: -15,
    marginLeft: -4,
    paddingRight: 15,
  },
  chart: {
    marginVertical: 8,
  },
  monthList: {
    paddingVertical: 10,
  },
  monthItem: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 5,
    backgroundColor: '#E0E0E0',
    marginHorizontal: 5,
  },
  selectedMonthItem: {
    backgroundColor: '#FFD700',
  },
  monthText: {
    fontSize: 16,
    color: '#333',
  },
  selectedMonthText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  calendar: {
    marginBottom: 10,
    borderRadius: 8,
    elevation: 2,
  },
  selectedDayText: {
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    marginVertical: 10,
  },
});
