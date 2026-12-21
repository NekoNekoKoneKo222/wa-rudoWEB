import { DEFAULT_KEYBINDS } from './config';
import { SPECIAL_KO_CONFIG, SPECIAL_KO_META } from './specialKo';
import { evaluateTelescopeUnlock } from './telescope';
import {
  GameSettings,
  PLAYER_COLORS,
  PlayerProgress,
  PlayerRecords,
  QualityLevel,
  SpecialKoType,
  WeaponId,
} from './types';
import { WEAPON_LIST } from './weapons';

const PROGRESS_KEY = 'asteroid_mayhem_progress_v1';
const SETTINGS_KEY = 'asteroid_mayhem_settings_v1';
const SESSION_TOKEN_KEY = 'asteroid_mayhem_session_token';

export function createEmptyRecords(): PlayerRecords {
  return {
    meteorKos: 0,
    chainKos: 0,
    longestShot: 0,
    maxSpeed: 0,
    maxChainCount: 0,
    asteroidsDestroyed: 0,
    orbitUses: 0,
    specialKoCounts: {},
    achievements: [],
    titles: [],
    mastery: {},
    longRangeMeteorKos: 0,
    orbitLaps: 0,
  };
}

function defaultQuality(): QualityLevel {
  if (typeof window === 'undefined') return 'HIGH';
  const ua = navigator.userAgent || '';
  const isMobile = /iPad|iPhone|iPod|Android/i.test(ua);
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  if (isMobile || mem <= 4) return 'MEDIUM';
  return 'HIGH';
}

export function loadProgress(): PlayerProgress {
  const fallback: PlayerProgress = {
    totalKOs: 0,
    wins: 0,
    matchesPlayed: 0,
    playTimeSeconds: 0,
    unlockedWeapons: ['rocket'],
    selectedWeapon: 'rocket',
    playerName: `PILOT-${Math.floor(100 + Math.random() * 899)}`,
    playerColor: PLAYER_COLORS[0],
    records: createEmptyRecords(),
    activeTitle: '',
  };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const merged: PlayerProgress = {
      ...fallback,
      ...parsed,
      records: {
        ...createEmptyRecords(),
        ...(parsed.records && typeof parsed.records === 'object' ? parsed.records : {}),
        specialKoCounts: { ...(parsed.records?.specialKoCounts ?? {}) },
        achievements: Array.isArray(parsed.records?.achievements) ? parsed.records!.achievements : [],
        titles: Array.isArray(parsed.records?.titles) ? parsed.records!.titles : [],
        mastery: { ...(parsed.records?.mastery ?? {}) },
      },
      activeTitle: typeof parsed.activeTitle === 'string' ? parsed.activeTitle : '',
    };
    return syncUnlocks(merged);
  } catch {
    return fallback;
  }
}

export function syncUnlocks(progress: PlayerProgress): PlayerProgress {
  const unlocked = new Set<WeaponId>(['rocket', ...(progress.unlockedWeapons || [])]);
  for (const w of WEAPON_LIST) {
    if (w.customUnlock) {
      if (w.id === 'telescope' && evaluateTelescopeUnlock(progress).unlocked) {
        unlocked.add(w.id);
      }
      continue;
    }
    if (progress.totalKOs >= w.unlockKOs) {
      unlocked.add(w.id);
    }
  }
  const unlockedList = Array.from(unlocked);
  const selectedWeapon = unlocked.has(progress.selectedWeapon) ? progress.selectedWeapon : 'rocket';
  return {
    ...progress,
    unlockedWeapons: unlockedList,
    selectedWeapon,
  };
}

export function saveProgress(progress: PlayerProgress): PlayerProgress {
  const synced = syncUnlocks(progress);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(synced));
    } catch {
      // Ignore quota errors
    }
  }
  return synced;
}

