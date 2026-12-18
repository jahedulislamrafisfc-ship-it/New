import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  ImagePlus,
  KeyRound,
  LogOut,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GalleryPhoto, GalleryState } from '../types';
import {
  AuthExpiredError,
  checkAuthStatus,
  deleteGalleryPhoto,
  loginAdmin,
  logoutAdmin,
  restoreDefaultPhotos,
  saveGalleryState,
  setupAdminPassword,
  uploadGalleryPhoto,
} from '../lib/api';

interface AdminPanelProps {
  initialState: GalleryState;
  onStateChange: (next: GalleryState) => void;
  onPreview: () => void;
}

export function AdminPanel({ initialState, onStateChange, onPreview }: AdminPanelProps) {
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'env' | 'local'>(initialState.authMode ?? 'local');
  const [hasPassword, setHasPassword] = useState(Boolean(initialState.hasPassword));
  const [authenticated, setAuthenticated] = useState(false);

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmInput, setConfirmInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Editable draft fields
  const [title, setTitle] = useState(initialState.title);
  const [names, setNames] = useState(initialState.names);
  const [boyName, setBoyName] = useState(initialState.boyName || 'রাফি');
  const [girlName, setGirlName] = useState(initialState.girlName || 'তানহা');
  const [proposer, setProposer] = useState<'boy' | 'girl'>(initialState.proposer || 'boy');
  const [message, setMessage] = useState(initialState.message || '');
  const [question, setQuestion] = useState(initialState.question);
  const [yesMessage, setYesMessage] = useState(initialState.yes);
  const [photos, setPhotos] = useState<GalleryPhoto[]>(initialState.photos);

  const [statusMsg, setStatusMsg] = useState('');
  const [statusKind, setStatusKind] = useState<'ok' | 'err' | 'info'>('info');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';

  const showToast = (msg: string, kind: 'ok' | 'err' | 'info' = 'info') => {
    setStatusMsg(msg);
    setStatusKind(kind);
  };

  useEffect(() => {
    let active = true;
    checkAuthStatus()
      .then((res) => {
        if (!active) return;
        setAuthMode(res.authMode);
        setHasPassword(res.hasPassword);
        setAuthenticated(res.authenticated);
      })
      .catch(() => {
        if (active) setAuthError('সার্ভারের সাথে সংযোগ করা যায়নি।');
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      if (!hasPassword && authMode === 'local') {
        if (passwordInput.trim().length < 6) {
          setAuthError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
          return;
        }
        if (passwordInput !== confirmInput) {
          setAuthError('দুটি পাসওয়ার্ড এক নয়।');
          return;
        }
        await setupAdminPassword(passwordInput.trim());
        setHasPassword(true);
        setAuthenticated(true);
        setPasswordInput('');
        setConfirmInput('');
        showToast('পাসওয়ার্ড সেট করা হয়েছে। এখন গ্যালারি সাজান।', 'ok');
      } else {
        await loginAdmin(passwordInput);
        setAuthenticated(true);
        setPasswordInput('');
        showToast('সফলভাবে লগইন হয়েছে।', 'ok');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'লগইন করা যায়নি।');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAuthExpired = () => {
    setAuthenticated(false);
    setAuthError('সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।');
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setAuthenticated(false);
    setPasswordInput('');
    setAuthError('');
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      showToast('অনুগ্রহ করে শুধু ছবির ফাইল নির্বাচন করুন।', 'err');
      return;
    }

    setUploading(true);
    const added: GalleryPhoto[] = [];
    let currentPhotos = photos;
    try {
      for (let i = 0; i < files.length; i++) {
        showToast(`আপলোড হচ্ছে ${i + 1} / ${files.length}…`, 'info');
        const uploaded = await uploadGalleryPhoto(files[i]);
        added.push(uploaded);
        currentPhotos = [...currentPhotos, uploaded];
        setPhotos(currentPhotos);
        onStateChange({
          title,
          names,
          boyName,
          girlName,
          proposer,
          message,
          question,
          yes: yesMessage,
          photos: currentPhotos,
          authMode,
          hasPassword,
        });
      }
      showToast(`✅ ${added.length}টি ছবি যোগ হয়েছে। ক্যাপশন লিখে "সেভ করুন" চাপুন।`, 'ok');
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        handleAuthExpired();
      } else {
        showToast(err instanceof Error ? err.message : 'ছবি আপলোডে সমস্যা হয়েছে।', 'err');
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const movePhoto = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= photos.length) return;
    setPhotos((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleDelete = async (id: string) => {
    try {
      const updatedPhotos = await deleteGalleryPhoto(id);
      setPhotos(updatedPhotos);
      setConfirmDeleteId(null);
      onStateChange({
        title,
        names,
        boyName,
        girlName,
        proposer,
        message,
        question,
        yes: yesMessage,
        photos: updatedPhotos,
        authMode,
        hasPassword,
      });
      showToast('ছবিটি মুছে ফেলা হয়েছে।', 'ok');
    } catch (err) {
      if (err instanceof AuthExpiredError) handleAuthExpired();
      else showToast(err instanceof Error ? err.message : 'ছবি মোছা যায়নি।', 'err');
    }
  };

  const handleRestoreDefaults = async () => {
    try {
      const updatedPhotos = await restoreDefaultPhotos();
      setPhotos(updatedPhotos);
      onStateChange({
        title,
        names,
        boyName,
        girlName,
        proposer,
        message,
        question,
        yes: yesMessage,
        photos: updatedPhotos,
        authMode,
        hasPassword,
      });
      showToast('নমুনা পেইন্টিংগুলো ফিরিয়ে আনা হয়েছে।', 'ok');
    } catch (err) {
      if (err instanceof AuthExpiredError) handleAuthExpired();
      else showToast(err instanceof Error ? err.message : 'ফিরিয়ে আনা যায়নি।', 'err');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const nextNames =
        boyName.trim() && girlName.trim()
          ? `${boyName.trim()} ও ${girlName.trim()}`
          : names.trim();
      const saved = await saveGalleryState(
        {
          title: title.trim() || 'আমাদের গল্প',
          names: nextNames,
          boyName: boyName.trim() || 'তুমি',
          girlName: girlName.trim() || 'আমি',
          proposer,
          message: message.trim(),
          question: question.trim() || 'আমাকে বিয়ে করবে?',
          yes: yesMessage.trim() || 'ভালোবাসি, সারাজীবন! ❤️',
        },
        photos.map((p) => ({ id: p.id, cap: p.cap })),
      );
      setTitle(saved.title);
      setNames(saved.names);
      setBoyName(saved.boyName);
      setGirlName(saved.girlName);
      setProposer(saved.proposer);
      setMessage(saved.message);
      setQuestion(saved.question);
      setYesMessage(saved.yes);
      setPhotos(saved.photos);
      onStateChange({ ...saved, authMode, hasPassword });
      showToast('সব পরিবর্তন সফলভাবে সেভ হয়েছে।', 'ok');
    } catch (err) {
      if (err instanceof AuthExpiredError) handleAuthExpired();
      else showToast(err instanceof Error ? err.message : 'সেভ করা যায়নি।', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewClick = () => {
    onStateChange({
      title: title.trim() || 'আমাদের গল্প',
      names: names.trim(),
      boyName: boyName.trim() || 'তুমি',
      girlName: girlName.trim() || 'আমি',
      proposer,
      message: message.trim(),
      question: question.trim() || 'আমাকে বিয়ে করবে?',
      yes: yesMessage.trim() || 'ভালোবাসি, সারাজীবন! ❤️',
      photos,
      authMode,
      hasPassword,
    });
    onPreview();
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      showToast('লিংক কপি করা যায়নি, অনুগ্রহ করে হাতে কপি করুন।', 'err');
    }
  };

  if (authLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#fff5f3] text-[#341926]">
        <p className="text-base font-medium text-[#6f4c5c]">অ্যাডমিন প্যানেল লোড হচ্ছে…</p>
      </div>
    );
  }

  // ===== Auth Gate (First-Time Setup or Login) =====
  if (!authenticated) {
    const isSetup = !hasPassword && authMode === 'local';
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#fff5f3] p-5 text-[#341926]">
        <div className="w-full max-w-md rounded-3xl border border-[#edd4dc] bg-white p-7 shadow-[0_18px_48px_rgba(52,25,38,0.08)] sm:p-9">
          <div className="mb-5 flex items-center justify-between">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ffe7ef] text-[#c93b69]">
              <KeyRound className="h-6 w-6" aria-hidden="true" />
            </div>
            <button
              type="button"
              onClick={onPreview}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[#6f4c5c] transition-colors hover:bg-[#fdf0f4]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>ফিরে যান</span>
            </button>
          </div>

          <h1 className="text-2xl font-bold text-[#341926]">
            {isSetup ? 'অ্যাডমিন পাসওয়ার্ড তৈরি করুন' : 'অ্যাডমিন লগইন'}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#6f4c5c]">
            {isSetup
              ? 'প্রথমবার প্রবেশ করছেন। ছবি ও লেখা সুরক্ষিত রাখতে একটি পাসওয়ার্ড নির্ধারণ করুন (কমপক্ষে ৬ অক্ষর)।'
              : 'গ্যালারির ছবি ও লেখা পরিবর্তন করতে আপনার অ্যাডমিন পাসওয়ার্ড দিন।'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-sm font-semibold text-[#341926]">
                পাসওয়ার্ড
              </label>
              <input
                id="admin-password"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                required
                autoFocus
                placeholder={isSetup ? 'নতুন পাসওয়ার্ড লিখুন' : 'পাসওয়ার্ড লিখুন'}
                className="w-full rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-4 py-3 text-base text-[#341926] outline-none transition-colors focus:border-[#c93b69]"
              />
            </div>

            {isSetup && (
              <div>
                <label htmlFor="admin-password-confirm" className="mb-1.5 block text-sm font-semibold text-[#341926]">
                  পাসওয়ার্ড নিশ্চিত করুন
                </label>
                <input
                  id="admin-password-confirm"
                  type="password"
                  value={confirmInput}
                  onChange={(e) => setConfirmInput(e.target.value)}
                  required
                  placeholder="আবার একই পাসওয়ার্ড লিখুন"
                  className="w-full rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-4 py-3 text-base text-[#341926] outline-none transition-colors focus:border-[#c93b69]"
                />
              </div>
            )}

            {authError && (
              <p className="rounded-xl bg-[#fdecee] px-3.5 py-2.5 text-sm font-medium text-[#9f2338]" role="alert">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-xl bg-[#c93b69] px-5 py-3 text-base font-bold text-white transition-colors hover:bg-[#b52c59] disabled:opacity-60"
            >
              {authSubmitting ? 'অপেক্ষা করুন…' : isSetup ? 'পাসওয়ার্ড সেট করে প্রবেশ করুন' : 'লগইন করুন'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ===== Authenticated Admin Studio =====
  return (
    <div className="flex h-full w-full flex-col bg-[#fff5f3] text-[#341926]">
      {/* Header */}
      <header className="safe-top flex shrink-0 items-center justify-between gap-4 border-b border-[#edd4dc] bg-white px-5 py-4 sm:px-8">
        <div>
          <h1 className="text-xl font-bold text-[#341926] sm:text-2xl">গ্যালারি অ্যাডমিন</h1>
          <p className="text-xs text-[#6f4c5c] sm:text-sm">
            লেখা পরিবর্তন করুন, ছবি যোগ করুন ও শেষে &ldquo;সেভ করুন&rdquo; চাপুন।
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#e3c6d0] bg-white px-3.5 py-2 text-sm font-semibold text-[#6f4c5c] transition-colors hover:bg-[#fdf0f4]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">লগ আউট</span>
        </button>
      </header>

      {/* Scrollable workspace */}
      <main className="admin-scroll flex-1 overflow-y-auto px-5 py-6 pb-28 sm:px-8">
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left column: Story Text & Share Link */}
          <section className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-[#edd4dc] bg-white p-6">
              <h2 className="mb-4 text-lg font-bold text-[#341926]">গল্পের তথ্য</h2>

              <div className="space-y-4">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="cfg-title" className="text-sm font-semibold text-[#341926]">
                      শিরোনাম
                    </label>
                    <span className="text-xs text-[#8a6877] tabular-nums">{title.length}/200</span>
                  </div>
                  <input
                    id="cfg-title"
                    type="text"
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="আমাদের গল্প"
                    className="w-full rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-3.5 py-2.5 text-base text-[#341926] outline-none transition-colors focus:border-[#c93b69]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cfg-boy" className="mb-1 block text-sm font-semibold text-[#341926]">
                      ছেলে ক্যারেকটার
                    </label>
                    <input
                      id="cfg-boy"
                      type="text"
                      maxLength={40}
                      value={boyName}
                      onChange={(e) => setBoyName(e.target.value)}
                      placeholder="রাফি"
                      className="w-full rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-3 py-2 text-sm text-[#341926] outline-none focus:border-[#c93b69]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-girl" className="mb-1 block text-sm font-semibold text-[#341926]">
                      মেয়ে ক্যারেকটার
                    </label>
                    <input
                      id="cfg-girl"
                      type="text"
                      maxLength={40}
                      value={girlName}
                      onChange={(e) => setGirlName(e.target.value)}
                      placeholder="তানহা"
                      className="w-full rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-3 py-2 text-sm text-[#341926] outline-none focus:border-[#c93b69]"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-sm font-semibold text-[#341926]">
                    কে প্রপোজ করবে?
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setProposer('boy')}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                        proposer === 'boy'
                          ? 'border-[#c93b69] bg-[#fdeaf0] text-[#8d1f44]'
                          : 'border-[#e3c6d0] bg-white text-[#5a3b49]'
                      }`}
                    >
                      {boyName || 'ছেলে'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setProposer('girl')}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                        proposer === 'girl'
                          ? 'border-[#c93b69] bg-[#fdeaf0] text-[#8d1f44]'
                          : 'border-[#e3c6d0] bg-white text-[#5a3b49]'
                      }`}
                    >
                      {girlName || 'মেয়ে'}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="cfg-names" className="text-sm font-semibold text-[#341926]">
                      ট্যাগলাইন
                    </label>
                    <span className="text-xs text-[#8a6877] tabular-nums">{names.length}/200</span>
                  </div>
                  <input
                    id="cfg-names"
                    type="text"
                    maxLength={200}
                    value={names}
                    onChange={(e) => setNames(e.target.value)}
                    placeholder="রাফি ও তানহা"
                    className="w-full rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-3.5 py-2.5 text-base text-[#341926] outline-none transition-colors focus:border-[#c93b69]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="cfg-msg" className="text-sm font-semibold text-[#341926]">
                      মনের কথা (মিউজিয়াম প্লাক)
                    </label>
                    <span className="text-xs text-[#8a6877] tabular-nums">{message.length}/600</span>
                  </div>
                  <textarea
                    id="cfg-msg"
                    rows={3}
                    maxLength={600}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="প্রপোজের আগে যে মনের কথা দেখাবে…"
                    className="w-full resize-none rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-3.5 py-2.5 text-sm text-[#341926] outline-none transition-colors focus:border-[#c93b69]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="cfg-question" className="text-sm font-semibold text-[#341926]">
                      প্রপোজের প্রশ্ন
                    </label>
                    <span className="text-xs text-[#8a6877] tabular-nums">{question.length}/200</span>
                  </div>
                  <textarea
                    id="cfg-question"
                    rows={2}
                    maxLength={200}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="আমার সারাজীবনের সঙ্গী হবে?"
                    className="w-full resize-none rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-3.5 py-2.5 text-base text-[#341926] outline-none transition-colors focus:border-[#c93b69]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="cfg-yes" className="text-sm font-semibold text-[#341926]">
                      &ldquo;হ্যাঁ&rdquo; চাপলে লাস্ট মেসেজ
                    </label>
                    <span className="text-xs text-[#8a6877] tabular-nums">{yesMessage.length}/200</span>
                  </div>
                  <textarea
                    id="cfg-yes"
                    rows={2}
                    maxLength={200}
                    value={yesMessage}
                    onChange={(e) => setYesMessage(e.target.value)}
                    placeholder="ভালোবাসি, সারাজীবন! ❤️"
                    className="w-full resize-none rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-3.5 py-2.5 text-base text-[#341926] outline-none transition-colors focus:border-[#c93b69]"
                  />
                </div>
              </div>
            </div>

            {/* Shareable link card */}
            <div className="rounded-2xl border border-[#edd4dc] bg-white p-6">
              <h2 className="text-base font-bold text-[#341926]">শেয়ার লিংক</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#6f4c5c]">
                তাকে পাঠানোর জন্য নিচের সাধারণ লিংকটি কপি করুন (শেষে #admin ছাড়া)।
              </p>
              <div className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="শেয়ার লিংক"
                  className="min-w-0 flex-1 rounded-xl border border-[#e3c6d0] bg-[#fffafb] px-3 py-2 text-xs text-[#5a3b49] outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#f7e5ec] px-3.5 py-2 text-xs font-bold text-[#8d2448] transition-colors hover:bg-[#f0d2de]"
                >
                  {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copiedLink ? 'কপি হয়েছে' : 'কপি'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Right column: Photo Manager */}
          <section className="space-y-5 lg:col-span-7">
            <div className="rounded-2xl border border-[#edd4dc] bg-white p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#341926]">
                    গ্যালারির ছবি ({photos.length}টি)
                  </h2>
                  <p className="text-xs text-[#6f4c5c]">
                    যেকোনো ক্রমে সাজিয়ে প্রতিটি ছবির জন্য সুন্দর ক্যাপশন লিখুন।
                  </p>
                </div>

                {photos.length === 0 && (
                  <button
                    type="button"
                    onClick={handleRestoreDefaults}
                    className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#e3c6d0] px-3 py-1.5 text-xs font-semibold text-[#6f4c5c] hover:bg-[#fdf0f4]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>নমুনা ছবি ফিরিয়ে আনুন</span>
                  </button>
                )}
              </div>

              {/* Drag-and-drop Upload zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  void handleFiles(e.dataTransfer.files);
                }}
                className={`mb-5 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-6 text-center transition-colors ${
                  dragActive
                    ? 'border-[#c93b69] bg-[#fff0f5]'
                    : 'border-[#e6ccd6] bg-[#fffafb] hover:border-[#d698b0]'
                }`}
              >
                <ImagePlus className="mb-2 h-7 w-7 text-[#c93b69]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#341926]">
                  একাধিক ছবি একসাথে যোগ করুন বা এখানে টেনে ছাড়ুন
                </p>
                <p className="mt-0.5 text-xs text-[#7c5867]">
                  JPEG, PNG বা WebP · আপলোডের আগে স্বয়ংক্রিয়ভাবে সাইজ ঠিক করা হবে
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={(e) => void handleFiles(e.target.files)}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3.5 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#c93b69] px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-[#b52c59] disabled:opacity-60"
                >
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  <span>{uploading ? 'আপলোড হচ্ছে…' : 'ছবি নির্বাচন করুন'}</span>
                </button>
              </div>

              {/* Photo list */}
              {photos.length === 0 ? (
                <div className="rounded-xl bg-[#fff7f9] px-4 py-8 text-center text-sm text-[#6f4c5c]">
                  এখনো কোনো ছবি যোগ করা হয়নি। উপরের বাটন চাপুন অথবা নমুনা ছবি ফিরিয়ে আনুন।
                </div>
              ) : (
                <div className="space-y-3">
                  {photos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="flex flex-col gap-3 rounded-xl border border-[#edd4dc] bg-[#fffcfd] p-3 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-center gap-3 sm:min-w-0 sm:flex-1">
                        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-[#f3e1e8]">
                          <img
                            src={photo.url}
                            alt={photo.cap || `ছবি ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex items-center justify-between text-xs text-[#8a6877]">
                            <span>স্মৃতি #{idx + 1}</span>
                            {photo.isDefault && <span>নমুনা</span>}
                          </div>
                          <input
                            type="text"
                            maxLength={120}
                            value={photo.cap}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPhotos((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, cap: val } : item)),
                              );
                            }}
                            placeholder="এই ছবির জন্য ক্যাপশন লিখুন…"
                            className="w-full rounded-lg border border-[#e3c6d0] bg-white px-3 py-1.5 text-sm text-[#341926] outline-none transition-colors focus:border-[#c93b69]"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePhoto(idx, -1)}
                          aria-label="উপরে সরান"
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#e3c6d0] bg-white text-[#5a3b49] transition-colors hover:bg-[#fdf0f4] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === photos.length - 1}
                          onClick={() => movePhoto(idx, 1)}
                          aria-label="নিচে সরান"
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#e3c6d0] bg-white text-[#5a3b49] transition-colors hover:bg-[#fdf0f4] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>

                        {confirmDeleteId === photo.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDelete(photo.id)}
                              className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-[#b3263e] px-2.5 text-xs font-bold text-white hover:bg-[#991f34]"
                            >
                              মুছুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#e3c6d0] bg-white px-2 text-xs font-semibold text-[#6f4c5c]"
                            >
                              না
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(photo.id)}
                            aria-label="ছবি মুছুন"
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#e3c6d0] bg-white text-[#a12a46] transition-colors hover:bg-[#fdecee]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Fixed Bottom Action Bar */}
      <footer className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-[#edd4dc] bg-white px-5 py-3.5 shadow-[0_-8px_24px_rgba(52,25,38,0.06)] sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-h-[20px] text-sm font-medium">
            {statusMsg && (
              <span
                className={
                  statusKind === 'ok'
                    ? 'text-[#1c7046]'
                    : statusKind === 'err'
                      ? 'text-[#a1263c]'
                      : 'text-[#6f4c5c]'
                }
              >
                {statusMsg}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePreviewClick}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#e3c6d0] bg-white px-5 py-2.5 text-sm font-bold text-[#341926] transition-colors hover:bg-[#fdf0f4] sm:flex-none"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>প্রিভিউ</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#c93b69] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#b52c59] disabled:opacity-60 sm:flex-none"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'সেভ হচ্ছে…' : 'সেভ করুন'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
