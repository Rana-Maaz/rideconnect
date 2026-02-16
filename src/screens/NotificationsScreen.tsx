import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Bell, CheckCheck, Moon, Sun, DollarSign } from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { auth } from '@/lib/firebase';

export function NotificationsScreen(props: any) {
  const { 
    setCurrentScreen, 
    notifications, 
    markNotificationRead, 
    userRole, 
    setCurrentRide 
  } = useAppStore();
  
  const [isDark, setIsDark] = useState(true);
  const [filteredNotifications, setFilteredNotifications] = useState<any[]>([]);

  // Helper function moved up so it can be used safely in the useEffect
  const getNotificationDate = (n: any) => {
    try {
      if (n.createdAt?.toDate) return n.createdAt.toDate(); 
      if (n.timestamp?.toDate) return n.timestamp.toDate(); 
      if (n.date instanceof Date) return n.date;
      if (typeof n.createdAt === 'string') return new Date(n.createdAt);
      if (typeof n.timestamp === 'number') return new Date(n.timestamp);
      return new Date(); 
    } catch (e) {
      return new Date();
    }
  };

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    
    // --- REMOVED THE DISAPPEARING FILTER ---
    // Now we simply sort all notifications by newest first and show everything.
    const sortedNotifs = [...notifications].sort((a, b) => {
      const dateA = getNotificationDate(a).getTime();
      const dateB = getNotificationDate(b).getTime();
      return dateB - dateA;
    });

    setFilteredNotifications(sortedNotifs);
  }, [notifications]);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  const handleBack = () => {
    setCurrentScreen(userRole === 'driver' ? 'driver-dashboard' : 'home');
  };

  // --- NAVIGATION HANDLER ---
  const handleNotificationClick = (notification: any) => {
    markNotificationRead(notification.id);

    if (notification.rideId && auth.currentUser) {
       // Safely reconstruct the ride context so the ChatScreen knows who is talking
       const isRider = userRole === 'rider';
       
       const tempRideContext = {
         id: notification.rideId,
         driverId: isRider ? notification.senderId : auth.currentUser.uid,
         driverName: isRider ? notification.senderName : 'Me',
         passengerId: isRider ? auth.currentUser.uid : notification.senderId,
         passengerName: isRider ? 'Me' : notification.senderName,
         status: 'chat_only' 
       };

       // @ts-ignore
       setCurrentRide(tempRideContext);
       setCurrentScreen('chat-screen');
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
            <button 
              onClick={handleBack} 
              className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all"
            >
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="text-lg font-black tracking-tighter uppercase">Alerts</h1>
          </div>
          <button 
            onClick={toggleTheme} 
            className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border"
          >
            {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-6 custom-scrollbar pt-6">
          {filteredNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground opacity-50 space-y-4">
              <div className="w-20 h-20 rounded-[2rem] bg-secondary flex items-center justify-center border-2 border-dashed border-border">
                <Bell className="w-8 h-8" />
              </div>
              <p className="font-bold uppercase tracking-widest text-xs">No new alerts</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotifications.map((notification) => {
                const dateObj = getNotificationDate(notification);
                const raw = notification as any;

                let displayTitle = raw.title;
                if (!displayTitle || displayTitle.trim() === '') displayTitle = raw.senderName || "Notification";

                let displayMessage = raw.message;
                if (!displayMessage || displayMessage.trim() === '') displayMessage = raw.text || "You received a new alert";

                const isOffer = raw.type === 'offer' || (raw.offerAmount && Number(raw.offerAmount) > 0);
                const offerValue = raw.offerAmount ? Number(raw.offerAmount) : 0;

                return (
                  <motion.button
                    key={notification.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    onClick={() => handleNotificationClick(notification)}
                    className={`w-full text-left p-5 rounded-[2rem] border transition-all relative overflow-hidden group ${
                      notification.read 
                        ? 'bg-secondary/20 border-transparent opacity-60' 
                        : 'bg-card border-green-500/30 shadow-lg shadow-green-500/5'
                    }`}
                  >
                    {!notification.read && (
                      <div className="absolute top-5 right-5 w-2 h-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.8)] animate-pulse" />
                    )}
                    
                    <h3 className={`font-bold text-sm mb-1 ${notification.read ? 'text-muted-foreground' : 'text-foreground'}`}>
                      {displayTitle}
                    </h3>
                    
                    <p className="text-xs text-muted-foreground leading-relaxed pr-4 line-clamp-2">
                      {displayMessage}
                    </p>

                    {isOffer && offerValue > 0 && (
                        <div className="mt-3 flex items-center gap-2 px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded-xl w-fit">
                            <DollarSign className="w-3 h-3 text-green-500" />
                            <span className="text-xs font-bold text-green-500">Offer: PKR {offerValue}</span>
                        </div>
                    )}
                    
                    <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border/50">
                       <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/50">
                         {dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                       </span>
                       {notification.read && <CheckCheck className="w-3 h-3 text-green-500/50" />}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>

      </div>
    </motion.div>
  );
}