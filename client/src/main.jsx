import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

// 1. Import Leaflet CSS Globally (Crucial for map rendering)
import 'leaflet/dist/leaflet.css';

// 2. Import your custom styles (Crucial for height: 100%)
import './App.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);