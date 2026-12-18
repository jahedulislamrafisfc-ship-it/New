import { useEffect, useRef, useState } from 'react';
import type { GalleryPhoto, WalkthroughSnapshot } from '../types';
import { buildGalleryScene, type GalleryController } from '../lib/three/scene';
import { galleryAudio } from '../lib/audio';

interface GalleryViewportProps {
  title: string;
  boyName: string;
  girlName: string;
  proposer: 'boy' | 'girl';
  message: string;
  question: string;
  photos: GalleryPhoto[];
  controllerRef: React.MutableRefObject<GalleryController | null>;
  onSnapshot: (snap: WalkthroughSnapshot) => void;
  onPhotoClick: (photo: GalleryPhoto) => void;
  onPlaqueClick: () => void;
}

export function GalleryViewport({
  title,
  boyName,
  girlName,
  proposer,
  message,
  question,
  photos,
  controllerRef,
  onSnapshot,
  onPhotoClick,
  onPlaqueClick,
}: GalleryViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const boyBubbleRef = useRef<HTMLDivElement | null>(null);
  const girlBubbleRef = useRef<HTMLDivElement | null>(null);
  const boyTextRef = useRef<string>('');
  const girlTextRef = useRef<string>('');

  const onSnapshotRef = useRef(onSnapshot);
  const onPhotoClickRef = useRef(onPhotoClick);
  const onPlaqueClickRef = useRef(onPlaqueClick);
  const [contextLost, setContextLost] = useState(false);

  onSnapshotRef.current = onSnapshot;
  onPhotoClickRef.current = onPhotoClick;
  onPlaqueClickRef.current = onPlaqueClick;

  const sceneKey = [
    title,
    boyName,
    girlName,
    proposer,
    message,
    question,
    photos.map((p) => `${p.id}|${p.url}|${p.cap}`).join(','),
  ].join('::');

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const controller = buildGalleryScene({
      container: el,
      title,
      boyName,
      girlName,
      proposer,
      message,
      question,
      photos,
      onSnapshot: (snap) => onSnapshotRef.current(snap),
      onBubbleUpdate: (payload) => {
        const bEl = boyBubbleRef.current;
        if (bEl) {
          if (payload.boy.visible && payload.boy.text) {
            if (boyTextRef.current !== payload.boy.text) {
              boyTextRef.current = payload.boy.text;
              bEl.textContent = payload.boy.text;
            }
            bEl.style.opacity = '1';
            bEl.style.transform = `translate3d(${payload.boy.x}px, ${payload.boy.y}px, 0) translate(-50%, -100%)`;
          } else {
            bEl.style.opacity = '0';
          }
        }
        const gEl = girlBubbleRef.current;
        if (gEl) {
          if (payload.girl.visible && payload.girl.text) {
            if (girlTextRef.current !== payload.girl.text) {
              girlTextRef.current = payload.girl.text;
              gEl.textContent = payload.girl.text;
            }
            gEl.style.opacity = '1';
            gEl.style.transform = `translate3d(${payload.girl.x}px, ${payload.girl.y}px, 0) translate(-50%, -100%)`;
          } else {
            gEl.style.opacity = '0';
          }
        }
      },
      onPhotoClick: (photo) => onPhotoClickRef.current(photo),
      onPlaqueClick: () => onPlaqueClickRef.current(),
      onEnterDoors: () => galleryAudio.playEnter(),
      onMemoryView: (idx) => galleryAudio.playMemoryChime(idx),
      onGoalReached: () => galleryAudio.playGoalReached(),
      onProposalStart: () => galleryAudio.playProposal(),
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    // Unlock and start soft looping romantic background music smoothly
    galleryAudio.startAmbientMusic();
    const unlockAudio = () => galleryAudio.startAmbientMusic();
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    controllerRef.current = controller;
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      galleryAudio.stopAmbientMusic();
      controller.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneKey]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#17161a]">
      <div
        ref={mountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="৩ডি লাভ গ্যালারি দৃশ্য"
      />

      {/* Zero-re-render 60fps floating speech bubbles projected from character heads */}
      <div
        ref={boyBubbleRef}
        className="pointer-events-none absolute left-0 top-0 z-10 max-w-[210px] rounded-2xl border border-[#f2c77d]/60 bg-[#23141d]/92 px-3.5 py-2 text-center text-xs font-semibold leading-snug text-[#fff6f8] shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-opacity duration-200 sm:text-sm"
        style={{ opacity: 0, willChange: 'transform, opacity' }}
      />
      <div
        ref={girlBubbleRef}
        className="pointer-events-none absolute left-0 top-0 z-10 max-w-[210px] rounded-2xl border border-[#ff92b6]/65 bg-[#331322]/92 px-3.5 py-2 text-center text-xs font-semibold leading-snug text-[#fff6f8] shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-opacity duration-200 sm:text-sm"
        style={{ opacity: 0, willChange: 'transform, opacity' }}
      />

      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#1c1318] p-6 text-center text-[#fff5f7]">
          <p className="text-lg font-semibold">৩ডি ভিউ সাময়িকভাবে বন্ধ হয়েছে</p>
          <p className="mt-1 text-sm text-rose-200/80">অনুগ্রহ করে পেজটি রিলোড করুন অথবা আবার চেষ্টা করুন।</p>
        </div>
      )}
    </div>
  );
}
