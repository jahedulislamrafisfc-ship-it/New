import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  auth,
  checkIsAdminUser,
  DEFAULT_PAYMENT_SETTINGS,
  ensureUserProfile,
  fetchMyEntitlement,
  fetchPaymentSettings,
  googleProvider,
  isFirebaseConfigured,
  testConnection,
} from '../lib/firebase';
import type { PaymentSettings, UserEntitlement } from '../types';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  entitlement: UserEntitlement | null;
  hasLifetimeAccess: boolean;
  paymentSettings: PaymentSettings;
  authError: string;
  signingIn: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  refreshEntitlement: () => Promise<UserEntitlement | null>;
  refreshPaymentSettings: () => Promise<PaymentSettings>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const refreshPaymentSettings = useCallback(async () => {
    const s = await fetchPaymentSettings();
    setPaymentSettings(s);
    return s;
  }, []);

  const refreshEntitlement = useCallback(async (): Promise<UserEntitlement | null> => {
    if (!isFirebaseConfigured || !auth?.currentUser) {
      setEntitlement(null);
      return null;
    }
    try {
      const ent = await fetchMyEntitlement(auth.currentUser.uid);
      setEntitlement(ent);
      return ent;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    void testConnection();
    void refreshPaymentSettings();

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setEntitlement(null);
        setAuthReady(true);
        return;
      }

      try {
        await ensureUserProfile({
          uid: nextUser.uid,
          displayName: nextUser.displayName,
          email: nextUser.email,
          photoURL: nextUser.photoURL,
        });
      } catch {
        // Non-blocking profile sync error
      }

      const [adminFlag, ent] = await Promise.all([
        checkIsAdminUser(nextUser.uid, nextUser.email, nextUser.emailVerified),
        fetchMyEntitlement(nextUser.uid).catch(() => null),
      ]);
      setIsAdmin(adminFlag);
      setEntitlement(ent);
      setAuthReady(true);
    });

    return () => unsub();
  }, [refreshPaymentSettings]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError(
        'Netlify-তে Firebase Environment Variables এখনো সেট করা হয়নি অথবা নতুন করে Clear cache & deploy করা হয়নি।',
      );
      return null;
    }
    setSigningIn(true);
    setAuthError('');
    try {
      const res = await signInWithPopup(auth, googleProvider);
      return res.user;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('লগইন পপআপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন।');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('ব্রাউজার পপআপ ব্লক করেছে—পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।');
      } else {
        setAuthError('Google লগইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।');
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError('');
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
    setUser(null);
    setIsAdmin(false);
    setEntitlement(null);
  }, []);

  const hasLifetimeAccess = Boolean(entitlement?.lifetimeAccess || isAdmin);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        isAdmin,
        entitlement,
        hasLifetimeAccess,
        paymentSettings,
        authError,
        signingIn,
        signInWithGoogle,
        signOutUser,
        refreshEntitlement,
        refreshPaymentSettings,
        clearAuthError: () => setAuthError(''),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
