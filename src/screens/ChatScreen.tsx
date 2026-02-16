import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, Send, CheckCheck, Loader2, DollarSign, User, CheckCircle2
} from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { toast } from 'sonner';
import { db, auth } from '@/lib/firebase';
import { 
  collection, addDoc, query, where, orderBy, onSnapshot, 
  serverTimestamp, updateDoc, doc 
} from 'firebase/firestore';

interface Message {
  id: string;
  text: string;
  senderId: string;
  type: 'text' | 'offer';
  offerAmount?: number;
  isAccepted?: boolean; 
  timestamp: Date;
  read: boolean;
}

export function ChatScreen(props: any) {
  const { setCurrentScreen, currentRide, userRole, user } = useAppStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  if (!currentRide || !currentRide.id) {
    return (
      <div className="fixed inset-0 bg-background flex flex-col items-center justify-center z-[100]">
        <Loader2 className="w-10 h-10 animate-spin text-green-500 mb-4" />
        <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest">Loading Session...</p>
        <button 
          onClick={() => setCurrentScreen(userRole === 'driver' ? 'driver-dashboard' : 'home')}
          className="mt-8 text-xs font-bold text-red-500 hover:underline"
        >
          Cancel
        </button>
      </div>
    );
  }

  const rideData = currentRide as any;
  const chatPartnerName = userRole === 'rider' 
    ? (rideData.driverName || 'Driver') 
    : (rideData.passengerName || 'Passenger');

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => { scrollToBottom(); }, [messages]);

  // --- SAFE REAL-TIME MESSAGE LISTENER ---
  useEffect(() => {
    if (!auth.currentUser || !currentRide?.id) return;
    
    const q = query(
      collection(db, 'messages'),
      where('rideId', '==', currentRide.id),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedMessages = snapshot.docs.map(docSnapshot => {
        const data = docSnapshot.data();

        let timeDisplay = new Date();
        if (data.createdAt?.toDate) {
            timeDisplay = data.createdAt.toDate();
        } else if (data.createdAt === null) {
            timeDisplay = new Date();
        }

        return {
          id: docSnapshot.id,
          text: data.text || '',
          senderId: data.senderId,
          type: data.type || 'text',
          offerAmount: data.offerAmount,
          isAccepted: data.isAccepted || false,
          timestamp: timeDisplay,
          read: data.read || false,
        } as Message;
      });
      
      setMessages(fetchedMessages);
    }, (error) => {
        console.error("CHAT ERROR:", error);
    });

    return () => unsubscribe();
  }, [currentRide.id]);

  const handleSend = async () => {
    if (!inputText.trim() || !auth.currentUser) return;
    
    const textToSend = inputText;
    setInputText(''); 

    const recipientId = userRole === 'driver' ? rideData.passengerId : rideData.driverId;
    const myRealName = user?.name || auth.currentUser.displayName || (userRole === 'driver' ? 'Driver' : 'Passenger');

    try {
      // 1. Save to global messages collection
      await addDoc(collection(db, 'messages'), {
        rideId: currentRide.id,
        text: textToSend,
        senderId: auth.currentUser.uid,
        senderName: myRealName,
        receiverId: recipientId || 'unknown',
        type: 'text',
        createdAt: serverTimestamp(),
        read: false
      });

      // 2. Save to recipient's notifications to trigger the Recent Chats modal
      if (recipientId) {
        await addDoc(collection(db, `users/${recipientId}/notifications`), {
            title: myRealName,
            message: textToSend,
            senderName: myRealName,
            text: textToSend, 
            type: 'chat',
            rideId: currentRide.id,
            senderId: auth.currentUser.uid,
            receiverId: recipientId,
            read: false,
            createdAt: serverTimestamp()
        });
      }
    } catch (error) {
      console.error("Send Failed:", error);
      toast.error("Message failed to send");
      setInputText(textToSend); 
    }
  };

  const handleAcceptOffer = async (amount: number, messageId: string) => {
      try {
        await updateDoc(doc(db, 'rides', currentRide.id), {
            fare: amount,
        });

        await updateDoc(doc(db, 'messages', messageId), {
            isAccepted: true
        });

        const myRealName = user?.name || auth.currentUser?.displayName || 'System';

        await addDoc(collection(db, 'messages'), {
            rideId: currentRide.id,
            text: `Offer accepted! New fare: PKR ${amount}`,
            senderId: auth.currentUser!.uid,
            senderName: myRealName,
            type: 'text',
            createdAt: serverTimestamp(),
            read: false
        });

        toast.success(`Fare updated to PKR ${amount}`);
        
      } catch (error) {
          console.error("Accept Error", error);
          toast.error("Failed to accept offer");
      }
  };

  return (
    <motion.div 
      {...props} 
      className="fixed inset-0 w-full h-full bg-background/95 backdrop-blur-xl flex items-center justify-center p-4 z-[99] overflow-hidden"
    >
      <div className="w-full max-w-[480px] h-full max-h-[85vh] bg-card text-card-foreground rounded-[2.5rem] flex flex-col relative overflow-hidden border-2 border-green-500/30 shadow-[0_0_50px_-10px_rgba(34,197,94,0.3)]">
        
        <div className="flex items-center justify-between p-5 bg-card/95 border-b border-border shrink-0 z-30">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setCurrentScreen(userRole === 'driver' ? 'driver-dashboard' : 'home')} 
              className="w-10 h-10 rounded-2xl bg-secondary flex items-center justify-center border border-border hover:bg-secondary/80 transition-all"
            >
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center border border-border">
                    <User className="w-5 h-5" />
                </div>
                <div>
                    <h1 className="text-sm font-black tracking-tight uppercase">{chatPartnerName}</h1>
                    <div className="flex items-center gap-1.5">
                        <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                        <p className="text-[10px] font-bold text-green-500 uppercase tracking-widest">Online</p>
                    </div>
                </div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 custom-scrollbar bg-secondary/5 space-y-4">
          <AnimatePresence initial={false}>
            {messages.map((msg) => {
              const isMe = msg.senderId === auth.currentUser?.uid;
              
              if (msg.type === 'offer' && !isMe) {
                  if (msg.isAccepted) {
                      return (
                          <motion.div key={msg.id} className="flex justify-center w-full py-2 opacity-50">
                              <div className="flex items-center gap-2 px-4 py-2 bg-secondary/50 rounded-full border border-border">
                                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                                  <span className="text-xs font-bold text-muted-foreground">Offer Accepted: PKR {msg.offerAmount}</span>
                              </div>
                          </motion.div>
                      );
                  }

                  return (
                    <motion.div 
                        key={msg.id} 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="flex justify-center w-full py-2"
                    >
                        <div className="w-3/4 bg-card border-2 border-green-500/50 rounded-3xl p-5 shadow-[0_0_30px_-10px_rgba(34,197,94,0.3)] relative overflow-hidden group">
                            <div className="absolute top-0 right-0 p-3 opacity-10">
                                <DollarSign className="w-12 h-12" />
                            </div>
                            <div className="text-center relative z-10">
                                <p className="text-[10px] font-black text-green-500 uppercase tracking-[0.2em] mb-1">Fare Proposal</p>
                                <h3 className="text-3xl font-black text-foreground tracking-tighter mb-1">
                                    <span className="text-lg align-top opacity-50 mr-1">PKR</span>
                                    {msg.offerAmount}
                                </h3>
                                <p className="text-xs text-muted-foreground mb-4">Driver suggested a new fare</p>
                                
                                <button 
                                    onClick={() => handleAcceptOffer(msg.offerAmount!, msg.id)}
                                    className="w-full py-3 bg-green-500 text-black font-black rounded-xl text-xs uppercase tracking-widest hover:bg-green-400 transition-all shadow-lg active:scale-95"
                                >
                                    Accept Offer
                                </button>
                            </div>
                        </div>
                    </motion.div>
                  );
              }

              return (
                <motion.div 
                    key={msg.id} 
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[75%] p-4 rounded-2xl text-sm font-medium leading-relaxed shadow-sm relative ${
                    isMe 
                      ? 'bg-green-500 text-black rounded-tr-none' 
                      : 'bg-card border border-border text-foreground rounded-tl-none'
                  }`}>
                    {msg.text}
                    <div className={`flex justify-end items-center gap-1 mt-1 text-[9px] font-bold uppercase tracking-wider ${isMe ? 'text-black/60' : 'text-muted-foreground/60'}`}>
                        {msg.timestamp.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        {isMe && (
                          <div className="ml-1 flex items-center">
                            <CheckCheck className={`w-3 h-3 ${msg.read ? 'text-blue-500' : 'text-black/40'}`} />
                          </div>
                        )}
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 bg-card border-t border-border shrink-0">
          <div className="flex items-center gap-2 bg-secondary/50 p-2 rounded-[1.5rem] border border-border focus-within:border-green-500/50 focus-within:bg-secondary transition-all">
            <input 
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSend()}
              placeholder="Type a message..."
              className="flex-1 bg-transparent px-4 py-2 outline-none text-sm font-medium placeholder:text-muted-foreground text-foreground"
            />
            <button 
              onClick={handleSend}
              className={`p-3 rounded-xl transition-all ${
                  inputText.trim() 
                    ? 'bg-green-500 text-black shadow-lg shadow-green-500/20' 
                    : 'bg-card text-muted-foreground hover:bg-secondary'
              }`}
            >
              <Send className="w-5 h-5" /> 
            </button>
          </div>
        </div>

      </div>
    </motion.div>
  );
}