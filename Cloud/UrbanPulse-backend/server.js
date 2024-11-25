require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const { Connector } = require('@google-cloud/cloud-sql-connector');

const app = express();
app.use(express.json());

const STATUS_MAP = {
  0: 'FLUIDO',
  1: 'DENSO',
  2: 'PARADO'
};

const setupServer = async () => {
  try {
    console.log('Initializing database connection...');
    const connector = new Connector();
    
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

    await pool.query('SELECT NOW()');
    console.log('Database connection successful');

    app.get('/health', async (req, res) => {
      try {
        await pool.query('SELECT NOW()');
        res.json({ status: 'healthy', db: 'connected' });
      } catch (error) {
        console.error('Health check failed:', error);
        res.status(500).json({ status: 'unhealthy', error: error.message });
      }
    });

    app.get('/traffic/news', async (req, res) => {
      try {
        const query = `
          SELECT 
            tn.id,
            s.name as street_name,
            tn.status,
            tn.time,
            ts.city
          FROM traffic_news tn
          JOIN streets s ON tn.street_id = s.id
          JOIN traffic_status ts ON s.city_id = ts.id
          ORDER BY tn.time DESC
        `;
        const news = await pool.query(query);
        
        // Map numeric status to string representation
        const mappedNews = news.rows.map(item => ({
          ...item,
          status: STATUS_MAP[item.status]
        }));
        
        res.json(mappedNews);
      } catch (error) {
        console.error('Error fetching traffic news:', error);
        res.status(500).json({ error: 'Failed to fetch traffic news' });
      }
    });

    app.get('/traffic/status', async (req, res) => {
      try {
        const query = `
          SELECT ts.status, ts.city, ts.updated_at
          FROM traffic_status ts
          WHERE ts.city = $1
        `;
        const status = await pool.query(query, ['Sant Cugat']);
        
        if (status.rows.length > 0) {
          // Map numeric status to string representation
          const mappedStatus = {
            ...status.rows[0],
            status: STATUS_MAP[status.rows[0].status]
          };
          res.json(mappedStatus);
        } else {
          res.status(404).json({ error: 'City not found' });
        }
      } catch (error) {
        console.error('Error fetching traffic status:', error);
        res.status(500).json({ error: 'Failed to fetch traffic status' });
      }
    });

    // New endpoint for street search
    app.get('/traffic/streets/search', async (req, res) => {
      try {
        const { query } = req.query;
        const searchQuery = `
          SELECT 
            id,
            name,
            density,
            (SELECT city FROM traffic_status ts WHERE ts.id = streets.city_id) as city
          FROM streets
          WHERE name ILIKE $1
          ORDER BY name
          LIMIT 10
        `;
        const streets = await pool.query(searchQuery, [`%${query}%`]);
        res.json(streets.rows);
      } catch (error) {
        console.error('Error searching streets:', error);
        res.status(500).json({ error: 'Failed to search streets' });
      }
    });

    // Modified monthly stats endpoint to work with street_id
    app.get('/traffic/stats/monthly', async (req, res) => {
      try {
        const { month, street_id } = req.query;
        if (!month || month < 1 || month > 12) {
          return res.status(400).json({ error: "Invalid month value" });
        }
        if (!street_id) {
          return res.status(400).json({ error: "Street ID is required" });
        }

        const result = await pool.query(
          `
          SELECT 
            TO_CHAR(day, 'DY') AS day_of_week, 
            ROUND(AVG(density), 2) AS avg_density
          FROM traffic_statistics
          WHERE EXTRACT(MONTH FROM day) = $1
            AND street_id = $2
          GROUP BY TO_CHAR(day, 'DY')
          ORDER BY TO_CHAR(day, 'DY');
          `,
          [month, street_id]
        );

        const dayMapping = {
          MON: "LUN",
          TUE: "MAR",
          WED: "MIE",
          THU: "JUE",
          FRI: "VIE",
          SAT: "SAB",
          SUN: "DOM",
        };

        const labels = ["LUN", "MAR", "MIE", "JUE", "VIE", "SAB", "DOM"];
        const densityData = { LUN: 0, MAR: 0, MIE: 0, JUE: 0, VIE: 0, SAB: 0, DOM: 0 };

        result.rows.forEach((row) => {
          const spanishDay = dayMapping[row.day_of_week.trim().toUpperCase()];
          if (spanishDay) {
            densityData[spanishDay] = row.avg_density;
          }
        });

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

    // Modified daily stats endpoint to work with street_id
    app.get('/traffic/stats/daily', async (req, res) => {
      try {
        const { day, street_id } = req.query;

        if (!day) {
          return res.status(400).json({ error: 'Day parameter is required' });
        }
        if (!street_id) {
          return res.status(400).json({ error: 'Street ID is required' });
        }

        const stats = await pool.query(`
          SELECT hour, density 
          FROM traffic_statistics 
          WHERE day = $1 AND street_id = $2
          ORDER BY hour
        `, [day, street_id]);

        const hours = Array.from({ length: 24 }, (_, i) => i);
        const densities = Array(24).fill(0);

        stats.rows.forEach(row => {
          densities[row.hour] = row.density;
        });

        const dailyData = {
          labels: hours.map(hour => hour.toString().padStart(2, '0')),
          datasets: [{ data: densities }],
        };

        res.json(dailyData);
      } catch (error) {
        console.error('Error fetching daily stats:', error);
        res.status(500).json({ error: 'Failed to fetch daily statistics' });
      }
    });

    app.get('/traffic/streets', async (req, res) => {
      try {
        const query = `
          SELECT 
            s.id,
            s.name,
            s.density,
            ts.city
          FROM streets s
          JOIN traffic_status ts ON s.city_id = ts.id
          ORDER BY s.name
        `;
        const streets = await pool.query(query);
        
        // Map numeric density to string representation
        const mappedStreets = streets.rows.map(street => ({
          ...street,
          status: STATUS_MAP[calculateStatus(street.density)]  // You'll need to implement calculateStatus based on your thresholds
        }));
        
        res.json(mappedStreets);
      } catch (error) {
        console.error('Error fetching street status:', error);
        res.status(500).json({ error: 'Failed to fetch street status' });
      }
    });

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