import { useEffect } from 'react';
import { useAppStore } from '@/store/appStore';
import { db, auth } from '@/lib/firebase';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';

export function useRideListeners() {
  const { user, setCurrentScreen, setCurrentRide, currentRide, setNotifications } = useAppStore();

  useEffect(() => {
    if (!auth.currentUser || !user?.id) return;

    const userId = auth.currentUser.uid;
    const isDriver = user?.role === 'driver';

    console.log("🎧 STARTING LISTENERS for:", userId);

    // --- A. NOTIFICATION LISTENER ---
    // We listen to the user's specific notification subcollection.
    // Ensure that when you send a message in ChatScreen, you also add a doc here.
    const notificationsRef = collection(db, `users/${userId}/notifications`);
    const qNotifs = query(notificationsRef, orderBy('createdAt', 'desc'));

    const unsubNotifs = onSnapshot(qNotifs, (snapshot) => {
      const fetchedNotifs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      console.log("🔔 New Notifications Received:", fetchedNotifs.length);
      // @ts-ignore
      setNotifications(fetchedNotifs);
    }, (err) => console.error("Notif Error:", err));

    // --- B. RIDE LISTENER ---
    let qRide;
    if (isDriver) {
      qRide = query(
        collection(db, 'rides'),
        where('driverId', '==', userId),
        where('status', 'in', ['accepted', 'arrived', 'in_progress'])
      );
    } else {
      qRide = query(
        collection(db, 'rides'),
        where('passengerId', '==', userId),
        where('status', 'in', ['pending', 'accepted', 'arrived', 'in_progress', 'chat_only']),
        orderBy('createdAt', 'desc')
      );
    }

    const unsubRide = onSnapshot(qRide, (snapshot) => {
      if (!snapshot.empty) {
        const doc = snapshot.docs[0];
        const rideData = { id: doc.id, ...doc.data() } as any;
        setCurrentRide(rideData);

        const status = rideData.status;
        if (status === 'chat_only' || status === 'pending') return;

        if (isDriver || ['accepted', 'arrived', 'in_progress'].includes(status)) {
          setCurrentScreen('active-ride');
        }
      } else {
        if (currentRide && ['pending', 'accepted', 'arrived', 'in_progress'].includes((currentRide as any).status)) {
          setCurrentRide(null);
        }
      }
    }, (error) => {
      console.error("Ride Listener Error:", error);
    });

    return () => {
      unsubNotifs();
      unsubRide();
    };
  }, [user?.id, user?.role, setNotifications, setCurrentRide, setCurrentScreen]);
}