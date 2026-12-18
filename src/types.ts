export interface GalleryPhoto {
  id: string;
  cap: string;
  url: string;
  isDefault?: boolean;
}

export interface GalleryConfig {
  title: string;
  names: string;
  boyName: string;
  girlName: string;
  proposer: 'boy' | 'girl';
  message: string;
  question: string;
  yes: string;
}

export interface GalleryState extends GalleryConfig {
  photos: GalleryPhoto[];
  authMode?: 'env' | 'local';
  hasPassword?: boolean;
  slug?: string;
}

export type AppView = 'home' | 'builder' | 'gallery' | 'admin';

export type WalkthroughPhase =
  | 'explore'
  | 'intro'
  | 'outside'
  | 'walking'
  | 'viewing'
  | 'carry'
  | 'plaque'
  | 'walk_to_stage'
  | 'kneeling'
  | 'proposing'
  | 'hugging'
  | 'celebrating'
  | 'accepted_no';

export interface WalkthroughSnapshot {
  phase: WalkthroughPhase;
  currentIndex: number;
  totalPhotos: number;
  caption: string;
  paused: boolean;
  progress: number;
  proposalOpen: boolean;
  plaqueOpen: boolean;
  accepted: boolean;
  carrying: boolean;
  goalDistance: number;
  goalArrowDeg: number;
  notification: string;
}

export interface ProjectedBubble {
  visible: boolean;
  x: number;
  y: number;
  text: string;
}

export interface BubbleFramePayload {
  boy: ProjectedBubble;
  girl: ProjectedBubble;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  createdAt?: unknown;
  lastLoginAt?: unknown;
}

export interface UserEntitlement {
  uid: string;
  lifetimeAccess: boolean;
  plan: 'free' | 'lifetime';
  source: 'payment' | 'manual';
  grantedBy: string;
  grantedAt?: unknown;
  updatedAt?: unknown;
  note: string;
}

export type PaymentMethod = 'bkash' | 'nagad';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  method: PaymentMethod;
  senderNumber: string;
  trxId: string;
  amount: number;
  status: PaymentStatus;
  adminNote: string;
  reviewedBy: string;
  reviewedAt?: unknown;
  createdAt?: unknown;
}

export interface PaymentSettings {
  priceBdt: number;
  bkashNumber: string;
  nagadNumber: string;
  supportWhatsapp: string;
  instructions: string;
  updatedAt?: unknown;
}

export interface StoredGiftDoc {
  slug: string;
  ownerId: string;
  title: string;
  names: string;
  boyName: string;
  girlName: string;
  proposer: 'boy' | 'girl';
  message: string;
  question: string;
  yes: string;
  photos: GalleryPhoto[];
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

