import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardPaste,
  Copy,
  Heart,
  Lock,
  MessageCircle,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GalleryPhoto, GalleryState } from '../types';
import { uploadGiftPhoto } from '../lib/api';
import { PUBLIC_SITE_URL, saveGiftToFirestore } from '../lib/firebase';
import { DEFAULT_SAMPLE_PHOTOS, MESSAGE_TEMPLATES, QUESTION_PRESETS } from '../lib/templates';
import { useAuth } from './AuthProvider';

function toBnDigits(val: number | string): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val)
    .split('')
    .map((ch) => digits[Number(ch)] ?? ch)
    .join('');
}

export interface GiftDraft {
  title: string;
  boyName: string;
  girlName: string;
  proposer: 'boy' | 'girl';
  message: string;
  question: string;
  yes: string;
  photos: GalleryPhoto[];
}

interface GiftBuilderProps {
  initialDraft: GiftDraft;
  onDraftChange: (draft: GiftDraft) => void;
  onPreviewDraft: (draft: GiftDraft) => void;
  onOpenSharedGift: (state: GalleryState) => void;
  onRequireAccount: (tab: 'access' | 'gifts', message: string) => void;
  onExit: () => void;
}

const MAX_PHOTOS = 12;
const TOTAL_STEPS = 5;

