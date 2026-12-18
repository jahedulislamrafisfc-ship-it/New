import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Heart,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { WalkthroughSnapshot } from '../types';

interface WalkthroughHudProps {
  title: string;
  snapshot: WalkthroughSnapshot;
  muted: boolean;
  hasMessage: boolean;
  onToggleMute: () => void;
  onBackToCover: () => void;
  onMoveInput: (x: number, y: number) => void;
  onToggleCarry: () => void;
  onOpenPlaque: () => void;
  onSkipToProposal: () => void;
  onReplay: () => void;
}

function toBengaliDigits(num: number): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(num)
    .split('')
    .map((ch) => digits[Number(ch)] ?? ch)
    .join('');
}

export function WalkthroughHud({
  title,
  snapshot,
  muted,
  hasMessage,
  onToggleMute,
  onBackToCover,
  onMoveInput,
  onToggleCarry,
  onOpenPlaque,
  onSkipToProposal,
  onReplay,
}: WalkthroughHudProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [showHint, setShowHint] = useState(true);

  const isProposalStage =
    snapshot.phase === 'walk_to_stage' ||
    snapshot.phase === 'kneeling' ||
    snapshot.phase === 'proposing';

  const maxRadius = 32;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    // Screen up (-dy) -> forward (+y)
    onMoveInput(dx / maxRadius, -dy / maxRadius);
  };

  const handlePadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setShowHint(false);
    updateStick(e.clientX, e.clientY);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePadUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMoveInput(0, 0);
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between">
      {/* Top minimal chrome + Guided Goal Notification */}
      <div className="safe-top flex flex-col items-center gap-2 px-4 pt-3 sm:px-6 sm:pt-4">
        <div className="flex w-full items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToCover}
            className="pointer-events-auto inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-[#24131c]/82 px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#331a27] focus-visible:outline-2 focus-visible:outline-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="max-w-[150px] truncate whitespace-nowrap">{title}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReplay}
              aria-label="প্রথম অবস্থানে ফিরুন"
              title="আবার শুরু"
              className="pointer-events-auto inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-[#24131c]/82 text-white transition-colors hover:bg-[#331a27] focus-visible:outline-2 focus-visible:outline-white"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'মিউজিক চালু করুন' : 'মিউজিক বন্ধ করুন'}
              title={muted ? 'মিউজিক চালু' : 'মিউজিক বন্ধ'}
              className="pointer-events-auto inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-[#24131c]/82 text-white transition-colors hover:bg-[#331a27] focus-visible:outline-2 focus-visible:outline-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Guided Goal Compass Pill (shown during exploration until arriving at Proposal Stage) */}
        {(snapshot.phase === 'explore' || snapshot.phase === 'carry') &&
          !snapshot.proposalOpen &&
          !snapshot.plaqueOpen && (
            <button
              type="button"
              onClick={() => {
                setShowHint(false);
                onSkipToProposal();
              }}
              className="pointer-events-auto inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-full border border-[#ff9ec0]/50 bg-[#2b1220]/90 px-4 py-1.5 text-xs font-semibold text-[#ffe8f0] shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-colors hover:bg-[#3f1a2f] sm:text-sm"
            >
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#cf4370] text-white"
                style={{ transform: `rotate(${Math.round(snapshot.goalArrowDeg)}deg)` }}
                aria-hidden="true"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </span>
              <span className="tabular-nums">
                সারপ্রাইজ মঞ্চ (গোল) · {toBengaliDigits(Math.max(0, Math.round(snapshot.goalDistance)))} মি.
              </span>
              <span className="rounded-full bg-[#ff7ca8]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#ffd2e2]">
                এখনই যাও
              </span>
            </button>
          )}

        {/* Contextual live notification banner */}
        {snapshot.notification && !snapshot.proposalOpen && (
          <div
            role="status"
            aria-live="polite"
            className="animate-rise-fade max-w-md rounded-2xl border border-[#f2c77d]/40 bg-[#1e1017]/90 px-4 py-2 text-center text-xs font-semibold text-[#fff3e2] shadow-[0_10px_28px_rgba(0,0,0,0.42)] sm:text-sm"
          >
            {snapshot.notification}
          </div>
        )}
      </div>

      {/* Subtle nearby painting caption (appears only when standing close to a painting) */}
      <div className="safe-bottom flex flex-col gap-3 px-3 pb-3 sm:px-6 sm:pb-5">
        {snapshot.caption && !snapshot.proposalOpen && !snapshot.plaqueOpen && (
          <div className="animate-rise-fade mx-auto max-w-md rounded-2xl border border-[#f2c77d]/30 bg-[#22121a]/88 px-4 py-2.5 text-center text-white shadow-[0_10px_28px_rgba(0,0,0,0.4)]">
            <div className="mb-0.5 text-[11px] font-semibold text-[#f2c77d] tabular-nums">
              স্মৃতি {toBengaliDigits(snapshot.currentIndex + 1)} / {toBengaliDigits(snapshot.totalPhotos)} · ক্লিক করে বড় দেখো
            </div>
            <p className="text-sm font-semibold leading-snug sm:text-base">{snapshot.caption}</p>
          </div>
        )}

        {showHint && !snapshot.proposalOpen && (
          <div className="mx-auto rounded-full border border-white/15 bg-[#1e1017]/80 px-4 py-1 text-center text-[11px] font-medium text-rose-100/90 sm:text-xs">
            ড্র্যাগ: ৩৬০° ঘোরো · স্ক্রল/পিঞ্চ: জুম · WASD / জয়স্টিক / ফ্লোরে ট্যাপ: হাঁটো
          </div>
        )}

        {/* Bottom row: Virtual Joystick (left) + Romantic Action Controls (right/center) */}
        <div className="flex items-end justify-between gap-3">
          {/* Compact 360° Thumb Joystick */}
          <div
            ref={padRef}
            onPointerDown={handlePadDown}
            onPointerMove={handlePadMove}
            onPointerUp={handlePadUp}
            onPointerCancel={handlePadUp}
            role="application"
            aria-label="হাঁটার জয়স্টিক"
            className="pointer-events-auto relative flex h-[96px] w-[96px] shrink-0 cursor-grab touch-none items-center justify-center rounded-full border border-white/25 bg-[#201119]/78 shadow-[0_10px_28px_rgba(0,0,0,0.45)] active:cursor-grabbing sm:h-[106px] sm:w-[106px]"
          >
            <span className="pointer-events-none absolute top-1.5 text-[9px] font-bold text-rose-200/70">▲</span>
            <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-bold text-rose-200/70">▼</span>
            <span className="pointer-events-none absolute left-2 text-[9px] font-bold text-rose-200/70">◀</span>
            <span className="pointer-events-none absolute right-2 text-[9px] font-bold text-rose-200/70">▶</span>
            <div
              className="pointer-events-none flex h-11 w-11 items-center justify-center rounded-full border border-[#ffc2d6]/80 bg-[#cf4370]/92 text-[10px] font-bold text-white shadow-[0_6px_16px_rgba(207,67,112,0.5)]"
              style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
            >
              হাঁটো
            </div>
          </div>

          {/* One-Tap Romantic Action Bar */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={isProposalStage}
              onClick={() => {
                setShowHint(false);
                onToggleCarry();
              }}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold shadow-[0_8px_22px_rgba(0,0,0,0.36)] transition-colors disabled:opacity-50 sm:px-5 sm:text-sm ${
                snapshot.carrying
                  ? 'border-[#ffc2d6] bg-[#e0507a] text-white hover:bg-[#cc3e68]'
                  : 'border-[#f2c77d]/45 bg-[#2a1520]/88 text-[#ffe6ee] hover:bg-[#3d1e2f]'
              }`}
            >
              <span aria-hidden="true">{snapshot.carrying ? '🫂' : '🤍'}</span>
              <span className="whitespace-nowrap">
                {snapshot.carrying ? 'নামিয়ে দাও' : 'কোলে তোলো'}
              </span>
            </button>

            {hasMessage && (
              <button
                type="button"
                onClick={onOpenPlaque}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-[#2a1520]/88 px-4 py-2 text-xs font-semibold text-rose-100 shadow-[0_8px_22px_rgba(0,0,0,0.36)] transition-colors hover:bg-[#3d1e2f] sm:text-sm"
              >
                <BookOpen className="h-4 w-4 text-[#f2c77d]" aria-hidden="true" />
                <span className="whitespace-nowrap">মনের কথা</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowHint(false);
                onSkipToProposal();
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-[#ffc2d6]/50 bg-[#b52c59] px-4 py-2 text-xs font-bold text-white shadow-[0_8px_22px_rgba(181,44,89,0.45)] transition-colors hover:bg-[#cf4370] sm:px-5 sm:text-sm"
            >
              <Heart className="h-4 w-4 fill-white" aria-hidden="true" />
              <span className="whitespace-nowrap">প্রপোজ করো</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
