import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, Car, Package, Calendar, Star, Filter, 
  Search, Download, Moon, Sun, Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';

// Firebase Imports
import { db, auth } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';

type RideType = 'ride' | 'delivery';
type RideStatus = 'completed' | 'cancelled' | 'in_progress' | 'accepted' | 'pending';

interface RideHistoryItem {
  id: string;
  type: RideType;
  date: Date;
  pickup: string;
  destination: string;
  fare: number;
  status: RideStatus;
  driverName: string;
  rating?: number;
  vehicleType?: string;
}

export function RideHistoryScreen(props: any) {
  const { setCurrentScreen, userRole } = useAppStore();
  const [activeTab, setActiveTab] = useState<'all' | 'rides' | 'delivery'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRide, setSelectedRide] = useState<RideHistoryItem | null>(null);
  
  const [rides, setRides] = useState<RideHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDark, setIsDark] = useState(true);

  // --- THEME INITIALIZATION ---
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  // --- FETCH RIDES FROM FIRESTORE ---
  useEffect(() => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    const isDriver = (userRole as string) === 'driver';
    const fieldToCheck = isDriver ? 'driverId' : 'passengerId';

    const ridesQuery = query(
      collection(db, 'rides'),
      where(fieldToCheck, '==', userId),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(ridesQuery, (snapshot) => {
      const fetchedRides = snapshot.docs.map(doc => {
        const data = doc.data();
        
        const otherPersonName = isDriver
          ? (data.passengerName || 'Passenger') 
          : (data.driverName || 'Driver');

        let dateObj = new Date();
        if (data.createdAt?.toDate) dateObj = data.createdAt.toDate();
        else if (data.createdAt === null) dateObj = new Date();

        return {
          id: doc.id,
          type: data.type || 'ride',
          date: dateObj,
          pickup: data.pickup?.address || 'Unknown Location',
          destination: data.dropoff?.address || data.destination?.address || 'Unknown Destination',
          fare: data.finalFare || data.fare || 0,
          status: data.status,
          driverName: otherPersonName, 
          rating: data.rating,
          vehicleType: data.vehicleType || 'Standard'
        } as RideHistoryItem;
      });

      setRides(fetchedRides);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching ride history:", error);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [userRole]);

  const filteredRides = rides.filter(ride => {
    if (activeTab === 'rides' && ride.type !== 'ride') return false;
    if (activeTab === 'delivery' && ride.type !== 'delivery') return false;
    if (searchQuery) {
      const queryText = searchQuery.toLowerCase();
      return (
        ride.pickup.toLowerCase().includes(queryText) ||
        ride.destination.toLowerCase().includes(queryText) ||
        ride.driverName.toLowerCase().includes(queryText)
      );
    }
    return true;
  });

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric',
      year: 'numeric'
    });
  };

  const getStatusColor = (status: RideStatus) => {
    switch (status) {
      case 'completed': return 'text-green-500 bg-green-500/10 border border-green-500/20';
      case 'cancelled': return 'text-red-500 bg-red-500/10 border border-red-500/20';
      case 'in_progress':
      case 'accepted': return 'text-blue-500 bg-blue-500/10 border border-blue-500/20';
      default: return 'text-muted-foreground bg-secondary border border-border';
    }
  };

  const renderRideDetails = () => {
    if (!selectedRide) return null;

    return (
      <motion.div
        initial={{ opacity: 0, y: '100%' }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="absolute inset-0 bg-background z-[100] flex flex-col"
      >
        <div className="flex items-center gap-4 p-5 border-b border-border bg-card/95 backdrop-blur-sm sticky top-0 z-20">
          <button
            onClick={() => setSelectedRide(null)}
            className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          <h2 className="text-xl font-black uppercase tracking-tighter text-foreground">Trip Details</h2>
        </div>

        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar bg-secondary/5">
          <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border ${getStatusColor(selectedRide.status)} mb-6 shadow-sm`}>
            {selectedRide.status === 'completed' ? (
              <>
                <Star className="w-4 h-4 fill-current" />
                <span className="font-bold uppercase tracking-widest text-[10px]">{selectedRide.status}</span>
              </>
            ) : (
              <span className="font-bold uppercase tracking-widest text-[10px]">{selectedRide.status}</span>
            )}
          </div>

          <div className="bg-card border border-border rounded-[2rem] p-6 mb-6 shadow-sm">
            <div className="flex items-start gap-4 mb-5">
              <div className="w-3 h-3 rounded-full bg-green-500 mt-1.5 ring-4 ring-green-500/10" />
              <div>
                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Pickup</p>
                <p className="font-bold text-foreground text-sm mt-0.5">{selectedRide.pickup}</p>
                <p className="text-[10px] text-muted-foreground mt-1 font-medium">{formatDate(selectedRide.date)}</p>
              </div>
            </div>
            <div className="h-10 w-[2px] bg-border ml-1.5 -my-4 relative z-0" />
            <div className="flex items-start gap-4 mt-5">
              <div className="w-3 h-3 rounded-full bg-red-500 mt-1.5 ring-4 ring-red-500/10 relative z-10" />
              <div>
                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Destination</p>
                <p className="font-bold text-foreground text-sm mt-0.5">{selectedRide.destination}</p>
              </div>
            </div>
          </div>

          {selectedRide.status !== 'cancelled' && (
            <div className="bg-card border border-border rounded-[2rem] p-6 mb-6 shadow-sm">
              <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-4">{(userRole as string) === 'rider' ? 'Driver' : 'Passenger'}</h3>
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-secondary border border-border flex items-center justify-center text-xl font-black text-foreground shadow-sm">
                  {selectedRide.driverName.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1">
                  <p className="font-black text-sm uppercase tracking-tight text-foreground">{selectedRide.driverName}</p>
                  {selectedRide.rating && (
                    <div className="flex items-center gap-1.5 mt-1">
                      <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
                      <span className="text-[11px] font-black text-muted-foreground uppercase tracking-wider">{selectedRide.rating} Rating</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="bg-card border border-border rounded-[2rem] p-6 mb-6 shadow-sm">
            <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-2">Fare Breakdown</h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between font-black text-2xl tracking-tighter">
                <span className="text-foreground">Total Paid</span>
                <span className="text-green-500">PKR {selectedRide.fare.toFixed(0)}</span>
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-4 pb-8">
            <Button
              onClick={() => toast.success('Receipt downloaded')}
              variant="outline"
              className="flex-1 h-14 rounded-2xl border-2 border-border bg-transparent text-foreground hover:bg-secondary font-black uppercase tracking-widest text-xs"
            >
              <Download className="w-4 h-4 mr-2" />
              Receipt
            </Button>
            
            {(userRole as string) === 'rider' && (
              <Button
                onClick={() => {
                  setSelectedRide(null);
                  setCurrentScreen('book-ride');
                }}
                className="flex-1 h-14 rounded-2xl bg-green-500 hover:bg-green-600 text-black font-black uppercase tracking-widest text-xs shadow-lg shadow-green-500/20"
              >
                Rebook
              </Button>
            )}
          </div>
        </div>
      </motion.div>
    );
  };

  return (
    <motion.div
      {...props}
      className="h-full w-full flex flex-col bg-background text-foreground relative"
    >
      {/* HEADER */}
      <div className="flex items-center justify-between p-5 bg-card/95 backdrop-blur-sm sticky top-0 z-20 border-b border-border shrink-0">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setCurrentScreen((userRole as string) === 'driver' ? 'driver-dashboard' : 'home')}
            className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors border border-border shadow-sm active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          <h1 className="text-xl font-black uppercase tracking-tighter">History</h1>
        </div>
        <button 
          onClick={toggleTheme}
          className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border shadow-sm active:scale-95 transition-all"
        >
          {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
        </button>
      </div>

      <div className="px-5 py-5 shrink-0 bg-background">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search locations or names..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-14 pl-12 pr-12 bg-secondary/50 border border-border rounded-2xl text-foreground placeholder:text-muted-foreground font-medium outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent shadow-sm transition-all"
          />
          <button className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl bg-card border border-border flex items-center justify-center hover:bg-secondary transition-all">
            <Filter className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      </div>

      <div className="px-5 mb-5 shrink-0">
        <div className="flex gap-2 p-1.5 bg-secondary/30 rounded-2xl border border-border">
          {[
            { id: 'all', label: 'All', icon: Calendar },
            { id: 'rides', label: 'Rides', icon: Car },
            { id: 'delivery', label: 'Delivery', icon: Package }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                activeTab === tab.id
                  ? 'bg-card text-foreground shadow-sm border border-border'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-24 custom-scrollbar">
        {isLoading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-green-500" />
          </div>
        ) : (
          <div className="space-y-4">
            {filteredRides.map((ride, index) => (
              <motion.button
                key={ride.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                onClick={() => setSelectedRide(ride)}
                className="w-full bg-card border border-border rounded-[2rem] p-5 text-left hover:border-green-500/50 hover:shadow-[0_0_30px_rgba(34,197,94,0.1)] transition-all group shadow-sm"
              >
                <div className="flex items-start justify-between mb-5">
                  <div className="flex items-center gap-3">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-inner ${
                      ride.type === 'ride' ? 'bg-blue-500/10 border-blue-500/20 text-blue-500' : 'bg-orange-500/10 border-orange-500/20 text-orange-500'
                    }`}>
                      {ride.type === 'ride' ? <Car className="w-6 h-6" /> : <Package className="w-6 h-6" />}
                    </div>
                    <div>
                      <p className="font-black text-sm text-foreground uppercase tracking-tight">{ride.type}</p>
                      <p className="text-[10px] font-bold text-muted-foreground mt-0.5 uppercase tracking-widest">{formatDate(ride.date)}</p>
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border ${getStatusColor(ride.status)}`}>
                    {ride.status}
                  </span>
                </div>

                <div className="space-y-4 mb-5 relative before:absolute before:left-[3px] before:top-2 before:bottom-2 before:w-[2px] before:bg-border">
                  <div className="flex items-center gap-4 relative">
                    <div className="w-2 h-2 rounded-full bg-green-500 ring-4 ring-card" />
                    <p className="text-xs font-bold text-muted-foreground truncate flex-1">{ride.pickup}</p>
                  </div>
                  <div className="flex items-center gap-4 relative">
                    <div className="w-2 h-2 rounded-full bg-red-500 ring-4 ring-card" />
                    <p className="text-xs font-bold text-foreground truncate flex-1">{ride.destination}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-border group-hover:border-border/50 transition-colors">
                  <div className="flex items-center gap-2">
                    {ride.rating ? (
                      <>
                        <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                        <span className="text-xs font-black text-foreground">{ride.rating}</span>
                      </>
                    ) : (
                      <span className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Unrated</span>
                    )}
                  </div>
                  <span className="font-black text-lg tracking-tighter text-foreground">
                    <span className="text-xs mr-1 opacity-50">PKR</span>
                    {ride.fare.toFixed(0)}
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        )}

        {!isLoading && filteredRides.length === 0 && (
          <div className="text-center py-20 opacity-40">
            <div className="w-20 h-20 mx-auto bg-secondary rounded-[2rem] flex items-center justify-center mb-5 border-2 border-dashed border-border">
              <Car className="w-8 h-8 text-muted-foreground" />
            </div>
            <p className="font-black text-foreground uppercase tracking-widest text-[10px]">No rides found</p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedRide && renderRideDetails()}
      </AnimatePresence>
    </motion.div>
  );
}