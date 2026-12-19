import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Lock,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  fetchMyGifts,
  fetchMyPaymentRequests,
  formatPaymentMethodLabel,
  PUBLIC_SITE_URL,
  publishMyGift,
  submitPaymentRequest,
  toDateFromUnknown,
} from '../lib/firebase';
import type { PaymentMethod, PaymentRequest, StoredGiftDoc } from '../types';
import { useAuth } from './AuthProvider';

interface AccountModalProps {
  initialTab?: 'access' | 'gifts';
  highlightMessage?: string;
  onClose: () => void;
  onSignedIn?: () => void;
  onOpenGiftPreview: (gift: StoredGiftDoc) => void;
  onGiftPublished?: (slug: string) => void;
}

function toBengaliDigits(val: number | string): string {
  const map = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val)
    .split('')
    .map((ch) => map[Number(ch)] ?? ch)
    .join('');
}

function formatDateBn(value: unknown): string {
  const d = toDateFromUnknown(value);
  if (!d) return 'এইমাত্র';
  return d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function AccountModal({
  initialTab = 'access',
  highlightMessage,
  onClose,
  onSignedIn,
  onOpenGiftPreview,
  onGiftPublished,
}: AccountModalProps) {
  const {
    user,
    hasLifetimeAccess,
    entitlement,
    paymentSettings,
    signingIn,
    authError,
    authNotice,
    signInWithGoogle,
    signInWithCredentials,
    registerWithCredentials,
    sendResetEmail,
    signOutUser,
    refreshEntitlement,
    refreshPaymentSettings,
    clearAuthError,
  } = useAuth();

  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authName, setAuthName] = useState('');
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [tab, setTab] = useState<'access' | 'gifts'>(initialTab);
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [customMethodName, setCustomMethodName] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusSuccess, setStatusSuccess] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  const [gifts, setGifts] = useState<StoredGiftDoc[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [publishingSlug, setPublishingSlug] = useState<string | null>(null);

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [reqs, myGifts] = await Promise.all([
        fetchMyPaymentRequests(user.uid),
        fetchMyGifts(user.uid),
        refreshEntitlement(),
        refreshPaymentSettings(),
      ]);
      setRequests(reqs);
      setGifts(myGifts);
    } catch {
      // Keep UI usable if one list fails
    } finally {
      setLoadingData(false);
    }
  }, [user, refreshEntitlement, refreshPaymentSettings]);

  useEffect(() => {
    if (user && onSignedIn) {
      onSignedIn();
      return;
    }
    if (user) void loadAccountData();
    else void refreshPaymentSettings();
  }, [user, onSignedIn, loadAccountData, refreshPaymentSettings]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      setStatusError('কপি করা যায়নি—হাতে কপি করুন।');
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setStatusError('');
    setStatusSuccess('');

    const cleanSender = senderNumber.trim();
    const cleanTrx = trxId.trim().toUpperCase();
    const isWallet = method === 'bkash' || method === 'nagad';
    const matchedCustom = (paymentSettings.otherMethods || []).find((m) => m.id === method && m.enabled);
    const resolvedLabel =
      method === 'other'
        ? customMethodName.trim() || 'অন্যান্য'
        : matchedCustom?.label || formatPaymentMethodLabel(method);

    if (method === 'other' && customMethodName.trim().length < 2) {
      setStatusError('অনুগ্রহ করে যে মাধ্যমে পেমেন্ট করেছেন তার নাম লিখুন।');
      return;
    }
    if (cleanSender.length < (isWallet ? 10 : 4)) {
      setStatusError('সঠিক প্রেরক নম্বর বা অ্যাকাউন্ট তথ্য লিখুন।');
      return;
    }
    if (cleanTrx.length < 4) {
      setStatusError('সঠিক Transaction ID (TrxID) লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentRequest({
        userId: user.uid,
        userName: user.displayName || user.email?.split('@')[0] || 'গ্রাহক',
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
      setStatusSuccess(
        'পেমেন্ট তথ্য সফলভাবে জমা হয়েছে! অ্যাডমিন যাচাই করলেই আপনার লাইফটাইম অ্যাক্সেস চালু হয়ে যাবে।',
      );
      await loadAccountData();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'সাবমিট করা যায়নি, আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishExistingGift = async (slug: string) => {
    setPublishingSlug(slug);
    setStatusError('');
    try {
      await publishMyGift(slug);
      setGifts((prev) => prev.map((g) => (g.slug === slug ? { ...g, isPublished: true } : g)));
      onGiftPublished?.(slug);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'গিফট লিংক চালু করা যায়নি।');
    } finally {
      setPublishingSlug(null);
    }
  };

  const hasPending = requests.some((r) => r.status === 'pending');
  const cleanWa = paymentSettings.supportWhatsapp.replace(/[^0-9]/g, '');
  const waNotifyUrl = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(
        `আসসালামু আলাইকুম, আমি আমাদের গল্প ৩ডি লাভ গ্যালারির লাইফটাইম অ্যাক্সেসের জন্য ৳${paymentSettings.priceBdt} পেমেন্ট করেছি।\nইমেইল: ${user?.email || ''}\nসর্বশেষ TrxID: ${requests[0]?.trxId || ''}`,
      )}`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c0c14]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="অ্যাকাউন্ট ও পেমেন্ট"
      onClick={onClose}
    >
      <div
        className="animate-scale-fade flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[26px] border border-[#ebd2db] bg-[#fff5f2] text-[#2c1621] shadow-[0_28px_72px_rgba(28,12,20,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#edd9d1] bg-white px-5 py-4 sm:px-6">
          <div>
            <h2
              className="text-xl text-[#2c1621]"
              style={{ fontFamily: 'var(--font-bangla-serif)' }}
            >
              {user ? 'আমার অ্যাকাউন্ট ও লাইফটাইম অ্যাক্সেস' : 'Google অ্যাকাউন্ট দিয়ে লগইন'}
            </h2>
            {user && (
              <p className="mt-0.5 truncate text-xs text-[#6f4c5c]">
                {user.displayName} · {user.email}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#ebd4dc] bg-[#fff5f2] text-[#5a3b49] hover:bg-[#fdeaf0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="admin-scroll flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {highlightMessage && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#efc0cf] bg-[#fff0f4] px-4 py-3 text-sm text-[#7f1d3e]">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{highlightMessage}</span>
            </div>
          )}

          {!user ? (
            <div className="py-2">
              <div className="text-center">
                <div className="mx-auto mb-2 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#fdeaf0] text-[#cf4370]">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h3
                  className="text-xl text-[#2c1621]"
                  style={{ fontFamily: 'var(--font-bangla-serif)' }}
                >
                  ইউজার আইডি বা ইমেইল দিয়ে {authMode === 'login' ? 'লগইন করো' : 'নতুন অ্যাকাউন্ট খোলো'}
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#6f4c5c]">
                  গিফট সেভ ও ৳{toBengaliDigits(paymentSettings.priceBdt)} লাইফটাইম শেয়ার অ্যাক্সেসের জন্য অ্যাকাউন্ট করুন। ভিউয়ারদের কোনো লগইন লাগবে না।
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 rounded-full border border-[#ead4dc] bg-white p-1 text-sm font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    clearAuthError();
                  }}
                  className={`cursor-pointer rounded-full py-2 transition-colors ${
                    authMode === 'login' ? 'bg-[#cf4370] text-white' : 'text-[#5a3b49]'
                  }`}
                >
                  লগইন
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    clearAuthError();
                  }}
                  className={`cursor-pointer rounded-full py-2 transition-colors ${
                    authMode === 'signup' ? 'bg-[#cf4370] text-white' : 'text-[#5a3b49]'
                  }`}
                >
                  নতুন অ্যাকাউন্ট
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (authMode === 'login') {
                    void signInWithCredentials(authIdentifier, authPassword);
                  } else {
                    void registerWithCredentials(authName, authIdentifier, authPassword);
                  }
                }}
                className="mt-4 space-y-3 rounded-2xl border border-[#ebd2db] bg-white p-4"
              >
                {authMode === 'signup' && (
                  <div>
                    <label htmlFor="u-name" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                      আপনার নাম
                    </label>
                    <input
                      id="u-name"
                      type="text"
                      maxLength={80}
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="যেমন: আরিফ হাসান"
                      className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="u-id" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                    ইউজার আইডি অথবা ইমেইল
                  </label>
                  <input
                    id="u-id"
                    type="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={authIdentifier}
                    onChange={(e) => setAuthIdentifier(e.target.value)}
                    placeholder="যেমন: arif2026 অথবা example@gmail.com"
                    className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                  />
                </div>

                <div>
                  <label htmlFor="u-pass" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                    পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
                  </label>
                  <div className="relative">
                    <input
                      id="u-pass"
                      type={showPass ? 'text' : 'password'}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 pr-10 text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      className="absolute right-2.5 top-2.5 cursor-pointer text-[#7f5968] hover:text-[#2c1621]"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-full bg-[#cf4370] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#be3662] disabled:opacity-60"
                >
                  {signingIn
                    ? 'অপেক্ষা করুন…'
                    : authMode === 'login'
                      ? 'লগইন করুন'
                      : 'অ্যাকাউন্ট তৈরি করুন'}
                </button>

                {authMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => void sendResetEmail(authIdentifier)}
                    className="w-full cursor-pointer text-center text-xs font-medium text-[#7f5968] hover:text-[#cf4370]"
                  >
                    পাসওয়ার্ড ভুলে গেছেন? (ইমেইল দিয়ে রিসেট)
                  </button>
                )}
              </form>

              <div className="my-3 flex items-center gap-3 text-[11px] text-[#8a6877]">
                <span className="h-px flex-1 bg-[#e9d1da]" />
                <span>অথবা</span>
                <span className="h-px flex-1 bg-[#e9d1da]" />
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#e3c8d2] bg-white px-5 py-2.5 text-sm font-semibold text-[#2c1621] transition-colors hover:bg-[#fff0f4] disabled:opacity-60"
              >
                <span>Google দিয়ে লগইন</span>
              </button>

              {authError && (
                <p className="mt-3 rounded-xl bg-[#fff0f0] px-3 py-2 text-center text-xs font-medium text-[#b42318]" role="alert">
                  {authError}
                </p>
              )}
              {authNotice && (
                <p className="mt-3 rounded-xl bg-[#eefbf3] px-3 py-2 text-center text-xs font-medium text-[#166534]">
                  {authNotice}
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Tabs */}
              <div className="mb-5 flex items-center justify-between gap-2">
                <div className="inline-flex rounded-full border border-[#ead4dc] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setTab('access')}
                    className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                      tab === 'access'
                        ? 'bg-[#cf4370] text-white'
                        : 'text-[#5a3b49] hover:text-[#2c1621]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CreditCard className="h-3.5 w-3.5" />
                      পেমেন্ট ও অ্যাক্সেস
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('gifts')}
                    className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                      tab === 'gifts'
                        ? 'bg-[#cf4370] text-white'
                        : 'text-[#5a3b49] hover:text-[#2c1621]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Gift className="h-3.5 w-3.5" />
                      আমার গিফট ({toBengaliDigits(gifts.length)})
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void loadAccountData()}
                    title="রিফ্রেশ করুন"
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#ead4dc] bg-white text-[#5a3b49] hover:bg-[#fdf0f4]"
                  >
                    <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    title="লগআউট"
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#ead4dc] bg-white px-3 text-xs font-semibold text-[#5a3b49] hover:bg-[#fdf0f4]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">লগআউট</span>
                  </button>
                </div>
              </div>

              {tab === 'access' && (
                <div className="space-y-4">
                  {/* Status Banner */}
                  {hasLifetimeAccess ? (
                    <div className="rounded-2xl border border-[#b7e4c7] bg-[#eefbf3] p-5 text-[#14532d]">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="h-6 w-6 shrink-0 text-[#16a34a]" />
                        <div>
                          <p className="text-base font-bold">লাইফটাইম অ্যাক্সেস সক্রিয় আছে!</p>
                          <p className="mt-0.5 text-xs text-[#166534]">
                            {entitlement?.source === 'manual'
                              ? 'অ্যাডমিন থেকে আপনার অ্যাকাউন্টটি সক্রিয় করা হয়েছে।'
                              : 'আপনি এখন আনলিমিটেড গিফট লিংক তৈরি ও শেয়ার করতে পারবেন।'}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* ৳199 Checkout Instructions */}
                      <div className="rounded-2xl border border-[#ebd2db] bg-white p-5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-[#a52852]">এককালীন পেমেন্ট · সারাজীবন অ্যাক্সেস</p>
                            <h3 className="mt-0.5 text-2xl font-bold text-[#2c1621] tabular-nums">
                              ৳{toBengaliDigits(paymentSettings.priceBdt)} মাত্র
                            </h3>
                          </div>
                          <span className="rounded-full bg-[#fdeaf0] px-3 py-1 text-xs font-bold text-[#98234a]">
                            লাইফটাইম
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div className="flex items-center justify-between rounded-xl border border-[#f5c2d3] bg-[#fff5f8] px-3.5 py-2.5">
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
                              {copiedKey === 'bkash' ? <Check className="h-3.5 w-3.5 text-[#16a34a]" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          </div>

                          <div className="flex items-center justify-between rounded-xl border border-[#f9d1b8] bg-[#fff7f2] px-3.5 py-2.5">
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
                              {copiedKey === 'nagad' ? <Check className="h-3.5 w-3.5 text-[#16a34a]" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        {(paymentSettings.otherMethods || [])
                          .filter((m) => m.enabled)
                          .map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between rounded-xl border border-[#dfd2ec] bg-[#faf7fd] px-3.5 py-2.5"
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
                      </div>

                      {/* Submission Form */}
                      <form onSubmit={(e) => void handleSubmitPayment(e)} className="space-y-3.5 rounded-2xl border border-[#ebd2db] bg-white p-5">
                        <p className="text-sm font-bold text-[#2c1621]">পেমেন্টের তথ্য জমা দিন</p>

                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                          <button
                            type="button"
                            onClick={() => setMethod('bkash')}
                            className={`min-h-[42px] cursor-pointer rounded-xl border-2 text-xs font-bold transition-colors sm:text-sm ${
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
                            className={`min-h-[42px] cursor-pointer rounded-xl border-2 text-xs font-bold transition-colors sm:text-sm ${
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
                                className={`min-h-[42px] cursor-pointer rounded-xl border-2 text-xs font-bold transition-colors sm:text-sm ${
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
                            className={`min-h-[42px] cursor-pointer rounded-xl border-2 text-xs font-bold transition-colors sm:text-sm ${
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
                            <label htmlFor="pay-custom-method" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                              পেমেন্ট মাধ্যমের নাম
                            </label>
                            <input
                              id="pay-custom-method"
                              type="text"
                              maxLength={60}
                              value={customMethodName}
                              onChange={(e) => setCustomMethodName(e.target.value)}
                              placeholder="যেমন: Rocket, Upay, Bank"
                              className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                            />
                          </div>
                        )}

                        <div>
                          <label htmlFor="pay-sender" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                            যে নম্বর / অ্যাকাউন্ট থেকে টাকা পাঠিয়েছেন
                          </label>
                          <input
                            id="pay-sender"
                            type="text"
                            maxLength={40}
                            value={senderNumber}
                            onChange={(e) => setSenderNumber(e.target.value)}
                            placeholder="01XXXXXXXXX"
                            className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 font-mono text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                          />
                        </div>

                        <div>
                          <label htmlFor="pay-trx" className="mb-1 block text-xs font-semibold text-[#5a3b49]">
                            Transaction ID (TrxID)
                          </label>
                          <input
                            id="pay-trx"
                            type="text"
                            maxLength={40}
                            value={trxId}
                            onChange={(e) => setTrxId(e.target.value)}
                            placeholder="যেমন: BKA8X92QPL"
                            className="w-full rounded-xl border border-[#e3c8d2] bg-[#fffafb] px-3.5 py-2.5 font-mono text-sm uppercase text-[#2c1621] outline-none focus:border-[#cf4370]"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-full bg-[#cf4370] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#be3662] disabled:opacity-60"
                        >
                          {submitting ? 'জমা হচ্ছে…' : `৳${toBengaliDigits(paymentSettings.priceBdt)} পেমেন্ট ভেরিফিকেশনের জন্য পাঠাও`}
                        </button>

                        {statusError && (
                          <p className="text-xs font-medium text-[#b42318]" role="alert">
                            {statusError}
                          </p>
                        )}
                        {statusSuccess && (
                          <p className="rounded-xl bg-[#eefbf3] px-3 py-2 text-xs font-medium text-[#166534]">
                            {statusSuccess}
                          </p>
                        )}

                        {hasPending && waNotifyUrl && (
                          <a
                            href={waNotifyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#1da851] px-4 py-2 text-xs font-bold text-white hover:bg-[#179446]"
                          >
                            <MessageCircle className="h-4 w-4" />
                            <span>দ্রুত অ্যাপ্রুভের জন্য WhatsApp-এ জানাও</span>
                          </a>
                        )}
                      </form>
                    </>
                  )}

                  {/* Payment History */}
                  {requests.length > 0 && (
                    <div className="rounded-2xl border border-[#ebd2db] bg-white p-4">
                      <p className="mb-2.5 text-xs font-bold text-[#5a3b49]">আমার পেমেন্ট ইতিহাস</p>
                      <div className="divide-y divide-[#f2e2e8]">
                        {requests.map((req) => (
                          <div key={req.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                            <div>
                              <p className="font-mono font-bold text-[#2c1621]">
                                {formatPaymentMethodLabel(req.method, req.methodLabel)} · {req.trxId}
                              </p>
                              <p className="mt-0.5 text-[#6f4c5c] tabular-nums">
                                ৳{toBengaliDigits(req.amount)} · {req.senderNumber} · {formatDateBn(req.createdAt)}
                              </p>
                              {req.adminNote && (
                                <p className="mt-0.5 text-[11px] text-[#7f5968]">{req.adminNote}</p>
                              )}
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 font-bold ${
                                req.status === 'approved'
                                  ? 'text-[#16a34a]'
                                  : req.status === 'rejected'
                                    ? 'text-[#dc2626]'
                                    : 'text-[#d97706]'
                              }`}
                            >
                              {req.status === 'approved' && <CheckCircle2 className="h-3.5 w-3.5" />}
                              {req.status === 'rejected' && <XCircle className="h-3.5 w-3.5" />}
                              {req.status === 'pending' && <Clock className="h-3.5 w-3.5" />}
                              {req.status === 'approved'
                                ? 'অ্যাপ্রুভড'
                                : req.status === 'rejected'
                                  ? 'রিজেক্টেড'
                                  : 'যাচাই চলছে'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'gifts' && (
                <div className="space-y-3">
                  {gifts.length === 0 ? (
                    <div className="rounded-2xl border border-[#ebd2db] bg-white px-5 py-10 text-center text-sm text-[#6f4c5c]">
                      এখনো কোনো গিফট সেভ করা হয়নি। “এখনই বানাও” থেকে প্রথম ৩ডি গিফটটি তৈরি করুন।
                    </div>
                  ) : (
                    gifts.map((g) => {
                      const shareUrl = `${PUBLIC_SITE_URL}/?gift=${g.slug}`;
                      return (
                        <div key={g.slug} className="rounded-2xl border border-[#ebd2db] bg-white p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h4 className="text-base font-bold text-[#2c1621]">{g.title}</h4>
                              <p className="mt-0.5 text-xs text-[#6f4c5c]">
                                {g.boyName} ♥ {g.girlName} · {toBengaliDigits(g.photos.length)}টি ছবি
                              </p>
                            </div>
                            <span
                              className={`shrink-0 text-xs font-bold ${
                                g.isPublished ? 'text-[#16a34a]' : 'text-[#d97706]'
                              }`}
                            >
                              {g.isPublished ? 'শেয়ার সক্রিয়' : 'ড্রাফট (লকড)'}
                            </span>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenGiftPreview(g)}
                              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#e7c7d2] bg-white px-3.5 text-xs font-bold text-[#6e1f3e] hover:bg-[#fff0f4]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>প্রিভিউ দেখো</span>
                            </button>

                            {g.isPublished ? (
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
                                <span>
                                  {copiedKey === `gift_${g.slug}` ? 'কপি হয়েছে' : 'শেয়ার লিংক কপি'}
                                </span>
                              </button>
                            ) : hasLifetimeAccess ? (
                              <button
                                type="button"
                                disabled={publishingSlug === g.slug}
                                onClick={() => void handlePublishExistingGift(g.slug)}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#16a34a] px-3.5 text-xs font-bold text-white hover:bg-[#15803d] disabled:opacity-60"
                              >
                                <span>
                                  {publishingSlug === g.slug ? 'চালু হচ্ছে…' : 'শেয়ার লিংক চালু করো'}
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setTab('access')}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#fdeaf0] px-3.5 text-xs font-bold text-[#98234a]"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>৳{toBengaliDigits(paymentSettings.priceBdt)} দিয়ে আনলক</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
