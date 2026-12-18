import * as THREE from 'three';

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  options?: { repeatX?: number; repeatY?: number; isColor?: boolean },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options?.isColor === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (options?.repeatX || options?.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createWoodFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  // Base warm oak tone
  ctx.fillStyle = '#d3b692';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#8a8a8a';
  rctx.fillRect(0, 0, size, size);

  const plankW = 64;
  const plankH = 256;
  const palette = ['#c9a982', '#d7ba96', '#bf9c74', '#dec4a2', '#cfb08a', '#c4a17b'];

  let idx = 0;
  for (let row = 0; row < size / plankH; row++) {
    for (let col = 0; col < size / plankW; col++) {
      const x = col * plankW;
      const offsetY = (col % 2) * (plankH * 0.5);
      const y = row * plankH - offsetY;

      for (let rep = 0; rep < 2; rep++) {
        const py = y + rep * size;
        if (py + plankH < 0 || py > size) continue;
        const base = palette[(idx + row * 3 + col * 5) % palette.length];
        ctx.fillStyle = base;
        ctx.fillRect(x + 1, py + 1, plankW - 2, plankH - 2);

        // Subtle plank roughness variation
        const rv = 115 + ((idx * 19 + col * 11) % 38);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x + 1, py + 1, plankW - 2, plankH - 2);

        // Wood grain streaks
        for (let g = 0; g < 16; g++) {
          const gx = x + 3 + ((g * 17 + col * 9) % (plankW - 6));
          ctx.strokeStyle = g % 2 === 0 ? 'rgba(115, 78, 42, 0.13)' : 'rgba(255, 240, 215, 0.14)';
          ctx.lineWidth = 1 + (g % 2);
          ctx.beginPath();
          ctx.moveTo(gx, py);
          ctx.bezierCurveTo(
            gx + Math.sin(g) * 4,
            py + plankH * 0.33,
            gx - Math.cos(g) * 4,
            py + plankH * 0.66,
            gx + Math.sin(g * 2) * 2,
            py + plankH,
          );
          ctx.stroke();
        }

        // Plank bevel seam
        ctx.strokeStyle = 'rgba(72, 46, 26, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 0.5, py + 0.5, plankW - 1, plankH - 1);

        rctx.strokeStyle = '#d8d8d8';
        rctx.lineWidth = 2;
        rctx.strokeRect(x + 0.5, py + 0.5, plankW - 1, plankH - 1);
      }
      idx++;
    }
  }

  return {
    map: finalizeTexture(colorCanvas, maxAniso, { repeatX: 5, repeatY: 6, isColor: true }),
    roughnessMap: finalizeTexture(roughCanvas, maxAniso, { repeatX: 5, repeatY: 6, isColor: false }),
  };
}

export function createPlasterWallTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f6f0e8';
  ctx.fillRect(0, 0, size, size);

  // Subtle Venetian plaster mottling
  for (let i = 0; i < 480; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const r = 10 + (i % 24);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(232, 220, 206, 0.14)' : 'rgba(255, 252, 248, 0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, maxAniso, { repeatX: 4, repeatY: 2, isColor: true });
}

export function createStonePathTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b9b2a7';
  ctx.fillRect(0, 0, size, size);

  const stoneColors = ['#ddd7cc', '#d4cec2', '#e2ddd4', '#cfc8bb'];
  const rows = 4;
  const cols = 3;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + off;
      const y = r * cellH;
      ctx.fillStyle = stoneColors[(r * 3 + c + 6) % stoneColors.length];
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 4, cellW - 8, cellH - 8, 8);
      ctx.fill();

      // Gentle edge highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, maxAniso, { repeatX: 1, repeatY: 5, isColor: true });
}

export function createGrassTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8db479';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = (i * 59 + 13) % size;
    const y = (i * 97 + 29) % size;
    const w = 2 + (i % 3);
    const h = 6 + (i % 8);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(112, 152, 92, 0.45)'
        : i % 3 === 1
          ? 'rgba(164, 198, 134, 0.4)'
          : 'rgba(130, 170, 108, 0.38)';
    ctx.fillRect(x, y, w, h);
  }

  return finalizeTexture(canvas, maxAniso, { repeatX: 28, repeatY: 28, isColor: true });
}

