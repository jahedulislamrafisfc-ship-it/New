import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  BubbleFramePayload,
  GalleryPhoto,
  WalkthroughPhase,
  WalkthroughSnapshot,
} from '../../types';
import { createCouple, type CoupleCharacter } from './characters';
import {
  createCarpetTexture,
  createContactShadowTexture,
  createDarkPlaqueTexture,
  createMedallionTexture,
  createPetalTexture,
  createPlasterWallTexture,
  createProposalScreenTexture,
  createSignTexture,
  createWoodFloorTextures,
} from './textures';

export interface GallerySceneOptions {
  container: HTMLElement;
  title: string;
  boyName: string;
  girlName: string;
  proposer: 'boy' | 'girl';
  message: string;
  question: string;
  photos: GalleryPhoto[];
  onSnapshot: (snap: WalkthroughSnapshot) => void;
  onBubbleUpdate?: (payload: BubbleFramePayload) => void;
  onPhotoClick?: (photo: GalleryPhoto) => void;
  onPlaqueClick?: () => void;
  onEnterDoors?: () => void;
  onMemoryView?: (index: number) => void;
  onGoalReached?: () => void;
  onProposalStart?: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface GalleryController {
  setMoveInput: (x: number, y: number) => void;
  toggleCarry: () => void;
  skipToProposal: () => void;
  jumpToMemory: (index: number) => void;
  openPlaque: () => void;
  proceedFromPlaque: () => void;
  triggerCelebration: () => void;
  triggerAcceptedNo: () => void;
  closeProposalOverlay: () => void;
  resetCamera: () => void;
  replay: () => void;
  dispose: () => void;
}

interface PhotoSlot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  standX: number;
  standZ: number;
}

interface BenchBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

const ROOM_W = 16;
const ROOM_D = 15;
const ROOM_H = 4.6;
const STAGE_CENTER = new THREE.Vector2(4.15, 1.55);
const STAGE_RADIUS = 2.25;
const STAGE_HEIGHT = 0.14;
const PLAQUE_POS = new THREE.Vector3(-0.3, 2.08, -ROOM_D / 2 + 0.16);

const BENCH_COLLIDERS: BenchBox[] = [
  { x: -0.3, z: -2.1, halfW: 1.15, halfD: 0.56 },
  { x: -2.6, z: 3.6, halfW: 1.12, halfD: 0.62 },
];

const PHOTO_SLOTS: PhotoSlot[] = [
  // West wall (5 spacious slots)
  { x: -ROOM_W / 2 + 0.16, y: 2.02, z: 4.9, rotY: Math.PI / 2, standX: -5.2, standZ: 4.9 },
  { x: -ROOM_W / 2 + 0.16, y: 2.02, z: 2.45, rotY: Math.PI / 2, standX: -5.2, standZ: 2.45 },
  { x: -ROOM_W / 2 + 0.16, y: 2.02, z: 0.0, rotY: Math.PI / 2, standX: -5.2, standZ: 0.0 },
  { x: -ROOM_W / 2 + 0.16, y: 2.02, z: -2.45, rotY: Math.PI / 2, standX: -5.2, standZ: -2.45 },
  { x: -ROOM_W / 2 + 0.16, y: 2.02, z: -4.9, rotY: Math.PI / 2, standX: -5.2, standZ: -4.9 },
  // North back wall flanking the centerpiece plaque (4 slots)
  { x: -5.6, y: 2.02, z: -ROOM_D / 2 + 0.16, rotY: 0, standX: -5.6, standZ: -4.8 },
  { x: -3.25, y: 2.02, z: -ROOM_D / 2 + 0.16, rotY: 0, standX: -3.25, standZ: -4.8 },
  { x: 2.75, y: 2.02, z: -ROOM_D / 2 + 0.16, rotY: 0, standX: 2.75, standZ: -4.8 },
  { x: 5.15, y: 2.02, z: -ROOM_D / 2 + 0.16, rotY: 0, standX: 5.15, standZ: -4.8 },
  // East wall flanking the Proposal Screen (2 slots)
  { x: ROOM_W / 2 - 0.16, y: 2.02, z: -4.4, rotY: -Math.PI / 2, standX: 5.1, standZ: -4.4 },
  { x: ROOM_W / 2 - 0.16, y: 2.02, z: 5.3, rotY: -Math.PI / 2, standX: 5.1, standZ: 5.3 },
  // South wall (1 slot)
  { x: -2.6, y: 2.02, z: ROOM_D / 2 - 0.16, rotY: Math.PI, standX: -2.6, standZ: 4.8 },
];

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const r = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
      return /swiftshader|llvmpipe|software|subzero/i.test(r);
    }
  } catch {
    // ignore
  }
  return false;
}

function getFloorHeight(x: number, z: number): number {
  const dx = x - STAGE_CENTER.x;
  const dz = z - STAGE_CENTER.y;
  return dx * dx + dz * dz <= (STAGE_RADIUS - 0.08) * (STAGE_RADIUS - 0.08)
    ? STAGE_HEIGHT
    : 0;
}

function clampToRoom(pos: THREE.Vector3) {
  pos.x = THREE.MathUtils.clamp(pos.x, -ROOM_W / 2 + 0.95, ROOM_W / 2 - 0.95);
  pos.z = THREE.MathUtils.clamp(pos.z, -ROOM_D / 2 + 0.95, ROOM_D / 2 - 0.95);

  // Soft slide-out around velvet benches
  for (const b of BENCH_COLLIDERS) {
    const dx = pos.x - b.x;
    const dz = pos.z - b.z;
    if (Math.abs(dx) < b.halfW && Math.abs(dz) < b.halfD) {
      const overlapX = b.halfW - Math.abs(dx);
      const overlapZ = b.halfD - Math.abs(dz);
      if (overlapX < overlapZ) {
        pos.x = b.x + Math.sign(dx || 1) * b.halfW;
      } else {
        pos.z = b.z + Math.sign(dz || 1) * b.halfD;
      }
    }
  }
}

function addMuseumBench(
  parent: THREE.Object3D,
  x: number,
  z: number,
  rotY: number,
  woodMat: THREE.Material,
  velvetMat: THREE.Material,
  brassMat: THREE.Material,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.62), velvetMat);
  cushion.position.y = 0.48;
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  g.add(cushion);

  for (let i = -2; i <= 2; i++) {
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.03, 0.56),
      new THREE.MeshStandardMaterial({ color: 0x261019, roughness: 0.9 }),
    );
    seam.position.set(i * 0.34, 0.555, 0);
    g.add(seam);
  }

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.07, 0.58), woodMat);
  base.position.y = 0.38;
  g.add(base);

  [
    [-0.82, -0.22],
    [0.82, -0.22],
    [-0.82, 0.22],
    [0.82, 0.22],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.36, 10), brassMat);
    leg.position.set(lx, 0.18, lz);
    leg.castShadow = true;
    g.add(leg);
  });

  parent.add(g);
}

