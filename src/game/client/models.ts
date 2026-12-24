import * as THREE from 'three';
import type { WeaponId } from '../shared/types';
import { WEAPONS } from '../shared/weapons';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  backpack: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponMount: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  parryRing: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  currentWeaponId: WeaponId | null;
  dispose: () => void;
}

/** Build a distinct multi-part 3D silhouette for each of the 10 weapons */
export function buildWeaponMesh(weaponId: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const def = WEAPONS[weaponId];

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.78,
    roughness: 0.28,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.35,
    roughness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.hex,
    emissive: def.hex,
    emissiveIntensity: 0.65,
    metalness: 0.55,
    roughness: 0.25,
  });

  const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const addCyl = (r: number, len: number, x: number, y: number, z: number, mat: THREE.Material, rz = Math.PI / 2) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.castShadow = true;
    g.add(m);
    return m;
  };

  // Grip shared base
  addBox(0.11, 0.24, 0.08, -0.08, -0.1, 0, darkMat);

  switch (weaponId) {
    case 'PISTOL':
      addBox(0.46, 0.14, 0.1, 0.12, 0.04, 0, metalMat);
      addBox(0.22, 0.04, 0.11, 0.22, 0.07, 0, accentMat);
      addCyl(0.032, 0.18, 0.42, 0.05, 0, darkMat);
      break;
    case 'SHOTGUN':
      addBox(0.65, 0.16, 0.12, 0.16, 0.04, 0, metalMat);
      addBox(0.32, 0.11, 0.14, -0.26, -0.02, 0, darkMat);
      addBox(0.28, 0.09, 0.15, 0.34, -0.06, 0, accentMat);
      addCyl(0.048, 0.52, 0.62, 0.08, 0, metalMat);
      addCyl(0.035, 0.42, 0.52, -0.02, 0, darkMat);
      break;
    case 'SNIPER':
      addBox(0.55, 0.15, 0.12, 0.05, 0.04, 0, metalMat);
      addBox(0.36, 0.14, 0.11, -0.36, -0.02, 0, darkMat);
      addCyl(0.032, 0.92, 0.72, 0.06, 0, metalMat);
      addCyl(0.052, 0.36, 0.18, 0.2, 0, accentMat);
      addBox(0.06, 0.1, 0.06, 0.1, 0.13, 0, darkMat);
      addBox(0.06, 0.1, 0.06, 0.26, 0.13, 0, darkMat);
      break;
    case 'SMG':
      addBox(0.42, 0.18, 0.12, 0.1, 0.05, 0, metalMat);
      addBox(0.11, 0.28, 0.08, 0.18, -0.14, 0, accentMat);
      addBox(0.24, 0.07, 0.09, -0.22, 0.05, 0, darkMat);
      addCyl(0.038, 0.28, 0.4, 0.06, 0, darkMat);
      break;
    case 'REVOLVER': {
      addBox(0.18, 0.14, 0.09, 0.02, 0.06, 0, metalMat);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.16, 6), accentMat);
      cyl.rotation.z = Math.PI / 2;
      cyl.position.set(0.14, 0.05, 0);
      g.add(cyl);
      addCyl(0.036, 0.46, 0.42, 0.08, 0, metalMat);
      addBox(0.32, 0.05, 0.05, 0.38, 0.02, 0, darkMat);
      break;
    }
    case 'RAILGUN':
      addBox(0.48, 0.2, 0.18, 0.06, 0.05, 0, darkMat);
      addBox(0.76, 0.065, 0.12, 0.56, 0.11, 0, metalMat);
      addBox(0.76, 0.065, 0.12, 0.56, -0.02, 0, metalMat);
      addBox(0.68, 0.04, 0.06, 0.52, 0.045, 0, accentMat);
      addBox(0.24, 0.16, 0.2, -0.24, 0.03, 0, metalMat);
      break;
    case 'GRAPPLE_GUN':
      addBox(0.42, 0.17, 0.14, 0.1, 0.04, 0, metalMat);
      addCyl(0.09, 0.16, 0.16, -0.05, 0, accentMat, Math.PI / 2);
      // Forked grapple claw tip
      addBox(0.18, 0.05, 0.05, 0.42, 0.1, 0, accentMat);
      addBox(0.18, 0.05, 0.05, 0.42, -0.02, 0, accentMat);
      addCyl(0.03, 0.26, 0.38, 0.04, 0, darkMat);
      break;
    case 'PORTAL_GUN': {
      addBox(0.44, 0.2, 0.18, 0.14, 0.05, 0, new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.2 }));
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), accentMat);
      core.position.set(0.32, 0.05, 0);
      g.add(core);
      for (const a of [0, 2.09, 4.18]) {
        const prong = addBox(0.22, 0.04, 0.04, 0.48, 0.05 + Math.sin(a) * 0.11, Math.cos(a) * 0.11, darkMat);
        prong.rotation.z = -Math.sin(a) * 0.25;
      }
      break;
    }
    case 'BOOMERANG_GUN': {
      const wing1 = addBox(0.48, 0.09, 0.08, 0.22, 0.14, 0, accentMat);
      wing1.rotation.z = 0.45;
      const wing2 = addBox(0.48, 0.09, 0.08, 0.22, -0.06, 0, accentMat);
      wing2.rotation.z = -0.45;
      addBox(0.26, 0.14, 0.12, 0.05, 0.04, 0, metalMat);
      break;
    }
    case 'DIMENSION_RIFLE': {
      addBox(0.42, 0.18, 0.14, 0.04, 0.04, 0, darkMat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 18), accentMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(0.36, 0.05, 0);
      g.add(ring);
      addBox(0.55, 0.06, 0.08, 0.56, 0.11, 0, metalMat);
      addBox(0.55, 0.06, 0.08, 0.56, -0.02, 0, metalMat);
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.085), accentMat);
      shard.position.set(0.52, 0.045, 0);
      g.add(shard);
      break;
    }
  }

  return g;
}

