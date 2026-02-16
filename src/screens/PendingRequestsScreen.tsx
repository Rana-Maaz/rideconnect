import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, Clock, CreditCard, Loader2, 
  AlertCircle, RefreshCw, Trash2, ShieldCheck,
  Calendar, Info, CheckCircle2, Moon, Sun // Removed MapPin, X, Navigation
} from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';

// Firebase Imports
import { db, auth } from '@/lib/firebase';
import { 
  collection, query, where, onSnapshot, orderBy, 
  doc, setDoc, deleteDoc, serverTimestamp, limit 
} from 'firebase/firestore';

// --- ANIMATION VARIANTS ---
const containerVariants = {
  hidden: { opacity: 0 },
  visible: { 
    opacity: 1, 
    transition: { staggerChildren: 0.1 } 
  }
};

const itemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: { y: 0, opacity: 1 },
  exit: { scale: 0.9, opacity: 0 }
};

const CANCEL_REASONS = [
  "Taking too long to find driver",
  "Changed my mind",
  "Booked by mistake",
  "Found alternative transport",
  "Price is too high",
  "Other"
];

export function PendingRequestsScreen(props: any) {
  const { setCurrentScreen, cancelRide, user } = useAppStore();

  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isDark, setIsDark] = useState(true);

  // Cancellation State
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [rideToCancel, setRideToCancel] = useState<any>(null);
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  // 1. THEME & DATA SYNC
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));

    if (!auth.currentUser) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const q = query(
      collection(db, 'rides'),
      where('passengerId', '==', auth.currentUser.uid),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc'),
      limit(10)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const pendingData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        formattedDate: doc.data().createdAt?.toDate().toLocaleString() || 'Just now'
      }));
      
      setRequests(pendingData);
      setLoading(false);
      setError(null);
    }, (err: any) => {
      console.error("Firestore Error:", err);
      setLoading(false);
      if (err.code === 'failed-precondition') {
        setError("Database Index Required. Please check Firebase Console.");
      } else {
        setError("Sync Failed. Check internet connection.");
      }
    });

    return () => unsubscribe();
  }, [retryCount]);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  // 2. MODAL HANDLERS
  const initiateCancel = (ride: any) => {
    setRideToCancel(ride);
    setSelectedReason(null);
    setShowCancelModal(true);
  };

  // 3. CANCEL LOGIC
  const confirmCancellation = async () => {
    if (!auth.currentUser || !rideToCancel || !selectedReason) return;
    
    setIsCancelling(true);
    const toastId = toast.loading('Cancelling...');

    try {
      const archiveRef = doc(db, 'cancelled_rides', rideToCancel.id);
      await setDoc(archiveRef, {
        ...rideToCancel,
        status: 'cancelled',
        cancelledBy: auth.currentUser.uid,
        userRole: user?.role || 'rider',
        cancelledAt: serverTimestamp(),
        cancellationReason: selectedReason
      });

      const liveRideRef = doc(db, 'rides', rideToCancel.id);
      await deleteDoc(liveRideRef);

      cancelRide(rideToCancel.id, selectedReason);
      toast.success('Ride cancelled', { id: toastId });
      setShowCancelModal(false);
      setRideToCancel(null);

    } catch (err) {
      toast.error('Failed to cancel. Check connection.', { id: toastId });
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full bg-background/95 backdrop-blur-xl flex items-center justify-center p-4 z-[99] overflow-hidden"
    >
      <div className="w-full max-w-[480px] h-full max-h-[85vh] bg-card text-card-foreground rounded-[2.5rem] flex flex-col relative overflow-hidden border-2 border-green-500/30 shadow-[0_0_50px_-10px_rgba(34,197,94,0.3)]">
        
        {/* HEADER */}
        <div className="flex items-center justify-between p-5 bg-card/95 border-b border-border shrink-0 z-30">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setCurrentScreen('home')} 
              className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all"
            >
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <div>
              <h1 className="text-lg font-black tracking-tighter uppercase">Pending</h1>
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse" />
                <p className="text-[10px] font-bold text-yellow-500 uppercase tracking-widest">Live Updates</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button 
              onClick={toggleTheme}
              className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all"
            >
              {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
            </button>
            <button 
              onClick={() => setRetryCount(prev => prev + 1)}
              className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:rotate-180 transition-all duration-500"
            >
              <RefreshCw className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* CONTENT AREA */}
        <div className="flex-1 overflow-y-auto px-5 pb-8 custom-scrollbar pt-6 bg-secondary/5">
          
          {/* LOADER */}
          {loading && (
            <div className="flex flex-col items-center justify-center h-64 gap-4 opacity-50">
              <Loader2 className="w-10 h-10 animate-spin text-green-500" />
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Syncing Requests...</p>
            </div>
          )}

          {/* ERROR */}
          {!loading && error && (
            <div className="p-6 bg-red-500/10 border-2 border-red-500/20 rounded-[2rem] text-center space-y-3 mt-10">
              <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
              <h3 className="text-lg font-black uppercase text-red-500">Sync Error</h3>
              <p className="text-xs text-muted-foreground">{error}</p>
              <button onClick={() => window.location.reload()} className="px-6 py-3 bg-red-500 text-white font-bold rounded-xl text-xs uppercase tracking-widest hover:bg-red-600 transition-colors">
                Reload App
              </button>
            </div>
          )}

          {/* EMPTY STATE */}
          {!loading && !error && requests.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-4 opacity-50 pb-20">
              <div className="w-20 h-20 bg-secondary rounded-[2rem] flex items-center justify-center border-2 border-dashed border-border">
                <Clock className="w-8 h-8 text-muted-foreground" />
              </div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">No Pending Requests</p>
            </div>
          )}

          {/* REQUEST LIST */}
          {!loading && !error && requests.length > 0 && (
            <motion.div variants={containerVariants} initial="hidden" animate="visible" className="space-y-4 pb-20">
              <AnimatePresence mode="popLayout">
                {requests.map((ride) => (
                  <motion.div
                    key={ride.id}
                    variants={itemVariants}
                    layout
                    className="bg-card border border-green-500/20 rounded-[2rem] p-5 shadow-lg relative overflow-hidden"
                  >
                    {/* Status Badge */}
                    <div className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1 bg-yellow-500/10 border border-yellow-500/20 rounded-full">
                       <div className="w-1.5 h-1.5 bg-yellow-500 rounded-full animate-ping" />
                       <span className="text-[9px] font-black text-yellow-500 uppercase tracking-wider">Searching</span>
                    </div>

                    <div className="flex items-center gap-3 mb-6">
                      <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center shadow-inner">
                        <Clock className="w-5 h-5 text-green-500" />
                      </div>
                      <div>
                        <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">ID</p>
                        <p className="font-mono text-xs font-bold opacity-70">#{ride.id.slice(0,8).toUpperCase()}</p>
                      </div>
                    </div>

                    {/* Timeline */}
                    <div className="space-y-4 relative pl-3 border-l-2 border-border ml-1 mb-6">
                      <div className="relative">
                        <div className="absolute -left-[17px] top-1 w-2.5 h-2.5 rounded-full bg-green-500 ring-4 ring-card" />
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-wider mb-0.5">Pickup</p>
                        <p className="font-bold text-xs truncate leading-tight">{ride.pickup.address}</p>
                      </div>
                      <div className="relative">
                        <div className="absolute -left-[17px] top-1 w-2.5 h-2.5 rounded-full bg-red-500 ring-4 ring-card" />
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-wider mb-0.5">Dropoff</p>
                        <p className="font-bold text-xs truncate leading-tight">{ride.dropoff.address}</p>
                      </div>
                    </div>

                    {/* Info Grid */}
                    <div className="grid grid-cols-2 gap-2 mb-4">
                      <div className="p-3 bg-secondary/30 rounded-2xl border border-border">
                         <p className="text-[9px] font-black uppercase text-muted-foreground mb-1 flex items-center gap-1"><CreditCard className="w-3 h-3" /> Fare</p>
                         <p className="font-black text-sm">PKR {ride.fare || ride.price}</p>
                      </div>
                      <div className="p-3 bg-secondary/30 rounded-2xl border border-border">
                         <p className="text-[9px] font-black uppercase text-muted-foreground mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Date</p>
                         <p className="font-bold text-[10px] truncate">{ride.formattedDate}</p>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-2">
                      <button onClick={() => initiateCancel(ride)} className="flex-1 h-12 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-xl flex items-center justify-center gap-2 font-bold text-[10px] uppercase tracking-widest transition-all">
                        <Trash2 className="w-4 h-4" /> Cancel
                      </button>
                      <button onClick={() => toast.info("Drivers are being notified...")} className="w-12 h-12 bg-secondary rounded-xl flex items-center justify-center border border-border hover:bg-secondary/80">
                        <Info className="w-5 h-5 text-muted-foreground" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </div>

        {/* CANCEL MODAL OVERLAY */}
        <AnimatePresence>
          {showCancelModal && (
            <div className="absolute inset-0 z-[100] flex items-end justify-center p-2">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setShowCancelModal(false)} />
              <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="relative w-full bg-card rounded-[2.5rem] border-t-2 border-red-500/30 p-6 shadow-2xl flex flex-col max-h-[70vh]">
                <div className="w-12 h-1.5 bg-secondary rounded-full mx-auto mb-4" />
                <h2 className="text-xl font-black uppercase tracking-tighter mb-1 px-2">Cancel Ride?</h2>
                <p className="text-xs text-muted-foreground px-2 mb-4">Please select a reason for cancellation.</p>
                
                <div className="flex-1 overflow-y-auto space-y-2 mb-4 pr-1 custom-scrollbar">
                  {CANCEL_REASONS.map((reason) => (
                    <button
                      key={reason}
                      onClick={() => setSelectedReason(reason)}
                      className={`w-full p-4 rounded-2xl border text-left transition-all flex items-center justify-between ${
                        selectedReason === reason 
                          ? 'border-red-500 bg-red-500/10 text-red-500' 
                          : 'border-border bg-secondary/20 hover:bg-secondary/40'
                      }`}
                    >
                      <span className="text-xs font-bold uppercase tracking-wide">{reason}</span>
                      {selectedReason === reason && <CheckCircle2 className="w-4 h-4" />}
                    </button>
                  ))}
                </div>

                <button
                  onClick={confirmCancellation}
                  disabled={!selectedReason || isCancelling}
                  className="w-full h-14 bg-red-500 text-white font-black uppercase tracking-widest rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-red-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCancelling ? <Loader2 className="w-5 h-5 animate-spin" /> : "Confirm Cancel"}
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* FOOTER */}
        <div className="p-4 bg-card border-t border-border shrink-0">
           <div className="flex items-center gap-3 p-3 bg-blue-500/10 border border-blue-500/20 rounded-2xl">
              <ShieldCheck className="w-5 h-5 text-blue-500" />
              <p className="text-[9px] text-blue-400 font-medium leading-tight">Free cancellation on pending requests. No fees applied.</p>
           </div>
        </div>

      </div>
    </motion.div>
  );
}