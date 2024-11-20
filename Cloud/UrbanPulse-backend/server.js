require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const { Connector } = require('@google-cloud/cloud-sql-connector');

const app = express();
app.use(express.json());

const setupServer = async () => {
  try {
    console.log('Initializing database connection...');
    const connector = new Connector();
    
    // Configure connector options based on environment
    const connectorOptions = {
      instanceConnectionName: process.env.DB_HOST,
      authType: process.env.NODE_ENV === 'production' ? 'IAM' : 'PASSWORD'
    };

    console.log('Getting database options...');
    const clientOpts = await connector.getOptions(connectorOptions);

    console.log('Configuring database pool...');

    const pool = new Pool({
      ...clientOpts,
      user: process.env.DB_USER,
      password: process.env.DB_PASS,
      database: process.env.DB_NAME
    });

    // Test database connection
    await pool.query('SELECT NOW()');
    console.log('Database connection successful');

    // Health check endpoint
    app.get('/health', async (req, res) => {
      try {
        await pool.query('SELECT NOW()');
        res.json({ status: 'healthy', db: 'connected' });
      } catch (error) {
        console.error('Health check failed:', error);
        res.status(500).json({ status: 'unhealthy', error: error.message });
      }
    });

    // Traffic endpoints with error handling
    app.get('/traffic/news', async (req, res) => {
      try {
        const news = await pool.query('SELECT * FROM traffic_news');
        res.json(news.rows);
      } catch (error) {
        console.error('Error fetching traffic news:', error);
        res.status(500).json({ error: 'Failed to fetch traffic news' });
      }
    });

    app.get('/traffic/status', async (req, res) => {
      try {
        const status = await pool.query('SELECT status FROM traffic_status WHERE city = $1', ['Sant Cugat']);
        res.json(status.rows[0]);
      } catch (error) {
        console.error('Error fetching traffic status:', error);
        res.status(500).json({ error: 'Failed to fetch traffic status' });
      }
    });

    app.get('/traffic/stats/monthly', async (req, res) => {
      try {
        const { month } = req.query;
        if (!month || month < 1 || month > 12) {
          return res.status(400).json({ error: "Invalid month value" });
        }

          const result = await pool.query(
            `
            SELECT 
              TO_CHAR(day, 'DY') AS day_of_week, 
              ROUND(AVG(density), 2) AS avg_density
            FROM traffic_statistics
            WHERE EXTRACT(MONTH FROM day) = $1
            GROUP BY TO_CHAR(day, 'DY')
            ORDER BY TO_CHAR(day, 'DY');
            `,
            [month]
          );

          // Map SQL results to the expected format
          const dayMapping = {
            MON: "LUN",
            TUE: "MAR",
            WED: "MIE",
            THU: "JUE",
            FRI: "VIE",
            SAT: "SAB",
            SUN: "DOM",
          };

          // Initialize the response structure
          const labels = ["LUN", "MAR", "MIE", "JUE", "VIE", "SAB", "DOM"];
          const densityData = { LUN: 0, MAR: 0, MIE: 0, JUE: 0, VIE: 0, SAB: 0, DOM: 0 };

          // Populate with actual query data
          result.rows.forEach((row) => {
            const spanishDay = dayMapping[row.day_of_week.trim().toUpperCase()];
            if (spanishDay) {
              densityData[spanishDay] = row.avg_density;
            }
          });

          // Format as expected response
          const monthlyData = {
            labels: labels,
            datasets: [{ data: labels.map((label) => densityData[label]) }],
          };

          res.json(monthlyData);
      } catch (error) {
        console.error("Database query error:", error);
        res.status(500).json({ error: "Internal server error" });
      }
    });

    app.get('/traffic/stats/daily', async (req, res) => {
      try {
        const { day } = req.query;

        // Validate input
        if (!day) {
          return res.status(400).json({ error: 'Day parameter is required' });
        }

        // Query the database
        const stats = await pool.query(`
          SELECT hour, density 
          FROM traffic_statistics 
          WHERE day = $1
          ORDER BY hour
        `, [day]);

        // Initialize the structure with default values (0 density for missing hours)
        const hours = Array.from({ length: 24 }, (_, i) => i); // [0, 1, 2, ..., 23]
        const densities = Array(24).fill(0); // Default density for missing hours

        // Populate the densities with data from the query
        stats.rows.forEach(row => {
          densities[row.hour] = row.density; // Use the hour as the index
        });

        // Format the result as expected by the frontend
        const dailyData = {
          labels: hours.map(hour => hour.toString().padStart(2, '0')), // Convert to "00", "01", ...
          datasets: [{ data: densities }], // Density data in order
        };

        res.json(dailyData);
      } catch (error) {
        console.error('Error fetching daily stats:', error);
        res.status(500).json({ error: 'Failed to fetch daily statistics' });
      }

    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      console.log('SIGTERM signal received: closing HTTP server');
      connector.close();
      process.exit(0);
    });

    const port = process.env.PORT || 8080;
    app.listen(port, () => {
      console.log(`Server running on port ${port}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error);
    process.exit(1);
  }
};

setupServer().catch((error) => {
  console.error('Fatal error during setup:', error);
  process.exit(1);
});