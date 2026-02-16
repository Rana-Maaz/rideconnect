import { initializeApp } from 'firebase/app';
import { getAnalytics } from "firebase/analytics";
import { getFirestore } from "firebase/firestore";
import { 
  getAuth, 
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  type User as FirebaseUser
} from 'firebase/auth';

// Use Environment Variables if available, otherwise fall back to hardcoded strings
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyCVdPFPPFFoBXF490_RBYBP0C5CAjI4Aio",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "rideconnect-325ab.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "rideconnect-325ab",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "rideconnect-325ab.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "755727099254",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:755727099254:web:b747ea2068307b238e0657",
  measurementId: "G-Y5DS52W9Q6"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Analytics only works in browser environments
export const analytics = typeof window !== 'undefined' ? getAnalytics(app) : null; 

// Helper object for Auth actions
export const firebaseAuth = {
  register: async (email: string, password: string, name: string) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    if (userCredential.user) {
      await updateProfile(userCredential.user, { displayName: name });
    }
    return userCredential.user;
  },
  login: async (email: string, password: string) => {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    return userCredential.user;
  },
  logout: async () => {
    await signOut(auth);
  },
  sendPasswordReset: async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  },
  getCurrentUser: (): FirebaseUser | null => {
    return auth.currentUser;
  },
  onAuthStateChanged: (callback: (user: FirebaseUser | null) => void) => {
    return onAuthStateChanged(auth, callback);
  }
};

export default app;