import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Gift,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteMyGift,
  fetchMyGifts,
  fetchMyPaymentRequests,
  formatPaymentMethodLabel,
  getGiftRemainingMs,
  isGiftExpired,
  PUBLIC_SITE_URL,
  publishExistingGiftAsPromo,
  publishMyGift,
  submitPaymentRequest,
  toDateFromUnknown,
} from '../lib/firebase';
import { DEFAULT_SAMPLE_PHOTOS } from '../lib/templates';
import type { PaymentMethod, PaymentRequest, StoredGiftDoc } from '../types';
import { useAuth } from './AuthProvider';

export type UserDashboardTab = 'overview' | 'gifts' | 'subscription' | 'profile';

interface UserDashboardProps {
  initialTab?: UserDashboardTab;
  highlightMessage?: string;
  onBackHome: () => void;
  onStartBuilder: () => void;
  onOpenGiftPreview: (gift: StoredGiftDoc) => void;
}

function toBn(val: number | string): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val)
    .split('')
    .map((ch) => digits[Number(ch)] ?? ch)
    .join('');
}

function formatDateBn(value: unknown): string {
  const d = toDateFromUnknown(value);
  if (!d) return '—';
  return d.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${toBn(days)} দিন ${toBn(pad(hours))}:${toBn(pad(mins))}:${toBn(pad(secs))}`;
  }
  return `${toBn(pad(hours))}:${toBn(pad(mins))}:${toBn(pad(secs))}`;
}

export function UserDashboard({
  initialTab = 'overview',
  highlightMessage,
  onBackHome,
  onStartBuilder,
  onOpenGiftPreview,
}: UserDashboardProps) {
  const {
    user,
    hasLifetimeAccess,
    entitlement,
    paymentSettings,
    campaignSettings,
    isCampaignActive,
    promoUsage,
    remainingPromoLinks,
    authError,
    authNotice,
    updateDisplayName,
    sendVerification,
    sendResetEmail,
    signOutUser,
    refreshEntitlement,
    refreshPaymentSettings,
    refreshCampaignSettings,
    refreshPromoUsage,
    clearAuthError,
  } = useAuth();

  const [tab, setTab] = useState<UserDashboardTab>(initialTab);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loadingData, setLoadingData] = useState(false);
  const [gifts, setGifts] = useState<StoredGiftDoc[]>([]);
  const [requests, setRequests] = useState<PaymentRequest[]>([]);

  // Feedback & actions
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    highlightMessage ? { type: 'ok', text: highlightMessage } : null,
  );
  const [copiedKey, setCopiedKey] = useState('');
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);

  // Payment form
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [customMethodName, setCustomMethodName] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Profile form
  const [nameInput, setNameInput] = useState(user?.displayName || '');
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (highlightMessage) {
      setNotice({ type: 'ok', text: highlightMessage });
    }
  }, [highlightMessage]);

  useEffect(() => {
    setNameInput(user?.displayName || '');
  }, [user?.displayName]);

  // Live 1-second local tick for campaign & 24h promo link countdowns (zero Firestore reads)
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const flashNotice = useCallback((type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [myGifts, myReqs] = await Promise.all([
        fetchMyGifts(user.uid),
        fetchMyPaymentRequests(user.uid),
        refreshEntitlement(),
        refreshPaymentSettings(),
        refreshCampaignSettings(),
        refreshPromoUsage(),
      ]);
      setGifts(myGifts);
      setRequests(myReqs);
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'ডেটা লোড করা যায়নি।');
    } finally {
      setLoadingData(false);
    }
  }, [
    user,
    refreshEntitlement,
    refreshPaymentSettings,
    refreshCampaignSettings,
    refreshPromoUsage,
    flashNotice,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2000);
    } catch {
      flashNotice('err', 'কপি করা যায়নি—হাতে কপি করুন।');
    }
  };

  const giftStats = useMemo(() => {
    let liveCount = 0;
    let expiredCount = 0;
    let draftCount = 0;
    gifts.forEach((g) => {
      if (!g.isPublished) {
        draftCount += 1;
      } else if (isGiftExpired(g, nowMs)) {
        expiredCount += 1;
      } else {
        liveCount += 1;
      }
    });
    return { total: gifts.length, liveCount, expiredCount, draftCount };
  }, [gifts, nowMs]);

  const campaignEndDate = toDateFromUnknown(campaignSettings.endAt);
  const campaignRemainingMs = campaignEndDate ? Math.max(0, campaignEndDate.getTime() - nowMs) : 0;
  const campaignLive = isCampaignActive && campaignRemainingMs > 0;
  const usedPromo = promoUsage?.count || 0;
  const maxPromo = campaignSettings.maxFreeGifts;
  const promoPct = maxPromo > 0 ? Math.min(100, Math.round((usedPromo / maxPromo) * 100)) : 100;

  const isPseudoEmail = Boolean(user?.email?.endsWith('@amader-golpo.app'));
  const displayIdentifier = isPseudoEmail
    ? (user?.email || '').replace('@amader-golpo.app', '')
    : user?.email || '';

  const handlePublishLifetime = async (slug: string) => {
    setBusySlug(slug);
    try {
      await publishMyGift(slug);
      setGifts((prev) =>
        prev.map((g) =>
          g.slug === slug ? { ...g, isPublished: true, publishMode: 'lifetime', expiresAt: null } : g,
        ),
      );
      flashNotice('ok', 'গিফট লিংকটি এখন স্থায়ীভাবে (লাইফটাইম) লাইভ আছে!');
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'চালু করা যায়নি।');
    } finally {
      setBusySlug(null);
    }
  };

  const handlePublishPromo = async (slug: string) => {
    if (!user) return;
    setBusySlug(slug);
    try {
      const expDate = await publishExistingGiftAsPromo({
        slug,
        uid: user.uid,
        linkDurationHours: campaignSettings.linkDurationHours,
        currentPromoCount: usedPromo,
      });
      setGifts((prev) =>
        prev.map((g) =>
          g.slug === slug
            ? { ...g, isPublished: true, publishMode: 'promo', expiresAt: expDate }
            : g,
        ),
      );
      await refreshPromoUsage();
      flashNotice(
        'ok',
        `গিফট লিংকটি ফ্রিতে চালু হয়েছে! এটি ${toBn(campaignSettings.linkDurationHours)} ঘণ্টা লাইভ থাকবে।`,
      );
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'ফ্রি লিংক চালু করা যায়নি।');
    } finally {
      setBusySlug(null);
    }
  };

  const handleDeleteGift = async (slug: string) => {
    setBusySlug(slug);
    try {
      await deleteMyGift(slug);
      setGifts((prev) => prev.filter((g) => g.slug !== slug));
      setConfirmDeleteSlug(null);
      flashNotice('ok', 'গিফটটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'মুছে ফেলা যায়নি।');
    } finally {
      setBusySlug(null);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanSender = senderNumber.trim();
    const cleanTrx = trxId.trim().toUpperCase();
    const isWallet = method === 'bkash' || method === 'nagad';
    const enabledOthers = (paymentSettings.otherMethods || []).filter((m) => m.enabled);
    const matchedCustom = enabledOthers.find((m) => m.id === method);
    const resolvedLabel =
      method === 'other'
        ? customMethodName.trim() || 'অন্যান্য'
        : matchedCustom?.label || formatPaymentMethodLabel(method);

    if (method === 'other' && customMethodName.trim().length < 2) {
      flashNotice('err', 'অনুগ্রহ করে যে মাধ্যমে পেমেন্ট করেছেন তার নাম লিখুন।');
      return;
    }
    if (cleanSender.length < (isWallet ? 10 : 4)) {
      flashNotice(
        'err',
        isWallet
          ? 'সঠিক ১১ সংখ্যার মোবাইল নম্বর লিখুন যেখান থেকে টাকা পাঠিয়েছেন।'
          : 'যে নম্বর বা অ্যাকাউন্ট থেকে টাকা পাঠিয়েছেন তা লিখুন।',
      );
      return;
    }
    if (cleanTrx.length < 4) {
      flashNotice('err', 'সঠিক Transaction ID (TrxID) লিখুন।');
      return;
    }
    setSubmittingPayment(true);
    try {
      await submitPaymentRequest({
        userId: user.uid,
        userName: user.displayName || displayIdentifier || 'গ্রাহক',
        userEmail: user.email || '',
        method,
        methodLabel: resolvedLabel,
        senderNumber: cleanSender,
        trxId: cleanTrx,
        amount: paymentSettings.priceBdt,
      });
      setSenderNumber('');
      setTrxId('');
      setCustomMethodName('');
      flashNotice(
        'ok',
        'পেমেন্ট তথ্য সফলভাবে জমা হয়েছে! অ্যাডমিন যাচাই করলেই আপনার লাইফটাইম সাবস্ক্রিপশন চালু হয়ে যাবে।',
      );
      await loadAll();
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'পেমেন্ট সাবমিট করা যায়নি।');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    clearAuthError();
    const ok = await updateDisplayName(nameInput);
    setSavingName(false);
    if (ok) flashNotice('ok', 'আপনার প্রোফাইল নাম আপডেট হয়েছে।');
  };

  const handleLogout = async () => {
    await signOutUser();
    onBackHome();
  };

  if (!user) return null;

  const hasPending = requests.some((r) => r.status === 'pending');
  const cleanWa = paymentSettings.supportWhatsapp.replace(/[^0-9]/g, '');
  const waNotifyUrl = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(
        `আসসালামু আলাইকুম, আমি আমাদের গল্প ৩ডি লাভ গ্যালারির লাইফটাইম সাবস্ক্রিপশনের জন্য ৳${paymentSettings.priceBdt} পেমেন্ট করেছি।\nঅ্যাকাউন্ট: ${displayIdentifier}\nসর্বশেষ TrxID: ${requests[0]?.trxId || ''}`,
      )}`
    : '';

  const navItems: { id: UserDashboardTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'ওভারভিউ', icon: LayoutDashboard },
    { id: 'gifts', label: 'আমার গিফট', icon: Gift, count: giftStats.total },
    { id: 'subscription', label: 'সাবস্ক্রিপশন', icon: CreditCard },
    { id: 'profile', label: 'প্রোফাইল', icon: UserIcon },
  ];

  const userInitial = (user.displayName || displayIdentifier || 'U').trim().charAt(0).toUpperCase();
  const createdTime = user.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('bn-BD', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '—';
  const lastSignInTime = user.metadata?.lastSignInTime
    ? new Date(user.metadata.lastSignInTime).toLocaleDateString('bn-BD', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

  const renderGiftCard = (g: StoredGiftDoc) => {
    const expired = isGiftExpired(g, nowMs);
    const remainingMs = getGiftRemainingMs(g, nowMs);
    const isLifetime = g.isPublished && g.publishMode === 'lifetime';
    const isPromoLive = g.isPublished && !isLifetime && !expired;
    const shareUrl = `${PUBLIC_SITE_URL}/?gift=${g.slug}`;
    const thumb = g.photos[0]?.url || DEFAULT_SAMPLE_PHOTOS[0].url;
    const waShareUrl = `https://wa.me/?text=${encodeURIComponent(
      `${g.girlName || 'প্রিয় মানুষ'}, তোমার জন্য একটা ৩ডি সারপ্রাইজ বানিয়েছি ❤️\nখুলে দেখো: ${shareUrl}`,
    )}`;

    return (
      <div
        key={g.slug}
        className="flex flex-col overflow-hidden rounded-2xl border border-[#ebd4dc] bg-white sm:flex-row"
      >
        <div className="relative h-36 w-full shrink-0 bg-[#f6e4ea] sm:h-auto sm:w-40">
          <img
            src={thumb}
            alt={g.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-[#2c1621]">{g.title}</h3>
                <p className="mt-0.5 text-xs text-[#6f4c5c]">
                  {g.boyName} ♥ {g.girlName} · {toBn(g.photos.length)}টি ছবি · তৈরি {formatDateBn(g.createdAt)}
                </p>
              </div>

              {isLifetime && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#eefbf3] px-2.5 py-1 text-[11px] font-bold text-[#15803d]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>লাইফটাইম লাইভ</span>
                </span>
              )}
              {isPromoLive && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#fff3f6] px-2.5 py-1 text-[11px] font-bold text-[#a52852] tabular-nums">
                  <Clock className="h-3.5 w-3.5" />
                  <span>ফ্রি লাইভ · বাকি {remainingMs !== null ? formatCountdown(remainingMs) : 'সক্রিয়'}</span>
                </span>
              )}
              {expired && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#fef2f2] px-2.5 py-1 text-[11px] font-bold text-[#b91c1c]">
                  <XCircle className="h-3.5 w-3.5" />
                  <span>মেয়াদ শেষ (ইনঅ্যাকটিভ)</span>
                </span>
              )}
              {!g.isPublished && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#fff8eb] px-2.5 py-1 text-[11px] font-bold text-[#b45309]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>ড্রাফট</span>
                </span>
              )}
            </div>

            {(isLifetime || isPromoLive) && (
              <div className="mt-2.5 rounded-xl border border-[#f2e2e8] bg-[#fffafb] px-3 py-1.5 font-mono text-xs break-all text-[#5a3b49]">
                {shareUrl}
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenGiftPreview(g)}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#e7c7d2] bg-white px-3.5 text-xs font-bold text-[#6e1f3e] hover:bg-[#fff0f4]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>প্রিভিউ</span>
            </button>

            {(isLifetime || isPromoLive) && (
              <>
                <button
                  type="button"
                  onClick={() => void copyText(shareUrl, `gift_${g.slug}`)}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#cf4370] px-3.5 text-xs font-bold text-white hover:bg-[#be3662]"
                >
                  {copiedKey === `gift_${g.slug}` ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === `gift_${g.slug}` ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
                </button>

                <a
                  href={waShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#1da851] px-3.5 text-xs font-bold text-white hover:bg-[#179446]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
              </>
            )}

            {(!g.isPublished || expired) && hasLifetimeAccess && (
              <button
                type="button"
                disabled={busySlug === g.slug}
                onClick={() => void handlePublishLifetime(g.slug)}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#16a34a] px-3.5 text-xs font-bold text-white hover:bg-[#15803d] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{busySlug === g.slug ? 'চালু হচ্ছে…' : 'লাইফটাইম চালু করো'}</span>
              </button>
            )}

            {!g.isPublished && !hasLifetimeAccess && campaignLive && remainingPromoLinks > 0 && (
              <button
                type="button"
                disabled={busySlug === g.slug}
                onClick={() => void handlePublishPromo(g.slug)}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#cf4370] px-3.5 text-xs font-bold text-white hover:bg-[#be3662] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {busySlug === g.slug
                    ? 'চালু হচ্ছে…'
                    : `ফ্রি চালু (${toBn(campaignSettings.linkDurationHours)} ঘণ্টা)`}
                </span>
              </button>
            )}

            {(expired || (!g.isPublished && (!campaignLive || remainingPromoLinks === 0))) &&
              !hasLifetimeAccess && (
                <button
                  type="button"
                  onClick={() => setTab('subscription')}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#fdeaf0] px-3.5 text-xs font-bold text-[#98234a] hover:bg-[#fbd4e2]"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>সাবস্ক্রিপশন নিয়ে চালু করো</span>
                </button>
              )}

            {confirmDeleteSlug === g.slug ? (
              <div className="ml-auto inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busySlug === g.slug}
                  onClick={() => void handleDeleteGift(g.slug)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center rounded-full bg-[#dc2626] px-3 text-xs font-bold text-white"
                >
                  নিশ্চিত মুছুন
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSlug(null)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center rounded-full border border-[#ebd4dc] px-3 text-xs font-semibold text-[#6f4c5c]"
                >
                  না
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteSlug(g.slug)}
                title="গিফট মুছুন"
                className="ml-auto inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#f2d5de] text-[#b42350] hover:bg-[#fff0f4]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#fff5f2] text-[#2c1621] lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[250px] shrink-0 flex-col border-r border-[#edd4dd] bg-white lg:flex">
        <div className="border-b border-[#f0dce3] px-5 py-5">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#8a6877] hover:text-[#cf4370]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>হোমে ফিরে যাও</span>
          </button>
          <div className="mt-4 flex items-center gap-3">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'প্রোফাইল'}
                referrerPolicy="no-referrer"
                className="h-11 w-11 rounded-full object-cover ring-2 ring-[#f3d1dc]"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#cf4370] text-base font-bold text-white">
                {userInitial}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#2c1621]">
                {user.displayName || displayIdentifier}
              </p>
              <p className="truncate text-xs text-[#7c5867]">
                {hasLifetimeAccess ? 'লাইফটাইম সদস্য' : 'ফ্রি অ্যাকাউন্ট'}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#fdeaf0] text-[#98234a]'
                    : 'text-[#5a3b49] hover:bg-[#fff6f9] hover:text-[#2c1621]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="text-xs font-bold tabular-nums opacity-75">{toBn(item.count)}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[#f0dce3] p-4">
          <button
            type="button"
            onClick={onStartBuilder}
            className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#cf4370] px-4 text-sm font-bold text-white hover:bg-[#be3662]"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন গিফট বানাও</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#ebd4dc] text-xs font-semibold text-[#6f4c5c] hover:bg-[#fff0f4]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Main Panel */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="safe-top shrink-0 border-b border-[#edd4dd] bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#ebd4dc] text-[#5a3b49] lg:hidden"
                aria-label="হোমে ফিরুন"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h1
                  className="text-xl leading-tight text-[#2c1621]"
                  style={{ fontFamily: 'var(--font-bangla-serif)' }}
                >
                  {navItems.find((n) => n.id === tab)?.label}
                </h1>
                <p className="hidden text-xs text-[#7c5867] sm:block">
                  স্বাগতম, {user.displayName || displayIdentifier}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadAll()}
                disabled={loadingData}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#ebd4dc] bg-white px-3 text-xs font-semibold text-[#5a3b49] hover:bg-[#fff6f9] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">রিফ্রেশ</span>
              </button>
              <button
                type="button"
                onClick={onStartBuilder}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#cf4370] px-3.5 text-xs font-bold text-white hover:bg-[#be3662] lg:hidden"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>নতুন গিফট</span>
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Tabs */}
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5 lg:hidden">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    active ? 'bg-[#cf4370] text-white' : 'bg-[#fff5f8] text-[#5a3b49]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="admin-scroll flex-1 overflow-y-auto p-4 pb-16 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-4xl space-y-6">
            {notice && (
              <div
                role="status"
                className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
                  notice.type === 'ok'
                    ? 'border-[#b7e4c7] bg-[#eefbf3] text-[#14532d]'
                    : 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
                }`}
              >
                {notice.text}
              </div>
            )}

            {/* ===== OVERVIEW TAB ===== */}
            {tab === 'overview' && (
              <div className="space-y-6">
                {/* KPI Cards */}
                <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
                  <div className="rounded-2xl border border-[#ebd4dc] bg-white p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#7c5867]">অ্যাকাউন্ট প্ল্যান</p>
                    <p
                      className={`mt-1.5 text-xl font-bold ${
                        hasLifetimeAccess ? 'text-[#15803d]' : 'text-[#2c1621]'
                      }`}
                    >
                      {hasLifetimeAccess ? 'লাইফটাইম' : 'ফ্রি'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#8a6877]">
                      {hasLifetimeAccess ? 'স্থায়ী শেয়ার চালু' : 'সাবস্ক্রিপশন বাকি'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#ebd4dc] bg-white p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#7c5867]">ফ্রি ক্যাম্পেইন লিংক</p>
                    <p className="mt-1.5 text-xl font-bold text-[#a52852] tabular-nums">
                      {toBn(usedPromo)}/{toBn(maxPromo)} ব্যবহৃত
                    </p>
                    <p className="mt-1 text-[11px] text-[#8a6877]">
                      {campaignLive
                        ? `বাকি ${toBn(remainingPromoLinks)}টি ফ্রি লিংক`
                        : 'ক্যাম্পেইন বন্ধ'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#ebd4dc] bg-white p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#7c5867]">মোট গিফট</p>
                    <p className="mt-1.5 text-xl font-bold text-[#2c1621] tabular-nums">
                      {toBn(giftStats.total)}টি
                    </p>
                    <p className="mt-1 text-[11px] text-[#8a6877]">
                      ড্রাফট: {toBn(giftStats.draftCount)}টি
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#ebd4dc] bg-white p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#7c5867]">এখন লাইভ লিংক</p>
                    <p className="mt-1.5 text-xl font-bold text-[#15803d] tabular-nums">
                      {toBn(giftStats.liveCount)}টি
                    </p>
                    <p className="mt-1 text-[11px] text-[#8a6877]">
                      মেয়াদ শেষ: {toBn(giftStats.expiredCount)}টি
                    </p>
                  </div>
                </div>

                {/* Live Campaign Banner */}
                {campaignLive ? (
                  <div className="rounded-2xl border border-[#efc0cf] bg-gradient-to-br from-[#fff0f5] to-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="max-w-xl">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#a52852]">
                          <Sparkles className="h-4 w-4" />
                          <span>চলমান প্রোমোশনাল ক্যাম্পেইন</span>
                        </div>
                        <h2
                          className="mt-1.5 text-2xl text-[#2c1621]"
                          style={{ fontFamily: 'var(--font-bangla-serif)' }}
                        >
                          {campaignSettings.title}
                        </h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#5c3e4b]">
                          {campaignSettings.description}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#e7c2d0] bg-white px-4 py-3 text-center">
                        <p className="text-[11px] font-semibold text-[#7c5867]">অফার শেষ হতে বাকি</p>
                        <p className="mt-1 font-mono text-base font-bold text-[#a52852] tabular-nums">
                          {formatCountdown(campaignRemainingMs)}
                        </p>
                      </div>
                    </div>

                    {!hasLifetimeAccess && (
                      <div className="mt-4">
                        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#5a3b49]">
                          <span>ফ্রি লিংক ব্যবহার</span>
                          <span className="tabular-nums">
                            {toBn(usedPromo)}/{toBn(maxPromo)} ({toBn(remainingPromoLinks)}টি বাকি)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#f0dce3]">
                          <div
                            className="h-full rounded-full bg-[#cf4370] transition-[width] duration-300"
                            style={{ width: `${promoPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={onStartBuilder}
                        className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#cf4370] px-5 text-sm font-bold text-white hover:bg-[#be3662]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>নতুন গিফট তৈরি করো</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('gifts')}
                        className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-[#e7c7d2] bg-white px-5 text-sm font-bold text-[#6e1f3e] hover:bg-[#fff0f4]"
                      >
                        <Gift className="h-4 w-4" />
                        <span>আমার গিফট দেখো</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  !hasLifetimeAccess && (
                    <div className="rounded-2xl border border-[#ebd4dc] bg-white p-5 sm:flex sm:items-center sm:justify-between sm:gap-4">
                      <div>
                        <p className="text-sm font-bold text-[#2c1621]">
                          প্রোমোশনাল ক্যাম্পেইন এখন বন্ধ আছে
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#6f4c5c]">
                          আনলিমিটেড ও স্থায়ী গিফট লিংক শেয়ার করতে এককালীন ৳{toBn(paymentSettings.priceBdt)} লাইফটাইম সাবস্ক্রিপশন নিন।
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('subscription')}
                        className="mt-3 inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-full bg-[#cf4370] px-5 text-sm font-bold text-white hover:bg-[#be3662] sm:mt-0"
                      >
                        <CreditCard className="h-4 w-4" />
                        <span>সাবস্ক্রিপশন নাও</span>
                      </button>
                    </div>
                  )
                )}

                {/* Recent Gifts */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#2c1621]">সাম্প্রতিক গিফটসমূহ</h2>
                    {gifts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setTab('gifts')}
                        className="cursor-pointer text-xs font-bold text-[#cf4370] hover:underline"
                      >
                        সব দেখুন ({toBn(gifts.length)}) →
                      </button>
                    )}
                  </div>

                  {gifts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#e2becb] bg-white px-6 py-10 text-center">
                      <p className="text-sm font-medium text-[#5c3e4b]">
                        এখনো কোনো গিফট তৈরি করা হয়নি।
                      </p>
                      <button
                        type="button"
                        onClick={onStartBuilder}
                        className="mt-4 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#cf4370] px-5 text-sm font-bold text-white hover:bg-[#be3662]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>প্রথম গিফট বানাও</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">{gifts.slice(0, 3).map(renderGiftCard)}</div>
                  )}
                </section>
              </div>
            )}

            {/* ===== MY GIFTS TAB ===== */}
            {tab === 'gifts' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#6f4c5c]">
                    মোট {toBn(giftStats.total)}টি · লাইভ {toBn(giftStats.liveCount)}টি · মেয়াদ শেষ{' '}
                    {toBn(giftStats.expiredCount)}টি · ড্রাফট {toBn(giftStats.draftCount)}টি
                  </p>
                  <button
                    type="button"
                    onClick={onStartBuilder}
                    className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#cf4370] px-4 text-xs font-bold text-white hover:bg-[#be3662]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>নতুন গিফট বানাও</span>
                  </button>
                </div>

                {gifts.length === 0 ? (
                  <div className="rounded-2xl border border-[#ebd4dc] bg-white px-6 py-14 text-center">
                    <Gift className="mx-auto mb-3 h-9 w-9 text-[#d98aa3]" />
                    <h3 className="text-base font-bold text-[#2c1621]">আপনার কোনো গিফট নেই</h3>
                    <p className="mt-1 text-xs text-[#6f4c5c]">
                      নাম, ছবি ও মনের কথা দিয়ে নিজের প্রথম ৩ডি লাভ গ্যালারি তৈরি করুন।
                    </p>
                    <button
                      type="button"
                      onClick={onStartBuilder}
                      className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#cf4370] px-6 text-sm font-bold text-white hover:bg-[#be3662]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>এখনই বানাও</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3.5">{gifts.map(renderGiftCard)}</div>
                )}
              </div>
            )}

            {/* ===== SUBSCRIPTION TAB ===== */}
            {tab === 'subscription' && (
              <div className="space-y-5">
                {hasLifetimeAccess ? (
                  <div className="rounded-2xl border border-[#b7e4c7] bg-[#eefbf3] p-6 text-[#14532d]">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#16a34a]" />
                      <div>
                        <h2 className="text-lg font-bold">লাইফটাইম সাবস্ক্রিপশন সক্রিয় আছে!</h2>
                        <p className="mt-1 text-sm text-[#166534]">
                          {entitlement?.source === 'manual'
                            ? 'অ্যাডমিন থেকে আপনার অ্যাকাউন্টটি স্থায়ীভাবে সক্রিয় করা হয়েছে।'
                            : 'আপনি এখন আনলিমিটেড গিফট লিংক তৈরি ও আজীবনের জন্য শেয়ার করতে পারবেন—কোনো মেয়াদ শেষ হবে না।'}
                        </p>
                        {entitlement?.note && (
                          <p className="mt-2 font-mono text-xs text-[#15803d]">{entitlement.note}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Promo Campaign Status Card */}
                    <div className="rounded-2xl border border-[#ebd4dc] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#a52852]">প্রোমোশনাল ক্যাম্পেইন স্ট্যাটাস</p>
                          <h3 className="mt-0.5 text-lg font-bold text-[#2c1621]">
                            {campaignLive ? campaignSettings.title : 'বর্তমানে কোনো ফ্রি ক্যাম্পেইন নেই'}
                          </h3>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            campaignLive
                              ? 'bg-[#eefbf3] text-[#15803d]'
                              : 'bg-[#f1f5f9] text-[#475569]'
                          }`}
                        >
                          {campaignLive ? 'চলমান' : 'বন্ধ / শেষ'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#6f4c5c]">
                        {campaignLive
                          ? `আপনি ${toBn(maxPromo)}টি ফ্রি গিফট লিংকের মধ্যে ${toBn(usedPromo)}টি ব্যবহার করেছেন। প্রতিটি ফ্রি লিংক ${toBn(campaignSettings.linkDurationHours)} ঘণ্টা লাইভ থাকবে, এরপর স্বয়ংক্রিয়ভাবে ইনঅ্যাকটিভ হবে।`
                          : 'স্থায়ীভাবে আনলিমিটেড গিফট লিংক শেয়ার করতে নিচের এককালীন লাইফটাইম সাবস্ক্রিপশন চালু করুন।'}
                      </p>
                    </div>

                    {/* bKash / Nagad Lifetime Checkout */}
                    <div className="rounded-2xl border-2 border-[#cf4370] bg-white p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#a52852]">এককালীন পেমেন্ট · আজীবন অ্যাক্সেস</p>
                          <h3 className="mt-0.5 text-3xl font-bold text-[#2c1621] tabular-nums">
                            ৳{toBn(paymentSettings.priceBdt)} মাত্র
                          </h3>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#fdeaf0] px-3 py-1 text-xs font-bold text-[#98234a]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>লাইফটাইম</span>
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="flex items-center justify-between rounded-xl border border-[#f5c2d3] bg-[#fff5f8] px-4 py-3">
                          <div>
                            <span className="block text-[11px] font-bold text-[#d12053]">bKash (বিকাশ)</span>
                            <span className="font-mono text-sm font-bold text-[#2c1621] tabular-nums">
                              {paymentSettings.bkashNumber}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyText(paymentSettings.bkashNumber, 'bkash')}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#f0c0d0] bg-white text-[#b42350]"
                            aria-label="বিকাশ নম্বর কপি"
                          >
                            {copiedKey === 'bkash' ? (
                              <Check className="h-3.5 w-3.5 text-[#16a34a]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="flex items-center justify-between rounded-xl border border-[#f9d1b8] bg-[#fff7f2] px-4 py-3">
                          <div>
                            <span className="block text-[11px] font-bold text-[#ea580c]">Nagad (নগদ)</span>
                            <span className="font-mono text-sm font-bold text-[#2c1621] tabular-nums">
                              {paymentSettings.nagadNumber}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyText(paymentSettings.nagadNumber, 'nagad')}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#f2c8ad] bg-white text-[#c2410c]"
                            aria-label="নগদ নম্বর কপি"
                          >
                            {copiedKey === 'nagad' ? (
                              <Check className="h-3.5 w-3.5 text-[#16a34a]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        {(paymentSettings.otherMethods || [])
                          .filter((m) => m.enabled)
                          .map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between rounded-xl border border-[#dfd2ec] bg-[#faf7fd] px-4 py-3"
                            >
                              <div className="min-w-0 pr-2">
                                <span className="block text-[11px] font-bold text-[#6d28d9]">
                                  {m.label}
                                  {m.accountType ? ` · ${m.accountType}` : ''}
                                </span>
                                <span className="block truncate font-mono text-sm font-bold text-[#2c1621] tabular-nums">
                                  {m.accountNumber}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => void copyText(m.accountNumber, `custom_${m.id}`)}
                                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#d6c4ea] bg-white text-[#6d28d9]"
                                aria-label={`${m.label} কপি`}
                              >
                                {copiedKey === `custom_${m.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-[#16a34a]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          ))}
                      </div>

                      <p className="mt-3 text-xs leading-relaxed text-[#5c3e4b]">
                        {paymentSettings.instructions}
                      </p>

                      <form onSubmit={(e) => void handleSubmitPayment(e)} className="mt-5 space-y-3.5 border-t border-[#f2e2e8] pt-5">
                        <p className="text-sm font-bold text-[#2c1621]">পেমেন্ট তথ্য জমা দিন</p>

                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                          <button
                            type="button"
                            onClick={() => setMethod('bkash')}
                            className={`min-h-[42px] cursor-pointer rounded-xl border-2 px-2 text-xs font-bold sm:text-sm ${
                              method === 'bkash'
                                ? 'border-[#cf4370] bg-[#fdeaf0] text-[#98234a]'
                                : 'border-[#ebd4dc] bg-white text-[#5a3b49]'
                            }`}
                          >
                            বিকাশ (bKash)
                          </button>
                          <button
                            type="button"
                            onClick={() => setMethod('nagad')}
                            className={`min-h-[42px] cursor-pointer rounded-xl border-2 px-2 text-xs font-bold sm:text-sm ${
                              method === 'nagad'
                                ? 'border-[#ea580c] bg-[#fff1e8] text-[#c2410c]'
                                : 'border-[#ebd4dc] bg-white text-[#5a3b49]'
                            }`}
                          >
                            নগদ (Nagad)
                          </button>
                          {(paymentSettings.otherMethods || [])
                            .filter((m) => m.enabled)
                            .map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setMethod(m.id)}
                                className={`min-h-[42px] cursor-pointer rounded-xl border-2 px-2 text-xs font-bold sm:text-sm ${
                                  method === m.id
                                    ? 'border-[#7c3aed] bg-[#f5f3ff] text-[#5b21b6]'
                                    : 'border-[#ebd4dc] bg-white text-[#5a3b49]'
                                }`}
                              >
                                {m.label}
                              </button>
                            ))}
                          <button
                            type="button"
                            onClick={() => setMethod('other')}
                            className={`min-h-[42px] cursor-pointer rounded-xl border-2 px-2 text-xs font-bold sm:text-sm ${
                              method === 'other'
                                ? 'border-[#2c1621] bg-[#f8eef2] text-[#2c1621]'
                                : 'border-[#ebd4dc] bg-white text-[#5a3b49]'
                            }`}
                          >
                            অন্যান্য
                          </button>
                        </div>

                        {method === 'other' && (
                          <div>
                            <label htmlFor="ud-custom-method" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                              পেমেন্ট মাধ্যমের নাম (যেমন: Rocket, Upay, Bank)
                            </label>
                            <input
                              id="ud-custom-method"
                              type="text"
                              maxLength={60}
                              value={customMethodName}
                              onChange={(e) => setCustomMethodName(e.target.value)}
                              placeholder="যে মাধ্যমে টাকা পাঠিয়েছেন তার নাম"
                              className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label htmlFor="ud-sender" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                              {method === 'bkash' || method === 'nagad'
                                ? 'প্রেরক মোবাইল নম্বর'
                                : 'প্রেরক নম্বর / অ্যাকাউন্ট তথ্য'}
                            </label>
                            <input
                              id="ud-sender"
                              type="text"
                              maxLength={40}
                              value={senderNumber}
                              onChange={(e) => setSenderNumber(e.target.value)}
                              placeholder={method === 'bkash' || method === 'nagad' ? '01XXXXXXXXX' : 'নম্বর বা অ্যাকাউন্ট আইডি'}
                              className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 font-mono text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                            />
                          </div>
                          <div>
                            <label htmlFor="ud-trx" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                              Transaction ID / রেফারেন্স (TrxID)
                            </label>
                            <input
                              id="ud-trx"
                              type="text"
                              maxLength={40}
                              value={trxId}
                              onChange={(e) => setTrxId(e.target.value)}
                              placeholder="BKA8X92QPL"
                              className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 font-mono text-sm uppercase text-[#2c1621] outline-none focus:border-[#cf4370]"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submittingPayment}
                          className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-full bg-[#cf4370] px-6 text-sm font-bold text-white hover:bg-[#be3662] disabled:opacity-60"
                        >
                          {submittingPayment
                            ? 'জমা হচ্ছে…'
                            : `৳${toBn(paymentSettings.priceBdt)} পেমেন্ট ভেরিফিকেশনের জন্য পাঠাও`}
                        </button>

                        {hasPending && waNotifyUrl && (
                          <a
                            href={waNotifyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#1da851] px-4 text-xs font-bold text-white hover:bg-[#179446]"
                          >
                            <MessageCircle className="h-4 w-4" />
                            <span>দ্রুত অ্যাপ্রুভের জন্য WhatsApp-এ জানাও</span>
                          </a>
                        )}
                      </form>
                    </div>
                  </>
                )}

                {/* Payment History */}
                <div className="rounded-2xl border border-[#ebd4dc] bg-white p-5">
                  <h3 className="text-sm font-bold text-[#2c1621]">পেমেন্ট ইতিহাস</h3>
                  {requests.length === 0 ? (
                    <p className="mt-3 text-xs text-[#7c5867]">এখনো কোনো পেমেন্ট রিকোয়েস্ট জমা দেওয়া হয়নি।</p>
                  ) : (
                    <div className="mt-3 divide-y divide-[#f2e2e8]">
                      {requests.map((req) => (
                        <div key={req.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs">
                          <div>
                            <p className="font-mono font-bold text-[#2c1621]">
                              {formatPaymentMethodLabel(req.method, req.methodLabel)} · {req.trxId}
                            </p>
                            <p className="mt-0.5 text-[#6f4c5c] tabular-nums">
                              ৳{toBn(req.amount)} · {req.senderNumber} · {formatDateBn(req.createdAt)}
                            </p>
                            {req.adminNote && (
                              <p className="mt-0.5 text-[11px] text-[#7f5968]">{req.adminNote}</p>
                            )}
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                              req.status === 'approved'
                                ? 'bg-[#eefbf3] text-[#15803d]'
                                : req.status === 'rejected'
                                  ? 'bg-[#fef2f2] text-[#b91c1c]'
                                  : 'bg-[#fff8eb] text-[#b45309]'
                            }`}
                          >
                            {req.status === 'approved' && <CheckCircle2 className="h-3.5 w-3.5" />}
                            {req.status === 'rejected' && <XCircle className="h-3.5 w-3.5" />}
                            {req.status === 'pending' && <Clock className="h-3.5 w-3.5" />}
                            <span>
                              {req.status === 'approved'
                                ? 'অ্যাপ্রুভড'
                                : req.status === 'rejected'
                                  ? 'রিজেক্টেড'
                                  : 'যাচাই চলছে'}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ===== PROFILE TAB ===== */}
            {tab === 'profile' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-[#ebd4dc] bg-white p-6">
                  <div className="flex flex-wrap items-center gap-4 border-b border-[#f2e2e8] pb-5">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'প্রোফাইল'}
                        referrerPolicy="no-referrer"
                        className="h-16 w-16 rounded-full object-cover ring-2 ring-[#f3d1dc]"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#cf4370] text-2xl font-bold text-white">
                        {userInitial}
                      </div>
                    )}
                    <div>
                      <h2 className="text-lg font-bold text-[#2c1621]">
                        {user.displayName || displayIdentifier}
                      </h2>
                      <p className="font-mono text-xs text-[#6f4c5c]">{displayIdentifier}</p>
                      <p className="mt-1 text-xs font-semibold text-[#a52852]">
                        {hasLifetimeAccess ? 'লাইফটাইম সাবস্ক্রিপশন সক্রিয়' : 'ফ্রি অ্যাকাউন্ট'}
                      </p>
                    </div>
                  </div>

                  {/* Update Display Name */}
                  <form onSubmit={(e) => void handleSaveName(e)} className="mt-5 space-y-3">
                    <label htmlFor="prof-name" className="block text-xs font-bold text-[#5a3b49]">
                      আপনার নাম পরিবর্তন করুন
                    </label>
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <input
                        id="prof-name"
                        type="text"
                        maxLength={80}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="min-w-0 flex-1 rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-4 py-2.5 text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                      />
                      <button
                        type="submit"
                        disabled={savingName}
                        className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#cf4370] px-6 text-sm font-bold text-white hover:bg-[#be3662] disabled:opacity-60"
                      >
                        <Check className="h-4 w-4" />
                        <span>{savingName ? 'সেভ হচ্ছে…' : 'নাম সেভ করুন'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Account Details Grid */}
                  <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-[#f2e2e8] pt-5 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-[#7c5867]">ইউজার আইডি / ইমেইল</dt>
                      <dd className="mt-0.5 font-mono text-xs font-semibold text-[#2c1621]">
                        {displayIdentifier}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#7c5867]">অ্যাকাউন্ট UID</dt>
                      <dd className="mt-0.5 flex items-center gap-2 font-mono text-xs text-[#2c1621]">
                        <span className="truncate">{user.uid}</span>
                        <button
                          type="button"
                          onClick={() => void copyText(user.uid, 'uid')}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[#ebd4dc] px-2 py-0.5 text-[11px] font-semibold text-[#6e1f3e]"
                        >
                          {copiedKey === 'uid' ? 'কপি' : 'Copy'}
                        </button>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#7c5867]">অ্যাকাউন্ট তৈরির তারিখ</dt>
                      <dd className="mt-0.5 text-xs font-semibold text-[#2c1621]">{createdTime}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#7c5867]">শেষ লগইন</dt>
                      <dd className="mt-0.5 text-xs font-semibold text-[#2c1621]">{lastSignInTime}</dd>
                    </div>
                  </dl>
                </div>

                {/* Security Actions */}
                <div className="rounded-2xl border border-[#ebd4dc] bg-white p-6">
                  <h3 className="text-sm font-bold text-[#2c1621]">অ্যাকাউন্ট নিরাপত্তা</h3>
                  {authError && (
                    <p className="mt-2 rounded-xl bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">{authError}</p>
                  )}
                  {authNotice && (
                    <p className="mt-2 rounded-xl bg-[#eefbf3] px-3 py-2 text-xs text-[#166534]">{authNotice}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    {!isPseudoEmail && !user.emailVerified && (
                      <button
                        type="button"
                        onClick={() => void sendVerification()}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#e7c7d2] bg-[#fff5f8] px-4 text-xs font-bold text-[#98234a] hover:bg-[#fdeaf0]"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>ইমেইল ভেরিফিকেশন পাঠাও</span>
                      </button>
                    )}
                    {!isPseudoEmail && (
                      <button
                        type="button"
                        onClick={() => void sendResetEmail(user.email || '')}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#ebd4dc] bg-white px-4 text-xs font-bold text-[#5a3b49] hover:bg-[#fff6f9]"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>পাসওয়ার্ড রিসেট লিংক পাঠাও</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#f5c2c7] bg-[#fef2f2] px-4 text-xs font-bold text-[#b91c1c] hover:bg-[#fee2e2]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>লগআউট করুন</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
