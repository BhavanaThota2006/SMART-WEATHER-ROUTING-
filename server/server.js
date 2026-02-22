// require('dotenv').config();
// const express = require('express');
// const axios = require('axios');
// const cors = require('cors');
// const mongoose = require('mongoose');

// const app = express();
// app.use(cors());
// app.use(express.json());

// // MongoDB Connection
// mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/weatherRoute')
//     .then(() => console.log('MongoDB Connected'))
//     .catch(err => console.log('MongoDB Error:', err));

// // --- ROUTES ---

// // 1. Get Coordinates (TomTom Fuzzy Search)
// app.get('/api/geocode', async (req, res) => {
//     const { location } = req.query;
//     try {
//         // TomTom Fuzzy Search API
//         const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(location)}.json?key=${process.env.TOMTOM_KEY}&limit=1`;
        
//         const response = await axios.get(url);
        
//         if (!response.data.results || response.data.results.length === 0) {
//             return res.status(404).json({ error: 'Location not found' });
//         }

//         // TomTom returns { lat: ..., lon: ... }
//         const position = response.data.results[0].position;
        
//         // We return [lng, lat] to keep it standard for GeoJSON/Frontend
//         res.json([position.lon, position.lat]); 

//     } catch (error) {
//         console.error("Geocoding Error:", error.message);
//         res.status(500).json({ error: 'Geocoding failed' });
//     }
// });

// // 2. Get Route (TomTom Routing API)
// app.get('/api/route', async (req, res) => {
//     // Frontend sends strings: "lng,lat"
//     const { start, end, vehicle } = req.query; 

//     // TomTom needs "lat,lng" (Reverse of Mapbox/GeoJSON)
//     // Helper function to swap "lng,lat" -> "lat,lng"
//     const toLatLon = (coordString) => {
//         const [lng, lat] = coordString.split(',');
//         return `${lat},${lng}`;
//     };

//     const startPoint = toLatLon(start);
//     const endPoint = toLatLon(end);

//     // Map vehicle types to TomTom travel modes
//     // options: car, truck, bicycle, pedestrian
//     let travelMode = 'car';
//     if (vehicle === 'bike') travelMode = 'bicycle';
//     if (vehicle === 'truck') travelMode = 'truck';

//     try {
//         const url = `https://api.tomtom.com/routing/1/calculateRoute/${startPoint}:${endPoint}/json?key=${process.env.TOMTOM_KEY}&travelMode=${travelMode}`;
        
//         const response = await axios.get(url);
//         const route = response.data.routes[0];

//         // TomTom returns an array of points: [{latitude: x, longitude: y}, ...]
//         // We need to convert this to GeoJSON format: [[lng, lat], [lng, lat]] 
//         // so the frontend can easily read it.
//         const geoJsonCoordinates = route.legs[0].points.map(pt => [pt.longitude, pt.latitude]);

//         res.json({
//             geometry: {
//                 coordinates: geoJsonCoordinates
//             },
//             summary: route.summary // Contains distance/time info
//         });

//     } catch (error) {
//         console.error("Routing Error:", error.message);
//         res.status(500).json({ error: 'Routing failed' });
//     }
// });

// // 3. Get Weather (OpenWeatherMap - Unchanged)
// app.get('/api/weather', async (req, res) => {
//     const { lat, lon } = req.query;
//     try {
//         const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${process.env.WEATHER_KEY}`;
//         const response = await axios.get(url);
//         res.json(response.data);
//     } catch (error) {
//         res.status(500).json({ error: 'Weather fetch failed' });
//     }
// });

// const PORT = process.env.PORT || 5000;
// app.listen(PORT, () => console.log(`Server running on port ${PORT}`));





// // Summary of Logic Flow


// // Frontend asks: "Where is 'Central Park'?"
// // Backend asks TomTom -> gets coords -> flips them to [lon, lat] -> sends to Frontend.
// // Frontend asks: "Route from A to B for a Truck?"
// // Backend flips coords to lat,lon -> asks TomTom Routing -> gets path -> converts to [[lon, lat]] -> sends to Frontend.
// // Frontend draws the line.
require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const mongoose = require('mongoose');

const app = express();
app.use(cors());
app.use(express.json());

// --- MONGODB CONNECTION ---
mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/weatherRoute')
    .then(() => console.log('MongoDB Connected'))
    .catch(err => console.log('MongoDB Error:', err));

// --- ROUTES ---

// 1. Get Coordinates (TomTom Fuzzy Search)
app.get('/api/geocode', async (req, res) => {
    const { location } = req.query;
    try {
        const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(location)}.json?key=${process.env.TOMTOM_KEY}&limit=1`;
        const response = await axios.get(url);
        
        if (!response.data.results || response.data.results.length === 0) {
            return res.status(404).json({ error: 'Location not found' });
        }

        const position = response.data.results[0].position;
        res.json([position.lon, position.lat]); 

    } catch (error) {
        console.error("Geocoding Error:", error.message);
        res.status(500).json({ error: 'Geocoding failed' });
    }
});

// 2. Get Route (Supports Alternatives)
app.get('/api/route', async (req, res) => {
    const { start, end, vehicle } = req.query; 

    // Helper: Swap "lng,lat" -> "lat,lng" for TomTom
    const toLatLon = (coordString) => {
        const [lng, lat] = coordString.split(',');
        return `${lat},${lng}`;
    };

    const startPoint = toLatLon(start);
    const endPoint = toLatLon(end);

    let travelMode = 'car';
    if (vehicle === 'bike') travelMode = 'bicycle';
    if (vehicle === 'truck') travelMode = 'truck';

    try {
        // Request alternatives (maxAlternatives=1)
        const url = `https://api.tomtom.com/routing/1/calculateRoute/${startPoint}:${endPoint}/json?key=${process.env.TOMTOM_KEY}&travelMode=${travelMode}&maxAlternatives=1`;
        
        const response = await axios.get(url);
        const routes = response.data.routes;

        // Process ALL routes found
        const processedRoutes = routes.map(route => {
            const geoJsonCoordinates = route.legs[0].points.map(pt => [pt.longitude, pt.latitude]);
            return {
                geometry: { coordinates: geoJsonCoordinates },
                summary: route.summary // Contains travelTimeInSeconds, lengthInMeters
            };
        });

        res.json(processedRoutes); 

    } catch (error) {
        console.error("Routing Error:", error.message);
        res.status(500).json({ error: 'Routing failed' });
    }
});

// 3. Get Weather (Proxy to OpenWeatherMap)
app.get('/api/weather', async (req, res) => {
    const { lat, lon } = req.query;
    try {
        const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${process.env.WEATHER_KEY}`;
        const response = await axios.get(url);
        res.json(response.data);
    } catch (error) {
        console.error("Weather Error:", error.message);
        res.status(500).json({ error: 'Weather fetch failed' });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));