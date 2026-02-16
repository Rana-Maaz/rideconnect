import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, MapPin, Navigation, Clock, Users, Plus, Minus, 
  CreditCard, Wallet, Banknote, Search, X, Crosshair, Loader2,
  Moon, Sun
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/appStore';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import { Icon } from 'leaflet';
import { toast } from 'sonner';
import 'leaflet/dist/leaflet.css';

// Geocoding Utils
import { reverseGeocode, searchPlace } from '@/utils/geocoding';

// Firebase Imports
import { db, auth } from '@/lib/firebase';
import { 
  collection, addDoc, serverTimestamp, query, orderBy, limit, onSnapshot, where 
} from 'firebase/firestore';

// --- Icons ---
const locationIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/684/684908.png',
  iconSize: [38, 38],
  iconAnchor: [19, 38]
});

const destinationIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/447/447031.png',
  iconSize: [38, 38],
  iconAnchor: [19, 38]
});

const driverIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/3097/3097180.png',
  iconSize: [32, 32],
  iconAnchor: [16, 16]
});

// --- Map Helpers ---
function MapClickHandler({ onLocationSelect, selectingFor }: any) {
  useMapEvents({
    click(e) {
      if (selectingFor) {
        onLocationSelect({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    },
  });
  return null;
}

function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, 15, { duration: 1.5 });
  }, [center, map]);
  return null;
}

