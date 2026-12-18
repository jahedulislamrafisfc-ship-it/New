import { Lock, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AdminDashboard } from './components/AdminDashboard';
import { GalleryViewport } from './components/GalleryViewport';
import { GiftBuilder, type GiftDraft } from './components/GiftBuilder';
import { HomeShowcase } from './components/HomeShowcase';
import { MuseumPlaqueOverlay } from './components/MuseumPlaqueOverlay';
import { ProposalOverlay } from './components/ProposalOverlay';
import { StoryShareModal } from './components/StoryShareModal';
import { WalkthroughHud } from './components/WalkthroughHud';
import { fetchGalleryConfig, fetchGiftBySlug } from './lib/api';
import { galleryAudio } from './lib/audio';
import { fetchPublicGiftFromFirestore } from './lib/firebase';
import { DEFAULT_SAMPLE_PHOTOS, MESSAGE_TEMPLATES } from './lib/templates';
import type { GalleryController } from './lib/three/scene';
import type { AppView, GalleryPhoto, GalleryState, StoredGiftDoc, WalkthroughSnapshot } from './types';

const INITIAL_SNAPSHOT: WalkthroughSnapshot = {
  phase: 'explore',
  currentIndex: -1,
  totalPhotos: 0,
  caption: '',
  paused: false,
  progress: 0,
  plaqueOpen: false,
  proposalOpen: false,
  accepted: false,
  carrying: false,
  goalDistance: 5,
  goalArrowDeg: 90,
  notification: '',
};

function getGiftSlugFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const slug = new URLSearchParams(window.location.search).get('gift');
  return slug && /^[a-zA-Z0-9_-]{6,32}$/.test(slug) ? slug : null;
}

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname;
  return p === '/admin' || p.startsWith('/admin/') || window.location.hash === '#admin';
}

