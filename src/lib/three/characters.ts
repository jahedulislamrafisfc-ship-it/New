import * as THREE from 'three';
import { createNameTagTexture } from './textures';

export type CharacterPose =
  | 'idle'
  | 'walk'
  | 'kneel'
  | 'ring'
  | 'wow'
  | 'carry'
  | 'held'
  | 'hugB'
  | 'hugG'
  | 'calm';

export interface CoupleCharacter {
  group: THREE.Group;
  hip: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  leftUpperArm: THREE.Group;
  leftForearm: THREE.Group;
  rightUpperArm: THREE.Group;
  rightForearm: THREE.Group;
  shadow: THREE.Mesh;
  nameSprite?: THREE.Sprite;
  ringBox?: THREE.Group;
  walkPhase: number;
  speed: number;
  pose: CharacterPose;
  yaw: number;
  targetYaw: number;
  freeTransform: boolean;
  time: number;
  updatePose: (dt: number) => void;
  getHeadWorldPos: (out: THREE.Vector3, offsetY?: number) => THREE.Vector3;
}

function makeStd(
  color: number,
  roughness = 0.68,
  metalness = 0.04,
  extra?: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

interface TargetAngles {
  hipY: number;
  spineX: number;
  spineY: number;
  spineZ: number;
  headX: number;
  headY: number;
  lThighX: number;
  lThighZ: number;
  lShinX: number;
  rThighX: number;
  rThighZ: number;
  rShinX: number;
  lArmX: number;
  lArmZ: number;
  lForeX: number;
  lForeY: number;
  rArmX: number;
  rArmZ: number;
  rForeX: number;
  rForeY: number;
}

function zeroAngles(): TargetAngles {
  return {
    hipY: 0,
    spineX: 0,
    spineY: 0,
    spineZ: 0,
    headX: 0,
    headY: 0,
    lThighX: 0,
    lThighZ: 0,
    lShinX: 0,
    rThighX: 0,
    rThighZ: 0,
    rShinX: 0,
    lArmX: 0,
    lArmZ: 0.08,
    lForeX: -0.1,
    lForeY: 0,
    rArmX: 0,
    rArmZ: -0.08,
    rForeX: -0.1,
    rForeY: 0,
  };
}

function dampAngle(cur: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.damp(cur, target, lambda, dt);
}

function buildArticulatedCharacter(opts: {
  feminine: boolean;
  label: string;
  tagAccent: string;
  holdsRing: boolean;
  topColor: number;
  bottomColor: number;
  hairColor: number;
  shoeColor: number;
  accentColor: number;
  scale: number;
  shadowTex: THREE.CanvasTexture;
  maxAniso: number;
}): CoupleCharacter {
  const group = new THREE.Group();
  group.scale.setScalar(opts.scale);

  // Soft contact shadow grounded flush at y = 0.02
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.12),
    new THREE.MeshBasicMaterial({
      map: opts.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  const skinMat = makeStd(0xf0c7a4, 0.58, 0.02);
  const topMat = makeStd(opts.topColor, 0.72, 0.04);
  const bottomMat = makeStd(opts.bottomColor, 0.78, 0.03);
  const hairMat = makeStd(opts.hairColor, 0.52, 0.08);
  const shoeMat = makeStd(opts.shoeColor, 0.34, 0.14);
  const accentMat = makeStd(opts.accentColor, 0.32, 0.72);
  const eyeMat = makeStd(0x1f171b, 0.16, 0.25);
  const blushMat = makeStd(0xea8ca2, 0.8, 0, { transparent: true, opacity: 0.45 });
  const lipMat = makeStd(opts.feminine ? 0xc84b6f : 0xb36463, 0.5, 0.05);

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D,
    castShadow = true,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Hip root (height 0.86m -> legs touch ground cleanly at y = 0!)
  const hip = new THREE.Group();
  hip.position.y = 0.86;
  group.add(hip);

  // Pelvis / hips
  if (opts.feminine) {
    // Graceful flared pastel saree/salwar skirt
    const skirt = add(new THREE.CylinderGeometry(0.16, 0.36, 0.54, 24), bottomMat, 0, -0.15, 0, hip);
    skirt.scale.z = 0.92;
    add(new THREE.TorusGeometry(0.165, 0.02, 10, 24), accentMat, 0, 0.11, 0, hip).rotation.x = Math.PI / 2;
  } else {
    add(new THREE.CylinderGeometry(0.185, 0.19, 0.18, 16), bottomMat, 0, 0.02, 0, hip);
    add(new THREE.CylinderGeometry(0.195, 0.195, 0.048, 16), makeStd(0x2e1f19, 0.38, 0.25), 0, 0.1, 0, hip);
    add(new THREE.BoxGeometry(0.065, 0.04, 0.025), accentMat, 0, 0.1, 0.19, hip);
  }

  // Spine pivoted above hip
  const spine = new THREE.Group();
  spine.position.y = 0.12;
  hip.add(spine);

  if (opts.feminine) {
    // Fitted warm rose blouse/kurti torso
    add(new THREE.CylinderGeometry(0.165, 0.15, 0.44, 18), topMat, 0, 0.22, 0, spine);
    // Soft ivory dupatta/stole draped gently over shoulder
    const stole = add(
      new THREE.TorusGeometry(0.175, 0.032, 10, 24, Math.PI * 1.55),
      makeStd(0xfff3f0, 0.72, 0.02),
      0,
      0.42,
      0.01,
      spine,
    );
    stole.rotation.set(Math.PI / 2.05, 0.12, Math.PI * 0.74);
  } else {
    // Tailored dark burgundy/navy jacket torso + crisp shirt V-front
    add(new THREE.CylinderGeometry(0.22, 0.185, 0.5, 18), topMat, 0, 0.25, 0, spine);
    add(new THREE.BoxGeometry(0.13, 0.34, 0.06), makeStd(0xf9f5f0, 0.7, 0.02), 0, 0.28, 0.175, spine);
    add(new THREE.CylinderGeometry(0.1, 0.115, 0.11, 14), makeStd(0xf9f5f0, 0.7, 0.02), 0, 0.49, 0, spine);
    // Jacket collar/lapels
    [-0.085, 0.085].forEach((lx) => {
      const lapel = add(new THREE.BoxGeometry(0.055, 0.26, 0.035), makeStd(0x462333, 0.65, 0.05), lx, 0.33, 0.195, spine);
      lapel.rotation.z = lx < 0 ? 0.22 : -0.22;
    });
    // Pocket square accent
    add(new THREE.BoxGeometry(0.055, 0.045, 0.02), makeStd(0xf4a2b8, 0.6, 0.05), 0.1, 0.34, 0.195, spine);
  }

  // Head pivot
  const head = new THREE.Group();
  head.position.y = 0.54;
  spine.add(head);

  // Neck
  add(new THREE.CylinderGeometry(0.06, 0.072, 0.13, 12), skinMat, 0, 0.04, 0, head);
  // Face sphere
  add(new THREE.SphereGeometry(0.195, 24, 20), skinMat, 0, 0.24, 0, head);

  // Expressive hair styling
  add(
    new THREE.SphereGeometry(0.208, 24, 18, 0, Math.PI * 2, 0, opts.feminine ? 2.02 : 1.56),
    hairMat,
    0,
    0.265,
    -0.012,
    head,
  );
  if (opts.feminine) {
    // Swept side bangs + flowing back hair + rose hair clip
    add(new THREE.SphereGeometry(0.086, 12, 10), hairMat, -0.13, 0.31, 0.115, head);
    add(new THREE.SphereGeometry(0.086, 12, 10), hairMat, 0.13, 0.31, 0.115, head);
    const backHair = add(new THREE.CylinderGeometry(0.185, 0.145, 0.42, 16), hairMat, 0, 0.06, -0.11, head);
    backHair.rotation.x = 0.16;
    const bun = add(new THREE.SphereGeometry(0.105, 14, 12), hairMat, 0, 0.18, -0.22, head);
    bun.scale.set(1.0, 0.9, 0.92);
    // Tiny floral clip
    add(new THREE.SphereGeometry(0.044, 10, 10), makeStd(0xe85a87, 0.48, 0.06), 0.15, 0.33, 0.06, head);
    // Small delicate earrings
    [-0.192, 0.192].forEach((ex) => {
      add(new THREE.SphereGeometry(0.018, 8, 8), accentMat, ex, 0.19, 0.02, head, false);
    });
  } else {
    // Styled side-swept quiff volume
    const quiff = add(new THREE.SphereGeometry(0.135, 16, 12), hairMat, 0.02, 0.405, 0.085, head);
    quiff.scale.set(1.26, 0.56, 1.12);
    // Sideburns
    [-0.185, 0.185].forEach((ex) => {
      add(new THREE.BoxGeometry(0.03, 0.12, 0.06), hairMat, ex, 0.25, 0.03, head, false);
    });
  }

  // Eyes, eyebrows, rosy blush, gentle smile
  [-0.068, 0.068].forEach((ex) => {
    add(new THREE.SphereGeometry(0.024, 10, 10), eyeMat, ex, 0.245, 0.178, head, false);
    add(
      new THREE.SphereGeometry(0.008, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      ex + 0.008,
      0.254,
      0.198,
      head,
      false,
    );
    // Subtle eyebrow
    const brow = add(new THREE.BoxGeometry(0.048, 0.011, 0.012), hairMat, ex, 0.292, 0.175, head, false);
    brow.rotation.z = ex < 0 ? 0.08 : -0.08;
    // Soft blush cheek
    const cheek = add(new THREE.SphereGeometry(0.034, 10, 8), blushMat, ex * 1.62, 0.192, 0.155, head, false);
    cheek.scale.set(1.15, 0.55, 0.45);
  });
  // Gentle curved smile
  const smile = add(new THREE.TorusGeometry(0.032, 0.007, 8, 16, Math.PI), lipMat, 0, 0.182, 0.176, head, false);
  smile.rotation.z = Math.PI;

  // Articulated Legs (thigh -> shin -> rounded shoe flush at y = 0)
  const makeLeg = (x: number) => {
    const thigh = new THREE.Group();
    thigh.position.set(x, -0.04, 0);
    hip.add(thigh);

    const legMat = opts.feminine ? skinMat : bottomMat;
    add(new THREE.CylinderGeometry(0.074, 0.062, 0.39, 12), legMat, 0, -0.195, 0, thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.39, 0);
    thigh.add(shin);

    // Knee cap smoothing sphere
    add(new THREE.SphereGeometry(0.062, 10, 8), legMat, 0, 0, 0, shin);
    add(new THREE.CylinderGeometry(0.06, 0.05, 0.36, 12), legMat, 0, -0.18, 0, shin);

    // Shoe resting precisely at bottom (0.86 - 0.04 - 0.39 - 0.36 - 0.07 = 0)
    add(new THREE.BoxGeometry(0.115, 0.075, 0.21), shoeMat, 0, -0.39, 0.045, shin);
    add(new THREE.SphereGeometry(0.056, 10, 8), shoeMat, 0, -0.39, 0.145, shin);

    return { thigh, shin };
  };

  const leftLeg = makeLeg(-0.095);
  const rightLeg = makeLeg(0.095);

  // Articulated Arms (upperArm -> forearm -> hand)
  const makeArm = (x: number) => {
    const upper = new THREE.Group();
    upper.position.set(x, 0.43, 0);
    spine.add(upper);

    add(new THREE.SphereGeometry(0.074, 12, 10), topMat, 0, -0.01, 0, upper);
    add(new THREE.CylinderGeometry(0.064, 0.054, 0.27, 12), topMat, 0, -0.15, 0, upper);

    const fore = new THREE.Group();
    fore.position.set(0, -0.28, 0);
    upper.add(fore);

    add(new THREE.SphereGeometry(0.053, 10, 8), opts.feminine ? skinMat : topMat, 0, 0, 0, fore);
    add(new THREE.CylinderGeometry(0.05, 0.044, 0.24, 12), opts.feminine ? skinMat : topMat, 0, -0.125, 0, fore);
    // Hand
    add(new THREE.SphereGeometry(0.052, 12, 10), skinMat, 0, -0.26, 0, fore);

    return { upper, fore };
  };

  const leftArm = makeArm(opts.feminine ? -0.23 : -0.28);
  const rightArm = makeArm(opts.feminine ? 0.23 : 0.28);

  // Hinged Velvet Ring Box with glowing diamond ring in proposer's right hand
  let ringBox: THREE.Group | undefined;
  if (opts.holdsRing) {
    ringBox = new THREE.Group();
    ringBox.position.set(0, -0.31, 0.06);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.055, 0.12),
      makeStd(0x881f43, 0.85, 0.04, { emissive: 0x2f0816, emissiveIntensity: 0.4 }),
    );
    ringBox.add(base);

    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.1, 0.025),
      makeStd(0x9a264d, 0.82, 0.04, { emissive: 0x3b0b1c, emissiveIntensity: 0.3 }),
    );
    lid.position.set(0, 0.068, -0.052);
    lid.rotation.x = -0.35;
    ringBox.add(lid);

    const goldBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.01, 10, 24),
      makeStd(0xffd66b, 0.16, 0.96, { emissive: 0x855a0e, emissiveIntensity: 0.4 }),
    );
    goldBand.position.set(0, 0.042, 0);
    ringBox.add(goldBand);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.028, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.02,
        metalness: 0.08,
        emissive: 0xffeef6,
        emissiveIntensity: 0.95,
        clearcoat: 1,
      }),
    );
    diamond.position.set(0, 0.088, 0);
    ringBox.add(diamond);
    ringBox.visible = false;
    rightArm.fore.add(ringBox);
  }

  // Crisp camera-facing 3D character name badge
  let nameSprite: THREE.Sprite | undefined;
  if (opts.label.trim()) {
    const tagTex = createNameTagTexture(opts.label, opts.tagAccent, opts.maxAniso);
    const spriteMat = new THREE.SpriteMaterial({
      map: tagTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    nameSprite = new THREE.Sprite(spriteMat);
    nameSprite.position.set(0, 0.72, 0);
    nameSprite.scale.set(1.52, 0.38, 1);
    nameSprite.renderOrder = 10;
    head.add(nameSprite);
  }

  const headWorldTmp = new THREE.Vector3();

  const character: CoupleCharacter = {
    group,
    hip,
    spine,
    head,
    leftThigh: leftLeg.thigh,
    leftShin: leftLeg.shin,
    rightThigh: rightLeg.thigh,
    rightShin: rightLeg.shin,
    leftUpperArm: leftArm.upper,
    leftForearm: leftArm.fore,
    rightUpperArm: rightArm.upper,
    rightForearm: rightArm.fore,
    shadow,
    nameSprite,
    ringBox,
    walkPhase: 0,
    speed: 1.5,
    pose: 'idle',
    yaw: Math.PI,
    targetYaw: Math.PI,
    freeTransform: false,
    time: 0,
    getHeadWorldPos: (out, offsetY = 0.56) => {
      head.getWorldPosition(headWorldTmp);
      out.copy(headWorldTmp);
      out.y += offsetY;
      return out;
    },
    updatePose: (dt: number) => {
      character.time += dt;
      const breath = Math.sin(character.time * 1.9);
      const tgt = zeroAngles();
      let lambda = 9;

      switch (character.pose) {
        case 'walk': {
          character.walkPhase += dt * character.speed * 4.8;
          const s = Math.sin(character.walkPhase);
          const c = Math.cos(character.walkPhase);
          lambda = 16;
          tgt.spineX = 0.05;
          tgt.spineY = s * 0.1;
          tgt.hipY = -0.02 + Math.abs(c) * 0.028;
          tgt.lThighX = -s * 0.52;
          tgt.lShinX = Math.max(0, c) * 0.65 + 0.06;
          tgt.rThighX = s * 0.52;
          tgt.rShinX = Math.max(0, -c) * 0.65 + 0.06;
          tgt.lArmX = s * 0.4;
          tgt.lForeX = -0.22 - Math.max(0, -s) * 0.18;
          tgt.rArmX = -s * 0.4;
          tgt.rForeX = -0.22 - Math.max(0, s) * 0.18;
          break;
        }
        case 'kneel':
        case 'ring': {
          // Classic romantic one-knee kneel with ring presentation!
          lambda = 6.5;
          tgt.hipY = -0.34;
          tgt.spineX = character.pose === 'ring' ? 0.08 : 0.04;
          tgt.headX = -0.14;
          // Left leg planted bent forward
          tgt.lThighX = -1.25;
          tgt.lShinX = 1.25;
          // Right knee bent down to ground
          tgt.rThighX = 0.55;
          tgt.rShinX = 1.38;
          tgt.lArmX = -0.32;
          tgt.lArmZ = 0.16;
          tgt.lForeX = -0.65;
          if (character.pose === 'ring') {
            tgt.rArmX = -1.28;
            tgt.rArmZ = -0.12;
            tgt.rForeX = -0.45;
          } else {
            tgt.rArmX = -0.28;
            tgt.rForeX = -0.4;
          }
          break;
        }
        case 'wow': {
          // Both hands raised joyfully near heart/cheeks!
          lambda = 7;
          tgt.spineX = -0.04;
          tgt.headX = -0.1 + breath * 0.025;
          tgt.hipY = breath * 0.012;
          tgt.lArmX = -1.05;
          tgt.lArmZ = 0.28;
          tgt.lForeX = -1.35;
          tgt.lForeY = 0.4;
          tgt.rArmX = -1.05;
          tgt.rArmZ = -0.28;
          tgt.rForeX = -1.35;
          tgt.rForeY = -0.4;
          break;
        }
        case 'carry': {
          // Proposer leans gently back for balance; left arm higher behind partner's upper back,
          // right arm lower cradling securely beneath partner's bent thighs/knees.
          lambda = 9;
          tgt.spineX = -0.07;
          tgt.spineY = 0.05;
          tgt.headX = 0.22;
          tgt.headY = -0.22;
          tgt.hipY = breath * 0.008;
          // Left arm (-x side, supporting upper back / shoulder)
          tgt.lArmX = -0.96;
          tgt.lArmZ = 0.14;
          tgt.lForeX = -0.92;
          tgt.lForeY = 0.34;
          // Right arm (+x side, supporting beneath bent knees/thighs)
          tgt.rArmX = -0.78;
          tgt.rArmZ = -0.14;
          tgt.rForeX = -0.84;
          tgt.rForeY = -0.34;
          // Gentle steady walking legs if moving while carrying!
          if (character.speed > 0.15) {
            character.walkPhase += dt * character.speed * 4.2;
            const s = Math.sin(character.walkPhase);
            const c = Math.cos(character.walkPhase);
            tgt.hipY = -0.02 + Math.abs(c) * 0.022;
            tgt.lThighX = -s * 0.38;
            tgt.lShinX = Math.max(0, c) * 0.45 + 0.05;
            tgt.rThighX = s * 0.38;
            tgt.rShinX = Math.max(0, -c) * 0.45 + 0.05;
          }
          break;
        }
        case 'held': {
          // Partner nestled tenderly in proposer's arms:
          // One arm gently hooked behind proposer's neck, other resting warmly against chest,
          // knees softly bent so legs drape gracefully over the supporting forearm.
          lambda = 9;
          tgt.spineX = 0.06;
          tgt.spineY = -0.08;
          tgt.headX = 0.18;
          tgt.headY = -0.32;
          tgt.lThighX = -0.38;
          tgt.lThighZ = 0.05;
          tgt.lShinX = 0.88;
          tgt.rThighX = -0.5;
          tgt.rThighZ = -0.05;
          tgt.rShinX = 1.02;
          // Outer arm resting warmly on proposer's chest
          tgt.lArmX = -1.32;
          tgt.lArmZ = 0.24;
          tgt.lForeX = -1.05;
          tgt.lForeY = 0.28;
          // Inner arm wrapping tenderly around proposer's shoulder/neck
          tgt.rArmX = -1.78;
          tgt.rArmZ = -0.2;
          tgt.rForeX = -0.98;
          tgt.rForeY = -0.26;
          break;
        }
        case 'hugB': {
          // Warm embrace (proposer side)
          lambda = 5.5;
          tgt.spineX = 0.14;
          tgt.headX = 0.1;
          tgt.headY = -0.25;
          tgt.lArmX = -1.18;
          tgt.lArmZ = 0.26;
          tgt.lForeX = -0.92;
          tgt.rArmX = -1.12;
          tgt.rArmZ = -0.26;
          tgt.rForeX = -0.86;
          tgt.hipY = breath * 0.006;
          break;
        }
        case 'hugG': {
          // Warm embrace (receiver side)
          lambda = 5.5;
          tgt.spineX = 0.12;
          tgt.headX = 0.08;
          tgt.headY = 0.28;
          tgt.lArmX = -1.32;
          tgt.lArmZ = 0.22;
          tgt.lForeX = -0.8;
          tgt.rArmX = -1.26;
          tgt.rArmZ = -0.22;
          tgt.rForeX = -0.85;
          tgt.hipY = breath * 0.006;
          break;
        }
        case 'calm': {
          lambda = 5;
          tgt.headX = 0.1;
          tgt.lArmX = -0.25;
          tgt.rArmX = -0.25;
          tgt.lForeX = -0.3;
          tgt.rForeX = -0.3;
          break;
        }
        default: {
          tgt.spineX = breath * 0.014;
          tgt.headY = Math.sin(character.time * 0.65) * 0.09;
          tgt.headX = breath * 0.018;
          tgt.lArmZ = 0.08 + breath * 0.015;
          tgt.rArmZ = -0.08 - breath * 0.015;
          break;
        }
      }

      hip.position.y = dampAngle(hip.position.y, 0.86 + tgt.hipY, lambda, dt);
      spine.rotation.x = dampAngle(spine.rotation.x, tgt.spineX, lambda, dt);
      spine.rotation.y = dampAngle(spine.rotation.y, tgt.spineY, lambda, dt);
      spine.rotation.z = dampAngle(spine.rotation.z, tgt.spineZ, lambda, dt);
      head.rotation.x = dampAngle(head.rotation.x, tgt.headX, lambda, dt);
      head.rotation.y = dampAngle(head.rotation.y, tgt.headY, lambda, dt);

      leftLeg.thigh.rotation.x = dampAngle(leftLeg.thigh.rotation.x, tgt.lThighX, lambda, dt);
      leftLeg.thigh.rotation.z = dampAngle(leftLeg.thigh.rotation.z, tgt.lThighZ, lambda, dt);
      leftLeg.shin.rotation.x = dampAngle(leftLeg.shin.rotation.x, tgt.lShinX, lambda, dt);

      rightLeg.thigh.rotation.x = dampAngle(rightLeg.thigh.rotation.x, tgt.rThighX, lambda, dt);
      rightLeg.thigh.rotation.z = dampAngle(rightLeg.thigh.rotation.z, tgt.rThighZ, lambda, dt);
      rightLeg.shin.rotation.x = dampAngle(rightLeg.shin.rotation.x, tgt.rShinX, lambda, dt);

      leftArm.upper.rotation.x = dampAngle(leftArm.upper.rotation.x, tgt.lArmX, lambda, dt);
      leftArm.upper.rotation.z = dampAngle(leftArm.upper.rotation.z, tgt.lArmZ, lambda, dt);
      leftArm.fore.rotation.x = dampAngle(leftArm.fore.rotation.x, tgt.lForeX, lambda, dt);
      leftArm.fore.rotation.y = dampAngle(leftArm.fore.rotation.y, tgt.lForeY, lambda, dt);

      rightArm.upper.rotation.x = dampAngle(rightArm.upper.rotation.x, tgt.rArmX, lambda, dt);
      rightArm.upper.rotation.z = dampAngle(rightArm.upper.rotation.z, tgt.rArmZ, lambda, dt);
      rightArm.fore.rotation.x = dampAngle(rightArm.fore.rotation.x, tgt.rForeX, lambda, dt);
      rightArm.fore.rotation.y = dampAngle(rightArm.fore.rotation.y, tgt.rForeY, lambda, dt);

      if (!character.freeTransform) {
        let diff = character.targetYaw - character.yaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        character.yaw += diff * Math.min(1, dt * 8.5);
        group.rotation.set(0, character.yaw, 0);
      }

      shadow.visible = !character.freeTransform;
    },
  };

  return character;
}

export function createCouple(
  shadowTex: THREE.CanvasTexture,
  options: {
    boyName: string;
    girlName: string;
    proposer: 'boy' | 'girl';
    maxAniso: number;
  },
): {
  boy: CoupleCharacter;
  girl: CoupleCharacter;
} {
  const boy = buildArticulatedCharacter({
    feminine: false,
    label: options.boyName,
    tagAccent: '#e7b971',
    holdsRing: options.proposer === 'boy',
    topColor: 0x5f8699, // refined slate-blue jacket like demo aesthetic
    bottomColor: 0xb9b0a6, // warm stone trousers
    hairColor: 0x241a16,
    shoeColor: 0x3b2b24,
    accentColor: 0xd9b36b,
    scale: 1.07,
    shadowTex,
    maxAniso: options.maxAniso,
  });

  const girl = buildArticulatedCharacter({
    feminine: true,
    label: options.girlName,
    tagAccent: '#f282a6',
    holdsRing: options.proposer === 'girl',
    topColor: 0xe9a3b4, // warm blush rose kurti/top like demo aesthetic
    bottomColor: 0xf4ebe2, // warm ivory flowing skirt/salwar
    hairColor: 0x2e1e19,
    shoeColor: 0xd8a8b2,
    accentColor: 0xe7c27c,
    scale: 1.0,
    shadowTex,
    maxAniso: options.maxAniso,
  });

  return { boy, girl };
}
