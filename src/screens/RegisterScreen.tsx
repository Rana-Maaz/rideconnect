import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion'; // Removed AnimatePresence
import { 
  ArrowLeft, Mail, Lock, Eye, EyeOff, Phone, User, Car, Camera, CheckCircle, Upload,
  Moon, Sun, Loader2, FileText, Edit3
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';
import { auth, db } from '@/lib/firebase';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

export function RegisterScreen(props: any) {
  const { userRole, setCurrentScreen, login } = useAppStore();
  const [step, setStep] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isDark, setIsDark] = useState(true);
  
  // Create a ref for the hidden file input
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    vehicleModel: '',
    vehicleYear: '',
    licensePlate: '',
    licenseNumber: '',
    licenseImage: '' // Added to store the base64 string
  });

  // Safe role default
  const safeRole = userRole || 'rider'; 

  // 1. INITIALIZE THEME
  useEffect(() => {
    if (document.documentElement.classList.contains('dark')) {
      setIsDark(true);
    } else {
      setIsDark(false);
    }
  }, []);

  // 2. TOGGLE THEME
  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    if (newTheme) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  // --- NEW: LICENSE UPLOAD HANDLER ---
  const handleLicenseUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Firestore has a 1MB limit for the whole document, 
    // so we restrict the image to roughly 600KB to be safe.
    if (file.size > 600000) {
      toast.error('Image is too large. Please upload a file under 600KB.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData({ ...formData, licenseImage: reader.result as string });
      toast.success('License image attached successfully');
    };
    reader.readAsDataURL(file);
  };

  const handleNext = () => {
    if (step === 1) {
      if (!formData.name || !formData.email || !formData.phone) {
        toast.error('Please fill in all fields');
        return;
      }
      setStep(2);
    }
  };

  const handleBack = () => {
    if (step === 1) { 
        setCurrentScreen('login'); 
    } else { 
        setStep(step - 1); 
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (formData.password.length < 6) {
        toast.error('Password must be at least 6 characters');
        return;
    }

    // Validation for License Upload
    if (safeRole === 'driver' && !formData.licenseImage) {
      toast.error('Please upload your Driver License image');
      return;
    }

    setIsLoading(true);

    try {
      // 1. Create Auth User
      const userCredential = await createUserWithEmailAndPassword(auth, formData.email, formData.password);
      const user = userCredential.user;

      // 2. Update Display Name
      await updateProfile(user, { displayName: formData.name });

      // 3. Prepare Firestore Data
      const newUserData = {
        uid: user.uid,
        name: formData.name || 'User',
        email: formData.email,
        phone: formData.phone || '',
        role: safeRole,
        rating: 5.0,
        totalRides: 0,
        createdAt: serverTimestamp(),
        // Only add vehicle data if it's a driver
        ...(safeRole === 'driver' && {
            vehicle: {
                model: formData.vehicleModel || '',
                year: formData.vehicleYear || '',
                plate: formData.licensePlate || '',
                license: formData.licenseNumber || '',
                licenseImage: formData.licenseImage // Base64 image string saved here
            }
        })
      };

      // 4. Save to Firestore
      await setDoc(doc(db, "users", user.uid), newUserData);

      // 5. Update Local Store & Redirect
      // @ts-ignore
      login({
        ...newUserData,
        createdAt: new Date()
      });

      toast.success('Account created successfully!');

      if (safeRole === 'driver') {
          setCurrentScreen('driver-dashboard');
      } else {
          setCurrentScreen('home');
      }

    } catch (error: any) {
      console.error("Registration Error:", error);
      if (error.code === 'auth/email-already-in-use') {
        toast.error("This email is already registered.");
      } else if (error.code === 'auth/weak-password') {
        toast.error("Password is too weak.");
      } else {
        toast.error(error.message || "Registration failed.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const renderStepIndicator = () => (
    <div className="flex items-center justify-center gap-2 mb-6">
      {(safeRole === 'driver' ? [1, 2, 3] : [1, 2]).map((s) => (
        <div 
            key={s} 
            className={`h-2 rounded-full transition-all duration-300 ${
              s === step ? 'w-8 bg-green-500' : s < step ? 'w-4 bg-green-600' : 'w-4 bg-secondary'
            }`} 
        />
      ))}
    </div>
  );

  return (
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full bg-background/80 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-hidden"
    >
      <div className="
        w-full max-w-[800px] h-[85vh] md:h-auto md:max-h-[90vh] 
        bg-card text-card-foreground 
        rounded-3xl flex flex-col relative overflow-hidden 
        transition-all duration-300
        border-2 border-green-500/50 
        shadow-[0_0_40px_-5px_rgba(34,197,94,0.3)]
      ">

        {/* HEADER */}
        <div className="flex items-center justify-between p-6 bg-card/95 backdrop-blur-sm sticky top-0 z-20 border-b border-border shrink-0">
            <div className="flex items-center gap-4">
                <button 
                    onClick={handleBack} 
                    className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors border border-border"
                >
                    <ArrowLeft className="w-5 h-5 text-muted-foreground" />
                </button>
                <div className="flex items-center gap-2">
                    {safeRole === 'driver' ? <Car className="w-6 h-6 text-green-500" /> : <User className="w-6 h-6 text-blue-500" />}
                    <span className="text-lg font-semibold">{safeRole === 'driver' ? 'Driver Registration' : 'Passenger Registration'}</span>
                </div>
            </div>

            <button
                onClick={toggleTheme}
                className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors border border-border"
            >
                {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
            </button>
        </div>

        {/* SCROLLABLE FORM AREA */}
        <div className="flex-1 overflow-y-auto px-8 py-6 hide-scrollbar bg-card">
          <motion.div 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ delay: 0.1 }} 
            className="mb-6 text-center"
          >
            <h1 className="text-2xl font-bold mb-2">Create Account</h1>
            <p className="text-muted-foreground">
              Step {step} of {safeRole === 'driver' ? 3 : 2}: {step === 1 ? 'Personal Info' : step === 2 ? 'Security' : 'Vehicle Details'}
            </p>
          </motion.div>

          {renderStepIndicator()}

          <form className="space-y-4 max-w-md mx-auto">
            {step === 1 && (
              <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                <div className="flex justify-center mb-6">
                  <div className="relative group">
                    <div className="w-24 h-24 rounded-full bg-secondary border-2 border-dashed border-border flex items-center justify-center cursor-pointer hover:border-green-500 transition-colors">
                      <Camera className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <div className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-green-500 flex items-center justify-center border-2 border-card">
                      <Upload className="w-4 h-4 text-black" />
                    </div>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Full Name</label>
                  <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                      <Input 
                          placeholder="John Doe" 
                          value={formData.name} 
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                          className="pl-12 h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground focus:border-green-500 rounded-xl" 
                      />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Email Address</label>
                  <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                      <Input 
                          type="email" 
                          placeholder="name@example.com" 
                          value={formData.email} 
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })} 
                          className="pl-12 h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground focus:border-green-500 rounded-xl" 
                      />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Phone Number</label>
                  <div className="relative">
                      <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                      <Input 
                          type="tel" 
                          placeholder="+1 (555) 000-0000" 
                          value={formData.phone} 
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })} 
                          className="pl-12 h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground focus:border-green-500 rounded-xl" 
                      />
                  </div>
                </div>
                
                <Button type="button" onClick={handleNext} className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-bold rounded-xl mt-4">
                  Continue
                </Button>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input 
                      type={showPassword ? 'text' : 'password'} 
                      placeholder="Min. 6 characters" 
                      value={formData.password} 
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })} 
                      className="pl-12 pr-12 h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground focus:border-green-500 rounded-xl" 
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Confirm Password</label>
                  <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                      <Input 
                          type={showPassword ? 'text' : 'password'} 
                          placeholder="Re-enter password" 
                          value={formData.confirmPassword} 
                          onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })} 
                          className="pl-12 h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground focus:border-green-500 rounded-xl" 
                      />
                  </div>
                </div>
                
                <div className="bg-secondary/50 rounded-xl p-4 border border-border space-y-2">
                  <p className="text-sm text-muted-foreground mb-2">Password requirements:</p>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CheckCircle className={`w-4 h-4 ${formData.password.length >= 6 ? 'text-green-500' : 'text-muted-foreground'}`} />
                      <span>At least 6 characters</span>
                  </div>
                </div>
                
                <Button 
                  type="button" 
                  onClick={() => safeRole === 'driver' ? setStep(3) : handleRegister({} as any)} 
                  disabled={isLoading} 
                  className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-bold rounded-xl mt-4"
                >
                  {isLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                  ) : safeRole === 'driver' ? 'Continue' : 'Create Account'}
                </Button>
              </motion.div>
            )}

            {step === 3 && safeRole === 'driver' && (
              <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Vehicle Model</label>
                  <Input 
                      placeholder="Toyota Camry" 
                      value={formData.vehicleModel} 
                      onChange={(e) => setFormData({ ...formData, vehicleModel: e.target.value })} 
                      className="h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground rounded-xl" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Vehicle Year</label>
                  <Input 
                      placeholder="2024" 
                      value={formData.vehicleYear} 
                      onChange={(e) => setFormData({ ...formData, vehicleYear: e.target.value })} 
                      className="h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground rounded-xl" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">License Plate</label>
                  <Input 
                      placeholder="ABC-1234" 
                      value={formData.licensePlate} 
                      onChange={(e) => setFormData({ ...formData, licensePlate: e.target.value })} 
                      className="h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground rounded-xl" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Driver's License Number</label>
                  <Input 
                      placeholder="DL-12345" 
                      value={formData.licenseNumber} 
                      onChange={(e) => setFormData({ ...formData, licenseNumber: e.target.value })} 
                      className="h-14 bg-secondary border-border text-foreground placeholder:text-muted-foreground rounded-xl" 
                  />
                </div>
                
                {/* --- LICENSE UPLOAD SECTION --- */}
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">Driver's License Photo</label>
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleLicenseUpload} 
                    accept="image/*" 
                    className="hidden" 
                  />
                  
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all min-h-[120px] flex flex-col items-center justify-center ${
                      formData.licenseImage ? 'border-green-500 bg-green-500/5' : 'border-border bg-secondary hover:border-green-500/50'
                    }`}
                  >
                    {formData.licenseImage ? (
                      <div className="relative w-full">
                        <img 
                          src={formData.licenseImage} 
                          alt="License Preview" 
                          className="max-h-32 mx-auto rounded-lg shadow-sm" 
                        />
                        <div className="absolute top-0 right-0 p-1 bg-green-500 rounded-full">
                          <Edit3 className="w-4 h-4 text-black" />
                        </div>
                      </div>
                    ) : (
                      <>
                        <FileText className="w-8 h-8 text-muted-foreground mb-2" />
                        <p className="text-sm font-medium">Click to upload license image</p>
                        <p className="text-xs text-muted-foreground">JPG, PNG (Max 600KB)</p>
                      </>
                    )}
                  </div>
                </div>
                
                <Button 
                  type="button" 
                  onClick={handleRegister} 
                  disabled={isLoading} 
                  className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-bold rounded-xl mt-4"
                >
                  {isLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                  ) : 'Complete Registration'}
                </Button>
              </motion.div>
            )}
          </form>

          <p className="text-center mt-8 text-muted-foreground pb-4">
            Already have an account?{' '}
            <button onClick={() => setCurrentScreen('login')} className="text-green-500 hover:text-green-400 font-bold">
              Sign In
            </button>
          </p>
        </div>
      </div>
    </motion.div>
  );
}