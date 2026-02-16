import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, CreditCard, Plus, Banknote, Trash2, Check, Moon, Sun, Loader2,
  ShieldCheck, AlertTriangle 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';

// Firebase Imports
import { db, auth } from '@/lib/firebase';
import { 
  collection, doc, addDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp 
} from 'firebase/firestore';

interface PaymentMethod {
  id: string;
  type: 'card' | 'cash';
  name: string;
  last4?: string;
  expiry?: string;
  isDefault: boolean;
}

export function WalletScreen(props: any) {
  // FIX: Added userRole to handle smart back-routing
  const { setCurrentScreen, userRole } = useAppStore();
  
  // UI States
  const [showAddCard, setShowAddCard] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [methodToDelete, setMethodToDelete] = useState<PaymentMethod | null>(null);
  const [isDark, setIsDark] = useState(true);
  const [isLoading, setIsLoading] = useState(false); 
  
  // Data States
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [newCard, setNewCard] = useState({ number: '', expiry: '', cvv: '', name: '' });

  const userId = auth.currentUser?.uid;

  // 1. INITIALIZATION
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  // 2. FETCH CARDS
  useEffect(() => {
    if (!userId) return;
    const methodsUnsub = onSnapshot(
      query(collection(db, `users/${userId}/paymentMethods`), orderBy('createdAt', 'desc')), 
      (snapshot) => {
        setPaymentMethods(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as PaymentMethod[]);
      }
    );
    return () => methodsUnsub();
  }, [userId]);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.classList.toggle('dark');
  };

  // 3. ADD CARD HANDLER
  const handleAddCard = async () => {
    if (!userId) return;
    if (newCard.number.length < 16) {
      toast.error('Invalid card number');
      return;
    }
    setIsLoading(true);
    try {
      await addDoc(collection(db, `users/${userId}/paymentMethods`), {
        type: 'card',
        name: newCard.name || 'Personal Card',
        last4: newCard.number.slice(-4),
        expiry: newCard.expiry,
        isDefault: paymentMethods.length === 0, 
        createdAt: serverTimestamp(),
        userId: userId
      });
      setShowAddCard(false);
      setNewCard({ number: '', expiry: '', cvv: '', name: '' });
      toast.success('Card linked successfully!');
    } catch (error) {
      toast.error('Security block: Could not save card.');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. DELETE LOGIC (Trigger Modal)
  const initiateDelete = (method: PaymentMethod) => {
    setMethodToDelete(method);
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!userId || !methodToDelete) return;
    setIsLoading(true);
    try {
      await deleteDoc(doc(db, `users/${userId}/paymentMethods`, methodToDelete.id));
      toast.success('Method removed');
      setShowDeleteConfirm(false);
      setMethodToDelete(null);
    } catch (error) {
      toast.error('Action failed');
    } finally {
      setIsLoading(false);
    }
  };

  // SMART BACK ROUTING HANDLER
  const handleBack = () => {
    setCurrentScreen(userRole === 'driver' ? 'driver-dashboard' : 'home');
  };

  return (
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full bg-background/95 backdrop-blur-xl flex items-center justify-center p-4 z-[99] overflow-hidden"
    >
      <div className="w-full max-w-[480px] h-full max-h-[80vh] bg-card text-card-foreground rounded-[2.5rem] flex flex-col relative overflow-hidden border-2 border-green-500/30 shadow-[0_0_50px_-10px_rgba(34,197,94,0.3)]">
        
        {/* HEADER */}
        <div className="flex items-center justify-between p-6 bg-card/95 border-b border-border shrink-0 z-30">
          <div className="flex items-center gap-4">
            {/* FIX: Using smart back handler here */}
            <button onClick={handleBack} className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all active:scale-90">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="text-xl font-black tracking-tighter uppercase">Payment</h1>
          </div>
          <button onClick={toggleTheme} className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border">
            {isDark ? <Moon className="w-5 h-5 text-blue-400" /> : <Sun className="w-5 h-5 text-orange-500" />}
          </button>
        </div>

        {/* CONTENT */}
        <div className="flex-1 overflow-y-auto px-6 pb-6 custom-scrollbar pt-6 space-y-6">
          <div className="bg-green-500/10 border border-green-500/20 rounded-3xl p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-green-500 flex items-center justify-center shrink-0">
               <ShieldCheck className="w-6 h-6 text-black" />
            </div>
            <div>
              <p className="text-[10px] font-black text-green-500 uppercase tracking-widest">Security Active</p>
              <p className="text-xs text-muted-foreground leading-tight">Your data is managed against User ID: {userId?.slice(0,8)}...</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Saved Methods</h3>
              <button onClick={() => setShowAddCard(true)} className="text-green-500 text-[10px] font-black uppercase flex items-center gap-1 hover:underline">
                <Plus className="w-3 h-3" /> Add Card
              </button>
            </div>

            <div className="space-y-3 pb-10">
              {/* Cash Option */}
              <div className="p-5 rounded-[2rem] border border-border bg-secondary/30 flex items-center gap-4 group">
                <div className="w-12 h-12 rounded-xl bg-card border border-border flex items-center justify-center">
                  <Banknote className="w-6 h-6 text-green-500" />
                </div>
                <div className="flex-1">
                  <p className="font-black text-sm uppercase tracking-tighter text-foreground">Cash Payment</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Default option enabled</p>
                </div>
                <div className="w-6 h-6 rounded-full bg-green-500/20 flex items-center justify-center"><Check className="w-3 h-3 text-green-500" /></div>
              </div>

              {/* Dynamic Cards */}
              <AnimatePresence mode="popLayout">
                {paymentMethods.map((method) => (
                  <motion.div 
                    key={method.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, x: 20 }}
                    className="p-5 rounded-[2rem] border border-border bg-secondary/30 flex items-center gap-4"
                  >
                    <div className="w-12 h-12 rounded-xl bg-card border border-border flex items-center justify-center">
                      <CreditCard className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate">{method.name}</p>
                      <p className="text-[11px] text-muted-foreground font-mono tracking-widest">**** {method.last4}</p>
                    </div>
                    <button 
                      onClick={() => initiateDelete(method)}
                      className="w-10 h-10 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white transition-all flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* --- ADD CARD MODAL --- */}
        <AnimatePresence>
          {showAddCard && (
            <div className="absolute inset-0 z-[100] flex items-end justify-center">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setShowAddCard(false)} />
              <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="relative w-full bg-card rounded-t-[3rem] border-t-2 border-green-500/50 p-8 shadow-2xl space-y-5">
                <div className="w-12 h-1.5 bg-secondary rounded-full mx-auto" />
                <h3 className="text-2xl font-black tracking-tighter uppercase px-2">Link Card</h3>
                <input type="text" placeholder="Card Number" value={newCard.number} onChange={e => setNewCard({...newCard, number: e.target.value})} className="w-full h-14 px-5 bg-secondary rounded-2xl border border-border outline-none focus:ring-2 focus:ring-green-500 font-mono tracking-widest" maxLength={16} />
                <div className="grid grid-cols-2 gap-4">
                  <input type="text" placeholder="MM/YY" value={newCard.expiry} onChange={e => setNewCard({...newCard, expiry: e.target.value})} className="w-full h-14 px-5 bg-secondary rounded-2xl border border-border outline-none font-mono text-center" maxLength={5} />
                  <input type="password" placeholder="CVV" value={newCard.cvv} onChange={e => setNewCard({...newCard, cvv: e.target.value})} className="w-full h-14 px-5 bg-secondary rounded-2xl border border-border outline-none font-mono text-center" maxLength={3} />
                </div>
                <input type="text" placeholder="Full Name" value={newCard.name} onChange={e => setNewCard({...newCard, name: e.target.value})} className="w-full h-14 px-5 bg-secondary rounded-2xl border border-border outline-none font-bold uppercase" />
                <Button onClick={handleAddCard} disabled={isLoading} className="w-full h-16 bg-green-500 hover:bg-green-600 text-black font-black uppercase tracking-widest rounded-[1.5rem]">
                   {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : "Link Securely"}
                </Button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* --- DELETE CONFIRMATION MODAL --- */}
        <AnimatePresence>
          {showDeleteConfirm && (
            <div className="absolute inset-0 z-[110] flex items-center justify-center p-6">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/90 backdrop-blur-md" onClick={() => setShowDeleteConfirm(false)} />
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                className="relative w-full bg-card rounded-[2.5rem] border-2 border-red-500/30 p-8 shadow-2xl text-center space-y-6"
              >
                <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mx-auto border-2 border-red-500/20">
                   <AlertTriangle className="w-10 h-10 text-red-500" />
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase tracking-tighter">Remove Card?</h3>
                  <p className="text-sm text-muted-foreground mt-2">Are you sure you want to delete the card ending in <span className="font-mono font-bold text-foreground">**** {methodToDelete?.last4}</span>?</p>
                </div>
                <div className="flex flex-col gap-3">
                  <Button 
                    onClick={confirmDelete} 
                    disabled={isLoading}
                    className="w-full h-14 bg-red-500 hover:bg-red-600 text-white font-black uppercase tracking-widest rounded-2xl"
                  >
                    {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Confirm Delete"}
                  </Button>
                  <button 
                    onClick={() => setShowDeleteConfirm(false)}
                    className="w-full h-14 bg-secondary text-foreground font-bold uppercase tracking-widest rounded-2xl hover:bg-secondary/80 transition-all"
                  >
                    Cancel
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

      </div>
    </motion.div>
  );
}