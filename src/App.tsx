import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_NET_SIM,
  DEFAULT_SETTINGS,
  Difficulty,
  GameModeId,
  HudSnapshot,
  InkType,
  MapId,
  NetSimConfig,
  QualityTier,
  RoomConfig,
  ScreenId,
  SettingsState,
  Team,
  WeaponId,
} from './shared/types';
import { PaintGameEngine } from './game/engine';
import { TitleScreen } from './components/TitleScreen';
import { PreMatchLobby } from './components/PreMatchLobby';
import { WeaponCatalog } from './components/WeaponCatalog';
import { GuideModal } from './components/GuideModal';
import { GameHUD } from './components/GameHUD';
import { TouchControls } from './components/TouchControls';
import { SettingsModal } from './components/SettingsModal';
import { ResultsScreen } from './components/ResultsScreen';
import { DebugOverlay } from './components/DebugOverlay';

const INITIAL_HUD: HudSnapshot = {
  screen: ScreenId.TITLE,
  mode: GameModeId.TURF_PHYSICS,
  map: MapId.PAINT_FACTORY,
  isOnline: false,
  roomCode: '',
  connectionStatus: 'OFFLINE',
  timeLeft: 180,
  countdown: 0,
  orangeTurf: 0,
  blueTurf: 0,
  orangeDomPoints: 0,
  blueDomPoints: 0,
  domOwner: Team.NEUTRAL,
  domProgress: 0,
  orangeKos: 0,
  blueKos: 0,
  localPlayer: null,
  fps: 60,
  ping: 0,
  rtt: 0,
  jitter: 0,
  packetLossPct: 0,
  bandwidthKbps: 0,
  physicsMs: 0,
  ragdollBodyCount: 0,
  particleCount: 0,
  paintedCellCount: 0,
  totalCellCount: 0,
  serverDelayMs: 0,
  reconcileCount: 0,
  qualityActive: QualityTier.HIGH,
  lobbyMembers: [],
  localId: 'local_0',
  isHost: true,
  summary: null,
  netSim: DEFAULT_NET_SIM,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PaintGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [playerName, setPlayerName] = useState('INK_PILOT');
  const [localTeam, setLocalTeam] = useState<Team>(Team.ORANGE);
  const [localWeapon, setLocalWeapon] = useState<WeaponId>(WeaponId.PAINT_PISTOL);
  const [localInk, setLocalInk] = useState<InkType>(InkType.NORMAL);
  const [roomConfig, setRoomConfig] = useState<RoomConfig>({
    mode: GameModeId.TURF_PHYSICS,
    map: MapId.PAINT_FACTORY,
    botDifficulty: Difficulty.NORMAL,
    botCount: 2,
  });

  useEffect(() => {
    const engine = new PaintGameEngine(
      (snap) => setHud(snap),
      (msg) => {
        setToast(msg);
        window.setTimeout(() => setToast(null), 3200);
      }
    );
    engineRef.current = engine;
    setSettings(engine.settings);

    const canvas = canvasRef.current;
    const detach = canvas ? engine.attachCanvas(canvas) : () => {};

    // Global iPad double-tap zoom suppressor on non-input buttons while preserving native scrolling!
    let lastTap = 0;
    const onTouchEnd = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const now = performance.now();
      if (now - lastTap <= 280) {
        // Double tap detected: cancel browser zoom while letting button click dispatch normally on single tap
        if (target && target.closest('.game-playfield-lock')) {
          e.preventDefault();
        }
      }
      lastTap = now;
    };
    const onGestureStart = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('.game-playfield-lock')) {
        e.preventDefault();
      }
    };

    document.addEventListener('touchend', onTouchEnd, { passive: false });
    document.addEventListener('gesturestart', onGestureStart, { passive: false });

    return () => {
      detach();
      engine.net.disconnect();
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('gesturestart', onGestureStart);
    };
  }, []);

  const handleSettingsChange = (next: SettingsState) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleLoadoutChange = (team: Team, weapon: WeaponId, ink: InkType) => {
    setLocalTeam(team);
    setLocalWeapon(weapon);
    setLocalInk(ink);
    engineRef.current?.setLocalLoadout(team, weapon, ink, playerName);
  };

  const handleNameChange = (name: string) => {
    setPlayerName(name);
    engineRef.current?.setLocalLoadout(localTeam, localWeapon, localInk, name);
  };

  const handleConfigChange = (partial: Partial<RoomConfig>) => {
    const next = { ...roomConfig, ...partial };
    setRoomConfig(next);
    engineRef.current?.updateRoomConfig(partial);
  };

  const handleNetSimChange = (next: NetSimConfig) => {
    engineRef.current?.updateNetSim(next);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#11151A]">
      {/* Dedicated Full-Viewport 2D Physics Canvas (touch-locked exclusively here) */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full game-playfield-lock"
      />

      {hud.screen === ScreenId.TITLE && (
        <TitleScreen
          screen={hud.screen}
          onPlayLocal={() => engineRef.current?.openLocalLobby()}
          onPlayOnline={() => engineRef.current?.openOnlineLobby()}
          onTraining={() => engineRef.current?.startTraining()}
          onWeapons={() => engineRef.current?.openWeapons()}
          onGuide={() => engineRef.current?.openGuide()}
          onSettings={() => setSettingsOpen(true)}
        />
      )}

      {hud.screen === ScreenId.WEAPONS && (
        <WeaponCatalog
          selectedWeapon={localWeapon}
          onSelect={(w) => {
            handleLoadoutChange(localTeam, w, localInk);
          }}
          onBack={() => engineRef.current?.startTitleDemo()}
        />
      )}

      {hud.screen === ScreenId.GUIDE && (
        <GuideModal onBack={() => engineRef.current?.startTitleDemo()} />
      )}

      {hud.screen === ScreenId.LOBBY && (
        <PreMatchLobby
          hud={hud}
          playerName={playerName}
          localTeam={localTeam}
          localWeapon={localWeapon}
          localInk={localInk}
          config={roomConfig}
          onNameChange={handleNameChange}
          onLoadoutChange={handleLoadoutChange}
          onConfigChange={handleConfigChange}
          onCreateRoom={() => engineRef.current?.createOnlineRoom()}
          onJoinRoom={(code) => engineRef.current?.joinOnlineRoom(code)}
          onQuickMatch={() => engineRef.current?.quickMatchOnline()}
          onReadyToggle={(r) => engineRef.current?.toggleReady(r)}
          onStart={() => engineRef.current?.startMatch()}
          onBack={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud.screen === ScreenId.PLAYING && (
        <>
          <GameHUD
            hud={hud}
            stickMode={settings.touch.enabled}
            onToggleStick={() => {
              const nextMode = settings.touch.enabled === 'ON' ? 'OFF' : 'ON';
              handleSettingsChange({ ...settings, touch: { ...settings.touch, enabled: nextMode } });
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggleDebug={() => handleSettingsChange({ ...settings, showDebug: !settings.showDebug })}
            onLeave={() => engineRef.current?.returnToLobby()}
          />
          {engineRef.current && (
            <TouchControls
              engine={engineRef.current}
              config={settings.touch}
              ropeActive={hud.localPlayer?.ropeActive}
              grabbingEnemy={hud.localPlayer?.grabbingEnemy}
              surfing={hud.localPlayer?.surfing}
              grabCdRatio={hud.localPlayer?.grabCdRatio}
            />
          )}
        </>
      )}

      {hud.screen === ScreenId.RESULTS && hud.summary && (
        <ResultsScreen
          summary={hud.summary}
          onRematch={() => engineRef.current?.startMatch()}
          onLobby={() => engineRef.current?.returnToLobby()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {settings.showDebug && (
        <DebugOverlay
          hud={hud}
          onNetSimChange={handleNetSimChange}
          onForceDisconnect={() => engineRef.current?.net.forceTempDisconnect()}
          onClose={() => handleSettingsChange({ ...settings, showDebug: false })}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-rose-600 text-white text-xs font-semibold rounded-lg shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
