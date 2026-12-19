import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  adminApprovePayment,
  adminDeleteGift,
  adminFetchAllEntitlements,
  adminFetchAllGifts,
  adminFetchAllPromoUsage,
  adminFetchAllUsers,
  adminFetchPaymentRequests,
  adminRejectPayment,
  adminSetManualAccess,
  adminToggleGiftPublished,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_CAMPAIGN_END_ISO,
  fetchCampaignSettings,
  fetchPaymentSettings,
  formatPaymentMethodLabel,
  getGiftRemainingMs,
  isCampaignCurrentlyActive,
  isGiftExpired,
  saveCampaignSettings,
  savePaymentSettings,
  toDateFromUnknown,
} from '../lib/firebase';
import type {
  CampaignSettings,
  CustomPaymentMethod,
  PaymentRequest,
  PaymentSettings,
  PaymentStatus,
  PromoUsage,
  StoredGiftDoc,
  UserEntitlement,
  UserProfile,
} from '../types';
import { useAuth } from './AuthProvider';

type AdminTab = 'overview' | 'campaign' | 'payments' | 'users' | 'gifts' | 'settings';

interface AdminDashboardProps {
  onExitToSite: () => void;
}

function toBn(val: number | string): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val)
    .split('')
    .map((ch) => digits[Number(ch)] ?? ch)
    .join('');
}