export function GiftBuilder({
  initialDraft,
  onDraftChange,
  onPreviewDraft,
  onOpenSharedGift,
  onRequireAccount,
  onExit,
}: GiftBuilderProps) {
  const {
    user,
    hasLifetimeAccess,
    paymentSettings,
    campaignSettings,
    isCampaignActive,
    promoUsage,
    remainingPromoLinks,
    refreshPromoUsage,
  } = useAuth();
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<GiftDraft>(initialDraft);
  const [activeTemplateId, setActiveTemplateId] = useState<string>('propose');
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [creatingLink, setCreatingLink] = useState(false);
  const [shareResult, setShareResult] = useState<{
    slug: string;
    url: string;
    gift: GalleryState;
    isPromo: boolean;
    durationHours: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const canPublishPromo = !hasLifetimeAccess && isCampaignActive && remainingPromoLinks > 0;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const targetSlotRef = useRef<number>(0);

  useEffect(() => {
    onDraftChange(draft);
  }, [draft, onDraftChange]);

  const updateDraft = (patch: Partial<GiftDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const partnerName = draft.proposer === 'boy' ? draft.girlName : draft.boyName;
  const senderName = draft.proposer === 'boy' ? draft.boyName : draft.girlName;

  const pickFileForSlot = (slotIdx: number) => {
    targetSlotRef.current = slotIdx;
    setErrorMsg('');
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      if (e.target.files && e.target.files.length > 0) {
        setErrorMsg('অনুগ্রহ করে শুধু ছবির ফাইল নির্বাচন করুন।');
      }
      return;
    }

    setErrorMsg('');
    const slotIdx = targetSlotRef.current;
    setUploadingSlot(slotIdx);
    try {
      const nextPhotos = [...draft.photos];
      for (let i = 0; i < files.length; i++) {
        if (nextPhotos.length >= MAX_PHOTOS && slotIdx >= nextPhotos.length) break;
        const uploaded = await uploadGiftPhoto(files[i]);
        if (i === 0 && slotIdx < nextPhotos.length) {
          nextPhotos[slotIdx] = uploaded;
        } else if (nextPhotos.length < MAX_PHOTOS) {
          nextPhotos.push(uploaded);
        }
      }
      updateDraft({ photos: nextPhotos.slice(0, MAX_PHOTOS) });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।');
    } finally {
      setUploadingSlot(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePasteFromClipboard = async () => {
    setErrorMsg('');
    try {
      if (!navigator.clipboard?.read) {
        setErrorMsg('এই ব্রাউজারে পেস্ট সাপোর্ট নেই—প্লাস (+) চিহ্নে চাপ দিয়ে ছবি দিন।');
        return;
      }
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const nextIdx = Math.min(draft.photos.length, MAX_PHOTOS - 1);
          setUploadingSlot(nextIdx);
          const uploaded = await uploadGiftPhoto(blob);
          const nextPhotos = [...draft.photos, uploaded].slice(0, MAX_PHOTOS);
          updateDraft({ photos: nextPhotos });
          setUploadingSlot(null);
          return;
        }
      }
      setErrorMsg('ক্লিপবোর্ডে কোনো ছবি পাওয়া যায়নি। Photos থেকে ছবি কপি করে আবার চাপুন।');
    } catch {
      setErrorMsg('ছবি পেস্ট করা যায়নি—প্লাস (+) চিহ্নে চাপ দিয়ে ছবি নির্বাচন করুন।');
      setUploadingSlot(null);
    }
  };

  const removePhotoAt = (idx: number) => {
    updateDraft({ photos: draft.photos.filter((_, i) => i !== idx) });
  };

  const applyTemplate = (tplId: string) => {
    const tpl = MESSAGE_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setActiveTemplateId(tpl.id);
    updateDraft({
      title: tpl.title,
      message: tpl.message,
      question: tpl.question,
      yes: tpl.yes,
    });
  };

  const handleSwapCharacters = () => {
    updateDraft({
      boyName: draft.girlName,
      girlName: draft.boyName,
    });
  };

  const handleGenerateShareLink = async () => {
    setErrorMsg('');
    if (!user) {
      onRequireAccount(
        'access',
        isCampaignActive
          ? `লগইন করলেই ${toBnDigits(campaignSettings.maxFreeGifts)}টি গিফট লিংক ফ্রিতে (${toBnDigits(campaignSettings.linkDurationHours)} ঘণ্টা লাইভ) শেয়ার করতে পারবে!`
          : `গিফট লিংক শেয়ার করতে প্রথমে লগইন করুন। ফ্রি ডেমো প্রিভিউ আপনি লগইন ছাড়াই দেখতে পারবেন।`,
      );
      return;
    }

    setCreatingLink(true);
    try {
      const photosToSave = draft.photos.length > 0 ? draft.photos : DEFAULT_SAMPLE_PHOTOS;
      const shouldPublish = hasLifetimeAccess || canPublishPromo;
      const mode = hasLifetimeAccess ? 'lifetime' : canPublishPromo ? 'promo' : 'draft';

      const saved = await saveGiftToFirestore({
        ownerId: user.uid,
        title: draft.title.trim() || 'আমাদের গল্প',
        boyName: draft.boyName.trim() || 'তুমি',
        girlName: draft.girlName.trim() || 'আমি',
        proposer: draft.proposer,
        message: draft.message.trim(),
        question: draft.question.trim() || 'আমাকে বিয়ে করবে?',
        yes: draft.yes.trim() || 'ভালোবাসি, সারাজীবন! ❤️',
        photos: photosToSave,
        isPublished: shouldPublish,
        publishMode: mode,
        linkDurationHours: campaignSettings.linkDurationHours,
        currentPromoCount: promoUsage?.count || 0,
      });

      if (!shouldPublish) {
        onRequireAccount(
          'access',
          isCampaignActive
            ? `আপনার ফ্রি ${toBnDigits(campaignSettings.maxFreeGifts)}টি গিফট লিংকের কোটা শেষ হয়েছে। গিফটটি ড্রাফট হিসেবে সেভ আছে—স্থায়ীভাবে শেয়ার করতে একবার ৳${toBnDigits(paymentSettings.priceBdt)} সাবস্ক্রিপশন নিন।`
            : `আপনার গিফটটি ড্রাফট হিসেবে সেভ হয়েছে! শেয়ারেবল লিংক চালু করতে একবার ৳${toBnDigits(paymentSettings.priceBdt)} বিকাশ/নগদে পেমেন্ট করে ভেরিফিকেশনের জন্য পাঠান।`,
        );
        return;
      }

      if (mode === 'promo') {
        await refreshPromoUsage();
      }

      const fullUrl = `${PUBLIC_SITE_URL}/?gift=${saved.slug}`;
      const giftState: GalleryState = {
        slug: saved.slug,
        title: saved.title,
        names: saved.names,
        boyName: saved.boyName,
        girlName: saved.girlName,
        proposer: saved.proposer,
        message: saved.message,
        question: saved.question,
        yes: saved.yes,
        photos: saved.photos,
      };
      setShareResult({
        slug: saved.slug,
        url: fullUrl,
        gift: giftState,
        isPromo: mode === 'promo',
        durationHours: campaignSettings.linkDurationHours,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'শেয়ার লিংক তৈরি করা যায়নি।');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!shareResult) return;
    try {
      await navigator.clipboard.writeText(shareResult.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setErrorMsg('লিংক কপি করা যায়নি—হাতে কপি করুন।');
    }
  };

  const handleNext = () => {
    setErrorMsg('');
    if (step === 1 && (!draft.boyName.trim() || !draft.girlName.trim())) {
      setErrorMsg('দুইজন ক্যারেকটারের নাম লিখলে ৩ডি দৃশ্যে সুন্দরভাবে ভেসে উঠবে!');
      return;
    }
    if (step < TOTAL_STEPS) setStep((s) => s + 1);
  };

  const handleBack = () => {
    setErrorMsg('');
    if (shareResult) {
      setShareResult(null);
      return;
    }
    if (step > 1) setStep((s) => s - 1);
    else onExit();
  };

  const pct = Math.round((step / TOTAL_STEPS) * 100);

  // ===== Share Ready Success View =====
  if (shareResult) {
    const waText = encodeURIComponent(
      `${partnerName ? `${partnerName}, ` : ''}তোমার জন্য একটা ছোট্ট ৩ডি সারপ্রাইজ বানিয়েছি ❤️\nখুলে দেখো: ${shareResult.url}`,
    );
    return (
      <div className="admin-scroll flex h-full w-full flex-col items-center justify-center overflow-y-auto bg-[#fff5f2] p-5 text-[#2c1621]">
        <div className="animate-scale-fade w-full max-w-lg rounded-[28px] border border-[#edd2dc] bg-white p-7 text-center shadow-[0_20px_54px_rgba(44,22,33,0.1)] sm:p-9">
          <div className="mb-2 text-5xl" aria-hidden="true">
            🎉
          </div>
          <h1
            className="text-3xl text-[#2c1621]"
            style={{ fontFamily: 'var(--font-bangla-serif)' }}
          >
            তোমার গিফট রেডি!
          </h1>
          <p className="mt-2 text-sm text-[#6f4c5c]">
            এই লিংকটা <strong>{partnerName || 'প্রিয় মানুষকে'}</strong> পাঠিয়ে দাও। খুললেই সারপ্রাইজ শুরু হবে।
          </p>
          {shareResult.isPromo && (
            <p className="mt-3 rounded-2xl border border-[#efc0cf] bg-[#fff3f6] px-4 py-2.5 text-xs font-semibold text-[#98234a]">
              প্রোমোশনাল ফ্রি লিংক · এটি আগামী {toBnDigits(shareResult.durationHours)} ঘণ্টা লাইভ থাকবে, এরপর স্বয়ংক্রিয়ভাবে ইনঅ্যাকটিভ হবে। স্থায়ী রাখতে যেকোনো সময় সাবস্ক্রিপশন নিতে পারবে।
            </p>
          )}

          <div className="mt-6 rounded-2xl border-2 border-[#ebd4dc] bg-[#fffafb] p-3.5 text-left font-mono text-sm break-all text-[#3d2130]">
            {shareResult.url}
          </div>

          <div className="mt-5 flex flex-col gap-3">
            <a
              href={`https://wa.me/?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#1da851] px-6 py-3 text-base font-bold text-white transition-colors hover:bg-[#179446]"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              <span>WhatsApp-এ পাঠাও</span>
            </a>

            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-[#e7c7d2] bg-white px-6 py-2.5 text-base font-bold text-[#6e1f3e] transition-colors hover:bg-[#fff0f4]"
            >
              {copied ? <Check className="h-5 w-5 text-[#1b8a4b]" /> : <Copy className="h-5 w-5" />}
              <span>{copied ? 'লিংক কপি হয়েছে!' : 'লিংক কপি করো'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSharedGift(shareResult.gift)}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#cf4370] px-6 py-2.5 text-base font-bold text-white transition-colors hover:bg-[#be3662]"
            >
              <Play className="h-4 w-4 fill-white" />
              <span>আগে নিজে দেখি</span>
            </button>
          </div>

          <div className="mt-6 flex items-center justify-center gap-5 text-sm font-semibold text-[#6f4c5c]">
            <button
              type="button"
              onClick={() => {
                setShareResult(null);
                setStep(1);
              }}
              className="cursor-pointer underline hover:text-[#2c1621]"
            >
              আরেকটা গিফট বানাও
            </button>
            <button
              type="button"
              onClick={onExit}
              className="cursor-pointer underline hover:text-[#2c1621]"
            >
              হোমে ফিরে যাও
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col bg-[#fff5f2] text-[#2c1621]">
      {/* Sticky Top Progress Header */}
      <header className="safe-top flex shrink-0 items-center gap-3 border-b border-[#edd9d1] bg-[#fff5f2] px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={handleBack}
          aria-label="পিছনে যান"
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#e7d0c7] bg-white text-[#2c1621] transition-colors hover:bg-[#fdf0f4]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex-1">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ecd9cd]">
            <div
              className="h-full rounded-full bg-[#cf4370] transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <span className="shrink-0 text-sm font-semibold text-[#6f4c5c] tabular-nums">
          ধাপ {step}/{TOTAL_STEPS}
        </span>
      </header>

      {/* Hidden file input shared across photo slots (supports multiple selection) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => void handleFileChange(e)}
      />

      {/* Scrollable step content */}
      <main className="admin-scroll flex-1 overflow-y-auto px-5 pb-32 pt-6 sm:px-8">
        <div className="mx-auto max-w-xl">
          {/* ===== STEP 1: Character Names & Roles ===== */}
          {step === 1 && (
            <div className="animate-rise-fade">
              <h1
                className="text-3xl leading-tight text-[#2c1621]"
                style={{ fontFamily: 'var(--font-bangla-serif)' }}
              >
                তোমাদের নাম লেখো
              </h1>
              <p className="mt-2 text-sm text-[#6f4c5c]">
                এই নামগুলো ৩ডি গ্যালারির সাইনবোর্ডে এবং দুইজন ক্যারেকটারের মাথার ওপর দেখাবে।
              </p>

              {/* Character name badge live preview */}
              <div className="mt-6 flex items-center justify-center gap-4 rounded-2xl border border-[#ebd3dc] bg-white p-5">
                <div className="flex flex-col items-center gap-2 text-center">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#8d2740] text-2xl text-white">
                    🤵
                  </div>
                  <span className="rounded-full border border-[#e7b971] bg-[#1c1017] px-3.5 py-0.5 text-sm font-bold text-[#fff6f8]">
                    {draft.boyName.trim() || 'ছেলের নাম'}
                  </span>
                  {draft.proposer === 'boy' && (
                    <span className="text-xs font-semibold text-[#a52852]">💍 প্রপোজ করবে</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleSwapCharacters}
                  title="নাম অদল-বদল করুন"
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#ebd3dc] bg-[#fff5f8] text-[#a52852] transition-colors hover:bg-[#fde8f0]"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>

                <div className="flex flex-col items-center gap-2 text-center">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#f2a7be] text-2xl">
                    👰
                  </div>
                  <span className="rounded-full border border-[#f282a6] bg-[#1c1017] px-3.5 py-0.5 text-sm font-bold text-[#fff6f8]">
                    {draft.girlName.trim() || 'মেয়ের নাম'}
                  </span>
                  {draft.proposer === 'girl' && (
                    <span className="text-xs font-semibold text-[#a52852]">💍 প্রপোজ করবে</span>
                  )}
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <label htmlFor="b-boy" className="mb-1 block text-sm font-semibold text-[#2c1621]">
                    ছেলে ক্যারেকটারের নাম
                  </label>
                  <input
                    id="b-boy"
                    type="text"
                    maxLength={40}
                    value={draft.boyName}
                    onChange={(e) => updateDraft({ boyName: e.target.value })}
                    placeholder="যেমন: আরিফ"
                    className="w-full rounded-2xl border-2 border-[#ebd4dc] bg-white px-4 py-3 text-lg text-[#2c1621] outline-none transition-colors focus:border-[#cf4370]"
                  />
                </div>

                <div>
                  <label htmlFor="b-girl" className="mb-1 block text-sm font-semibold text-[#2c1621]">
                    মেয়ে ক্যারেকটারের নাম
                  </label>
                  <input
                    id="b-girl"
                    type="text"
                    maxLength={40}
                    value={draft.girlName}
                    onChange={(e) => updateDraft({ girlName: e.target.value })}
                    placeholder="যেমন: মায়া"
                    className="w-full rounded-2xl border-2 border-[#ebd4dc] bg-white px-4 py-3 text-lg text-[#2c1621] outline-none transition-colors focus:border-[#cf4370]"
                  />
                </div>

                <div>
                  <span className="mb-2 block text-sm font-semibold text-[#2c1621]">
                    কে হাঁটু গেড়ে প্রপোজ করবে?
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => updateDraft({ proposer: 'boy' })}
                      className={`min-h-[46px] cursor-pointer rounded-xl border-2 px-3 py-2 text-sm font-bold transition-colors ${
                        draft.proposer === 'boy'
                          ? 'border-[#cf4370] bg-[#fdeaf0] text-[#8d1f44]'
                          : 'border-[#ebd4dc] bg-white text-[#5a3b49]'
                      }`}
                    >
                      {draft.boyName.trim() || 'ছেলে'} প্রপোজ করবে
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDraft({ proposer: 'girl' })}
                      className={`min-h-[46px] cursor-pointer rounded-xl border-2 px-3 py-2 text-sm font-bold transition-colors ${
                        draft.proposer === 'girl'
                          ? 'border-[#cf4370] bg-[#fdeaf0] text-[#8d1f44]'
                          : 'border-[#ebd4dc] bg-white text-[#5a3b49]'
                      }`}
                    >
                      {draft.girlName.trim() || 'মেয়ে'} প্রপোজ করবে
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="b-title" className="mb-1 block text-sm font-semibold text-[#2c1621]">
                    গ্যালারির শিরোনাম (ঐচ্ছিক)
                  </label>
                  <input
                    id="b-title"
                    type="text"
                    maxLength={80}
                    value={draft.title}
                    onChange={(e) => updateDraft({ title: e.target.value })}
                    placeholder="আমাদের গল্প"
                    className="w-full rounded-2xl border-2 border-[#ebd4dc] bg-white px-4 py-2.5 text-base text-[#2c1621] outline-none transition-colors focus:border-[#cf4370]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ===== STEP 2: Up to 12 Photos Visual Grid ===== */}
          {step === 2 && (
            <div className="animate-rise-fade">
              <h1
                className="text-3xl leading-tight text-[#2c1621]"
                style={{ fontFamily: 'var(--font-bangla-serif)' }}
              >
                তোমাদের ছবি দাও
              </h1>
              <p className="mt-1.5 text-sm text-[#6f4c5c]">
                একসাথে একাধিক ছবি সিলেক্ট করতে পারো! ১টা দিলেও হবে, সবচেয়ে বেশি ১২টা। ছবি না দিলে সুন্দর নমুনা পেইন্টিং দেখাবে।
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {draft.photos.map((photo, idx) => {
                  const isWide = idx === 0;
                  const isLoading = uploadingSlot === idx;
                  return (
                    <div
                      key={photo.id}
                      className={`relative overflow-hidden rounded-2xl bg-white ${
                        isWide ? 'col-span-2 aspect-[16/10] sm:col-span-3' : 'aspect-square'
                      }`}
                    >
                      {isLoading ? (
                        <div className="flex h-full w-full flex-col items-center justify-center border-2 border-[#edc1cf] bg-[#fff9fb] text-sm font-semibold text-[#98234a]">
                          <span className="mb-2 h-7 w-7 animate-spin rounded-full border-4 border-[#f2cbd7] border-t-[#cf4370]" />
                          আপলোড হচ্ছে…
                        </div>
                      ) : (
                        <div className="relative h-full w-full">
                          <img
                            src={photo.url}
                            alt={photo.cap || `ছবি ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removePhotoAt(idx)}
                            aria-label="ছবি সরান"
                            className="absolute right-2 top-2 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
                          >
                            <X className="h-4 w-4" />
                          </button>
                          <span className="absolute bottom-2 left-2 rounded-full bg-[#1b8a4b] px-2.5 py-0.5 text-[11px] font-bold text-white">
                            ✓ #{idx + 1}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {draft.photos.length < MAX_PHOTOS && (
                  <button
                    type="button"
                    disabled={uploadingSlot !== null}
                    onClick={() => pickFileForSlot(draft.photos.length)}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#dfa3b5] bg-white p-4 text-[#98234a] transition-colors hover:bg-[#fff4f7] disabled:opacity-60 ${
                      draft.photos.length === 0 ? 'col-span-2 aspect-[16/10] sm:col-span-3' : 'aspect-square'
                    }`}
                  >
                    {uploadingSlot !== null ? (
                      <>
                        <span className="h-7 w-7 animate-spin rounded-full border-4 border-[#f2cbd7] border-t-[#cf4370]" />
                        <span className="text-xs font-semibold text-[#6f4c5c]">আপলোড হচ্ছে…</span>
                      </>
                    ) : (
                      <>
                        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#cf4370] text-white">
                          <Plus className="h-6 w-6" />
                        </span>
                        <span className="text-xs font-semibold text-[#6f4c5c]">
                          {draft.photos.length === 0
                            ? 'ছবি যোগ করো (সর্বোচ্চ ১২টি)'
                            : `আরও ছবি (${draft.photos.length}/${MAX_PHOTOS})`}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Quick clipboard paste helper for mobile / in-app browsers */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#ebd4dc] bg-white px-4 py-3">
                <span className="text-xs text-[#6f4c5c]">ফোন গ্যালারি খুলছে না?</span>
                <button
                  type="button"
                  onClick={() => void handlePasteFromClipboard()}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#fdeaf0] px-3.5 py-1.5 text-xs font-bold text-[#98234a] hover:bg-[#fbd7e3]"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>কপি করা ছবি বসাও</span>
                </button>
              </div>

              {/* Optional captions per added photo */}
              {draft.photos.length > 0 && (
                <div className="mt-5 space-y-2.5">
                  <p className="text-sm font-semibold text-[#2c1621]">প্রতিটি ছবির নিচে ছোট্ট ক্যাপশন (ঐচ্ছিক)</p>
                  {draft.photos.map((p, idx) => (
                    <div key={p.id} className="flex items-center gap-2.5">
                      <img
                        src={p.url}
                        alt={`ছবি ${idx + 1}`}
                        className="h-11 w-11 shrink-0 rounded-lg object-cover"
                      />
                      <input
                        type="text"
                        maxLength={120}
                        value={p.cap}
                        onChange={(e) => {
                          const next = draft.photos.map((item, i) =>
                            i === idx ? { ...item, cap: e.target.value } : item,
                          );
                          updateDraft({ photos: next });
                        }}
                        placeholder={`ছবি ${idx + 1}-এর ক্যাপশন…`}
                        className="min-w-0 flex-1 rounded-xl border border-[#e5c8d2] bg-white px-3 py-2 text-sm text-[#2c1621] outline-none focus:border-[#cf4370]"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===== STEP 3: Heartfelt Message + Live Museum Plaque Preview ===== */}
          {step === 3 && (
            <div className="animate-rise-fade">
              <h1
                className="text-3xl leading-tight text-[#2c1621]"
                style={{ fontFamily: 'var(--font-bangla-serif)' }}
              >
                এবার তোমার মনের কথা
              </h1>
              <p className="mt-1.5 text-sm text-[#6f4c5c]">
                গ্যালারির শেষে ওর স্ক্রিনে ঠিক নিচের মতো দেখাবে।
              </p>

              {/* Live Dark Museum Plaque Preview */}
              <div className="mt-5 rounded-[20px] border-[3px] border-[#3a383c] bg-[#17161a] px-6 py-6 text-center text-[#f2ece0]">
                <em className="mb-1.5 block text-xs not-italic text-[#9d9189]">
                  মনের কথার লাইভ প্রিভিউ
                </em>
                <h3
                  className="text-2xl text-[#fff6eb]"
                  style={{ fontFamily: 'var(--font-bangla-serif)' }}
                >
                  {partnerName ? `${partnerName}-এর জন্য` : 'শুধু তোমার জন্য'}
                </h3>
                <p
                  className="mt-2.5 min-h-[32px] whitespace-pre-line text-base leading-relaxed text-[#d5ccc0]"
                  style={{ fontFamily: 'var(--font-bangla-serif)' }}
                >
                  {draft.message || 'এখানে তোমার লেখা মনের কথাটি দেখা যাবে…'}
                </p>
                {senderName && (
                  <small className="mt-3 block text-sm font-medium text-[#d98aa3]">
                    — {senderName}
                  </small>
                )}
              </div>

              <div className="mt-5">
                <label htmlFor="b-msg" className="mb-1.5 block text-sm font-bold text-[#6e1f3e]">
                  নিজের কথা লেখো
                </label>
                <textarea
                  id="b-msg"
                  rows={4}
                  maxLength={600}
                  value={draft.message}
                  onChange={(e) => updateDraft({ message: e.target.value })}
                  placeholder="এখানে চাপ দিয়ে নিজের কথা লেখো…"
                  className="w-full rounded-2xl border-2 border-[#e7a9bd] bg-white px-4 py-3 text-base text-[#2c1621] outline-none transition-colors focus:border-[#cf4370]"
                />
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#7c5867] tabular-nums">{draft.message.length}/600</span>
                  {draft.message && (
                    <button
                      type="button"
                      onClick={() => updateDraft({ message: '' })}
                      className="cursor-pointer rounded-full bg-[#fdeaf0] px-3.5 py-1 text-xs font-semibold text-[#8d1f44] hover:bg-[#fbd4e1]"
                    >
                      মুছে নিজে লিখি
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-5">
                <p className="mb-2 text-sm font-medium text-[#6f4c5c]">
                  লিখতে ইচ্ছা না করলে, একটা বেছে নাও:
                </p>
                <div className="flex flex-wrap gap-2">
                  {MESSAGE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.id)}
                      className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full border-2 px-4 py-1.5 text-sm font-semibold transition-colors ${
                        activeTemplateId === tpl.id
                          ? 'border-[#cf4370] bg-[#fdeaf0] text-[#8d1f44]'
                          : 'border-[#ebd4dc] bg-white text-[#4b2d3b] hover:bg-[#fff6f9]'
                      }`}
                    >
                      <span aria-hidden="true">{tpl.emoji}</span>
                      <span>{tpl.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== STEP 4: Final Proposal Question & Live Card Preview ===== */}
          {step === 4 && (
            <div className="animate-rise-fade">
              <h1
                className="text-3xl leading-tight text-[#2c1621]"
                style={{ fontFamily: 'var(--font-bangla-serif)' }}
              >
                শেষে কোন প্রশ্নটা করবে?
              </h1>

              {/* Live miniature proposal card preview */}
              <div className="mt-5 rounded-2xl border border-[#eed3dc] bg-white px-5 py-6 text-center shadow-[0_8px_24px_rgba(44,22,33,0.06)]">
                <div className="mb-1 text-2xl" aria-hidden="true">
                  💍
                </div>
                <b
                  className="block text-xl leading-snug text-[#2c1621]"
                  style={{ fontFamily: 'var(--font-bangla-serif)' }}
                >
                  {partnerName ? `${partnerName}, ` : ''}
                  {draft.question || 'আমাকে বিয়ে করবে?'}
                </b>
                <div className="mt-4 flex items-center justify-center gap-3">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#cf4370] px-5 py-1.5 text-sm font-bold text-white">
                    হ্যাঁ ❤️
                  </span>
                  <span className="rounded-full bg-[#f1e6dd] px-5 py-1.5 text-sm font-semibold text-[#5a3b49]">
                    না
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <p className="mb-2 text-sm font-medium text-[#6f4c5c]">তৈরি প্রশ্ন থেকে বেছে নাও:</p>
                <div className="flex flex-wrap gap-2">
                  {QUESTION_PRESETS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => updateDraft({ question: q })}
                      className={`min-h-[42px] cursor-pointer rounded-full border-2 px-4 py-1.5 text-sm font-semibold transition-colors ${
                        draft.question === q
                          ? 'border-[#cf4370] bg-[#fdeaf0] text-[#8d1f44]'
                          : 'border-[#ebd4dc] bg-white text-[#4b2d3b] hover:bg-[#fff6f9]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <label htmlFor="b-q" className="mb-1 block text-sm font-semibold text-[#2c1621]">
                    অথবা নিজের প্রশ্ন লেখো
                  </label>
                  <input
                    id="b-q"
                    type="text"
                    maxLength={160}
                    value={draft.question}
                    onChange={(e) => updateDraft({ question: e.target.value })}
                    placeholder="আমাকে বিয়ে করবে?"
                    className="w-full rounded-2xl border-2 border-[#e7a9bd] bg-white px-4 py-3 text-base text-[#2c1621] outline-none focus:border-[#cf4370]"
                  />
                </div>

                <div>
                  <label htmlFor="b-yes" className="mb-1 block text-sm font-semibold text-[#2c1621]">
                    &ldquo;হ্যাঁ&rdquo; চাপলে যে খুশির মেসেজ দেখাবে
                  </label>
                  <input
                    id="b-yes"
                    type="text"
                    maxLength={200}
                    value={draft.yes}
                    onChange={(e) => updateDraft({ yes: e.target.value })}
                    placeholder="ভালোবাসি, সারাজীবন! ❤️"
                    className="w-full rounded-2xl border-2 border-[#ebd4dc] bg-white px-4 py-3 text-base text-[#2c1621] outline-none focus:border-[#cf4370]"
                  />
                </div>
              </div>

              <p className="mt-4 rounded-xl bg-white px-4 py-3 text-xs leading-relaxed text-[#54443f] shadow-sm">
                &ldquo;না&rdquo; চাপলে ৪ বার মজার অনুরোধ আসবে 😂 তারপরও &ldquo;না&rdquo; চাপলে সেটাই সম্মানজনকভাবে মেনে নেওয়া হবে। আর &ldquo;হ্যাঁ&rdquo; চাপলেই খুশির উৎসব 🎉
              </p>
            </div>
          )}

          {/* ===== STEP 5: Ready to Preview & Share ===== */}
          {step === 5 && (
            <div className="animate-rise-fade">
              <h1
                className="text-3xl leading-tight text-[#2c1621]"
                style={{ fontFamily: 'var(--font-bangla-serif)' }}
              >
                সব রেডি! একবার দেখে নাও
              </h1>
              <p className="mt-1.5 text-sm text-[#6f4c5c]">
                লিংক পাঠানোর আগে নিজে পুরো ৩ডি জাদুঘরটি ঘুরে দেখে নিতে পারো।
              </p>

              <div className="mt-5 space-y-3 rounded-2xl border border-[#ebd4dc] bg-white p-5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6f4c5c]">শিরোনাম</span>
                  <strong className="text-[#2c1621]">{draft.title || 'আমাদের গল্প'}</strong>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6f4c5c]">ক্যারেকটারের নাম</span>
                  <strong className="text-[#2c1621]">
                    {draft.boyName || 'ছেলে'} ♥ {draft.girlName || 'মেয়ে'}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6f4c5c]">প্রপোজ করবে</span>
                  <strong className="text-[#98234a]">{senderName || 'তুমি'}</strong>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6f4c5c]">ছবি</span>
                  <strong className="text-[#2c1621]">
                    {draft.photos.length > 0 ? `${draft.photos.length}টি আপলোড করা` : '৪টি নমুনা পেইন্টিং'}
                  </strong>
                </div>
                <div className="border-t border-dashed border-[#e8d5dc] pt-3 text-sm">
                  <span className="block text-[#6f4c5c]">শেষের প্রশ্ন</span>
                  <strong className="mt-0.5 block text-base text-[#2c1621]">
                    {draft.question || 'আমাকে বিয়ে করবে?'}
                  </strong>
                </div>
              </div>

              {!hasLifetimeAccess && isCampaignActive && (
                <div className="mt-5 rounded-2xl border border-[#efc0cf] bg-[#fff3f6] px-4 py-3.5 text-xs leading-relaxed text-[#7f1d3e]">
                  <p className="flex items-center gap-1.5 font-bold">
                    <Sparkles className="h-4 w-4 shrink-0 text-[#cf4370]" />
                    <span>{campaignSettings.title}</span>
                  </p>
                  <p className="mt-1">
                    {!user
                      ? `লগইন করলেই ${toBnDigits(campaignSettings.maxFreeGifts)}টি গিফট লিংক ফ্রিতে শেয়ার করা যাবে—প্রতিটি লিংক ${toBnDigits(campaignSettings.linkDurationHours)} ঘণ্টা লাইভ থাকবে।`
                      : remainingPromoLinks > 0
                        ? `আপনার আরও ${toBnDigits(remainingPromoLinks)}টি ফ্রি লিংক বাকি আছে! এখন শেয়ার করলে এটি ${toBnDigits(campaignSettings.linkDurationHours)} ঘণ্টা লাইভ থাকবে।`
                        : `আপনার ${toBnDigits(campaignSettings.maxFreeGifts)}টি ফ্রি লিংক ব্যবহার হয়ে গেছে। স্থায়ীভাবে শেয়ার করতে সাবস্ক্রিপশন নিন।`}
                  </p>
                </div>
              )}

              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  onClick={() => onPreviewDraft(draft)}
                  className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border-2 border-[#cf4370] bg-white px-6 py-3 text-base font-bold text-[#98234a] transition-colors hover:bg-[#fff0f4]"
                >
                  <Play className="h-4 w-4 fill-[#cf4370] text-[#cf4370]" />
                  <span>আমার গিফটটা ফ্রিতে দেখি</span>
                </button>

                <button
                  type="button"
                  disabled={creatingLink}
                  onClick={() => void handleGenerateShareLink()}
                  className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[#cf4370] px-6 py-3 text-base font-bold text-white shadow-[0_12px_28px_rgba(207,67,112,0.34)] transition-colors hover:bg-[#be3662] disabled:opacity-60"
                >
                  {hasLifetimeAccess || canPublishPromo ? (
                    <Share2 className="h-5 w-5" />
                  ) : (
                    <Lock className="h-5 w-5" />
                  )}
                  <span>
                    {creatingLink
                      ? 'লিংক তৈরি হচ্ছে…'
                      : hasLifetimeAccess
                        ? 'শেয়ার লিংক তৈরি করো'
                        : canPublishPromo
                          ? `ফ্রিতে শেয়ার লিংক তৈরি করো (বাকি ${toBnDigits(remainingPromoLinks)}টি)`
                          : !user && isCampaignActive
                            ? 'লগইন করে ফ্রি শেয়ার লিংক নাও'
                            : `লিংক আনলক ও শেয়ার করো (৳${toBnDigits(paymentSettings.priceBdt)})`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              className="mt-4 flex items-center gap-2 rounded-xl bg-[#fff0f0] px-4 py-3 text-sm font-medium text-[#9b1c2e]"
              role="alert"
            >
              <Heart className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </main>

      {/* Fixed Bottom Navigation */}
      {step < TOTAL_STEPS && (
        <footer className="safe-bottom fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#fff5f2] via-[#fff5f2] to-transparent px-5 pb-4 pt-6">
          <div className="mx-auto max-w-xl">
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#cf4370] px-7 py-3.5 text-lg font-bold text-white shadow-[0_12px_28px_rgba(207,67,112,0.3)] transition-colors hover:bg-[#be3662]"
            >
              <span>পরের ধাপ</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
