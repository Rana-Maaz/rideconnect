import { useState, useEffect } from 'react'; // Removed useRef
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, MapPin, Box, Briefcase, Truck, User, Phone, 
  MessageSquare, CreditCard, Clock, Moon, Sun, Loader2,
  Search, X 
} from 'lucide-react'; // Removed Camera
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/appStore';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import { Icon } from 'leaflet';
import { toast } from 'sonner';
import 'leaflet/dist/leaflet.css';

// Geocoding Utils
import { searchPlace } from '@/utils/geocoding';

// Firebase Imports
import { db, auth } from '@/lib/firebase';
import { 
  collection, addDoc, serverTimestamp, doc, getDoc, query, orderBy, limit, onSnapshot 
} from 'firebase/firestore';

const locationIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/684/684908.png',
  iconSize: [32, 32],
  iconAnchor: [16, 32]
});

type PackageSize = 'small' | 'medium' | 'large';
type DeliveryStep = 'details' | 'size' | 'recipient' | 'confirm';

interface Location {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

// UPDATED: Prices in PKR
const packageSizes = [
  { id: 'small', name: 'Small', icon: Box, description: 'Documents, keys, small items', maxWeight: '5 kg', price: 300 },
  { id: 'medium', name: 'Medium', icon: Briefcase, description: 'Boxes, bags, medium items', maxWeight: '15 kg', price: 600 },
  { id: 'large', name: 'Large', icon: Truck, description: 'Large boxes, multiple items', maxWeight: '30 kg', price: 1200 }
];

// UPDATED: Distance Calculation Helper (Haversine Formula)
function getDistanceFromLatLonInKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
  const d = R * c; // Distance in km
  return parseFloat(d.toFixed(1)); // Return rounded distance
}

function deg2rad(deg: number) {
  return deg * (Math.PI / 180);
}

function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 13);
  }, [center, map]);
  return null;
}

