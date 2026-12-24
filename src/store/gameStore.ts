import { create } from 'zustand';
import type {
  Difficulty,
  DimensionMode,
  GameMode,
  GraphicsQuality,
  KillLogEntry,
  MapId,
  RoomInfo,
  ScreenId,
  WeaponId,
} from '../game/shared/types';

export interface MinimapBlip {
  id: string;
  x: number;
  z: number;
  color: string;
  isLocal: boolean;
  dimMode: DimensionMode;
  alive: boolean;
}

export interface HudActionBanner {
  id: string;
  text: string;
  color: string;
  expiresAt: number;
}

export interface ProjectedLabel {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  color: string;
  dimMode: DimensionMode;
  canSteal: boolean;
  unarmed: boolean;
}

export interface PlayerResultRow {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  ko: number;
  deaths: number;
  steals: number;
  dodges: number;
}

export interface LiveHudState {
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  dimMode: DimensionMode;
  dimTimer: number; // 0..5 remaining
  dimCooldown: number; // 0..7 remaining
  paperFlatten: boolean;
  backsideBuff: boolean;
  activeSlot: 0 | 1;
  slots: [
    { weaponId: WeaponId; ammo: number; maxAmmo: number; reloading: boolean; reloadRatio: number } | null,
    { weaponId: WeaponId; ammo: number; maxAmmo: number; reloading: boolean; reloadRatio: number } | null,
  ];
  chargeRatio: number;
  ko: number;
  deaths: number;
  steals: number;
  dodges: number;
  timeRemaining: number;
  killLog: KillLogEntry[];
  minimap: MinimapBlip[];
  labels: ProjectedLabel[];
  banners: HudActionBanner[];
  results: PlayerResultRow[];
  hitMarkerAlpha: number;
  stealPrompt: string | null;
  pickupPrompt: string | null;
  localId: string;
  playerCount: number;
  onlineConnected: boolean;
  fps: number;
}

export interface GameSettings {
  quality: GraphicsQuality;
  volume: number;
  muted: boolean;
  showTouchControls: boolean;
  playerName: string;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 1024;
}

interface GameStore {
  screen: ScreenId;
  setScreen: (s: ScreenId) => void;

  // Match config
  mode: GameMode;
  mapId: MapId;
  weaponId: WeaponId;
  matchMinutes: 3 | 4 | 5;
  cpuCount: number;
  cpuDifficulty: Difficulty;
  cpuBackfill: boolean;
  roomCodeInput: string;
  setMode: (m: GameMode) => void;
  setMapId: (m: MapId) => void;
  setWeaponId: (w: WeaponId) => void;
  setMatchMinutes: (t: 3 | 4 | 5) => void;
  setCpuCount: (n: number) => void;
  setCpuDifficulty: (d: Difficulty) => void;
  setCpuBackfill: (v: boolean) => void;
  setRoomCodeInput: (c: string) => void;

  // Online room state
  roomInfo: RoomInfo | null;
  onlineError: string | null;
  onlineAvailable: boolean;
  setRoomInfo: (r: RoomInfo | null) => void;
  setOnlineError: (e: string | null) => void;
  setOnlineAvailable: (v: boolean) => void;

  // Settings
  settings: GameSettings;
  updateSettings: (partial: Partial<GameSettings>) => void;

  // Live HUD
  hud: LiveHudState;
  setHud: (partial: Partial<LiveHudState>) => void;
  pushBanner: (text: string, color: string) => void;
}

const initialHud: LiveHudState = {
  hp: 100,
  maxHp: 100,
  alive: true,
  respawnTimer: 0,
  dimMode: '2D',
  dimTimer: 0,
  dimCooldown: 0,
  paperFlatten: false,
  backsideBuff: false,
  activeSlot: 0,
  slots: [null, null],
  chargeRatio: 0,
  ko: 0,
  deaths: 0,
  steals: 0,
  dodges: 0,
  timeRemaining: 180,
  killLog: [],
  minimap: [],
  labels: [],
  banners: [],
  results: [],
  hitMarkerAlpha: 0,
  stealPrompt: null,
  pickupPrompt: null,
  localId: '',
  playerCount: 1,
  onlineConnected: false,
  fps: 60,
};

export const useGameStore = create<GameStore>((set) => ({
  screen: 'title',
  setScreen: (screen) => set({ screen }),

  mode: 'local',
  mapId: 'factory',
  weaponId: 'PISTOL',
  matchMinutes: 3,
  cpuCount: 5,
  cpuDifficulty: 'NORMAL',
  cpuBackfill: true,
  roomCodeInput: '',
  setMode: (mode) => set({ mode }),
  setMapId: (mapId) => set({ mapId }),
  setWeaponId: (weaponId) => set({ weaponId }),
  setMatchMinutes: (matchMinutes) => set({ matchMinutes }),
  setCpuCount: (cpuCount) => set({ cpuCount: Math.max(0, Math.min(7, cpuCount)) }),
  setCpuDifficulty: (cpuDifficulty) => set({ cpuDifficulty }),
  setCpuBackfill: (cpuBackfill) => set({ cpuBackfill }),
  setRoomCodeInput: (roomCodeInput) => set({ roomCodeInput: roomCodeInput.toUpperCase().slice(0, 6) }),

  roomInfo: null,
  onlineError: null,
  onlineAvailable: false,
  setRoomInfo: (roomInfo) => set({ roomInfo }),
  setOnlineError: (onlineError) => set({ onlineError }),
  setOnlineAvailable: (onlineAvailable) => set({ onlineAvailable }),

  settings: {
    quality: 'MEDIUM',
    volume: 0.55,
    muted: false,
    showTouchControls: detectTouchDevice(),
    playerName: `GUNNER-${Math.floor(10 + Math.random() * 89)}`,
  },
  updateSettings: (partial) =>
    set((s) => ({ settings: { ...s.settings, ...partial } })),

  hud: initialHud,
  setHud: (partial) => set((s) => ({ hud: { ...s.hud, ...partial } })),
  pushBanner: (text, color) =>
    set((s) => {
      const now = performance.now();
      const id = `${now}_${Math.random().toString(36).slice(2, 6)}`;
      const fresh = s.hud.banners.filter((b) => b.expiresAt > now).slice(-2);
      return {
        hud: {
          ...s.hud,
          banners: [...fresh, { id, text, color, expiresAt: now + 1500 }],
        },
      };
    }),
}));
