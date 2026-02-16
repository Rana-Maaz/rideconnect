import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// --- Type Definitions ---

export type UserRole = 'rider' | 'driver' | 'admin' | null;

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  rating?: number;
  totalRides?: number;
  avatar?: string;
  [key: string]: any;
}

export interface Location {
  lat: number;
  lng: number;
  address: string;
}

export interface Ride {
  id: string;
  passengerId: string;
  passengerName?: string;
  driverId?: string;
  driverName?: string;
  pickup: Location;
  destination: Location;
  dropoff?: Location; // Alias for destination
  fare: number;
  status: 'pending' | 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled' | 'chat_only';
  date?: Date;
  createdAt?: any;
  vehicleType?: string;
  rating?: number;
}

export interface Delivery {
  id: string;
  senderId: string;
  pickup: Location;
  dropoff: Location;
  packageSize: 'small' | 'medium' | 'large';
  status: 'pending' | 'assigned' | 'picked_up' | 'delivered';
}

export interface ChatMessage {
  id: string;
  text: string;
  senderId: string;
  timestamp: number | Date;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  read: boolean;
  type: 'info' | 'success' | 'warning' | 'error' | 'offer' | 'chat';
  timestamp?: Date;
  createdAt?: any;
  offerAmount?: number;
  text?: string;       // Fallback for message
  senderName?: string; // Fallback for title
}

export interface PaymentMethod {
  id: string;
  type: 'card' | 'cash' | 'wallet';
  name: string;
  last4?: string;
  isDefault: boolean;
}

export interface Transaction {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  description: string;
  timestamp: Date;
}

export interface Wallet {
  balance: number;
  currency: string;
  transactions: Transaction[];
}

// --- State Interface ---

interface AppState {
  // User State
  user: User | null;
  userRole: UserRole;
  isAuthenticated: boolean;
  
  // App State
  currentScreen: string;
  notifications: Notification[];
  
  // Ride State
  currentRide: Ride | null;
  rideHistory: Ride[];
  activeRides: Ride[]; 
  
  // Delivery State
  currentDelivery: Delivery | null;
  deliveryHistory: Delivery[];
  
  // Chat State
  messages: ChatMessage[];
  
  // Location State
  currentLocation: Location | null;
  
  // Payment State
  paymentMethods: PaymentMethod[];
  wallet: Wallet;
  
  // Actions
  setUserRole: (role: UserRole) => void;
  login: (user: User) => void;
  logout: () => void;
  setCurrentScreen: (screen: string) => void;
  
  setCurrentRide: (ride: Ride | null) => void;
  setCurrentDelivery: (delivery: Delivery | null) => void;
  
  addMessage: (message: ChatMessage) => void;
  setCurrentLocation: (location: Location | null) => void;
  
  addNotification: (notification: Notification) => void;
  setNotifications: (notifications: Notification[]) => void;
  markNotificationRead: (id: string) => void;
  markNotificationsRead: () => void;
  
  updateUser: (user: Partial<User>) => void;
  addRideToHistory: (ride: Ride) => void;
  cancelRide: (rideId: string, reason: string) => void;
  
  addPaymentMethod: (method: PaymentMethod) => void;
  updateWallet: (wallet: Partial<Wallet>) => void;
}

// --- Initial Data ---

const initialWallet: Wallet = {
  balance: 150.00,
  currency: 'USD',
  transactions: []
};

const initialPaymentMethods: PaymentMethod[] = [
  { id: '1', type: 'card', name: 'Visa', last4: '4242', isDefault: true },
  { id: '2', type: 'cash', name: 'Cash', isDefault: false }
];

// --- Store Implementation ---

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      userRole: null,
      isAuthenticated: false,
      currentScreen: 'role-selector',
      notifications: [],
      currentRide: null,
      rideHistory: [],
      activeRides: [],
      currentDelivery: null,
      deliveryHistory: [],
      messages: [],
      currentLocation: null,
      paymentMethods: initialPaymentMethods,
      wallet: initialWallet,

      setUserRole: (role) => set({ userRole: role }),
      
      login: (user) => set({ 
        user: user, 
        isAuthenticated: true,
        userRole: user.role 
      }),
      
      logout: () => set({ 
        user: null,
        isAuthenticated: false, 
        userRole: null,
        currentScreen: 'login', 
        currentRide: null,
        currentDelivery: null
      }),
      
      setCurrentScreen: (screen) => set({ currentScreen: screen }),
      setCurrentRide: (ride) => set({ currentRide: ride }),
      setCurrentDelivery: (delivery) => set({ currentDelivery: delivery }),
      addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),
      setCurrentLocation: (location) => set({ currentLocation: location }),
      
      addNotification: (notification) => set((state) => ({
        notifications: [notification, ...state.notifications]
      })),
      
      setNotifications: (notifications) => set({ notifications }),

      markNotificationRead: (id) => set((state) => ({
        notifications: state.notifications.map(n => 
          n.id === id ? { ...n, read: true } : n
        )
      })),

      markNotificationsRead: () => set((state) => ({
        notifications: state.notifications.map(n => ({ ...n, read: true }))
      })),
      
      updateUser: (userData) => set((state) => ({
        user: state.user ? { ...state.user, ...userData } : null
      })),
      
      addRideToHistory: (ride) => set((state) => ({
        rideHistory: [ride, ...state.rideHistory]
      })),
      
      cancelRide: (rideId, reason) => set((state) => ({
        currentRide: state.currentRide?.id === rideId 
          ? { ...state.currentRide, status: 'cancelled' }
          : state.currentRide,
        rideHistory: state.rideHistory.map(r =>
          r.id === rideId ? { ...r, status: 'cancelled', cancellationReason: reason } : r
        )
      })),
      
      addPaymentMethod: (method) => set((state) => ({
        paymentMethods: [...state.paymentMethods, method]
      })),
      
      updateWallet: (walletData) => set((state) => ({
        wallet: { ...state.wallet, ...walletData }
      }))
    }),
    {
      name: 'rideConnect-storage',
      // --- THE FIX: We save absolutely EVERYTHING needed for all features ---
      partialize: (state) => ({
        user: state.user,
        userRole: state.userRole,
        isAuthenticated: state.isAuthenticated,
        currentScreen: state.currentScreen,
        currentRide: state.currentRide,
        currentDelivery: state.currentDelivery, // Protects package deliveries
        currentLocation: state.currentLocation, // Stops the map from jumping wildly on refresh
        rideHistory: state.rideHistory,
        activeRides: state.activeRides,         // Protects multiple active rides
        deliveryHistory: state.deliveryHistory,
        wallet: state.wallet,
        paymentMethods: state.paymentMethods
        // We INTENTIONALLY leave out 'notifications' and 'messages' so Firebase always gets the freshest ones directly from the DB on load!
      })
    }
  )
);