export function recordSpecialKo(
  progress: PlayerProgress,
  weaponId: WeaponId,
  specialKos: SpecialKoType[],
  chainCount = 0,
  shotDist = 0
): PlayerProgress {
  const rec: PlayerRecords = {
    ...createEmptyRecords(),
    ...(progress.records ?? {}),
    specialKoCounts: { ...(progress.records?.specialKoCounts ?? {}) },
    achievements: [...(progress.records?.achievements ?? [])],
    titles: [...(progress.records?.titles ?? [])],
    mastery: { ...(progress.records?.mastery ?? {}) },
  };
  const m = { xp: 0, kos: 0, uses: 0, ...(rec.mastery[weaponId] ?? {}) };
  let xpGain = SPECIAL_KO_CONFIG.baseKoMasteryXp;
  m.kos += 1;

  const achSet = new Set(rec.achievements);
  const titleSet = new Set(rec.titles);

  for (const sk of specialKos) {
    rec.specialKoCounts[sk] = (rec.specialKoCounts[sk] ?? 0) + 1;
    const meta = SPECIAL_KO_META[sk];
    xpGain += meta.masteryXpBonus;
    achSet.add(sk);
    titleSet.add(meta.achievementTitle);
    if (sk === 'METEOR_KO') rec.meteorKos += 1;
    if (sk === 'CHAIN_REACTION' || sk === 'COSMIC_DOMINO') rec.chainKos += 1;
  }

  m.xp += Math.round(xpGain * SPECIAL_KO_CONFIG.rewardMultiplier);
  rec.mastery[weaponId] = m;
  rec.maxChainCount = Math.max(rec.maxChainCount, chainCount);
  rec.longestShot = Math.max(rec.longestShot, Math.round(shotDist));
  rec.achievements = Array.from(achSet);
  rec.titles = Array.from(titleSet);

  return saveProgress({
    ...progress,
    records: rec,
  });
}

export function recordLongRangeMeteorKo(progress: PlayerProgress): PlayerProgress {
  const rec: PlayerRecords = {
    ...createEmptyRecords(),
    ...(progress.records ?? {}),
    specialKoCounts: { ...(progress.records?.specialKoCounts ?? {}) },
    achievements: [...(progress.records?.achievements ?? [])],
    titles: [...(progress.records?.titles ?? [])],
    mastery: { ...(progress.records?.mastery ?? {}) },
  };
  rec.longRangeMeteorKos = (rec.longRangeMeteorKos ?? 0) + 1;
  return saveProgress({
    ...progress,
    records: rec,
  });
}

export function recordOrbitLap(progress: PlayerProgress, laps = 1): PlayerProgress {
  const rec: PlayerRecords = {
    ...createEmptyRecords(),
    ...(progress.records ?? {}),
    specialKoCounts: { ...(progress.records?.specialKoCounts ?? {}) },
    achievements: [...(progress.records?.achievements ?? [])],
    titles: [...(progress.records?.titles ?? [])],
    mastery: { ...(progress.records?.mastery ?? {}) },
  };
  rec.orbitLaps = (rec.orbitLaps ?? 0) + Math.max(1, laps);
  return saveProgress({
    ...progress,
    records: rec,
  });
}

export function loadSettings(): GameSettings {
  const fallback: GameSettings = {
    masterVolume: 0.65,
    seVolume: 0.85,
    bgmVolume: 0.35,
    quality: defaultQuality(),
    showDamageNumbers: true,
    screenShake: true,
    showHitboxes: false,
    cameraFollowRotation: false,
    autoTouchControls: true,
    controlMode: 'touch',
    debugMode: false,
    keybinds: { ...DEFAULT_KEYBINDS },
    replayEnabled: true,
  };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...fallback,
      ...parsed,
      controlMode: parsed.controlMode === 'desktop' ? 'desktop' : 'touch',
      debugMode: Boolean(parsed.debugMode),
      replayEnabled: parsed.replayEnabled !== false,
      keybinds: {
        ...DEFAULT_KEYBINDS,
        ...(parsed.keybinds && typeof parsed.keybinds === 'object' ? parsed.keybinds : {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }
}

export function getSessionToken(): string {
  if (typeof sessionStorage === 'undefined') return Math.random().toString(36).slice(2);
  let tok = sessionStorage.getItem(SESSION_TOKEN_KEY);
  if (!tok) {
    tok = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    sessionStorage.setItem(SESSION_TOKEN_KEY, tok);
  }
  return tok;
}

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches
  );
}
