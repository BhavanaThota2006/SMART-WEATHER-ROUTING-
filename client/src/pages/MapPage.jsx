import React, { useEffect, useState, useRef, useCallback } from 'react';
import { MapContainer, TileLayer, Polyline, Marker, Popup, useMap, Tooltip } from 'react-leaflet';
import axios from 'axios';
import { useSearchParams } from 'react-router-dom';
import L from 'leaflet';

// --- ICONS SETUP ---
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

const userLocationIcon = new L.Icon({
    iconUrl: 'https://cdn-icons-png.flaticon.com/128/17727/17727194.png', 
    iconSize: [30, 30],
    iconAnchor: [20, 40],
    popupAnchor: [0, -35]
});

const createWeatherIcon = (emoji) => new L.DivIcon({
    className: 'weather-icon',
    html: `<div style="font-size: 24px; text-shadow: 2px 2px 4px rgba(0,0,0,0.3);">${emoji}</div>`
});

// --- API HELPERS ---
const fetchWeather = async (lat, lng) => {
    try {
        const response = await axios.get(`http://localhost:5000/api/weather`, { params: { lat, lon: lng } });
        const data = response.data;
        return { id: data.weather[0].id, temp: data.main.temp, desc: data.weather[0].description };
    } catch (error) {
        return { id: 800, temp: 0, desc: "Unknown" }; 
    }
};

const getRouteColor = (id, vehicle) => {
    if (vehicle === 'bike') {
        if (id >= 200 && id < 700) return 'red';
        return id === 800 ? '#2196f3' : 'gray';
    }
    if ((id >= 200 && id < 300) || (id >= 600 && id < 700)) return 'red';
    if (id >= 300 && id < 600) return '#ff9800';
    return id === 800 ? '#2196f3' : 'gray';
};

const getWeatherEmoji = (id) => {
    if (id >= 200 && id < 300) return '⛈️';
    if (id >= 300 && id < 600) return '🌧️';
    if (id >= 600 && id < 700) return '❄️';
    return id === 800 ? '☀️' : '☁️';
};