export function createCarpetTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich rose-burgundy velvet runner with gold trim borders
  ctx.fillStyle = '#8e2a4a';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle woven sheen
  for (let y = 0; y < 512; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(255, 195, 210, 0.06)' : 'rgba(40, 8, 18, 0.08)';
    ctx.fillRect(0, y, 256, 3);
  }

  // Gold side borders
  ctx.fillStyle = '#d4aa62';
  ctx.fillRect(14, 0, 6, 512);
  ctx.fillRect(236, 0, 6, 512);

  ctx.fillStyle = 'rgba(255, 232, 184, 0.55)';
  ctx.fillRect(26, 0, 2, 512);
  ctx.fillRect(228, 0, 2, 512);

  return finalizeTexture(canvas, maxAniso, { repeatX: 1, repeatY: 3, isColor: true });
}

export function createSignTexture(
  title: string,
  subtitle: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 240);
  grad.addColorStop(0, '#3e1e2e');
  grad.addColorStop(1, '#22101a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 240);

  // Double gold frame border
  ctx.strokeStyle = '#d7b069';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 996, 212);
  ctx.strokeStyle = 'rgba(215, 176, 105, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, 972, 188);

  // Title text
  ctx.fillStyle = '#fff5ee';
  ctx.font = '700 66px "Tiro Bangla", "Hind Siliguri", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((title || 'আমাদের গল্প').slice(0, 26), 512, subtitle ? 92 : 122);

  if (subtitle) {
    ctx.fillStyle = '#f2bfd0';
    ctx.font = '600 40px "Hind Siliguri", sans-serif';
    ctx.fillText(subtitle.slice(0, 36), 512, 166);
  }

  return finalizeTexture(canvas, maxAniso, { isColor: true });
}

