// export default Home;
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const Home = () => {
    const [start, setStart] = useState('');
    const [end, setEnd] = useState('');
    const [vehicle, setVehicle] = useState('car');
    const navigate = useNavigate();

    const handleSearch = () => {
        if(start && end) {
            navigate(`/map?start=${start}&end=${end}&vehicle=${vehicle}`);
        }
    };

    const useCurrentLocation = () => {
        setStart("Current Location");
    };

    return (
        <div className='bg-teal-100 w-full h-dvh'>
            <div className='flex flex-col justify-center items-center p-25 pb-0'>
                <h1 className='text-4xl text-slate-800 font-playfair mb-10'>SafeRoute Planner</h1>
                
                <div className='border border-stone-900 border-2 rounded-4xl px-15 py-25 shadow-xl/20 inset-shadow-sm bg-teal-50'>
                    
                    {/* START LOCATION */}
                    <div className="relative w-full mb-8">
                        <input 
                            className="w-full p-2 text-black rounded-xl border focus:bg-teal-100" 
                            placeholder="Starting Location" 
                            value={start} 
                            onChange={(e) => setStart(e.target.value)} 
                        />
                        <button 
                            onClick={useCurrentLocation}
                            className="absolute right-2 top-1/2 transform -translate-y-1/2 text-xs bg-gray-200 hover:bg-gray-300 px-2 py-1 rounded text-gray-700"
                            title="Use My Current Location"
                        >
                            📍 Use GPS
                        </button>
                    </div>

                    {/* DESTINATION */}
                    <input 
                        className="w-full p-2 text-black rounded-xl border focus:bg-teal-100 mb-8" 
                        placeholder="Destination" 
                        onChange={(e) => setEnd(e.target.value)} 
                    />

                    {/* VEHICLE SELECTOR */}
                    <select 
                        className="w-full p-2 text-black rounded-xl border mb-8" 
                        onChange={(e) => setVehicle(e.target.value)}
                        value={vehicle}
                    >
                        <option value="car">Car</option>
                        <option value="bike">Bike</option>
                        <option value="truck">Truck</option>
                    </select>

                    <div className='flex flex-col justify-center items-center'>
                        <button
                            onClick={handleSearch}
                            className="bg-blue-200 px-3 py-2 rounded-lg hover:bg-blue-300 font-bold focus:outline focus:outline-blue-600 focus:border"
                        >
                            Get Safe Route
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Home;