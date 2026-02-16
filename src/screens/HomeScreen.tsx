import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  MapPin, Clock, Car, Package, 
  Bell, Moon, Sun, Loader2, X, ArrowRight, MessageCircle, ListFilter,
  User, AlertCircle, AlertTriangle, CheckCircle2 // <-- Added CheckCircle2 back here
} from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import { Icon } from 'leaflet';
import { toast } from 'sonner';
import 'leaflet/dist/leaflet.css';

// Firebase Imports
import { db, auth } from '@/lib/firebase';
import { 
  collection, query, orderBy, limit, onSnapshot, where, doc, setDoc, deleteDoc, serverTimestamp 
} from 'firebase/firestore';

// --- CUSTOM ASSET CONFIGURATION ---
const locationIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/684/684908.png',
  iconSize: [32, 32],
  iconAnchor: [16, 32]
});

const CANCEL_REASONS = [
  "Taking too long to find driver",
  "Changed my mind",
  "Booked by mistake",
  "Found alternative transport",
  "Price is too high",
  "Other"
];

// --- MODAL ANIMATION ---
const modalVariants = {
  hidden: { opacity: 0, scale: 0.95, y: 20 },
  visible: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: 20 }
};

// --- SUB-COMPONENTS ---
function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 13);
  }, [center, map]);
  return null;
}

