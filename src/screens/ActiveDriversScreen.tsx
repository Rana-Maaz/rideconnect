import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Car, Navigation, Shield, Star,
  Moon, Sun, Loader2 
} from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import { Icon } from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Firebase Imports
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

// --- ICONS ---
const driverIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/3097/3097180.png',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20]
});

// --- HELPER TO ANIMATE MAP CAMERA ---
function MapFocus({ center }: { center: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo(center, 16, { duration: 1.5 });
    }
  }, [center, map]);
  return null;
}

export function ActiveDriversScreen(props: any) {
  const { setCurrentScreen, currentLocation } = useAppStore();
  
  const [drivers, setDrivers] = useState<any[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDark, setIsDark] = useState(true);

  // 1. THEME SETUP
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    if (newTheme) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  // 2. FETCH ONLINE DRIVERS
  useEffect(() => {
    const q = query(
      collection(db, 'users'),
      where('role', '==', 'driver'),
      where('isOnline', '==', true)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const activeDrivers = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter((d: any) => d.location && d.location.lat && d.location.lng);

      setDrivers(activeDrivers);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // 3. MAP CONFIG
  const defaultPosition: [number, number] = currentLocation 
    ? [currentLocation.lat, currentLocation.lng]
    : [31.5204, 74.3587]; 

  const tileLayerUrl = isDark 
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

  return (
    <motion.div 
      {...props} 
      className="h-full w-full bg-background text-foreground flex flex-col overflow-hidden relative"
    >
      
      {/* HEADER (Floating) */}
      <div className="absolute top-0 left-0 right-0 z-[500] p-6 flex justify-between items-start pointer-events-none">
        <button 
          onClick={() => setCurrentScreen('home')}
          className="w-12 h-12 rounded-full bg-background/90 backdrop-blur-md shadow-lg border border-border flex items-center justify-center pointer-events-auto hover:bg-secondary transition-colors"
        >
          <ArrowLeft className="w-6 h-6 text-foreground" />
        </button>

        <div className="flex gap-3 pointer-events-auto">
          <div className="px-4 py-2 bg-background/90 backdrop-blur-md rounded-full shadow-lg border border-border flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xs font-bold font-mono">{drivers.length} ONLINE</span>
          </div>
          <button 
            onClick={toggleTheme}
            className="w-10 h-10 rounded-full bg-background/90 backdrop-blur-md shadow-lg border border-border flex items-center justify-center hover:bg-secondary transition-colors"
          >
            {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
          </button>
        </div>
      </div>

      {/* MAP VIEW */}
      <div className="flex-1 relative z-0">
        {isLoading ? (
          <div className="flex h-full items-center justify-center bg-background">
            <Loader2 className="w-10 h-10 animate-spin text-green-500" />
          </div>
        ) : (
          <MapContainer 
            center={defaultPosition} 
            zoom={14} 
            style={{ height: '100%', width: '100%' }} 
            zoomControl={false}
            attributionControl={false}
          >
            <TileLayer url={tileLayerUrl} />
            
            <MapFocus center={selectedDriver ? [selectedDriver.location.lat, selectedDriver.location.lng] : null} />

            {drivers.map((driver) => (
              <Marker 
                key={driver.id} 
                position={[driver.location.lat, driver.location.lng]} 
                icon={driverIcon}
                eventHandlers={{
                  click: () => setSelectedDriver(driver)
                }}
              />
            ))}
          </MapContainer>
        )}
      </div>

      {/* BOTTOM LIST (Floating Cards) */}
      <div className="absolute bottom-0 left-0 right-0 z-[500] p-4 bg-gradient-to-t from-black/80 to-transparent pb-8">
        <h2 className="text-white font-bold mb-3 px-2 shadow-black drop-shadow-md">Active Drivers Nearby</h2>
        
        <div className="flex gap-4 overflow-x-auto hide-scrollbar pb-2 px-2 snap-x">
          {drivers.length === 0 ? (
            <div className="w-full p-6 bg-background/90 backdrop-blur-md rounded-3xl border border-white/10 text-center">
              <Car className="w-10 h-10 mx-auto text-muted-foreground mb-2 opacity-50" />
              <p className="text-sm text-muted-foreground">No drivers actively online right now.</p>
            </div>
          ) : (
            drivers.map((driver) => (
              <motion.div
                key={driver.id}
                layoutId={driver.id}
                onClick={() => setSelectedDriver(driver)}
                className={`
                  snap-center min-w-[260px] p-4 rounded-3xl border-2 cursor-pointer transition-all relative overflow-hidden
                  ${selectedDriver?.id === driver.id 
                    ? 'bg-background border-green-500 shadow-[0_0_30px_-5px_rgba(34,197,94,0.4)] scale-105' 
                    : 'bg-background/90 border-transparent hover:border-white/20'
                  }
                `}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-gray-700 to-gray-900 flex items-center justify-center text-lg font-bold border border-white/10 text-white">
                    {driver.name?.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground leading-tight">{driver.name}</h3>
                    <div className="flex items-center gap-1 text-xs text-yellow-500">
                      <Star className="w-3 h-3 fill-current" />
                      <span>{driver.rating || '5.0'}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground bg-secondary/50 p-2 rounded-xl">
                    <Car className="w-3.5 h-3.5" />
                    <span className="font-medium text-foreground">{driver.vehicleModel || 'Unknown Car'}</span>
                    <span>•</span>
                    <span className="font-mono">{driver.vehiclePlate || '---'}</span>
                  </div>
                  
                  {selectedDriver?.id === driver.id && (
                    <motion.div 
                      initial={{ opacity: 0 }} 
                      animate={{ opacity: 1 }}
                      className="flex items-center justify-between text-[10px] text-green-500 font-bold uppercase tracking-wider pt-1"
                    >
                      <span className="flex items-center gap-1"><Navigation className="w-3 h-3" /> Live Tracking</span>
                      <span className="flex items-center gap-1"><Shield className="w-3 h-3" /> Verified</span>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </motion.div>
  );
}