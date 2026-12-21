# ASTEROID MAYHEM v1.0 — FIRST ORBIT

A 2D online space action battle game featuring **precision polygon gravity adhesion**, **zero-gravity weapon recoil propulsion**, **10-part Matter.js ragdoll physics**, **8 distinct weapons**, **3 polygonal maps**, **6 cosmic disasters**, **adaptive CPU AI**, and **real-time Socket.IO multiplayer**.

## Tech Stack

- **Frontend**: TypeScript, React 19, Vite, Tailwind CSS v4, HTML5 Canvas 2D (decoupled 60FPS loop)
- **Physics & Ragdolls**: Custom exact-edge polygon collision & adhesion simulator + Matter.js articulated 10-part ragdolls
- **Backend / Multiplayer**: Node.js, Express, Socket.IO (authoritative server-side room & fixed-timestep 60Hz simulation)
- **Audio**: Procedural Web Audio API synthesizer (distinct SFX per weapon + ambient cosmic BGM loop)

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The development server runs both the Vite client and the Socket.IO authoritative multiplayer server on port **3000**.

## Build & Production Start

```bash
npm run build
npm start
```

- `vite build` bundles the client into `dist/`.
- `esbuild` bundles `server.ts` into `dist-server/server.js`.
- `npm start` runs the production Express + Socket.IO server serving both static files and multiplayer rooms.

## Controls

### PC (Desktop)
- **A / D**: Walk along current asteroid face tangent
- **Space / W**: Jump off the surface along its exact outward normal
- **Mouse**: Aim
- **Left Click**: Primary attack (generates recoil)
- **Right Click**: Weapon special skill
- **Q**: Toggle precision gravity adhesion ON / OFF (no cooldown)
- **E**: Evasive dash
- **Tab**: Scoreboard
- **Esc**: Pause / Menu

### iPad / Smartphone
- **Left Stick**: Movement along face / zero-G thruster steering
- **Right Stick**: Aim & fire
- **Buttons**: `ATTACK`, `SKILL`, `GRAVITY`, `JUMP`, `DASH`
- Double-tap zoom, pinch zoom, context menu, text selection, and accidental scroll are disabled inside the game viewport.

## Implemented Features (v1.0)

- **Precision Gravity Adhesion (Exact Mode Only)**:
  - No normal averaging, no rotation interpolation.
  - Instant orientation snap across polygon edges, walls, slopes, and ceilings.
  - Short edge-lock timer prevents corner oscillation without smoothing normals.
  - Full velocity inheritance from moving and rotating asteroids upon release.
  - Complete zero-gravity inertial flight when adhesion is OFF.
- **10-Part Matter.js Ragdolls**: Head, torso, upper arms, forearms, thighs, and shins joined by physical constraints. Server transmits only torso position, velocity, spin, timer, and severity to save bandwidth.
- **8 Data-Driven Weapons**:
  - `ROCKET` (0 KO), `CRESCENT` (5 KO), `SOLAR` (10 KO), `METEOR` (20 KO), `COMET` (30 KO), `SATELLITE` (50 KO), `BLACK HOLE` (75 KO), `WORMHOLE` (100 KO)
  - All weapons are freely testable in **Training** mode regardless of unlock status.
- **3 Maps**: `ORBITAL FIELD`, `ROTATING BELT`, `BROKEN PLANET` (with destructible asteroids splitting into smaller adhere-able polygon fragments, rotating rocks, moving shuttles, and ice surfaces).
- **6 Cosmic Disasters**: `METEOR SHOWER`, `SOLAR STORM`, `BLACK HOLE`, `PLANET COLLISION`, `ZERO GRAVITY`, `NEW PLANET` (host toggleable, advance warnings, non-instant-kill capped damage).
- **4 Game Modes**: `QUICK BATTLE` (5 min), `SURVIVAL` (3 lives), `FREE BATTLE`, `TRAINING` (weapon swap, no-cooldown toggle).
- **Online Multiplayer**: Room creation, 4-character room codes, host controls, ready toggles, auto host-promotion on disconnect, session-token reconnection, authoritative cooldown/HP/KO verification, ping display.
- **CPU AI**: 3 difficulty tiers (`EASY`, `NORMAL`, `HARD`) with staggered update ticks, corner wrapping, recoil-based out-of-bounds recovery, disaster avoidance, and predictive aiming.
- **Quality Presets**: `POTATO`, `LOW`, `MEDIUM`, `HIGH`, `ULTRA` (visuals only; hitboxes and physics remain identical).
- **Audio Controls**: Independent Master, SE, and BGM volume sliders.