function formatDate(value: unknown): string {
  const d = toDateFromUnknown(value);
  if (!d) return '—';
  return d.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminDashboard({ onExitToSite }: AdminDashboardProps) {
  const {
    authReady,
    user,
    isAdmin,
    signingIn,
    authError,
    authNotice,
    signInWithGoogle,
    signInWithCredentials,
    registerWithCredentials,
    sendVerification,
    signOutUser,
    refreshPaymentSettings,
    refreshCampaignSettings,
    clearAuthError,
  } = useAuth();

  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [adminIdInput, setAdminIdInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [entitlements, setEntitlements] = useState<Record<string, UserEntitlement>>({});
  const [promoUsages, setPromoUsages] = useState<Record<string, PromoUsage>>({});
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [gifts, setGifts] = useState<StoredGiftDoc[]>([]);
  const [settingsForm, setSettingsForm] = useState<Omit<PaymentSettings, 'updatedAt'>>({
    priceBdt: 199,
    bkashNumber: '',
    nagadNumber: '',
    supportWhatsapp: '',
    instructions: '',
    otherMethods: [],
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [newMethodLabel, setNewMethodLabel] = useState('');
  const [newMethodAccount, setNewMethodAccount] = useState('');
  const [newMethodType, setNewMethodType] = useState('Personal');

  const [campaignForm, setCampaignForm] = useState<{
    enabled: boolean;
    title: string;
    description: string;
    endAtLocal: string;
    maxFreeGifts: number;
    linkDurationHours: number;
  }>({
    enabled: true,
    title: 'ডিসেম্বর স্পেশাল অফার',
    description:
      '৩১ ডিসেম্বর পর্যন্ত লগইন করলেই ২টি গিফট লিংক ফ্রিতে শেয়ার করা যাবে—প্রতিটি লিংক ২৪ ঘণ্টা লাইভ থাকবে। এরপর সাবস্ক্রিপশন নিতে হবে।',
    endAtLocal: toDatetimeLocalValue(new Date(DEFAULT_CAMPAIGN_END_ISO)),
    maxFreeGifts: 2,
    linkDurationHours: 24,
  });
  const [campaignSnapshot, setCampaignSnapshot] = useState<CampaignSettings | null>(null);
  const [savingCampaign, setSavingCampaign] = useState(false);

  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [giftSearch, setGiftSearch] = useState('');

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [manualNoteUid, setManualNoteUid] = useState<string | null>(null);
  const [manualNoteText, setManualNoteText] = useState('');

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [u, e, p, g, s, c, pu] = await Promise.all([
        adminFetchAllUsers(),
        adminFetchAllEntitlements(),
        adminFetchPaymentRequests(),
        adminFetchAllGifts(),
        fetchPaymentSettings(),
        fetchCampaignSettings(),
        adminFetchAllPromoUsage(),
      ]);
      setUsers(u);
      setEntitlements(e);
      setPayments(p);
      setGifts(g);
      setPromoUsages(pu);
      setSettingsForm({
        priceBdt: s.priceBdt,
        bkashNumber: s.bkashNumber,
        nagadNumber: s.nagadNumber,
        supportWhatsapp: s.supportWhatsapp,
        instructions: s.instructions,
        otherMethods: s.otherMethods || [],
      });
      setCampaignSnapshot(c);
      const endD = toDateFromUnknown(c.endAt) || new Date(DEFAULT_CAMPAIGN_END_ISO);
      setCampaignForm({
        enabled: c.enabled,
        title: c.title,
        description: c.description,
        endAtLocal: toDatetimeLocalValue(endD),
        maxFreeGifts: c.maxFreeGifts,
        linkDurationHours: c.linkDurationHours,
      });
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'ডেটা লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) void loadAll();
  }, [isAdmin, loadAll]);

  const kpis = useMemo(() => {
    const now = Date.now();
    const lifetimeCount = Object.values(entitlements).filter((e) => e.lifetimeAccess).length;
    const pendingCount = payments.filter((p) => p.status === 'pending').length;
    const totalRevenue = payments
      .filter((p) => p.status === 'approved')
      .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const promoGifts = gifts.filter((g) => g.publishMode === 'promo');
    const promoLiveCount = promoGifts.filter((g) => g.isPublished && !isGiftExpired(g, now)).length;
    const promoExpiredCount = promoGifts.filter((g) => isGiftExpired(g, now)).length;
    const totalPromoClaims = Object.values(promoUsages).reduce((acc, u) => acc + (u.count || 0), 0);
    return {
      totalUsers: users.length,
      lifetimeCount,
      pendingCount,
      totalRevenue,
      totalGifts: gifts.length,
      promoTotal: promoGifts.length,
      promoLiveCount,
      promoExpiredCount,
      totalPromoClaims,
    };
  }, [users, entitlements, payments, gifts, promoUsages]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (paymentFilter !== 'all' && p.status !== paymentFilter) return false;
      if (!q) return true;
      return (
        p.trxId.toLowerCase().includes(q) ||
        p.senderNumber.toLowerCase().includes(q) ||
        p.userEmail.toLowerCase().includes(q) ||
        p.userName.toLowerCase().includes(q)
      );
    });
  }, [payments, paymentFilter, paymentSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const filteredGifts = useMemo(() => {
    const q = giftSearch.trim().toLowerCase();
    if (!q) return gifts;
    return gifts.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.boyName.toLowerCase().includes(q) ||
        g.girlName.toLowerCase().includes(q) ||
        g.slug.toLowerCase().includes(q),
    );
  }, [gifts, giftSearch]);

  const handleApprove = async (req: PaymentRequest) => {
    if (!user?.email) return;
    setBusyId(req.id);
    try {
      await adminApprovePayment({ request: req, adminEmail: user.email });
      setPayments((prev) =>
        prev.map((p) =>
          p.id === req.id
            ? { ...p, status: 'approved', reviewedBy: user.email || '', adminNote: 'যাচাইকৃত ও লাইফটাইম অ্যাক্সেস চালু' }
            : p,
        ),
      );
      setEntitlements((prev) => ({
        ...prev,
        [req.userId]: {
          uid: req.userId,
          lifetimeAccess: true,
          plan: 'lifetime',
          source: 'payment',
          grantedBy: user.email || '',
          note: `${req.method.toUpperCase()} TrxID: ${req.trxId}`,
        },
      }));
      showNotice('ok', `${req.userName}-এর লাইফটাইম অ্যাক্সেস চালু হয়েছে।`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'অ্যাপ্রুভ করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (reqId: string) => {
    if (!user?.email) return;
    setBusyId(reqId);
    try {
      const note = rejectNote.trim() || 'পেমেন্ট তথ্য মেলেনি, অনুগ্রহ করে আবার যাচাই করুন।';
      await adminRejectPayment({ requestId: reqId, adminEmail: user.email, note });
      setPayments((prev) =>
        prev.map((p) =>
          p.id === reqId ? { ...p, status: 'rejected', reviewedBy: user.email || '', adminNote: note } : p,
        ),
      );
      setRejectingId(null);
      setRejectNote('');
      showNotice('ok', 'পেমেন্ট রিকোয়েস্ট রিজেক্ট করা হয়েছে।');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'রিজেক্ট করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleManualAccess = async (uid: string, enable: boolean, note?: string) => {
    if (!user?.email) return;
    setBusyId(uid);
    try {
      await adminSetManualAccess({ uid, enable, adminEmail: user.email, note });
      setEntitlements((prev) => ({
        ...prev,
        [uid]: {
          uid,
          lifetimeAccess: enable,
          plan: enable ? 'lifetime' : 'free',
          source: 'manual',
          grantedBy: user.email || '',
          note: note || (enable ? 'অ্যাডমিন থেকে ম্যানুয়ালি চালু' : 'অ্যাডমিন থেকে বাতিল'),
        },
      }));
      setManualNoteUid(null);
      setManualNoteText('');
      showNotice('ok', enable ? 'ম্যানুয়াল লাইফটাইম অ্যাক্সেস চালু হয়েছে।' : 'অ্যাক্সেস বাতিল করা হয়েছে।');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'আপডেট করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleGift = async (slug: string, nextPublished: boolean) => {
    setBusyId(slug);
    try {
      await adminToggleGiftPublished(slug, nextPublished);
      setGifts((prev) => prev.map((g) => (g.slug === slug ? { ...g, isPublished: nextPublished } : g)));
      showNotice('ok', nextPublished ? 'গিফট লিংক পাবলিশ করা হয়েছে।' : 'গিফট লিংক লক করা হয়েছে।');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'আপডেট করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteGift = async (slug: string) => {
    setBusyId(slug);
    try {
      await adminDeleteGift(slug);
      setGifts((prev) => prev.filter((g) => g.slug !== slug));
      setConfirmDeleteSlug(null);
      showNotice('ok', 'গিফট মুছে ফেলা হয়েছে।');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'মোছা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await savePaymentSettings(settingsForm);
      await refreshPaymentSettings();
      showNotice('ok', 'পেমেন্ট সেটিংস সংরক্ষিত হয়েছে।');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'সেটিংস সেভ করা যায়নি।');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCampaign = async (overrideEnabled?: boolean) => {
    setSavingCampaign(true);
    try {
      const nextEnabled = typeof overrideEnabled === 'boolean' ? overrideEnabled : campaignForm.enabled;
      const parsedEnd = new Date(campaignForm.endAtLocal);
      const safeEndDate = Number.isNaN(parsedEnd.getTime())
        ? new Date(DEFAULT_CAMPAIGN_END_ISO)
        : parsedEnd;
      await saveCampaignSettings({
        enabled: nextEnabled,
        title: campaignForm.title,
        description: campaignForm.description,
        endDate: safeEndDate,
        maxFreeGifts: campaignForm.maxFreeGifts,
        linkDurationHours: campaignForm.linkDurationHours,
      });
      setCampaignForm((p) => ({ ...p, enabled: nextEnabled }));
      const nextSnap = await refreshCampaignSettings();
      setCampaignSnapshot(nextSnap);
      showNotice(
        'ok',
        typeof overrideEnabled === 'boolean'
          ? overrideEnabled
            ? 'প্রোমোশনাল ক্যাম্পেইন চালু (Run) করা হয়েছে!'
            : 'প্রোমোশনাল ক্যাম্পেইন বন্ধ (Close) করা হয়েছে!'
          : 'ক্যাম্পেইন সেটিংস সংরক্ষিত হয়েছে।',
      );
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'ক্যাম্পেইন সেভ করা যায়নি।');
    } finally {
      setSavingCampaign(false);
    }
  };

  // Loading Auth state
  if (!authReady) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0F172A] text-slate-200">
        <p className="text-sm font-medium">অ্যাডমিন সেশন যাচাই হচ্ছে…</p>
      </div>
    );
  }

  // Dedicated Admin Login Gate
  if (!user) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0F172A] p-5 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-7 shadow-2xl">
          <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-rose-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">অ্যাডমিন কন্ট্রোল প্যানেল</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            ইউজার আইডি/ইমেইল ও পাসওয়ার্ড অথবা Google অ্যাকাউন্ট দিয়ে আলাদা অ্যাডমিন প্যানেলে লগইন করুন।
          </p>

          <div className="mt-4 grid grid-cols-2 rounded-lg border border-slate-700 bg-slate-800 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                clearAuthError();
              }}
              className={`cursor-pointer rounded-md py-2 transition-colors ${
                authMode === 'login' ? 'bg-slate-950 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              অ্যাডমিন লগইন
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                clearAuthError();
              }}
              className={`cursor-pointer rounded-md py-2 transition-colors ${
                authMode === 'signup' ? 'bg-slate-950 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              নতুন আইডি তৈরি
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (authMode === 'login') {
                void signInWithCredentials(adminIdInput, adminPassInput);
              } else {
                void registerWithCredentials('Admin', adminIdInput, adminPassInput);
              }
            }}
            className="mt-4 space-y-3"
          >
            <div>
              <label htmlFor="adm-id" className="mb-1 block text-xs font-medium text-slate-300">
                ইউজার আইডি বা ইমেইল
              </label>
              <input
                id="adm-id"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                value={adminIdInput}
                onChange={(e) => setAdminIdInput(e.target.value)}
                placeholder="jahedulislamitsc@gmail.com বা admin1"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label htmlFor="adm-pass" className="mb-1 block text-xs font-medium text-slate-300">
                পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
              </label>
              <div className="relative">
                <input
                  id="adm-pass"
                  type={showAdminPass ? 'text' : 'password'}
                  value={adminPassInput}
                  onChange={(e) => setAdminPassInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 pr-10 text-sm text-white placeholder-slate-500 outline-none focus:border-rose-500"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPass((v) => !v)}
                  className="absolute right-2.5 top-2.5 cursor-pointer text-slate-400 hover:text-slate-200"
                  aria-label="পাসওয়ার্ড দেখুন"
                >
                  {showAdminPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-rose-500 disabled:opacity-60"
            >
              {signingIn
                ? 'অপেক্ষা করুন…'
                : authMode === 'login'
                  ? 'লগইন করুন'
                  : 'নতুন আইডি তৈরি করুন'}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-[11px] text-slate-500">
            <span className="h-px flex-1 bg-slate-800" />
            <span>অথবা</span>
            <span className="h-px flex-1 bg-slate-800" />
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-60"
          >
            {signingIn ? 'লগইন হচ্ছে…' : 'অ্যাডমিন Google অ্যাকাউন্টে লগইন'}
          </button>

          {authError && (
            <p className="mt-3 rounded-lg bg-red-950/60 px-3 py-2 text-xs font-medium text-rose-300" role="alert">
              {authError}
            </p>
          )}
          {authNotice && (
            <p className="mt-3 rounded-lg bg-emerald-950/60 px-3 py-2 text-xs font-medium text-emerald-300">
              {authNotice}
            </p>
          )}

          <button
            type="button"
            onClick={onExitToSite}
            className="mt-5 w-full cursor-pointer text-center text-xs font-medium text-slate-400 hover:text-slate-200"
          >
            ← মূল ওয়েবসাইটে ফিরে যান
          </button>
        </div>
      </div>
    );
  }

  // Signed in with non-admin account
  if (!isAdmin) {
    const isBootEmailUnverified =
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && !user.emailVerified;

    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0F172A] p-5 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-red-900/60 bg-red-950/60 text-red-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-white">অনুমোদিত অ্যাডমিন অ্যাকাউন্ট নয়</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            বর্তমানে আপনি <span className="font-mono text-slate-200">{user.email}</span> দিয়ে লগইন আছেন।
          </p>

          {isBootEmailUnverified ? (
            <div className="mt-4 rounded-xl border border-amber-800/60 bg-amber-950/40 p-3.5 text-xs text-amber-200">
              <p>ইমেইলটি ভেরিফাই করা হলেই অ্যাডমিন প্যানেল চালু হয়ে যাবে।</p>
              <button
                type="button"
                onClick={() => void sendVerification()}
                className="mt-2.5 cursor-pointer rounded-lg bg-amber-500 px-4 py-1.5 font-bold text-slate-950 hover:bg-amber-400"
              >
                ভেরিফিকেশন ইমেইল পাঠাও
              </button>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950 p-3.5 text-left text-xs text-slate-400">
              <p className="mb-1.5 text-slate-300">
                নতুন অ্যাডমিন আইডি চালু করতে Firebase Firestore-এর <code className="text-rose-300">admins</code> কালেকশনে নিচের UID যোগ করুন:
              </p>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2 font-mono text-[11px] text-white">
                <span className="truncate">{user.uid}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(user.uid);
                    setCopiedUid(true);
                    setTimeout(() => setCopiedUid(false), 1800);
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-200"
                >
                  {copiedUid ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copiedUid ? 'কপি' : 'Copy'}
                </button>
              </div>
            </div>
          )}

          {authNotice && (
            <p className="mt-3 text-xs text-emerald-300">{authNotice}</p>
          )}
          {authError && (
            <p className="mt-3 text-xs text-rose-300">{authError}</p>
          )}

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-500"
            >
              <LogOut className="h-4 w-4" />
              <span>লগআউট করে অন্য অ্যাকাউন্টে ঢুকুন</span>
            </button>
            <button
              type="button"
              onClick={onExitToSite}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-700 px-4 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              মূল ওয়েবসাইটে ফিরুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'overview', label: 'ওভারভিউ', icon: LayoutDashboard },
    { id: 'campaign', label: 'ক্যাম্পেইন', icon: Megaphone },
    { id: 'payments', label: 'পেমেন্ট রিকোয়েস্ট', icon: CreditCard, badge: kpis.pendingCount },
    { id: 'users', label: 'ইউজার ও অ্যাক্সেস', icon: Users },
    { id: 'gifts', label: 'গিফট ম্যানেজার', icon: Gift },
    { id: 'settings', label: 'পেমেন্ট সেটিংস', icon: Settings },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <p className="text-sm font-bold tracking-tight text-white">আমাদের গল্প</p>
          <p className="text-[11px] font-medium text-slate-400">Admin Console</p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 lg:hidden"
          aria-label="মেনু বন্ধ"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setDrawerOpen(false);
              }}
              className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge && item.badge > 0 ? (
                <span className="text-xs font-bold text-amber-400 tabular-nums">
                  {toBn(item.badge)}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <p className="truncate text-xs font-medium text-slate-300">{user.displayName}</p>
        <p className="truncate font-mono text-[11px] text-slate-500">{user.email}</p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onExitToSite}
            className="flex-1 cursor-pointer rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            সাইট দেখো
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-rose-400 hover:bg-slate-800"
            title="লগআউট"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[240px] shrink-0 bg-[#0F172A] lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/60 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <aside className="w-[240px] bg-[#0F172A]" onClick={(e) => e.stopPropagation()}>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] text-slate-700 lg:hidden"
              aria-label="মেনু"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>রিফ্রেশ</span>
          </button>
        </header>

        <main className="admin-scroll flex-1 overflow-y-auto p-4 sm:p-6">
          {banner && (
            <div
              role="status"
              className={`mb-4 rounded-lg border px-4 py-2.5 text-sm font-medium ${
                banner.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {banner.text}
            </div>
          )}

          {/* ===== OVERVIEW TAB ===== */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                {[
                  { label: 'মোট ইউজার', value: toBn(kpis.totalUsers), sub: 'রেজিস্টার্ড অ্যাকাউন্ট' },
                  { label: 'লাইফটাইম সদস্য', value: toBn(kpis.lifetimeCount), sub: 'সক্রিয় শেয়ার অ্যাক্সেস', tone: 'text-emerald-700' },
                  { label: 'পেন্ডিং পেমেন্ট', value: toBn(kpis.pendingCount), sub: 'যাচাইয়ের অপেক্ষায়', tone: kpis.pendingCount > 0 ? 'text-amber-600' : 'text-slate-900' },
                  { label: 'মোট আয়', value: `৳${toBn(kpis.totalRevenue)}`, sub: 'অ্যাপ্রুভড পেমেন্ট থেকে' },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">{card.label}</p>
                    <p className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${card.tone || 'text-slate-900'}`}>
                      {card.value}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">{card.sub}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
                  <h2 className="text-sm font-bold text-slate-900">পেন্ডিং পেমেন্ট রিকোয়েস্ট</h2>
                  <button
                    type="button"
                    onClick={() => setTab('payments')}
                    className="cursor-pointer text-xs font-semibold text-rose-600 hover:text-rose-700"
                  >
                    সব দেখুন →
                  </button>
                </div>

                {payments.filter((p) => p.status === 'pending').length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-500">
                    এই মুহূর্তে কোনো পেন্ডিং পেমেন্ট নেই।
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead className="border-b border-[#E2E8F0] bg-slate-50 text-xs font-semibold text-slate-500">
                        <tr>
                          <th className="px-5 py-3">গ্রাহক</th>
                          <th className="px-5 py-3">মাধ্যম / TrxID</th>
                          <th className="px-5 py-3 text-right">পরিমাণ</th>
                          <th className="px-5 py-3">তারিখ</th>
                          <th className="px-5 py-3 text-right">অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {payments
                          .filter((p) => p.status === 'pending')
                          .slice(0, 6)
                          .map((req) => (
                            <tr key={req.id} className="hover:bg-slate-50/70">
                              <td className="px-5 py-3">
                                <div className="font-semibold text-slate-900">{req.userName}</div>
                                <div className="text-xs text-slate-500">{req.userEmail}</div>
                              </td>
                              <td className="px-5 py-3 font-mono text-xs text-slate-700">
                                <div>{formatPaymentMethodLabel(req.method, req.methodLabel)} · {req.trxId}</div>
                                <div className="text-slate-500">{req.senderNumber}</div>
                              </td>
                              <td className="px-5 py-3 text-right font-semibold tabular-nums">
                                ৳{toBn(req.amount)}
                              </td>
                              <td className="px-5 py-3 text-xs text-slate-500 tabular-nums">
                                {formatDate(req.createdAt)}
                              </td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  disabled={busyId === req.id}
                                  onClick={() => void handleApprove(req)}
                                  className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  অ্যাপ্রুভ
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===== CAMPAIGN MANAGER TAB ===== */}
          {tab === 'campaign' && (() => {
            const isActive = campaignSnapshot ? isCampaignCurrentlyActive(campaignSnapshot) : false;
            const endD = campaignSnapshot ? toDateFromUnknown(campaignSnapshot.endAt) : null;
            const isExpiredByDate = endD ? Date.now() > endD.getTime() : false;
            const statusLabel = !campaignForm.enabled
              ? 'বন্ধ (Closed)'
              : isExpiredByDate
                ? 'মেয়াদ শেষ'
                : isActive
                  ? 'চলমান (Running)'
                  : 'বন্ধ';
            const statusClass = isActive
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-700';

            return (
              <div className="space-y-6">
                {/* Campaign Live Status & Quick Run/Close */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-base font-bold text-slate-900">প্রোমোশনাল ক্যাম্পেইন কন্ট্রোল</h2>
                      <span className={`rounded-full border px-3 py-0.5 text-xs font-bold ${statusClass}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      এখান থেকে এক ক্লিকে ক্যাম্পেইন চালু (Run), বন্ধ (Close) বা তারিখ/সীমা পরিবর্তন করতে পারবেন।
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={savingCampaign || campaignForm.enabled}
                      onClick={() => void handleSaveCampaign(true)}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Play className="h-3.5 w-3.5 fill-white" />
                      <span>ক্যাম্পেইন চালু (Run)</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingCampaign || !campaignForm.enabled}
                      onClick={() => void handleSaveCampaign(false)}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Square className="h-3.5 w-3.5 fill-white" />
                      <span>ক্যাম্পেইন বন্ধ (Close)</span>
                    </button>
                  </div>
                </div>

                {/* Campaign KPIs */}
                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                  {[
                    { label: 'মোট ফ্রি দাবি', value: toBn(kpis.totalPromoClaims), sub: 'ইউজার কোটা ব্যবহার' },
                    { label: 'মোট প্রোমো গিফট', value: toBn(kpis.promoTotal), sub: 'ক্যাম্পেইন মোডে পাবলিশ' },
                    { label: 'এখন লাইভ প্রোমো', value: toBn(kpis.promoLiveCount), sub: '২৪ ঘণ্টার মধ্যে সক্রিয়', tone: 'text-emerald-700' },
                    { label: 'মেয়াদ শেষ প্রোমো', value: toBn(kpis.promoExpiredCount), sub: 'ইনঅ্যাকটিভ লিংক', tone: 'text-rose-600' },
                  ].map((card) => (
                    <div key={card.label} className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">{card.label}</p>
                      <p className={`mt-2 text-2xl font-bold tabular-nums ${card.tone || 'text-slate-900'}`}>
                        {card.value}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">{card.sub}</p>
                    </div>
                  ))}
                </div>

                {/* Edit Campaign Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSaveCampaign();
                  }}
                  className="max-w-2xl space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6"
                >
                  <div>
                    <h3 className="text-base font-bold text-slate-900">ক্যাম্পেইন তথ্য এডিট করুন</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      সেভ করার সাথে সাথে হোমপেজ, ইউজার ড্যাশবোর্ড ও Firestore সিকিউরিটি রুলে নতুন নিয়ম কার্যকর হবে।
                    </p>
                  </div>

                  <div>
                    <label htmlFor="camp-title" className="mb-1 block text-xs font-semibold text-slate-700">
                      ক্যাম্পেইন শিরোনাম
                    </label>
                    <input
                      id="camp-title"
                      type="text"
                      maxLength={120}
                      value={campaignForm.title}
                      onChange={(e) => setCampaignForm((p) => ({ ...p, title: e.target.value }))}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm outline-none focus:border-slate-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="camp-desc" className="mb-1 block text-xs font-semibold text-slate-700">
                      অফারের বিবরণ
                    </label>
                    <textarea
                      id="camp-desc"
                      rows={3}
                      maxLength={500}
                      value={campaignForm.description}
                      onChange={(e) => setCampaignForm((p) => ({ ...p, description: e.target.value }))}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm outline-none focus:border-slate-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="camp-end" className="mb-1 block text-xs font-semibold text-slate-700">
                        ক্যাম্পেইন শেষের তারিখ ও সময়
                      </label>
                      <input
                        id="camp-end"
                        type="datetime-local"
                        value={campaignForm.endAtLocal}
                        onChange={(e) => setCampaignForm((p) => ({ ...p, endAtLocal: e.target.value }))}
                        className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-xs font-semibold outline-none focus:border-slate-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="camp-max" className="mb-1 block text-xs font-semibold text-slate-700">
                        প্রতি ইউজার ফ্রি লিংক (টি)
                      </label>
                      <input
                        id="camp-max"
                        type="number"
                        min={0}
                        max={100}
                        value={campaignForm.maxFreeGifts}
                        onChange={(e) =>
                          setCampaignForm((p) => ({ ...p, maxFreeGifts: Number(e.target.value) }))
                        }
                        className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-slate-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="camp-hours" className="mb-1 block text-xs font-semibold text-slate-700">
                        প্রতিটি লিংক লাইভ (ঘণ্টা)
                      </label>
                      <input
                        id="camp-hours"
                        type="number"
                        min={1}
                        max={720}
                        value={campaignForm.linkDurationHours}
                        onChange={(e) =>
                          setCampaignForm((p) => ({ ...p, linkDurationHours: Number(e.target.value) }))
                        }
                        className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-slate-400"
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={campaignForm.enabled}
                      onChange={(e) => setCampaignForm((p) => ({ ...p, enabled: e.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
                    />
                    <span>ক্যাম্পেইন সক্রিয় রাখুন (Enabled)</span>
                  </label>

                  <button
                    type="submit"
                    disabled={savingCampaign}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    <span>{savingCampaign ? 'সেভ হচ্ছে…' : 'ক্যাম্পেইন সেভ করুন'}</span>
                  </button>
                </form>
              </div>
            );
          })()}

          {/* ===== PAYMENTS TAB ===== */}
          {tab === 'payments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPaymentFilter(st)}
                      className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        paymentFilter === st
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {st === 'all' ? 'সব' : st === 'pending' ? 'পেন্ডিং' : st === 'approved' ? 'অ্যাপ্রুভড' : 'রিজেক্টেড'}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="TrxID, নম্বর বা ইমেইল…"
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                {filteredPayments.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-slate-500">
                    কোনো পেমেন্ট রিকোয়েস্ট পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                      <thead className="border-b border-[#E2E8F0] bg-slate-50 text-xs font-semibold text-slate-500">
                        <tr>
                          <th className="px-5 py-3">গ্রাহক</th>
                          <th className="px-5 py-3">মাধ্যম ও নম্বর</th>
                          <th className="px-5 py-3">TrxID</th>
                          <th className="px-5 py-3 text-right">টাকা</th>
                          <th className="px-5 py-3">স্ট্যাটাস</th>
                          <th className="px-5 py-3 text-right">অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {filteredPayments.map((req) => (
                          <tr key={req.id} className="align-top hover:bg-slate-50/60">
                            <td className="px-5 py-3">
                              <div className="font-semibold text-slate-900">{req.userName}</div>
                              <div className="text-xs text-slate-500">{req.userEmail}</div>
                              <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                                {formatDate(req.createdAt)}
                              </div>
                            </td>
                            <td className="px-5 py-3 text-xs">
                              <div className="font-bold text-slate-800">
                                {formatPaymentMethodLabel(req.method, req.methodLabel)}
                              </div>
                              <div className="font-mono text-slate-600 tabular-nums">{req.senderNumber}</div>
                            </td>
                            <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900">
                              {req.trxId}
                            </td>
                            <td className="px-5 py-3 text-right font-semibold tabular-nums">
                              ৳{toBn(req.amount)}
                            </td>
                            <td className="px-5 py-3 text-xs">
                              <span
                                className={`font-bold ${
                                  req.status === 'approved'
                                    ? 'text-[#16A34A]'
                                    : req.status === 'rejected'
                                      ? 'text-[#DC2626]'
                                      : 'text-[#D97706]'
                                }`}
                              >
                                {req.status === 'approved'
                                  ? 'অ্যাপ্রুভড'
                                  : req.status === 'rejected'
                                    ? 'রিজেক্টেড'
                                    : 'পেন্ডিং'}
                              </span>
                              {req.adminNote && (
                                <p className="mt-0.5 max-w-[180px] text-[11px] text-slate-500">
                                  {req.adminNote}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right">
                              {req.status === 'pending' ? (
                                rejectingId === req.id ? (
                                  <div className="flex flex-col items-end gap-1.5">
                                    <input
                                      type="text"
                                      value={rejectNote}
                                      onChange={(e) => setRejectNote(e.target.value)}
                                      placeholder="রিজেক্টের কারণ লিখুন"
                                      className="w-44 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs outline-none focus:border-red-400"
                                    />
                                    <div className="flex gap-1.5">
                                      <button
                                        type="button"
                                        disabled={busyId === req.id}
                                        onClick={() => void handleReject(req.id)}
                                        className="cursor-pointer rounded-md bg-red-600 px-2.5 py-1 text-xs font-bold text-white"
                                      >
                                        নিশ্চিত রিজেক্ট
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRejectingId(null);
                                          setRejectNote('');
                                        }}
                                        className="cursor-pointer rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-600"
                                      >
                                        বাতিল
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="inline-flex gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busyId === req.id}
                                      onClick={() => void handleApprove(req)}
                                      className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                      অ্যাপ্রুভ
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId === req.id}
                                      onClick={() => setRejectingId(req.id)}
                                      className="cursor-pointer rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                                    >
                                      রিজেক্ট
                                    </button>
                                  </div>
                                )
                              ) : (
                                <span className="text-[11px] text-slate-400">{req.reviewedBy || '—'}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===== USERS & MANUAL ACCESS TAB ===== */}
          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  যেকোনো ইউজারকে পেমেন্ট ছাড়াও সরাসরি ম্যানুয়ালি লাইফটাইম অ্যাক্সেস দিতে বা বাতিল করতে পারবেন।
                </p>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="নাম বা ইমেইল খুঁজুন…"
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                {filteredUsers.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-slate-500">
                    এখনো কোনো ইউজার পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                      <thead className="border-b border-[#E2E8F0] bg-slate-50 text-xs font-semibold text-slate-500">
                        <tr>
                          <th className="px-5 py-3">ইউজার</th>
                          <th className="px-5 py-3">অ্যাক্সেস</th>
                          <th className="px-5 py-3">ফ্রি লিংক</th>
                          <th className="px-5 py-3">সোর্স ও নোট</th>
                          <th className="px-5 py-3">শেষ লগইন</th>
                          <th className="px-5 py-3 text-right">ম্যানুয়াল ম্যানেজ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {filteredUsers.map((u) => {
                          const ent = entitlements[u.uid];
                          const active = Boolean(ent?.lifetimeAccess);
                          const pCount = promoUsages[u.uid]?.count || 0;
                          return (
                            <tr key={u.uid} className="align-top hover:bg-slate-50/60">
                              <td className="px-5 py-3">
                                <div className="font-semibold text-slate-900">{u.displayName}</div>
                                <div className="font-mono text-xs text-slate-500">{u.email}</div>
                              </td>
                              <td className="px-5 py-3 text-xs font-bold">
                                <span className={active ? 'text-[#16A34A]' : 'text-slate-500'}>
                                  {active ? 'লাইফটাইম সক্রিয়' : 'ফ্রি / ডেমো'}
                                </span>
                              </td>
                              <td className="px-5 py-3 text-xs font-semibold text-slate-700 tabular-nums">
                                {toBn(pCount)}/{toBn(campaignForm.maxFreeGifts)}
                              </td>
                              <td className="px-5 py-3 text-xs text-slate-600">
                                {ent ? (
                                  <>
                                    <div className="font-medium">
                                      {ent.source === 'manual' ? 'ম্যানুয়াল' : 'পেমেন্ট'}
                                    </div>
                                    <div className="text-[11px] text-slate-400">{ent.note}</div>
                                  </>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-5 py-3 text-xs text-slate-500 tabular-nums">
                                {formatDate(u.lastLoginAt)}
                              </td>
                              <td className="px-5 py-3 text-right">
                                {manualNoteUid === u.uid ? (
                                  <div className="flex flex-col items-end gap-1.5">
                                    <input
                                      type="text"
                                      value={manualNoteText}
                                      onChange={(e) => setManualNoteText(e.target.value)}
                                      placeholder="নোট (ঐচ্ছিক)"
                                      className="w-40 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs outline-none focus:border-slate-400"
                                    />
                                    <div className="flex gap-1.5">
                                      <button
                                        type="button"
                                        disabled={busyId === u.uid}
                                        onClick={() => void handleManualAccess(u.uid, !active, manualNoteText)}
                                        className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-bold text-white ${
                                          active ? 'bg-red-600' : 'bg-emerald-600'
                                        }`}
                                      >
                                        {active ? 'নিশ্চিত বাতিল' : 'নিশ্চিত চালু'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setManualNoteUid(null);
                                          setManualNoteText('');
                                        }}
                                        className="cursor-pointer rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs text-slate-600"
                                      >
                                        বাদ
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === u.uid}
                                    onClick={() => setManualNoteUid(u.uid)}
                                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                                      active
                                        ? 'border-red-200 bg-white text-red-600 hover:bg-red-50'
                                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    }`}
                                  >
                                    {active ? 'অ্যাক্সেস বাতিল' : 'অ্যাক্সেস দাও'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===== GIFTS TAB ===== */}
          {tab === 'gifts' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 tabular-nums">মোট গিফট: {toBn(gifts.length)}টি</p>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={giftSearch}
                    onChange={(e) => setGiftSearch(e.target.value)}
                    placeholder="শিরোনাম, নাম বা স্লাগ…"
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                {filteredGifts.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-slate-500">কোনো গিফট পাওয়া যায়নি।</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                      <thead className="border-b border-[#E2E8F0] bg-slate-50 text-xs font-semibold text-slate-500">
                        <tr>
                          <th className="px-5 py-3">গিফট</th>
                          <th className="px-5 py-3">স্লাগ</th>
                          <th className="px-5 py-3">ছবি</th>
                          <th className="px-5 py-3">প্ল্যান / মেয়াদ</th>
                          <th className="px-5 py-3 text-right">অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {filteredGifts.map((g) => {
                          const expired = isGiftExpired(g);
                          const remMs = getGiftRemainingMs(g);
                          const remHours = remMs !== null ? Math.ceil(remMs / 3600000) : null;
                          return (
                          <tr key={g.slug} className="hover:bg-slate-50/60">
                            <td className="px-5 py-3">
                              <div className="font-semibold text-slate-900">{g.title}</div>
                              <div className="text-xs text-slate-500">
                                {g.boyName} ♥ {g.girlName}
                              </div>
                            </td>
                            <td className="px-5 py-3 font-mono text-xs text-slate-600">{g.slug}</td>
                            <td className="px-5 py-3 text-xs tabular-nums">{toBn(g.photos.length)}টি</td>
                            <td className="px-5 py-3 text-xs font-bold">
                              {!g.isPublished ? (
                                <span className="text-[#D97706]">ড্রাফট / লকড</span>
                              ) : expired ? (
                                <span className="text-red-600">মেয়াদ শেষ (ইনঅ্যাকটিভ)</span>
                              ) : g.publishMode === 'promo' ? (
                                <span className="text-rose-600 tabular-nums">
                                  প্রোমো · বাকি ~{toBn(remHours ?? 0)}ঘ.
                                </span>
                              ) : (
                                <span className="text-[#16A34A]">লাইফটাইম লাইভ</span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <a
                                  href={`/?gift=${g.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-slate-600 hover:bg-slate-100"
                                  title="খুলে দেখুন"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                                <button
                                  type="button"
                                  disabled={busyId === g.slug}
                                  onClick={() => void handleToggleGift(g.slug, !g.isPublished)}
                                  className="cursor-pointer rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  {g.isPublished ? 'লক করুন' : 'পাবলিশ'}
                                </button>
                                {confirmDeleteSlug === g.slug ? (
                                  <button
                                    type="button"
                                    disabled={busyId === g.slug}
                                    onClick={() => void handleDeleteGift(g.slug)}
                                    className="cursor-pointer rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white"
                                  >
                                    নিশ্চিত মুছুন
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSlug(g.slug)}
                                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                    title="মুছুন"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===== PAYMENT SETTINGS TAB ===== */}
          {tab === 'settings' && (
            <form
              onSubmit={(e) => void handleSaveSettings(e)}
              className="max-w-xl space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900">পেমেন্ট ও বিকাশ/নগদ কনফিগারেশন</h2>
                <p className="mt-1 text-xs text-slate-500">
                  এখানে যে নম্বর ও মূল্য সেভ করবেন, তা কাস্টমারের চেকআউট স্ক্রিনে তাৎক্ষণিকভাবে দেখাবে।
                </p>
              </div>

              <div>
                <label htmlFor="set-price" className="mb-1 block text-xs font-semibold text-slate-700">
                  লাইফটাইম অ্যাক্সেস মূল্য (টাকা)
                </label>
                <input
                  id="set-price"
                  type="number"
                  min={0}
                  max={100000}
                  value={settingsForm.priceBdt}
                  onChange={(e) => setSettingsForm((p) => ({ ...p, priceBdt: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="set-bkash" className="mb-1 block text-xs font-semibold text-slate-700">
                    বিকাশ নম্বর (bKash)
                  </label>
                  <input
                    id="set-bkash"
                    type="text"
                    maxLength={30}
                    value={settingsForm.bkashNumber}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, bkashNumber: e.target.value }))}
                    placeholder="01XXXXXXXXX"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-slate-400"
                  />
                </div>
                <div>
                  <label htmlFor="set-nagad" className="mb-1 block text-xs font-semibold text-slate-700">
                    নগদ নম্বর (Nagad)
                  </label>
                  <input
                    id="set-nagad"
                    type="text"
                    maxLength={30}
                    value={settingsForm.nagadNumber}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, nagadNumber: e.target.value }))}
                    placeholder="01XXXXXXXXX"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="set-wa" className="mb-1 block text-xs font-semibold text-slate-700">
                  সাপোর্ট WhatsApp নম্বর (দেশ কোড সহ, যেমন 8801XXXXXXXXX)
                </label>
                <input
                  id="set-wa"
                  type="text"
                  maxLength={30}
                  value={settingsForm.supportWhatsapp}
                  onChange={(e) => setSettingsForm((p) => ({ ...p, supportWhatsapp: e.target.value }))}
                  placeholder="8801XXXXXXXXX"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-slate-400"
                />
              </div>

              <div>
                <label htmlFor="set-inst" className="mb-1 block text-xs font-semibold text-slate-700">
                  পেমেন্ট নির্দেশনা
                </label>
                <textarea
                  id="set-inst"
                  rows={3}
                  maxLength={800}
                  value={settingsForm.instructions}
                  onChange={(e) => setSettingsForm((p) => ({ ...p, instructions: e.target.value }))}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm outline-none focus:border-slate-400"
                />
              </div>

              {/* Other / Custom Payment Methods Manager */}
              <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    অন্যান্য পেমেন্ট মেথড (Rocket, Upay, Bank, Card…)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    বিকাশ ও নগদের পাশাপাশি সর্বোচ্চ ১২টি অতিরিক্ত পেমেন্ট মেথড যোগ বা চালু/বন্ধ করুন।
                  </p>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'rocket', label: 'Rocket (রকেট)', type: 'Personal' },
                    { id: 'upay', label: 'Upay (উপায়)', type: 'Personal' },
                    { id: 'cellfin', label: 'CellFin', type: 'Personal' },
                    { id: 'bank', label: 'Bank Transfer', type: 'Bank Account' },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setNewMethodLabel(preset.label);
                        setNewMethodType(preset.type);
                      }}
                      className="cursor-pointer rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>

                {/* Existing Custom Methods List */}
                {(settingsForm.otherMethods || []).length > 0 && (
                  <div className="space-y-2">
                    {(settingsForm.otherMethods || []).map((m, idx) => (
                      <div
                        key={`${m.id}_${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">{m.label}</span>
                            {m.accountType && (
                              <span className="text-[11px] font-medium text-slate-500">({m.accountType})</span>
                            )}
                          </div>
                          <div className="font-mono text-xs text-slate-600">{m.accountNumber}</div>
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-600">
                            <input
                              type="checkbox"
                              checked={m.enabled}
                              onChange={(e) => {
                                const next = (settingsForm.otherMethods || []).map((item, i) =>
                                  i === idx ? { ...item, enabled: e.target.checked } : item,
                                );
                                setSettingsForm((p) => ({ ...p, otherMethods: next }));
                              }}
                              className="h-3.5 w-3.5 accent-emerald-600"
                            />
                            <span>{m.enabled ? 'চালু' : 'বন্ধ'}</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const next = (settingsForm.otherMethods || []).filter((_, i) => i !== idx);
                              setSettingsForm((p) => ({ ...p, otherMethods: next }));
                            }}
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-red-200 text-red-600 hover:bg-red-50"
                            aria-label="মেথড মুছুন"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add New Method Inputs */}
                {(settingsForm.otherMethods || []).length < 12 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      maxLength={60}
                      value={newMethodLabel}
                      onChange={(e) => setNewMethodLabel(e.target.value)}
                      placeholder="মেথডের নাম (যেমন: Rocket)"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs outline-none focus:border-slate-400 sm:col-span-4"
                    />
                    <input
                      type="text"
                      maxLength={60}
                      value={newMethodAccount}
                      onChange={(e) => setNewMethodAccount(e.target.value)}
                      placeholder="নম্বর বা অ্যাকাউন্ট তথ্য"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-xs outline-none focus:border-slate-400 sm:col-span-4"
                    />
                    <input
                      type="text"
                      maxLength={30}
                      value={newMethodType}
                      onChange={(e) => setNewMethodType(e.target.value)}
                      placeholder="ধরন (Personal/Bank)"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs outline-none focus:border-slate-400 sm:col-span-2"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const cleanLabel = newMethodLabel.trim();
                        const cleanAcc = newMethodAccount.trim();
                        if (!cleanLabel || !cleanAcc) {
                          showNotice('err', 'নতুন মেথডের নাম ও নম্বর/অ্যাকাউন্ট তথ্য দিন।');
                          return;
                        }
                        const slugId =
                          cleanLabel
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '_')
                            .replace(/^_|_$/g, '')
                            .slice(0, 20) || `m_${Date.now().toString(36)}`;
                        const uniqueId = (settingsForm.otherMethods || []).some((x) => x.id === slugId)
                          ? `${slugId}_${Date.now().toString(36).slice(-3)}`
                          : slugId;
                        const entry: CustomPaymentMethod = {
                          id: uniqueId,
                          label: cleanLabel,
                          accountNumber: cleanAcc,
                          accountType: newMethodType.trim().slice(0, 30),
                          enabled: true,
                        };
                        setSettingsForm((p) => ({
                          ...p,
                          otherMethods: [...(p.otherMethods || []), entry],
                        }));
                        setNewMethodLabel('');
                        setNewMethodAccount('');
                        setNewMethodType('Personal');
                      }}
                      className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg bg-slate-800 px-3 text-xs font-bold text-white hover:bg-slate-700 sm:col-span-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>যোগ</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>{savingSettings ? 'সেভ হচ্ছে…' : 'সেটিংস সেভ করুন'}</span>
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
