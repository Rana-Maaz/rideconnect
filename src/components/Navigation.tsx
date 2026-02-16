import { motion } from 'framer-motion';
import { Home, Car, Package, User, Wallet, MapPin, Clock } from 'lucide-react';
import { useAppStore } from '@/store/appStore';

export function Navigation() {
  const { currentScreen, setCurrentScreen, userRole } = useAppStore();

  const passengerNavItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'book-ride', label: 'Ride', icon: Car },
    { id: 'delivery', label: 'Delivery', icon: Package },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const driverNavItems = [
    { id: 'driver-dashboard', label: 'Home', icon: Home },
    { id: 'driver-requests', label: 'Requests', icon: MapPin },
    { id: 'ride-history', label: 'Activity', icon: Clock },
    { id: 'wallet', label: 'Earnings', icon: Wallet },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  // Logic: Choose the correct menu based on the role
  const navItems = (userRole as string) === 'driver' ? driverNavItems : passengerNavItems;

  // FIX: Added 'book-ride' and 'delivery' to this list.
  // This hides the bottom bar so it doesn't cover the "Confirm" button or get blocked by the map.
  const hiddenScreens = [
    'role-selector', 
    'login', 
    'register', 
    'forgot-password', 
    'active-ride', 
    'book-ride', // <--- Added
    'delivery'   // <--- Added
  ];

  if (hiddenScreens.includes(currentScreen)) {
    return null;
  }

  return (
    <nav className="bg-gray-900 border-t border-gray-800 pb-safe pt-1 fixed bottom-0 w-full z-[1000]">
      <div className="flex items-center justify-around px-2 py-2">
        {navItems.map((item) => {
          const isActive = currentScreen === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              // @ts-ignore
              onClick={() => setCurrentScreen(item.id)}
              className="relative flex flex-col items-center gap-1 py-2 px-3 rounded-xl transition-all w-16"
            >
              {isActive && (
                <motion.div
                  layoutId="activeTab"
                  className="absolute inset-0 bg-green-500/10 rounded-xl -z-10"
                  initial={false}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                />
              )}
              
              <Icon 
                className={`w-6 h-6 transition-colors duration-200 ${
                  isActive ? 'text-green-500' : 'text-gray-500'
                }`} 
              />
              
              <span className={`text-[10px] font-medium transition-colors duration-200 ${
                isActive ? 'text-green-500' : 'text-gray-500'
              }`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}