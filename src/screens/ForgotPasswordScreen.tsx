import { useState } from 'react';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Mail, Send, CheckCircle, AlertCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppStore } from '@/store/appStore';
import { firebaseAuth } from '@/lib/firebase';
import { toast } from 'sonner';

export function ForgotPasswordScreen(props: any) {
  const { setCurrentScreen } = useAppStore();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState('');

  const validateEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) { setError('Please enter your email address'); return; }
    if (!validateEmail(email)) { setError('Please enter a valid email address'); return; }

    setIsLoading(true);

    try {
      // SDK calls "sendOobCode" endpoint internally
      await firebaseAuth.sendPasswordReset(email);
      setIsSent(true);
      toast.success('Password reset email sent!');
    } catch (err: any) {
      console.error('Password reset error:', err);
      
      // Error Handling based on Documentation Common Codes
      let errorMessage = 'Failed to send reset email. Please try again';
      switch (err.code) {
        case 'auth/user-not-found': // Maps to EMAIL_NOT_FOUND
          errorMessage = 'No account found with this email address';
          break;
        case 'auth/invalid-email': 
          errorMessage = 'Invalid email address';
          break;
        case 'auth/too-many-requests': 
          errorMessage = 'Too many attempts. Please try again later';
          break;
      }
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div {...props} className="h-full w-full flex flex-col bg-black text-white p-6">
      <div className="flex items-center gap-4 mb-6">
        <button onClick={() => setCurrentScreen('login')} className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center hover:bg-gray-700 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold">Forgot Password</h1>
      </div>

      <div className="flex-1 flex flex-col justify-center">
        {!isSent ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-md mx-auto w-full">
            <div className="flex justify-center mb-8">
              <div className="w-24 h-24 rounded-full bg-blue-500/20 flex items-center justify-center"><Mail className="w-12 h-12 text-blue-500" /></div>
            </div>

            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold mb-3">Reset Your Password</h2>
              <p className="text-gray-400">Enter your email address and we'll send you a link to reset your password</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm text-gray-400">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                  <Input
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`pl-12 h-14 bg-gray-900 border-gray-800 text-white placeholder:text-gray-600 focus:border-blue-500 focus:ring-blue-500 ${error ? 'border-red-500 focus:ring-red-500' : ''}`}
                    disabled={isLoading}
                  />
                </div>
                {error && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 text-red-500 text-sm">
                    <AlertCircle className="w-4 h-4" /><span>{error}</span>
                  </motion.div>
                )}
              </div>

              <Button type="submit" disabled={isLoading} className="w-full h-14 bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-xl">
                {isLoading ? (
                  <div className="flex items-center gap-3">
                    <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} className="w-5 h-5 border-2 border-white border-t-transparent rounded-full" />
                    <span>Sending...</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2"><Send className="w-5 h-5" /><span>Send Reset Link</span></div>
                )}
              </Button>
            </form>

            <p className="text-center mt-6 text-gray-400">
              Remember your password? <button onClick={() => setCurrentScreen('login')} className="text-blue-500 hover:text-blue-400 font-semibold">Sign In</button>
            </p>
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="max-w-md mx-auto w-full text-center">
            <div className="flex justify-center mb-8">
              <div className="w-24 h-24 rounded-full bg-green-500/20 flex items-center justify-center"><CheckCircle className="w-12 h-12 text-green-500" /></div>
            </div>
            <h2 className="text-2xl font-bold mb-3">Check Your Email</h2>
            <p className="text-gray-400 mb-2">We've sent a password reset link to</p>
            <p className="text-white font-semibold mb-6">{email}</p>
            <p className="text-sm text-gray-500 mb-8">Click the link in the email to reset your password. If you don't see it, check your spam folder.</p>
            <div className="space-y-3">
              <Button onClick={() => setCurrentScreen('login')} className="w-full h-14 bg-green-500 hover:bg-green-600 text-black font-bold rounded-xl">Back to Sign In</Button>
              <button onClick={() => { setIsSent(false); setEmail(''); setError(''); }} className="w-full h-14 text-gray-400 hover:text-white font-medium transition-colors">Didn't receive it? Try again</button>
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}