import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  auth,
  checkIsAdminUser,
  DEFAULT_CAMPAIGN_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  ensureUserProfile,
  fetchCampaignSettings,
  fetchMyEntitlement,
  fetchMyPromoUsage,
  fetchPaymentSettings,
  formatAuthErrorBn,
  googleProvider,
  isCampaignCurrentlyActive,
  isFirebaseConfigured,
  normalizeAuthIdentifier,
  testConnection,
  updateUserDisplayNameInFirestore,
} from '../lib/firebase';
import type { CampaignSettings, PaymentSettings, PromoUsage, UserEntitlement } from '../types';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  entitlement: UserEntitlement | null;
  hasLifetimeAccess: boolean;
  paymentSettings: PaymentSettings;
  campaignSettings: CampaignSettings;
  isCampaignActive: boolean;
  promoUsage: PromoUsage | null;
  remainingPromoLinks: number;
  authError: string;
  authNotice: string;
  signingIn: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signInWithCredentials: (identifier: string, password: string) => Promise<User | null>;
  registerWithCredentials: (
    displayName: string,
    identifier: string,
    password: string,
  ) => Promise<User | null>;
  sendResetEmail: (identifier: string) => Promise<boolean>;
  sendVerification: () => Promise<boolean>;
  updateDisplayName: (name: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  refreshEntitlement: () => Promise<UserEntitlement | null>;
  refreshPaymentSettings: () => Promise<PaymentSettings>;
  refreshCampaignSettings: () => Promise<CampaignSettings>;
  refreshPromoUsage: () => Promise<PromoUsage | null>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [campaignSettings, setCampaignSettings] = useState<CampaignSettings>(DEFAULT_CAMPAIGN_SETTINGS);
  const [promoUsage, setPromoUsage] = useState<PromoUsage | null>(null);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const refreshPaymentSettings = useCallback(async () => {
    const s = await fetchPaymentSettings();
    setPaymentSettings(s);
    return s;
  }, []);

  const refreshCampaignSettings = useCallback(async () => {
    const c = await fetchCampaignSettings();
    setCampaignSettings(c);
    return c;
  }, []);

  const refreshPromoUsage = useCallback(async (): Promise<PromoUsage | null> => {
    if (!isFirebaseConfigured || !auth?.currentUser) {
      setPromoUsage(null);
      return null;
    }
    const u = await fetchMyPromoUsage(auth.currentUser.uid);
    setPromoUsage(u);
    return u;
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
    void refreshCampaignSettings();
    void getRedirectResult(auth).catch((err) => {
      setAuthError(formatAuthErrorBn(err));
    });

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setEntitlement(null);
        setPromoUsage(null);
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

      const [adminFlag, ent, pUsage] = await Promise.all([
        checkIsAdminUser(nextUser.uid, nextUser.email, nextUser.emailVerified),
        fetchMyEntitlement(nextUser.uid).catch(() => null),
        fetchMyPromoUsage(nextUser.uid).catch(() => null),
      ]);
      setIsAdmin(adminFlag);
      setEntitlement(ent);
      setPromoUsage(pUsage);
      setAuthReady(true);
    });

    return () => unsub();
  }, [refreshPaymentSettings, refreshCampaignSettings]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError(
        'Netlify-তে Firebase Environment Variables এখনো সেট করা হয়নি অথবা নতুন করে Clear cache & deploy করা হয়নি।',
      );
      return null;
    }
    setSigningIn(true);
    setAuthError('');
    setAuthNotice('');
    try {
      const res = await signInWithPopup(auth, googleProvider);
      return res.user;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return null;
        } catch (redirErr) {
          setAuthError(formatAuthErrorBn(redirErr));
          return null;
        }
      }
      setAuthError(formatAuthErrorBn(err));
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInWithCredentials = useCallback(
    async (identifier: string, password: string): Promise<User | null> => {
      if (!isFirebaseConfigured || !auth) {
        setAuthError('Firebase কনফিগার করা হয়নি।');
        return null;
      }
      const cleanId = identifier.trim();
      if (cleanId.length < 3) {
        setAuthError('সঠিক ইউজার আইডি বা ইমেইল লিখুন।');
        return null;
      }
      if (password.length < 6) {
        setAuthError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
        return null;
      }
      setSigningIn(true);
      setAuthError('');
      setAuthNotice('');
      try {
        const { email } = normalizeAuthIdentifier(cleanId);
        const res = await signInWithEmailAndPassword(auth, email, password);
        return res.user;
      } catch (err) {
        setAuthError(formatAuthErrorBn(err));
        return null;
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const registerWithCredentials = useCallback(
    async (displayName: string, identifier: string, password: string): Promise<User | null> => {
      if (!isFirebaseConfigured || !auth) {
        setAuthError('Firebase কনফিগার করা হয়নি।');
        return null;
      }
      const cleanId = identifier.trim();
      const { email, isRealEmail, displayLabel } = normalizeAuthIdentifier(cleanId);
      if (!isRealEmail && displayLabel.length < 3) {
        setAuthError('ইউজার আইডি কমপক্ষে ৩ অক্ষরের (ইংরেজি অক্ষর বা সংখ্যা) হতে হবে।');
        return null;
      }
      if (password.length < 6) {
        setAuthError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
        return null;
      }

      setSigningIn(true);
      setAuthError('');
      setAuthNotice('');
      try {
        const res = await createUserWithEmailAndPassword(auth, email, password);
        const finalName = displayName.trim() || displayLabel || 'ব্যবহারকারী';
        await updateProfile(res.user, { displayName: finalName }).catch(() => undefined);
        await ensureUserProfile({
          uid: res.user.uid,
          displayName: finalName,
          email: res.user.email,
          photoURL: res.user.photoURL,
        }).catch(() => undefined);
        if (isRealEmail) {
          await sendEmailVerification(res.user).catch(() => undefined);
        }
        return res.user;
      } catch (err) {
        setAuthError(formatAuthErrorBn(err));
        return null;
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const sendResetEmail = useCallback(async (identifier: string): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth) return false;
    const { email, isRealEmail } = normalizeAuthIdentifier(identifier);
    if (!isRealEmail) {
      setAuthError('পাসওয়ার্ড রিসেট করতে আসল ইমেইল ঠিকানা দিতে হবে।');
      return false;
    }
    setAuthError('');
    setAuthNotice('');
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice('পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।');
      return true;
    } catch (err) {
      setAuthError(formatAuthErrorBn(err));
      return false;
    }
  }, []);

  const sendVerification = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth?.currentUser) return false;
    setAuthError('');
    setAuthNotice('');
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice('ভেরিফিকেশন ইমেইল পাঠানো হয়েছে! ইনবক্স/স্প্যাম চেক করে লিংকে ক্লিক করুন।');
      return true;
    } catch (err) {
      setAuthError(formatAuthErrorBn(err));
      return false;
    }
  }, []);

  const updateDisplayName = useCallback(async (name: string): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth?.currentUser) return false;
    const clean = name.trim().slice(0, 120);
    if (clean.length < 2) {
      setAuthError('নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
      return false;
    }
    setAuthError('');
    setAuthNotice('');
    try {
      await updateProfile(auth.currentUser, { displayName: clean });
      await updateUserDisplayNameInFirestore(auth.currentUser.uid, clean);
      setAuthNotice('প্রোফাইল নাম আপডেট হয়েছে।');
      // Refresh user state reference
      setUser(auth.currentUser ? Object.assign(Object.create(Object.getPrototypeOf(auth.currentUser)), auth.currentUser) : null);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'নাম আপডেট করা যায়নি।');
      return false;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError('');
    setAuthNotice('');
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
    setUser(null);
    setIsAdmin(false);
    setEntitlement(null);
    setPromoUsage(null);
  }, []);

  const hasLifetimeAccess = Boolean(entitlement?.lifetimeAccess || isAdmin);
  const isCampaignActive = isCampaignCurrentlyActive(campaignSettings);
  const usedPromoCount = promoUsage?.count || 0;
  const remainingPromoLinks = isCampaignActive
    ? Math.max(0, campaignSettings.maxFreeGifts - usedPromoCount)
    : 0;

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        isAdmin,
        entitlement,
        hasLifetimeAccess,
        paymentSettings,
        campaignSettings,
        isCampaignActive,
        promoUsage,
        remainingPromoLinks,
        authError,
        authNotice,
        signingIn,
        signInWithGoogle,
        signInWithCredentials,
        registerWithCredentials,
        sendResetEmail,
        sendVerification,
        updateDisplayName,
        signOutUser,
        refreshEntitlement,
        refreshPaymentSettings,
        refreshCampaignSettings,
        refreshPromoUsage,
        clearAuthError: () => {
          setAuthError('');
          setAuthNotice('');
        },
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