export function DeliveryScreen(props: any) {
  const { setCurrentScreen, currentLocation, setCurrentRide } = useAppStore();
  
  const [step, setStep] = useState<DeliveryStep>('details');
  const [isDark, setIsDark] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  // Form State
  const [pickup, setPickup] = useState<Location | null>(null);
  const [destination, setDestination] = useState<Location | null>(null);
  
  // Search State
  const [selectingFor, setSelectingFor] = useState<'pickup' | 'destination' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Location[]>([]);
  const [recentLocations, setRecentLocations] = useState<Location[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Delivery Details
  const [packageSize, setPackageSize] = useState<PackageSize>('medium');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [description, setDescription] = useState('');
  const [isBooking, setIsBooking] = useState(false);
  const [userName, setUserName] = useState('User');

  // NEW: State for calculated distance and final fare
  const [distance, setDistance] = useState(0);
  const [finalFare, setFinalFare] = useState(0);

  const selectedSize = packageSizes.find(s => s.id === packageSize)!;

  // 1. INITIALIZATION
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    
    if (currentLocation && !pickup) {
      setPickup({
        id: 'current',
        name: 'Current Location',
        address: currentLocation.address || 'My Location',
        lat: currentLocation.lat,
        lng: currentLocation.lng
      });
    }

    const timer = setTimeout(() => setMapReady(true), 500);
    return () => clearTimeout(timer);
  }, [currentLocation]);

  // NEW: Calculate Distance and Price whenever locations or size changes
  useEffect(() => {
    if (pickup && destination) {
      const dist = getDistanceFromLatLonInKm(pickup.lat, pickup.lng, destination.lat, destination.lng);
      setDistance(dist);

      // Pricing Logic:
      // Base Fare: Rs. 200
      // Per KM: Rs. 50
      // Package Size Fee: variable
      const baseFare = 200;
      const ratePerKm = 50;
      const total = baseFare + (dist * ratePerKm) + selectedSize.price;
      
      setFinalFare(Math.round(total));
    }
  }, [pickup, destination, packageSize]);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  // 2. FETCH USER DATA
  useEffect(() => {
    if (auth.currentUser) {
      getDoc(doc(db, 'users', auth.currentUser.uid)).then(docSnap => {
        if (docSnap.exists()) setUserName(docSnap.data().name || 'User');
      });

      const q = query(
        collection(db, `users/${auth.currentUser.uid}/recentLocations`),
        orderBy('timestamp', 'desc'),
        limit(5)
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const locations = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Location[];
        setRecentLocations(locations);
      });
      return () => unsubscribe();
    }
  }, []);

  // 3. SEARCH LOGIC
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
        lng: r.lng
      })));
      setIsSearching(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleLocationSelect = (location: Location) => {
    if (selectingFor === 'pickup') setPickup(location);
    else if (selectingFor === 'destination') setDestination(location);
    setSelectingFor(null);
    setSearchQuery('');
  };

  // 4. HANDLE CREATE DELIVERY
  const handleCreateDelivery = async () => {
    if (!auth.currentUser) {
      toast.error("You must be logged in.");
      return;
    }
    if (!pickup || !destination) {
      toast.error("Please fill in all location details");
      return;
    }
    
    setIsBooking(true);
    
    try {
      const deliveryData = {
        type: 'delivery',
        passengerId: auth.currentUser.uid,
        passengerName: userName || 'User',
        pickup: { 
          address: pickup.address, 
          lat: pickup.lat, 
          lng: pickup.lng 
        },
        dropoff: { 
          address: destination.address, 
          lat: destination.lat, 
          lng: destination.lng 
        },
        packageDetails: {
          size: packageSize,
          description: description || '',
          recipientName: recipientName || '',
          recipientPhone: recipientPhone || ''
        },
        status: 'pending',
        fare: finalFare, // UPDATED: Uses calculated fare
        distance: distance, // UPDATED: Saves distance
        currency: 'PKR',
        createdAt: serverTimestamp()
      };

      const docRef = await addDoc(collection(db, 'rides'), deliveryData);

      // @ts-ignore
      setCurrentRide({ id: docRef.id, ...deliveryData, status: 'pending' });
      toast.success('Delivery request sent!');
      setTimeout(() => setCurrentScreen('home'), 500);

    } catch (error: any) {
      console.error("Delivery Creation Error:", error);
      if (error.code === 'permission-denied') {
        toast.error('Permission Denied. Check Firestore Rules.');
      } else {
        toast.error(`Failed: ${error.message}`);
      }
    } finally {
      setIsBooking(false);
    }
  };

  const handleBack = () => {
    if (step === 'confirm') setStep('recipient');
    else if (step === 'recipient') setStep('size');
    else if (step === 'size') setStep('details');
    else setCurrentScreen('home');
  };

  const tileLayerUrl = isDark 
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

  return (
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full bg-background/80 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-hidden"
    >
      <div className="w-full max-w-[500px] h-[85vh] md:h-auto md:max-h-[90vh] bg-card text-card-foreground rounded-3xl flex flex-col relative overflow-hidden transition-all duration-300 border-2 border-green-500/50 shadow-[0_0_40px_-5px_rgba(34,197,94,0.3)]">
        
        {/* HEADER */}
        <div className="flex items-center justify-between p-6 bg-card/95 backdrop-blur-sm sticky top-0 z-20 border-b border-border shrink-0">
          <div className="flex items-center gap-4">
            <button onClick={handleBack} className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center hover:bg-secondary/80 border border-border transition-all">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <div>
              <h2 className="text-lg font-bold text-foreground">{step.charAt(0).toUpperCase() + step.slice(1)}</h2>
              <p className="text-xs text-muted-foreground">Step {step === 'details' ? 1 : step === 'size' ? 2 : step === 'recipient' ? 3 : 4} of 4</p>
            </div>
          </div>
          <button onClick={toggleTheme} className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors border border-border">
              {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
          </button>
        </div>

        {/* CONTENT */}
        <div className="flex-1 overflow-y-auto min-h-0 bg-card">
          <AnimatePresence mode="wait">
            {step === 'details' && (
              <motion.div key="details" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="flex flex-col">
                <div className="h-48 relative border-b border-border shrink-0">
                  {mapReady ? (
                    <MapContainer center={[pickup?.lat || 31.5204, pickup?.lng || 74.3587]} zoom={13} style={{ height: '100%', width: '100%' }} zoomControl={false} scrollWheelZoom={false} attributionControl={false}>
                      <TileLayer url={tileLayerUrl} />
                      <MapUpdater center={[pickup?.lat || 31.5204, pickup?.lng || 74.3587]} />
                      {pickup && <Marker position={[pickup.lat, pickup.lng]} icon={locationIcon} />}
                    </MapContainer>
                  ) : <div className="w-full h-full bg-secondary flex items-center justify-center"><Loader2 className="w-8 h-8 text-muted-foreground animate-spin" /></div>}
                </div>

                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm text-muted-foreground font-bold">Pickup Location</label>
                    <div onClick={() => { setSelectingFor('pickup'); setSearchQuery(''); }} className={`flex items-center gap-3 p-3 h-14 rounded-xl border cursor-pointer transition-colors ${pickup ? 'bg-secondary border-green-500' : 'bg-secondary border-border'}`}>
                      <MapPin className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span className={`text-sm truncate ${pickup ? "text-foreground" : "text-muted-foreground"}`}>{pickup?.address || "Select Pickup Location"}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm text-muted-foreground font-bold">Delivery Location</label>
                    <div onClick={() => { setSelectingFor('destination'); setSearchQuery(''); }} className={`flex items-center gap-3 p-3 h-14 rounded-xl border cursor-pointer transition-colors ${destination ? 'bg-secondary border-red-500' : 'bg-secondary border-border'}`}>
                      <MapPin className="w-5 h-5 text-red-500 flex-shrink-0" />
                      <span className={`text-sm truncate ${destination ? "text-foreground" : "text-muted-foreground"}`}>{destination?.address || "Select Delivery Location"}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm text-muted-foreground font-bold">Package Description</label>
                    <textarea placeholder="e.g., Electronics, Food, Documents..." value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="w-full p-4 bg-secondary rounded-xl text-foreground outline-none focus:ring-2 focus:ring-green-500 border border-border" />
                  </div>
                </div>
              </motion.div>
            )}

            {step === 'size' && (
              <motion.div key="size" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="p-6 space-y-4">
                {packageSizes.map((size) => (
                  <button key={size.id} onClick={() => setPackageSize(size.id as PackageSize)} className={`w-full p-5 rounded-2xl border-2 transition-all flex items-center gap-4 ${packageSize === size.id ? 'border-green-500 bg-green-500/10' : 'border-border bg-secondary hover:border-green-500/50'}`}>
                    <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${packageSize === size.id ? 'bg-green-500 text-black' : 'bg-card text-muted-foreground'}`}>
                      <size.icon className="w-7 h-7" />
                    </div>
                    <div className="flex-1 text-left">
                      <div className="flex items-center justify-between"><h3 className="font-semibold text-lg">{size.name}</h3><span className="text-xl font-bold text-green-500">Rs. {size.price}</span></div>
                      <p className="text-sm text-muted-foreground">{size.description}</p>
                    </div>
                  </button>
                ))}
              </motion.div>
            )}

            {step === 'recipient' && (
              <motion.div key="recipient" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="p-6 space-y-5">
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Recipient Name</label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input type="text" placeholder="John Doe" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="w-full h-12 pl-12 pr-4 bg-secondary rounded-xl text-foreground border border-border" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Recipient Phone</label>
                  <div className="relative">
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input type="tel" placeholder="03XXXXXXXXX" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} className="w-full h-12 pl-12 pr-4 bg-secondary rounded-xl text-foreground border border-border" />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Instructions (Optional)</label>
                  <div className="relative">
                    <MessageSquare className="absolute left-4 top-4 w-5 h-5 text-muted-foreground" />
                    <textarea placeholder="e.g., Leave at front door..." rows={3} className="w-full p-4 pl-12 bg-secondary rounded-xl text-foreground outline-none focus:ring-2 focus:ring-green-500 border border-border" />
                  </div>
                </div>
              </motion.div>
            )}

            {step === 'confirm' && (
              <motion.div key="confirm" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="p-6 space-y-4">
                <div className="bg-secondary/30 rounded-2xl p-4 border border-border">
                  <div className="flex items-start gap-3 mb-3"><div className="w-2.5 h-2.5 rounded-full bg-green-500 mt-1.5" /><div><p className="text-xs text-muted-foreground uppercase font-bold">Pickup</p><p className="font-medium text-sm">{pickup?.address}</p></div></div>
                  <div className="h-6 w-px bg-border ml-1.5 mb-1" />
                  <div className="flex items-start gap-3"><div className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1.5" /><div><p className="text-xs text-muted-foreground uppercase font-bold">Delivery</p><p className="font-medium text-sm">{destination?.address}</p></div></div>
                </div>
                <div className="bg-secondary/30 rounded-2xl p-4 border border-border space-y-3">
                  <div className="flex justify-between"><span className="text-muted-foreground">Distance</span><span className="font-medium">{distance} km</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Package</span><span className="font-medium">{selectedSize.name}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Recipient</span><span className="font-medium">{recipientName}</span></div>
                  <div className="h-px bg-border" />
                  <div className="flex justify-between text-lg font-bold"><span>Total</span><span className="text-green-500">Rs. {finalFare}</span></div>
                </div>
                
                <div className="flex items-center justify-between p-4 bg-secondary rounded-xl border border-border">
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-5 h-5 text-muted-foreground" />
                    <span className="text-foreground font-medium">Payment</span>
                  </div>
                  <span className="text-green-500 font-medium text-sm">Cash on Delivery</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* FOOTER */}
        <div className="p-4 bg-card border-t border-border shrink-0">
          <Button onClick={() => {
            if (step === 'details') setStep('size');
            else if (step === 'size') setStep('recipient');
            else if (step === 'recipient') setStep('confirm');
            else handleCreateDelivery();
          }} disabled={isBooking || (step === 'details' && (!pickup || !destination))} className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-bold rounded-xl">
            {isBooking ? <Loader2 className="w-5 h-5 animate-spin" /> : step === 'confirm' ? `Confirm Delivery - Rs. ${finalFare}` : 'Continue'}
          </Button>
        </div>

        {/* SEARCH OVERLAY */}
        <AnimatePresence>
          {selectingFor && (
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="absolute inset-0 bg-card z-[500] flex flex-col">
              <div className="p-4 border-b border-border flex gap-4 items-center">
                <button onClick={() => setSelectingFor(null)} className="p-2 rounded-full hover:bg-secondary"><ArrowLeft className="w-5 h-5" /></button>
                <div className="flex-1 relative">
                  <input autoFocus placeholder={`Search ${selectingFor}...`} value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full bg-secondary h-12 px-4 rounded-xl outline-none focus:ring-2 focus:ring-green-500 border border-border" />
                  {searchQuery && <button onClick={() => setSearchQuery('')} className="absolute right-4 top-3.5"><X className="w-5 h-5 text-muted-foreground" /></button>}
                  {isSearching && <Loader2 className="absolute right-12 top-3.5 w-5 h-5 animate-spin text-green-500" />}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {(searchResults.length > 0 ? searchResults : recentLocations).map(loc => (
                  <button key={loc.id} onClick={() => handleLocationSelect(loc)} className="w-full text-left p-4 hover:bg-secondary rounded-xl flex items-center gap-3 border-b border-border last:border-0">
                    <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                        {searchResults.length > 0 ? <MapPin className="w-5 h-5 text-muted-foreground" /> : <Clock className="w-5 h-5 text-muted-foreground" />}
                    </div>
                    <div><p className="font-medium">{loc.name || loc.address}</p><p className="text-sm text-muted-foreground truncate">{loc.address}</p></div>
                  </button>
                ))}
                {searchResults.length === 0 && searchQuery && (
                    <div className="text-center mt-10 text-muted-foreground">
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
