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
  GalleryPhoto,
  PaymentMethod,
  PaymentRequest,
  PaymentSettings,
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
    'উপরের বিকাশ অথবা নগদ নম্বরে ৳১৯৯ Send Money করুন। এরপর যে নম্বর থেকে পাঠিয়েছেন এবং Transaction ID (TrxID) নিচে লিখে সাবমিট করুন। অ্যাডমিন যাচাই করলেই আপনার সারাজীবনের শেয়ার অ্যাক্সেস চালু হয়ে যাবে।',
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
    return {
      priceBdt: typeof data.priceBdt === 'number' ? data.priceBdt : DEFAULT_PAYMENT_SETTINGS.priceBdt,
      bkashNumber: data.bkashNumber || DEFAULT_PAYMENT_SETTINGS.bkashNumber,
      nagadNumber: data.nagadNumber || DEFAULT_PAYMENT_SETTINGS.nagadNumber,
      supportWhatsapp: data.supportWhatsapp || DEFAULT_PAYMENT_SETTINGS.supportWhatsapp,
      instructions: data.instructions || DEFAULT_PAYMENT_SETTINGS.instructions,
      updatedAt: data.updatedAt,
    };
  } catch {
    return DEFAULT_PAYMENT_SETTINGS;
  }
}

export async function savePaymentSettings(settings: Omit<PaymentSettings, 'updatedAt'>): Promise<void> {
  const path = 'siteSettings/payment';
  try {
    await setDoc(doc(db, 'siteSettings', 'payment'), {
      priceBdt: Math.max(0, Math.min(100000, Math.round(Number(settings.priceBdt) || 199))),
      bkashNumber: settings.bkashNumber.trim().slice(0, 30),
      nagadNumber: settings.nagadNumber.trim().slice(0, 30),
      supportWhatsapp: settings.supportWhatsapp.trim().slice(0, 30),
      instructions: settings.instructions.trim().slice(0, 800),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function submitPaymentRequest(params: {
  userId: string;
  userName: string;
  userEmail: string;
  method: PaymentMethod;
  senderNumber: string;
  trxId: string;
  amount: number;
}): Promise<string> {
  const reqId = `pay_${Date.now()}_${generateGiftSlug().slice(0, 6)}`;
  const path = `paymentRequests/${reqId}`;
  try {
    await setDoc(doc(db, 'paymentRequests', reqId), {
      userId: params.userId,
      userName: params.userName.trim().slice(0, 120) || 'গ্রাহক',
      userEmail: params.userEmail.trim().slice(0, 200),
      method: params.method,
      senderNumber: params.senderNumber.trim().slice(0, 24),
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
  };

  try {
    const ref = doc(db, 'gifts', slug);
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
    return { slug, ...payload };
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
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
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
      note: `${params.request.method.toUpperCase()} TrxID: ${params.request.trxId}`.slice(0, 300),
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

export async function adminToggleGiftPublished(slug: string, isPublished: boolean): Promise<void> {
  const path = `gifts/${slug}`;
  try {
    await updateDoc(doc(db, 'gifts', slug), {
      isPublished,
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
