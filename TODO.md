# Backend Update Plan

## Models to Update/Create
- [ ] Update UserModel.js - Add rating, totalRides, walletBalance, isOnline, vehicle fields
- [ ] Update RideModel.js - Add vehicleType, suggestedFare, duration, paymentMethod, type field for rides/deliveries
- [ ] Create ChatMessageModel.js - For chat functionality
- [ ] Create NotificationModel.js - For notifications
- [ ] Create TransactionModel.js - For wallet transactions
- [ ] Create DeliveryModel.js - Separate model for deliveries (or extend RideModel)

## Routes to Update/Create
- [ ] Update userRoutes.js - Add endpoints for profile updates, wallet, notifications
- [ ] Update rideRoutes.js - Add delivery support, chat endpoints, status updates
- [ ] Create chatRoutes.js - For chat messages
- [ ] Create notificationRoutes.js - For notifications
- [ ] Create walletRoutes.js - For wallet and transactions

## Server Configuration
- [ ] Update server.js - Add new route imports and middleware

## Testing
- [ ] Test all endpoints work with frontend
- [ ] Ensure data consistency between frontend types and backend models
