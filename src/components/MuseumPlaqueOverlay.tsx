import { ArrowRight, Heart } from 'lucide-react';

interface MuseumPlaqueOverlayProps {
  receiverName: string;
  senderName: string;
  message: string;
  onContinue: () => void;
}

export function MuseumPlaqueOverlay({
  receiverName,
  senderName,
  message,
  onContinue,
}: MuseumPlaqueOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#180c12]/65 p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plaque-heading"
    >
      <div className="animate-scale-fade w-full max-w-lg rounded-[26px] border-[3px] border-[#3d3a40] bg-[#17161a] px-7 py-9 text-center text-[#f2ece0] shadow-[0_28px_72px_rgba(0,0,0,0.55)] sm:px-10 sm:py-11">
        <div className="mb-3 inline-flex items-center gap-2 text-xs font-medium tracking-wider text-[#b9a79d]">
          <Heart className="h-3.5 w-3.5 fill-[#d98aa3] text-[#d98aa3]" aria-hidden="true" />
          <span>মনের কথা</span>
        </div>

        <h2
          id="plaque-heading"
          className="text-2xl leading-snug text-[#fff6eb] sm:text-3xl"
          style={{ fontFamily: 'var(--font-bangla-serif)', textWrap: 'balance' }}
        >
          {receiverName ? `${receiverName}-এর জন্য` : 'শুধু তোমার জন্য'}
        </h2>

        <p
          className="mx-auto mt-5 max-w-md whitespace-pre-line text-lg leading-relaxed text-[#dfd5c8] sm:text-xl"
          style={{ fontFamily: 'var(--font-bangla-serif)' }}
        >
          {message}
        </p>

        {senderName && (
          <p className="mt-6 text-base font-medium text-[#e093ad]">
            — {senderName}
          </p>
        )}

        <button
          type="button"
          onClick={onContinue}
          className="mt-8 inline-flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-full bg-[#cf4370] px-7 py-3 text-base font-bold text-white shadow-[0_10px_28px_rgba(207,67,112,0.42)] transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#dc4f7d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span>পরের মুহূর্তে চলো</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