export default function App() {
  const [view, setView] = useState<AppView>(() => {
    if (typeof window === 'undefined') return 'home';
    if (isAdminPath()) return 'admin';
    if (getGiftSlugFromUrl()) return 'gallery';
    return 'home';
  });

  const [state, setState] = useState<GalleryState | null>(null);
  const [activeGallery, setActiveGallery] = useState<GalleryState | null>(null);
  const [returnToBuilder, setReturnToBuilder] = useState(false);
  const [isSharedGiftView, setIsSharedGiftView] = useState(Boolean(getGiftSlugFromUrl()));
  const [lockedGiftNotice, setLockedGiftNotice] = useState(false);

  const [accountModal, setAccountModal] = useState<{
    open: boolean;
    tab: 'access' | 'gifts';
    message?: string;
  }>({ open: false, tab: 'access' });

  const [draft, setDraft] = useState<GiftDraft>({
    title: 'আমাদের গল্প',
    boyName: 'রাফি',
    girlName: 'তানহা',
    proposer: 'boy',
    message: MESSAGE_TEMPLATES[0].message,
    question: MESSAGE_TEMPLATES[0].question,
    yes: MESSAGE_TEMPLATES[0].yes,
    photos: [],
  });

  const [error, setError] = useState('');
  const [snapshot, setSnapshot] = useState<WalkthroughSnapshot>(INITIAL_SNAPSHOT);
  const [muted, setMuted] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<GalleryPhoto | null>(null);
  const [manualPlaqueOpen, setManualPlaqueOpen] = useState(false);
  const [storyShareOpen, setStoryShareOpen] = useState(false);

  const controllerRef = useRef<GalleryController | null>(null);

  const loadInitial = useCallback(async () => {
    setError('');
    setLockedGiftNotice(false);
    try {
      if (isAdminPath()) {
        setView('admin');
        return;
      }

      const giftSlug = getGiftSlugFromUrl();
      if (giftSlug) {
        // 1. Primary source: Google Cloud Firestore (no viewer login needed for published gifts)
        const fsRes = await fetchPublicGiftFromFirestore(giftSlug);
        if (fsRes.status === 'locked') {
          setLockedGiftNotice(true);
          return;
        }
        if (fsRes.status === 'found' && fsRes.gift) {
          const g = fsRes.gift;
          const mapped: GalleryState = {
            slug: g.slug,
            title: g.title,
            names: g.names,
            boyName: g.boyName,
            girlName: g.girlName,
            proposer: g.proposer,
            message: g.message,
            question: g.question,
            yes: g.yes,
            photos: g.photos.length > 0 ? g.photos : DEFAULT_SAMPLE_PHOTOS,
          };
          setState(mapped);
          setActiveGallery(mapped);
          setIsSharedGiftView(true);
          setView('gallery');
          document.title = mapped.title || 'আমাদের গল্প';
          return;
        }

        // 2. Fallback for legacy links created before Firestore migration
        const legacyGift = await fetchGiftBySlug(giftSlug);
        setState(legacyGift);
        setActiveGallery(legacyGift);
        setIsSharedGiftView(true);
        setView('gallery');
        document.title = legacyGift.title || 'আমাদের গল্প';
        return;
      }

      const cfg = await fetchGalleryConfig();
      setState(cfg);
      setActiveGallery(cfg);
      setDraft({
        title: cfg.title || 'আমাদের গল্প',
        boyName: cfg.boyName || 'রাফি',
        girlName: cfg.girlName || 'তানহা',
        proposer: cfg.proposer || 'boy',
        message: cfg.message || MESSAGE_TEMPLATES[0].message,
        question: cfg.question || MESSAGE_TEMPLATES[0].question,
        yes: cfg.yes || MESSAGE_TEMPLATES[0].yes,
        photos: [],
      });
      document.title = cfg.title || 'আমাদের গল্প';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'লোড করা যায়নি।');
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    const syncRoute = () => {
      if (isAdminPath()) {
        setView('admin');
      } else if (view === 'admin') {
        setView('home');
        void loadInitial();
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, [view, loadInitial]);

  const currentSceneState = activeGallery || state;

  useEffect(() => {
    if (view !== 'admin' && currentSceneState?.title) {
      document.title = currentSceneState.title;
    } else if (view === 'admin') {
      document.title = 'অ্যাডমিন প্যানেল · আমাদের গল্প';
    }
  }, [view, currentSceneState?.title]);

  const handleExitAdmin = () => {
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/');
    }
    setView('home');
    void loadInitial();
  };

  const handleStartBuilder = (occasionId?: string) => {
    if (occasionId) {
      const tpl = MESSAGE_TEMPLATES.find((t) => t.id === occasionId);
      if (tpl) {
        setDraft((prev) => ({
          ...prev,
          title: tpl.title,
          message: tpl.message,
          question: tpl.question,
          yes: tpl.yes,
        }));
      }
    }
    setIsSharedGiftView(false);
    setView('builder');
  };

  const handlePreviewSample = () => {
    if (!state) return;
    setActiveGallery(state);
    setReturnToBuilder(false);
    setLightboxPhoto(null);
    setManualPlaqueOpen(false);
    setStoryShareOpen(false);
    setSnapshot({ ...INITIAL_SNAPSHOT, totalPhotos: state.photos.length });
    setView('gallery');
  };

  const handlePreviewDraft = (d: GiftDraft) => {
    const photos = d.photos.length > 0 ? d.photos : DEFAULT_SAMPLE_PHOTOS;
    const previewState: GalleryState = {
      title: d.title.trim() || 'আমাদের গল্প',
      names: `${d.boyName || 'ছেলে'} ও ${d.girlName || 'মেয়ে'}`,
      boyName: d.boyName.trim() || 'ছেলে',
      girlName: d.girlName.trim() || 'মেয়ে',
      proposer: d.proposer,
      message: d.message.trim(),
      question: d.question.trim() || 'আমাকে বিয়ে করবে?',
      yes: d.yes.trim() || 'ভালোবাসি, সারাজীবন! ❤️',
      photos,
    };
    setActiveGallery(previewState);
    setReturnToBuilder(true);
    setLightboxPhoto(null);
    setManualPlaqueOpen(false);
    setStoryShareOpen(false);
    setSnapshot({ ...INITIAL_SNAPSHOT, totalPhotos: photos.length });
    setView('gallery');
  };

  const handleOpenSharedGift = (gift: GalleryState) => {
    setActiveGallery(gift);
    setReturnToBuilder(true);
    setLightboxPhoto(null);
    setManualPlaqueOpen(false);
    setStoryShareOpen(false);
    setSnapshot({ ...INITIAL_SNAPSHOT, totalPhotos: gift.photos.length });
    setView('gallery');
  };

  const handleOpenStoredGiftPreview = (g: StoredGiftDoc) => {
    setAccountModal((prev) => ({ ...prev, open: false }));
    handleOpenSharedGift({
      slug: g.slug,
      title: g.title,
      names: g.names,
      boyName: g.boyName,
      girlName: g.girlName,
      proposer: g.proposer,
      message: g.message,
      question: g.question,
      yes: g.yes,
      photos: g.photos.length > 0 ? g.photos : DEFAULT_SAMPLE_PHOTOS,
    });
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    galleryAudio.setMuted(next);
  };

  // Completely separate Admin SaaS Console route (/admin)
  if (view === 'admin') {
    return <AdminDashboard onExitToSite={handleExitAdmin} />;
  }

  // Graceful locked gift screen when viewer opens an unpublished draft URL
  if (lockedGiftNotice) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#fff5f2] p-6 text-center text-[#2c1621]">
        <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#fdeaf0] text-[#cf4370]">
          <Lock className="h-7 w-7" />
        </div>
        <h1
          className="text-2xl text-[#2c1621]"
          style={{ fontFamily: 'var(--font-bangla-serif)' }}
        >
          এই গিফট লিংকটি এখনো সক্রিয় হয়নি
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#6f4c5c]">
          গিফটটি এখনো ড্রাফট অবস্থায় আছে অথবা শেয়ার অ্যাক্সেস চালু হয়নি। আপনি চাইলে নিজের জন্য একটি ফ্রি ডেমো বানিয়ে দেখতে পারেন।
        </p>
        <button
          type="button"
          onClick={() => {
            window.history.replaceState(null, '', '/');
            setLockedGiftNotice(false);
            setView('home');
            void loadInitial();
          }}
          className="mt-6 inline-flex min-h-[46px] cursor-pointer items-center rounded-full bg-[#cf4370] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#be3662]"
        >
          মূল পাতায় ফিরে যান
        </button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#fff5f2] p-6 text-center text-[#2c1621]">
        <div className="mb-3 text-4xl" aria-hidden="true">
          💔
        </div>
        <h1 className="text-xl font-bold">গ্যালারি লোড করা যায়নি</h1>
        <p className="mt-1.5 max-w-sm text-sm text-[#6f4c5c]">{error}</p>
        <button
          type="button"
          onClick={() => void loadInitial()}
          className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center rounded-full bg-[#cf4370] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#be3662]"
        >
          আবার চেষ্টা করুন
        </button>
      </div>
    );
  }

  if (!state || !currentSceneState) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#2a101d] via-[#5e1c3a] to-[#190c14] text-white">
        <div className="mb-3 text-4xl" aria-hidden="true">
          💞
        </div>
        <p className="text-base font-semibold tracking-wide text-rose-50">লোড হচ্ছে…</p>
      </div>
    );
  }

  if (view === 'builder') {
    return (
      <>
        <GiftBuilder
          initialDraft={draft}
          onDraftChange={setDraft}
          onPreviewDraft={handlePreviewDraft}
          onOpenSharedGift={handleOpenSharedGift}
          onRequireAccount={(tab, message) => setAccountModal({ open: true, tab, message })}
          onExit={() => setView('home')}
        />
        {accountModal.open && (
          <AccountModal
            initialTab={accountModal.tab}
            highlightMessage={accountModal.message}
            onClose={() => setAccountModal((prev) => ({ ...prev, open: false }))}
            onOpenGiftPreview={handleOpenStoredGiftPreview}
          />
        )}
      </>
    );
  }

  if (view === 'home') {
    return (
      <>
        <HomeShowcase
          state={state}
          onStartBuilder={handleStartBuilder}
          onPreviewSample={handlePreviewSample}
          onOpenAccount={(tab = 'access') => setAccountModal({ open: true, tab })}
        />
        {accountModal.open && (
          <AccountModal
            initialTab={accountModal.tab}
            highlightMessage={accountModal.message}
            onClose={() => setAccountModal((prev) => ({ ...prev, open: false }))}
            onOpenGiftPreview={handleOpenStoredGiftPreview}
          />
        )}
      </>
    );
  }

  const proposerName =
    currentSceneState.proposer === 'girl'
      ? currentSceneState.girlName
      : currentSceneState.boyName;
  const receiverName =
    currentSceneState.proposer === 'girl'
      ? currentSceneState.boyName
      : currentSceneState.girlName;

  const showPlaque = (snapshot.plaqueOpen || manualPlaqueOpen) && Boolean(currentSceneState.message);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#17161a]">
      <GalleryViewport
        title={currentSceneState.title}
        boyName={currentSceneState.boyName}
        girlName={currentSceneState.girlName}
        proposer={currentSceneState.proposer}
        message={currentSceneState.message}
        question={currentSceneState.question}
        photos={currentSceneState.photos}
        controllerRef={controllerRef}
        onSnapshot={setSnapshot}
        onPhotoClick={(photo) => setLightboxPhoto(photo)}
        onPlaqueClick={() => {
          if (currentSceneState.message) setManualPlaqueOpen(true);
        }}
      />

      <WalkthroughHud
        title={currentSceneState.title}
        snapshot={snapshot}
        muted={muted}
        hasMessage={Boolean(currentSceneState.message)}
        onToggleMute={handleToggleMute}
        onBackToCover={() => {
          if (returnToBuilder) {
            setView('builder');
          } else if (isSharedGiftView) {
            window.history.replaceState(null, '', window.location.pathname);
            setIsSharedGiftView(false);
            setView('home');
          } else {
            setView('home');
          }
        }}
        onMoveInput={(x, y) => controllerRef.current?.setMoveInput(x, y)}
        onToggleCarry={() => controllerRef.current?.toggleCarry()}
        onOpenPlaque={() => {
          if (currentSceneState.message) setManualPlaqueOpen(true);
        }}
        onSkipToProposal={() => controllerRef.current?.skipToProposal()}
        onReplay={() => {
          setStoryShareOpen(false);
          setManualPlaqueOpen(false);
          controllerRef.current?.replay();
        }}
      />

      {/* Full-screen Lightbox when clicking any framed 3D painting */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#120a0e]/88 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ছবির বড় ভিউ"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative flex max-h-[90vh] max-w-2xl flex-col items-center rounded-3xl border border-[#f2c77d]/35 bg-[#22141b] p-4 shadow-[0_24px_64px_rgba(0,0,0,0.7)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="বন্ধ করুন"
              className="absolute right-3 top-3 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/75"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.cap || 'আমাদের স্মৃতি'}
              className="max-h-[72vh] w-auto rounded-2xl object-contain"
            />
            {lightboxPhoto.cap && (
              <p className="mt-3 px-2 text-center text-sm font-semibold text-rose-100 sm:text-base">
                {lightboxPhoto.cap}
              </p>
            )}
          </div>
        </div>
      )}

      {showPlaque && (
        <MuseumPlaqueOverlay
          receiverName={receiverName}
          senderName={proposerName}
          message={currentSceneState.message}
          onContinue={() => {
            if (manualPlaqueOpen) {
              setManualPlaqueOpen(false);
            } else {
              controllerRef.current?.proceedFromPlaque();
            }
          }}
        />
      )}

      {snapshot.proposalOpen && !storyShareOpen && (
        <ProposalOverlay
          receiverName={receiverName}
          senderName={proposerName}
          question={currentSceneState.question}
          yesMessage={currentSceneState.yes}
          accepted={snapshot.accepted}
          onAccept={() => controllerRef.current?.triggerCelebration()}
          onAcceptedNo={() => controllerRef.current?.triggerAcceptedNo()}
          onOpenStoryShare={() => setStoryShareOpen(true)}
          onReplay={() => {
            setStoryShareOpen(false);
            controllerRef.current?.replay();
          }}
          onClose={() => controllerRef.current?.closeProposalOverlay()}
        />
      )}

      {storyShareOpen && (
        <StoryShareModal
          title={currentSceneState.title}
          senderName={proposerName}
          receiverName={receiverName}
          question={currentSceneState.question}
          yesMessage={currentSceneState.yes}
          featuredPhoto={currentSceneState.photos[0]}
          onClose={() => setStoryShareOpen(false)}
        />
      )}
    </div>
  );
}
