import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type {
  CampaignSettings,
  CustomPaymentMethod,
  GalleryPhoto,
  GiftPublishMode,
  PaymentMethod,
  PaymentRequest,
  PaymentSettings,
  PromoUsage,
  StoredGiftDoc,
  UserEntitlement,
  UserProfile,
} from '../types';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

const firebaseConfig = {
  apiKey: (env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (env.VITE_FIREBASE_APP_ID || '').trim(),
  firestoreDatabaseId: (env.VITE_FIREBASE_DATABASE_ID || '').trim() || '(default)',
};

export const PUBLIC_SITE_URL = 'https://amader-golpo-bd.netlify.app';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'jahedulislamitsc@gmail.com';

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  priceBdt: 199,
  bkashNumber: '01XXXXXXXXX',
  nagadNumber: '01XXXXXXXXX',
  supportWhatsapp: '8801XXXXXXXXX',
  instructions:
    'উপরের যেকোনো পেমেন্ট মাধ্যমে ৳১৯৯ Send Money / Payment করুন। এরপর যে নম্বর বা অ্যাকাউন্ট থেকে পাঠিয়েছেন এবং Transaction ID (TrxID) নিচে লিখে সাবমিট করুন। অ্যাডমিন যাচাই করলেই আপনার সারাজীবনের শেয়ার অ্যাক্সেস চালু হয়ে যাবে।',
  otherMethods: [],
};

export function formatPaymentMethodLabel(method: string, methodLabel?: string): string {
  if (methodLabel && methodLabel.trim()) return methodLabel.trim();
  const key = method.toLowerCase();
  if (key === 'bkash') return 'bKash (বিকাশ)';
  if (key === 'nagad') return 'Nagad (নগদ)';
  if (key === 'rocket') return 'Rocket (রকেট)';
  if (key === 'upay') return 'Upay (উপায়)';
  if (key === 'bank') return 'Bank Transfer';
  if (key === 'other') return 'অন্যান্য';
  return method.toUpperCase();
}

export const DEFAULT_CAMPAIGN_END_ISO = '2026-12-31T23:59:59+06:00';

export const DEFAULT_CAMPAIGN_SETTINGS: CampaignSettings = {
  enabled: true,
  title: 'ডিসেম্বর স্পেশাল অফার',
  description:
    '৩১ ডিসেম্বর পর্যন্ত লগইন করলেই ২টি গিফট লিংক ফ্রিতে শেয়ার করা যাবে—প্রতিটি লিংক ২৪ ঘণ্টা লাইভ থাকবে। এরপর সাবস্ক্রিপশন নিতে হবে।',
  endAt: new Date(DEFAULT_CAMPAIGN_END_ISO),
  maxFreeGifts: 2,
  linkDurationHours: 24,
};

let safeApp: FirebaseApp | null = null;
let safeAuth: Auth | null = null;
let safeDb: Firestore | null = null;
let initError = '';

if (firebaseConfig.apiKey && firebaseConfig.projectId) {
  try {
    safeApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    safeAuth = getAuth(safeApp);
    // Always pass explicit firestoreDatabaseId for AI Studio provisioned databases
    safeDb = getFirestore(safeApp, firebaseConfig.firestoreDatabaseId);
  } catch (err) {
    initError = err instanceof Error ? err.message : 'Firebase initialize failed';
    console.error('Firebase initialization failed:', initError);
    safeAuth = null;
    safeDb = null;
  }
} else {
  initError = 'Missing VITE_FIREBASE_API_KEY or VITE_FIREBASE_PROJECT_ID';
  console.warn('Firebase not configured:', initError);
}

export const isFirebaseConfigured = Boolean(safeAuth && safeDb);
export const firebaseInitError = initError;
export const auth = safeAuth as Auth;
export const db = safeDb as Firestore;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: safeAuth?.currentUser?.uid,
      email: safeAuth?.currentUser?.email,
      emailVerified: safeAuth?.currentUser?.emailVerified,
      isAnonymous: safeAuth?.currentUser?.isAnonymous,
      tenantId: safeAuth?.currentUser?.tenantId,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(errInfo.error);
}