// --- COMPONENTS ---
const UserLocationTracker = ({ onLocationFound }) => {
    const map = useMap();
    useEffect(() => {
        const watchId = navigator.geolocation.watchPosition(
            (pos) => {
                const { latitude, longitude } = pos.coords;
                const newPos = [latitude, longitude];
                onLocationFound(newPos);
                map.flyTo(newPos, map.getZoom(), { animate: true, duration: 1 });
            },
            (err) => console.error("GPS Error:", err),
            { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
        );
        return () => navigator.geolocation.clearWatch(watchId);
    }, [map, onLocationFound]);
    return null; 
};

const RecenterMap = ({ center }) => {
    const map = useMap();
    useEffect(() => {
        if (center) map.setView(center, map.getZoom());
    }, [center, map]);
    return null;
};

// --- MAIN PAGE ---
const MapPage = () => {
    const [searchParams] = useSearchParams();
    
    const [allRoutes, setAllRoutes] = useState([]); 
    const [activeRouteIndex, setActiveRouteIndex] = useState(0); // Added: Track current route
    const [segments, setSegments] = useState([]); 
    const [mapCenter, setMapCenter] = useState(null);
    const [markers, setMarkers] = useState({ start: null, end: null });
    const [currentUserPos, setCurrentUserPos] = useState(null);
    const [routeSummary, setRouteSummary] = useState({ time: 0, risk: 0, temp: null }); 

    const lastCalcPos = useRef(null);
    const isGPSMode = searchParams.get('start') === "Current Location";

    const formatTime = (seconds) => {
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        return hrs > 0 ? `${hrs} hr ${mins} min` : `${mins} min`;
    };

    const processRouteSegments = useCallback(async (routeData) => {
        const allCoordinates = routeData.geometry.coordinates.map(c => [c[1], c[0]]);
        const pointsToCheck = [];
        let accumulatedDist = 0;
        let lastIndex = 0;
        const CHUNK_METERS = 40000; 

        for (let i = 1; i < allCoordinates.length; i++) {
            const prev = L.latLng(allCoordinates[i - 1]);
            const curr = L.latLng(allCoordinates[i]);
            accumulatedDist += prev.distanceTo(curr);
            if (accumulatedDist >= CHUNK_METERS || i === allCoordinates.length - 1) {
                pointsToCheck.push({ path: allCoordinates.slice(lastIndex, i + 1), markerPos: allCoordinates[i] });
                accumulatedDist = 0;
                lastIndex = i;
            }
        }

        const weatherResults = await Promise.all(pointsToCheck.map(pt => fetchWeather(pt.markerPos[0], pt.markerPos[1])));
        const vehicle = searchParams.get('vehicle') || 'car';
        let dangerousCount = 0;
        let totalTemp = 0;

        const finalSegments = pointsToCheck.map((pt, index) => {
            const w = weatherResults[index];
            totalTemp += w.temp;
            const isBad = (vehicle === 'bike') ? (w.id >= 200 && w.id < 700) : ((w.id >= 200 && w.id < 300) || (w.id >= 600 && w.id < 700));
            if (isBad) dangerousCount++;
            return { path: pt.path, markerPos: pt.markerPos, weather: w };
        });

        setSegments(finalSegments);
        setRouteSummary({
            time: routeData.summary.travelTimeInSeconds,
            risk: Math.round((dangerousCount / finalSegments.length) * 100),
            temp: Math.round(totalTemp / finalSegments.length)
        });
    }, [searchParams]);

    const calculateRoute = useCallback(async (startLatLon, endLatLon) => {
        try {
            const vehicle = searchParams.get('vehicle') || 'car';
            const res = await axios.get(`http://localhost:5000/api/route`, {
                params: { start: [startLatLon[1], startLatLon[0]].join(','), end: [endLatLon[1], endLatLon[0]].join(','), vehicle }
            });
            setAllRoutes(res.data);
            if(res.data.length > 0) {
                processRouteSegments(res.data[0]);
                setActiveRouteIndex(0); // Reset to first route on new search
            }
            lastCalcPos.current = L.latLng(startLatLon);
        } catch (err) { console.error("Route Error:", err); }
    }, [processRouteSegments]);

    // Added: Toggle logic
    const toggleAlternative = () => {
        if (allRoutes.length < 2) return;
        const newIndex = activeRouteIndex === 0 ? 1 : 0; 
        setActiveRouteIndex(newIndex);
        processRouteSegments(allRoutes[newIndex]); 
    };

    useEffect(() => {
        const init = async () => {
            const startName = searchParams.get('start');
            const endName = searchParams.get('end');
            if (!endName) return;
            try {
                const endRes = await axios.get(`http://localhost:5000/api/geocode?location=${endName}`);
                const endLatLon = [endRes.data[1], endRes.data[0]];
                setMarkers(prev => ({ ...prev, end: endLatLon }));

                if (startName === "Current Location") {
                    navigator.geolocation.getCurrentPosition((pos) => {
                        const startLatLon = [pos.coords.latitude, pos.coords.longitude];
                        setMarkers(prev => ({ ...prev, start: startLatLon }));
                        setMapCenter(startLatLon);
                        calculateRoute(startLatLon, endLatLon);
                    });
                } else {
                    const startRes = await axios.get(`http://localhost:5000/api/geocode?location=${startName}`);
                    const startLatLon = [startRes.data[1], startRes.data[0]];
                    setMarkers(prev => ({ ...prev, start: startLatLon }));
                    setMapCenter(startLatLon);
                    calculateRoute(startLatLon, endLatLon);
                }
            } catch (err) { console.error(err); }
        };
        init();
    }, [searchParams, calculateRoute]);

    return (
        <div className="h-screen w-full relative">
            {/* TRIP SUMMARY PANEL */}
            <div className="absolute top-4 right-4 z-[1000] bg-white p-4 rounded-xl shadow-xl border border-gray-200 w-64">
                <h3 className="font-bold text-gray-700 mb-2 border-b pb-1">Trip Summary</h3>
                <div className="flex justify-between mb-1"><span className="text-sm text-gray-500">Est. Time:</span><span className="font-mono font-bold text-blue-600">{formatTime(routeSummary.time)}</span></div>
                <div className="flex justify-between mb-1"><span className="text-sm text-gray-500">Avg. Temp:</span><span className="font-mono font-bold text-orange-500">{routeSummary.temp}°C</span></div>
                <div className="flex justify-between mb-4"><span className="text-sm text-gray-500">Risk Factor:</span><span className={`font-mono font-bold ${routeSummary.risk > 0 ? 'text-red-500' : 'text-green-500'}`}>{routeSummary.risk}%</span></div>
                
                {/* Added: Alternative Route Button */}
                {allRoutes.length > 1 && (
                    <button 
                        onClick={toggleAlternative}
                        className="w-full bg-teal-100 hover:bg-teal-200 text-teal-800 text-sm font-semibold py-2 px-4 rounded-lg transition border border-teal-300 flex items-center justify-center gap-2"
                    >
                        <span>🔀</span>
                        {activeRouteIndex === 0 ? "Show Alternative Route" : "Back to Main Route"}
                    </button>
                )}
                {allRoutes.length === 1 && (
                    <div className="text-xs text-center text-gray-400 italic">No alternative routes found</div>
                )}
            </div>

            <MapContainer center={mapCenter || [20.59, 78.96]} zoom={13} style={{ height: '100%', width: '100%' }}>
                {mapCenter && <RecenterMap center={mapCenter} />}
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

                {markers.start && <Marker position={markers.start}><Popup>Starting Point</Popup></Marker>}
                {markers.end && <Marker position={markers.end}><Popup>Destination</Popup></Marker>}

                {isGPSMode && <UserLocationTracker onLocationFound={setCurrentUserPos} />}
                {isGPSMode && currentUserPos && (
                    <Marker position={currentUserPos} icon={userLocationIcon} zIndexOffset={1000}>
                        <Popup>Your Current Position</Popup>
                    </Marker>
                )}

                {segments.map((seg, index) => (
                    <React.Fragment key={index}>
                        <Polyline positions={seg.path} pathOptions={{ color: getRouteColor(seg.weather.id, searchParams.get('vehicle') || 'car'), weight: 6, opacity: 0.8 }} />
                        <Marker position={seg.markerPos} icon={createWeatherIcon(getWeatherEmoji(seg.weather.id))}>
                            <Tooltip direction="top" offset={[0, -20]}>{seg.weather.desc}, {Math.round(seg.weather.temp)}°C</Tooltip>
                        </Marker>
                    </React.Fragment>
                ))}
            </MapContainer>
        </div>
    );
};

export default MapPage;