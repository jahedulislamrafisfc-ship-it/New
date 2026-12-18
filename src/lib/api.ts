import type { GalleryConfig, GalleryPhoto, GalleryState } from '../types';
import { DEFAULT_SAMPLE_PHOTOS, MESSAGE_TEMPLATES } from './templates';

const DEFAULT_FALLBACK_STATE: GalleryState = {
  title: 'আমাদের গল্প',
  names: 'রাফি ও তানহা',
  boyName: 'রাফি',
  girlName: 'তানহা',
  proposer: 'boy',
  message: MESSAGE_TEMPLATES[0].message,
  question: MESSAGE_TEMPLATES[0].question,
  yes: MESSAGE_TEMPLATES[0].yes,
  photos: DEFAULT_SAMPLE_PHOTOS,
};

const TOKEN_KEY = 'amader_golpo_admin_token';

export function getStoredToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token: string): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

function authHeaders(): Record<string, string> {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchGalleryConfig(): Promise<GalleryState> {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) return DEFAULT_FALLBACK_STATE;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return DEFAULT_FALLBACK_STATE;
    return (await res.json()) as GalleryState;
  } catch {
    return DEFAULT_FALLBACK_STATE;
  }
}

export async function checkAuthStatus(): Promise<{
  authMode: 'env' | 'local';
  hasPassword: boolean;
  authenticated: boolean;
}> {
  const res = await fetch('/api/auth/status', { headers: authHeaders() });
  if (!res.ok) throw new Error('স্ট্যাটাস যাচাই করা যায়নি।');
  return res.json();
}

export async function setupAdminPassword(password: string): Promise<{ token: string }> {
  const res = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'পাসওয়ার্ড সেট করা যায়নি।');
  setStoredToken(data.token);
  return { token: data.token };
}

export async function loginAdmin(password: string): Promise<{ token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'পাসওয়ার্ড ভুল হয়েছে।');
  setStoredToken(data.token);
  return { token: data.token };
}

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() });
  } catch {
    // ignore network error on logout
  }
  setStoredToken('');
}

export async function uploadGalleryPhoto(file: File): Promise<GalleryPhoto> {
  const compressed = await shrinkImage(file);
  if (!compressed) throw new Error('ছবিটি প্রসেস করা যায়নি।');
  const base64 = await blobToBase64(compressed);

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({
      name: file.name,
      mime: 'image/jpeg',
      data: base64,
    }),
  });
  const data = await res.json();
  if (res.status === 401) throw new AuthExpiredError();
  if (!res.ok) throw new Error(data.message || 'ছবি আপলোড করা যায়নি।');
  return data.photo as GalleryPhoto;
}

export async function deleteGalleryPhoto(id: string): Promise<GalleryPhoto[]> {
  const res = await fetch('/api/delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ id }),
  });
  const data = await res.json();
  if (res.status === 401) throw new AuthExpiredError();
  if (!res.ok) throw new Error(data.message || 'ছবি মুছে ফেলা যায়নি।');
  return data.photos as GalleryPhoto[];
}

export async function saveGalleryState(
  config: GalleryConfig,
  photos: Array<{ id: string; cap: string }>,
): Promise<GalleryState> {
  const res = await fetch('/api/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ config, photos }),
  });
  const data = await res.json();
  if (res.status === 401) throw new AuthExpiredError();
  if (!res.ok) throw new Error(data.message || 'তথ্য সংরক্ষণ করা যায়নি।');
  return {
    ...data.state,
    authMode: 'local',
    hasPassword: true,
  } as GalleryState;
}

export async function restoreDefaultPhotos(): Promise<GalleryPhoto[]> {
  const res = await fetch('/api/restore-defaults', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
  });
  const data = await res.json();
  if (res.status === 401) throw new AuthExpiredError();
  if (!res.ok) throw new Error(data.message || 'নমুনা ছবি ফিরিয়ে আনা যায়নি।');
  return data.photos as GalleryPhoto[];
}

export async function uploadGiftPhoto(file: File | Blob): Promise<GalleryPhoto> {
  const f = file instanceof File ? file : new File([file], 'photo.jpg', { type: file.type || 'image/jpeg' });
  const compressed = await shrinkImage(f);
  if (!compressed) throw new Error('ছবিটি প্রসেস করা যায়নি।');
  const base64 = await blobToBase64(compressed);

  try {
    const res = await fetch('/api/gifts/upload-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mime: 'image/jpeg', data: base64 }),
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      if (data?.photo) return data.photo as GalleryPhoto;
    }
  } catch {
    // Fall through to client-side compressed Data URL on static hosting (e.g., Netlify)
  }

  // Static host (Netlify) fallback: tightly compress so up to 12 photos fit inside a single Firestore gift doc
  let compact = await shrinkImage(f, 720, 0.68);
  if (!compact) throw new Error('ছবিটি প্রসেস করা যায়নি।');
  let compactBase64 = await blobToBase64(compact);
  if (compactBase64.length > 95000) {
    const smaller = await shrinkImage(f, 560, 0.56);
    if (smaller) {
      compact = smaller;
      compactBase64 = await blobToBase64(smaller);
    }
  }
  const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    cap: '',
    url: `data:image/jpeg;base64,${compactBase64}`,
  };
}

export async function createShareableGift(payload: {
  title: string;
  boyName: string;
  girlName: string;
  proposer: 'boy' | 'girl';
  message: string;
  question: string;
  yes: string;
  photos: GalleryPhoto[];
}): Promise<{ slug: string; sharePath: string; gift: GalleryState }> {
  const res = await fetch('/api/gifts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'শেয়ার লিংক তৈরি করা যায়নি।');
  return data as { slug: string; sharePath: string; gift: GalleryState };
}

export async function fetchGiftBySlug(slug: string): Promise<GalleryState> {
  const res = await fetch(`/api/gifts/${encodeURIComponent(slug)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'এই গিফটটি খুঁজে পাওয়া যায়নি।');
  return data as GalleryState;
}

export class AuthExpiredError extends Error {
  constructor() {
    super('সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।');
    this.name = 'AuthExpiredError';
  }
}

export function shrinkImage(file: File, maxDim = 1400, quality = 0.84): Promise<Blob | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            resolve(blob);
          },
          'image/jpeg',
          quality,
        );
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('ফাইল পড়তে সমস্যা হয়েছে।'));
    reader.readAsDataURL(blob);
  });
}
