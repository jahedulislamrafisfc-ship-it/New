import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, 'data');
const PHOTOS_DIR = path.join(DATA_DIR, 'photos');
const GIFTS_DIR = path.join(DATA_DIR, 'gifts');
const STATE_FILE = path.join(DATA_DIR, 'gallery.json');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');

fs.mkdirSync(PHOTOS_DIR, { recursive: true });
fs.mkdirSync(GIFTS_DIR, { recursive: true });

interface StoredPhoto {
  id: string;
  cap: string;
  url: string;
  ext?: string;
  isDefault?: boolean;
}

interface StoredState {
  title: string;
  names: string;
  boyName: string;
  girlName: string;
  proposer: 'boy' | 'girl';
  message: string;
  question: string;
  yes: string;
  photos: StoredPhoto[];
}

interface StoredAuth {
  salt: string;
  hash: string;
}

const DEFAULT_PHOTOS: StoredPhoto[] = [
  {
    id: 'default-1',
    cap: 'আমাদের প্রথম দেখা — এক কাপ কফি আর অফুরন্ত গল্প',
    url: '/src/assets/images/memory_first_meeting_1797622035521.jpg',
    isDefault: true,
  },
  {
    id: 'default-2',
    cap: 'সূর্যাস্তের নরম আলোয় হাত ধরে হাঁটা সেই বিকেল',
    url: '/src/assets/images/memory_sunset_walk_1797622036147.jpg',
    isDefault: true,
  },
  {
    id: 'default-3',
    cap: 'এক ছাতার নিচে বৃষ্টির সন্ধ্যায় শহর ঘোরা',
    url: '/src/assets/images/memory_rainy_evening_1797622034230.jpg',
    isDefault: true,
  },
  {
    id: 'default-4',
    cap: 'তারার নিচে বসে সারাজীবন পাশে থাকার প্রতিশ্রুতি',
    url: '/src/assets/images/memory_starlight_promise_1797622037243.jpg',
    isDefault: true,
  },
];

const DEFAULT_STATE: StoredState = {
  title: 'আমাদের গল্প',
  names: 'রাফি ও তানহা',
  boyName: 'রাফি',
  girlName: 'তানহা',
  proposer: 'boy',
  message:
    'তোমার সাথে কাটানো প্রতিটি মুহূর্ত আমার জীবনের সবচেয়ে সুন্দর অধ্যায়। আজ শুধু একটা কথাই বলতে চাই—তুমি কি আমার হাত ধরে সারাজীবন হাঁটবে?',
  question: 'আমাকে বিয়ে করবে?',
  yes: 'ভালোবাসি, সারাজীবন! ❤️',
  photos: DEFAULT_PHOTOS,
};

function readState(): StoredState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as Partial<StoredState>;
      return {
        title: typeof parsed.title === 'string' ? parsed.title : DEFAULT_STATE.title,
        names: typeof parsed.names === 'string' ? parsed.names : DEFAULT_STATE.names,
        boyName: typeof parsed.boyName === 'string' ? parsed.boyName : DEFAULT_STATE.boyName,
        girlName: typeof parsed.girlName === 'string' ? parsed.girlName : DEFAULT_STATE.girlName,
        proposer: parsed.proposer === 'girl' ? 'girl' : 'boy',
        message: typeof parsed.message === 'string' ? parsed.message : DEFAULT_STATE.message,
        question: typeof parsed.question === 'string' ? parsed.question : DEFAULT_STATE.question,
        yes: typeof parsed.yes === 'string' ? parsed.yes : DEFAULT_STATE.yes,
        photos: Array.isArray(parsed.photos) ? parsed.photos : [...DEFAULT_PHOTOS],
      };
    }
  } catch {
    // Fallback to default state if corrupted
  }
  return {
    ...DEFAULT_STATE,
    photos: DEFAULT_PHOTOS.map((p) => ({ ...p })),
  };
}

function writeState(state: StoredState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmp, STATE_FILE);
}

// ===== Password & Session Management =====
const ENV_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const sessions = new Map<string, number>();