// --- Utils ---
// Helper to format currency cleanly for Pakistan
const formatPKR = (amount: number) => {
  return new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

// --- Types ---
interface VehicleType {
  id: string;
  name: string;
  icon: string;
  baseFare: number;
  perKmRate: number;
  eta: number;
  capacity: number;
  description: string;
}

interface Location {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  type: 'home' | 'work' | 'favorite' | 'recent' | 'searched';
}

// --- VEHICLE DATA (Adjusted for Realistic PKR Pricing) ---
const vehicleTypes: VehicleType[] = [
  { 
    id: 'economy', 
    name: 'Economy', 
    icon: '🚗', 
    baseFare: 150, // Lower base for economy
    perKmRate: 45, 
    eta: 3, 
    capacity: 4, 
    description: 'Affordable everyday rides (Mehran/Alto)' 
  },
  { 
    id: 'comfort', 
    name: 'Comfort', 
    icon: '🚙', 
    baseFare: 250, 
    perKmRate: 65, 
    eta: 5, 
    capacity: 4, 
    description: 'Newer cars with AC (Civic/Corolla)' 
  },
  { 
    id: 'premium', 
    name: 'Premium', 
    icon: '🏎️', 
    baseFare: 500, 
    perKmRate: 120, 
    eta: 8, 
    capacity: 4, 
    description: 'Luxury vehicles with top drivers' 
  },
  { 
    id: 'xl', 
    name: 'XL', 
    icon: '🚐', 
    baseFare: 400, 
    perKmRate: 90, 
    eta: 6, 
    capacity: 6, 
    description: 'Spacious rides for groups' 
  }
];

export function BookRideScreen(props: any) {
  const { setCurrentScreen, currentLocation, setCurrentRide, user } = useAppStore();
  
  const [step, setStep] = useState<'location' | 'vehicle' | 'fare'>('location');
  const [mapReady, setMapReady] = useState(false);
  const [isDark, setIsDark] = useState(true);

  const [pickup, setPickup] = useState<Location | null>(null);
  const [destination, setDestination] = useState<Location | null>(null);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Location[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectingFor, setSelectingFor] = useState<'pickup' | 'destination' | null>(null);
  
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType>(vehicleTypes[0]);
  const [suggestedFare, setSuggestedFare] = useState(0);
  const [negotiatedFare, setNegotiatedFare] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'wallet'>('cash'); // Default to cash for PK
  const [isBooking, setIsBooking] = useState(false);
  const [recentLocations, setRecentLocations] = useState<Location[]>([]);
  const [availableDrivers, setAvailableDrivers] = useState<any[]>([]);

  // 1. INITIALIZE
  useEffect(() => {
    if (document.documentElement.classList.contains('dark')) {
      setIsDark(true);
    } else {
      setIsDark(false);
    }
    const timer = setTimeout(() => setMapReady(true), 500);
    return () => clearTimeout(timer);
  }, []);

  // 2. TOGGLE THEME
  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    if (newTheme) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  // 3. SET CURRENT LOCATION
  useEffect(() => {
    if (currentLocation && !pickup) {
      setPickup({
        id: 'current',
        name: 'Current Location',
        address: currentLocation.address || 'My Location',
        lat: currentLocation.lat,
        lng: currentLocation.lng,
        type: 'recent'
      });
    }
  }, [currentLocation]);

  // 4. FETCH RECENT LOCATIONS
  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, `users/${auth.currentUser.uid}/recentLocations`),
      orderBy('timestamp', 'desc'),
      limit(5)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const locations = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), type: 'recent' })) as Location[];
      setRecentLocations(locations);
    });
    return () => unsubscribe();
  }, []);

  // 5. FETCH DRIVERS
  useEffect(() => {
    const q = query(
      collection(db, 'users'),
      where('role', '==', 'driver'),
      where('isOnline', '==', true)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const drivers = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter((d: any) => d.location && d.location.lat && d.location.lng);
      setAvailableDrivers(drivers);
    });
    return () => unsubscribe();
  }, []);

  // 6. SEARCH LOGIC
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const results = await searchPlace(searchQuery);
      setSearchResults(results.map((r: any, i: number) => ({
        id: `search-${i}`,
        name: r.name,
        address: r.address,
        lat: r.lat,
        lng: r.lng,
        type: 'searched'
      })));
      setIsSearching(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // 7. CALCULATE FARE (PKR)
  useEffect(() => {
    if (pickup && destination) {
      const distance = calculateDistance(pickup.lat, pickup.lng, destination.lat, destination.lng);
      // Fare Formula: Base + (Distance * Rate)
      const rawFare = selectedVehicle.baseFare + (distance * selectedVehicle.perKmRate);
      
      // Round to nearest 10 for clean PKR numbers
      const roundedFare = Math.round(rawFare / 10) * 10;
      
      setSuggestedFare(roundedFare);
      setNegotiatedFare(roundedFare);
    }
  }, [selectedVehicle, pickup, destination]);

  // --- MINIMUM FARE CALCULATOR ---
  // Prevent users from offering ludicrously low amounts
  // Minimum is either the Base Fare OR 80% of the suggested distance fare
  const minAllowedFare = Math.max(
    selectedVehicle.baseFare, 
    Math.floor((suggestedFare * 0.8) / 10) * 10 // Round down to nearest 10
  );

  // --- HELPERS ---
  const handleDragEnd = async (e: any, type: 'pickup' | 'destination') => {
    const { lat, lng } = e.target.getLatLng();
    const result = await reverseGeocode(lat, lng);
    const newLoc: Location = {
      id: type,
      name: result?.name || 'Dropped Pin',
      address: result?.address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      lat,
      lng,
      type: 'searched'
    };
    if (type === 'pickup') setPickup(newLoc);
    else setDestination(newLoc);
  };

  const handleMapClick = async (coords: { lat: number, lng: number }) => {
    const result = await reverseGeocode(coords.lat, coords.lng);
    const newLoc: Location = {
      id: 'clicked',
      name: result?.name || 'Selected Location',
      address: result?.address || 'Custom Location',
      lat: coords.lat,
      lng: coords.lng,
      type: 'searched'
    };
    if (selectingFor === 'pickup') setPickup(newLoc);
    else if (selectingFor === 'destination') setDestination(newLoc);
    setSelectingFor(null);
  };

  const handleLocationSelect = (location: Location) => {
    if (selectingFor === 'pickup') setPickup(location);
    else setDestination(location);
    setSelectingFor(null);
  };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; 
    const dLat = (lat2 - lat1) * (Math.PI/180);
    const dLon = (lon2 - lon1) * (Math.PI/180);
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * (Math.PI/180)) * Math.cos(lat2 * (Math.PI/180)) * Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; 
  };

  const getDistanceText = () => {
    if (!pickup || !destination) return "0 km";
    return `${calculateDistance(pickup.lat, pickup.lng, destination.lat, destination.lng).toFixed(1)} km`;
  };

  const getTimeText = () => {
    if (!pickup || !destination) return "0 min";
    const dist = calculateDistance(pickup.lat, pickup.lng, destination.lat, destination.lng);
    return `~${Math.round(dist * 3)} min`; // Rough traffic estimation
  };

  const handleBack = () => {
    if (step === 'fare') setStep('vehicle');
    else if (step === 'vehicle') setStep('location');
    else setCurrentScreen('home');
  };

  // --- FIREBASE: HANDLE BOOKING ---
  const handleBookRide = async () => {
    if (!pickup || !destination || !auth.currentUser) {
      toast.error('Please select locations and login');
      return;
    }
    setIsBooking(true);
    try {
      const distance = calculateDistance(pickup.lat, pickup.lng, destination.lat, destination.lng);
      
      const rideData = {
        // User Details
        passengerId: auth.currentUser.uid,
        passengerName: user?.name || auth.currentUser.displayName || 'Passenger',
        passengerPhone: user?.phone || '',
        passengerRating: user?.rating || 5.0,
        
        // Location Details
        pickup: { 
          lat: Number(pickup.lat), 
          lng: Number(pickup.lng), 
          address: String(pickup.address || 'Pickup Location') 
        },
        dropoff: { 
          lat: Number(destination.lat), 
          lng: Number(destination.lng), 
          address: String(destination.address || 'Dropoff Location') 
        },
        
        // Ride Meta
        status: 'pending',
        fare: Number(negotiatedFare || suggestedFare),
        currency: 'PKR',
        distance: Number(distance.toFixed(2)),
        duration: Math.round(distance * 3), 
        vehicleType: String(selectedVehicle.id),
        paymentMethod: String(paymentMethod),
        
        // Timestamps & Security
        createdAt: serverTimestamp(),
        participants: [auth.currentUser.uid],
        type: 'ride'
      };

      const docRef = await addDoc(collection(db, 'rides'), rideData);
      
      // @ts-ignore
      setCurrentRide({ id: docRef.id, ...rideData });
      
      toast.success(`Request sent for ${formatPKR(negotiatedFare)}!`);
      
      setTimeout(() => setCurrentScreen('home'), 1000); 

    } catch (error: any) {
      console.error("Booking Error:", error);
      toast.error(`Booking Failed: ${error.message}`);
    } finally {
      setIsBooking(false);
    }
  };

  const tileLayerUrl = isDark 
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

  return (
    // 1. OUTER CONTAINER
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full bg-background/80 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-hidden"
    >
      
      {/* 2. INNER CARD */}
      <div className="
        w-full max-w-[500px] h-[85vh] md:h-auto md:max-h-[90vh] 
        bg-card text-card-foreground 
        rounded-3xl flex flex-col relative overflow-hidden 
        transition-all duration-300
        border-2 border-green-500/50 
        shadow-[0_0_40px_-5px_rgba(34,197,94,0.3)]
      ">

        {/* HEADER (Sticky) */}
        <div className="bg-card/95 backdrop-blur-sm border-b border-border p-4 z-20 shrink-0">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <button 
                onClick={handleBack} 
                className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center hover:bg-secondary/80 border border-border transition-all"
              >
                <ArrowLeft className="w-5 h-5 text-foreground" />
              </button>
              <h2 className="text-lg font-bold text-foreground">
                {step === 'location' ? 'Plan your ride' : step === 'vehicle' ? 'Choose Vehicle' : 'Offer Fare'}
              </h2>
            </div>
            
            <button 
                onClick={toggleTheme}
                className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors border border-border"
            >
                {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
            </button>
          </div>

          {step === 'location' && (
            <div className="space-y-3">
              {/* Pickup */}
              <div 
                onClick={() => { setSelectingFor('pickup'); setSearchQuery(''); }} 
                className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${selectingFor === 'pickup' ? 'bg-secondary border-green-500' : 'bg-secondary border-border'}`}
              >
                <div className="w-3 h-3 rounded-full bg-green-500 flex-shrink-0" />
                <span className={`text-sm truncate ${pickup ? "text-foreground" : "text-muted-foreground"}`}>
                  {pickup?.name || "Current Location"}
                </span>
                {pickup && (
                  <button onClick={(e) => { e.stopPropagation(); setPickup(null); }} className="ml-auto">
                    <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                  </button>
                )}
              </div>

              {/* Destination */}
              <div 
                onClick={() => { setSelectingFor('destination'); setSearchQuery(''); }} 
                className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${selectingFor === 'destination' ? 'bg-secondary border-red-500' : 'bg-secondary border-border'}`}
              >
                <div className="w-3 h-3 rounded-full bg-red-500 flex-shrink-0" />
                <span className={`text-sm truncate ${destination ? "text-foreground" : "text-muted-foreground"}`}>
                  {destination?.name || "Where to?"}
                </span>
                {destination && (
                  <button onClick={(e) => { e.stopPropagation(); setDestination(null); }} className="ml-auto">
                    <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* MAIN CONTENT AREA */}
        <div className="flex-1 relative bg-card z-0 overflow-hidden flex flex-col">
          {step === 'location' ? (
            /* --- MAP VIEW --- */
            <div className="flex-1 relative">
              {mapReady ? (
                <MapContainer
                  center={[pickup?.lat || 31.5204, pickup?.lng || 74.3587]}
                  zoom={15}
                  style={{ height: '100%', width: '100%' }}
                  zoomControl={false}
                >
                  <TileLayer url={tileLayerUrl} />
                  
                  <MapUpdater center={
                    selectingFor === 'pickup' && pickup ? [pickup.lat, pickup.lng] :
                    selectingFor === 'destination' && destination ? [destination.lat, destination.lng] :
                    [pickup?.lat || 31.5204, pickup?.lng || 74.3587]
                  } />

                  {availableDrivers.map(driver => (
                    <Marker 
                      key={driver.id}
                      position={[driver.location.lat, driver.location.lng]}
                      icon={driverIcon}
                    />
                  ))}

                  {selectingFor && <MapClickHandler onLocationSelect={handleMapClick} selectingFor={selectingFor} />}

                  {pickup && <Marker position={[pickup.lat, pickup.lng]} icon={locationIcon} draggable eventHandlers={{ dragend: (e) => handleDragEnd(e, 'pickup') }} />}
                  {destination && <Marker position={[destination.lat, destination.lng]} icon={destinationIcon} draggable eventHandlers={{ dragend: (e) => handleDragEnd(e, 'destination') }} />}
                </MapContainer>
              ) : (
                <div className="flex h-full items-center justify-center bg-card">
                    <Loader2 className="w-8 h-8 text-green-500 animate-spin" />
                </div>
              )}
              
              <button 
                onClick={() => navigator.geolocation.getCurrentPosition(pos => setPickup({ id: 'gps', name: 'My GPS', address: 'Current Loc', lat: pos.coords.latitude, lng: pos.coords.longitude, type: 'recent' }))}
                className="absolute bottom-6 right-6 z-[400] w-12 h-12 bg-card rounded-full flex items-center justify-center border border-border shadow-xl"
              >
                <Crosshair className="w-6 h-6 text-green-500" />
              </button>

              {!selectingFor && pickup && destination && (
                <div className="absolute bottom-6 left-4 z-[400] bg-card/90 p-3 rounded-xl border border-border flex items-center gap-4 shadow-xl backdrop-blur-md">
                  <div className="flex items-center gap-1.5">
                    <Navigation className="w-4 h-4 text-green-500" />
                    <span className="text-xs font-bold text-foreground">{getDistanceText()}</span>
                  </div>
                  <div className="w-px h-4 bg-border" />
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-blue-500" />
                    <span className="text-xs font-bold text-foreground">{getTimeText()}</span>
                  </div>
                </div>
              )}
            </div>
          ) : step === 'vehicle' ? (
            /* --- VEHICLE LIST --- */
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-card hide-scrollbar">
              {vehicleTypes.map((v) => {
                 const estimatedCost = v.baseFare + (calculateDistance(pickup!.lat, pickup!.lng, destination!.lat, destination!.lng) * v.perKmRate);
                 return (
                  <button
                    key={v.id}
                    onClick={() => setSelectedVehicle(v)}
                    className={`w-full p-4 rounded-2xl border-2 flex items-center gap-4 transition-all ${
                      selectedVehicle.id === v.id ? 'border-green-500 bg-green-500/10' : 'border-border bg-secondary hover:border-green-500/50'
                    }`}
                  >
                    <span className="text-4xl">{v.icon}</span>
                    <div className="flex-1 text-left">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-foreground">{v.name}</h3>
                        <span className="flex items-center gap-1 text-[10px] bg-card px-1.5 py-0.5 rounded text-muted-foreground border border-border">
                          <Users className="w-3 h-3" /> {v.capacity}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">{v.description}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Clock className="w-3 h-3 text-green-500" />
                        <span className="text-xs text-green-500">{v.eta} min</span>
                      </div>
                    </div>
                    <div className="text-right">
                      {/* Formatted PKR Price */}
                      <p className="font-bold text-lg text-foreground">
                        {formatPKR(estimatedCost)}
                      </p>
                    </div>
                  </button>
                 );
              })}
            </div>
          ) : (
            /* --- FARE NEGOTIATION --- */
            <div className="flex-1 p-6 flex flex-col items-center justify-center bg-card">
              <p className="text-muted-foreground mb-2">Suggested: {formatPKR(suggestedFare)}</p>
              <div className="flex items-center gap-6 mb-8">
                <button 
                  // Bidding Step: 50 PKR
                  onClick={() => setNegotiatedFare(p => Math.max(minAllowedFare, p - 50))} 
                  disabled={negotiatedFare <= minAllowedFare}
                  className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center text-foreground border border-border hover:bg-border disabled:opacity-50"
                >
                  <Minus className="w-6 h-6" />
                </button>
                
                {/* Formatted Large Display */}
                <span className="text-4xl font-bold text-green-500">
                    {formatPKR(negotiatedFare)}
                </span>
                
                <button 
                  // Bidding Step: 50 PKR
                  onClick={() => setNegotiatedFare(p => p + 50)} 
                  className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center text-foreground border border-border hover:bg-border"
                >
                  <Plus className="w-6 h-6" />
                </button>
              </div>
              <p className="text-center text-sm text-muted-foreground max-w-xs">
                Drivers are more likely to accept higher offers. Minimum for {selectedVehicle.name} is {formatPKR(minAllowedFare)}.
              </p>
            </div>
          )}
        </div>

        {/* FOOTER ACTIONS */}
        <div className="p-4 bg-card border-t border-border z-20 shrink-0">
          {step === 'location' && !selectingFor && (
            <Button
              onClick={() => setStep('vehicle')}
              disabled={!pickup || !destination}
              className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-semibold rounded-xl"
            >
              Confirm Locations
            </Button>
          )}
          {step === 'vehicle' && (
            <Button onClick={() => setStep('fare')} className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-semibold rounded-xl">
              Select {selectedVehicle.name}
            </Button>
          )}
          {step === 'fare' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-secondary p-3 rounded-xl border border-border">
                <div className="flex items-center gap-2">
                  {paymentMethod === 'card' && <CreditCard className="w-5 h-5 text-muted-foreground" />}
                  {paymentMethod === 'cash' && <Banknote className="w-5 h-5 text-muted-foreground" />}
                  {paymentMethod === 'wallet' && <Wallet className="w-5 h-5 text-muted-foreground" />}
                  <span className="text-sm text-foreground capitalize">{paymentMethod}</span>
                </div>
                <div className="flex gap-2">
                  {['cash', 'card', 'wallet'].map((m) => (
                    <button 
                      key={m}
                      onClick={() => setPaymentMethod(m as any)}
                      className={`text-[10px] uppercase font-bold px-2 py-1 rounded transition-colors ${
                        paymentMethod === m ? 'bg-green-500 text-black' : 'bg-card text-muted-foreground'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <Button onClick={handleBookRide} disabled={isBooking} className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-semibold rounded-xl">
                {isBooking ? <Loader2 className="w-5 h-5 animate-spin" /> : `Find Driver at ${formatPKR(negotiatedFare)}`}
              </Button>
            </div>
          )}
        </div>

        {/* SEARCH OVERLAY */}
        <AnimatePresence>
          {selectingFor && (
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="absolute inset-0 bg-card z-[500] flex flex-col"
            >
              <div className="p-4 border-b border-border flex gap-4 items-center">
                <button onClick={() => setSelectingFor(null)} className="p-2 rounded-full hover:bg-secondary">
                  <ArrowLeft className="w-5 h-5 text-foreground" />
                </button>
                <div className="flex-1 relative">
                  <input 
                    autoFocus
                    placeholder={`Search ${selectingFor === 'pickup' ? 'Pickup' : 'Destination'}...`}
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full bg-secondary h-12 px-4 rounded-xl outline-none text-foreground focus:ring-2 focus:ring-green-500 border border-border"
                  />
                  {isSearching && <div className="absolute right-4 top-3.5 w-5 h-5 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />}
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 hide-scrollbar">
                {searchResults.length > 0 ? (
                  searchResults.map(loc => (
                    <button 
                      key={loc.id}
                      onClick={() => handleLocationSelect(loc)}
                      className="w-full text-left p-4 hover:bg-secondary rounded-xl flex items-center gap-3 transition-colors border-b border-border last:border-0"
                    >
                      <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                        <MapPin className="w-5 h-5 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">{loc.name}</p>
                        <p className="text-sm text-muted-foreground truncate">{loc.address}</p>
                      </div>
                    </button>
                  ))
                ) : searchQuery.length === 0 ? (
                  <div className="space-y-4">
                    <p className="text-sm text-muted-foreground font-semibold">Recent Locations</p>
                    {recentLocations.map((loc) => (
                      <button
                        key={loc.id}
                        onClick={() => handleLocationSelect(loc)}
                        className="w-full text-left p-3 hover:bg-secondary rounded-xl flex items-center gap-3 transition-colors"
                      >
                        <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                          <Clock className="w-5 h-5 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{loc.name}</p>
                          <p className="text-sm text-muted-foreground truncate">{loc.address}</p>
                        </div>
                      </button>
                    ))}
                    {recentLocations.length === 0 && (
                      <div className="text-center text-muted-foreground mt-4">
                        <Search className="w-12 h-12 mx-auto mb-2 opacity-50" />
                        <p>Type to search or</p>
                        <button onClick={() => setSelectingFor(null)} className="text-green-500 font-bold mt-2 hover:underline">
                          Pin on Map
                        </button>
                        
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-muted-foreground mt-10">
                    <Search className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>No results found</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