export function createNameTagTexture(
  label: string,
  accentHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);

  const text = (label || '').trim().slice(0, 22);
  ctx.font = '700 54px "Hind Siliguri", sans-serif';
  const metrics = ctx.measureText(text);
  const pillW = Math.min(480, Math.max(180, metrics.width + 76));
  const pillH = 82;
  const x = (512 - pillW) / 2;
  const y = 20;

  // Soft shadow backdrop
  ctx.fillStyle = 'rgba(23, 12, 18, 0.35)';
  ctx.beginPath();
  ctx.roundRect(x, y + 8, pillW, pillH, 41);
  ctx.fill();

  // Warm dark glass plaque pill
  ctx.fillStyle = 'rgba(28, 16, 23, 0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, 41);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#fff6f8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, y + pillH / 2 + 2);

  return finalizeTexture(canvas, maxAniso, { isColor: true });
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(38, 22, 28, 0.42)');
  grad.addColorStop(0.55, 'rgba(38, 22, 28, 0.16)');
  grad.addColorStop(1, 'rgba(38, 22, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMedallionTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  const glow = ctx.createRadialGradient(cx, cy, 20, cx, cy, 240);
  glow.addColorStop(0, 'rgba(255, 205, 220, 0.72)');
  glow.addColorStop(0.65, 'rgba(224, 80, 122, 0.32)');
  glow.addColorStop(1, 'rgba(224, 80, 122, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fill();

  // Concentric delicate rings
  ctx.strokeStyle = '#ffd59a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 185, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 130, 170, 0.85)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 155, 0, Math.PI * 2);
  ctx.stroke();

  // Minimal heart emblem in the center
  ctx.fillStyle = 'rgba(255, 244, 247, 0.9)';
  ctx.beginPath();
  ctx.moveTo(cx, cy + 48);
  ctx.bezierCurveTo(cx - 80, cy + 4, cx - 64, cy - 66, cx, cy - 24);
  ctx.bezierCurveTo(cx + 64, cy - 66, cx + 80, cy + 4, cx, cy + 48);
  ctx.fill();

  return finalizeTexture(canvas, maxAniso, { isColor: true });
}

export function createPetalTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(32, 26, 4, 32, 32, 28);
  grad.addColorStop(0, '#ffd4e1');
  grad.addColorStop(0.7, '#ef6b93');
  grad.addColorStop(1, 'rgba(239, 107, 147, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(32, 32, 20, 26, 0.3, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const paragraphs = text.replace(/\r/g, '').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (lines.length < maxLines) lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

export function createDarkPlaqueTexture(
  receiverName: string,
  message: string,
  senderName: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 680;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#23161e');
  grad.addColorStop(0.5, '#191117');
  grad.addColorStop(1, '#26151f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle corner warmth glow
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.35, 420);
  glow.addColorStop(0, 'rgba(232, 130, 166, 0.14)');
  glow.addColorStop(1, 'rgba(232, 130, 166, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Double gold hairline border
  ctx.strokeStyle = '#d8b26e';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, w - 56, h - 56);
  ctx.strokeStyle = 'rgba(216, 178, 110, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, w - 84, h - 84);

  // Small emblem line
  ctx.fillStyle = '#e7b86f';
  ctx.font = '600 22px "Hind Siliguri", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦  মনের কথা  ✦', w / 2, 92);

  // Heading
  ctx.fillStyle = '#fff3f6';
  ctx.font = '700 48px "Tiro Bangla", "Hind Siliguri", serif';
  ctx.fillText(receiverName ? `${receiverName}-এর জন্য` : 'তোমার জন্য', w / 2, 152);

  // Divider
  ctx.strokeStyle = 'rgba(242, 175, 198, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 120, 194);
  ctx.lineTo(w / 2 + 120, 194);
  ctx.stroke();

  // Body text wrapped cleanly
  ctx.fillStyle = '#f3e1e8';
  ctx.font = '400 32px "Hind Siliguri", sans-serif';
  const bodyText =
    message?.trim() ||
    'তোমার সঙ্গে কাটানো প্রতিটি মুহূর্ত আমার জীবনের সবচেয়ে সুন্দর অধ্যায়। আজ শুধু বলতে চাই, সারাজীবন এভাবেই পাশে থেকো।';
  const lines = wrapLines(ctx, bodyText, w - 180, 7);
  const startY = 260;
  const lineH = 46;
  lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, startY + i * lineH);
  });

  // Signature
  ctx.fillStyle = '#f0b8ca';
  ctx.font = '600 30px "Tiro Bangla", "Hind Siliguri", serif';
  ctx.fillText(senderName ? `— ${senderName}` : '— ভালোবাসায়', w / 2, h - 86);

  return finalizeTexture(canvas, maxAniso, { isColor: true });
}

export function createProposalScreenTexture(
  title: string,
  question: string,
  names: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, 620);
  grad.addColorStop(0, '#5a1d39');
  grad.addColorStop(0.55, '#2b1120');
  grad.addColorStop(1, '#180c14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft gold rim border
  ctx.strokeStyle = 'rgba(242, 198, 128, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Subtle scattered sparkles
  ctx.fillStyle = 'rgba(255, 224, 236, 0.22)';
  for (let i = 0; i < 36; i++) {
    const sx = 60 + ((i * 197) % (w - 120));
    const sy = 50 + ((i * 131) % (h - 100));
    ctx.beginPath();
    ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  // Heart crest
  ctx.fillStyle = '#ff7ca8';
  ctx.font = '700 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♥', w / 2, 126);

  // Title
  ctx.fillStyle = '#ffd9e5';
  ctx.font = '600 30px "Hind Siliguri", sans-serif';
  ctx.fillText((title || 'আমাদের গল্প').slice(0, 32), w / 2, 200);

  // Question
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 54px "Tiro Bangla", "Hind Siliguri", serif';
  const qLines = wrapLines(ctx, question || 'আমাকে বিয়ে করবে?', w - 160, 2);
  qLines.forEach((line, idx) => {
    ctx.fillText(line, w / 2, 295 + idx * 68);
  });

  // Names footer
  ctx.fillStyle = '#f2c77d';
  ctx.font = '600 34px "Hind Siliguri", sans-serif';
  ctx.fillText(names || 'তুমি ও আমি', w / 2, h - 108);

  return finalizeTexture(canvas, maxAniso, { isColor: true });
}

