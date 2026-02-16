import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  DollarSign, Star, Car, TrendingUp, Calendar, Power, Bell, 
  ChevronRight, Moon, Sun, MessageCircle, User, X, ArrowRight,
  Navigation, AlertTriangle
} from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import { Icon } from 'leaflet';
import { toast } from 'sonner';
import 'leaflet/dist/leaflet.css';

// Firebase Imports
import { db, auth } from '@/lib/firebase';
import { doc, updateDoc, onSnapshot, collection, query, where } from 'firebase/firestore';

const carIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/3202/3202926.png',
  iconSize: [38, 38],
  iconAnchor: [19, 19]
});

// --- MODAL ANIMATION ---
const modalVariants = {
  hidden: { opacity: 0, scale: 0.95, y: 20 },
  visible: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: 20 }
};

// Helper to update map center
function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 14);
  }, [center, map]);
  return null;
}

export function DriverDashboard(props: any) {
  const { setCurrentScreen, currentLocation, notifications = [], setCurrentRide, currentRide } = useAppStore();
  
  const [isOnline, setIsOnline] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [isDark, setIsDark] = useState(true);
  const [showChatsModal, setShowChatsModal] = useState(false);

  const unreadCount = Array.isArray(notifications) ? notifications.filter((n: any) => !n.read).length : 0;

  const [driverData, setDriverData] = useState({
    name: 'Driver', 
    rating: 5.0,
    totalRides: 0,
    earnings: 0,
    acceptanceRate: 95
  });

  // 1. INITIALIZATION
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    const timer = setTimeout(() => setMapReady(true), 500);
    return () => clearTimeout(timer);
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  // 2. SYNC DATA
  useEffect(() => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    const userRef = doc(db, 'users', userId);
    const unsubscribe = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setDriverData({
          name: data.name || 'Driver',
          rating: data.rating || 5.0,
          totalRides: data.totalRides || 0,
          earnings: data.walletBalance || 0,
          acceptanceRate: 95
        });
        if (data.isOnline !== undefined) setIsOnline(data.isOnline);
      }
    });
    return () => unsubscribe();
  }, []);

  // 3. BROADCAST LOCATION
  useEffect(() => {
    if (!auth.currentUser || !isOnline || !currentLocation) return;

    const updateLocationInDB = async () => {
      try {
        const userRef = doc(db, 'users', auth.currentUser!.uid);
        await updateDoc(userRef, {
          location: {
            lat: currentLocation.lat,
            lng: currentLocation.lng,
            heading: 0 
          },
          lastSeen: new Date()
        });
      } catch (error) {
        console.error("Error updating location", error);
      }
    };

    updateLocationInDB();
    const interval = setInterval(updateLocationInDB, 10000);
    return () => clearInterval(interval);
  }, [isOnline, currentLocation]);

  // 4. LISTEN FOR REQUESTS
  useEffect(() => {
    if (!isOnline) return;
    const q = query(collection(db, 'rides'), where('status', '==', 'pending'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === "added") {
          toast.info('New ride request available!', {
            action: { label: 'View', onClick: () => setCurrentScreen('driver-requests') }
          });
        }
      });
    });
    return () => unsubscribe();
  }, [isOnline, setCurrentScreen]);

  // 5. REAL-TIME ACTIVE RIDE TRACKING (Handles Cancellation)
  useEffect(() => {
    if (!currentRide?.id) return;

    const unsubscribe = onSnapshot(doc(db, 'rides', currentRide.id), (docSnap) => {
      // Scenario A: The Ride Document exists
      if (docSnap.exists()) {
        const updatedRide = docSnap.data();
        
        // If status changed to cancelled, update local store immediately
        if (updatedRide.status === 'cancelled' && currentRide.status !== 'cancelled') {
           // @ts-ignore
           setCurrentRide({ ...currentRide, status: 'cancelled' });
           toast.error("Passenger cancelled the ride");
        }
      } 
      // Scenario B: The Ride Document was deleted (also implies cancellation)
      else {
        if (currentRide.status !== 'cancelled') {
           // @ts-ignore
           setCurrentRide({ ...currentRide, status: 'cancelled' });
           toast.error("Ride request was removed");
        }
      }
    });
    return () => unsubscribe();
  }, [currentRide, setCurrentRide]);

  // --- DERIVE RECENT CHATS FROM NOTIFICATIONS ---
  const recentChats = useMemo(() => {
    const chatsMap = new Map();
    
    const sortedNotifs = [...notifications].sort((a, b) => {
      const timeA = a.createdAt?.seconds || 0;
      const timeB = b.createdAt?.seconds || 0;
      return timeB - timeA;
    });

    sortedNotifs.forEach((n: any) => {
      if ((n.type === 'chat' || n.type === 'offer') && n.rideId) {
        if (!chatsMap.has(n.rideId)) {
          chatsMap.set(n.rideId, {
            rideId: n.rideId,
            passengerId: n.senderId || 'unknown',
            passengerName: n.senderName || n.title || 'Passenger',
            lastMessage: n.text || n.message || (n.type === 'offer' ? `Offer: PKR ${n.offerAmount}` : 'New message'),
            isUnread: !n.read,
            timestamp: n.createdAt || n.timestamp
          });
        }
      }
    });
    
    return Array.from(chatsMap.values());
  }, [notifications]);

  const openChatThread = (chat: any) => {
    const chatContext = {
        id: chat.rideId,
        driverId: auth.currentUser?.uid,
        driverName: driverData.name,
        passengerId: chat.passengerId,
        passengerName: chat.passengerName,
        status: 'chat_only' 
    };

    setShowChatsModal(false);
    // @ts-ignore
    setCurrentRide(chatContext);
    setCurrentScreen('chat-screen');
  };

  // 6. TOGGLE STATUS
  const toggleOnlineStatus = async () => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;
    const newStatus = !isOnline;
    setIsOnline(newStatus); 
    try {
      await updateDoc(doc(db, 'users', userId), { isOnline: newStatus });
      toast.success(newStatus ? 'You are ONLINE' : 'You are OFFLINE');
    } catch (error) {
      toast.error("Connection failed");
      setIsOnline(!newStatus); 
    }
  };

  const defaultPosition: [number, number] = currentLocation 
    ? [currentLocation.lat, currentLocation.lng]
    : [31.5204, 74.3587];

  const formatPKR = (amount: number) => {
    return new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 }).format(amount);
  };

  const dismissCancelledRide = () => {
    setCurrentRide(null);
  };

  return (
    <motion.div
      {...props}
      className="h-full w-full flex flex-col bg-background text-foreground relative"
    >
      {/* HEADER */}
      <div className="flex items-center justify-between p-4 bg-background/95 backdrop-blur-sm sticky top-0 z-20 border-b border-border">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCurrentScreen('profile')}
            className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center border border-border shadow-sm"
          >
            <span className="text-sm font-bold">
              {driverData.name.charAt(0).toUpperCase()}
            </span>
          </button>
          <div>
            <p className="text-xs text-muted-foreground">Welcome back</p>
            <h1 className="font-bold text-sm">{driverData.name}</h1>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            onClick={toggleTheme}
            className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center border border-border shadow-sm"
          >
            {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
          </button>

          <button 
            onClick={() => setShowChatsModal(true)} 
            className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center border border-border shadow-sm relative"
          >
            <MessageCircle className="w-5 h-5 text-foreground" />
            {recentChats.some(c => c.isUnread) && (
              <span className="absolute top-0 right-0 w-3 h-3 bg-blue-500 rounded-full border-2 border-background" />
            )}
          </button>
          
          <button 
            onClick={() => setCurrentScreen('notifications')}
            className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center border border-border relative shadow-sm"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-full border-2 border-background" />
            )}
          </button>
        </div>
      </div>

      {/* SCROLLABLE CONTENT */}
      <div className="flex-1 overflow-y-auto hide-scrollbar">
        
        {/* MAP SECTION */}
        <div className="px-4 mt-4">
          <div className="h-48 rounded-2xl overflow-hidden relative border border-border z-0 shadow-sm">
            {mapReady && (
              <MapContainer
                center={defaultPosition}
                zoom={14}
                style={{ height: '100%', width: '100%' }}
                zoomControl={false}
                attributionControl={false}
              >
                <TileLayer url={isDark ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"} />
                <MapUpdater center={defaultPosition} />
                <Marker position={defaultPosition} icon={carIcon} />
              </MapContainer>
            )}
          </div>
        </div>

        {/* ONLINE BUTTON */}
        <div className="px-4 mt-4">
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={toggleOnlineStatus}
            className={`w-full h-14 rounded-xl flex items-center justify-center gap-3 font-bold uppercase tracking-wide transition-all ${
              isOnline
                ? 'bg-green-500 text-black shadow-lg shadow-green-500/20'
                : 'bg-secondary text-muted-foreground border border-border'
            }`}
          >
            <Power className={`w-5 h-5 ${isOnline ? 'animate-pulse' : ''}`} />
            {isOnline ? 'ONLINE - Accepting Rides' : 'OFFLINE - Go Online'}
          </motion.button>
        </div>

        {/* ACTIVE RIDE CARD - HANDLES ACTIVE & CANCELLED STATES */}
        <AnimatePresence>
          {currentRide && ['accepted', 'arrived', 'in_progress', 'cancelled'].includes((currentRide as any).status) && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={`mx-4 mt-6 border-2 rounded-[2rem] p-5 shadow-sm relative overflow-hidden group transition-colors ${
                (currentRide as any).status === 'cancelled' 
                  ? 'bg-red-500/10 border-red-500/20' 
                  : 'bg-blue-500/10 border-blue-500/20'
              }`}
            >
              {(currentRide as any).status !== 'cancelled' && (
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:rotate-12 transition-transform">
                  <Navigation className="w-16 h-16 text-blue-500" />
                </div>
              )}
              
              <div className="flex justify-between items-center relative z-10">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 mb-1">
                    {(currentRide as any).status === 'cancelled' ? (
                      <>
                        <AlertTriangle className="w-3 h-3 text-red-500" />
                        <span className="text-[10px] font-black uppercase text-red-500 tracking-widest">
                          Ride Cancelled
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="relative flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-500"></span>
                        </div>
                        <span className="text-[10px] font-black uppercase text-blue-500 tracking-widest">
                          Active Assignment
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="font-bold text-lg text-foreground truncate max-w-[180px]">
                    {(currentRide as any).passengerName || 'Passenger'}
                  </h3>
                  <p className="text-xs text-muted-foreground">To: {(currentRide as any).dropoff?.address?.split(',')[0] || 'Destination'}</p>
                </div>
                
                {(currentRide as any).status === 'cancelled' ? (
                  <button 
                    onClick={dismissCancelledRide}
                    className="h-12 px-5 rounded-2xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-red-500/30 active:scale-90 transition-all flex items-center gap-2"
                  >
                    <X className="w-4 h-4" /> Dismiss
                  </button>
                ) : (
                  <button 
                    onClick={() => setCurrentScreen('active-ride')}
                    className="w-12 h-12 rounded-2xl bg-blue-500 text-white flex items-center justify-center shadow-lg shadow-blue-500/30 active:scale-90 transition-all"
                  >
                    <ArrowRight className="w-6 h-6" />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* EARNINGS SUMMARY (PKR) */}
        <div className="px-4 mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">Today's Earnings</h2>
            <button 
              onClick={() => setCurrentScreen('wallet')}
              className="text-green-500 text-sm flex items-center gap-1 font-medium"
            >
              Details <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card rounded-2xl p-5 border border-border shadow-sm"
          >
            <div className="flex items-baseline gap-1 mb-4">
              <span className="text-3xl font-bold text-green-500">{formatPKR(driverData.earnings)}</span>
              <span className="text-muted-foreground text-sm">/ {driverData.totalRides} trips</span>
            </div>
            
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center">
                <p className="text-sm font-bold text-foreground">{formatPKR(driverData.earnings * 0.8)}</p>
                <p className="text-[10px] text-muted-foreground uppercase">This Week</p>
              </div>
              <div className="text-center border-x border-border">
                <p className="text-sm font-bold text-foreground">{formatPKR(driverData.earnings * 3)}</p>
                <p className="text-[10px] text-muted-foreground uppercase">This Month</p>
              </div>
              <div className="text-center">
                <p className="text-sm font-bold text-foreground">4.5h</p>
                <p className="text-[10px] text-muted-foreground uppercase">Online</p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* STATS */}
        <div className="px-4 mt-6">
          <h2 className="text-lg font-bold mb-3">Performance</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-card rounded-2xl p-4 border border-border shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                <span className="text-muted-foreground text-xs font-bold uppercase">Rating</span>
              </div>
              <p className="text-2xl font-bold">{driverData.rating}</p>
              <p className="text-xs text-muted-foreground">Out of 5</p>
            </div>
            <div className="bg-card rounded-2xl p-4 border border-border shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="w-5 h-5 text-green-500" />
                <span className="text-muted-foreground text-xs font-bold uppercase">Acceptance</span>
              </div>
              <p className="text-2xl font-bold">{driverData.acceptanceRate}%</p>
              <p className="text-xs text-muted-foreground">Last 7 days</p>
            </div>
          </div>
        </div>

        {/* QUICK ACTIONS */}
        <div className="px-4 mt-6 pb-24">
          <h2 className="text-lg font-bold mb-3">Quick Actions</h2>
          <div className="space-y-2">
            <button
              onClick={() => setCurrentScreen('driver-requests')}
              className="w-full bg-card rounded-xl p-4 flex items-center gap-4 border border-border hover:bg-secondary transition-colors shadow-sm"
            >
              <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center text-green-500">
                <Car className="w-6 h-6" />
              </div>
              <div className="flex-1 text-left">
                <p className="font-bold text-sm">Ride Requests</p>
                <p className="text-xs text-muted-foreground">View available rides</p>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>

            <button
              onClick={() => setCurrentScreen('ride-history')}
              className="w-full bg-card rounded-xl p-4 flex items-center gap-4 border border-border hover:bg-secondary transition-colors shadow-sm"
            >
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500">
                <Calendar className="w-6 h-6" />
              </div>
              <div className="flex-1 text-left">
                <p className="font-bold text-sm">Trip History</p>
                <p className="text-xs text-muted-foreground">View past trips</p>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>

            <button
              onClick={() => setCurrentScreen('wallet')}
              className="w-full bg-card rounded-xl p-4 flex items-center gap-4 border border-border hover:bg-secondary transition-colors shadow-sm"
            >
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-500">
                <DollarSign className="w-6 h-6" />
              </div>
              <div className="flex-1 text-left">
                <p className="font-bold text-sm">Earnings</p>
                <p className="text-xs text-muted-foreground">View detailed earnings</p>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>
        </div>

      </div>

      {/* --- RECENT CHATS MODAL --- */}
      <AnimatePresence>
        {showChatsModal && (
          <div className="fixed inset-0 z-[5000] flex items-end sm:items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowChatsModal(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.div variants={modalVariants} initial="hidden" animate="visible" exit="exit" className="bg-card w-full max-w-md rounded-3xl border border-border shadow-2xl relative overflow-hidden flex flex-col max-h-[75vh]">
              <div className="p-6 border-b border-border bg-card">
                <div className="flex justify-between items-center mb-1">
                  <h2 className="text-xl font-black text-foreground">Messages</h2>
                  <button onClick={() => setShowChatsModal(false)} className="p-2 bg-secondary rounded-full hover:bg-secondary/80"><X className="w-5 h-5" /></button>
                </div>
                <p className="text-sm text-muted-foreground">Your recent conversations</p>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
                {recentChats.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-40 text-muted-foreground opacity-50 space-y-4">
                    <MessageCircle className="w-10 h-10" />
                    <p className="font-bold uppercase tracking-widest text-xs">No Recent Chats</p>
                  </div>
                ) : (
                  recentChats.map((chat: any) => (
                    <motion.button
                      key={chat.rideId}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => openChatThread(chat)}
                      className="w-full text-left p-4 rounded-[1.5rem] border border-border bg-card hover:bg-secondary/50 transition-all flex items-center gap-4 group shadow-sm active:scale-95"
                    >
                      <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center border border-border">
                        <User className="w-6 h-6 text-muted-foreground group-hover:text-blue-500 transition-colors" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <h3 className={`font-bold text-sm truncate ${chat.isUnread ? 'text-foreground' : 'text-foreground'}`}>
                            {chat.passengerName}
                          </h3>
                          {chat.isUnread && <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />}
                        </div>
                        <p className={`text-xs truncate ${chat.isUnread ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                          {chat.lastMessage}
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-muted-foreground opacity-50 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                    </motion.button>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </motion.div>
  );
}