function readLocalAuth(): StoredAuth | null {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')) as StoredAuth;
      if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return parsed;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function saveLocalAuth(password: string): void {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(AUTH_FILE, JSON.stringify({ salt, hash }, null, 2), 'utf-8');
}

function getAuthMeta(): { authMode: 'env' | 'local'; hasPassword: boolean } {
  if (ENV_PASSWORD.length > 0) {
    return { authMode: 'env', hasPassword: true };
  }
  return { authMode: 'local', hasPassword: readLocalAuth() !== null };
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPassword(candidate: string): boolean {
  if (typeof candidate !== 'string' || candidate.length === 0) return false;
  if (ENV_PASSWORD.length > 0) {
    const hashA = crypto.createHash('sha256').update(candidate).digest('hex');
    const hashB = crypto.createHash('sha256').update(ENV_PASSWORD).digest('hex');
    return safeEqualHex(hashA, hashB);
  }
  const local = readLocalAuth();
  if (!local) return false;
  const computed = crypto.scryptSync(candidate, local.salt, 64).toString('hex');
  return safeEqualHex(computed, local.hash);
}

function issueSession(): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function extractToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const headerToken = req.headers['x-admin-token'];
  if (typeof headerToken === 'string') return headerToken.trim();
  return '';
}

function isTokenValid(token: string): boolean {
  if (!token) return false;
  const exp = sessions.get(token);
  if (!exp) return false;
  if (Date.now() > exp) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'auth', message: 'অননুমোদিত অ্যাক্সেস। অনুগ্রহ করে আবার লগইন করুন।' });
    return;
  }
  next();
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;
const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const EXT_MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function sanitizePublicPhotos(photos: StoredPhoto[]) {
  return photos.map((p) => ({
    id: p.id,
    cap: p.cap,
    url: p.url,
    isDefault: Boolean(p.isDefault),
  }));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Public gallery configuration
  app.get('/api/config', (_req, res) => {
    const st = readState();
    const meta = getAuthMeta();
    res.json({
      title: st.title,
      names: st.names,
      boyName: st.boyName,
      girlName: st.girlName,
      proposer: st.proposer,
      message: st.message,
      question: st.question,
      yes: st.yes,
      photos: sanitizePublicPhotos(st.photos),
      ...meta,
    });
  });

  // Serve uploaded gallery & gift photos safely
  app.get('/api/photos/:id', (req, res) => {
    const { id } = req.params;
    if (!SAFE_ID_REGEX.test(id)) {
      res.status(400).json({ error: 'invalid_id' });
      return;
    }

    const candidates = Object.keys(EXT_MIME_MAP);
    for (const ext of candidates) {
      const filePath = path.resolve(PHOTOS_DIR, `${id}${ext}`);
      if (filePath.startsWith(PHOTOS_DIR + path.sep) && fs.existsSync(filePath)) {
        res.setHeader('Content-Type', EXT_MIME_MAP[ext] || 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.sendFile(filePath);
        return;
      }
    }
    res.status(404).json({ error: 'not_found' });
  });

  // Public Gift Photo Upload (for step-by-step gift builder)
  app.post('/api/gifts/upload-photo', (req, res) => {
    const mime = typeof req.body?.mime === 'string' ? req.body.mime.toLowerCase() : 'image/jpeg';
    const ext = MIME_EXT_MAP[mime];
    if (!ext) {
      res.status(400).json({ error: 'invalid_mime', message: 'শুধু JPEG, PNG অথবা WebP ছবি আপলোড করা যাবে।' });
      return;
    }

    const base64Data = typeof req.body?.data === 'string' ? req.body.data : '';
    if (!base64Data) {
      res.status(400).json({ error: 'missing_data', message: 'ছবির ডেটা পাওয়া যায়নি।' });
      return;
    }

    let buffer: Buffer;
    try {
      buffer = Buffer.from(base64Data, 'base64');
    } catch {
      res.status(400).json({ error: 'bad_data' });
      return;
    }

    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: 'too_large', message: 'ছবির সাইজ ৫ এমবি-এর কম হতে হবে।' });
      return;
    }

    const id = `gp_${crypto.randomBytes(10).toString('hex')}`;
    const filePath = path.resolve(PHOTOS_DIR, `${id}${ext}`);
    fs.writeFileSync(filePath, buffer);
    res.json({ ok: true, photo: { id, cap: '', url: `/api/photos/${id}`, isDefault: false } });
  });

  // Create a unique shareable gift
  app.post('/api/gifts', (req, res) => {
    const body = req.body || {};
    const boyName = typeof body.boyName === 'string' ? body.boyName.trim().slice(0, 40) : '';
    const girlName = typeof body.girlName === 'string' ? body.girlName.trim().slice(0, 40) : '';
    const proposer: 'boy' | 'girl' = body.proposer === 'girl' ? 'girl' : 'boy';
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : 'আমাদের গল্প';
    const names =
      boyName && girlName ? `${boyName} ও ${girlName}` : boyName || girlName || 'তুমি ও আমি';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 600) : '';
    const question =
      typeof body.question === 'string' && body.question.trim()
        ? body.question.trim().slice(0, 160)
        : 'আমাকে বিয়ে করবে?';
    const yes =
      typeof body.yes === 'string' && body.yes.trim()
        ? body.yes.trim().slice(0, 200)
        : 'ভালোবাসি, সারাজীবন! ❤️';

    const incomingPhotos: unknown[] = Array.isArray(body.photos) ? body.photos.slice(0, 12) : [];
    const safePhotos: StoredPhoto[] = [];
    for (const item of incomingPhotos) {
      if (!item || typeof item !== 'object') continue;
      const p = item as { id?: unknown; cap?: unknown; url?: unknown; isDefault?: unknown };
      if (typeof p.id !== 'string' || !SAFE_ID_REGEX.test(p.id)) continue;
      if (p.isDefault && typeof p.url === 'string' && p.url.startsWith('/src/assets/images/')) {
        safePhotos.push({
          id: p.id,
          cap: typeof p.cap === 'string' ? p.cap.slice(0, 120) : '',
          url: p.url,
          isDefault: true,
        });
      } else {
        // Verify uploaded photo exists inside PHOTOS_DIR
        const hasFile = Object.keys(EXT_MIME_MAP).some((ext) =>
          fs.existsSync(path.resolve(PHOTOS_DIR, `${p.id}${ext}`)),
        );
        if (hasFile) {
          safePhotos.push({
            id: p.id,
            cap: typeof p.cap === 'string' ? p.cap.slice(0, 120) : '',
            url: `/api/photos/${p.id}`,
            isDefault: false,
          });
        }
      }
    }

    const finalPhotos = safePhotos.length > 0 ? safePhotos : DEFAULT_PHOTOS.map((p) => ({ ...p }));
    const slug = crypto.randomBytes(6).toString('base64url').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 10) ||
      `gift${Date.now().toString(36)}`;

    const giftData: StoredState & { slug: string; createdAt: string } = {
      slug,
      title,
      names,
      boyName: boyName || 'তুমি',
      girlName: girlName || 'আমি',
      proposer,
      message,
      question,
      yes,
      photos: finalPhotos,
      createdAt: new Date().toISOString(),
    };

    const giftPath = path.resolve(GIFTS_DIR, `${slug}.json`);
    if (!giftPath.startsWith(GIFTS_DIR + path.sep)) {
      res.status(400).json({ error: 'invalid_slug' });
      return;
    }
    fs.writeFileSync(giftPath, JSON.stringify(giftData, null, 2), 'utf-8');

    res.json({
      ok: true,
      slug,
      sharePath: `/?gift=${slug}`,
      gift: {
        ...giftData,
        photos: sanitizePublicPhotos(giftData.photos),
      },
    });
  });

  // Load a specific shared gift by slug
  app.get('/api/gifts/:slug', (req, res) => {
    const { slug } = req.params;
    if (!/^[a-zA-Z0-9_-]{6,32}$/.test(slug)) {
      res.status(400).json({ error: 'invalid_slug', message: 'লিংকটি সঠিক নয়।' });
      return;
    }
    const giftPath = path.resolve(GIFTS_DIR, `${slug}.json`);
    if (!giftPath.startsWith(GIFTS_DIR + path.sep) || !fs.existsSync(giftPath)) {
      res.status(404).json({ error: 'not_found', message: 'এই গিফটটি খুঁজে পাওয়া যায়নি।' });
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(giftPath, 'utf-8')) as StoredState & { slug: string };
      res.json({
        slug: parsed.slug,
        title: parsed.title,
        names: parsed.names,
        boyName: parsed.boyName,
        girlName: parsed.girlName,
        proposer: parsed.proposer === 'girl' ? 'girl' : 'boy',
        message: parsed.message || '',
        question: parsed.question,
        yes: parsed.yes,
        photos: sanitizePublicPhotos(parsed.photos || []),
      });
    } catch {
      res.status(500).json({ error: 'read_error', message: 'গিফটটি লোড করা যায়নি।' });
    }
  });

  // Auth status
  app.get('/api/auth/status', (req, res) => {
    const meta = getAuthMeta();
    const authenticated = isTokenValid(extractToken(req));
    res.json({ ...meta, authenticated });
  });

  // First-time local password setup (only if no env password & no local hash exists)
  app.post('/api/auth/setup', (req, res) => {
    const meta = getAuthMeta();
    if (meta.authMode === 'env' || meta.hasPassword) {
      res.status(409).json({ error: 'already_configured', message: 'পাসওয়ার্ড ইতিমধ্যেই সেট করা আছে।' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'weak_password', message: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
      return;
    }
    saveLocalAuth(password);
    const token = issueSession();
    res.json({ ok: true, token, authMode: 'local', hasPassword: true });
  });

  // Login
  app.post('/api/auth/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!verifyPassword(password)) {
      res.status(401).json({ error: 'auth', message: 'পাসওয়ার্ড ভুল হয়েছে। আবার চেষ্টা করুন।' });
      return;
    }
    const token = issueSession();
    res.json({ ok: true, token });
  });

  // Logout
  app.post('/api/auth/logout', (req, res) => {
    const token = extractToken(req);
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  // Upload photo (protected)
  app.post('/api/upload', requireAuth, (req, res) => {
    const mime = typeof req.body?.mime === 'string' ? req.body.mime.toLowerCase() : 'image/jpeg';
    const ext = MIME_EXT_MAP[mime];
    if (!ext) {
      res.status(400).json({ error: 'invalid_mime', message: 'শুধু JPEG, PNG অথবা WebP ছবি আপলোড করা যাবে।' });
      return;
    }

    const base64Data = typeof req.body?.data === 'string' ? req.body.data : '';
    if (!base64Data) {
      res.status(400).json({ error: 'missing_data', message: 'ছবির ডেটা পাওয়া যায়নি।' });
      return;
    }

    let buffer: Buffer;
    try {
      buffer = Buffer.from(base64Data, 'base64');
    } catch {
      res.status(400).json({ error: 'bad_data' });
      return;
    }

    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: 'too_large', message: 'ছবির সাইজ ৫ এমবি-এর কম হতে হবে।' });
      return;
    }

    const id = `ph_${crypto.randomBytes(10).toString('hex')}`;
    const filePath = path.resolve(PHOTOS_DIR, `${id}${ext}`);
    fs.writeFileSync(filePath, buffer);

    const st = readState();
    const rawCap = typeof req.body?.cap === 'string' ? req.body.cap.trim().slice(0, 120) : '';
    const newPhoto: StoredPhoto = {
      id,
      cap: rawCap,
      url: `/api/photos/${id}`,
      ext,
      isDefault: false,
    };
    st.photos.push(newPhoto);
    writeState(st);

    res.json({ ok: true, photo: sanitizePublicPhotos([newPhoto])[0] });
  });

  // Delete photo (protected)
  app.post('/api/delete', requireAuth, (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id : '';
    if (!SAFE_ID_REGEX.test(id)) {
      res.status(400).json({ error: 'invalid_id' });
      return;
    }

    const st = readState();
    const target = st.photos.find((p) => p.id === id);
    if (target && !target.isDefault) {
      const ext = target.ext && EXT_MIME_MAP[target.ext] ? target.ext : '.jpg';
      const filePath = path.resolve(PHOTOS_DIR, `${id}${ext}`);
      if (filePath.startsWith(PHOTOS_DIR + path.sep) && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // ignore unlink error
        }
      }
    }

    st.photos = st.photos.filter((p) => p.id !== id);
    writeState(st);

    res.json({ ok: true, photos: sanitizePublicPhotos(st.photos) });
  });

  // Save config & photo ordering/captions (protected)
  app.post('/api/save', requireAuth, (req, res) => {
    const st = readState();
    const cfg = req.body?.config || {};

    (['title', 'names', 'boyName', 'girlName', 'message', 'question', 'yes'] as const).forEach((key) => {
      if (typeof cfg[key] === 'string') {
        const limit = key === 'message' ? 600 : key === 'boyName' || key === 'girlName' ? 40 : 200;
        const cleaned = cfg[key].trim().slice(0, limit);
        if (cleaned.length > 0 || key === 'names' || key === 'message') {
          st[key] = cleaned;
        }
      }
    });
    if (cfg.proposer === 'girl' || cfg.proposer === 'boy') {
      st.proposer = cfg.proposer;
    }

    if (Array.isArray(req.body?.photos)) {
      const byId = new Map(st.photos.map((p) => [p.id, p]));
      const nextPhotos: StoredPhoto[] = [];
      for (const incoming of req.body.photos) {
        if (incoming && typeof incoming.id === 'string' && byId.has(incoming.id)) {
          const existing = byId.get(incoming.id)!;
          nextPhotos.push({
            ...existing,
            cap: typeof incoming.cap === 'string' ? incoming.cap.slice(0, 120) : existing.cap,
          });
          byId.delete(incoming.id);
        }
      }
      st.photos = nextPhotos;
    }

    writeState(st);
    res.json({
      ok: true,
      state: {
        title: st.title,
        names: st.names,
        boyName: st.boyName,
        girlName: st.girlName,
        proposer: st.proposer,
        message: st.message,
        question: st.question,
        yes: st.yes,
        photos: sanitizePublicPhotos(st.photos),
      },
    });
  });

  // Restore curated sample paintings (protected)
  app.post('/api/restore-defaults', requireAuth, (_req, res) => {
    const st = readState();
    const existingIds = new Set(st.photos.map((p) => p.id));
    for (const def of DEFAULT_PHOTOS) {
      if (!existingIds.has(def.id)) {
        st.photos.push({ ...def });
      }
    }
    writeState(st);
    res.json({ ok: true, photos: sanitizePublicPhotos(st.photos) });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Amader Golpo server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