function addCornerPlanter(
  parent: THREE.Object3D,
  x: number,
  z: number,
  scale: number,
  brassMat: THREE.Material,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const potMat = new THREE.MeshStandardMaterial({ color: 0x3b2824, roughness: 0.72, metalness: 0.08 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.23, 0.56, 18), potMat);
  pot.position.y = 0.28;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.022, 8, 22), brassMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.55;
  g.add(rim);

  const soil = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 16),
    new THREE.MeshStandardMaterial({ color: 0x241914, roughness: 0.96 }),
  );
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.54;
  g.add(soil);

  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x2b4d37, roughness: 0.68 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x3d6b4b, roughness: 0.62 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x453526, roughness: 0.85 });

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const h = 0.62 + (i % 3) * 0.2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, h, 8), stemMat);
    stem.position.set(Math.cos(a) * 0.07, 0.52 + h * 0.45, Math.sin(a) * 0.07);
    stem.rotation.z = Math.cos(a) * -0.22;
    stem.rotation.x = Math.sin(a) * 0.22;
    g.add(stem);

    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), i % 2 === 0 ? leafMatA : leafMatB);
    leaf.scale.set(0.65, 1.35, 0.26);
    leaf.position.set(Math.cos(a) * 0.22, 0.52 + h * 0.88, Math.sin(a) * 0.22);
    leaf.rotation.set(Math.sin(a) * 0.45, a, Math.cos(a) * -0.4);
    leaf.castShadow = true;
    g.add(leaf);
  }

  parent.add(g);
}

/**
 * Builds the exact right-handed orthonormal local rotation quaternion for a
 * natural romantic bridal carry inside the proposer's local coordinate frame (+z forward, +y up).
 * - Receiver's head rests up & tucked beside proposer's left shoulder (-x, +y, -z).
 * - Receiver's chest & face tilt warmly up toward proposer's face (+y, -z).
 * - Receiver's knees extend gently across to proposer's right side (+x, -y).
 */
function buildCarryLocalQuaternion(): THREE.Quaternion {
  const yAxis = new THREE.Vector3(-0.8, 0.56, -0.21).normalize();
  const desiredZ = new THREE.Vector3(0.28, 0.82, -0.46).normalize();
  const zAxis = desiredZ
    .clone()
    .sub(yAxis.clone().multiplyScalar(desiredZ.dot(yAxis)))
    .normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  const mat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  return new THREE.Quaternion().setFromRotationMatrix(mat);
}

