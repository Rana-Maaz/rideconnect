import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Star, Check, Navigation, MessageSquare, Moon, Sun, Loader2, Send
} from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';
import { db, auth } from '@/lib/firebase';
import { 
  collection, query, where, onSnapshot, updateDoc, doc, 
  orderBy, getDoc, serverTimestamp, addDoc 
} from 'firebase/firestore';

interface RideRequest {
  id: string;
  passengerId: string;
  passenger: {
    name: string;
    rating: number;
    trips: number;
    photo: string;
  };
  pickup: { address: string; lat: number; lng: number };
  destination: { address: string; lat: number; lng: number };
  fare: number;
  distance: number;
  duration: number;
  createdAt: any;
}

export function DriverRideRequests(props: any) {
  // FIX: Added 'user' to pull the driver's real name
  const { setCurrentScreen, setCurrentRide, user } = useAppStore();
  const [requests, setRequests] = useState<RideRequest[]>([]);
  const [offers, setOffers] = useState<Record<string, number>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    
    const q = query(
      collection(db, 'rides'),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newRequests = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          passengerId: data.passengerId,
          passenger: {
            name: data.passengerName || 'Passenger',
            rating: data.passengerRating || 5.0,
            trips: data.passengerTrips || 0,
            photo: (data.passengerName?.charAt(0) || 'P').toUpperCase()
          },
          pickup: data.pickup, 
          destination: data.dropoff || data.destination, 
          fare: data.fare || 0,
          distance: data.distance || 0, 
          duration: data.duration || 0,
          createdAt: data.createdAt
        } as RideRequest;
      });
      setRequests(newRequests);
    });

    return () => unsubscribe();
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  const handleOfferChange = (id: string, value: string) => {
    setOffers(prev => ({ ...prev, [id]: Number(value) }));
  };

  // --- SEND FARE OFFER (UPDATED) ---
  const handleSendOffer = async (request: RideRequest) => {
    if (!auth.currentUser) return;
    
    const offerAmount = offers[request.id] || 0;
    if (offerAmount <= 0) {
        toast.error("Please enter a valid amount");
        return;
    }

    setLoadingId(request.id);
    const myRealName = user?.name || auth.currentUser.displayName || 'Driver'; // FIX: Real Name

    try {
      const messageText = `I can accept this ride for PKR ${offerAmount}.`;

      await addDoc(collection(db, 'messages'), {
        rideId: request.id,
        text: messageText,
        senderId: auth.currentUser.uid,
        senderName: myRealName, // FIX: Real Name
        receiverId: request.passengerId,
        createdAt: serverTimestamp(),
        read: false,
        type: 'offer',
        offerAmount: offerAmount
      });

      await addDoc(collection(db, `users/${request.passengerId}/notifications`), {
        title: "New Fare Offer",
        message: `${myRealName} suggests PKR ${offerAmount}`, // FIX: Real Name
        senderName: myRealName, // FIX: Real Name    
        text: messageText,         
        type: 'offer',
        offerAmount: offerAmount, 
        rideId: request.id,
        senderId: auth.currentUser.uid,
        receiverId: request.passengerId,
        read: false,
        createdAt: serverTimestamp()
      });

      const safeRideState = {
        ...request,
        status: 'pending',
        driverId: auth.currentUser.uid,
        driverName: myRealName, // FIX: Real Name
        passengerName: request.passenger.name,
        id: request.id
      };

      // @ts-ignore
      setCurrentRide(safeRideState);
      
      toast.success(`Offer sent!`);

      setTimeout(() => {
          setCurrentScreen('chat-screen');
      }, 100);

    } catch (error) {
      console.error(error);
      toast.error("Failed to send offer. Check permissions.");
    } finally {
      setLoadingId(null);
    }
  };

  const handleOpenChat = (request: RideRequest) => {
    if (!auth.currentUser) return;
    const myRealName = user?.name || auth.currentUser.displayName || 'Driver';

    const safeRideState = {
        ...request,
        status: 'pending',
        driverId: auth.currentUser.uid,
        driverName: myRealName,
        passengerName: request.passenger.name
    };

    // @ts-ignore
    setCurrentRide(safeRideState);
    
    setTimeout(() => {
        setCurrentScreen('chat-screen');
    }, 50);
  };

  const handleAccept = async (request: RideRequest) => {
    if (!auth.currentUser) return;
    setLoadingId(request.id);

    const finalFare = offers[request.id] || request.fare;
    const myRealName = user?.name || auth.currentUser.displayName || 'Driver';

    try {
      const driverDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
      const driverData = driverDoc.exists() ? driverDoc.data() : {};

      await updateDoc(doc(db, 'rides', request.id), {
        status: 'accepted',
        driverId: auth.currentUser.uid,
        driverName: myRealName, // FIX: Real Name
        vehicleModel: driverData.vehicle?.model || 'Car', 
        vehiclePlate: driverData.vehicle?.plate || 'Unknown',
        finalFare: finalFare,
        acceptedAt: serverTimestamp()
      });

      // @ts-ignore
      setCurrentRide({
        ...request,
        driverId: auth.currentUser.uid,
        status: 'accepted',
        fare: finalFare,
        driverName: myRealName,
        passengerName: request.passenger.name
      });
      
      toast.success('Ride accepted!');
      
      setTimeout(() => {
          setCurrentScreen('active-ride');
      }, 100);

    } catch (error) {
      toast.error("Ride no longer available");
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full bg-background/95 backdrop-blur-xl flex items-center justify-center p-4 z-[99] overflow-hidden"
    >
      <div className="w-full max-w-[480px] h-full max-h-[85vh] bg-card text-card-foreground rounded-[2.5rem] flex flex-col relative overflow-hidden border-2 border-green-500/30 shadow-[0_0_50px_-10px_rgba(34,197,94,0.3)]">
        
        <div className="flex items-center justify-between p-5 bg-card/95 border-b border-border shrink-0 z-30">
          <div className="flex items-center gap-4">
            <button onClick={() => setCurrentScreen('driver-dashboard')} className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <div>
              <h1 className="text-lg font-black tracking-tighter uppercase">Requests</h1>
              <p className="text-[10px] text-green-500 font-bold uppercase tracking-widest">{requests.length} Live</p>
            </div>
          </div>
          <button onClick={toggleTheme} className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border">
            {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-8 custom-scrollbar pt-6">
          {requests.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground space-y-4 opacity-50">
              <div className="w-24 h-24 rounded-full bg-secondary flex items-center justify-center border-2 border-dashed border-border animate-pulse">
                <Navigation className="w-10 h-10" />
              </div>
              <p className="font-bold uppercase tracking-widest text-xs">Searching for passengers...</p>
            </div>
          ) : (
            <div className="space-y-6">
              {requests.map((request, index) => (
                <motion.div
                  key={request.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="bg-card rounded-[2rem] overflow-hidden border border-border shadow-lg relative"
                >
                  <div className="p-5 space-y-5">
                    
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-lg font-black text-white shadow-lg">
                          {request.passenger.photo}
                        </div>
                        <div>
                          <h3 className="font-bold text-foreground">{request.passenger.name}</h3>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                            <div className="flex items-center gap-0.5 text-yellow-500"><Star className="w-3 h-3 fill-yellow-500" /> {request.passenger.rating}</div>
                            <span>•</span>
                            <span>{request.passenger.trips} rides</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-black text-green-500 tracking-tighter">PKR {request.fare}</p>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase">{request.distance.toFixed(1)} km • {request.duration.toFixed(0)} min</p>
                      </div>
                    </div>

                    <div className="relative pl-4 space-y-4 before:absolute before:left-[5px] before:top-2 before:bottom-4 before:w-0.5 before:bg-border">
                      <div className="relative">
                        <div className="absolute -left-4 top-1 w-2.5 h-2.5 rounded-full bg-green-500 ring-4 ring-card" />
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-0.5">Pickup</p>
                        <p className="text-sm font-medium text-foreground leading-tight">{request.pickup.address}</p>
                      </div>
                      <div className="relative">
                        <div className="absolute -left-4 top-1 w-2.5 h-2.5 rounded-full bg-red-500 ring-4 ring-card" />
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-0.5">Dropoff</p>
                        <p className="text-sm font-medium text-foreground leading-tight">{request.destination.address}</p>
                      </div>
                    </div>

                    <div className="bg-secondary/30 rounded-2xl p-2 border border-border flex gap-2">
                      <div className="flex-1 flex items-center gap-2 bg-card rounded-xl px-3 border border-border">
                        <span className="text-[10px] font-bold text-muted-foreground">PKR</span>
                        <input
                          type="number"
                          placeholder={`Suggest: ${request.fare}`}
                          value={offers[request.id] || ''}
                          onChange={(e) => handleOfferChange(request.id, e.target.value)}
                          className="flex-1 bg-transparent outline-none font-bold text-foreground placeholder:text-muted-foreground/50 text-sm h-10"
                        />
                      </div>
                      <button 
                        onClick={() => handleSendOffer(request)}
                        disabled={loadingId === request.id}
                        className="w-12 bg-green-500/10 text-green-500 hover:bg-green-500 hover:text-black rounded-xl font-bold transition-all flex items-center justify-center border border-green-500/20"
                        title="Send Offer"
                      >
                        {loadingId === request.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button
                        onClick={() => handleOpenChat(request)}
                        className="w-14 h-14 bg-secondary rounded-2xl flex items-center justify-center hover:bg-secondary/80 border border-border transition-all text-foreground"
                        title="Open Private Chat"
                      >
                        <MessageSquare className="w-6 h-6" />
                      </button>
                      
                      <button
                        onClick={() => handleAccept(request)}
                        disabled={loadingId === request.id}
                        className="flex-1 h-14 bg-green-500 rounded-2xl flex items-center justify-center gap-2 hover:bg-green-600 transition-all text-black font-black uppercase tracking-wide text-sm shadow-[0_0_20px_rgba(34,197,94,0.3)]"
                      >
                        {loadingId === request.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Check className="w-5 h-5" /> Accept Ride</>}
                      </button>
                    </div>

                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}