import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, Camera, Mail, Phone, MapPin, Star, Car, CreditCard, 
  Bell, Shield, HelpCircle, Check, Edit3, LogOut, Loader2,
  Moon, Sun, User as UserIcon, CheckCircle2, ChevronRight
} from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';
import { auth, db } from '@/lib/firebase';
import { signOut } from 'firebase/auth';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';

// --- GENERIC AVATAR COMPONENTS ---
const MaleAvatar = () => (
  <svg viewBox="0 0 24 24" className="w-full h-full text-blue-500/80 fill-current" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/>
  </svg>
);

const FemaleAvatar = () => (
  <svg viewBox="0 0 24 24" className="w-full h-full text-pink-500/80 fill-current" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z M12 11c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z"/>
  </svg>
);

export function ProfileScreen(props: any) {
  const { setCurrentScreen, logout, notifications = [], userRole } = useAppStore(); 
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDark, setIsDark] = useState(true);
  
  const [profile, setProfile] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    gender: 'male' as 'male' | 'female',
    rating: 5.0,
    totalRides: 0,
    avatar: ''
  });

  const unreadCount = Array.isArray(notifications) ? notifications.filter((n: any) => !n.read).length : 0;

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      if (user) {
        const userRef = doc(db, 'users', user.uid);
        const unsubscribeSnapshot = onSnapshot(userRef, (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            setProfile({
              name: data.name || user.displayName || 'User',
              email: data.email || user.email || '',
              phone: data.phone || '',
              address: data.address || '', 
              gender: data.gender || 'male',
              rating: data.rating || 5.0,
              totalRides: data.totalRides || 0,
              avatar: data.avatar || ''
            });
          }
          setIsLoading(false);
        });
        return () => unsubscribeSnapshot();
      } else {
        setIsLoading(false);
      }
    });
    return () => unsubscribeAuth();
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  // SMART ROLE-BASED ROUTING
  const handleBack = () => {
    if (userRole === 'driver') {
      setCurrentScreen('driver-dashboard');
    } else {
      setCurrentScreen('home');
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast.error("Image too large. Under 1MB only.");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => setProfile(prev => ({ ...prev, avatar: reader.result as string }));
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!auth.currentUser) return;
    setIsSaving(true);
    try {
      const userRef = doc(db, 'users', auth.currentUser.uid);
      await updateDoc(userRef, {
        name: profile.name,
        phone: profile.phone,
        address: profile.address,
        gender: profile.gender,
        avatar: profile.avatar 
      });
      setIsEditing(false);
      toast.success('Profile updated!');
    } catch (error) {
      toast.error('Update failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      logout(); 
      setCurrentScreen('login');
      toast.success('Logged out');
    } catch (error) {
      console.error(error);
    }
  };

  const menuItems = [
    { icon: Car, label: 'My Rides', action: () => setCurrentScreen('ride-history'), badge: profile.totalRides > 0 ? profile.totalRides.toString() : undefined },
    { icon: CreditCard, label: 'Payment Methods', action: () => setCurrentScreen('wallet') },
    { icon: Bell, label: 'Notifications', action: () => setCurrentScreen('notifications'), badge: unreadCount > 0 ? unreadCount.toString() : undefined },
    { icon: Shield, label: 'Security & Privacy', action: () => toast.info('Encrypted features enabled') },
    { icon: HelpCircle, label: 'Support Center', action: () => toast.info('Support 24/7') },
  ];

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-background flex items-center justify-center z-[100]">
        <Loader2 className="w-10 h-10 animate-spin text-green-500" />
      </div>
    );
  }

  return (
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full bg-background/95 backdrop-blur-xl flex items-center justify-center p-4 z-[99] overflow-hidden"
    >
      <div className="w-full max-w-[480px] h-full max-h-[85vh] bg-card text-card-foreground rounded-[2.5rem] flex flex-col relative overflow-hidden border-2 border-green-500/30 shadow-[0_0_50px_-10px_rgba(34,197,94,0.3)]">
        
        {/* --- STICKY HEADER --- */}
        <div className="flex items-center justify-between p-5 bg-card/95 border-b border-border shrink-0 z-30">
          <button 
            onClick={handleBack}
            className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          
          <h1 className="text-xl font-black tracking-tighter uppercase">Profile</h1>
          
          <div className="flex items-center gap-2">
            <button 
              onClick={toggleTheme} 
              className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border transition-all active:scale-95"
            >
              {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
            </button>
            <button 
              onClick={() => isEditing ? handleSave() : setIsEditing(true)} 
              disabled={isSaving}
              className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all border active:scale-95 ${
                isEditing ? 'bg-green-500 text-black border-green-500 shadow-lg shadow-green-500/20' : 'bg-secondary text-foreground border-border hover:bg-secondary/80'
              }`}
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : isEditing ? <Check className="w-5 h-5 font-black" /> : <Edit3 className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-8 space-y-8 custom-scrollbar pt-6">
          
          {/* AVATAR & BASIC INFO */}
          <div className="flex flex-col items-center">
            <div className="relative group">
              <div className={`absolute inset-0 rounded-full blur-3xl opacity-30 transition-colors duration-500 ${profile.avatar ? 'bg-green-500' : (profile.gender === 'male' ? 'bg-blue-500' : 'bg-pink-500')}`} />
              <div className="relative w-32 h-32 rounded-full p-1.5 bg-card border-2 border-border overflow-hidden shadow-xl">
                <div className="w-full h-full rounded-full bg-secondary flex items-center justify-center overflow-hidden relative">
                  {profile.avatar ? <img src={profile.avatar} alt="User" className="w-full h-full object-cover" /> : (profile.gender === 'male' ? <MaleAvatar /> : <FemaleAvatar />)}
                </div>
              </div>
              <input type="file" ref={fileInputRef} onChange={handleImageSelect} accept="image/*" className="hidden" />
              <button 
                onClick={() => fileInputRef.current?.click()} 
                className="absolute bottom-1 right-1 w-10 h-10 rounded-[1rem] bg-green-500 border-[3px] border-card flex items-center justify-center text-black shadow-xl hover:scale-105 active:scale-95 transition-all"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 text-center w-full space-y-2">
              {isEditing ? (
                <input 
                  value={profile.name}
                  onChange={e => setProfile({...profile, name: e.target.value})}
                  className="bg-secondary/50 border-b-2 border-green-500 text-center text-xl font-black text-foreground outline-none pb-1 rounded-t-lg w-full max-w-[250px] transition-all focus:bg-secondary"
                  placeholder="Your Name"
                />
              ) : (
                <h2 className="text-2xl font-black tracking-tighter uppercase">{profile.name}</h2>
              )}
              <div className="flex items-center justify-center gap-3">
                <div className="flex items-center gap-1.5 bg-yellow-500/10 px-3 py-1.5 rounded-xl border border-yellow-500/20">
                  <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
                  <span className="text-xs font-black text-yellow-500">{profile.rating}</span>
                </div>
                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">{profile.totalRides} Trips</p>
              </div>
            </div>
          </div>

          {/* GENDER SELECT */}
          <AnimatePresence>
            {isEditing && (
              <motion.div 
                initial={{ opacity: 0, height: 0, y: -10 }} 
                animate={{ opacity: 1, height: 'auto', y: 0 }} 
                exit={{ opacity: 0, height: 0, y: -10 }} 
                className="grid grid-cols-2 gap-3"
              >
                <button 
                  onClick={() => setProfile({...profile, gender: 'male'})} 
                  className={`p-3 rounded-2xl border-2 transition-all flex items-center justify-center gap-2 font-black uppercase tracking-widest text-xs active:scale-95 ${
                    profile.gender === 'male' ? 'border-blue-500 bg-blue-500/10 text-blue-500 shadow-sm' : 'border-border bg-secondary/30 text-muted-foreground hover:bg-secondary/80'
                  }`}
                >
                  <UserIcon className="w-4 h-4" /> Male
                </button>
                <button 
                  onClick={() => setProfile({...profile, gender: 'female'})} 
                  className={`p-3 rounded-2xl border-2 transition-all flex items-center justify-center gap-2 font-black uppercase tracking-widest text-xs active:scale-95 ${
                    profile.gender === 'female' ? 'border-pink-500 bg-pink-500/10 text-pink-500 shadow-sm' : 'border-border bg-secondary/30 text-muted-foreground hover:bg-secondary/80'
                  }`}
                >
                  <UserIcon className="w-4 h-4" /> Female
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ACCOUNT DETAILS */}
          <div className="space-y-3">
             <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-widest px-1">Account Info</h3>
             <div className="bg-secondary/20 rounded-[2rem] border border-border p-2 space-y-1">
                
                <div className="flex items-center gap-4 p-4 bg-card rounded-2xl border border-border">
                  <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center shadow-inner shrink-0"><Mail className="w-4 h-4 text-muted-foreground" /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-0.5">Email</p>
                    <p className="text-foreground font-bold truncate text-sm">{profile.email}</p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                </div>
                
                <div className="flex items-center gap-4 p-4 bg-card rounded-2xl border border-border transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center shadow-inner shrink-0"><Phone className="w-4 h-4 text-muted-foreground" /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-0.5">Mobile</p>
                    {isEditing ? (
                      <input 
                        value={profile.phone} 
                        onChange={e => setProfile({...profile, phone: e.target.value})} 
                        className="w-full bg-secondary/50 text-foreground font-bold outline-none border-b-2 border-green-500/50 rounded-t-md px-2 py-1 text-sm transition-all focus:bg-secondary" 
                        placeholder="Enter phone"
                      />
                    ) : (
                      <p className="text-foreground font-bold text-sm truncate">{profile.phone || 'Not set'}</p>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center gap-4 p-4 bg-card rounded-2xl border border-border transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center shadow-inner shrink-0"><MapPin className="w-4 h-4 text-muted-foreground" /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-0.5">Address</p>
                    {isEditing ? (
                      <input 
                        value={profile.address} 
                        onChange={e => setProfile({...profile, address: e.target.value})} 
                        className="w-full bg-secondary/50 text-foreground font-bold outline-none border-b-2 border-green-500/50 rounded-t-md px-2 py-1 text-sm transition-all focus:bg-secondary" 
                        placeholder="Enter address"
                      />
                    ) : (
                      <p className="text-foreground font-bold text-sm truncate">{profile.address || 'Not set'}</p>
                    )}
                  </div>
                </div>

             </div>
          </div>

          {/* PREFERENCES */}
          <div className="space-y-3">
             <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-widest px-1">Settings</h3>
             <div className="bg-secondary/20 rounded-[2rem] border border-border p-2 space-y-1">
                {menuItems.map((item, idx) => (
                  <button 
                    key={idx} 
                    onClick={item.action} 
                    className="w-full p-4 flex items-center gap-4 bg-card hover:bg-secondary/80 border border-border rounded-2xl transition-all group active:scale-[0.98]"
                  >
                    <div className="w-10 h-10 rounded-xl bg-secondary group-hover:bg-card transition-colors flex items-center justify-center text-muted-foreground group-hover:text-green-500 shadow-inner shrink-0">
                      <item.icon className="w-5 h-5" />
                    </div>
                    <span className="flex-1 text-left font-black uppercase tracking-tight text-xs text-foreground">{item.label}</span>
                    {item.badge ? (
                      <div className="px-2.5 py-1 bg-green-500 text-black text-[10px] font-black rounded-full uppercase tracking-tighter shadow-sm">{item.badge}</div>
                    ) : (
                      <ChevronRight className="w-5 h-5 text-muted-foreground/30 group-hover:text-foreground/50 transition-colors" />
                    )}
                  </button>
                ))}
             </div>
          </div>

          {/* LOGOUT */}
          <button
            onClick={handleLogout}
            className="w-full h-16 rounded-2xl border-2 border-red-500/20 bg-red-500/5 text-red-500 font-black uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-red-500 hover:text-white transition-all active:scale-95 shadow-sm mt-4"
          >
            <LogOut className="w-5 h-5" />
            Sign Out
          </button>

        </div>
      </div>
    </motion.div>
  );
}