export function HomeScreen(props: any) {
  const { user, setCurrentScreen, currentLocation, notifications = [], setCurrentRide, cancelRide } = useAppStore(); 
  
  const [greeting, setGreeting] = useState('');
  const [recentLocations, setRecentLocations] = useState<any[]>([]);
  const [activeRide, setActiveRide] = useState<any>(null); 
  const [hasPending, setHasPending] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [isDark, setIsDark] = useState(true);
  
  // Cancellation State
  const [isCancelling, setIsCancelling] = useState(false); 
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string | null>(null);

  // Recent Chats State
  const [showChatsModal, setShowChatsModal] = useState(false);

  const unreadCount = Array.isArray(notifications) ? notifications.filter((n: any) => !n.read).length : 0;

  // 1. INITIALIZATION
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good morning');
    else if (hour < 18) setGreeting('Good afternoon');
    else setGreeting('Good evening');

    const timer = setTimeout(() => setMapReady(true), 500);
    return () => clearTimeout(timer);
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  // 2. DATABASE LISTENERS
  useEffect(() => {
    if (!auth.currentUser) return;
    const currentUserId = auth.currentUser.uid;

    // Check for Pending requests (Searching for driver)
    const qPending = query(
      collection(db, 'rides'),
      where('passengerId', '==', currentUserId),
      where('status', '==', 'pending')
    );

    const unsubPending = onSnapshot(qPending, (snapshot) => {
      setHasPending(!snapshot.empty);
    });

    // Check for Active Ride (Accepted, Arrived, In Progress)
    const qActive = query(
      collection(db, 'rides'),
      where('passengerId', '==', currentUserId),
      where('status', 'in', ['pending', 'accepted', 'arrived', 'in_progress', 'cancelled']),
      orderBy('createdAt', 'desc'),
      limit(1)
    );

    const unsubActive = onSnapshot(qActive, (snapshot) => {
      if (!snapshot.empty) {
        // FIX: Cast as 'any' to avoid TypeScript errors accessing status/cancelledBy
        const rideData = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as any;
        
        // Handle Driver Cancellation Logic
        if (rideData.status === 'cancelled' && rideData.cancelledBy !== currentUserId) {
           // If the driver cancelled it, we still show the card but update status
           setActiveRide(rideData);
        } else if (rideData.status !== 'cancelled') {
           setActiveRide(rideData);
           // @ts-ignore
           setCurrentRide(rideData);
        }
      } else {
        setActiveRide(null);
      }
    });

    return () => { unsubPending(); unsubActive(); };
  }, [setCurrentRide]);

  // 3. FETCH RECENT LOCATIONS
  useEffect(() => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    const q = query(
      collection(db, `users/${userId}/recentLocations`),
      orderBy('timestamp', 'desc'),
      limit(3)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const locations = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRecentLocations(locations);
    });

    return () => unsubscribe();
  }, []);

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
            partnerId: n.senderId,
            partnerName: n.senderName || n.title || 'Driver', 
            lastMessage: n.text || n.message || (n.type === 'offer' ? `Offer: PKR ${n.offerAmount}` : 'New message'),
            isUnread: !n.read,
            timestamp: n.createdAt
          });
        }
      }
    });
    
    return Array.from(chatsMap.values());
  }, [notifications]);

  // 4. HANDLERS
  const openCancelModal = () => {
    setSelectedReason(null);
    setShowCancelModal(true);
  };

  const confirmCancellation = async () => {
    if (!activeRide?.id || !selectedReason) return;
    setIsCancelling(true);
    const toastId = toast.loading('Cancelling request...');

    try {
      const archiveRef = doc(db, 'cancelled_rides', activeRide.id);
      await setDoc(archiveRef, {
        ...activeRide,
        status: 'cancelled',
        cancelledBy: auth.currentUser?.uid,
        cancelledAt: serverTimestamp(),
        cancellationReason: selectedReason
      });

      await deleteDoc(doc(db, 'rides', activeRide.id));
      cancelRide(activeRide.id, selectedReason);
      
      toast.success("Request cancelled", { id: toastId });
      setActiveRide(null);
      setShowCancelModal(false);
    } catch (error: any) {
      toast.error("Failed to cancel.", { id: toastId });
    } finally {
      setIsCancelling(false);
    }
  };

  const dismissCancelledRide = () => {
    setActiveRide(null);
    // @ts-ignore
    setCurrentRide(null);
  };

  const openChatThread = (chat: any) => {
    const chatContext = {
        id: chat.rideId,
        driverId: chat.partnerId,
        driverName: chat.partnerName,
        passengerId: auth.currentUser?.uid,
        status: 'chat_only'
    };

    setShowChatsModal(false);
    // @ts-ignore
    setCurrentRide(chatContext);
    setCurrentScreen('chat-screen');
  };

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
      
      {/* HEADER */}
      <div className="flex items-center justify-between p-6 bg-background/95 backdrop-blur-sm sticky top-0 z-20 border-b border-border shrink-0">
        <div className="space-y-0.5">
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{greeting}</p>
          <h1 className="text-2xl font-black tracking-tighter">{user?.name || 'Guest'}</h1>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentScreen('pending-requests')}
            className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all duration-500 relative border active:scale-95 ${
              hasPending ? 'bg-yellow-500/20 border-yellow-500 animate-pulse' : 'bg-secondary border-border shadow-sm hover:bg-secondary/80'
            }`}
          >
            <ListFilter className={`w-5 h-5 ${hasPending ? 'text-yellow-500' : 'text-foreground'}`} />
          </button>

          <button 
            onClick={toggleTheme} 
            className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border shadow-sm active:scale-95 hover:bg-secondary/80 transition-all"
          >
            {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
          </button>

          <button 
            onClick={() => setShowChatsModal(true)} 
            className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border shadow-sm relative active:scale-95 hover:bg-secondary/80 transition-all"
          >
            <MessageCircle className="w-5 h-5 text-foreground" />
            {recentChats.some(c => c.isUnread) && (
              <span className="absolute top-0 right-0 w-3 h-3 bg-blue-500 rounded-full border-2 border-background shadow-[0_0_8px_rgba(59,130,246,0.6)]" />
            )}
          </button>
          
          <button 
            onClick={() => setCurrentScreen('notifications')} 
            className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border relative shadow-sm active:scale-95 hover:bg-secondary/80 transition-all"
          >
            <Bell className="w-5 h-5 text-foreground" />
            {unreadCount > 0 && (
              <span className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-full border-2 border-background" />
            )}
          </button>

          <button 
            onClick={() => setCurrentScreen('profile')} 
            className="w-10 h-10 rounded-2xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center text-white font-black shadow-lg shadow-green-500/20 active:scale-95 transition-all"
          >
            {user?.name?.charAt(0).toUpperCase() || 'U'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pt-4 pb-24 space-y-6 custom-scrollbar">
        
        {/* ACTIVE RIDE CARD */}
        <AnimatePresence>
          {activeRide && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }} 
              animate={{ opacity: 1, y: 0 }} 
              exit={{ opacity: 0, height: 0 }} 
              className={`border-2 rounded-[2rem] p-6 relative overflow-hidden shadow-sm transition-colors ${
                activeRide.status === 'cancelled'
                  ? 'bg-red-500/10 border-red-500/20'
                  : 'bg-gradient-to-br from-green-500/10 to-green-600/5 border-green-500/30'
              }`}
            >
              {/* Header Section */}
              <div className="flex justify-between items-start mb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 mb-1.5">
                    {activeRide.status === 'cancelled' ? (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                        <span className="text-[10px] font-black text-red-500 uppercase tracking-widest">
                          Cancelled
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="relative flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                        </div>
                        <span className="text-[10px] font-black text-green-500 uppercase tracking-widest">
                          {activeRide.status === 'pending' ? 'Searching...' : 'Ride Active'}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="font-black text-xl tracking-tight text-foreground truncate max-w-[200px]">
                    To {activeRide.dropoff?.address?.split(',')[0] || 'Destination'}
                  </h3>
                </div>

                {/* Right Side Status/Action */}
                {activeRide.status === 'pending' ? (
                  <button 
                    onClick={openCancelModal} 
                    className="px-4 py-2 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white text-[10px] font-black uppercase tracking-widest rounded-xl border border-red-500/20 transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                  >
                    <X className="w-3.5 h-3.5" /> Cancel
                  </button>
                ) : activeRide.status === 'cancelled' ? (
                  <button 
                    onClick={dismissCancelledRide}
                    className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-lg shadow-red-500/20 transition-all flex items-center gap-1.5 active:scale-95"
                  >
                    <X className="w-3.5 h-3.5" /> Dismiss
                  </button>
                ) : (
                  <div className="text-right">
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Driver Assigned</p>
                    <p className="font-black text-sm uppercase tracking-tight text-foreground mt-0.5">{activeRide.driverName}</p>
                  </div>
                )}
              </div>
              
              {/* Location Info */}
              <div className="flex items-center gap-3 mb-5 text-sm text-muted-foreground">
                <div className={`w-2 h-2 rounded-full ring-4 ring-card shrink-0 ${activeRide.status === 'cancelled' ? 'bg-red-500' : 'bg-green-500'}`} />
                <p className="truncate font-bold text-xs">{activeRide.pickup?.address}</p>
              </div>

              {/* Footer Actions */}
              {activeRide.status === 'pending' ? (
                <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden shadow-inner">
                  <motion.div initial={{ x: '-100%' }} animate={{ x: '100%' }} transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }} className="w-1/2 h-full bg-green-500" />
                </div>
              ) : activeRide.status !== 'cancelled' && (
                <div className="flex gap-3">
                  <button 
                    onClick={() => setCurrentScreen('chat-screen')} 
                    className="flex-1 py-3.5 bg-secondary hover:bg-secondary/80 text-foreground font-black uppercase tracking-widest text-[10px] rounded-2xl flex items-center justify-center gap-2 border border-border shadow-sm transition-all active:scale-95"
                  >
                    <MessageCircle className="w-4 h-4" /> Chat
                  </button>
                  <button 
                    onClick={() => setCurrentScreen('active-ride')} 
                    className="flex-[2] py-3.5 bg-green-500 hover:bg-green-600 text-black font-black uppercase tracking-widest text-[10px] rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-green-500/20 transition-all active:scale-95"
                  >
                    Track Ride <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* MAP PREVIEW */}
        <div className="h-48 rounded-[2rem] overflow-hidden relative border-2 border-border shadow-sm shrink-0 z-0">
          {mapReady ? (
            <MapContainer center={defaultPosition} zoom={13} style={{ height: '100%', width: '100%' }} zoomControl={false} attributionControl={false}>
              <TileLayer url={tileLayerUrl} />
              <MapUpdater center={defaultPosition} />
              <Marker position={defaultPosition} icon={locationIcon} />
            </MapContainer>
          ) : (
            <div className="h-full w-full bg-secondary flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>
          )}
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-background/20 to-transparent z-[400]" />
        </div>

        {/* QUICK ACTIONS */}
        <div className="grid grid-cols-2 gap-4 relative z-10">
          <motion.button 
            whileHover={{ scale: 1.02 }} 
            whileTap={{ scale: 0.98 }} 
            onClick={() => setCurrentScreen('book-ride')} 
            className="bg-card border border-border rounded-[2rem] p-5 text-left hover:border-green-500/50 hover:bg-secondary/30 shadow-sm transition-all group"
          >
            <div className="w-14 h-14 rounded-2xl bg-green-500/10 text-green-500 flex items-center justify-center mb-4 group-hover:bg-green-500 group-hover:text-black transition-colors">
              <Car className="w-7 h-7" />
            </div>
            <h3 className="font-black uppercase tracking-tight text-foreground">Book a Ride</h3>
            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mt-1">Ready in minutes</p>
          </motion.button>
          
          <motion.button 
            whileHover={{ scale: 1.02 }} 
            whileTap={{ scale: 0.98 }} 
            onClick={() => setCurrentScreen('delivery')} 
            className="bg-card border border-border rounded-[2rem] p-5 text-left hover:border-blue-500/50 hover:bg-secondary/30 shadow-sm transition-all group"
          >
            <div className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center mb-4 group-hover:bg-blue-500 group-hover:text-white transition-colors">
              <Package className="w-7 h-7" />
            </div>
            <h3 className="font-black uppercase tracking-tight text-foreground">Delivery</h3>
            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mt-1">Send packages fast</p>
          </motion.button>
        </div>

        {/* RECENT LOCATIONS */}
        <div className="space-y-4">
          <h2 className="text-xs font-black uppercase tracking-widest px-1 text-muted-foreground">Recent Locations</h2>
          <div className="space-y-3">
            {recentLocations.length > 0 ? recentLocations.map((location, index) => (
              <motion.button 
                key={location.id || index} 
                initial={{ opacity: 0, y: 10 }} 
                animate={{ opacity: 1, y: 0 }} 
                transition={{ delay: index * 0.1 }} 
                onClick={() => setCurrentScreen('book-ride')} 
                className="w-full bg-card border border-border rounded-[1.5rem] p-4 flex items-center gap-4 hover:bg-secondary/80 transition-colors shadow-sm active:scale-[0.98]"
              >
                <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5 text-muted-foreground" />
                </div>
                <div className="flex-1 text-left min-w-0">
                  <p className="font-bold text-sm text-foreground truncate">{location.name}</p>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest truncate mt-0.5">{location.address}</p>
                </div>
              </motion.button>
            )) : (
              <div className="text-center p-8 bg-card rounded-[2rem] border border-dashed border-border opacity-60">
                <MapPin className="w-8 h-8 mx-auto mb-3 text-muted-foreground" />
                <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">No recent places discovered</p>
              </div>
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
            className="fixed inset-0 z-[5000] flex items-end sm:items-center justify-center p-4 bg-black/80 backdrop-blur-md" 
            onClick={() => setShowCancelModal(false)}
          >
            <motion.div 
              variants={modalVariants} 
              initial="hidden" 
              animate="visible" 
              exit="exit" 
              className="w-full max-w-[480px] bg-card border-t-2 border-border p-8 rounded-t-[3rem] sm:rounded-[3rem] shadow-2xl flex flex-col" 
              onClick={e => e.stopPropagation()}
            >
              <div className="w-12 h-1.5 bg-secondary rounded-full mx-auto mb-8" />
              
              <div className="flex items-center gap-4 mb-8">
                <div className="w-12 h-12 rounded-2xl bg-red-500/10 flex items-center justify-center border border-red-500/20 shadow-inner shrink-0">
                  <AlertCircle className="w-6 h-6 text-red-500" />
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase tracking-tighter">Cancel Request?</h3>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-black mt-1">Please tell us why</p>
                </div>
              </div>

              <div className="space-y-3 mb-8 max-h-[40vh] overflow-y-auto custom-scrollbar pr-2">
                {CANCEL_REASONS.map((reason) => (
                  <button 
                    key={reason} 
                    onClick={() => setSelectedReason(reason)} 
                    className={`w-full text-left p-5 rounded-2xl border text-sm font-bold uppercase tracking-tight transition-all flex items-center justify-between group ${
                      selectedReason === reason ? 'border-red-500 bg-red-500/10 text-red-500' : 'border-border bg-secondary/30 hover:bg-secondary/80 text-foreground'
                    }`}
                  >
                    <span>{reason}</span>
                    {selectedReason === reason && <CheckCircle2 className="w-5 h-5 text-red-500" />}
                  </button>
                ))}
              </div>

              <div className="flex gap-3 mt-auto">
                <button 
                  onClick={() => setShowCancelModal(false)}
                  className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest text-xs bg-secondary border-transparent hover:bg-secondary/80 text-foreground transition-all active:scale-95"
                >
                  Keep Ride
                </button>
                <button 
                  onClick={confirmCancellation} 
                  disabled={!selectedReason || isCancelling} 
                  className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest text-xs bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 shadow-lg shadow-red-500/20 flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  {isCancelling ? <><Loader2 className="w-5 h-5 animate-spin" /> Cancelling</> : "Confirm"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- RECENT CHATS MODAL --- */}
      <AnimatePresence>
        {showChatsModal && (
          <div className="fixed inset-0 z-[5000] flex items-end sm:items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowChatsModal(false)} className="absolute inset-0 bg-black/80 backdrop-blur-md" />
            <motion.div variants={modalVariants} initial="hidden" animate="visible" exit="exit" className="bg-card w-full max-w-md rounded-[3rem] border border-border shadow-2xl relative overflow-hidden flex flex-col max-h-[75vh]">
              <div className="p-6 border-b border-border bg-card">
                <div className="flex justify-between items-center mb-2">
                  <h2 className="text-2xl font-black text-foreground tracking-tighter uppercase italic">Messages</h2>
                  <button onClick={() => setShowChatsModal(false)} className="p-2 bg-secondary rounded-full hover:bg-secondary/80 transition-all active:scale-95"><X className="w-5 h-5" /></button>
                </div>
                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Ongoing Negotiations</p>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-3 custom-scrollbar">
                {recentChats.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-48 opacity-30 text-muted-foreground">
                    <MessageCircle className="w-12 h-12 mb-4" />
                    <p className="font-black uppercase tracking-widest text-[10px]">Inbox Empty</p>
                  </div>
                ) : (
                  recentChats.map((chat: any) => (
                    <motion.button 
                      key={chat.rideId} 
                      initial={{ opacity: 0, y: 10 }} 
                      animate={{ opacity: 1, y: 0 }} 
                      onClick={() => openChatThread(chat)} 
                      className="w-full text-left p-5 rounded-[2rem] border border-border bg-secondary/30 hover:bg-secondary/80 transition-all flex items-center gap-4 group shadow-sm active:scale-[0.98]"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-card border border-border flex items-center justify-center shadow-inner shrink-0"><User className="w-7 h-7 text-muted-foreground group-hover:text-green-500 transition-colors" /></div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <h3 className="font-black text-sm truncate text-foreground uppercase tracking-tight">{chat.partnerName}</h3>
                          {chat.isUnread && <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0 shadow-[0_0_10px_rgba(59,130,246,0.8)]" />}
                        </div>
                        <p className={`text-xs truncate ${chat.isUnread ? 'text-foreground font-bold' : 'text-muted-foreground'}`}>{chat.lastMessage}</p>
                      </div>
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