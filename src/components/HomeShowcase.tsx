import { ArrowRight, Check, ChevronDown, Heart, Play, Sparkles, User } from 'lucide-react';
import type { GalleryState } from '../types';
import { FAQ_ITEMS, OCCASIONS } from '../lib/templates';
import { useAuth } from './AuthProvider';

interface HomeShowcaseProps {
  state: GalleryState;
  onStartBuilder: (occasionId?: string) => void;
  onPreviewSample: () => void;
  onOpenAccount: (tab?: 'access' | 'gifts') => void;
}

function toBn(val: number): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val)
    .split('')
    .map((ch) => digits[Number(ch)] ?? ch)
    .join('');
}

export function HomeShowcase({
  state,
  onStartBuilder,
  onPreviewSample,
  onOpenAccount,
}: HomeShowcaseProps) {
  const { user, hasLifetimeAccess, paymentSettings, campaignSettings, isCampaignActive, remainingPromoLinks } =
    useAuth();
  const heroMain = state.photos[0]?.url || '/src/assets/images/memory_starlight_promise_1797622037243.jpg';
  const sideThumbs = state.photos.slice(1, 4);
  const priceBn = toBn(paymentSettings.priceBdt);

  return (
    <div className="admin-scroll h-full w-full overflow-y-auto bg-[#fff5f2] text-[#2c1621]">
      {/* Clean Top Bar */}
      <header className="safe-top mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8 sm:py-5">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <Heart className="h-5 w-5 fill-[#cf4370] text-[#cf4370]" aria-hidden="true" />
          <span
            className="text-xl font-bold tracking-tight text-[#2c1621]"
            style={{ fontFamily: 'var(--font-bangla-serif)' }}
          >
            {state.title || 'আমাদের গল্প'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenAccount(user ? 'gifts' : 'access')}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#e7cdd4] bg-white px-4 py-1.5 text-sm font-semibold text-[#5a3b49] transition-colors hover:bg-[#fdf0f4]"
          >
            <User className="h-4 w-4 text-[#cf4370]" aria-hidden="true" />
            <span className="whitespace-nowrap">
              {user ? (hasLifetimeAccess ? 'লাইফটাইম সক্রিয়' : 'আমার অ্যাকাউন্ট') : 'লগইন'}
            </span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-20 sm:px-8">
        {isCampaignActive && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#efc0cf] bg-[#fff0f4] px-4 py-3 text-sm text-[#6e1f3e] sm:px-5">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#cf4370]" aria-hidden="true" />
              <div>
                <p className="font-bold">{campaignSettings.title}</p>
                <p className="text-xs leading-relaxed text-[#7f3c55]">{campaignSettings.description}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => (user ? onOpenAccount('gifts') : onOpenAccount('access'))}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#cf4370] px-4 text-xs font-bold text-white hover:bg-[#be3662]"
            >
              <span>
                {user
                  ? hasLifetimeAccess
                    ? 'ড্যাশবোর্ডে যাও'
                    : `বাকি ${toBn(remainingPromoLinks)}টি ফ্রি লিংক`
                  : 'লগইন করে ফ্রি নাও'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Hero Split */}
        <section className="grid grid-cols-1 items-center gap-8 pb-14 pt-4 lg:grid-cols-12 lg:gap-12 lg:pb-20 lg:pt-8">
          <div className="lg:col-span-6">
            <div className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#a52852]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>ফ্রি ডেমো · লাইফটাইম শেয়ার ৳{priceBn}</span>
            </div>

            <h1
              className="text-3xl leading-[1.22] text-[#2c1621] sm:text-5xl"
              style={{ fontFamily: 'var(--font-bangla-serif)', textWrap: 'balance' }}
            >
              প্রিয় মানুষকে এমন সারপ্রাইজ দাও, যা সে কোনোদিন ভুলবে না
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#644653] sm:text-lg">
              তোমাদের নাম আর ছবি দিয়ে সাজানো একটা ৩ডি জাদুঘর। দুইজন ক্যারেকটার তোমাদের নাম নিয়ে ঘুরে ঘুরে দেখবে প্রতিটি স্মৃতি, পড়বে মনের কথা, আর শেষে আসবে সিনেমার মতো প্রপোজ।
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onStartBuilder()}
                className="group inline-flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-full bg-[#cf4370] px-7 py-3.5 text-lg font-bold text-white shadow-[0_14px_32px_rgba(207,67,112,0.34)] transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#be3662]"
              >
                <span className="whitespace-nowrap">এখনই বানাও</span>
                <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onPreviewSample}
                className="inline-flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-full border-2 border-[#e7c7d2] bg-white px-6 py-3 text-base font-bold text-[#6e1f3e] transition-colors hover:bg-[#fff0f4]"
              >
                <Play className="h-4 w-4 fill-[#cf4370] text-[#cf4370]" aria-hidden="true" />
                <span className="whitespace-nowrap">আগে নমুনা দেখো</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-[26px] border border-[#ecd3dc] bg-white p-2.5 shadow-[0_20px_54px_rgba(44,22,33,0.1)]">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[18px] bg-[#6e1c3e]">
                <img
                  src={heroMain}
                  alt="৩ডি লাভ গ্যালারির নমুনা দৃশ্য"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-4 text-white">
                  <p className="text-xs text-rose-100">লাইভ ৩ডি প্রপোজাল গ্যালারি</p>
                  <p className="text-base font-semibold">
                    {state.boyName} ♥ {state.girlName}
                  </p>
                </div>
              </div>

              {sideThumbs.length > 0 && (
                <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                  {sideThumbs.map((p, idx) => (
                    <div key={p.id} className="aspect-[4/3] overflow-hidden rounded-xl bg-[#f3e1e8]">
                      <img
                        src={p.url}
                        alt={p.cap || `স্মৃতি ${idx + 2}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* What's Inside */}
        <section className="border-t border-[#eedad3] py-12">
          <h2
            className="text-center text-2xl text-[#2c1621] sm:text-3xl"
            style={{ fontFamily: 'var(--font-bangla-serif)' }}
          >
            ভেতরে যা যা থাকবে
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                emoji: '🧑‍🤝‍🧑',
                title: 'ক্যারেকটারে তোমাদের নাম',
                desc: 'ছেলে ও মেয়ে উভয়ের নামসহ ৩ডি ভ্রমণ ও প্রপোজ',
              },
              {
                emoji: '📸',
                title: 'ছবি দিয়ে সাজানো দেয়াল',
                desc: '১টা থেকে ১২টা ছবি ও নিজের লেখা ক্যাপশন',
              },
              {
                emoji: '✍️',
                title: 'মনের কথার প্লাক',
                desc: 'নিজের কথা অথবা তৈরি বাংলা টেমপ্লেট থেকে বেছে নাও',
              },
              {
                emoji: '❤️',
                title: 'মজার হ্যাঁ বা না উত্তর',
                desc: '৪ বার “না” চাপলে মজার অনুরোধ, “হ্যাঁ” চাপলে উৎসব',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-[#eedad3] bg-white p-5 text-center"
              >
                <div className="text-3xl" aria-hidden="true">
                  {item.emoji}
                </div>
                <h3 className="mt-3 text-base font-bold text-[#2c1621]">{item.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#6f4c5c]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Occasion Chips */}
        <section className="py-8 text-center">
          <h2
            className="text-2xl text-[#2c1621] sm:text-3xl"
            style={{ fontFamily: 'var(--font-bangla-serif)' }}
          >
            কখন দেবে?
          </h2>
          <p className="mt-2 text-sm text-[#6f4c5c]">যেকোনো একটি বেছে নিলেই লেখা ও প্রশ্ন তৈরি হয়ে যাবে</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {OCCASIONS.map((occ) => (
              <button
                key={occ.id}
                type="button"
                onClick={() => onStartBuilder(occ.id)}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border-2 border-[#f0cfdb] bg-white px-5 py-2 text-sm font-semibold text-[#5a2439] transition-colors hover:border-[#cf4370] hover:bg-[#fff0f5] sm:text-base"
              >
                <span aria-hidden="true">{occ.emoji}</span>
                <span>{occ.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Dark Museum Plaque Showcase */}
        <section className="mx-auto my-8 max-w-2xl rounded-[24px] border-[3px] border-[#3a383c] bg-[#17161a] px-7 py-8 text-center text-[#f2ece0] shadow-[0_18px_46px_rgba(23,22,26,0.2)] sm:px-10">
          <p
            className="text-xl leading-relaxed sm:text-2xl"
            style={{ fontFamily: 'var(--font-bangla-serif)' }}
          >
            &ldquo;ফুল দুই দিনে শুকিয়ে যায়, চকলেট এক দিনেই শেষ। এই জাদুঘরটা ও যতবার খুশি খুলে দেখতে পারবে—তোমাদের নাম, ছবি আর তোমার কথা সহ।&rdquo;
          </p>
          <p className="mt-3 text-sm text-[#d8c9c0]">
            কোনো অ্যাপ লাগবে না · শুধু লিংকে ক্লিক করলেই শুরু
          </p>
        </section>

        {/* How it works */}
        <section className="py-10">
          <h2
            className="text-center text-2xl text-[#2c1621] sm:text-3xl"
            style={{ fontFamily: 'var(--font-bangla-serif)' }}
          >
            মাত্র ২ মিনিটের কাজ
          </h2>
          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { step: '১', title: 'নাম, ছবি ও কথা দাও', desc: 'দুইজন ক্যারেকটারের নাম, ১–১২টি ছবি ও মনের কথা সাজাও।' },
              { step: '২', title: 'ফ্রিতে ৩ডি প্রিভিউ দেখো', desc: 'পেমেন্টের আগেই নিজে পুরো গ্যালারিটি ৩৬০° ঘুরে দেখে নাও।' },
              { step: '৩', title: '৳' + priceBn + ' দিয়ে সারাজীবন শেয়ার', desc: 'বিকাশ বা নগদে একবার পেমেন্ট করলেই আজীবন লিংক শেয়ার চালু!' },
            ].map((s) => (
              <div key={s.step} className="rounded-2xl border border-[#eedad3] bg-white p-5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#fdeaf0] text-base font-bold text-[#a52852]">
                  {s.step}
                </span>
                <h3 className="mt-3 text-base font-bold text-[#2c1621]">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#6f4c5c]">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Simple Pricing Plans */}
        <section className="py-8">
          <h2
            className="text-center text-2xl text-[#2c1621] sm:text-3xl"
            style={{ fontFamily: 'var(--font-bangla-serif)' }}
          >
            সহজ মূল্য পরিকল্পনা
          </h2>
          <div className="mx-auto mt-6 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#ebd4dc] bg-white p-6">
              <p className="text-xs font-bold text-[#6f4c5c]">ফ্রি ডেমো</p>
              <p className="mt-1 text-3xl font-bold text-[#2c1621] tabular-nums">৳০</p>
              <ul className="mt-4 space-y-2 text-sm text-[#5c3e4b]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#16a34a]" />
                  <span>নমুনা ৩ডি গ্যালারি ৩৬০° ঘুরে দেখো</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#16a34a]" />
                  <span>১২টি ছবি দিয়ে নিজের গিফট প্রিভিউ করো</span>
                </li>
              </ul>
              <button
                type="button"
                onClick={onPreviewSample}
                className="mt-5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full border border-[#e7c7d2] px-4 text-sm font-bold text-[#6e1f3e] hover:bg-[#fff0f4]"
              >
                ফ্রি ডেমো দেখো
              </button>
            </div>

            <div className="rounded-2xl border-2 border-[#cf4370] bg-white p-6 shadow-[0_12px_32px_rgba(207,67,112,0.12)]">
              <p className="text-xs font-bold text-[#a52852]">এককালীন · সারাজীবন অ্যাক্সেস</p>
              <p className="mt-1 text-3xl font-bold text-[#2c1621] tabular-nums">৳{priceBn}</p>
              <ul className="mt-4 space-y-2 text-sm text-[#5c3e4b]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#cf4370]" />
                  <span>আনলিমিটেড শেয়ারেবল গিফট লিংক তৈরি</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#cf4370]" />
                  <span>ভিউয়ার কোনো লগইন ছাড়াই লিংক খুলবে</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#cf4370]" />
                  <span>বিকাশ/নগদ যাচাইয়ে আজীবন চালু থাকবে</span>
                </li>
              </ul>
              <button
                type="button"
                onClick={() => onOpenAccount('access')}
                className="mt-5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full bg-[#cf4370] px-4 text-sm font-bold text-white hover:bg-[#be3662]"
              >
                {hasLifetimeAccess ? 'আপনার অ্যাক্সেস চালু আছে' : 'লাইফটাইম অ্যাক্সেস নাও'}
              </button>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-2xl py-8">
          <h2
            className="mb-5 text-center text-2xl text-[#2c1621] sm:text-3xl"
            style={{ fontFamily: 'var(--font-bangla-serif)' }}
          >
            যা জানতে চাইতে পারো
          </h2>
          <div className="divide-y divide-[#ebd5cd] rounded-2xl border border-[#ebd5cd] bg-white px-5">
            {FAQ_ITEMS.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-[#2c1621]">
                  <span>{item.q}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#8a6877] transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <p className="mt-2.5 text-sm leading-relaxed text-[#5c3e4b]">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      {/* Bottom Sticky CTA */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-[#ebd5cd] bg-[#fff5f2]/95 px-5 py-3 shadow-[0_-8px_22px_rgba(44,22,33,0.06)]">
        <div className="mx-auto flex max-w-xl items-center justify-center">
          <button
            type="button"
            onClick={() => onStartBuilder()}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#cf4370] px-7 py-3 text-base font-bold text-white transition-colors hover:bg-[#be3662]"
          >
            <span>ফ্রিতে বানিয়ে প্রিভিউ দেখো</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
