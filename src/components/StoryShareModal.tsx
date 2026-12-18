import { Download, Image as ImageIcon, Share2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GalleryPhoto } from '../types';

interface StoryShareModalProps {
  title: string;
  senderName: string;
  receiverName: string;
  question: string;
  yesMessage: string;
  featuredPhoto?: GalleryPhoto;
  onClose: () => void;
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.35);
  ctx.bezierCurveTo(cx - size * 0.9, cy - size * 0.15, cx - size * 0.65, cy - size * 0.9, cx, cy - size * 0.3);
  ctx.bezierCurveTo(cx + size * 0.65, cy - size * 0.9, cx + size * 0.9, cy - size * 0.15, cx, cy + size * 0.35);
  ctx.fill();
}

function wrapCenterText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  lines.forEach((line, idx) => {
    ctx.fillText(line, cx, startY + idx * lineHeight);
  });
}

export function StoryShareModal({
  title,
  senderName,
  receiverName,
  question,
  yesMessage,
  featuredPhoto,
  onClose,
}: StoryShareModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [withPhoto, setWithPhoto] = useState(Boolean(featuredPhoto));
  const [dataUrl, setDataUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const renderCard = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    const w = 1080;
    const h = 1920;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Wait briefly for webfonts if available
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }

    // Plum-to-rose dark evening gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#3a1526');
    bg.addColorStop(0.45, '#6b2342');
    bg.addColorStop(1, '#1a1418');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft pink radial glow
    const glow = ctx.createRadialGradient(w / 2, h * 0.42, 40, w / 2, h * 0.42, 620);
    glow.addColorStop(0, 'rgba(255, 138, 178, 0.28)');
    glow.addColorStop(1, 'rgba(255, 138, 178, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // 46 scattered translucent hearts
    for (let i = 0; i < 46; i++) {
      const hx = ((i * 239 + 47) % (w - 80)) + 40;
      const hy = ((i * 383 + 91) % (h - 120)) + 60;
      const hs = 14 + (i % 5) * 9;
      ctx.fillStyle = `rgba(255, 198, 218, ${0.06 + (i % 4) * 0.035})`;
      drawHeart(ctx, hx, hy, hs);
    }

    // Gold border frame
    ctx.strokeStyle = 'rgba(244, 198, 128, 0.42)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, w - 96, h - 96);

    // Header badge
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f9d5a0';
    ctx.font = '600 38px "Hind Siliguri", sans-serif';
    ctx.fillText(`♥   ${title || 'আমাদের গল্প'}   ♥`, w / 2, 190);

    // Names display
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 76px "Tiro Bangla", "Hind Siliguri", serif';
    ctx.fillText(`${receiverName} ❤️ ${senderName}`, w / 2, 310);

    // Optional tilted Polaroid photo
    let textTopY = 660;
    if (withPhoto && featuredPhoto?.url) {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('load failed'));
          img.src = featuredPhoto.url;
        });

        ctx.save();
        ctx.translate(w / 2, 740);
        ctx.rotate(-0.045);

        // Soft Polaroid drop shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.beginPath();
        ctx.roundRect(-340, -340, 680, 740, 22);
        ctx.fill();

        // Polaroid cream card
        ctx.fillStyle = '#fff9f5';
        ctx.beginPath();
        ctx.roundRect(-350, -352, 700, 748, 18);
        ctx.fill();

        // Photo cover crop
        const boxW = 628;
        const boxH = 540;
        const bx = -314;
        const by = -316;
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const imgAspect = iw / ih;
        const boxAspect = boxW / boxH;
        let sx = 0;
        let sy = 0;
        let sw = iw;
        let sh = ih;
        if (imgAspect > boxAspect) {
          sw = ih * boxAspect;
          sx = (iw - sw) / 2;
        } else {
          sh = iw / boxAspect;
          sy = (ih - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, bx, by, boxW, boxH);

        // Caption underneath Polaroid
        if (featuredPhoto.cap) {
          ctx.fillStyle = '#5a2b40';
          ctx.font = '600 32px "Hind Siliguri", sans-serif';
          ctx.fillText(featuredPhoto.cap.slice(0, 34), 0, 304);
        }

        ctx.restore();
        textTopY = 1280;
      } catch {
        textTopY = 660;
      }
    } else {
      // Decorative heart centerpiece without photo
      ctx.fillStyle = 'rgba(255, 130, 174, 0.25)';
      drawHeart(ctx, w / 2, 680, 170);
      ctx.fillStyle = '#ff7ca8';
      drawHeart(ctx, w / 2, 680, 120);
      textTopY = 920;
    }

    // Headline "আমি হ্যাঁ বলেছি ❤️"
    ctx.fillStyle = '#ffd6e4';
    ctx.font = '700 84px "Tiro Bangla", "Hind Siliguri", serif';
    ctx.fillText('আমি হ্যাঁ বলেছি ❤️', w / 2, textTopY);

    // Subtitle / yes message
    ctx.fillStyle = '#fff5f8';
    ctx.font = '500 42px "Hind Siliguri", sans-serif';
    wrapCenterText(
      ctx,
      yesMessage || 'ভালোবাসি, সারাজীবন!',
      w / 2,
      textTopY + 110,
      w - 180,
      62,
      2,
    );

    // Question echo
    ctx.fillStyle = 'rgba(247, 214, 165, 0.9)';
    ctx.font = '400 34px "Hind Siliguri", sans-serif';
    wrapCenterText(
      ctx,
      `“${question || 'আমাকে বিয়ে করবে?'}”`,
      w / 2,
      textTopY + 250,
      w - 180,
      50,
      2,
    );

    // Footer CTA pill
    const pillW = 540;
    const pillH = 88;
    const pillX = (w - pillW) / 2;
    const pillY = h - 220;
    ctx.fillStyle = 'rgba(207, 67, 112, 0.92)';
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 44);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px "Hind Siliguri", sans-serif';
    ctx.fillText('আমাদের মনের জাদুঘর  💍', w / 2, pillY + pillH / 2 + 2);

    ctx.fillStyle = 'rgba(255, 224, 236, 0.78)';
    ctx.font = '500 26px "Hind Siliguri", sans-serif';
    ctx.fillText('amader-golpo-bd.netlify.app', w / 2, h - 98);

    setDataUrl(canvas.toDataURL('image/jpeg', 0.92));
    setBusy(false);
  }, [featuredPhoto, question, receiverName, senderName, title, withPhoto, yesMessage]);

  useEffect(() => {
    void renderCard();
  }, [renderCard]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'moner-jadughor-story.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const file = new File([blob], 'moner-jadughor-story.jpg', { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: title || 'আমাদের গল্প',
              text: `${receiverName} ও ${senderName}-এর ভালোবাসার গল্প ❤️ — https://amader-golpo-bd.netlify.app/`,
            });
            return;
          } catch {
            // fallback to download
          }
        }
        handleDownload();
      },
      'image/jpeg',
      0.92,
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140a10]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="স্টোরি শেয়ার কার্ড"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-md flex-col items-center rounded-3xl border border-[#f0cbd7]/40 bg-[#24131c] p-5 text-white shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="absolute right-4 top-4 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-rose-100 hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>

        <h3
          className="text-xl font-bold text-[#ffdce7]"
          style={{ fontFamily: 'var(--font-bangla-serif)' }}
        >
          স্টোরি শেয়ার কার্ড
        </h3>
        <p className="mt-1 text-xs text-rose-200/80">ফেসবুক বা ইনস্টাগ্রাম স্টোরির জন্য (১০৮০×১৯২০)</p>

        {featuredPhoto && (
          <div className="mt-3 inline-flex rounded-full border border-white/15 bg-black/25 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setWithPhoto(true)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-colors ${
                withPhoto ? 'bg-[#cf4370] text-white' : 'text-rose-200 hover:text-white'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>ছবিসহ</span>
            </button>
            <button
              type="button"
              onClick={() => setWithPhoto(false)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 transition-colors ${
                !withPhoto ? 'bg-[#cf4370] text-white' : 'text-rose-200 hover:text-white'
              }`}
            >
              ছবি ছাড়া
            </button>
          </div>
        )}

        <div className="mt-4 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black/30">
          <canvas ref={canvasRef} className="max-h-[54vh] w-auto object-contain" />
        </div>

        <div className="mt-4 flex w-full items-center gap-2.5">
          <button
            type="button"
            disabled={busy || !dataUrl}
            onClick={() => void handleNativeShare()}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#cf4370] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#b52c59] disabled:opacity-60"
          >
            <Share2 className="h-4 w-4" />
            <span>শেয়ার করো</span>
          </button>
          <button
            type="button"
            disabled={busy || !dataUrl}
            onClick={handleDownload}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>ডাউনলোড করো</span>
          </button>
        </div>
      </div>
    </div>
  );
}
