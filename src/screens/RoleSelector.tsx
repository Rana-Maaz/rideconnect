import { motion } from 'framer-motion';
import { Car, User, ArrowRight, Sparkles } from 'lucide-react';
import { useAppStore } from '@/store/appStore';

export function RoleSelector(props: any) {
  const { setUserRole, setCurrentScreen } = useAppStore();

  const handleSelectRole = (role: 'rider' | 'driver') => {
    // Note: In our store:
    // 'rider' = Passenger (The one booking the ride)
    // 'driver' = Driver (The one driving the car)
    setUserRole(role);
    setCurrentScreen('login');
  };

  return (
    <motion.div
      {...props}
      className="h-full w-full flex flex-col items-center justify-center p-6 gradient-mesh"
    >
      {/* Logo & Header */}
      <motion.div
        initial={{ opacity: 0, y: -30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.6 }}
        className="text-center mb-12"
      >
        <div className="flex items-center justify-center gap-3 mb-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center shadow-lg shadow-green-500/30">
            <Car className="w-8 h-8 text-white" />
          </div>
          <span className="text-3xl font-bold">RideHail</span>
        </div>
        <h1 className="text-2xl font-semibold mb-2">Choose Your Role</h1>
        <p className="text-gray-400">How would you like to use our service?</p>
      </motion.div>

      {/* Role Cards */}
      <div className="w-full max-w-md space-y-4">
        {/* Passenger Option */}
        <motion.button
          initial={{ opacity: 0, x: -50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => handleSelectRole('rider')}
          className="w-full group"
        >
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700 p-6 transition-all duration-300 group-hover:border-green-500/50 group-hover:shadow-lg group-hover:shadow-green-500/10">
            <div className="absolute top-0 right-0 w-32 h-32 bg-green-500/10 rounded-full blur-3xl transform translate-x-16 -translate-y-16" />
            
            <div className="flex items-center gap-5">
              <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg">
                <User className="w-8 h-8 text-white" />
              </div>
              
              <div className="flex-1 text-left">
                <h3 className="text-xl font-semibold mb-1">I'm a Passenger</h3>
                <p className="text-gray-400 text-sm">Book rides and deliveries</p>
              </div>
              
              <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center group-hover:bg-green-500 transition-colors">
                <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-white transition-colors" />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 text-sm text-gray-500">
              <Sparkles className="w-4 h-4 text-yellow-500" />
              <span>Book rides, track deliveries, pay seamlessly</span>
            </div>
          </div>
        </motion.button>

        {/* Driver Option */}
        <motion.button
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3, duration: 0.5 }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => handleSelectRole('driver')}
          className="w-full group"
        >
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700 p-6 transition-all duration-300 group-hover:border-green-500/50 group-hover:shadow-lg group-hover:shadow-green-500/10">
            <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/10 rounded-full blur-3xl transform translate-x-16 -translate-y-16" />
            
            <div className="flex items-center gap-5">
              <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center shadow-lg">
                <Car className="w-8 h-8 text-white" />
              </div>
              
              <div className="flex-1 text-left">
                <h3 className="text-xl font-semibold mb-1">I'm a Driver</h3>
                <p className="text-gray-400 text-sm">Earn money driving</p>
              </div>
              
              <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center group-hover:bg-purple-500 transition-colors">
                <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-white transition-colors" />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 text-sm text-gray-500">
              <Sparkles className="w-4 h-4 text-yellow-500" />
              <span>Accept rides, earn money, flexible hours</span>
            </div>
          </div>
        </motion.button>
      </div>

      {/* Footer */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="mt-12 text-gray-500 text-sm"
      >
        By continuing, you agree to our Terms of Service
      </motion.p>
    </motion.div>
  );
}