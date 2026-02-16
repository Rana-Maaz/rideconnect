import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '@/store/appStore';

// --- SCREEN IMPORTS ---
// Auth & Onboarding
import { RoleSelector } from '@/screens/RoleSelector';
import { LoginScreen } from '@/screens/LoginScreen';
import { RegisterScreen } from '@/screens/RegisterScreen';
import { ForgotPasswordScreen } from '@/screens/ForgotPasswordScreen';

// Passenger Screens
import { HomeScreen } from '@/screens/HomeScreen';
import { BookRideScreen } from '@/screens/BookRideScreen';
import { DeliveryScreen } from '@/screens/DeliveryScreen';
import { ActiveDriversScreen } from '@/screens/ActiveDriversScreen';
import { PendingRequestsScreen } from '@/screens/PendingRequestsScreen';

// Driver Screens
import { DriverDashboard } from '@/screens/DriverDashboard';
import { DriverRideRequests } from '@/screens/DriverRideRequests';

// Shared / Active Flow Screens
import { ActiveRideScreen } from '@/screens/ActiveRideScreen';
import { ChatScreen } from '@/screens/ChatScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { RideHistoryScreen } from '@/screens/RideHistoryScreen';
import { WalletScreen } from '@/screens/WalletScreen';
import { NotificationsScreen } from '@/screens/NotificationsScreen';
import { CancelRideScreen } from '@/screens/CancelRideScreen';

// Component & Hook Imports
import { Navigation } from '@/components/Navigation';
import { Toaster, toast } from 'sonner'; 
import { useRideListeners } from '@/hooks/useRideListeners';
import './App.css';

// Firebase Imports
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth'; 
import { doc, getDoc } from 'firebase/firestore';

// --- ANIMATION VARIANTS ---
const pageVariants = {
  initial: { opacity: 0, scale: 0.98 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 1.02 }
};

const pageTransition = {
  duration: 0.3,
  ease: [0.4, 0, 0.2, 1]
};

