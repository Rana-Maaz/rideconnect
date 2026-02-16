import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, MessageSquare, Star, 
  Car, Clock, Moon, Sun, Loader2, Navigation, AlertCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/appStore';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import { Icon } from 'leaflet';
import { toast } from 'sonner';
import 'leaflet/dist/leaflet.css';

// Firebase Imports
import { db } from '@/lib/firebase';
import { doc, updateDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';

// --- CUSTOM ICONS ---
const destinationIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/684/684908.png',
  iconSize: [32, 32],
  iconAnchor: [16, 32]
});

const driverCarIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/741/741407.png',
  iconSize: [40, 40],
  iconAnchor: [20, 20]
});

function MapFocus({ position }: { position: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.panTo(position);
  }, [position, map]);
  return null;
}

type RideStatus = 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';

const CANCEL_REASONS = [
  "Driver is too far away",
  "Wait time is too long",
  "Driver asked me to cancel",
  "I changed my mind",
  "Other"
];

export function ActiveRideScreen(props: any) {
  const { setCurrentScreen, currentRide, userRole, cancelRide } = useAppStore();
  const [rideStatus, setRideStatus] = useState<RideStatus>('accepted');
  const [driverPos, setDriverPos] = useState<[number, number]>([31.9818, 74.2259]);
  const [eta, setEta] = useState(5);
  const [isDark, setIsDark] = useState(true);
  const [isSyncing, setIsSyncing] = useState(true);

  // Modal States
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState("");

  const isRider = (userRole as string) === 'rider';
  const isDriver = (userRole as string) === 'driver';
  const ride = currentRide as any;

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  // SMART ROUTING FIX
  const handleBack = () => {
    setCurrentScreen(isDriver ? 'driver-dashboard' : 'home');
  };

  // 1. REAL-TIME DATA SYNC
  useEffect(() => {
    if (!ride?.id) return;

    const rideRef = doc(db, 'rides', ride.id);
    const unsubRide = onSnapshot(rideRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setRideStatus(data.status as RideStatus);
        
        if (data.distance) {
          const estimatedMins = Math.max(1, Math.round(data.distance * 2)); 
          setEta(estimatedMins);
        }

        if (data.status === 'cancelled') {
           toast.error('This ride was cancelled.');
           setTimeout(() => setCurrentScreen(isDriver ? 'driver-dashboard' : 'home'), 1500);
        }

        if (data.status === 'completed') {
          toast.success('You have arrived at your destination!');
          setTimeout(() => setCurrentScreen(isDriver ? 'driver-dashboard' : 'home'), 3000);
        }
        setIsSyncing(false);
      }
    });

    const driverId = ride?.driverId;
    if (driverId) {
      const unsubDriver = onSnapshot(doc(db, 'users', driverId), (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.currentLocation) {
            setDriverPos([data.currentLocation.lat, data.currentLocation.lng]);
          }
        }
      });
      return () => { unsubRide(); unsubDriver(); };
    }

    return () => unsubRide();
  }, [ride?.id, ride?.driverId, setCurrentScreen, isDriver]);

  const displayInfo = isRider ? {
    name: ride?.driverName || 'Ali Khan',
    rating: 4.9,
    trips: 1240,
    photo: (ride?.driverName?.charAt(0) || 'A').toUpperCase(),
    plate: ride?.vehiclePlate || 'LEA-2024'
  } : {
    name: ride?.passengerName || 'Maaz Khan',
    rating: 5.0,
    trips: 0,
    photo: (ride?.passengerName?.charAt(0) || 'M').toUpperCase(),
    plate: ''
  };

  const handleUpdateStatus = async (newStatus: RideStatus) => {
    if (!ride?.id) return;
    try {
      await updateDoc(doc(db, 'rides', ride.id), {
        status: newStatus,
        updatedAt: serverTimestamp()
      });
      toast.success(`Status updated to ${newStatus.replace('_', ' ')}`);
    } catch (e) {
      toast.error('Sync error');
    }
  };

  const confirmCancelRide = async () => {
    if (!ride?.id || !selectedReason) {
      toast.error("Please select a reason");
      return;
    }
    
    setIsSyncing(true);
    setShowCancelModal(false);

    try {
      await updateDoc(doc(db, 'rides', ride.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
        cancelledBy: userRole,
        cancellationReason: selectedReason
      });

      cancelRide(ride.id, selectedReason); 
      toast.success('Ride cancelled');
      setCurrentScreen(isDriver ? 'driver-dashboard' : 'home');
      
    } catch (e) {
      console.error("Cancel Error:", e);
      toast.error('Failed to cancel ride');
      setIsSyncing(false);
    }
  };

  return (
    <motion.div {...props} className="h-full w-full bg-background text-foreground flex flex-col overflow-hidden relative">
      
      {/* HEADER */}
      <div className="flex items-center justify-between p-5 bg-card/95 backdrop-blur-sm sticky top-0 z-20 border-b border-border shrink-0">
        <div className="flex items-center gap-4">
          <button 
            onClick={handleBack} 
            className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black uppercase tracking-tighter">Active Trip</h1>
            {isSyncing && <Loader2 className="w-4 h-4 animate-spin text-green-500" />}
          </div>
        </div>
        <button 
          onClick={toggleTheme} 
          className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border transition-all active:scale-95"
        >
          {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
        </button>
      </div>

      {/* CONTENT */}
      <div className="flex-1 overflow-y-auto min-h-0 pb-6 custom-scrollbar">
        
        {/* MAP PREVIEW */}
        <div className="h-[35vh] relative border-b border-border shadow-inner z-0">
          <MapContainer center={driverPos} zoom={15} style={{ height: '100%', width: '100%' }} zoomControl={false} attributionControl={false}>
            <TileLayer url={isDark ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"} />
            <MapFocus position={driverPos} />
            <Marker position={driverPos} icon={driverCarIcon} />
            <Marker position={[ride?.dropoff?.lat || 0, ride?.dropoff?.lng || 0]} icon={destinationIcon} />
            <Polyline positions={[driverPos, [ride?.dropoff?.lat || 0, ride?.dropoff?.lng || 0]]} color="#22c55e" weight={5} dashArray="10, 10" />
          </MapContainer>
          
          {/* Faded Gradient Overlay at Bottom of Map */}
          <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-background to-transparent z-[400] pointer-events-none" />

          <div className="absolute top-4 right-4 z-[400]">
            <div className="px-4 py-2 bg-card/90 backdrop-blur-md rounded-2xl border border-green-500/50 shadow-lg flex items-center gap-2">
              <Car className="w-4 h-4 text-green-500 animate-pulse" />
              <span className="text-[10px] font-black uppercase text-green-500 tracking-widest">
                {rideStatus.replace('_', ' ')}
              </span>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6 relative z-10 bg-background rounded-t-[2rem] -mt-6">
          
          {/* ETA CARD */}
          <div className="bg-gradient-to-br from-green-500 to-green-600 border border-green-500/20 rounded-[2rem] p-6 flex items-center justify-between shadow-lg shadow-green-500/20 text-black">
            <div className="flex items-center gap-5">
              <div className="w-14 h-14 rounded-2xl bg-black/10 flex items-center justify-center shadow-inner">
                <Clock className="w-7 h-7 text-black" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest mb-1 opacity-80">Estimated Arrival</p>
                <h2 className="text-4xl font-black tracking-tighter">{eta} <span className="text-base font-bold uppercase opacity-80 tracking-widest">Mins</span></h2>
              </div>
            </div>
            <Navigation className="w-8 h-8 opacity-20" />
          </div>

          {/* PARTNER INFO */}
          <div className="bg-card border border-border rounded-[2rem] p-5 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-secondary border border-border flex items-center justify-center text-xl font-black text-foreground shadow-inner">
                {displayInfo.photo}
              </div>
              <div>
                <h3 className="font-black text-sm uppercase tracking-tight">{displayInfo.name}</h3>
                <div className="flex items-center gap-1.5 text-[10px] font-black text-muted-foreground uppercase tracking-widest mt-1.5">
                  <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
                  <span>{displayInfo.rating} Rating</span>
                  {isRider && (
                    <>
                      <span className="opacity-50">•</span>
                      <span>{displayInfo.trips} Trips</span>
                    </>
                  )}
                </div>
              </div>
            </div>
            {isRider && (
              <div className="text-right">
                <p className="font-black text-sm uppercase tracking-tight text-foreground">{ride?.vehicleModel || 'Corolla'}</p>
                <p className="text-[10px] font-black text-muted-foreground mt-1 uppercase tracking-widest">{displayInfo.plate}</p>
              </div>
            )}
          </div>

          {/* ACTION BUTTON - CHAT */}
          <button 
            onClick={() => setCurrentScreen('chat-screen')} 
            className="w-full p-4 rounded-[1.5rem] bg-secondary/50 border border-border flex items-center justify-center gap-3 hover:border-blue-500/50 hover:bg-blue-500/10 transition-all group shadow-sm"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center group-hover:bg-blue-500/20 transition-colors">
              <MessageSquare className="w-5 h-5 text-blue-500" />
            </div>
            <span className="font-black text-foreground uppercase tracking-widest text-xs">Open Chat</span>
          </button>

          {/* ROLE-BASED STATUS UPDATER */}
          <div className="pt-2 pb-6">
            {isDriver ? (
              <div className="space-y-3">
                {rideStatus === 'accepted' && <Button onClick={() => handleUpdateStatus('arrived')} className="w-full h-16 bg-yellow-500 hover:bg-yellow-600 text-black font-black uppercase tracking-widest rounded-2xl shadow-lg shadow-yellow-500/20">I Have Arrived</Button>}
                {rideStatus === 'arrived' && <Button onClick={() => handleUpdateStatus('in_progress')} className="w-full h-16 bg-green-500 hover:bg-green-600 text-white font-black uppercase tracking-widest rounded-2xl shadow-lg shadow-green-500/20">Start Trip</Button>}
                {rideStatus === 'in_progress' && <Button onClick={() => handleUpdateStatus('completed')} className="w-full h-16 bg-red-500 hover:bg-red-600 text-white font-black uppercase tracking-widest rounded-2xl shadow-lg shadow-red-500/20">Complete Ride</Button>}
              </div>
            ) : (
              <Button 
                variant="outline" 
                onClick={() => setShowCancelModal(true)} 
                disabled={isSyncing} 
                className="w-full h-16 border-2 border-red-500/20 text-red-500 bg-transparent hover:bg-red-500/10 rounded-2xl font-black uppercase tracking-widest text-xs"
              >
                {isSyncing ? <Loader2 className="w-5 h-5 animate-spin" /> : "Cancel Ride"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* --- CANCELLATION MODAL --- */}
      <AnimatePresence>
        {showCancelModal && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/80 p-4 sm:p-6 backdrop-blur-md" 
            onClick={() => setShowCancelModal(false)}
          >
            <motion.div 
              initial={{ y: '100%', opacity: 0 }} 
              animate={{ y: 0, opacity: 1 }} 
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="w-full max-w-[480px] bg-card border-t-2 border-border p-8 rounded-t-[3rem] sm:rounded-[3rem] shadow-2xl flex flex-col" 
              onClick={e => e.stopPropagation()}
            >
              <div className="w-12 h-1.5 bg-secondary rounded-full mx-auto mb-8" />
              
              <div className="flex items-center gap-4 mb-8">
                <div className="w-12 h-12 rounded-2xl bg-red-500/10 flex items-center justify-center border border-red-500/20 shadow-inner">
                  <AlertCircle className="w-6 h-6 text-red-500" />
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase tracking-tighter">Cancel Ride?</h3>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-black mt-1">Please tell us why</p>
                </div>
              </div>

              <div className="space-y-3 mb-8 max-h-[40vh] overflow-y-auto custom-scrollbar pr-2">
                {CANCEL_REASONS.map((reason) => (
                  <button
                    key={reason}
                    onClick={() => setSelectedReason(reason)}
                    className={`w-full text-left p-5 rounded-2xl border text-sm font-bold uppercase tracking-tight transition-all ${
                      selectedReason === reason 
                        ? 'border-red-500 bg-red-500/10 text-red-500' 
                        : 'border-border bg-secondary/30 hover:bg-secondary/80 text-foreground'
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>

              <div className="flex gap-3 mt-auto">
                <Button 
                  variant="outline" 
                  onClick={() => setShowCancelModal(false)}
                  className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest text-xs bg-secondary border-transparent hover:bg-secondary/80 text-foreground"
                >
                  Keep Ride
                </Button>
                <Button 
                  onClick={confirmCancelRide}
                  disabled={!selectedReason || isSyncing}
                  className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest text-xs bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 shadow-lg shadow-red-500/20"
                >
                  {isSyncing ? <Loader2 className="w-5 h-5 animate-spin" /> : "Confirm"}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </motion.div>
  );
}