import { useCallback, useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  CareerRecords,
  DRAWING_TYPE_INFO,
  DrawingType,
  GameSnapshot,
  MatchResultSummary,
  PlayerCustomization,
  PlayerInputState,
  PublicRoomSummary,
  RoomInfo,
  Vec2,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../shared/types';
import { BlackboardScene } from './game/BlackboardScene';
import { LocalBattleEngine } from './game/localEngine';
import { networkClient } from './game/networkClient';
import { chalkAudio } from './game/audio';
import { loadRecords, recordMatchResult, resetRecords } from './game/records';
import { TitleScreen } from './components/TitleScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { WeaponSelectModal } from './components/WeaponSelectModal';
import { CustomizeModal } from './components/CustomizeModal';
import { GameSettings, SettingsModal } from './components/SettingsModal';
import { BattleHUD } from './components/BattleHUD';
import { ResultModal } from './components/ResultModal';
import { TutorialOverlay } from './components/TutorialOverlay';
import { RecordsModal } from './components/RecordsModal';

type AppScreen = 'TITLE' | 'LOBBY' | 'LOCAL_BATTLE' | 'ONLINE_BATTLE' | 'RESULT';

const STORAGE_CUSTOM = 'blackboard_battle_custom_v1';
const STORAGE_SETTINGS = 'blackboard_battle_settings_v1';
const DRAW_TYPE_ORDER: DrawingType[] = ['line', 'wall', 'spike', 'spring', 'oneway'];

const DEFAULT_CUSTOM: PlayerCustomization = {
  name: 'PLAYER',
  chalkColor: '#F2F0E6',
  hat: 'headband',
  weapon: 'chalk_sword',
  elements: ['red', 'green'],
};

const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  touchMode: 'auto',
  cpuDifficulty: 'normal',
  localMode: 'ffa',
  localMap: 'classic',
  localPlayerCount: 4,
  casualEvents: true,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('TITLE');
  const [activeModal, setActiveModal] = useState<'none' | 'weapons' | 'customize' | 'settings' | 'tutorial' | 'records'>('none');
  const [customization, setCustomization] = useState<PlayerCustomization>(() => loadJson(STORAGE_CUSTOM, DEFAULT_CUSTOM));
  const [settings, setSettings] = useState<GameSettings>(() => loadJson(STORAGE_SETTINGS, DEFAULT_SETTINGS));
  const [records, setRecords] = useState<CareerRecords>(() => loadRecords());
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [onlineConnected, setOnlineConnected] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [drawType, setDrawType] = useState<DrawingType>('line');
  const [drawErrorMsg, setDrawErrorMsg] = useState<string | null>(null);
  const [modeToast, setModeToast] = useState<string | null>(null);
  const [hudSnapshot, setHudSnapshot] = useState<GameSnapshot | null>(null);
  const [resultSummary, setResultSummary] = useState<MatchResultSummary | null>(null);
  const [isOnlineMatch, setIsOnlineMatch] = useState(false);
  const [isSpectator, setIsSpectator] = useState(false);
  const [isPractice, setIsPractice] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const phaserHostRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<BlackboardScene | null>(null);
  const localEngineRef = useRef<LocalBattleEngine | null>(null);
  const demoEngineRef = useRef<LocalBattleEngine | null>(null);

  const screenRef = useRef<AppScreen>('TITLE');
  const drawModeRef = useRef(false);
  const drawTypeRef = useRef<DrawingType>('line');
  const modalOpenRef = useRef(false);
  const isSpectatorRef = useRef(false);
  const isPracticeRef = useRef(false);
  const errTimeoutRef = useRef<number | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const keysRef = useRef({ left: false, right: false, jump: false, attack: false });
  const touchRef = useRef({ left: false, right: false, jump: false, attack: false });
  const pointerWorldRef = useRef<Vec2>({ x: WORLD_WIDTH * 0.5, y: WORLD_HEIGHT * 0.5 });
  const seqRef = useRef(0);
  const oneShotRef = useRef({
    jumpPressed: false,
    dashPressed: false,
    attackPressed: false,
    skillPressed: false,
    eraserPressed: false,
    element1Pressed: false,
    element2Pressed: false,
  });

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => {
    drawModeRef.current = drawMode;
    if (drawMode) {
      keysRef.current.attack = false;
      touchRef.current.attack = false;
    } else {
      sceneRef.current?.cancelActiveStroke();
    }
  }, [drawMode]);
  useEffect(() => {
    drawTypeRef.current = drawType;
  }, [drawType]);
  useEffect(() => {
    modalOpenRef.current = activeModal !== 'none';
  }, [activeModal]);
  useEffect(() => {
    isSpectatorRef.current = isSpectator;
  }, [isSpectator]);
  useEffect(() => {
    isPracticeRef.current = isPractice;
  }, [isPractice]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM, JSON.stringify(customization));
    } catch {
      // ignore
    }
    if (room && screen === 'LOBBY' && !isSpectator) {
      networkClient.updatePlayer({ customization });
    }
  }, [customization, room, screen, isSpectator]);

  useEffect(() => {
    chalkAudio.enabled = settings.soundEnabled;
    try {
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  const flashDrawError = useCallback((msg: string) => {
    setDrawErrorMsg(msg);
    if (errTimeoutRef.current) window.clearTimeout(errTimeoutRef.current);
    errTimeoutRef.current = window.setTimeout(() => setDrawErrorMsg(null), 1900);
  }, []);

  const flashModeToast = useCallback((msg: string) => {
    setModeToast(msg);
    if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => setModeToast(null), 1000);
  }, []);

  const toggleDrawModeWithFeedback = useCallback(() => {
    setDrawMode((prev) => {
      const next = !prev;
      flashModeToast(next ? `描画モード · ${DRAWING_TYPE_INFO[drawTypeRef.current].label}` : '戦闘モード');
      chalkAudio.click();
      return next;
    });
  }, [flashModeToast]);

  const cycleDrawType = useCallback(
    (dir: 1 | -1) => {
      setDrawType((prev) => {
        const idx = DRAW_TYPE_ORDER.indexOf(prev);
        const next = DRAW_TYPE_ORDER[(idx + dir + DRAW_TYPE_ORDER.length) % DRAW_TYPE_ORDER.length];
        flashModeToast(`チョーク: ${DRAWING_TYPE_INFO[next].label}`);
        return next;
      });
    },
    [flashModeToast]
  );

  const getCurrentSnapshot = useCallback((): GameSnapshot | null => {
    if (screenRef.current === 'LOCAL_BATTLE') {
      return localEngineRef.current?.getSnapshot() ?? null;
    }
    if (screenRef.current === 'ONLINE_BATTLE') {
      return networkClient.getInterpolatedSnapshot();
    }
    return demoEngineRef.current?.getSnapshot() ?? null;
  }, []);

  const getSelfId = useCallback((): string => {
    if (isSpectatorRef.current) return '';
    if (screenRef.current === 'ONLINE_BATTLE') return networkClient.playerId ?? '';
    if (screenRef.current === 'LOCAL_BATTLE') return localEngineRef.current?.selfId ?? '';
    return '';
  }, []);

  // Boot Phaser 3 + Matter.js canvas once
  useEffect(() => {
    if (!phaserHostRef.current || gameRef.current) return;

    const scene = new BlackboardScene();
    scene.configure({
      getSnapshot: getCurrentSnapshot,
      getSelfId,
      getDrawMode: () => {
        const inActiveMatch =
          !isSpectatorRef.current &&
          (screenRef.current === 'LOCAL_BATTLE' || screenRef.current === 'ONLINE_BATTLE');
        return {
          active: inActiveMatch && drawModeRef.current,
          type: drawTypeRef.current,
          allowRightClickDraw: inActiveMatch,
        };
      },
      callbacks: {
        onDrawCommit: (type, points) => {
          if (isSpectatorRef.current) return;
          if (screenRef.current === 'LOCAL_BATTLE') {
            const res = localEngineRef.current?.draw({ type, points });
            if (res && !res.ok && res.reason) flashDrawError(res.reason);
          } else if (screenRef.current === 'ONLINE_BATTLE') {
            networkClient.sendDraw({ type, points }).then((res) => {
              if (!res.ok && res.reason) flashDrawError(res.reason);
            });
          }
        },
        onWorldPointerMove: (x, y) => {
          pointerWorldRef.current = { x, y };
        },
        onWorldAttackHold: (holding) => {
          if (drawModeRef.current || isSpectatorRef.current) return;
          if (screenRef.current !== 'LOCAL_BATTLE' && screenRef.current !== 'ONLINE_BATTLE') return;
          keysRef.current.attack = holding;
          if (holding) oneShotRef.current.attackPressed = true;
        },
        onDrawError: flashDrawError,
        onCycleDrawType: (dir) => {
          if (screenRef.current !== 'LOCAL_BATTLE' && screenRef.current !== 'ONLINE_BATTLE') return;
          if (isSpectatorRef.current) return;
          cycleDrawType(dir);
        },
      },
    });
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: phaserHostRef.current,
      width: WORLD_WIDTH,
      height: WORLD_HEIGHT,
      backgroundColor: '#132920',
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      physics: {
        default: 'matter',
        matter: {
          gravity: { x: 0, y: 0 },
          debug: false,
        },
      },
      input: {
        activePointers: 4,
      },
      scene: [scene],
    });
    gameRef.current = game;

    // Live title-screen autonomous stick-figure duel
    const demo = new LocalBattleEngine({
      mode: 'ffa',
      mapId: 'classic',
      difficulty: 'normal',
      playerCount: 2,
      casualEvents: false,
      selfCustom: DEFAULT_CUSTOM,
      demoMode: true,
    });
    demo.start();
    demoEngineRef.current = demo;

    return () => {
      demo.stop();
      localEngineRef.current?.stop();
      game.destroy(true);
      gameRef.current = null;
      sceneRef.current = null;
    };
  }, [cycleDrawType, flashDrawError, getCurrentSnapshot, getSelfId]);

  // Socket.IO connection lifecycle
  useEffect(() => {
    networkClient.connect({
      onConnectionChange: (conn) => setOnlineConnected(conn),
      onRoomUpdated: (r) => setRoom(r),
      onGameStarted: (snap) => {
        localEngineRef.current?.stop();
        setResultSummary(null);
        setIsOnlineMatch(true);
        setIsPractice(false);
        setIsSpectator(networkClient.isSpectator);
        setDrawMode(false);
        setHudSnapshot(snap);
        setScreen('ONLINE_BATTLE');
      },
      onGameEnded: (summary) => {
        chalkAudio.victory();
        if (!networkClient.isSpectator && networkClient.playerId) {
          setRecords(recordMatchResult(summary, networkClient.playerId, true));
        }
        setResultSummary(summary);
        setScreen('RESULT');
      },
      onReturnLobby: () => {
        setResultSummary(null);
        setDrawMode(false);
        setScreen('LOBBY');
      },
    });
  }, []);

  // Input pump loop (30Hz for network, smooth feel for local) + HUD state refresh
  useEffect(() => {
    let lastHud = 0;
    const interval = window.setInterval(() => {
      const mode = screenRef.current;
      if (mode === 'LOCAL_BATTLE' || mode === 'ONLINE_BATTLE') {
        const snap = getCurrentSnapshot();

        if (!isSpectatorRef.current) {
          const selfId = getSelfId();
          const selfP = snap?.players.find((p) => p.id === selfId);
          const aimAngle = selfP
            ? Math.atan2(pointerWorldRef.current.y - selfP.y, pointerWorldRef.current.x - selfP.x)
            : 0;

          const payload: PlayerInputState = {
            seq: ++seqRef.current,
            left: keysRef.current.left || touchRef.current.left,
            right: keysRef.current.right || touchRef.current.right,
            jump: keysRef.current.jump || touchRef.current.jump,
            attack: !drawModeRef.current && (keysRef.current.attack || touchRef.current.attack),
            aimAngle,
            aimX: pointerWorldRef.current.x,
            aimY: pointerWorldRef.current.y,
            ...oneShotRef.current,
          };

          oneShotRef.current = {
            jumpPressed: false,
            dashPressed: false,
            attackPressed: false,
            skillPressed: false,
            eraserPressed: false,
            element1Pressed: false,
            element2Pressed: false,
          };

          if (mode === 'LOCAL_BATTLE') {
            localEngineRef.current?.setInput(payload);
          } else {
            networkClient.sendInput(payload);
          }
        }

        const now = performance.now();
        if (now - lastHud > 80) {
          lastHud = now;
          setHudSnapshot(snap);
        }
      }
    }, 33);
    return () => window.clearInterval(interval);
  }, [getCurrentSnapshot, getSelfId]);

  // Keyboard bindings (PC)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpenRef.current) return;
      if (screenRef.current !== 'LOCAL_BATTLE' && screenRef.current !== 'ONLINE_BATTLE') return;
      if (isSpectatorRef.current) return;

      const code = e.code;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;

      if (code === 'KeyA' || code === 'ArrowLeft') keysRef.current.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') keysRef.current.right = true;
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        keysRef.current.jump = true;
        oneShotRef.current.jumpPressed = true;
        chalkAudio.jump();
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        oneShotRef.current.dashPressed = true;
        chalkAudio.dash();
      }
      if (code === 'KeyE') oneShotRef.current.skillPressed = true;
      if (code === 'KeyF') oneShotRef.current.eraserPressed = true;
      if (code === 'KeyQ' || code === 'Tab') toggleDrawModeWithFeedback();
      if (code === 'Digit1') oneShotRef.current.element1Pressed = true;
      if (code === 'Digit2') oneShotRef.current.element2Pressed = true;
      if (code === 'KeyZ') {
        setDrawType('line');
        flashModeToast('チョーク: 自由線');
      }
      if (code === 'KeyX') {
        setDrawType('wall');
        flashModeToast('チョーク: 防御壁');
      }
      if (code === 'KeyC') {
        setDrawType('spike');
        flashModeToast('チョーク: トゲ');
      }
      if (code === 'KeyV') {
        setDrawType('spring');
        flashModeToast('チョーク: バネ');
      }
      if (code === 'KeyB') {
        setDrawType('oneway');
        flashModeToast('チョーク: 一方通行床');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'KeyA' || code === 'ArrowLeft') keysRef.current.left = false;
      if (code === 'KeyD' || code === 'ArrowRight') keysRef.current.right = false;
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') keysRef.current.jump = false;
    };

    const preventGesture = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('gesturestart', preventGesture);
    document.addEventListener('contextmenu', preventGesture);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('contextmenu', preventGesture);
    };
  }, [flashModeToast, toggleDrawModeWithFeedback]);

  const startLocalBattle = useCallback(
    (practice = false) => {
      chalkAudio.unlock();
      chalkAudio.click();
      localEngineRef.current?.stop();
      const engine = new LocalBattleEngine({
        mode: practice ? 'ffa' : settings.localMode,
        mapId: practice ? 'classic' : settings.localMap,
        difficulty: settings.cpuDifficulty,
        playerCount: practice ? 2 : settings.localPlayerCount,
        casualEvents: practice ? false : settings.casualEvents,
        selfCustom: customization,
        practiceMode: practice,
        onEnded: (summary) => {
          chalkAudio.victory();
          if (!practice) {
            setRecords(recordMatchResult(summary, engine.selfId, false));
          }
          setResultSummary(summary);
          setScreen('RESULT');
        },
      });
      engine.start();
      localEngineRef.current = engine;
      setIsOnlineMatch(false);
      setIsSpectator(false);
      setIsPractice(practice);
      setDrawMode(false);
      setResultSummary(null);
      setHudSnapshot(engine.getSnapshot());
      setScreen('LOCAL_BATTLE');
    },
    [customization, settings]
  );

  const exitMatch = useCallback(() => {
    localEngineRef.current?.stop();
    localEngineRef.current = null;
    setDrawMode(false);
    setHudSnapshot(null);
    setIsPractice(false);
    if (isOnlineMatch || isSpectator) {
      networkClient.leaveRoom();
      setRoom(null);
    }
    setIsSpectator(false);
    setScreen('TITLE');
  }, [isOnlineMatch, isSpectator]);

  const refreshPublicRooms = useCallback(async () => {
    const list = await networkClient.listRooms();
    setPublicRooms(list);
  }, []);

  const selfPlayer = !isSpectator ? hudSnapshot?.players.find((p) => p.id === getSelfId()) ?? null : null;
  const showTouchControls =
    !isSpectator && (settings.touchMode === 'always' || (settings.touchMode === 'auto' && isTouchDevice));

  return (
    <div className="game-touch-lock relative h-full w-full overflow-hidden bg-[#132920]">
      {/* Full-bleed Phaser 3 + Matter.js Chalkboard Canvas */}
      <div ref={phaserHostRef} className="game-touch-lock absolute inset-0 flex items-center justify-center" />

      {/* Title Screen */}
      {screen === 'TITLE' && (
        <TitleScreen
          customization={customization}
          onPlayLocal={() => startLocalBattle(false)}
          onPlayPractice={() => startLocalBattle(true)}
          onOpenLobby={() => {
            chalkAudio.unlock();
            chalkAudio.click();
            setLobbyError(null);
            setScreen('LOBBY');
          }}
          onOpenWeapons={() => {
            chalkAudio.click();
            setActiveModal('weapons');
          }}
          onOpenCustomize={() => {
            chalkAudio.click();
            setActiveModal('customize');
          }}
          onOpenRecords={() => {
            chalkAudio.click();
            setRecords(loadRecords());
            setActiveModal('records');
          }}
          onOpenSettings={() => {
            chalkAudio.click();
            setActiveModal('settings');
          }}
          onOpenTutorial={() => {
            chalkAudio.click();
            setActiveModal('tutorial');
          }}
        />
      )}

      {/* Online Lobby */}
      {screen === 'LOBBY' && (
        <LobbyScreen
          room={room}
          selfId={networkClient.playerId}
          connected={onlineConnected}
          customization={customization}
          errorMsg={lobbyError}
          publicRooms={publicRooms}
          onRefreshRooms={refreshPublicRooms}
          onCreateRoom={async () => {
            setLobbyError(null);
            const res = await networkClient.createRoom(customization);
            if (!res.ok) setLobbyError(res.reason ?? '作成失敗');
            else if (res.room) setRoom(res.room);
          }}
          onJoinRoom={async (code) => {
            setLobbyError(null);
            const res = await networkClient.joinRoom(code, customization);
            if (!res.ok) setLobbyError(res.reason ?? '参加失敗');
            else if (res.room) setRoom(res.room);
          }}
          onSpectateRoom={async (code) => {
            setLobbyError(null);
            const res = await networkClient.spectateRoom(code);
            if (!res.ok) setLobbyError(res.reason ?? '観戦参加失敗');
            else if (res.room) {
              setIsSpectator(true);
              setIsOnlineMatch(true);
              setRoom(res.room);
              if (res.room.phase === 'lobby') {
                setLobbyError('観戦参加中：ホストの試合開始を待っています');
              }
            }
          }}
          onQuickMatch={async () => {
            setLobbyError(null);
            const res = await networkClient.quickMatch(customization);
            if (!res.ok) setLobbyError(res.reason ?? 'マッチング失敗');
            else if (res.room) setRoom(res.room);
          }}
          onLeaveRoom={() => {
            networkClient.leaveRoom();
            setIsSpectator(false);
            setRoom(null);
          }}
          onBackTitle={() => setScreen('TITLE')}
          onOpenWeapons={() => setActiveModal('weapons')}
          onToggleReady={(ready) => networkClient.updatePlayer({ ready })}
          onSwitchTeam={(team) => networkClient.updatePlayer({ team })}
          onUpdateSettings={(s) => networkClient.updateSettings(s)}
          onStartMatch={async () => {
            const res = await networkClient.startMatch();
            if (!res.ok) setLobbyError(res.reason ?? '開始できませんでした');
          }}
        />
      )}

      {/* Active Battle HUD */}
      {(screen === 'LOCAL_BATTLE' || screen === 'ONLINE_BATTLE') && (
        <BattleHUD
          snapshot={hudSnapshot}
          selfPlayer={selfPlayer}
          drawMode={drawMode}
          drawType={drawType}
          showTouchControls={showTouchControls}
          drawErrorMsg={drawErrorMsg}
          modeToast={modeToast}
          isSpectator={isSpectator}
          isPractice={isPractice}
          onToggleDrawMode={toggleDrawModeWithFeedback}
          onSelectDrawType={(t) => {
            setDrawType(t);
            flashModeToast(`チョーク: ${DRAWING_TYPE_INFO[t].label}`);
          }}
          onExitMatch={exitMatch}
          onTouchMove={(dir) => {
            touchRef.current.left = dir.left;
            touchRef.current.right = dir.right;
          }}
          onTouchJump={(pressed) => {
            touchRef.current.jump = pressed;
            if (pressed) {
              oneShotRef.current.jumpPressed = true;
              chalkAudio.jump();
            }
          }}
          onTouchDash={() => {
            oneShotRef.current.dashPressed = true;
            chalkAudio.dash();
          }}
          onTouchAttack={(holding) => {
            touchRef.current.attack = holding;
            if (holding) oneShotRef.current.attackPressed = true;
          }}
          onTouchSkill={() => {
            oneShotRef.current.skillPressed = true;
          }}
          onTouchEraser={() => {
            oneShotRef.current.eraserPressed = true;
          }}
          onTouchElement={(slot) => {
            if (slot === 0) oneShotRef.current.element1Pressed = true;
            else oneShotRef.current.element2Pressed = true;
          }}
        />
      )}

      {/* Match Result */}
      {screen === 'RESULT' && resultSummary && (
        <ResultModal
          result={resultSummary}
          isOnline={isOnlineMatch}
          onRematch={() => {
            if (isOnlineMatch && !isSpectator) {
              networkClient.startMatch();
            } else if (!isOnlineMatch) {
              startLocalBattle(isPracticeRef.current);
            }
          }}
          onReturnLobby={
            isOnlineMatch
              ? () => {
                  networkClient.returnToLobby();
                  setScreen('LOBBY');
                }
              : undefined
          }
          onBackTitle={exitMatch}
        />
      )}

      {/* Modals */}
      {activeModal === 'weapons' && (
        <WeaponSelectModal
          selectedWeapon={customization.weapon}
          selectedElements={customization.elements}
          onSelectWeapon={(weapon) => setCustomization((prev) => ({ ...prev, weapon }))}
          onSelectElements={(elements) => setCustomization((prev) => ({ ...prev, elements }))}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'customize' && (
        <CustomizeModal
          customization={customization}
          onChange={setCustomization}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'records' && (
        <RecordsModal
          records={records}
          onReset={() => setRecords(resetRecords())}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'tutorial' && <TutorialOverlay onClose={() => setActiveModal('none')} />}
    </div>
  );
}
