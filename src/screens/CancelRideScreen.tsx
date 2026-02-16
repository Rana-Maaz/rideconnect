import { useState } from 'react';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, 
  XCircle, 
  AlertTriangle,
  Clock,
  MapPin,
  Car,
  Star,
  MessageSquare,
  Check
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';

// Firebase Imports
import { db, auth } from '@/lib/firebase';
import { 
  doc, 
  setDoc,        // Used to create the new document
  deleteDoc,     // Used to delete the old document
  serverTimestamp 
} from 'firebase/firestore';

const cancelReasons = [
  { id: 'wait', label: 'Driver is taking too long', icon: Clock },
  { id: 'change', label: 'Changed my mind', icon: XCircle },
  { id: 'alternative', label: 'Found alternative transport', icon: Car },
  { id: 'wrong', label: 'Wrong pickup location', icon: MapPin },
  { id: 'price', label: 'Price too high', icon: AlertTriangle },
  { id: 'other', label: 'Other reason', icon: MessageSquare }
];

export function CancelRideScreen(props: any) {
  const { setCurrentScreen, currentRide, cancelRide } = useAppStore();
  const [selectedReason, setSelectedReason] = useState('');
  const [otherReason, setOtherReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cast to 'any' to handle strict typing if fields are missing in Ride type
  const ride = currentRide as any; 
  
  const driverInfo = {
    name: ride?.driverName || 'Driver',
    rating: ride?.driverRating || 5.0,
    trips: ride?.driverTrips || 0,
    vehicle: ride?.vehicleModel || 'Car',
    plate: ride?.vehiclePlate || '---',
    eta: '3 min',
    photo: (ride?.driverName?.charAt(0) || 'D').toUpperCase()
  };

  const handleCancel = async () => {
    if (!selectedReason) {
      toast.error('Please select a reason');
      return;
    }

    setIsSubmitting(true);

    try {
      if (ride?.id) {
        const finalReason = selectedReason === 'other' ? otherReason : selectedReason;

        // --- 1. COPY TO 'cancelled_rides' COLLECTION ---
        // We use setDoc with the same ID so we can track it easily
        await setDoc(doc(db, 'cancelled_rides', ride.id), {
          ...ride, // Copy all existing ride details
          status: 'cancelled',
          cancellationReason: finalReason,
          cancelledAt: serverTimestamp(),
          cancelledBy: auth.currentUser?.uid || 'unknown'
        });

        // --- 2. DELETE FROM 'rides' COLLECTION ---
        await deleteDoc(doc(db, 'rides', ride.id));

        // 3. Update Local Store
        cancelRide(ride.id, finalReason); 
        
        toast.success('Ride cancelled successfully');
        setCurrentScreen('home');
      } else {
        toast.error("No active ride found to cancel");
        setCurrentScreen('home');
      }
    } catch (error) {
      console.error("Cancellation error:", error);
      toast.error("Failed to cancel ride. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      {...props}
      className="h-full w-full flex flex-col bg-black text-white"
    >
      {/* Header */}
      <div className="flex items-center gap-4 p-4 bg-gradient-to-b from-gray-900 to-transparent border-b border-gray-800">
        <button
          onClick={() => setCurrentScreen('active-ride')}
          className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center hover:bg-gray-700 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold">Cancel Ride</h1>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto hide-scrollbar px-4 pt-6">
        {/* Warning */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-yellow-500/10 border border-yellow-500/30 rounded-2xl p-4 mb-6"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-yellow-500 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-yellow-500 mb-1">Cancellation Fee May Apply</h3>
              <p className="text-sm text-gray-400">
                Cancelling after 5 minutes of booking may incur a $3 cancellation fee.
              </p>
            </div>
          </div>
        </motion.div>

        {/* Driver Info */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-gray-800 rounded-2xl p-4 mb-6 border border-gray-700"
        >
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center text-2xl font-bold text-white">
              {driverInfo.photo}
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-lg text-white">{driverInfo.name}</h3>
              <div className="flex items-center gap-2 text-sm text-gray-400">
                <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                <span>{driverInfo.rating}</span>
                <span>•</span>
                <span>{driverInfo.trips} trips</span>
              </div>
              <div className="flex items-center gap-2 mt-1 text-sm">
                <Car className="w-4 h-4 text-gray-400" />
                <span className="text-gray-400">{driverInfo.vehicle}</span>
                <span className="text-gray-500">•</span>
                <span className="text-gray-400">{driverInfo.plate}</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-green-500 font-semibold">{driverInfo.eta}</span>
              <p className="text-xs text-gray-400">away</p>
            </div>
          </div>
        </motion.div>

        {/* Ride Details */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="bg-gray-800 rounded-2xl p-4 mb-6 border border-gray-700"
        >
          <h3 className="font-semibold mb-3 text-white">Ride Details</h3>
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-3 h-3 rounded-full bg-green-500 mt-1.5" />
              <div>
                <p className="text-sm text-gray-400">Pickup</p>
                <p className="font-medium text-white">{ride?.pickup?.address || 'Current Location'}</p>
              </div>
            </div>
            <div className="h-px bg-gray-700 ml-1.5 w-full" />
            <div className="flex items-start gap-3">
              <div className="w-3 h-3 rounded-full bg-red-500 mt-1.5" />
              <div>
                <p className="text-sm text-gray-400">Destination</p>
                <p className="font-medium text-white">{ride?.dropoff?.address || 'Destination'}</p>
              </div>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-gray-700 flex items-center justify-between">
            <span className="text-gray-400">Fare</span>
            <span className="font-bold text-lg text-white">${ride?.fare || '0.00'}</span>
          </div>
        </motion.div>

        {/* Cancellation Reasons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h3 className="font-semibold mb-3 text-white">Why are you cancelling?</h3>
          <div className="space-y-2 mb-6">
            {cancelReasons.map((reason) => (
              <button
                key={reason.id}
                onClick={() => setSelectedReason(reason.id)}
                className={`w-full p-4 rounded-xl border-2 transition-all flex items-center gap-3 ${
                  selectedReason === reason.id
                    ? 'border-green-500 bg-green-500/10'
                    : 'border-gray-800 bg-gray-800 hover:border-gray-700'
                }`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  selectedReason === reason.id ? 'bg-green-500' : 'bg-gray-700'
                }`}>
                  <reason.icon className="w-5 h-5 text-white" />
                </div>
                <span className="flex-1 text-left font-medium text-white">{reason.label}</span>
                {selectedReason === reason.id && (
                  <Check className="w-5 h-5 text-green-500" />
                )}
              </button>
            ))}
          </div>

          {/* Other Reason Input */}
          {selectedReason === 'other' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="mb-6"
            >
              <textarea
                placeholder="Please tell us why you're cancelling..."
                value={otherReason}
                onChange={(e) => setOtherReason(e.target.value)}
                rows={3}
                className="w-full p-4 bg-gray-800 rounded-xl text-white placeholder:text-gray-500 outline-none focus:ring-2 focus:ring-green-500 resize-none border border-gray-700"
              />
            </motion.div>
          )}
        </motion.div>
      </div>

      {/* Bottom Actions */}
      <div className="p-4 border-t border-gray-800 bg-gray-900">
        <div className="flex gap-3">
          <Button
            onClick={() => setCurrentScreen('active-ride')}
            variant="outline"
            className="flex-1 h-14 border-gray-600 text-white hover:bg-gray-800 rounded-xl"
          >
            Keep Ride
          </Button>
          <Button
            onClick={handleCancel}
            disabled={isSubmitting || !selectedReason}
            className="flex-1 h-14 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-xl disabled:opacity-50"
          >
            {isSubmitting ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                className="w-5 h-5 border-2 border-white border-t-transparent rounded-full"
              />
            ) : (
              'Cancel Ride'
            )}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}