/** Build an articulated 10+ part tactical operative character rig */
export function buildPlayerRig(colorHex: number, shadowTex: THREE.Texture): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.9;
  root.add(bodyPivot);

  const armorMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    metalness: 0.45,
    roughness: 0.35,
  });
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.25,
    roughness: 0.72,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.78,
    roughness: 0.28,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.3,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.2,
    roughness: 0.1,
    metalness: 0.9,
  });

  // Contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  // Torso armor
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.38), armorMat);
  torso.position.y = 0.18;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Chest dimension core
  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), coreMat);
  coreMesh.position.set(0.19, 0.22, 0.15);
  bodyPivot.add(coreMesh);

  // Hip belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.4), darkMetalMat);
  belt.position.y = -0.18;
  belt.castShadow = true;
  bodyPivot.add(belt);

  // Backpack shift capacitor
  const backpack = new THREE.Group();
  backpack.position.set(-0.26, 0.22, 0);
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.34), darkMetalMat);
  packBody.castShadow = true;
  backpack.add(packBody);
  const packFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.08), coreMat);
  packFin.position.set(-0.14, 0.05, 0);
  backpack.add(packFin);
  bodyPivot.add(backpack);

  // Head + Helmet + Glowing Visor
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.42), armorMat);
  helm.castShadow = true;
  head.add(helm);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.44), visorMat);
  visor.position.set(0.12, 0.02, 0);
  head.add(visor);
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.09), darkMetalMat);
  crest.position.set(-0.02, 0.22, 0);
  head.add(crest);
  bodyPivot.add(head);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(0, 0.4, -0.28);
  const laPad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.2), armorMat);
  const laLimb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.16), suitMat);
  laLimb.position.set(0.18, -0.05, 0);
  leftArm.add(laPad, laLimb);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.06, 0.38, 0.22);
  const raPad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.22), armorMat);
  const raLimb = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.17, 0.17), suitMat);
  raLimb.position.set(0.22, 0, 0);
  raLimb.castShadow = true;
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.42, 0, 0);
  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
  );
  muzzleFlash.visible = false;
  muzzleFlash.position.set(0.95, 0.05, 0);
  weaponMount.add(muzzleFlash);
  rightArm.add(raPad, raLimb, weaponMount);
  bodyPivot.add(rightArm);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.02, -0.24, -0.13);
  const llThigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.2), suitMat);
  llThigh.position.y = -0.32;
  llThigh.castShadow = true;
  const llBoot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.22), darkMetalMat);
  llBoot.position.set(0.04, -0.58, 0);
  leftLeg.add(llThigh, llBoot);
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.02, -0.24, 0.13);
  const rlThigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.2), suitMat);
  rlThigh.position.y = -0.32;
  rlThigh.castShadow = true;
  const rlBoot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.22), darkMetalMat);
  rlBoot.position.set(0.04, -0.58, 0);
  rightLeg.add(rlThigh, rlBoot);
  bodyPivot.add(rightLeg);

  // Parry shield ring
  const parryRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.05, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 })
  );
  parryRing.visible = false;
  parryRing.position.y = 0.2;
  bodyPivot.add(parryRing);

  return {
    root,
    bodyPivot,
    head,
    torso,
    coreMesh,
    coreMat,
    visorMat,
    armorMat,
    backpack,
    leftArm,
    rightArm,
    weaponMount,
    leftLeg,
    rightLeg,
    parryRing,
    shadowDisc,
    muzzleFlash,
    currentWeaponId: null,
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}