function App() {
  const { currentScreen, isAuthenticated, login, logout, setCurrentScreen, userRole } = useAppStore();
  const [isInitializing, setIsInitializing] = useState(true);

  // 1. ACTIVATE GLOBAL REAL-TIME LISTENERS
  useRideListeners();

  // 2. SESSION RESTORE & ROLE SECURITY
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userDoc = await getDoc(userDocRef);

          if (userDoc.exists()) {
            const userData = userDoc.data();
            const dbRole = userData.role || 'rider';
            
            const intendedRole = useAppStore.getState().userRole;
            const currentScreenState = useAppStore.getState().currentScreen;

            // --- ROLE MISMATCH CHECK ---
            if (['login', 'register'].includes(currentScreenState)) {
              if (!intendedRole) {
                await signOut(auth);
                setCurrentScreen('role-selector');
                setIsInitializing(false);
                return;
              }

              if (intendedRole !== dbRole) {
                await signOut(auth);
                logout(); 
                toast.error(
                  `Access Denied. This account is a ${dbRole === 'rider' ? 'Passenger' : 'Driver'} account.`, 
                  { duration: 5000 }
                );
                setIsInitializing(false);
                return; 
              }
            }

            // --- SESSION RECOVERY ---
            const fullUser = {
              id: user.uid,
              name: userData.name || user.displayName || 'User',
              email: userData.email || user.email || '',
              phone: userData.phone || '',
              role: dbRole,
              rating: userData.rating || 5.0,
              totalRides: userData.totalRides || 0,
              createdAt: userData.createdAt ? new Date(userData.createdAt.seconds * 1000) : new Date()
            };

            // @ts-ignore
            login(fullUser);
            
            if (['login', 'register', 'role-selector', 'forgot-password'].includes(currentScreenState)) {
              dbRole === 'driver' ? setCurrentScreen('driver-dashboard') : setCurrentScreen('home');
            }
          } else {
            await signOut(auth);
            logout();
          }
        } catch (error) {
          console.error("Session Error:", error);
        }
      }
      setIsInitializing(false);
    });

    return () => unsubscribe();
  }, [login, logout, setCurrentScreen]);

  // 3. CONTINUOUS GEOLOCATION TRACKING
  useEffect(() => {
    if (navigator.geolocation) {
      const watchId = navigator.geolocation.watchPosition(
        (position) => {
          useAppStore.getState().setCurrentLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            address: 'Real-time Location'
          });
        },
        (err) => console.warn('Geolocation error:', err),
        { enableHighAccuracy: true }
      );
      return () => navigator.geolocation.clearWatch(watchId);
    }
  }, []);

  // 4. SCREEN ROUTER
  const renderScreen = () => {
    const screenProps = {
      variants: pageVariants,
      transition: pageTransition,
      initial: 'initial',
      animate: 'animate',
      exit: 'exit'
    };

    switch (currentScreen) {
      // --- Auth Screens ---
      case 'role-selector': return <RoleSelector key="role-selector" {...screenProps} />;
      case 'login': return <LoginScreen key="login" {...screenProps} />;
      case 'register': return <RegisterScreen key="register" {...screenProps} />;
      case 'forgot-password': return <ForgotPasswordScreen key="forgot-password" {...screenProps} />;
      
      // --- Passenger Screens ---
      case 'home': return <HomeScreen key="home" {...screenProps} />;
      case 'book-ride': return <BookRideScreen key="book-ride" {...screenProps} />;
      case 'delivery': return <DeliveryScreen key="delivery" {...screenProps} />;
      case 'active-drivers': return <ActiveDriversScreen key="active-drivers" {...screenProps} />;
      case 'pending-requests': return <PendingRequestsScreen key="pending-requests" {...screenProps} />;
      
      // --- Shared Screens ---
      case 'profile': return <ProfileScreen key="profile" {...screenProps} />;
      case 'cancel-ride': return <CancelRideScreen key="cancel-ride" {...screenProps} />;
      
      // --- Chat Flow ---
      case 'chat': 
      case 'chat-screen': 
        return <ChatScreen key="chat" {...screenProps} />;
        
      case 'ride-history': return <RideHistoryScreen key="ride-history" {...screenProps} />;
      case 'wallet': return <WalletScreen key="wallet" {...screenProps} />;
      case 'notifications': return <NotificationsScreen key="notifications" {...screenProps} />;

      // --- Driver Screens ---
      case 'driver-dashboard': return <DriverDashboard key="driver-dashboard" {...screenProps} />;
      case 'driver-requests': return <DriverRideRequests key="driver-requests" {...screenProps} />;
      
      // --- Active Ride Flow (Shared) ---
      case 'active-ride': return <ActiveRideScreen key="active-ride" {...screenProps} />;
      
      // --- SAFE DEFAULT ---
      default: 
        if (isAuthenticated) {
           return userRole === 'driver' 
             ? <DriverDashboard key="driver-dashboard" {...screenProps} /> 
             : <HomeScreen key="home" {...screenProps} />;
        }
        return <RoleSelector key="role-selector" {...screenProps} />;
    }
  };

  // Hide Bottom Navigation on specific screens
  const showNavigation = isAuthenticated && 
    !['role-selector', 'login', 'register', 'forgot-password', 'active-ride', 'chat', 'chat-screen', 'active-drivers', 'pending-requests'].includes(currentScreen);

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
          className="w-10 h-10 border-4 border-green-500 border-t-transparent rounded-full shadow-[0_0_15px_rgba(34,197,94,0.5)]"
        />
      </div>
    );
  }

  return (
    // FIXED: Using Tailwind theme variables (bg-background, text-foreground)
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-green-500/30 transition-colors duration-300">
      <div className="relative w-full h-screen flex flex-col max-w-md mx-auto border-x border-border shadow-2xl">
        
        {/* Main Content Card Area */}
        <main className="flex-1 relative overflow-hidden bg-background">
          <AnimatePresence mode="wait">
            {renderScreen()}
          </AnimatePresence>
        </main>

        {/* Global Navigation Bar */}
        {showNavigation && (
          <div className="shrink-0 bg-card/90 backdrop-blur-lg border-t border-border pb-safe z-50">
            <Navigation />
          </div>
        )}
      </div>

      {/* Global Toast Notifications (Now Theme Aware) */}
      <Toaster 
        position="top-center"
        toastOptions={{
          style: {
            background: 'hsl(var(--card))',
            color: 'hsl(var(--foreground))',
            border: '1px solid hsl(var(--border))',
            borderRadius: '16px',
            padding: '12px 16px',
            boxShadow: '0 10px 30px -10px rgba(0,0,0,0.3)'
          }
        }}
      />
    </div>
  );
}

export default App;