export function buildGalleryScene(opts: GallerySceneOptions): GalleryController {
  const { container, photos, title, boyName, girlName, proposer, message, question } = opts;

  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 240);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  const isSoftwareGl = detectSoftwareGl(renderer.getContext());
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x17161a);
  scene.fog = new THREE.FogExp2(0x17161a, 0.02);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.28;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 60);

  // ========================
  // WARM EVENING MUSEUM LIGHTS
  // ========================
  scene.add(new THREE.HemisphereLight(0xf6dce8, 0x261d24, 0.66));

  const keyLight = new THREE.DirectionalLight(0xffe1c4, 0.96);
  keyLight.position.set(-3.2, 6.2, 4.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 22;
  keyLight.shadow.camera.left = -9;
  keyLight.shadow.camera.right = 9;
  keyLight.shadow.camera.top = 9;
  keyLight.shadow.camera.bottom = -9;
  keyLight.shadow.bias = -0.0008;
  scene.add(keyLight);

  const plaquePool = new THREE.PointLight(0xffdfbf, 12, 12, 1.6);
  plaquePool.position.set(PLAQUE_POS.x, 3.6, PLAQUE_POS.z + 2.2);
  scene.add(plaquePool);

  const westPool = new THREE.PointLight(0xffe0be, 9.8, 12, 1.65);
  westPool.position.set(-4.6, 3.4, 0);
  scene.add(westPool);

  const backRightPool = new THREE.PointLight(0xffe0be, 8.6, 11, 1.65);
  backRightPool.position.set(3.8, 3.4, -4.6);
  scene.add(backRightPool);

  const stagePinkLight = new THREE.PointLight(0xff9bc2, 14.5, 11, 1.45);
  stagePinkLight.position.set(STAGE_CENTER.x + 0.2, 2.85, STAGE_CENTER.y);
  scene.add(stagePinkLight);

  const centerFill = new THREE.PointLight(0xf3d4e3, 5.2, 13, 1.8);
  centerFill.position.set(0, 3.9, 1.2);
  scene.add(centerFill);

  // ========================
  // SHARED TEXTURES & MATERIALS
  // ========================
  const woodTex = createWoodFloorTextures(maxAniso);
  const plasterTex = createPlasterWallTexture(maxAniso);
  const carpetTex = createCarpetTexture(maxAniso);
  const shadowTex = createContactShadowTexture();
  const medallionTex = createMedallionTexture(maxAniso);
  const petalTex = createPetalTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x5c4234,
    map: woodTex.map,
    roughnessMap: woodTex.roughnessMap,
    roughness: 0.46,
    metalness: 0.08,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x2c2329,
    map: plasterTex,
    roughness: 0.88,
    metalness: 0.02,
  });

  const wainscotMat = new THREE.MeshStandardMaterial({
    color: 0x1d161a,
    roughness: 0.72,
    metalness: 0.06,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x151216,
    roughness: 0.92,
    metalness: 0.02,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4aa63,
    roughness: 0.28,
    metalness: 0.82,
  });

  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: 0x2b1d17,
    roughness: 0.44,
    metalness: 0.14,
  });

  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0x501c31,
    roughness: 0.88,
    metalness: 0.04,
  });

  const matBoardMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee6,
    roughness: 0.94,
    metalness: 0,
  });

  const lightConeMat = new THREE.MeshBasicMaterial({
    color: 0xffe0b8,
    transparent: true,
    opacity: 0.048,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const bulbEmissiveMat = new THREE.MeshBasicMaterial({ color: 0xffe9c7 });

  // ========================
  // GALLERY ARCHITECTURE
  // ========================
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ROOM_H;
  scene.add(ceiling);

  for (let bx = -4; bx <= 4; bx += 4) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, ROOM_D), wainscotMat);
    beam.position.set(bx, ROOM_H - 0.1, 0);
    scene.add(beam);
  }
  for (let bz = -3.75; bz <= 3.75; bz += 3.75) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.18, 0.24), wainscotMat);
    beam.position.set(0, ROOM_H - 0.09, bz);
    scene.add(beam);
  }

  [
    { x: -5.4, z: 0, w: 0.08, d: 11.4 },
    { x: 0, z: -5.2, w: 11.8, d: 0.08 },
    { x: 5.4, z: -1.4, w: 0.08, d: 8.6 },
  ].forEach((r) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.08, r.d), brassMat);
    rail.position.set(r.x, ROOM_H - 0.26, r.z);
    scene.add(rail);
  });

  const addWall = (w: number, d: number, x: number, z: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, 0, z);
    wg.rotation.y = rotY;

    const main = new THREE.Mesh(new THREE.BoxGeometry(w, ROOM_H, d), wallMat);
    main.position.y = ROOM_H / 2;
    main.receiveShadow = true;
    wg.add(main);

    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.88, d + 0.05), wainscotMat);
    wainscot.position.y = 0.44;
    wg.add(wainscot);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d + 0.09), brassMat);
    rail.position.y = 0.89;
    wg.add(rail);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d + 0.09), wainscotMat);
    cornice.position.y = ROOM_H - 0.08;
    wg.add(cornice);

    scene.add(wg);
  };

  addWall(ROOM_W, 0.18, 0, -ROOM_D / 2, 0);
  addWall(ROOM_W, 0.18, 0, ROOM_D / 2, Math.PI);
  addWall(ROOM_D, 0.18, -ROOM_W / 2, 0, Math.PI / 2);
  addWall(ROOM_D, 0.18, ROOM_W / 2, 0, -Math.PI / 2);

  // Subtle floor tap-to-walk target ring
  const walkRingMat = new THREE.MeshBasicMaterial({
    color: 0xffa6c4,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const walkRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 32), walkRingMat);
  walkRing.rotation.x = -Math.PI / 2;
  walkRing.position.y = 0.03;
  scene.add(walkRing);
  let walkRingTimer = 0;

  // Velvet aisle runner toward proposal stage
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.55),
    new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.84, metalness: 0.05 }),
  );
  runner.rotation.x = -Math.PI / 2;
  runner.rotation.z = Math.PI / 2;
  runner.position.set(0.35, 0.018, STAGE_CENTER.y);
  runner.receiveShadow = true;
  scene.add(runner);

  const medallion = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({
      map: medallionTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  medallion.rotation.x = -Math.PI / 2;
  medallion.position.set(-0.3, 0.014, -1.6);
  scene.add(medallion);

  addMuseumBench(scene, -0.3, -2.1, 0, darkFrameMat, velvetMat, brassMat);
  addMuseumBench(scene, -2.6, 3.6, Math.PI * 0.12, darkFrameMat, velvetMat, brassMat);

  addCornerPlanter(scene, -6.9, -6.4, 1.05, brassMat);
  addCornerPlanter(scene, 6.8, -6.4, 0.98, brassMat);
  addCornerPlanter(scene, -6.9, 6.3, 0.92, brassMat);
  addCornerPlanter(scene, 6.8, 5.8, 0.95, brassMat);

  // ========================
  // INTERACTIVE TARGETS (PAINTINGS + PLAQUE + FLOOR)
  // ========================
  const interactiveMeshes: { mesh: THREE.Object3D; type: 'photo' | 'plaque'; photo?: GalleryPhoto }[] = [];

  const receiverName = proposer === 'girl' ? boyName : girlName;
  const senderName = proposer === 'girl' ? girlName : boyName;

  const signTex = createSignTexture(title, `${boyName} ও ${girlName}`, maxAniso);
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.85, 0.66),
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.4,
      metalness: 0.12,
      emissive: 0x3b1a29,
      emissiveMap: signTex,
      emissiveIntensity: 0.35,
    }),
  );
  signMesh.position.set(PLAQUE_POS.x, 3.55, PLAQUE_POS.z);
  scene.add(signMesh);

  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.copy(PLAQUE_POS);

  const plaqueOuter = new THREE.Mesh(new THREE.BoxGeometry(2.88, 1.94, 0.1), darkFrameMat);
  plaqueOuter.position.z = -0.04;
  plaqueOuter.castShadow = true;
  plaqueGroup.add(plaqueOuter);

  const plaqueGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.74, 0.08), brassMat);
  plaqueGoldTrim.position.z = -0.015;
  plaqueGroup.add(plaqueGoldTrim);

  const plaqueTex = createDarkPlaqueTexture(receiverName, message, senderName, maxAniso);
  const plaqueFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.58, 1.66),
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.42,
      metalness: 0.06,
      emissive: 0xffffff,
      emissiveMap: plaqueTex,
      emissiveIntensity: 0.24,
    }),
  );
  plaqueFace.position.z = 0.03;
  plaqueGroup.add(plaqueFace);

  [-0.75, 0.75].forEach((ox) => {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 12), brassMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(ox, 1.12, 0.28);
    plaqueGroup.add(bar);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.04), bulbEmissiveMat);
    bulb.position.set(ox, 1.095, 0.28);
    plaqueGroup.add(bulb);
  });

  const plaqueCone = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3.6, 20, 1, true), lightConeMat);
  plaqueCone.position.set(0, 0.75, 0.75);
  plaqueCone.rotation.x = 0.2;
  plaqueGroup.add(plaqueCone);

  scene.add(plaqueGroup);
  interactiveMeshes.push({ mesh: plaqueFace, type: 'plaque' });

  // Framed Gallery Memories
  const textureLoader = new THREE.TextureLoader();
  textureLoader.setCrossOrigin('anonymous');
  const loadedTextures: THREE.Texture[] = [];
  const activePhotos = photos.slice(0, PHOTO_SLOTS.length);

  activePhotos.forEach((photo, idx) => {
    const slot = PHOTO_SLOTS[idx];
    const fg = new THREE.Group();
    fg.position.set(slot.x, slot.y, slot.z);
    fg.rotation.y = slot.rotY;

    const outer = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.52, 0.09), darkFrameMat);
    outer.position.z = -0.035;
    outer.castShadow = true;
    fg.add(outer);

    const gold = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.36, 0.06), brassMat);
    gold.position.z = -0.01;
    fg.add(gold);

    const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.28), matBoardMat);
    mat.position.z = 0.025;
    fg.add(mat);

    const artMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.04,
      emissive: 0x35252b,
      emissiveIntensity: 0.16,
    });
    const art = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.08), artMat);
    art.position.z = 0.032;
    fg.add(art);

    textureLoader.load(
      photo.url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        const img = tex.image as HTMLImageElement | undefined;
        if (img && img.width > 0 && img.height > 0) {
          const imgAspect = img.width / img.height;
          const frameAspect = 1.5 / 1.08;
          if (imgAspect > frameAspect) {
            const scale = frameAspect / imgAspect;
            tex.repeat.set(scale, 1);
            tex.offset.set((1 - scale) / 2, 0);
          } else {
            const scale = imgAspect / frameAspect;
            tex.repeat.set(1, scale);
            tex.offset.set(0, (1 - scale) / 2);
          }
        }
        artMat.map = tex;
        artMat.emissiveMap = tex;
        artMat.emissive.setHex(0xffffff);
        artMat.emissiveIntensity = 0.18;
        artMat.needsUpdate = true;
        loadedTextures.push(tex);
      },
      undefined,
      () => {
        artMat.color.setHex(0x6e4356);
      },
    );

    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.24), brassMat);
    lampArm.position.set(0, 0.94, 0.12);
    fg.add(lampArm);

    const lampBar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 10), brassMat);
    lampBar.rotation.z = Math.PI / 2;
    lampBar.position.set(0, 0.94, 0.25);
    fg.add(lampBar);

    const lampGlow = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.03), bulbEmissiveMat);
    lampGlow.position.set(0, 0.916, 0.25);
    fg.add(lampGlow);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.18, 2.75, 16, 1, true), lightConeMat);
    cone.position.set(0, 0.56, 0.52);
    cone.rotation.x = 0.2;
    fg.add(cone);

    scene.add(fg);
    interactiveMeshes.push({ mesh: art, type: 'photo', photo });
  });

  // ========================
  // PROPOSAL STAGE PAVILION & GLOWING SCREEN
  // ========================
  const stageGroup = new THREE.Group();
  stageGroup.position.set(STAGE_CENTER.x, 0, STAGE_CENTER.y);

  const stageBase = new THREE.Mesh(
    new THREE.CylinderGeometry(STAGE_RADIUS, STAGE_RADIUS + 0.12, STAGE_HEIGHT, 48),
    new THREE.MeshStandardMaterial({ color: 0x3b242c, roughness: 0.42, metalness: 0.15 }),
  );
  stageBase.position.y = STAGE_HEIGHT / 2;
  stageBase.receiveShadow = true;
  stageBase.castShadow = true;
  stageGroup.add(stageBase);

  const stageRim = new THREE.Mesh(
    new THREE.TorusGeometry(STAGE_RADIUS - 0.03, 0.038, 12, 64),
    new THREE.MeshStandardMaterial({
      color: 0xffc7d8,
      emissive: 0xff6b9e,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.4,
    }),
  );
  stageRim.rotation.x = Math.PI / 2;
  stageRim.position.y = STAGE_HEIGHT + 0.015;
  stageGroup.add(stageRim);

  const stageInner = new THREE.Mesh(
    new THREE.RingGeometry(1.38, 1.44, 48),
    new THREE.MeshBasicMaterial({
      color: 0xf4c77e,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    }),
  );
  stageInner.rotation.x = -Math.PI / 2;
  stageInner.position.y = STAGE_HEIGHT + 0.01;
  stageGroup.add(stageInner);

  const archGroup = new THREE.Group();
  archGroup.position.set(2.35, STAGE_HEIGHT, 0);
  archGroup.rotation.y = -Math.PI / 2;

  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.055, 14, 48, Math.PI), brassMat);
  arch.position.y = 0.72;
  archGroup.add(arch);

  [-2.05, 2.05].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.76, 12), brassMat);
    post.position.set(px, 0.36, 0);
    archGroup.add(post);
  });

  const archBulbMeshes: THREE.Mesh[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 10, 10),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffe4b8 : 0xffb3cd }),
    );
    bulb.position.set(Math.cos(a) * 2.05, 0.72 + Math.sin(a) * 2.05, 0.04);
    archGroup.add(bulb);
    archBulbMeshes.push(bulb);
  }
  stageGroup.add(archGroup);

  // Pulsing concentric rose-gold Goal Beacon on Proposal Stage floor
  const goalPulseMat = new THREE.MeshBasicMaterial({
    color: 0xff8bb4,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const goalPulseRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 48), goalPulseMat);
  goalPulseRing.rotation.x = -Math.PI / 2;
  goalPulseRing.position.y = STAGE_HEIGHT + 0.03;
  stageGroup.add(goalPulseRing);

  // Floating glowing 3D heart beacon hovering over the goal stage
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.2);
  heartShape.bezierCurveTo(0.28, -0.02, 0.28, 0.24, 0, 0.12);
  heartShape.bezierCurveTo(-0.28, 0.24, -0.28, -0.02, 0, -0.2);
  const goalHeart = new THREE.Mesh(
    new THREE.ExtrudeGeometry(heartShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }),
    new THREE.MeshStandardMaterial({
      color: 0xff7da8,
      emissive: 0xff4585,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.35,
    }),
  );
  goalHeart.position.set(0, 2.38, 0);
  stageGroup.add(goalHeart);

  scene.add(stageGroup);

  // Sequential glowing stepping-stone guide orbs along velvet aisle runner leading to Proposal Stage
  const guideOrbMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffb3cd, transparent: true, opacity: 0.65 }),
    );
    orb.position.set(-1.3 + i * 0.62, 0.055, STAGE_CENTER.y);
    scene.add(orb);
    guideOrbMeshes.push(orb);
  }

  const screenTex = createProposalScreenTexture(
    title,
    question,
    `${boyName} ❤️ ${girlName}`,
    maxAniso,
  );
  const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.48, 3.88), darkFrameMat);
  screenFrame.position.set(ROOM_W / 2 - 0.16, 2.26, STAGE_CENTER.y);
  scene.add(screenFrame);

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.64, 2.28),
    new THREE.MeshStandardMaterial({
      map: screenTex,
      roughness: 0.28,
      metalness: 0.08,
      emissive: 0xffffff,
      emissiveMap: screenTex,
      emissiveIntensity: 0.56,
    }),
  );
  screenMesh.position.set(ROOM_W / 2 - 0.24, 2.26, STAGE_CENTER.y);
  screenMesh.rotation.y = -Math.PI / 2;
  scene.add(screenMesh);

  // ========================
  // FLOATING GOLDEN DUST + ROSE PETALS
  // ========================
  const petalCount = isSoftwareGl ? 36 : 72;
  const petalGeo = new THREE.PlaneGeometry(0.11, 0.14);
  const petalMat = new THREE.MeshBasicMaterial({
    map: petalTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    opacity: 0.78,
  });
  const petals: {
    mesh: THREE.Mesh;
    vy: number;
    drift: number;
    phase: number;
    baseX: number;
    baseZ: number;
  }[] = [];

  for (let i = 0; i < petalCount; i++) {
    const m = new THREE.Mesh(petalGeo, petalMat);
    const baseX = (Math.random() - 0.5) * (ROOM_W - 2.4);
    const baseZ = (Math.random() - 0.5) * (ROOM_D - 2.4);
    m.position.set(baseX, Math.random() * 4.2 + 0.3, baseZ);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    scene.add(m);
    petals.push({
      mesh: m,
      vy: 0.24 + Math.random() * 0.22,
      drift: 0.3 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      baseX,
      baseZ,
    });
  }

  const dustCount = isSoftwareGl ? 40 : 90;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * (ROOM_W - 1.5);
    dustPos[i * 3 + 1] = 0.6 + Math.random() * 3.6;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * (ROOM_D - 1.5);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      color: 0xffd7a8,
      size: 0.055,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(dustPoints);

  // ========================
  // ARTICULATED COUPLE CHARACTERS
  // ========================
  const { boy, girl } = createCouple(shadowTex, {
    boyName,
    girlName,
    proposer,
    maxAniso,
  });

  const proposerChar: CoupleCharacter = proposer === 'girl' ? girl : boy;
  const receiverChar: CoupleCharacter = proposer === 'girl' ? boy : girl;
  const proposerScale = proposer === 'boy' ? 1.07 : 1.0;
  const receiverScale = proposer === 'boy' ? 1.0 : 1.07;

  // Start gracefully in center gallery facing the plaque & framed memories
  proposerChar.group.position.set(-0.68, 0, 1.35);
  proposerChar.yaw = Math.PI;
  proposerChar.targetYaw = Math.PI;

  receiverChar.group.position.set(0.05, 0, 1.35);
  receiverChar.yaw = Math.PI;
  receiverChar.targetYaw = Math.PI;

  scene.add(boy.group);
  scene.add(girl.group);

  // Pre-computed exact bridal carry attachment basis
  const carryLocalQuat = buildCarryLocalQuaternion();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const pYawQuat = new THREE.Quaternion();
  const finalCarryQuat = new THREE.Quaternion();
  const hipPocketLocal = new THREE.Vector3(0.24, 1.04 * proposerScale, 0.32 * proposerScale);
  const desiredHipWorld = new THREE.Vector3();
  const receiverHipOffsetLocal = new THREE.Vector3(0, 0.86 * receiverScale, 0);
  const receiverHipOffsetWorld = new THREE.Vector3();
  const carryTargetPos = new THREE.Vector3();

  // ========================
  // 360° ORBIT + ZOOM + POINTER + KEYBOARD INPUT
  // ========================
  let camYaw = 0.0; // 0 = camera sits +z looking toward -z (full 360° unconstrained!)
  let camPitch = 0.28; // elevation radians
  let camDist = 4.65; // scroll / pinch zoom distance
  let targetCamYaw = camYaw;
  let targetCamPitch = camPitch;
  let targetCamDist = camDist;

  // Smooth orbit focus anchor
  const focusPos = new THREE.Vector3(-0.3, 1.32, 1.35);
  const smoothCamPos = new THREE.Vector3(0, 2.5, 5.8);

  // Walk input states (WASD + Arrows + Joystick + Tap-to-walk)
  const keys = new Set<string>();
  let joyX = 0;
  let joyY = 0;
  let tapWalkTarget: THREE.Vector3 | null = null;
  let nearbyCaption = '';
  let lastNearbyIdx = -1;

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keys.add(k);
      tapWalkTarget = null;
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.key.toLowerCase());
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Multi-touch pinch zoom + single pointer 360° drag + click/tap detection
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const activePointers = new Map<number, { x: number; y: number }>();
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let lastPinchDist = 0;

  const onPointerDown = (e: PointerEvent) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
    } else if (activePointers.size === 2) {
      isDragging = false;
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 0) {
        const delta = (lastPinchDist - dist) * 0.015;
        targetCamDist = THREE.MathUtils.clamp(targetCamDist + delta, 1.9, 7.6);
      }
      lastPinchDist = dist;
      return;
    }

    if (isDragging && activePointers.size === 1) {
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      // Full unconstrained 360° horizontal orbit!
      targetCamYaw -= dx * 0.0068;
      targetCamPitch = THREE.MathUtils.clamp(targetCamPitch + dy * 0.0052, 0.08, 0.96);
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    const wasSingle = activePointers.size === 1 && isDragging;
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = 0;
    if (activePointers.size === 0) isDragging = false;

    if (wasSingle) {
      const travel = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
      if (travel < 9) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);

        // 1. Check paintings & plaque click
        const targets = interactiveMeshes.map((i) => i.mesh);
        const hits = raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const match = interactiveMeshes.find((i) => i.mesh === hitObj);
          if (match?.type === 'photo' && match.photo) {
            opts.onPhotoClick?.(match.photo);
            return;
          } else if (match?.type === 'plaque') {
            opts.onPlaqueClick?.();
            return;
          }
        }

        // 2. Otherwise tap-floor-to-walk in explore / carry mode!
        if (phase === 'explore' || phase === 'carry') {
          const floorHits = raycaster.intersectObjects([floor, stageBase], false);
          if (floorHits.length > 0) {
            const pt = floorHits[0].point.clone();
            clampToRoom(pt);
            tapWalkTarget = pt;
            walkRing.position.set(pt.x, getFloorHeight(pt.x, pt.z) + 0.035, pt.z);
            walkRingTimer = 1.0;
          }
        }
      }
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    targetCamDist = THREE.MathUtils.clamp(targetCamDist + e.deltaY * 0.0042, 1.9, 7.6);
  };

  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

  // ========================
  // STATE MACHINE
  // ========================
  let phase: WalkthroughPhase = 'explore';
  let carrying = false;
  let carryBlend = 0; // 0 = standing separately, 1 = cradled in arms
  let plaqueOpen = false;
  let proposalOpen = false;
  let accepted = false;
  let goalReachedOnce = false;
  let celebrationBoost = 1.0;
  let phaseTime = 0;

  let goalDistance = Math.hypot(
    proposerChar.group.position.x - STAGE_CENTER.x,
    proposerChar.group.position.z - STAGE_CENTER.y,
  );
  let goalArrowDeg = 0;
  let notification = 'ছবিগুলো ঘুরে দেখো — শেষে ডান পাশের গোলাপি মঞ্চে গেলে সারপ্রাইজ শুরু হবে ❤️';
  let notifTimer = 6.5;

  let proposerBubble = '';
  let receiverBubble = 'হাত ধরে ঘুরে দেখো 🥹';
  let bubbleTimer = 4.2;

  const boyHeadTmp = new THREE.Vector3();
  const girlHeadTmp = new THREE.Vector3();
  const desiredFocus = new THREE.Vector3();
  const camOffset = new THREE.Vector3();
  const desiredCam = new THREE.Vector3();

  const emitSnapshot = () => {
    opts.onSnapshot({
      phase,
      currentIndex: lastNearbyIdx,
      totalPhotos: activePhotos.length,
      caption: nearbyCaption,
      paused: false,
      progress: 0,
      plaqueOpen,
      proposalOpen,
      accepted,
      carrying,
      goalDistance: Number(goalDistance.toFixed(1)),
      goalArrowDeg,
      notification,
    });
  };

  const showNotification = (msg: string, duration = 4.8) => {
    notification = msg;
    notifTimer = duration;
    emitSnapshot();
  };

  const showBubbles = (forProposer: string, forReceiver: string, duration = 4.0) => {
    proposerBubble = forProposer;
    receiverBubble = forReceiver;
    bubbleTimer = duration;
  };

  const moveCharToward = (
    char: CoupleCharacter,
    tx: number,
    tz: number,
    speed: number,
    dt: number,
  ): boolean => {
    const dx = tx - char.group.position.x;
    const dz = tz - char.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.08) {
      char.group.position.x = tx;
      char.group.position.z = tz;
      char.group.position.y = getFloorHeight(tx, tz);
      char.speed = 0;
      return true;
    }
    const step = Math.min(dist, speed * dt);
    char.group.position.x += (dx / dist) * step;
    char.group.position.z += (dz / dist) * step;
    clampToRoom(char.group.position);
    char.group.position.y = getFloorHeight(char.group.position.x, char.group.position.z);
    char.targetYaw = Math.atan2(dx, dz);
    char.speed = speed;
    char.pose = 'walk';
    return false;
  };

  const setDownFromCarry = () => {
    carrying = false;
    receiverChar.freeTransform = false;
    receiverChar.group.rotation.order = 'XYZ';
    // Gently place partner right beside proposer on the floor
    const sideX = Math.cos(proposerChar.yaw) * 0.68;
    const sideZ = -Math.sin(proposerChar.yaw) * 0.68;
    receiverChar.group.position.set(
      proposerChar.group.position.x + sideX,
      getFloorHeight(proposerChar.group.position.x + sideX, proposerChar.group.position.z + sideZ),
      proposerChar.group.position.z + sideZ,
    );
    clampToRoom(receiverChar.group.position);
    receiverChar.targetYaw = proposerChar.yaw;
    receiverChar.pose = 'idle';
    proposerChar.pose = 'idle';
    proposerChar.speed = 0;
  };

  const toggleCarry = () => {
    if (phase === 'proposing' || phase === 'kneeling' || phase === 'walk_to_stage') {
      return;
    }
    if (carrying) {
      setDownFromCarry();
      phase = 'explore';
      showBubbles('', 'খুব ভালো লাগলো! 🥰', 3.2);
      emitSnapshot();
      return;
    }
    // Start realistic romantic bridal carry!
    accepted = false;
    proposalOpen = false;
    plaqueOpen = false;
    if (proposerChar.ringBox) proposerChar.ringBox.visible = false;
    carrying = true;
    carryBlend = 0;
    phase = 'carry';
    phaseTime = 0;
    receiverChar.freeTransform = true;
    proposerChar.pose = 'carry';
    receiverChar.pose = 'held';
    // Softly frame closer to admire the romantic lift (user can still 360° orbit & zoom anytime!)
    targetCamDist = 2.85;
    targetCamPitch = 0.22;
    targetCamYaw = proposerChar.yaw + 0.52;
    showBubbles('আমার পৃথিবীটা আমার কোলে ❤️', 'এই… কী করছো?! 😳❤️', 4.5);
    showNotification('কোলে নিয়েছো! এখন ৩৬০° ঘুরে দেখো বা গোলাপি মঞ্চে চলো 🥰', 4.6);
  };

  const beginProposal = () => {
    if (carrying) setDownFromCarry();
    tapWalkTarget = null;
    plaqueOpen = false;
    proposalOpen = false;
    goalReachedOnce = true;
    phase = 'walk_to_stage';
    phaseTime = 0;
    showBubbles('শেষে একটা সারপ্রাইজ আছে 🎁', '', 3.5);
    showNotification('সারপ্রাইজ মঞ্চের দিকে যাচ্ছে… 💍', 4.0);
  };

  const beginKneeling = () => {
    phase = 'kneeling';
    phaseTime = 0;
    proposerChar.group.position.set(STAGE_CENTER.x - 0.65, STAGE_HEIGHT, STAGE_CENTER.y);
    proposerChar.yaw = Math.PI / 2;
    proposerChar.targetYaw = Math.PI / 2;
    proposerChar.pose = 'kneel';
    proposerChar.speed = 0;

    receiverChar.group.position.set(STAGE_CENTER.x + 0.68, STAGE_HEIGHT, STAGE_CENTER.y);
    receiverChar.yaw = -Math.PI / 2;
    receiverChar.targetYaw = -Math.PI / 2;
    receiverChar.pose = 'wow';
    receiverChar.speed = 0;

    // Nice side view framing both characters + glowing Proposal Screen
    targetCamYaw = 0.08;
    targetCamPitch = 0.22;
    targetCamDist = 3.9;
    showBubbles('প্লিজ হ্যাঁ বলো 🥺', 'ও মাই গড!!! 😭', 4.6);
    opts.onProposalStart?.();
    emitSnapshot();
  };

  const beginHug = () => {
    if (carrying) setDownFromCarry();
    accepted = true;
    celebrationBoost = 2.85;
    phase = 'hugging';
    phaseTime = 0;
    if (proposerChar.ringBox) proposerChar.ringBox.visible = false;
    targetCamYaw = 0.25;
    targetCamPitch = 0.2;
    targetCamDist = 2.65;
    showBubbles('ভালোবাসি, সারাজীবন! ❤️', 'হ্যাঁ!!! 💍', 5.0);
    emitSnapshot();
  };

  const triggerAcceptedNo = () => {
    accepted = false;
    phase = 'accepted_no';
    phaseTime = 0;
    if (proposerChar.ringBox) proposerChar.ringBox.visible = false;
    proposerChar.pose = 'calm';
    receiverChar.pose = 'calm';
    showBubbles('তোমার সিদ্ধান্তকে সম্মান করি', '', 4.0);
    emitSnapshot();
  };

  const resetToExplore = () => {
    if (carrying) setDownFromCarry();
    phase = 'explore';
    phaseTime = 0;
    tapWalkTarget = null;
    plaqueOpen = false;
    proposalOpen = false;
    accepted = false;
    goalReachedOnce = false;
    celebrationBoost = 1.0;
    if (proposerChar.ringBox) proposerChar.ringBox.visible = false;
    proposerChar.group.position.set(-0.68, 0, 1.35);
    proposerChar.yaw = Math.PI;
    proposerChar.targetYaw = Math.PI;
    proposerChar.pose = 'idle';
    proposerChar.speed = 0;
    receiverChar.group.position.set(0.05, 0, 1.35);
    receiverChar.yaw = Math.PI;
    receiverChar.targetYaw = Math.PI;
    receiverChar.pose = 'idle';
    receiverChar.speed = 0;
    targetCamYaw = 0;
    targetCamPitch = 0.28;
    targetCamDist = 4.65;
    showBubbles('', 'হাত ধরে ঘুরে দেখো 🥹', 4.0);
    showNotification('ছবিগুলো ঘুরে দেখো — শেষে ডান পাশের গোলাপি মঞ্চে গেলে সারপ্রাইজ শুরু হবে ❤️', 6.5);
  };

  // Emit initial snapshot
  emitSnapshot();

  // ========================
  // ANIMATION LOOP
  // ========================
  let disposed = false;
  let rafId = 0;
  let lastTs = performance.now();
  let totalTime = 0;

  const projectBubble = (
    char: CoupleCharacter,
    text: string,
    outVec: THREE.Vector3,
    vw: number,
    vh: number,
  ) => {
    if (!text) return { visible: false, x: 0, y: 0, text: '' };
    char.getHeadWorldPos(outVec, 0.92);
    outVec.project(camera);
    const inFront = outVec.z >= -1 && outVec.z <= 1;
    if (!inFront) return { visible: false, x: 0, y: 0, text };
    const x = THREE.MathUtils.clamp((outVec.x * 0.5 + 0.5) * vw, 72, vw - 72);
    const y = THREE.MathUtils.clamp((-outVec.y * 0.5 + 0.5) * vh, 68, vh - 120);
    return { visible: true, x, y, text };
  };

  const animate = (ts: number) => {
    if (disposed) return;
    const rawDt = (ts - lastTs) / 1000;
    lastTs = ts;
    const dt = Math.min(rawDt, 0.05);
    totalTime += dt;

    if (bubbleTimer > 0) {
      bubbleTimer -= dt;
      if (bubbleTimer <= 0) {
        proposerBubble = '';
        receiverBubble = '';
      }
    }

    if (notifTimer > 0) {
      notifTimer -= dt;
      if (notifTimer <= 0 && notification) {
        notification = '';
        emitSnapshot();
      }
    }

    // Animate Proposal Stage Goal Beacon & aisle guide orbs
    const showGoalBeacon = (phase === 'explore' || phase === 'carry') && !goalReachedOnce;
    goalPulseRing.visible = showGoalBeacon;
    goalHeart.visible = showGoalBeacon;
    if (showGoalBeacon) {
      const wave = (totalTime * 0.9) % 1;
      goalPulseRing.scale.setScalar(0.65 + wave * 1.15);
      goalPulseMat.opacity = (1 - wave) * 0.78;
      goalHeart.position.y = 2.38 + Math.sin(totalTime * 2.4) * 0.14;
      goalHeart.rotation.y = totalTime * 1.35;
    }
    guideOrbMeshes.forEach((orb, idx) => {
      orb.visible = showGoalBeacon;
      if (showGoalBeacon) {
        const pulse = 0.32 + Math.max(0, Math.sin(totalTime * 4.2 - idx * 0.85)) * 0.68;
        (orb.material as THREE.MeshBasicMaterial).opacity = pulse;
        orb.scale.setScalar(0.8 + pulse * 0.45);
      }
    });

    if (walkRingTimer > 0) {
      walkRingTimer = Math.max(0, walkRingTimer - dt * 1.4);
      walkRingMat.opacity = walkRingTimer * 0.8;
      walkRing.scale.setScalar(1 + (1 - walkRingTimer) * 0.85);
    }

    // Subtle bulb warm shimmer on proposal arch
    archBulbMeshes.forEach((b, i) => {
      const pulse = 0.85 + Math.sin(totalTime * 2.6 + i * 0.65) * 0.15;
      b.scale.setScalar(pulse * (accepted ? 1.25 : 1));
    });

    // Rose petals falling gently
    for (const p of petals) {
      p.mesh.position.y -= p.vy * celebrationBoost * dt;
      p.mesh.position.x = p.baseX + Math.sin(totalTime * p.drift + p.phase) * 0.42;
      p.mesh.position.z = p.baseZ + Math.cos(totalTime * p.drift * 0.8 + p.phase) * 0.34;
      p.mesh.rotation.x += dt * 0.85 * celebrationBoost;
      p.mesh.rotation.y += dt * 1.1;
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 4.35 + Math.random() * 0.4;
      }
    }
    dustPoints.rotation.y = totalTime * 0.025;

    // Read unified walk input from keyboard OR mobile joystick
    let moveRight = joyX;
    let moveFwd = joyY;
    if (keys.has('w') || keys.has('arrowup')) moveFwd += 1;
    if (keys.has('s') || keys.has('arrowdown')) moveFwd -= 1;
    if (keys.has('d') || keys.has('arrowright')) moveRight += 1;
    if (keys.has('a') || keys.has('arrowleft')) moveRight -= 1;
    const mag = Math.hypot(moveRight, moveFwd);
    if (mag > 1) {
      moveRight /= mag;
      moveFwd /= mag;
    }

    // If user actively walks during kneeling/hug/accepted_no, smoothly return to free-roam explore!
    if (
      mag > 0.12 &&
      (phase === 'hugging' || phase === 'celebrating' || phase === 'accepted_no')
    ) {
      phase = 'explore';
      proposalOpen = false;
      emitSnapshot();
    }

    // ========================
    // PHASE LOGIC
    // ========================
    phaseTime += dt;

    if (phase === 'explore' || phase === 'carry') {
      const walkSpeed = carrying ? 1.85 : 2.65;

      if (mag > 0.08) {
        // Walk relative to current 360° camera orientation!
        const sinY = Math.sin(camYaw);
        const cosY = Math.cos(camYaw);
        const worldDX = moveRight * cosY - moveFwd * sinY;
        const worldDZ = -moveRight * sinY - moveFwd * cosY;

        proposerChar.group.position.x += worldDX * walkSpeed * dt;
        proposerChar.group.position.z += worldDZ * walkSpeed * dt;
        clampToRoom(proposerChar.group.position);
        proposerChar.group.position.y = getFloorHeight(
          proposerChar.group.position.x,
          proposerChar.group.position.z,
        );
        proposerChar.targetYaw = Math.atan2(worldDX, worldDZ);
        proposerChar.speed = walkSpeed * Math.min(1, mag);
        proposerChar.pose = carrying ? 'carry' : 'walk';
        tapWalkTarget = null;
      } else if (tapWalkTarget) {
        const arrived = moveCharToward(
          proposerChar,
          tapWalkTarget.x,
          tapWalkTarget.z,
          walkSpeed,
          dt,
        );
        if (carrying) proposerChar.pose = 'carry';
        if (arrived) {
          tapWalkTarget = null;
          proposerChar.speed = 0;
          proposerChar.pose = carrying ? 'carry' : 'idle';
        }
      } else {
        proposerChar.speed = 0;
        proposerChar.pose = carrying ? 'carry' : 'idle';
      }

      if (carrying) {
        // Smooth anatomical hip-anchored bridal carry transform!
        carryBlend = Math.min(1, carryBlend + dt * 1.9);
        const ease = 1 - Math.pow(1 - carryBlend, 3);

        pYawQuat.setFromAxisAngle(upAxis, proposerChar.yaw);
        finalCarryQuat.copy(pYawQuat).multiply(carryLocalQuat);

        // Exact pocket directly between proposer's cradled forearms
        const bob = Math.sin(totalTime * 2.4) * (proposerChar.speed > 0.15 ? 0.025 : 0.012);
        desiredHipWorld.copy(hipPocketLocal).applyQuaternion(pYawQuat).add(proposerChar.group.position);
        desiredHipWorld.y += bob;

        // Subtract receiver's rotated hip-to-feet vector so HIPS stay locked to hands!
        receiverHipOffsetWorld.copy(receiverHipOffsetLocal).applyQuaternion(finalCarryQuat);
        carryTargetPos.copy(desiredHipWorld).sub(receiverHipOffsetWorld);

        receiverChar.group.position.lerp(carryTargetPos, ease);
        receiverChar.group.quaternion.slerp(finalCarryQuat, ease);
        receiverChar.pose = 'held';
        receiverChar.speed = 0;
      } else {
        // Companion walks gently beside proposer hand-in-hand!
        const followOffX = Math.cos(proposerChar.yaw) * 0.72 - Math.sin(proposerChar.yaw) * 0.12;
        const followOffZ = -Math.sin(proposerChar.yaw) * 0.72 - Math.cos(proposerChar.yaw) * 0.12;
        const tx = proposerChar.group.position.x + followOffX;
        const tz = proposerChar.group.position.z + followOffZ;
        const dx = tx - receiverChar.group.position.x;
        const dz = tz - receiverChar.group.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.28) {
          const step = Math.min(dist, 2.55 * dt);
          receiverChar.group.position.x += (dx / dist) * step;
          receiverChar.group.position.z += (dz / dist) * step;
          clampToRoom(receiverChar.group.position);
          receiverChar.group.position.y = getFloorHeight(
            receiverChar.group.position.x,
            receiverChar.group.position.z,
          );
          receiverChar.targetYaw = Math.atan2(dx, dz);
          receiverChar.speed = 2.1;
          receiverChar.pose = 'walk';
        } else {
          receiverChar.speed = 0;
          receiverChar.pose = 'idle';
          if (proposerChar.speed < 0.1) {
            receiverChar.targetYaw = proposerChar.yaw;
          }
        }
      }

      // Check proximity to nearest framed painting to show subtle caption readout
      let foundIdx = -1;
      let bestD = 3.1;
      activePhotos.forEach((_, idx) => {
        const slot = PHOTO_SLOTS[idx];
        const d = Math.hypot(
          proposerChar.group.position.x - slot.standX,
          proposerChar.group.position.z - slot.standZ,
        );
        if (d < bestD) {
          bestD = d;
          foundIdx = idx;
        }
      });
      if (foundIdx !== lastNearbyIdx) {
        lastNearbyIdx = foundIdx;
        nearbyCaption = foundIdx >= 0 ? activePhotos[foundIdx].cap : '';
        emitSnapshot();
      }

      // Compute distance & exact 360° screen-relative directional arrow toward Proposal Stage Goal
      const gdx = STAGE_CENTER.x - proposerChar.group.position.x;
      const gdz = STAGE_CENTER.y - proposerChar.group.position.z;
      const newDist = Math.hypot(gdx, gdz);
      const cosC = Math.cos(camYaw);
      const sinC = Math.sin(camYaw);
      const screenRight = gdx * cosC - gdz * sinC;
      const screenFwd = -gdx * sinC - gdz * cosC;
      const newDeg = (Math.atan2(screenRight, screenFwd) * 180) / Math.PI;

      if (Math.abs(newDist - goalDistance) > 0.15 || Math.abs(newDeg - goalArrowDeg) > 6) {
        goalDistance = newDist;
        goalArrowDeg = newDeg;
        if (Math.floor(totalTime * 6) !== Math.floor((totalTime - dt) * 6)) {
          emitSnapshot();
        }
      }

      // AUTOMATIC PROPOSAL ON REACHING THE GLOWING GOAL STAGE!
      if (!goalReachedOnce && newDist < STAGE_RADIUS - 0.12) {
        goalReachedOnce = true;
        opts.onGoalReached?.();
        if (carrying) setDownFromCarry();
        tapWalkTarget = null;
        showNotification('তুমি সারপ্রাইজ মঞ্চে পৌঁছে গেছো! 💍', 5.0);
        beginKneeling();
      }
    } else if (phase === 'walk_to_stage') {
      const pDone = moveCharToward(proposerChar, STAGE_CENTER.x - 0.65, STAGE_CENTER.y, 2.45, dt);
      const rDone = moveCharToward(receiverChar, STAGE_CENTER.x + 0.68, STAGE_CENTER.y, 2.3, dt);
      if (pDone && rDone) {
        beginKneeling();
      }
    } else if (phase === 'kneeling') {
      proposerChar.targetYaw = Math.PI / 2;
      receiverChar.targetYaw = -Math.PI / 2;
      proposerChar.pose = phaseTime > 0.9 ? 'ring' : 'kneel';
      if (proposerChar.ringBox) proposerChar.ringBox.visible = phaseTime > 0.85;
      receiverChar.pose = phaseTime > 0.6 ? 'wow' : 'idle';
      if (phaseTime > 3.2) {
        phase = 'proposing';
        proposalOpen = true;
        emitSnapshot();
      }
    } else if (phase === 'hugging' || phase === 'celebrating') {
      const pDone = moveCharToward(proposerChar, STAGE_CENTER.x - 0.19, STAGE_CENTER.y, 1.4, dt);
      const rDone = moveCharToward(receiverChar, STAGE_CENTER.x + 0.19, STAGE_CENTER.y, 1.4, dt);
      if (pDone && rDone) {
        proposerChar.targetYaw = Math.PI / 2;
        receiverChar.targetYaw = -Math.PI / 2;
        if (proposer === 'girl') {
          proposerChar.pose = 'hugG';
          receiverChar.pose = 'hugB';
        } else {
          proposerChar.pose = 'hugB';
          receiverChar.pose = 'hugG';
        }
        if (phase === 'hugging') {
          phase = 'celebrating';
          emitSnapshot();
        }
      }
    }

    // Update character animations
    boy.updatePose(dt);
    girl.updatePose(dt);

    // ========================
    // 360° FREE-ORBIT CAMERA TRACKING
    // ========================
    camYaw = THREE.MathUtils.damp(camYaw, targetCamYaw, 9, dt);
    camPitch = THREE.MathUtils.damp(camPitch, targetCamPitch, 9, dt);
    camDist = THREE.MathUtils.damp(camDist, targetCamDist, 9, dt);

    if (carrying) {
      desiredFocus.set(
        proposerChar.group.position.x,
        proposerChar.group.position.y + 1.24,
        proposerChar.group.position.z,
      );
    } else {
      desiredFocus.set(
        (proposerChar.group.position.x + receiverChar.group.position.x) * 0.5,
        Math.max(proposerChar.group.position.y, receiverChar.group.position.y) + 1.26,
        (proposerChar.group.position.z + receiverChar.group.position.z) * 0.5,
      );
    }
    focusPos.lerp(desiredFocus, 1 - Math.exp(-dt * 6.5));

    const horizDist = Math.cos(camPitch) * camDist;
    camOffset.set(
      Math.sin(camYaw) * horizDist,
      Math.sin(camPitch) * camDist,
      Math.cos(camYaw) * horizDist,
    );

    desiredCam.copy(focusPos).add(camOffset);
    // Keep camera neatly inside the museum walls & above floor!
    desiredCam.x = THREE.MathUtils.clamp(desiredCam.x, -ROOM_W / 2 + 0.55, ROOM_W / 2 - 0.55);
    desiredCam.z = THREE.MathUtils.clamp(desiredCam.z, -ROOM_D / 2 + 0.55, ROOM_D / 2 - 0.55);
    desiredCam.y = THREE.MathUtils.clamp(desiredCam.y, 0.72, ROOM_H - 0.45);

    smoothCamPos.lerp(desiredCam, 1 - Math.exp(-dt * 8.5));
    camera.position.copy(smoothCamPos);
    camera.lookAt(focusPos);

    renderer.render(scene, camera);

    // Zero-GC 60fps floating speech bubble projection
    if (opts.onBubbleUpdate && !plaqueOpen && !proposalOpen) {
      const vw = container.clientWidth || width;
      const vh = container.clientHeight || height;
      const boyText = proposer === 'boy' ? proposerBubble : receiverBubble;
      const girlText = proposer === 'girl' ? proposerBubble : receiverBubble;
      opts.onBubbleUpdate({
        boy: projectBubble(boy, boyText, boyHeadTmp, vw, vh),
        girl: projectBubble(girl, girlText, girlHeadTmp, vw, vh),
      });
    } else if (opts.onBubbleUpdate) {
      opts.onBubbleUpdate({
        boy: { visible: false, x: 0, y: 0, text: '' },
        girl: { visible: false, x: 0, y: 0, text: '' },
      });
    }
  };

  let afterDrawTimer = 0;
  const tick = (ts: number) => {
    if (disposed) return;
    animate(ts);
    if (isSoftwareGl) {
      afterDrawTimer = window.setTimeout(() => {
        rafId = requestAnimationFrame(tick);
      }, 36);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  };
  rafId = requestAnimationFrame(tick);

  const onResize = () => {
    if (disposed) return;
    const nw = Math.max(container.clientWidth, 1);
    const nh = Math.max(container.clientHeight, 1);
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  };
  const ro = new ResizeObserver(onResize);
  ro.observe(container);

  const onLost = (e: Event) => {
    e.preventDefault();
    opts.onContextLost?.();
  };
  const onRestored = () => {
    opts.onContextRestored?.();
  };
  renderer.domElement.addEventListener('webglcontextlost', onLost);
  renderer.domElement.addEventListener('webglcontextrestored', onRestored);

  return {
    setMoveInput: (x: number, y: number) => {
      joyX = THREE.MathUtils.clamp(x, -1, 1);
      joyY = THREE.MathUtils.clamp(y, -1, 1);
      if (Math.hypot(joyX, joyY) > 0.1) tapWalkTarget = null;
    },
    toggleCarry,
    skipToProposal: beginProposal,
    jumpToMemory: (idx: number) => {
      if (carrying) setDownFromCarry();
      phase = 'explore';
      const slot = PHOTO_SLOTS[Math.max(0, Math.min(activePhotos.length - 1, idx))];
      if (slot) {
        tapWalkTarget = new THREE.Vector3(slot.standX, 0, slot.standZ);
        walkRing.position.set(slot.standX, 0.03, slot.standZ);
        walkRingTimer = 1.0;
        opts.onMemoryView?.(idx);
      }
    },
    openPlaque: () => {
      plaqueOpen = true;
      emitSnapshot();
    },
    proceedFromPlaque: () => {
      plaqueOpen = false;
      emitSnapshot();
    },
    triggerCelebration: beginHug,
    triggerAcceptedNo,
    closeProposalOverlay: () => {
      proposalOpen = false;
      emitSnapshot();
    },
    resetCamera: () => {
      targetCamYaw = 0;
      targetCamPitch = 0.28;
      targetCamDist = 4.65;
    },
    replay: resetToExplore,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (afterDrawTimer) window.clearTimeout(afterDrawTimer);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m?.dispose();
        }
      });

      woodTex.map.dispose();
      woodTex.roughnessMap.dispose();
      plasterTex.dispose();
      carpetTex.dispose();
      shadowTex.dispose();
      medallionTex.dispose();
      petalTex.dispose();
      signTex.dispose();
      plaqueTex.dispose();
      screenTex.dispose();
      loadedTextures.forEach((t) => t.dispose());
      envRT.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