export async function testConnection(): Promise<boolean> {
  if (!safeDb) return false;
  try {
    await getDocFromServer(doc(safeDb, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client is currently offline.');
    }
    return false;
  }
}

export function toDateFromUnknown(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const s = Number((value as { seconds?: unknown }).seconds);
    if (Number.isFinite(s)) return new Date(s * 1000);
  }
  if (typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

export function generateGiftSlug(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < bytes.length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function normalizeAuthIdentifier(raw: string): {
  email: string;
  isRealEmail: boolean;
  displayLabel: string;
} {
  const clean = raw.trim().toLowerCase();
  if (clean.includes('@')) {
    return { email: clean, isRealEmail: true, displayLabel: clean };
  }
  const safeId = clean.replace(/[^a-z0-9._-]/g, '');
  return {
    email: `${safeId}@amader-golpo.app`,
    isRealEmail: false,
    displayLabel: safeId,
  };
}

export function formatAuthErrorBn(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ইউজার আইডি/ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে।';
    case 'auth/email-already-in-use':
      return 'এই ইউজার আইডি বা ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে। লগইন ট্যাবে চেষ্টা করুন।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
    case 'auth/invalid-email':
      return 'সঠিক ইউজার আইডি (ইংরেজি অক্ষর/সংখ্যা) অথবা ইমেইল লিখুন।';
    case 'auth/operation-not-allowed':
      return 'Firebase Console → Authentication → Sign-in method থেকে Email/Password (অথবা Google) চালু করা হয়নি।';
    case 'auth/unauthorized-domain':
      return `এই ডোমেইনটি (${typeof window !== 'undefined' ? window.location.hostname : ''}) Firebase Authorised domains-এ যোগ করা হয়নি।`;
    case 'auth/popup-closed-by-user':
      return 'লগইন পপআপ বন্ধ করা হয়েছে।';
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপআপ ব্লক করেছে—ইউজার আইডি ও পাসওয়ার্ড দিয়ে লগইন করুন অথবা পপআপ অনুমতি দিন।';
    case 'auth/too-many-requests':
      return 'অনেকবার ভুল চেষ্টা হয়েছে—কয়েক মিনিট পর আবার চেষ্টা করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগে সমস্যা হয়েছে—আবার চেষ্টা করুন।';
    default:
      return code ? `লগইন সম্পন্ন হয়নি (${code})।` : 'লগইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।';
  }
}

export async function checkIsAdminUser(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (emailVerified && email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  if (!safeDb) return false;
  try {
    const snap = await getDoc(doc(safeDb, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'ব্যবহারকারী').slice(0, 120);
  const email = (user.email || '').slice(0, 200);
  const photoURL = (user.photoURL || '').slice(0, 600);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        displayName,
        photoURL,
        lastLoginAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchMyEntitlement(uid: string): Promise<UserEntitlement | null> {
  const path = `entitlements/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'entitlements', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserEntitlement;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchPaymentSettings(): Promise<PaymentSettings> {
  if (!safeDb) return DEFAULT_PAYMENT_SETTINGS;
  try {
    const snap = await getDoc(doc(safeDb, 'siteSettings', 'payment'));
    if (!snap.exists()) return DEFAULT_PAYMENT_SETTINGS;
    const data = snap.data() as Partial<PaymentSettings>;
    const rawOthers = Array.isArray(data.otherMethods) ? data.otherMethods : [];
    const otherMethods: CustomPaymentMethod[] = rawOthers
      .filter((m): m is CustomPaymentMethod => Boolean(m && typeof m.id === 'string' && typeof m.label === 'string'))
      .slice(0, 12)
      .map((m) => ({
        id: String(m.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'other',
        label: String(m.label).trim().slice(0, 60),
        accountNumber: String(m.accountNumber || '').trim().slice(0, 60),
        accountType: String(m.accountType || '').trim().slice(0, 30),
        enabled: typeof m.enabled === 'boolean' ? m.enabled : true,
      }));
    return {
      priceBdt: typeof data.priceBdt === 'number' ? data.priceBdt : DEFAULT_PAYMENT_SETTINGS.priceBdt,
      bkashNumber: data.bkashNumber || DEFAULT_PAYMENT_SETTINGS.bkashNumber,
      nagadNumber: data.nagadNumber || DEFAULT_PAYMENT_SETTINGS.nagadNumber,
      supportWhatsapp: data.supportWhatsapp || DEFAULT_PAYMENT_SETTINGS.supportWhatsapp,
      instructions: data.instructions || DEFAULT_PAYMENT_SETTINGS.instructions,
      otherMethods,
      updatedAt: data.updatedAt,
    };
  } catch {
    return DEFAULT_PAYMENT_SETTINGS;
  }
}

export async function savePaymentSettings(settings: Omit<PaymentSettings, 'updatedAt'>): Promise<void> {
  const path = 'siteSettings/payment';
  const cleanOthers = (settings.otherMethods || [])
    .filter((m) => m.label.trim() && m.accountNumber.trim())
    .slice(0, 12)
    .map((m, idx) => ({
      id: (m.id || `method_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || `method_${idx + 1}`,
      label: m.label.trim().slice(0, 60),
      accountNumber: m.accountNumber.trim().slice(0, 60),
      accountType: (m.accountType || '').trim().slice(0, 30),
      enabled: Boolean(m.enabled),
    }));
  try {
    await setDoc(doc(db, 'siteSettings', 'payment'), {
      priceBdt: Math.max(0, Math.min(100000, Math.round(Number(settings.priceBdt) || 199))),
      bkashNumber: settings.bkashNumber.trim().slice(0, 30),
      nagadNumber: settings.nagadNumber.trim().slice(0, 30),
      supportWhatsapp: settings.supportWhatsapp.trim().slice(0, 30),
      instructions: settings.instructions.trim().slice(0, 800),
      otherMethods: cleanOthers,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function isCampaignCurrentlyActive(campaign: CampaignSettings, nowMs = Date.now()): boolean {
  if (!campaign.enabled) return false;
  if (campaign.maxFreeGifts <= 0) return false;
  const endDate = toDateFromUnknown(campaign.endAt);
  if (!endDate) return false;
  return nowMs <= endDate.getTime();
}

export function isGiftExpired(gift: Pick<StoredGiftDoc, 'isPublished' | 'publishMode' | 'expiresAt'>, nowMs = Date.now()): boolean {
  if (!gift.isPublished) return false;
  if (gift.publishMode === 'lifetime') return false;
  if (!gift.expiresAt) return false;
  const exp = toDateFromUnknown(gift.expiresAt);
  if (!exp) return false;
  return nowMs > exp.getTime();
}

export function getGiftRemainingMs(gift: Pick<StoredGiftDoc, 'isPublished' | 'publishMode' | 'expiresAt'>, nowMs = Date.now()): number | null {
  if (!gift.isPublished || gift.publishMode === 'lifetime' || !gift.expiresAt) return null;
  const exp = toDateFromUnknown(gift.expiresAt);
  if (!exp) return null;
  return Math.max(0, exp.getTime() - nowMs);
}

export async function fetchCampaignSettings(): Promise<CampaignSettings> {
  if (!safeDb) return DEFAULT_CAMPAIGN_SETTINGS;
  try {
    const snap = await getDoc(doc(safeDb, 'siteSettings', 'campaign'));
    if (!snap.exists()) return DEFAULT_CAMPAIGN_SETTINGS;
    const data = snap.data() as Partial<CampaignSettings>;
    return {
      enabled: typeof data.enabled === 'boolean' ? data.enabled : DEFAULT_CAMPAIGN_SETTINGS.enabled,
      title: data.title || DEFAULT_CAMPAIGN_SETTINGS.title,
      description: typeof data.description === 'string' ? data.description : DEFAULT_CAMPAIGN_SETTINGS.description,
      endAt: data.endAt || DEFAULT_CAMPAIGN_SETTINGS.endAt,
      maxFreeGifts:
        typeof data.maxFreeGifts === 'number' && Number.isFinite(data.maxFreeGifts)
          ? Math.max(0, Math.min(100, Math.round(data.maxFreeGifts)))
          : DEFAULT_CAMPAIGN_SETTINGS.maxFreeGifts,
      linkDurationHours:
        typeof data.linkDurationHours === 'number' && Number.isFinite(data.linkDurationHours)
          ? Math.max(1, Math.min(720, Math.round(data.linkDurationHours)))
          : DEFAULT_CAMPAIGN_SETTINGS.linkDurationHours,
      updatedAt: data.updatedAt,
    };
  } catch {
    return DEFAULT_CAMPAIGN_SETTINGS;
  }
}

export async function saveCampaignSettings(params: {
  enabled: boolean;
  title: string;
  description: string;
  endDate: Date;
  maxFreeGifts: number;
  linkDurationHours: number;
}): Promise<void> {
  const path = 'siteSettings/campaign';
  try {
    await setDoc(doc(db, 'siteSettings', 'campaign'), {
      enabled: Boolean(params.enabled),
      title: (params.title.trim() || DEFAULT_CAMPAIGN_SETTINGS.title).slice(0, 120),
      description: params.description.trim().slice(0, 500),
      endAt: Timestamp.fromDate(params.endDate),
      maxFreeGifts: Math.max(0, Math.min(100, Math.round(Number(params.maxFreeGifts) || 0))),
      linkDurationHours: Math.max(1, Math.min(720, Math.round(Number(params.linkDurationHours) || 24))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchMyPromoUsage(uid: string): Promise<PromoUsage | null> {
  if (!safeDb) return null;
  try {
    const snap = await getDoc(doc(safeDb, 'promoUsage', uid));
    if (!snap.exists()) return null;
    return snap.data() as PromoUsage;
  } catch {
    return null;
  }
}

export async function updateUserDisplayNameInFirestore(uid: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  const clean = displayName.trim().slice(0, 120);
  if (!clean) throw new Error('সঠিক নাম লিখুন।');
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clean,
      lastLoginAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitPaymentRequest(params: {
  userId: string;
  userName: string;
  userEmail: string;
  method: PaymentMethod;
  methodLabel?: string;
  senderNumber: string;
  trxId: string;
  amount: number;
}): Promise<string> {
  const reqId = `pay_${Date.now()}_${generateGiftSlug().slice(0, 6)}`;
  const path = `paymentRequests/${reqId}`;
  const cleanMethod = params.method.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'other';
  const cleanLabel = (params.methodLabel || formatPaymentMethodLabel(cleanMethod)).trim().slice(0, 60);
  try {
    await setDoc(doc(db, 'paymentRequests', reqId), {
      userId: params.userId,
      userName: params.userName.trim().slice(0, 120) || 'গ্রাহক',
      userEmail: params.userEmail.trim().slice(0, 200),
      method: cleanMethod,
      methodLabel: cleanLabel,
      senderNumber: params.senderNumber.trim().slice(0, 40),
      trxId: params.trxId.trim().toUpperCase().slice(0, 60),
      amount: Math.max(1, Math.min(100000, Number(params.amount) || 199)),
      status: 'pending',
      adminNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
    });
    return reqId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchMyPaymentRequests(uid: string): Promise<PaymentRequest[]> {
  const path = 'paymentRequests';
  try {
    const q = query(
      collection(db, 'paymentRequests'),
      where('userId', '==', uid),
      limit(25),
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRequest, 'id'>) }));
    items.sort((a, b) => {
      const ta = toDateFromUnknown(a.createdAt)?.getTime() || 0;
      const tb = toDateFromUnknown(b.createdAt)?.getTime() || 0;
      return tb - ta;
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveGiftToFirestore(params: {
  slug?: string;
  ownerId: string;
  title: string;
  boyName: string;
  girlName: string;
  proposer: 'boy' | 'girl';
  message: string;
  question: string;
  yes: string;
  photos: GalleryPhoto[];
  isPublished: boolean;
  publishMode?: GiftPublishMode;
  linkDurationHours?: number;
  currentPromoCount?: number;
}): Promise<StoredGiftDoc> {
  const slug = params.slug && /^[a-zA-Z0-9_-]{6,32}$/.test(params.slug) ? params.slug : generateGiftSlug();
  const path = `gifts/${slug}`;
  const boyName = (params.boyName.trim() || 'তুমি').slice(0, 50);
  const girlName = (params.girlName.trim() || 'আমি').slice(0, 50);
  const cleanPhotos = params.photos.slice(0, 12).map((p) => {
    const rawUrl = String(p.url || '');
    const safeUrl = rawUrl.startsWith('data:image/')
      ? rawUrl.slice(0, 160000)
      : rawUrl.slice(0, 400);
    return {
      id: String(p.id).slice(0, 80),
      cap: String(p.cap || '').slice(0, 120),
      url: safeUrl,
      ...(p.isDefault ? { isDefault: true } : {}),
    };
  });

  const publishMode: GiftPublishMode = params.isPublished
    ? params.publishMode === 'promo'
      ? 'promo'
      : 'lifetime'
    : 'draft';

  const hours = Math.max(1, Math.min(720, Math.round(params.linkDurationHours || 24)));
  const expiresAtTs =
    publishMode === 'promo' ? Timestamp.fromMillis(Date.now() + hours * 3600 * 1000) : null;

  const payload = {
    ownerId: params.ownerId,
    title: (params.title.trim() || 'আমাদের গল্প').slice(0, 100),
    names: `${boyName} ও ${girlName}`.slice(0, 100),
    boyName,
    girlName,
    proposer: params.proposer === 'girl' ? ('girl' as const) : ('boy' as const),
    message: params.message.trim().slice(0, 800),
    question: (params.question.trim() || 'আমাকে বিয়ে করবে?').slice(0, 200),
    yes: (params.yes.trim() || 'ভালোবাসি, সারাজীবন! ❤️').slice(0, 250),
    photos: cleanPhotos,
    isPublished: params.isPublished,
    publishMode,
    ...(params.isPublished ? { publishedAt: serverTimestamp() } : {}),
    expiresAt: expiresAtTs,
  };

  try {
    const ref = doc(db, 'gifts', slug);
    if (publishMode === 'promo') {
      const usageRef = doc(db, 'promoUsage', params.ownerId);
      const nextCount = Math.max(0, Math.round(params.currentPromoCount || 0)) + 1;
      const batch = writeBatch(db);
      batch.set(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (nextCount === 1) {
        batch.set(usageRef, {
          uid: params.ownerId,
          count: 1,
          lastClaimAt: serverTimestamp(),
        });
      } else {
        batch.update(usageRef, {
          uid: params.ownerId,
          count: nextCount,
          lastClaimAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return {
        slug,
        ...payload,
        expiresAt: expiresAtTs?.toDate(),
      };
    }

    if (params.slug && /^[a-zA-Z0-9_-]{6,32}$/.test(params.slug)) {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          ...payload,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      slug,
      ...payload,
      expiresAt: expiresAtTs?.toDate() ?? null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchMyGifts(uid: string): Promise<StoredGiftDoc[]> {
  const path = 'gifts';
  try {
    const q = query(collection(db, 'gifts'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ slug: d.id, ...(d.data() as Omit<StoredGiftDoc, 'slug'>) }));
    items.sort((a, b) => {
      const ta = toDateFromUnknown(a.updatedAt)?.getTime() || 0;
      const tb = toDateFromUnknown(b.updatedAt)?.getTime() || 0;
      return tb - ta;
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchPublicGiftFromFirestore(slug: string): Promise<{
  status: 'found' | 'not_found' | 'locked';
  gift?: StoredGiftDoc;
}> {
  if (!safeDb) return { status: 'not_found' };
  try {
    const snap = await getDoc(doc(safeDb, 'gifts', slug));
    if (!snap.exists()) return { status: 'not_found' };
    const data = snap.data() as Omit<StoredGiftDoc, 'slug'>;
    return { status: 'found', gift: { slug: snap.id, ...data } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      return { status: 'locked' };
    }
    return { status: 'not_found' };
  }
}

export async function publishMyGift(slug: string): Promise<void> {
  const path = `gifts/${slug}`;
  try {
    await updateDoc(doc(db, 'gifts', slug), {
      isPublished: true,
      publishMode: 'lifetime',
      publishedAt: serverTimestamp(),
      expiresAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function publishExistingGiftAsPromo(params: {
  slug: string;
  uid: string;
  linkDurationHours: number;
  currentPromoCount: number;
}): Promise<Date> {
  const path = `gifts/${params.slug}`;
  const hours = Math.max(1, Math.min(720, Math.round(params.linkDurationHours || 24)));
  const expiresAtTs = Timestamp.fromMillis(Date.now() + hours * 3600 * 1000);
  const nextCount = Math.max(0, Math.round(params.currentPromoCount || 0)) + 1;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'gifts', params.slug), {
      isPublished: true,
      publishMode: 'promo',
      publishedAt: serverTimestamp(),
      expiresAt: expiresAtTs,
      updatedAt: serverTimestamp(),
    });
    const usageRef = doc(db, 'promoUsage', params.uid);
    if (nextCount === 1) {
      batch.set(usageRef, {
        uid: params.uid,
        count: 1,
        lastClaimAt: serverTimestamp(),
      });
    } else {
      batch.update(usageRef, {
        uid: params.uid,
        count: nextCount,
        lastClaimAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return expiresAtTs.toDate();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteMyGift(slug: string): Promise<void> {
  const path = `gifts/${slug}`;
  try {
    await deleteDoc(doc(db, 'gifts', slug));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ===== Admin Operations =====

export async function adminFetchAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), orderBy('lastLoginAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminFetchAllEntitlements(): Promise<Record<string, UserEntitlement>> {
  const path = 'entitlements';
  try {
    const snap = await getDocs(query(collection(db, 'entitlements'), limit(200)));
    const map: Record<string, UserEntitlement> = {};
    snap.docs.forEach((d) => {
      map[d.id] = d.data() as UserEntitlement;
    });
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminFetchPaymentRequests(): Promise<PaymentRequest[]> {
  const path = 'paymentRequests';
  try {
    const snap = await getDocs(
      query(collection(db, 'paymentRequests'), orderBy('createdAt', 'desc'), limit(200)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRequest, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminFetchAllGifts(): Promise<StoredGiftDoc[]> {
  const path = 'gifts';
  try {
    const snap = await getDocs(query(collection(db, 'gifts'), orderBy('updatedAt', 'desc'), limit(200)));
    return snap.docs.map((d) => ({ slug: d.id, ...(d.data() as Omit<StoredGiftDoc, 'slug'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminApprovePayment(params: {
  request: PaymentRequest;
  adminEmail: string;
  note?: string;
}): Promise<void> {
  const reqPath = `paymentRequests/${params.request.id}`;
  try {
    const batch = writeBatch(db);
    const reqRef = doc(db, 'paymentRequests', params.request.id);
    const entRef = doc(db, 'entitlements', params.request.userId);

    batch.update(reqRef, {
      status: 'approved',
      adminNote: (params.note || 'যাচাইকৃত ও লাইফটাইম অ্যাক্সেস চালু').slice(0, 300),
      reviewedBy: params.adminEmail.slice(0, 200),
      reviewedAt: serverTimestamp(),
    });

    batch.set(entRef, {
      uid: params.request.userId,
      lifetimeAccess: true,
      plan: 'lifetime',
      source: 'payment',
      grantedBy: params.adminEmail.slice(0, 200),
      grantedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      note: `${formatPaymentMethodLabel(params.request.method, params.request.methodLabel)} TrxID: ${params.request.trxId}`.slice(0, 300),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, reqPath);
  }
}

export async function adminRejectPayment(params: {
  requestId: string;
  adminEmail: string;
  note: string;
}): Promise<void> {
  const path = `paymentRequests/${params.requestId}`;
  try {
    await updateDoc(doc(db, 'paymentRequests', params.requestId), {
      status: 'rejected',
      adminNote: (params.note.trim() || 'পেমেন্ট তথ্য মেলেনি, অনুগ্রহ করে আবার যাচাই করুন।').slice(0, 300),
      reviewedBy: params.adminEmail.slice(0, 200),
      reviewedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminSetManualAccess(params: {
  uid: string;
  enable: boolean;
  adminEmail: string;
  note?: string;
}): Promise<void> {
  const path = `entitlements/${params.uid}`;
  try {
    await setDoc(doc(db, 'entitlements', params.uid), {
      uid: params.uid,
      lifetimeAccess: params.enable,
      plan: params.enable ? 'lifetime' : 'free',
      source: 'manual',
      grantedBy: params.adminEmail.slice(0, 200),
      ...(params.enable ? { grantedAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
      note: (params.note || (params.enable ? 'অ্যাডমিন থেকে ম্যানুয়ালি চালু' : 'অ্যাডমিন থেকে বাতিল')).slice(0, 300),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminFetchAllPromoUsage(): Promise<Record<string, PromoUsage>> {
  if (!safeDb) return {};
  try {
    const snap = await getDocs(query(collection(safeDb, 'promoUsage'), limit(200)));
    const map: Record<string, PromoUsage> = {};
    snap.docs.forEach((d) => {
      map[d.id] = d.data() as PromoUsage;
    });
    return map;
  } catch {
    return {};
  }
}

export async function adminToggleGiftPublished(slug: string, isPublished: boolean): Promise<void> {
  const path = `gifts/${slug}`;
  try {
    await updateDoc(doc(db, 'gifts', slug), {
      isPublished,
      publishMode: isPublished ? 'lifetime' : 'draft',
      ...(isPublished ? { publishedAt: serverTimestamp(), expiresAt: null } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteGift(slug: string): Promise<void> {
  const path = `gifts/${slug}`;
  try {
    await deleteDoc(doc(db, 'gifts', slug));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
