// app/(tabs)/stats.tsx
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Dimensions, ScrollView, TextInput } from 'react-native';
import { BarChart, LineChart } from 'react-native-chart-kit';
import { FontAwesome } from '@expo/vector-icons';
import { Calendar } from 'react-native-calendars';

const screenWidth = Dimensions.get('window').width;

export default function StatsScreen() {
  const [showMonthlyDensity, setShowMonthlyDensity] = useState(false);
  const [showDailyDensity, setShowDailyDensity] = useState(false);
  const [selectedDay, setSelectedDay] = useState('2024-10-01'); // Día seleccionado
  const [selectedMonth, setSelectedMonth] = useState(10); // Mes seleccionado
  const [search, setSearch] = useState('');

  const toggleMonthlyDensity = () => setShowMonthlyDensity(!showMonthlyDensity);
  const toggleDailyDensity = () => setShowDailyDensity(!showDailyDensity);
  const backendUrl = process.env.REACT_APP_BACKEND_URL;


  const months = [1,2,3,4,5,6,7,8,9,10,11,12];

  // const monthlyData = {
  //   labels: ["LUN", "MAR", "MIE", "JUE", "VIE", "SAB", "DOM"],
  //   datasets: [{ data: [300, 500, 200, 400, 600, 350, 450] }],
  // };

  const [monthlyData, setMonthlyData] = useState(null);
  
  useEffect(() => {
    fetch(`https://traffic-api-759489771569.europe-southwest1.run.app/traffic/stats/monthly?month=${selectedMonth}`)
      .then(response => response.json())
      .then(data => {
        console.log("Fetched monthly Data:", data); // Log the returned data
        setMonthlyData(data); // Set the state with the fetched data
      })
  }, [selectedMonth]);

  const [dailyData, setDailyData] = useState(null);

  useEffect(() => {
    console.log("Selected day:", selectedDay); // Log the returned data
    fetch(`https://traffic-api-759489771569.europe-southwest1.run.app/traffic/stats/daily?day=${selectedDay}`)
      .then(response => response.json())
      .then(data => {
        console.log("Fetched daily data:", data); // Log the returned data
        setDailyData(data); // Set the state with the fetched data
      });
  }, [selectedDay]);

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
  

  return (
    <ScrollView style={styles.container}>
      {/* Título principal */}
      <Text style={styles.title}>Nuestros datos</Text>

      {/* Buscador y título de calle */}
      <TextInput
        style={styles.searchInput}
        placeholder="Buscar una calle..."
        placeholderTextColor="#555"
        value={search}
        onChangeText={setSearch}
      />
      <Text style={styles.streetTitle}>AP-7 (KM 230)</Text>

      {/* Selección de mes para Densidad Media por Mes */}
      <TouchableOpacity style={styles.card} onPress={toggleMonthlyDensity}>
        <Text style={styles.cardTitle}>Densidad media de tráfico por mes</Text>
        <FontAwesome name={showMonthlyDensity ? "chevron-up" : "chevron-down"} size={20} />
      </TouchableOpacity>
      {showMonthlyDensity && (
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
                  {item}
                </Text>
              </TouchableOpacity>
            )}
            keyExtractor={(item) => item}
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

      {/* Densidad por Horas/Día */}
      <TouchableOpacity style={styles.card} onPress={toggleDailyDensity}>
        <Text style={styles.cardTitle}>Densidad del tráfico por horas/día</Text>
        <FontAwesome name={showDailyDensity ? "chevron-up" : "chevron-down"} size={20} />
      </TouchableOpacity>
      {showDailyDensity && (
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
  searchInput: {
    height: 40,
    borderColor: '#ccc',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 10,
    marginBottom: 25,
    backgroundColor: '#fff',
  },
  streetTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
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
