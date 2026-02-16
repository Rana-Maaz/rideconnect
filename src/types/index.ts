export type UserRole = 'rider' | 'passenger' | null;

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatar?: string;
  role: UserRole;
  rating: number;
  totalRides: number;
  createdAt: Date;
}

export interface Location {
  lat: number;
  lng: number;
  address: string;
  name?: string;
}

export interface Ride {
  id: string;
  passengerId: string;
  riderId?: string;
  pickup: Location;
  destination: Location;
  status: 'searching' | 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';
  fare: number;
  suggestedFare?: number;
  distance: number;
  duration: number;
  createdAt: Date;
  completedAt?: Date;
  vehicleType: 'economy' | 'comfort' | 'premium' | 'delivery';
}

export interface Delivery {
  id: string;
  senderId: string;
  riderId?: string;
  pickup: Location;
  destination: Location;
  status: 'searching' | 'accepted' | 'picked_up' | 'in_transit' | 'delivered' | 'cancelled';
  fare: number;
  packageSize: 'small' | 'medium' | 'large';
  description: string;
  recipientName: string;
  recipientPhone: string;
  createdAt: Date;
}

export interface ChatMessage {
  id: string;
  rideId: string;
  senderId: string;
  senderName: string;
  message: string;
  timestamp: Date;
  type: 'text' | 'image' | 'location';
}

export interface VehicleType {
  id: string;
  name: string;
  icon: string;
  baseFare: number;
  perKmRate: number;
  eta: number;
  capacity: number;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: Date;
}

export interface PaymentMethod {
  id: string;
  type: 'card' | 'cash' | 'wallet';
  name: string;
  last4?: string;
  isDefault: boolean;
}

export interface Wallet {
  balance: number;
  currency: string;
  transactions: Transaction[];
}

export interface Transaction {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  description: string;
  timestamp: Date;
}
