import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Mail, Lock, Eye, EyeOff, Phone, Car, User, Fingerprint, Moon, Sun
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';
import { firebaseAuth, db, auth } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { signOut } from 'firebase/auth';

export function LoginScreen(props: any) {
  const { userRole, setCurrentScreen, login } = useAppStore();
  const [loginMethod, setLoginMethod] = useState<'email' | 'phone'>('email');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({ email: '', phone: '', password: '' });
  const [isDark, setIsDark] = useState(true);

  // 1. Initialize Theme
  useEffect(() => {
    if (document.documentElement.classList.contains('dark')) {
      setIsDark(true);
    } else {
      setIsDark(false);
    }
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    if (newTheme) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const targetRole = userRole || 'rider'; 
  const targetRoleLabel = targetRole === 'rider' ? 'Passenger' : 'Driver';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (loginMethod === 'email') {
        // 1. Authenticate with Firebase
        const user = await firebaseAuth.login(formData.email, formData.password);
        
        // 2. Fetch User Data
        const userDocRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userDocRef);

        if (!userDoc.exists()) {
          await signOut(auth); 
          toast.error(`Account not found. Please register first.`);
          setIsLoading(false);
          return;
        }

        const dbData = userDoc.data();
        const actualRole = dbData.role || 'rider'; 

        // 3. Role Mismatch Check
        if (actualRole !== targetRole) {
          await signOut(auth); 
          toast.error(
            `Access Denied: You are a ${actualRole === 'driver' ? 'Driver' : 'Passenger'}. Please switch roles.`,
            { duration: 4000 }
          );
          setIsLoading(false);
          // Don't force redirect here, let them stay on login to go back manually
          return; 
        }

        // 4. Construct User Object
        const finalUserData = {
          id: user.uid,
          name: dbData.name || user.displayName || 'User',
          email: dbData.email || user.email || '',
          phone: dbData.phone || '',
          role: actualRole, 
          rating: dbData.rating || 5.0,
          totalRides: dbData.totalRides || 0,
          createdAt: dbData.createdAt ? new Date(dbData.createdAt.seconds * 1000) : new Date()
        };

        // 5. UPDATE STATE AND NAVIGATE
        // We call login first to update the user object in the store
        // @ts-ignore
        await login(finalUserData); 
        
        toast.success(`Welcome back, ${finalUserData.name}!`);
        
        // Force navigation based on the CONFIRMED role from DB
        setTimeout(() => {
            if (actualRole === 'driver') {
                setCurrentScreen('driver-dashboard');
            } else {
                setCurrentScreen('home');
            }
        }, 100); // Small delay ensures state is ready

      } else {
        toast.info("Phone login is currently disabled.");
      }
    } catch (error: any) {
      console.error("Login Error:", error);
      toast.error("Invalid email or password.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleBiometricLogin = async () => {
    setIsLoading(true);
    await new Promise(resolve => setTimeout(resolve, 1000));
    toast.info('Biometric login is simulated.');
    setIsLoading(false);
  };

  return (
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full flex items-center justify-center p-4 z-50 gradient-mesh overflow-hidden bg-background"
    >
      <div className="w-full max-w-[800px] h-auto max-h-[90vh] bg-card text-card-foreground border border-border rounded-3xl flex flex-col shadow-2xl overflow-hidden relative transition-colors duration-300">
        
        {/* HEADER */}
        <div className="flex items-center justify-between p-6 border-b border-border bg-card shrink-0 z-20">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setCurrentScreen('role-selector')} 
              className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors border border-border"
            >
              <ArrowLeft className="w-5 h-5 text-muted-foreground" />
            </button>
            <div className="flex items-center gap-2">
              {targetRole === 'driver' ? <Car className="w-6 h-6 text-green-500" /> : <User className="w-6 h-6 text-blue-500" />}
              <span className="text-lg font-semibold text-foreground">{targetRole === 'driver' ? 'Driver Login' : 'Passenger Login'}</span>
            </div>
          </div>

          <button onClick={toggleTheme} className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-all border border-border">
            {isDark ? <Sun className="w-5 h-5 text-orange-400" /> : <Moon className="w-5 h-5 text-blue-500" />}
          </button>
        </div>

        {/* FORM */}
        <div className="flex-1 px-8 py-6 overflow-y-auto hide-scrollbar bg-card">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8 text-center">
            <h1 className="text-3xl font-bold mb-2 text-foreground">Welcome Back!</h1>
            <p className="text-muted-foreground">Sign in to continue as a {targetRoleLabel}</p>
          </motion.div>

          <div className="flex gap-2 mb-6 p-1 bg-secondary rounded-xl border border-border max-w-md mx-auto">
            <button onClick={() => setLoginMethod('email')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${loginMethod === 'email' ? 'bg-card text-foreground shadow-sm border border-border' : 'text-muted-foreground hover:text-foreground'}`}>Email</button>
            <button onClick={() => setLoginMethod('phone')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${loginMethod === 'phone' ? 'bg-card text-foreground shadow-sm border border-border' : 'text-muted-foreground hover:text-foreground'}`}>Phone</button>
          </div>

          <form onSubmit={handleLogin} className="space-y-5 max-w-md mx-auto">
            {loginMethod === 'email' ? (
              <div className="space-y-2">
                <label className="text-sm text-muted-foreground font-medium">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input type="email" placeholder="name@example.com" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="pl-12 h-14 bg-secondary border-border rounded-xl" required />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-sm text-muted-foreground font-medium">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input type="tel" placeholder="+1 (555) 000-0000" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="pl-12 h-14 bg-secondary border-border rounded-xl" required />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-sm text-muted-foreground font-medium">Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input type={showPassword ? 'text' : 'password'} placeholder="Enter your password" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} className="pl-12 pr-12 h-14 bg-secondary border-border rounded-xl" required />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm pt-1">
              <label className="flex items-center gap-2 cursor-pointer group">
                <input type="checkbox" className="w-4 h-4 rounded border-border bg-secondary text-green-500 focus:ring-green-500" />
                <span className="text-muted-foreground group-hover:text-foreground">Remember me</span>
              </label>
              <button type="button" className="text-green-500 hover:text-green-400 font-medium">Forgot Password?</button>
            </div>

            <Button type="submit" disabled={isLoading} className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-bold rounded-xl mt-2 shadow-[0_0_20px_rgba(34,197,94,0.3)]">
              {isLoading ? 'Signing In...' : 'Sign In'}
            </Button>
          </form>

          <div className="max-w-md mx-auto mt-6">
            <button onClick={handleBiometricLogin} disabled={isLoading} className="w-full h-14 bg-secondary hover:bg-secondary/80 text-foreground font-semibold rounded-xl flex items-center justify-center gap-3 border border-border">
              <Fingerprint className="w-5 h-5 text-green-500" /> Sign in with Biometrics
            </button>
          </div>

          <p className="text-center mt-8 text-muted-foreground pb-4">
            Don't have an account?{' '}
            <button onClick={() => setCurrentScreen('register')} className="text-green-500 hover:text-green-400 font-bold">Sign Up</button>
          </p>
        </div>
      </div>
    </motion.div>
  );
}