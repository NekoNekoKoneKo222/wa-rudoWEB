import { useCallback, useEffect, useRef, useState } from 'react';
import { BattleHud } from './components/BattleHud';
import { CustomMapsModal } from './components/CustomMapsModal';
import {
  HowToPlayScreen,
  LobbyScreen,
  PauseOverlay,
  PlayHubScreen,
  ResultsScreen,
  SettingsScreen,
  WeaponsScreen,
} from './components/Modals';
import { RecordsModal } from './components/RecordsModal';
import { ReplayViewer } from './components/ReplayViewer';
import { SandboxPanel } from './components/SandboxPanel';
import { TouchControls } from './components/TouchControls';
import { loadCustomMaps, saveCustomMaps } from './game/customMaps';
import { GameEngine } from './game/engine';
import {
  loadProgress,
  loadSettings,
  recordLongRangeMeteorKo,
  recordOrbitLap,
  recordSpecialKo,
  saveProgress,
  saveSettings,
} from './game/storage';
import {
  AsteroidState,
  BestMomentClip,
  CustomMapData,
  DeviceType,
  GameSettings,
  HudSnapshot,
  MatchConfig,
  PlayerProgress,
  RoomSnapshot,
  SandboxTool,
  ScreenState,
  WeaponId,
} from './game/types';
import { WEAPON_LIST } from './game/weapons';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [screen, setScreen] = useState<ScreenState>('TITLE');
  const [prevScreenBeforeSettings, setPrevScreenBeforeSettings] = useState<ScreenState>('TITLE');
  const [paused, setPaused] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [customMaps, setCustomMaps] = useState<CustomMapData[]>(() => loadCustomMaps());
  const [matchConfig, setMatchConfig] = useState<MatchConfig>({
    mode: 'quick',
    mapId: 'orbital',
    maxPlayers: 6,
    cpuFill: true,
    cpuDifficulty: 'normal',
    disastersEnabled: true,
    itemsEnabled: true,
    trainingNoCooldown: false,
    trainingCpuCount: 2,
  });

  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string>('');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [newlyUnlocked, setNewlyUnlocked] = useState<WeaponId[]>([]);

  // v1.3 Sandbox & Replay state
  const [sandboxTool, setSandboxTool] = useState<SandboxTool>('select');
  const [sandboxDeviceType, setSandboxDeviceType] = useState<DeviceType>('thruster');
  const [sandboxSelected, setSandboxSelected] = useState<AsteroidState | null>(null);
  const [sandboxOob, setSandboxOob] = useState(true);
  const [sandboxInvincible, setSandboxInvincible] = useState(false);
  const [sandboxNoCd, setSandboxNoCd] = useState(true);
  const [replayClip, setReplayClip] = useState<BestMomentClip | null>(null);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // Prevent unintended pinch-zoom & rapid double-tap zoom on iPad/mobile Safari
  useEffect(() => {
    let lastTouchEnd = 0;
    const opts: AddEventListenerOptions = { passive: false };

    const preventGesture = (e: Event) => e.preventDefault();
    const preventMultiTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const preventDoubleTapZoom = (e: TouchEvent) => {
      const now = Date.now();
      const target = e.target as HTMLElement | null;
      const inScroll = target?.closest('.clean-scroll');
      const isFormInput = target?.closest('input, select, textarea');

      if (e.touches.length > 1 || e.changedTouches.length > 1) {
        e.preventDefault();
        lastTouchEnd = now;
        return;
      }

      if (now - lastTouchEnd <= 450) {
        // Unconditionally block rapid-tap Safari zoom during gameplay and outside text inputs
        if (screenRef.current === 'PLAYING' || (!isFormInput && !inScroll)) {
          e.preventDefault();
        }
      }
      lastTouchEnd = now;
    };
    const preventDblClick = (e: MouseEvent) => e.preventDefault();
    const preventContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (screenRef.current === 'PLAYING' || !target?.closest('input, textarea')) {
        e.preventDefault();
      }
    };
    const captureOpts: AddEventListenerOptions = { passive: false, capture: true };

    document.addEventListener('gesturestart', preventGesture, captureOpts);
    document.addEventListener('gesturechange', preventGesture, captureOpts);
    document.addEventListener('gestureend', preventGesture, captureOpts);
    document.addEventListener('touchstart', preventMultiTouch, captureOpts);
    document.addEventListener('touchmove', preventMultiTouch, captureOpts);
    document.addEventListener('touchend', preventDoubleTapZoom, captureOpts);
    document.addEventListener('dblclick', preventDblClick, captureOpts);
    document.addEventListener('contextmenu', preventContextMenu, captureOpts);
    return () => {
      document.removeEventListener('gesturestart', preventGesture, true);
      document.removeEventListener('gesturechange', preventGesture, true);
      document.removeEventListener('gestureend', preventGesture, true);
      document.removeEventListener('touchstart', preventMultiTouch, true);
      document.removeEventListener('touchmove', preventMultiTouch, true);
      document.removeEventListener('touchend', preventDoubleTapZoom, true);
      document.removeEventListener('dblclick', preventDblClick, true);
      document.removeEventListener('contextmenu', preventContextMenu, true);
    };
  }, []);

  // Initialize decoupled GameEngine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, settings, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onRoomUpdate: (r) => {
        setRoom(r);
        if (r && (r.status === 'COUNTDOWN' || r.status === 'PLAYING')) {
          setScreen('PLAYING');
          setPaused(false);
        } else if (r && r.status === 'LOBBY' && screenRef.current !== 'LOBBY') {
          setScreen('LOBBY');
        }
      },
      onSpecialKo: (weaponId, specialKos, chainCount, distance) => {
        const updated = recordSpecialKo(progressRef.current, weaponId, specialKos, chainCount, distance);
        progressRef.current = updated;
        setProgress(updated);
      },
      onSandboxSelect: (ast) => {
        setSandboxSelected(ast);
      },
      onOrbitLap: () => {
        const updated = recordOrbitLap(progressRef.current, 1);
        progressRef.current = updated;
        setProgress(updated);
      },
      onLongRangeMeteorKo: () => {
        const updated = recordLongRangeMeteorKo(progressRef.current);
        progressRef.current = updated;
        setProgress(updated);
      },
      onMatchEnded: (_winnerId, stats) => {
        const before = new Set(progressRef.current.unlockedWeapons);
        const updated = saveProgress({
          ...progressRef.current,
          totalKOs: progressRef.current.totalKOs + stats.kos,
          wins: progressRef.current.wins + (stats.won ? 1 : 0),
          matchesPlayed: progressRef.current.matchesPlayed + 1,
          playTimeSeconds: progressRef.current.playTimeSeconds + stats.playSeconds,
        });
        progressRef.current = updated;
        const unlockedNow = updated.unlockedWeapons.filter((id) => !before.has(id));
        setProgress(updated);
        setNewlyUnlocked(unlockedNow);
        setScreen('RESULTS');
      },
    });
    engineRef.current = engine;
    engine.startTitleDemo();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync settings to engine & storage
  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  // Global Esc & Tab handlers during gameplay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && screenRef.current === 'PLAYING') {
        e.preventDefault();
        setShowScoreboard(true);
      }
      if (e.code === 'Escape' && screenRef.current === 'PLAYING') {
        setPaused((p) => !p);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        setShowScoreboard(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const updateProfile = (patch: { playerName?: string; playerColor?: string; selectedWeapon?: WeaponId }) => {
    const next = saveProgress({ ...progress, ...patch });
    setProgress(next);
    if (room) {
      engineRef.current?.updateRoomMember({
        name: patch.playerName,
        color: patch.playerColor,
        weaponId: patch.selectedWeapon,
      });
    }
  };

  const startOffline = (
    overrideMode?: MatchConfig['mode'],
    overrideWeapon?: WeaponId,
    overrideCustomMap?: CustomMapData
  ) => {
    const isSb = overrideMode === 'sandbox';
    const cfg: MatchConfig = overrideMode
      ? {
          ...matchConfig,
          mode: overrideMode,
          mapId: overrideCustomMap ? 'custom' : matchConfig.mapId,
          customMapData: overrideCustomMap ?? matchConfig.customMapData,
          sandbox: isSb,
          sandboxOutOfBounds: isSb ? true : undefined,
          trainingNoCooldown: isSb ? true : matchConfig.trainingNoCooldown,
          disastersEnabled:
            !isSb &&
            overrideMode !== 'training' &&
            overrideMode !== 'tutorial' &&
            overrideMode !== 'orbit_race' &&
            matchConfig.disastersEnabled,
        }
      : { ...matchConfig, sandbox: false };
    setMatchConfig(cfg);
    setNewlyUnlocked([]);
    setSandboxTool('select');
    setSandboxSelected(null);
    setSandboxOob(true);
    setSandboxInvincible(false);
    setSandboxNoCd(isSb);
    setPaused(false);
    engineRef.current?.startOfflineMatch(
      cfg,
      progress.playerName,
      progress.playerColor,
      overrideWeapon ?? progress.selectedWeapon
    );
    setScreen('PLAYING');
  };

  const handleReturnTitle = () => {
    if (room) {
      engineRef.current?.leaveRoom();
      setRoom(null);
    }
    setPaused(false);
    setShowScoreboard(false);
    engineRef.current?.startTitleDemo();
    setScreen('TITLE');
  };

  const handleRematch = () => {
    if (room) {
      engineRef.current?.returnRoomToLobby();
      setScreen('LOBBY');
      return;
    }
    startOffline();
  };

  const showTouch =
    screen === 'PLAYING' &&
    !paused &&
    settings.controlMode === 'touch';
  const localHud = hud?.players.find((p) => p.id === hud.localId);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#070b14] game-surface">
      {/* Live 60FPS Game Canvas (animated duel demo on Title screen!) */}
      <canvas
        ref={canvasRef}
        className={`block w-full h-full game-surface ${
          screen === 'PLAYING' && !paused && settings.controlMode === 'desktop'
            ? 'cursor-crosshair'
            : ''
        }`}
      />

      {/* Title Screen */}
      {screen === 'TITLE' && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6 pointer-events-none bg-gradient-to-t from-[#070b14]/80 via-[#070b14]/25 to-[#070b14]/60">
          <div className="pointer-events-auto flex flex-col items-center text-center max-w-xl">
            <div className="text-xs font-mono tracking-[0.26em] text-sky-300/90 mb-2">
              v1.3 LIVING UNIVERSE
            </div>
            <h1 className="font-display font-extrabold text-5xl sm:text-7xl tracking-tight text-white drop-shadow-[0_6px_28px_rgba(7,11,20,0.95)] text-balance leading-[1.02]">
              ASTEROID MAYHEM
            </h1>
            <p className="text-sm sm:text-base text-slate-300/95 mt-4 mb-9 max-w-md leading-relaxed">
              宇宙そのものが戦場であり、武器である。自転・昼夜・特殊鉱石・空洞惑星が織りなす最大8人の2D宇宙アクション対戦。
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 w-full sm:w-auto mb-5">
              <button
                type="button"
                onClick={() => setScreen('PLAY_HUB')}
                className="w-full sm:w-auto px-10 py-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-base tracking-wide transition-colors cursor-pointer"
              >
                プレイ
              </button>
              <button
                type="button"
                onClick={() => startOffline('sandbox')}
                className="w-full sm:w-auto px-7 py-3.5 rounded-lg bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/70 text-violet-100 font-display font-bold text-sm tracking-wide transition-colors cursor-pointer"
              >
                SANDBOX
              </button>
              <button
                type="button"
                onClick={() => startOffline('tutorial')}
                className="w-full sm:w-auto px-6 py-3.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/70 text-sky-100 font-display font-semibold text-sm tracking-wide transition-colors cursor-pointer"
              >
                チュートリアル
              </button>
              <button
                type="button"
                onClick={() => startOffline('training')}
                className="w-full sm:w-auto px-6 py-3.5 rounded-lg bg-slate-900/85 hover:bg-slate-800 border border-slate-600/80 text-white font-display font-semibold text-sm tracking-wide transition-colors cursor-pointer"
              >
                トレーニング
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5 text-sm font-medium text-slate-300">
              <button
                type="button"
                onClick={() => setScreen('WEAPONS')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                武器
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                onClick={() => setScreen('CUSTOM_MAPS')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                CUSTOM MAPS
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                onClick={() => setScreen('RECORDS')}
                className="hover:text-amber-300 transition-colors cursor-pointer"
              >
                RECORDS
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                onClick={() => {
                  setPrevScreenBeforeSettings('TITLE');
                  setScreen('SETTINGS');
                }}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                設定
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                onClick={() => setScreen('HOW_TO_PLAY')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                遊び方
              </button>
            </div>
          </div>

          <div className="fixed bottom-5 text-xs text-slate-400/90 tabular-nums">
            {progress.activeTitle && (
              <>
                <span className="text-amber-300 font-bold">{progress.activeTitle}</span>
                <span className="mx-2">·</span>
              </>
            )}
            累計 {progress.totalKOs} KO
            <span className="mx-2">·</span>
            {progress.wins} 勝
            <span className="mx-2">·</span>
            武器解放 {progress.unlockedWeapons.length}/{WEAPON_LIST.length}
          </div>
        </div>
      )}

      {/* Play Hub */}
      {screen === 'PLAY_HUB' && (
        <PlayHubScreen
          progress={progress}
          config={matchConfig}
          customMaps={customMaps}
          onConfigChange={setMatchConfig}
          onUpdateProfile={updateProfile}
          onStartOffline={() => startOffline()}
          onCreateRoom={async () => {
            const res = await engineRef.current?.createRoom(
              progress.playerName,
              progress.playerColor,
              progress.selectedWeapon,
              matchConfig
            );
            if (!res?.ok) return res?.error || 'ルームを作成できませんでした。';
            if (res.room && res.playerId) setLocalPlayerId(res.playerId);
            setScreen('LOBBY');
            return null;
          }}
          onJoinRoom={async (code) => {
            const res = await engineRef.current?.joinRoom(
              code,
              progress.playerName,
              progress.playerColor,
              progress.selectedWeapon
            );
            if (!res?.ok) return res?.error || 'ルームに参加できませんでした。';
            if (res.room && res.playerId) setLocalPlayerId(res.playerId);
            setScreen('LOBBY');
            return null;
          }}
          onOpenWeapons={() => setScreen('WEAPONS')}
          onBack={() => setScreen('TITLE')}
        />
      )}

      {/* Online Lobby */}
      {screen === 'LOBBY' && room && (
        <LobbyScreen
          room={room}
          localId={localPlayerId || hud?.localId || room.hostId}
          onToggleReady={(ready) => engineRef.current?.updateRoomMember({ ready })}
          onConfigPatch={(patch) => engineRef.current?.updateRoomConfig(patch)}
          onStartMatch={() => engineRef.current?.startRoomMatch()}
          onLeave={() => {
            engineRef.current?.leaveRoom();
            setRoom(null);
            setLocalPlayerId('');
            setScreen('PLAY_HUB');
          }}
        />
      )}

      {/* Weapons Screen */}
      {screen === 'WEAPONS' && (
        <WeaponsScreen
          progress={progress}
          onSelectWeapon={(id) => updateProfile({ selectedWeapon: id })}
          onTryInTraining={(id) => startOffline('training', id)}
          onBack={() => setScreen('TITLE')}
        />
      )}

      {/* Settings Screen */}
      {screen === 'SETTINGS' && (
        <SettingsScreen
          settings={settings}
          onChange={handleSettingsChange}
          onBack={() => setScreen(prevScreenBeforeSettings)}
        />
      )}

      {/* How To Play */}
      {screen === 'HOW_TO_PLAY' && <HowToPlayScreen onBack={() => setScreen('TITLE')} />}

      {/* Custom Maps Modal */}
      {screen === 'CUSTOM_MAPS' && (
        <CustomMapsModal
          maps={customMaps}
          selectedCustomMapId={matchConfig.customMapData?.id ?? null}
          onUpdateMaps={(next) => {
            setCustomMaps(next);
            saveCustomMaps(next);
          }}
          onPlayCustomMap={(map, sb) => {
            startOffline(sb ? 'sandbox' : 'custom_battle', undefined, map);
          }}
          onClose={() => setScreen('TITLE')}
        />
      )}

      {/* Records & Mastery Modal */}
      {screen === 'RECORDS' && (
        <RecordsModal
          progress={progress}
          onSelectTitle={(title) => {
            const next = saveProgress({ ...progress, activeTitle: title });
            setProgress(next);
          }}
          onClose={() => setScreen('TITLE')}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen === 'PLAYING' && hud && (
        <BattleHud
          hud={hud}
          showScoreboard={showScoreboard}
          onOpenMenu={() => setPaused(true)}
          onToggleNoCooldown={() => {
            engineRef.current?.setTrainingNoCooldown(!hud.trainingNoCooldown);
          }}
          onTrainingWeaponChange={(id) => {
            engineRef.current?.setTrainingWeapon(id);
          }}
          onExitPilot={() => engineRef.current?.triggerPilotToggle()}
          onCycleDevice={() => engineRef.current?.triggerCycleDeviceSlot()}
          touchMode={showTouch}
        />
      )}

      {/* Sandbox Inspector Panel */}
      {screen === 'PLAYING' && hud?.mode === 'sandbox' && !paused && (
        <SandboxPanel
          activeTool={sandboxTool}
          onToolChange={(tool) => {
            setSandboxTool(tool);
            engineRef.current?.setSandboxTool(tool);
          }}
          selectedAsteroid={sandboxSelected}
          paused={Boolean(hud.sandboxPaused)}
          timeScale={hud.sandboxTimeScale ?? 1}
          oobEnabled={sandboxOob}
          invincible={sandboxInvincible}
          noCooldown={sandboxNoCd}
          onSpawn={(kind, itemType) => engineRef.current?.sandboxSpawn(kind, itemType)}
          onEditAsteroid={(id, patch) => engineRef.current?.sandboxEditAsteroid(id, patch)}
          onSetPaused={(p) => engineRef.current?.sandboxSetPaused(p)}
          onStepOnce={() => engineRef.current?.sandboxStepOnce()}
          onSetTimeScale={(s) => engineRef.current?.sandboxSetTimeScale(s)}
          onToggleOob={(en) => {
            setSandboxOob(en);
            engineRef.current?.sandboxToggleOob(en);
          }}
          onTriggerDisaster={(dk) => engineRef.current?.sandboxTriggerDisaster(dk)}
          onPlayerAction={(act, val) => {
            if (act === 'invincible') setSandboxInvincible(Boolean(val));
            if (act === 'noCooldown') setSandboxNoCd(Boolean(val));
            engineRef.current?.sandboxPlayerAction(act, val);
          }}
          onSelectWeapon={(wid) => engineRef.current?.setTrainingWeapon(wid)}
          onSaveCustomMap={(name) => {
            const res = engineRef.current?.exportSandboxToCustomMap(name, progress.playerName);
            if (!res || !res.ok || !res.map) {
              return { ok: false, msg: res?.errors?.[0] || '保存に失敗しました。' };
            }
            const next = [res.map, ...customMaps];
            setCustomMaps(next);
            saveCustomMaps(next);
            return { ok: true, msg: `「${res.map.name}」を保存しました。` };
          }}
          deviceType={sandboxDeviceType}
          onDeviceTypeChange={(dt) => {
            setSandboxDeviceType(dt);
            engineRef.current?.setSandboxDeviceType(dt);
          }}
          infiniteFuel={Boolean(hud.sandboxInfiniteFuel)}
          infiniteEnergy={Boolean(hud.sandboxInfiniteEnergy)}
          deviceInvincible={Boolean(hud.sandboxDeviceInvincible)}
          onSetDeviceFlags={(patch) => engineRef.current?.sandboxSetDeviceFlags(patch)}
          onGiveDeviceCapsule={(dt) => engineRef.current?.sandboxGiveDeviceCapsule(dt)}
        />
      )}

      {/* Mobile / iPad Multi-Touch Controls */}
      {showTouch && localHud && (
        <TouchControls
          engineRef={engineRef}
          adhesionOn={localHud.adhesionOn}
          skillCooldown={localHud.skillCooldown}
          dashCooldown={localHud.dashCooldown}
          canOrbit={localHud.canOrbit}
          isOrbiting={localHud.moveState === 'ORBITING'}
          ragdolled={localHud.ragdoll}
          canCancelSkill={localHud.weaponId === 'telescope' && (localHud.observationTimer ?? 0) > 0}
          isPiloting={Boolean(localHud.pilotingAsteroidId)}
          canPilot={Boolean(localHud.canPilot)}
          hasDeviceCapsule={Boolean(localHud.deviceInventory && localHud.deviceInventory.length > 0)}
          devicesEnabled={Boolean(hud?.devicesEnabled)}
        />
      )}

      {/* Pause Overlay */}
      {screen === 'PLAYING' && paused && (
        <PauseOverlay
          onResume={() => setPaused(false)}
          onSettings={() => {
            setPrevScreenBeforeSettings('PLAYING');
            setScreen('SETTINGS');
          }}
          onLeave={handleReturnTitle}
        />
      )}

      {/* Match Results */}
      {screen === 'RESULTS' && hud && (
        <ResultsScreen
          hud={hud}
          newlyUnlocked={newlyUnlocked}
          onRematch={handleRematch}
          onHome={handleReturnTitle}
          onWatchReplay={
            settings.replayEnabled !== false && hud.mode !== 'sandbox'
              ? () => {
                  const clip = engineRef.current?.getBestClip();
                  if (clip) {
                    setReplayClip(clip);
                    setScreen('REPLAY');
                  }
                }
              : undefined
          }
        />
      )}

      {/* BEST MOMENT Replay Viewer */}
      {screen === 'REPLAY' && replayClip && (
        <ReplayViewer
          clip={replayClip}
          onRenderFrame={(frame, focusId) => {
            engineRef.current?.renderReplayFrame(frame, focusId);
          }}
          onClose={() => {
            setReplayClip(null);
            setScreen('RESULTS');
          }}
        />
      )}
    </div>
  );
}
