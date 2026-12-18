import { Camera, Heart, MessageCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { FloatingHearts } from './FloatingHearts';
import { galleryAudio } from '../lib/audio';

interface ProposalOverlayProps {
  receiverName: string;
  senderName: string;
  question: string;
  yesMessage: string;
  accepted: boolean;
  onAccept: () => void;
  onAcceptedNo: () => void;
  onOpenStoryShare: () => void;
  onReplay: () => void;
  onClose: () => void;
}

const NO_PROMPTS = [
  'না',
  'আরেকবার ভাবো না?',
  'সত্যিই না বলবে?',
  'প্লিজ, হ্যাঁ বলো!',
  'সত্যিই মেনে নেব কিন্তু!',
];

export function ProposalOverlay({
  receiverName,
  senderName,
  question,
  yesMessage,
  accepted,
  onAccept,
  onAcceptedNo,
  onOpenStoryShare,
  onReplay,
  onClose,
}: ProposalOverlayProps) {
  const [noCount, setNoCount] = useState(0);
  const [acceptedNoState, setAcceptedNoState] = useState(false);

  const handleNo = () => {
    galleryAudio.playNoBoop();
    if (noCount >= 4) {
      setAcceptedNoState(true);
      onAcceptedNo();
      return;
    }
    setNoCount((n) => n + 1);
  };

  const handleYes = () => {
    galleryAudio.playYesCelebration();
    setAcceptedNoState(false);
    onAccept();
  };

  const yesReplyUrl = `https://wa.me/?text=${encodeURIComponent(
    `${senderName}, তোমার এই মনের জাদুঘর দেখে মন ভরে গেছে! আমার উত্তর: হ্যাঁ! ❤️💍 — ${receiverName}`,
  )}`;
  const noReplyUrl = `https://wa.me/?text=${encodeURIComponent(
    `${senderName}, তোমার সুন্দর চেষ্টার জন্য অনেক ধন্যবাদ। আপাতত আমার উত্তর: না, আমাকে একটু সময় দাও। — ${receiverName}`,
  )}`;

  const yesScale = Math.min(1.5, 1 + noCount * 0.14);
  const noScale = Math.max(0.75, 1 - noCount * 0.06);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#180910]/65 p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proposal-heading"
    >
      {accepted && <FloatingHearts count={36} burst />}

      <div className="animate-scale-fade relative z-10 w-full max-w-md rounded-3xl border border-[#f0cbd7] bg-[#fff5f7] px-7 py-8 text-center text-[#341926] shadow-[0_24px_64px_rgba(24,9,16,0.55)] sm:px-9 sm:py-10">
        {accepted ? (
          <>
            <div className="mb-3 inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#ffe0eb] text-[#cf4370]">
              <Sparkles className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2
              id="proposal-heading"
              className="text-2xl leading-snug text-[#7a2145] sm:text-3xl"
              style={{ fontFamily: 'var(--font-bangla-serif)', textWrap: 'balance' }}
            >
              {yesMessage || 'ভালোবাসি, সারাজীবন! ❤️'}
            </h2>
            <p className="mt-3 text-sm text-[#6f4c5c]">
              {senderName && receiverName
                ? `${senderName} ও ${receiverName}-এর এই সুন্দর গল্পের প্রতিটি অধ্যায় সারাজীবন এভাবেই উজ্জ্বল থাকুক।`
                : 'আমাদের এই সুন্দর গল্পের প্রতিটি অধ্যায় সারাজীবন এভাবেই উজ্জ্বল থাকুক।'}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onOpenStoryShare}
                className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#cf4370] px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_22px_rgba(207,67,112,0.34)] transition-colors hover:bg-[#b52c59]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>স্টোরিতে শেয়ার করো</span>
              </button>

              <a
                href={yesReplyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#1f8a52] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#197244]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>উত্তরটা {senderName || 'প্রিয়জন'}-কে জানাও</span>
              </a>

              <div className="mt-1 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#dcc3cc] bg-white px-4 py-2 text-xs font-semibold text-[#5a2b40] transition-colors hover:bg-[#fdf0f4]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>আলিঙ্গন দেখো</span>
                </button>
                <button
                  type="button"
                  onClick={onReplay}
                  className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#dcc3cc] bg-white px-4 py-2 text-xs font-semibold text-[#5a2b40] transition-colors hover:bg-[#fdf0f4]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>আবার দেখো</span>
                </button>
              </div>
            </div>
          </>
        ) : acceptedNoState ? (
          <>
            <div className="mb-3 text-4xl" aria-hidden="true">
              🌷
            </div>
            <h2
              id="proposal-heading"
              className="text-2xl leading-snug text-[#5a2b40]"
              style={{ fontFamily: 'var(--font-bangla-serif)', textWrap: 'balance' }}
            >
              তোমার সিদ্ধান্তকে সম্মান করি
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#6f4c5c]">
              {receiverName ? `${receiverName}, ` : ''}কোনো তাড়া নেই—মন চাইলে আবারও ভেবে দেখতে পারো।
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleYes}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#cf4370] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#b52c59]"
              >
                <Heart className="h-4 w-4 fill-white" aria-hidden="true" />
                <span>আচ্ছা, হ্যাঁ!</span>
              </button>
              <a
                href={noReplyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#1f8a52]/40 bg-[#edf8f2] px-5 py-2 text-xs font-semibold text-[#186e41] hover:bg-[#def2e7]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>উত্তরটা {senderName || 'প্রিয়জন'}-কে জানাও</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full border border-[#dcc3cc] bg-white px-5 py-2 text-xs font-semibold text-[#5a2b40] hover:bg-[#fdf0f4]"
              >
                গ্যালারি দেখো
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-3 text-5xl" aria-hidden="true">
              💍
            </div>
            <h2
              id="proposal-heading"
              className="text-2xl leading-snug text-[#7a2145] sm:text-3xl"
              style={{ fontFamily: 'var(--font-bangla-serif)', textWrap: 'balance' }}
            >
              {receiverName ? `${receiverName}, ` : ''}
              {question || 'আমাকে বিয়ে করবে?'}
            </h2>

            {noCount > 0 && (
              <p className="mt-2.5 text-sm font-medium text-[#98234a]">
                {noCount < 4
                  ? 'আমার মন বলছে তোমার উত্তর "হ্যাঁ" হবে!'
                  : 'শেষবার জিজ্ঞেস করছি—তারপরও না বললে মেনে নেব।'}
              </p>
            )}

            <div className="mt-8 flex min-h-[82px] flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={handleYes}
                style={{ transform: `scale(${yesScale})` }}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full bg-[#cf4370] px-7 py-3 text-lg font-bold text-white shadow-[0_10px_26px_rgba(207,67,112,0.42)] transition-transform duration-200 hover:bg-[#b52c59] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cf4370]"
              >
                <Heart className="h-5 w-5 fill-white" aria-hidden="true" />
                <span className="whitespace-nowrap">হ্যাঁ</span>
              </button>

              <button
                type="button"
                onClick={handleNo}
                style={{ transform: `scale(${noScale})` }}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-[#dcc3cc] bg-white px-5 py-2 text-sm font-semibold text-[#6f4c5c] transition-all duration-200 hover:bg-[#fdf0f4]"
              >
                <span className="whitespace-nowrap">
                  {NO_PROMPTS[Math.min(noCount, NO_PROMPTS.length - 1)]}
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
