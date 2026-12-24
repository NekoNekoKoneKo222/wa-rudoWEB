// server.ts
import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";

// src/shared/types.ts
var WORLD_WIDTH = 1920;
var WORLD_HEIGHT = 1080;
var FIXED_DT = 1 / 60;
var SNAPSHOT_INTERVAL_MS = 40;
var CELL_SIZE = 24;
var MAX_RAGDOLL_NODES = 10;
var RN_HEAD = 0;
var RN_TORSO = 1;
var RN_PELVIS = 2;
var RN_L_ELBOW = 3;
var RN_L_HAND = 4;
var RN_R_ELBOW = 5;
var RN_R_HAND = 6;
var RN_L_KNEE = 7;
var RN_L_FOOT = 8;
var RN_R_KNEE = 9;
var INK_TYPES = {
  [0 /* NORMAL */]: {
    id: 0 /* NORMAL */,
    code: "NRM",
    name: "Normal",
    nameJa: "\u30CE\u30FC\u30DE\u30EB",
    effect: "\u6A19\u6E96\u7684\u306A\u30A4\u30F3\u30AF\u3002\u6F5C\u4F0F\u3067\u9AD8\u901F\u56DE\u5FA9\uFF06\u58C1\u767B\u308A\u304C\u53EF\u80FD\u3002",
    friction: 0.85,
    restitution: 0.15,
    wallStick: 0.25,
    gravityScale: 1,
    speedMult: 1.08,
    explodePower: 0,
    viscosity: 0.45,
    accentSymbol: "\u25CF",
    badgeColor: "#94A3B8"
  },
  [1 /* SLIP */]: {
    id: 1 /* SLIP */,
    code: "SLP",
    name: "Slip",
    nameJa: "\u30B9\u30EA\u30C3\u30D7",
    effect: "\u6469\u64E6\u304C\u6FC0\u6E1B\u3057\u3001\u9AD8\u901F\u30B9\u30E9\u30A4\u30C7\u30A3\u30F3\u30B0\u3068\u6025\u52A0\u901F\u304C\u53EF\u80FD\u3002",
    friction: 0.14,
    restitution: 0.22,
    wallStick: 0.05,
    gravityScale: 1,
    speedMult: 1.42,
    explodePower: 0,
    viscosity: 0.12,
    accentSymbol: "///",
    badgeColor: "#38BDF8"
  },
  [2 /* BOUNCE */]: {
    id: 2 /* BOUNCE */,
    code: "BNC",
    name: "Bounce",
    nameJa: "\u30D0\u30A6\u30F3\u30C9",
    effect: "\u53CD\u767A\u529B\u304C\u5927\u5E45\u4E0A\u6607\u3002\u30B8\u30E3\u30F3\u30D7\u30FB\u30E9\u30B0\u30C9\u30FC\u30EB\u53CD\u5C04\u304C\u5F37\u5316\u3002",
    friction: 0.72,
    restitution: 1.28,
    wallStick: 0.15,
    gravityScale: 0.96,
    speedMult: 1.05,
    explodePower: 0,
    viscosity: 0.35,
    accentSymbol: "\u25CE",
    badgeColor: "#A855F7"
  },
  [3 /* GRIP */]: {
    id: 3 /* GRIP */,
    code: "GRP",
    name: "Grip",
    nameJa: "\u30B0\u30EA\u30C3\u30D7",
    effect: "\u58C1\u30FB\u5929\u4E95\u3078\u306E\u5438\u7740\u529B\u304C\u5411\u4E0A\u3002\u58C1\u767B\u308A\u3084\u9759\u6B62\u304C\u5BB9\u6613\u3002",
    friction: 1.65,
    restitution: 0.05,
    wallStick: 1,
    gravityScale: 0.82,
    speedMult: 1.02,
    explodePower: 0,
    viscosity: 0.75,
    accentSymbol: "\u22EE\u22EE",
    badgeColor: "#10B981"
  },
  [4 /* GRAVITY */]: {
    id: 4 /* GRAVITY */,
    code: "GRV",
    name: "Gravity",
    nameJa: "\u30B0\u30E9\u30D3\u30C6\u30A3",
    effect: "\u4E0A\u90E8\u306E\u5C40\u6240\u91CD\u529B\u3092\u8EFD\u6E1B\u3002\u7A7A\u4E2D\u30B3\u30F3\u30DC\u3068\u6D6E\u904A\u3092\u5EF6\u9577\u3002",
    friction: 0.82,
    restitution: 0.25,
    wallStick: 0.2,
    gravityScale: 0.42,
    speedMult: 1.1,
    explodePower: 0,
    viscosity: 0.3,
    accentSymbol: "\u25B2",
    badgeColor: "#6366F1"
  },
  [5 /* STICKY */]: {
    id: 5 /* STICKY */,
    code: "STK",
    name: "Sticky",
    nameJa: "\u30B9\u30C6\u30A3\u30C3\u30AD\u30FC",
    effect: "\u5F37\u7C98\u7740\u30A4\u30F3\u30AF\u3002\u6575\u306E\u79FB\u52D5\u30FB\u30B8\u30E3\u30F3\u30D7\u3092\u5F37\u304F\u59A8\u5BB3\u3002",
    friction: 1.9,
    restitution: 0.02,
    wallStick: 0.85,
    gravityScale: 1.18,
    speedMult: 0.56,
    explodePower: 0,
    viscosity: 0.95,
    accentSymbol: "#",
    badgeColor: "#F59E0B"
  },
  [6 /* BOOST */]: {
    id: 6 /* BOOST */,
    code: "BST",
    name: "Boost",
    nameJa: "\u30D6\u30FC\u30B9\u30C8",
    effect: "\u901A\u904E\u3059\u308B\u3068\u6D41\u52D5\u65B9\u5411\u3078\u52A0\u901F\u30B8\u30A7\u30C3\u30C8\u304C\u767A\u751F\u3002",
    friction: 0.32,
    restitution: 0.35,
    wallStick: 0.2,
    gravityScale: 0.92,
    speedMult: 1.55,
    explodePower: 0,
    viscosity: 0.18,
    accentSymbol: "\xBB",
    badgeColor: "#22D3EE"
  },
  [7 /* EXPLODE */]: {
    id: 7 /* EXPLODE */,
    code: "EXP",
    name: "Explode",
    nameJa: "\u30A8\u30AF\u30B9\u30D7\u30ED\u30FC\u30C9",
    effect: "\u5F37\u653B\u6483\u3084\u904E\u91CF\u7740\u5F3E\u3067\u8D77\u7206\u3057\u3001\u5468\u56F2\u3092\u5439\u304D\u98DB\u3070\u3059\u3002",
    friction: 0.88,
    restitution: 0.28,
    wallStick: 0.22,
    gravityScale: 1,
    speedMult: 1,
    explodePower: 1,
    viscosity: 0.48,
    accentSymbol: "\u2733",
    badgeColor: "#F43F5E"
  },
  [8 /* MAGNET */]: {
    id: 8 /* MAGNET */,
    code: "MAG",
    name: "Magnet",
    nameJa: "\u78C1\u529B",
    effect: "\u91D1\u5C5E\u30AE\u30DF\u30C3\u30AF\u3084\u91CD\u529B\u30A4\u30F3\u30AF\u3068\u53CD\u5FDC\u3057\u3001\u5F37\u78C1\u5834\u3092\u751F\u3080\u3002",
    friction: 0.9,
    restitution: 0.12,
    wallStick: 0.35,
    gravityScale: 0.9,
    speedMult: 1.02,
    explodePower: 0,
    viscosity: 0.55,
    accentSymbol: "\u03A9",
    badgeColor: "#A78BFA"
  },
  [9 /* HARDEN */]: {
    id: 9 /* HARDEN */,
    code: "HRD",
    name: "Harden",
    nameJa: "\u786C\u5316",
    effect: "\u9AD8\u7C98\u5EA6\u306E\u7D50\u6676\u30A4\u30F3\u30AF\u3002\u7206\u767A\u3068\u7834\u7247\u5316\u3001\u7C98\u7740\u3068\u62D8\u675F\u3092\u751F\u3080\u3002",
    friction: 1.35,
    restitution: 0.45,
    wallStick: 0.65,
    gravityScale: 1.05,
    speedMult: 0.92,
    explodePower: 0,
    viscosity: 0.88,
    accentSymbol: "\u25C6",
    badgeColor: "#CBD5E1"
  },
  [10 /* FOAM */]: {
    id: 10 /* FOAM */,
    code: "FOM",
    name: "Foam",
    nameJa: "\u767A\u6CE1",
    effect: "\u8EFD\u304F\u5E83\u304C\u308B\u6CE1\u30A4\u30F3\u30AF\u3002\u98A8\u5727\u3068\u6DF7\u3056\u308B\u3068\u5927\u5D50\u306B\u306A\u308A\u5E83\u57DF\u5857\u88C5\u3002",
    friction: 0.65,
    restitution: 0.55,
    wallStick: 0.3,
    gravityScale: 0.72,
    speedMult: 1.15,
    explodePower: 0,
    viscosity: 0.2,
    accentSymbol: "\u25CB",
    badgeColor: "#67E8F9"
  },
  [11 /* WIND */]: {
    id: 11 /* WIND */,
    code: "WND",
    name: "Wind",
    nameJa: "\u98A8\u5727",
    effect: "\u6D41\u308C\u65B9\u5411\u306B\u6C17\u6D41\u3092\u767A\u751F\u3002\u91CD\u529B\u30FB\u767A\u6CE1\u3068\u5F37\u70C8\u306A\u8907\u5408\u53CD\u5FDC\u3002",
    friction: 0.4,
    restitution: 0.32,
    wallStick: 0.12,
    gravityScale: 0.78,
    speedMult: 1.32,
    explodePower: 0,
    viscosity: 0.15,
    accentSymbol: "\u2248",
    badgeColor: "#2DD4BF"
  },
  [12 /* FREEZE */]: {
    id: 12 /* FREEZE */,
    code: "FRZ",
    name: "Freeze",
    nameJa: "\u6C37\u7D50",
    effect: "\u51B7\u5374\u786C\u5316\u30A4\u30F3\u30AF\u3002\u30B9\u30EA\u30C3\u30D7\u3068\u6DF7\u3056\u308B\u3068\u8D85\u4F4E\u6469\u64E6\u306E\u6C37\u5E8A\u3092\u5F62\u6210\u3002",
    friction: 0.08,
    restitution: 0.38,
    wallStick: 0.04,
    gravityScale: 1,
    speedMult: 1.36,
    explodePower: 0,
    viscosity: 0.22,
    accentSymbol: "\u2744",
    badgeColor: "#BAE6FD"
  }
};
var WEAPONS = [
  {
    id: 0 /* PAINT_PISTOL */,
    name: "Paint Pistol",
    nameJa: "\u30DA\u30A4\u30F3\u30C8\u30D4\u30B9\u30C8\u30EB",
    role: "\u4E07\u80FD\u30D0\u30E9\u30F3\u30B9",
    atk: 6,
    paint: 7,
    mob: 8,
    combo: 8,
    shootDamage: 9,
    shootInkCost: 5,
    shootCooldown: 0.16,
    shootSpeed: 980,
    shootSpread: 0.05,
    shootCount: 1,
    shootRecoil: 145,
    shootRadius: 9,
    lightDamage: 10,
    lightKnockback: 310,
    lightRange: 64,
    lightCooldown: 0.24,
    heavyDamage: 20,
    heavyKnockback: 760,
    heavyRange: 80,
    heavyCooldown: 0.62,
    heavyInkCost: 14,
    specialName: "\u30D0\u30FC\u30B9\u30C8\u30B9\u30D7\u30E9\u30C3\u30B7\u30E5",
    specialDamage: 12,
    specialKnockback: 460,
    specialCooldown: 2.2,
    specialInkCost: 22,
    ragdollThreshold: 640,
    description: "\u9AD8\u9023\u5C04\u306E\u30A4\u30F3\u30AF\u5F3E\u3068\u4E0B\u5C04\u6483\u53CD\u52D5\u30B8\u30E3\u30F3\u30D7\u304C\u512A\u79C0\u3002\u3042\u3089\u3086\u308B\u30B3\u30F3\u30DC\u306E\u8D77\u70B9\u3002"
  },
  {
    id: 1 /* INK_BLADE */,
    name: "Ink Blade",
    nameJa: "\u30A4\u30F3\u30AF\u30D6\u30EC\u30FC\u30C9",
    role: "\u8FD1\u63A5\u30B3\u30F3\u30DC",
    atk: 8,
    paint: 5,
    mob: 9,
    combo: 10,
    shootDamage: 11,
    shootInkCost: 8,
    shootCooldown: 0.32,
    shootSpeed: 880,
    shootSpread: 0.02,
    shootCount: 1,
    shootRecoil: 90,
    shootRadius: 11,
    lightDamage: 13,
    lightKnockback: 320,
    lightRange: 92,
    lightCooldown: 0.18,
    heavyDamage: 24,
    heavyKnockback: 860,
    heavyRange: 108,
    heavyCooldown: 0.56,
    heavyInkCost: 12,
    specialName: "\u9583\u5149\u30A4\u30F3\u30AF\u65AC\u308A",
    specialDamage: 19,
    specialKnockback: 690,
    specialCooldown: 2.5,
    specialInkCost: 20,
    ragdollThreshold: 610,
    description: "\u9AD8\u901F\u4E09\u6BB5\u65AC\u308A\u3068\u7A7A\u4E2D\u8FFD\u6483\u306B\u7279\u5316\u3002\u7279\u6B8A\u6280\u3067\u6575\u3092\u3059\u308A\u629C\u3051\u3066\u6253\u3061\u4E0A\u3052\u308B\u3002"
  },
  {
    id: 2 /* BOUNCE_HAMMER */,
    name: "Bounce Hammer",
    nameJa: "\u30D0\u30A6\u30F3\u30C9\u30CF\u30F3\u30DE\u30FC",
    role: "\u30E9\u30B0\u30C9\u30FC\u30EB\u5439\u98DB\u3070\u3057",
    atk: 10,
    paint: 6,
    mob: 5,
    combo: 7,
    shootDamage: 14,
    shootInkCost: 14,
    shootCooldown: 0.48,
    shootSpeed: 700,
    shootSpread: 0.08,
    shootCount: 1,
    shootRecoil: 240,
    shootRadius: 15,
    lightDamage: 18,
    lightKnockback: 540,
    lightRange: 96,
    lightCooldown: 0.36,
    heavyDamage: 32,
    heavyKnockback: 1160,
    heavyRange: 118,
    heavyCooldown: 0.85,
    heavyInkCost: 20,
    specialName: "\u30D4\u30F3\u30DC\u30FC\u30EB\u30B9\u30DE\u30C3\u30B7\u30E5",
    specialDamage: 28,
    specialKnockback: 1280,
    specialCooldown: 3.1,
    specialInkCost: 28,
    ragdollThreshold: 490,
    description: "\u4E00\u6483\u3067\u6575\u3092\u30E9\u30B0\u30C9\u30FC\u30EB\u5316\u3057\u3066\u58C1\u3084\u5E8A\u3078\u6FC0\u7A81\u3055\u305B\u308B\u8D85\u91CD\u91CF\u30CF\u30F3\u30DE\u30FC\u3002"
  },
  {
    id: 3 /* ROLLER_DASH */,
    name: "Roller Dash",
    nameJa: "\u30ED\u30FC\u30E9\u30FC\u30C0\u30C3\u30B7\u30E5",
    role: "\u5857\u308A\u9762\u7A4D\u5236\u5727",
    atk: 7,
    paint: 10,
    mob: 8,
    combo: 6,
    shootDamage: 8,
    shootInkCost: 9,
    shootCooldown: 0.36,
    shootSpeed: 680,
    shootSpread: 0.38,
    shootCount: 5,
    shootRecoil: 170,
    shootRadius: 9,
    lightDamage: 14,
    lightKnockback: 460,
    lightRange: 84,
    lightCooldown: 0.28,
    heavyDamage: 23,
    heavyKnockback: 820,
    heavyRange: 96,
    heavyCooldown: 0.68,
    heavyInkCost: 18,
    specialName: "\u7A81\u6483\u30ED\u30FC\u30E9\u30FC\u30A6\u30A7\u30A4\u30D6",
    specialDamage: 21,
    specialKnockback: 790,
    specialCooldown: 2.6,
    specialInkCost: 24,
    ragdollThreshold: 600,
    description: "\u6247\u72B6\u30B9\u30D7\u30E9\u30C3\u30B7\u30E5\u3068\u9AD8\u901F\u7A81\u9032\u3067\u5730\u5F62\u3092\u4E00\u77AC\u3067\u5857\u308A\u66FF\u3048\u308B\u9663\u53D6\u308A\u7279\u5316\u6B66\u5668\u3002"
  },
  {
    id: 4 /* GRAVITY_BRUSH */,
    name: "Gravity Brush",
    nameJa: "\u30B0\u30E9\u30D3\u30C6\u30A3\u30D6\u30E9\u30B7",
    role: "\u6D6E\u904A\uFF06\u7A7A\u9593\u5236\u5FA1",
    atk: 6,
    paint: 9,
    mob: 7,
    combo: 9,
    shootDamage: 10,
    shootInkCost: 8,
    shootCooldown: 0.26,
    shootSpeed: 760,
    shootSpread: 0.14,
    shootCount: 2,
    shootRecoil: 165,
    shootRadius: 11,
    lightDamage: 11,
    lightKnockback: 360,
    lightRange: 98,
    lightCooldown: 0.25,
    heavyDamage: 20,
    heavyKnockback: 740,
    heavyRange: 112,
    heavyCooldown: 0.65,
    heavyInkCost: 16,
    specialName: "\u53CD\u91CD\u529B\u30A6\u30A7\u30FC\u30D6",
    specialDamage: 15,
    specialKnockback: 710,
    specialCooldown: 2.8,
    specialInkCost: 25,
    ragdollThreshold: 590,
    description: "\u6575\u3092\u6D6E\u304B\u305B\u306A\u304C\u3089\u5E83\u3044\u7BC4\u56F2\u3092\u5857\u88C5\u3002\u30A8\u30A2\u30B8\u30E3\u30B0\u30EB\u30B3\u30F3\u30DC\u3078\u306E\u63A5\u7D9A\u304C\u6975\u3081\u3066\u5BB9\u6613\u3002"
  },
  {
    id: 5 /* INK_GRAPPLE */,
    name: "Ink Grapple",
    nameJa: "\u30A4\u30F3\u30AF\u30B0\u30E9\u30C3\u30D7\u30EB",
    role: "\u9AD8\u901F\u5F15\u304D\u5BC4\u305B",
    atk: 7,
    paint: 6,
    mob: 10,
    combo: 9,
    shootDamage: 11,
    shootInkCost: 7,
    shootCooldown: 0.24,
    shootSpeed: 1060,
    shootSpread: 0.03,
    shootCount: 1,
    shootRecoil: 110,
    shootRadius: 8,
    lightDamage: 12,
    lightKnockback: 330,
    lightRange: 86,
    lightCooldown: 0.23,
    heavyDamage: 22,
    heavyKnockback: 820,
    heavyRange: 100,
    heavyCooldown: 0.6,
    heavyInkCost: 14,
    specialName: "\u30EF\u30A4\u30E4\u30FC\u30AD\u30E3\u30C3\u30C1",
    specialDamage: 14,
    specialKnockback: 600,
    specialCooldown: 2.4,
    specialInkCost: 18,
    ragdollThreshold: 600,
    description: "\u5730\u5F62\u3084\u6575\u3092\u30A4\u30F3\u30AF\u30EF\u30A4\u30E4\u30FC\u3067\u5F15\u304D\u5BC4\u305B\u308B\u9AD8\u6A5F\u52D5\u30D5\u30C3\u30AF\u3002\u843D\u4E0B\u304B\u3089\u306E\u5FA9\u5E30\u3082\u6700\u5F37\u3002"
  },
  {
    id: 6 /* PAINT_CANNON */,
    name: "Paint Cannon",
    nameJa: "\u30DA\u30A4\u30F3\u30C8\u30AD\u30E3\u30CE\u30F3",
    role: "\u8D85\u53CD\u52D5\u30FB\u7206\u767A",
    atk: 9,
    paint: 9,
    mob: 6,
    combo: 7,
    shootDamage: 22,
    shootInkCost: 18,
    shootCooldown: 0.56,
    shootSpeed: 740,
    shootSpread: 0.04,
    shootCount: 1,
    shootRecoil: 410,
    shootRadius: 18,
    lightDamage: 15,
    lightKnockback: 490,
    lightRange: 82,
    lightCooldown: 0.34,
    heavyDamage: 29,
    heavyKnockback: 1050,
    heavyRange: 104,
    heavyCooldown: 0.82,
    heavyInkCost: 22,
    specialName: "\u30ED\u30B1\u30C3\u30C8\u30B9\u30D7\u30E9\u30C3\u30B7\u30E5",
    specialDamage: 26,
    specialKnockback: 1120,
    specialCooldown: 3.3,
    specialInkCost: 30,
    ragdollThreshold: 530,
    description: "\u5DE8\u5927\u306A\u7206\u88C2\u30A4\u30F3\u30AF\u5F3E\u3068\u5727\u5012\u7684\u53CD\u52D5\u30B8\u30E3\u30F3\u30D7\u3067\u7A7A\u3092\u821E\u3046\u7832\u6483\u30B9\u30BF\u30A4\u30EB\u3002"
  },
  {
    id: 7 /* SPIN_YOYO */,
    name: "Spin Yo-Yo",
    nameJa: "\u30B9\u30D4\u30F3\u30E8\u30FC\u30E8\u30FC",
    role: "\u4E2D\u8DDD\u96E2\u591A\u6BB5",
    atk: 8,
    paint: 8,
    mob: 7,
    combo: 10,
    shootDamage: 10,
    shootInkCost: 7,
    shootCooldown: 0.2,
    shootSpeed: 900,
    shootSpread: 0.06,
    shootCount: 2,
    shootRecoil: 110,
    shootRadius: 10,
    lightDamage: 11,
    lightKnockback: 280,
    lightRange: 112,
    lightCooldown: 0.22,
    heavyDamage: 22,
    heavyKnockback: 810,
    heavyRange: 132,
    heavyCooldown: 0.62,
    heavyInkCost: 16,
    specialName: "\u30C8\u30EB\u30CD\u30FC\u30C9\u30B9\u30D4\u30F3",
    specialDamage: 18,
    specialKnockback: 680,
    specialCooldown: 2.7,
    specialInkCost: 22,
    ragdollThreshold: 620,
    description: "\u9577\u3044\u30EA\u30FC\u30C1\u306E\u56DE\u8EE2\u591A\u6BB5\u30D2\u30C3\u30C8\u3067\u30B3\u30F3\u30DC\u6570\u3092\u7A3C\u304E\u306A\u304C\u3089\u5E83\u7BC4\u56F2\u306B\u30A4\u30F3\u30AF\u3092\u6492\u304F\u3002"
  },
  // === v1.1 New Weapons ===
  {
    id: 8 /* INK_CHAINSAW */,
    name: "Ink Chainsaw",
    nameJa: "\u30A4\u30F3\u30AF\u30C1\u30A7\u30FC\u30F3\u30BD\u30FC",
    role: "\u8D85\u8FD1\u63A5\u9023\u6483",
    atk: 9,
    paint: 7,
    mob: 7,
    combo: 10,
    shootDamage: 7,
    shootInkCost: 5,
    shootCooldown: 0.12,
    shootSpeed: 640,
    shootSpread: 0.25,
    shootCount: 2,
    shootRecoil: 40,
    shootRadius: 8,
    lightDamage: 9,
    lightKnockback: 190,
    lightRange: 78,
    lightCooldown: 0.11,
    heavyDamage: 26,
    heavyKnockback: 760,
    heavyRange: 96,
    heavyCooldown: 0.58,
    heavyInkCost: 16,
    specialName: "\u30C1\u30A7\u30FC\u30F3\u30E9\u30C3\u30B7\u30E5",
    specialDamage: 22,
    specialKnockback: 690,
    specialCooldown: 2.5,
    specialInkCost: 22,
    ragdollThreshold: 590,
    description: "\u8D85\u9AD8\u901F\u306E\u9023\u7D9A\u5207\u65AD\u3068\u5468\u56F2\u3078\u306E\u30A4\u30F3\u30AF\u98DB\u6563\u3067\u8FD1\u8DDD\u96E2\u30B3\u30F3\u30DC\u3092\u523B\u307F\u8FBC\u3080\u3002"
  },
  {
    id: 9 /* SPRING_GLOVE */,
    name: "Spring Glove",
    nameJa: "\u30B9\u30D7\u30EA\u30F3\u30B0\u30B0\u30ED\u30FC\u30D6",
    role: "\u4F38\u7E2E\u5F37\u30CE\u30C3\u30AF\u30D0\u30C3\u30AF",
    atk: 9,
    paint: 6,
    mob: 7,
    combo: 8,
    shootDamage: 12,
    shootInkCost: 9,
    shootCooldown: 0.34,
    shootSpeed: 980,
    shootSpread: 0.04,
    shootCount: 1,
    shootRecoil: 180,
    shootRadius: 12,
    lightDamage: 15,
    lightKnockback: 620,
    lightRange: 126,
    lightCooldown: 0.28,
    heavyDamage: 30,
    heavyKnockback: 1240,
    heavyRange: 148,
    heavyCooldown: 0.78,
    heavyInkCost: 18,
    specialName: "\u30B9\u30D7\u30EA\u30F3\u30B0\u30D0\u30FC\u30B9\u30C8",
    specialDamage: 26,
    specialKnockback: 1320,
    specialCooldown: 2.9,
    specialInkCost: 24,
    ragdollThreshold: 500,
    description: "\u30D0\u30CD\u5F0F\u30D1\u30F3\u30C1\u3067\u4E2D\u8DDD\u96E2\u304B\u3089\u4E00\u6C17\u306B\u30E9\u30B0\u30C9\u30FC\u30EB\u5316\uFF06\u58C1\u53CD\u5C04\u3078\u53E9\u304D\u8FBC\u3080\u3002"
  },
  {
    id: 10 /* PAINT_DISC */,
    name: "Paint Disc",
    nameJa: "\u30DA\u30A4\u30F3\u30C8\u30C7\u30A3\u30B9\u30AF",
    role: "\u58C1\u53CD\u5C04\u30B3\u30F3\u30DC",
    atk: 7,
    paint: 9,
    mob: 8,
    combo: 9,
    shootDamage: 11,
    shootInkCost: 9,
    shootCooldown: 0.32,
    shootSpeed: 960,
    shootSpread: 0.02,
    shootCount: 1,
    shootRecoil: 70,
    shootRadius: 13,
    lightDamage: 12,
    lightKnockback: 310,
    lightRange: 82,
    lightCooldown: 0.24,
    heavyDamage: 21,
    heavyKnockback: 790,
    heavyRange: 96,
    heavyCooldown: 0.62,
    heavyInkCost: 16,
    specialName: "\u30DE\u30EB\u30C1\u30C7\u30A3\u30B9\u30AF",
    specialDamage: 13,
    specialKnockback: 460,
    specialCooldown: 2.6,
    specialInkCost: 24,
    ragdollThreshold: 600,
    description: "\u58C1\u3084\u5E8A\u3067\u6700\u59275\u56DE\u53CD\u5C04\u3057\u8ECC\u9053\u4E0A\u3092\u5857\u308A\u7D9A\u3051\u308B\u30D4\u30F3\u30DC\u30FC\u30EB\u5186\u76E4\u6B66\u5668\u3002"
  },
  {
    id: 11 /* INK_VACUUM */,
    name: "Ink Vacuum",
    nameJa: "\u30A4\u30F3\u30AF\u30D0\u30AD\u30E5\u30FC\u30E0",
    role: "\u5438\u5F15\uFF06\u518D\u5229\u7528",
    atk: 6,
    paint: 8,
    mob: 7,
    combo: 7,
    shootDamage: 14,
    shootInkCost: 6,
    shootCooldown: 0.28,
    shootSpeed: 1020,
    shootSpread: 0.06,
    shootCount: 1,
    shootRecoil: 220,
    shootRadius: 15,
    lightDamage: 10,
    lightKnockback: -320,
    lightRange: 135,
    lightCooldown: 0.22,
    heavyDamage: 25,
    heavyKnockback: 920,
    heavyRange: 110,
    heavyCooldown: 0.68,
    heavyInkCost: 14,
    specialName: "\u5438\u5F15\u30D5\u30A3\u30FC\u30EB\u30C9",
    specialDamage: 14,
    specialKnockback: 520,
    specialCooldown: 3,
    specialInkCost: 20,
    ragdollThreshold: 590,
    description: "\u6575\u30A4\u30F3\u30AF\u3092\u5438\u3044\u53D6\u3063\u3066\u81EA\u30BF\u30F3\u30AF\u3078\u9084\u5143\u3057\u3001\u5727\u7E2E\u5F3E\u3068\u3057\u3066\u53E9\u304D\u8FD4\u3059\u3002"
  },
  {
    id: 12 /* INK_PILE_BUNKER */,
    name: "Ink Pile Bunker",
    nameJa: "\u30D1\u30A4\u30EB\u30D0\u30F3\u30AB\u30FC",
    role: "\u77AC\u9593\u8D85\u706B\u529B",
    atk: 10,
    paint: 5,
    mob: 6,
    combo: 7,
    shootDamage: 16,
    shootInkCost: 15,
    shootCooldown: 0.54,
    shootSpeed: 1180,
    shootSpread: 0.01,
    shootCount: 1,
    shootRecoil: 340,
    shootRadius: 12,
    lightDamage: 20,
    lightKnockback: 680,
    lightRange: 76,
    lightCooldown: 0.42,
    heavyDamage: 38,
    heavyKnockback: 1340,
    heavyRange: 94,
    heavyCooldown: 0.96,
    heavyInkCost: 22,
    specialName: "\u5730\u9762\u7A7F\u5B54\u30A4\u30F3\u30D1\u30AF\u30C8",
    specialDamage: 32,
    specialKnockback: 1260,
    specialCooldown: 3.4,
    specialInkCost: 28,
    ragdollThreshold: 450,
    description: "\u4E00\u6483\u306E\u7834\u58CA\u529B\u3068\u885D\u6483\u529B\u306F\u5168\u6B66\u5668\u6700\u5F37\u3002\u8DDD\u96E2\u3092\u8A70\u3081\u3066\u8CAB\u901A\u885D\u6483\u3092\u6483\u3061\u8FBC\u3080\u3002"
  },
  {
    id: 13 /* FLUID_HOSE */,
    name: "Fluid Hose",
    nameJa: "\u30D5\u30EB\u30A4\u30C9\u30DB\u30FC\u30B9",
    role: "\u6D41\u4F53\uFF06\u30B5\u30FC\u30D5\u30A3\u30F3\u8D77\u70B9",
    atk: 6,
    paint: 10,
    mob: 8,
    combo: 8,
    shootDamage: 6,
    shootInkCost: 4,
    shootCooldown: 0.08,
    shootSpeed: 840,
    shootSpread: 0.12,
    shootCount: 1,
    shootRecoil: 85,
    shootRadius: 10,
    lightDamage: 10,
    lightKnockback: 380,
    lightRange: 104,
    lightCooldown: 0.24,
    heavyDamage: 19,
    heavyKnockback: 820,
    heavyRange: 116,
    heavyCooldown: 0.64,
    heavyInkCost: 16,
    specialName: "\u30A4\u30F3\u30AF\u30A6\u30A7\u30FC\u30D6",
    specialDamage: 16,
    specialKnockback: 760,
    specialCooldown: 2.4,
    specialInkCost: 22,
    ragdollThreshold: 620,
    description: "\u5927\u91CF\u306E\u6D41\u52D5\u30A4\u30F3\u30AF\u3092\u9023\u7D9A\u5674\u5C04\u3057\u3001\u9AD8\u901F\u30B5\u30FC\u30D5\u30A3\u30F3\u7D4C\u8DEF\u3068\u6CE2\u3092\u4E00\u77AC\u3067\u4F5C\u308B\u3002"
  },
  {
    id: 14 /* PAINT_BOOMERANG */,
    name: "Paint Boomerang",
    nameJa: "\u30DA\u30A4\u30F3\u30C8\u30D6\u30FC\u30E1\u30E9\u30F3",
    role: "\u5F80\u5FA9\u30DE\u30EB\u30C1\u30D2\u30C3\u30C8",
    atk: 8,
    paint: 9,
    mob: 8,
    combo: 9,
    shootDamage: 12,
    shootInkCost: 10,
    shootCooldown: 0.36,
    shootSpeed: 890,
    shootSpread: 0.02,
    shootCount: 1,
    shootRecoil: 65,
    shootRadius: 14,
    lightDamage: 12,
    lightKnockback: 340,
    lightRange: 96,
    lightCooldown: 0.24,
    heavyDamage: 24,
    heavyKnockback: 840,
    heavyRange: 112,
    heavyCooldown: 0.66,
    heavyInkCost: 16,
    specialName: "\u30C4\u30A4\u30F3\u30EA\u30BF\u30FC\u30F3",
    specialDamage: 16,
    specialKnockback: 600,
    specialCooldown: 2.7,
    specialInkCost: 24,
    ragdollThreshold: 590,
    description: "\u6295\u3052\u305F\u5F8C\u306B\u81EA\u5206\u306E\u5143\u3078\u623B\u308B\u8ECC\u9053\u3067\u80CC\u5F8C\u304B\u3089\u306E\u8FFD\u6483\u3068\u5E83\u57DF\u5857\u88C5\u3092\u540C\u6642\u5B9F\u73FE\u3002"
  },
  {
    id: 15 /* GRAVITY_ANCHOR */,
    name: "Gravity Anchor",
    nameJa: "\u30B0\u30E9\u30D3\u30C6\u30A3\u30A2\u30F3\u30AB\u30FC",
    role: "\u91CD\u529B\u56FA\u5B9A\uFF06\u5236\u5727",
    atk: 8,
    paint: 7,
    mob: 6,
    combo: 10,
    shootDamage: 13,
    shootInkCost: 11,
    shootCooldown: 0.42,
    shootSpeed: 760,
    shootSpread: 0.04,
    shootCount: 1,
    shootRecoil: 140,
    shootRadius: 14,
    lightDamage: 14,
    lightKnockback: 460,
    lightRange: 102,
    lightCooldown: 0.3,
    heavyDamage: 24,
    heavyKnockback: 920,
    heavyRange: 118,
    heavyCooldown: 0.72,
    heavyInkCost: 18,
    specialName: "\u91CD\u529B\u56FA\u5B9A\u30D5\u30A3\u30FC\u30EB\u30C9",
    specialDamage: 16,
    specialKnockback: 540,
    specialCooldown: 3.1,
    specialInkCost: 26,
    ragdollThreshold: 560,
    description: "\u7740\u5F3E\u5730\u70B9\u306B\u5F15\u529B\u30A2\u30F3\u30AB\u30FC\u3092\u5C55\u958B\u3057\u3001\u6575\u3092\u5F15\u304D\u305A\u308A\u8FBC\u3093\u3067\u30B3\u30F3\u30DC\u3078\u7E4B\u3052\u308B\u3002"
  }
];
var GAME_MODES = [
  {
    id: "TURF_PHYSICS" /* TURF_PHYSICS */,
    name: "TURF PHYSICS",
    nameJa: "\u30BF\u30FC\u30D5\u30D5\u30A3\u30B8\u30C3\u30AF\u30B9",
    durationSec: 180,
    knockbackMult: 1,
    description: "3\u5206\u9593\u3067\u5E8A\u30FB\u58C1\u30FB\u5929\u4E95\u306E\u5857\u308A\u9762\u7A4D\u5360\u6709\u7387\u3092\u7AF6\u3046\u6A19\u6E96\u30EB\u30FC\u30EB\u3002"
  },
  {
    id: "COMBO_ARENA" /* COMBO_ARENA */,
    name: "COMBO ARENA",
    nameJa: "\u30B3\u30F3\u30DC\u30A2\u30EA\u30FC\u30CA",
    durationSec: 150,
    knockbackMult: 1.08,
    description: "KO\u6570\u3068\u30B3\u30F3\u30DC\u9023\u643A\u30B9\u30B3\u30A2\u306E\u5408\u8A08\u3067\u52DD\u6557\u3092\u6C7A\u3081\u308B\u30C6\u30AF\u30CB\u30AB\u30EB\u5BFE\u6226\u3002"
  },
  {
    id: "RAGDOLL_MAYHEM" /* RAGDOLL_MAYHEM */,
    name: "RAGDOLL MAYHEM",
    nameJa: "\u30E9\u30B0\u30C9\u30FC\u30EB\u30E1\u30A4\u30D8\u30E0",
    durationSec: 150,
    knockbackMult: 1.72,
    description: "\u30CE\u30C3\u30AF\u30D0\u30C3\u30AF\u3068\u58C1\u53CD\u5C04\u30C0\u30E1\u30FC\u30B8\u304C\u5927\u5E45\u5F37\u5316\u3055\u308C\u305F\u8D85\u7269\u7406\u4E71\u95D8\u3002"
  },
  {
    id: "INK_DOMINATION" /* INK_DOMINATION */,
    name: "INK DOMINATION",
    nameJa: "\u30A4\u30F3\u30AF\u30C9\u30DF\u30CD\u30FC\u30B7\u30E7\u30F3",
    durationSec: 180,
    knockbackMult: 1.05,
    description: "\u4E2D\u592E\u5236\u5727\u30BE\u30FC\u30F3\u3092\u81EA\u30C1\u30FC\u30E0\u8272\u3067\u5857\u308A\u7DAD\u6301\u3057\u3001\u30DD\u30A4\u30F3\u30C8\u5148\u53D6\u3092\u76EE\u6307\u3059\u3002"
  }
];
var DEFAULT_KEY_BINDINGS = {
  left: "KeyA",
  right: "KeyD",
  jump: "KeyW",
  down: "KeyS",
  dash: "ShiftLeft",
  heavy: "KeyE",
  special: "KeyQ",
  tech: "KeyR",
  dive: "KeyF",
  rope: "KeyG",
  grab: "KeyT",
  surf: "KeyC"
};
var DEFAULT_SETTINGS = {
  quality: "HIGH" /* HIGH */,
  volume: 0.65,
  muted: false,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
  touch: {
    enabled: "AUTO",
    scale: 1,
    opacity: 0.75,
    offsetY: 0,
    spreadX: 0
  },
  showDebug: false
};
var BTN_JUMP = 1 << 0;
var BTN_SHOOT = 1 << 1;
var BTN_LIGHT = 1 << 2;
var BTN_HEAVY = 1 << 3;
var BTN_SPECIAL = 1 << 4;
var BTN_DASH = 1 << 5;
var BTN_TECH = 1 << 6;
var BTN_DIVE = 1 << 7;
var BTN_GRAB = 1 << 8;
var BTN_DOWN = 1 << 9;
var BTN_ROPE = 1 << 10;
var BTN_SURF = 1 << 11;
var BTN_REEL_IN = 1 << 12;
var BTN_REEL_OUT = 1 << 13;
var BTN_THROW = 1 << 14;
var BTN_SLAM = 1 << 15;

// src/shared/maps.ts
var MAPS = {
  ["PAINT_FACTORY" /* PAINT_FACTORY */]: {
    id: "PAINT_FACTORY" /* PAINT_FACTORY */,
    name: "PAINT FACTORY",
    nameJa: "\u30DA\u30A4\u30F3\u30C8\u30D5\u30A1\u30AF\u30C8\u30EA\u30FC",
    theme: "\u30A4\u30F3\u30AF\u5DE5\u5834",
    bgTop: "#E4E9EE",
    bgBottom: "#C8D1DA",
    gridColor: "rgba(51,65,85,0.08)",
    platformFill: "#3B4450",
    platformEdge: "#1E252E",
    accent: "#F59E0B",
    gravityScale: 1,
    defaultFriction: 1,
    spawns: {
      orange: [{ x: 260, y: 780 }, { x: 350, y: 600 }],
      blue: [{ x: 1660, y: 780 }, { x: 1570, y: 600 }]
    },
    platforms: [
      // Boundary floor, walls, ceiling (all paintable!)
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true },
      // Factory catwalks & presses
      { id: "mid_low", x: 660, y: 756, w: 600, h: 48, paintable: true },
      { id: "left_mid", x: 180, y: 684, w: 360, h: 48, paintable: true },
      { id: "right_mid", x: 1380, y: 684, w: 360, h: 48, paintable: true },
      { id: "center_top", x: 780, y: 468, w: 360, h: 48, paintable: true, moving: { axis: "x", amp: 150, speed: 1.1, phase: 0 } },
      { id: "left_hi", x: 240, y: 396, w: 288, h: 48, paintable: true },
      { id: "right_hi", x: 1392, y: 396, w: 288, h: 48, paintable: true },
      { id: "pillar_l", x: 540, y: 492, w: 48, h: 240, paintable: true },
      { id: "pillar_r", x: 1332, y: 492, w: 48, h: 240, paintable: true }
    ],
    gimmicks: [
      { id: "conv_l", kind: "CONVEYOR", x: 180, y: 664, w: 360, h: 24, vx: 210 },
      { id: "conv_r", kind: "CONVEYOR", x: 1380, y: 664, w: 360, h: 24, vx: -210 },
      { id: "pad_l", kind: "JUMP_PAD", x: 468, y: 948, w: 96, h: 24, vy: -960 },
      { id: "pad_r", kind: "JUMP_PAD", x: 1356, y: 948, w: 96, h: 24, vy: -960 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 580, w: 440, h: 176 }
    ]
  },
  ["SKY_PLATFORM" /* SKY_PLATFORM */]: {
    id: "SKY_PLATFORM" /* SKY_PLATFORM */,
    name: "SKY PLATFORM",
    nameJa: "\u30B9\u30AB\u30A4\u30D7\u30E9\u30C3\u30C8\u30D5\u30A9\u30FC\u30E0",
    theme: "\u7A7A\u4E2D\u8DB3\u5834",
    bgTop: "#CBE3F6",
    bgBottom: "#EEF5FA",
    gridColor: "rgba(14,116,144,0.08)",
    platformFill: "#2E4057",
    platformEdge: "#1A2634",
    accent: "#0EA5E9",
    gravityScale: 0.92,
    defaultFriction: 1,
    spawns: {
      orange: [{ x: 320, y: 620 }, { x: 480, y: 400 }],
      blue: [{ x: 1600, y: 620 }, { x: 1440, y: 400 }]
    },
    platforms: [
      // Open sky arena with wide catch floor + walls so ragdolls stay exciting
      { id: "floor", x: 0, y: 984, w: 1920, h: 96, paintable: true },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 936, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 936, paintable: true },
      { id: "island_l", x: 168, y: 744, w: 384, h: 48, paintable: true },
      { id: "island_r", x: 1368, y: 744, w: 384, h: 48, paintable: true },
      { id: "mid_bridge", x: 696, y: 648, w: 528, h: 48, paintable: true },
      { id: "float_l", x: 360, y: 480, w: 264, h: 48, paintable: true, moving: { axis: "y", amp: 80, speed: 1.35, phase: 0 } },
      { id: "float_r", x: 1296, y: 480, w: 264, h: 48, paintable: true, moving: { axis: "y", amp: 80, speed: 1.35, phase: Math.PI } },
      { id: "top_deck", x: 744, y: 312, w: 432, h: 48, paintable: true }
    ],
    gimmicks: [
      { id: "pad_c", kind: "JUMP_PAD", x: 912, y: 960, w: 96, h: 24, vy: -1120 },
      { id: "pad_l", kind: "JUMP_PAD", x: 240, y: 720, w: 84, h: 24, vy: -880 },
      { id: "pad_r", kind: "JUMP_PAD", x: 1596, y: 720, w: 84, h: 24, vy: -880 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 472, w: 440, h: 176 }
    ]
  },
  ["SLIPPERY_LAB" /* SLIPPERY_LAB */]: {
    id: "SLIPPERY_LAB" /* SLIPPERY_LAB */,
    name: "SLIPPERY LAB",
    nameJa: "\u30B9\u30EA\u30C3\u30D1\u30EA\u30FC\u30E9\u30DC",
    theme: "\u6ED1\u8D70\u7814\u7A76\u6240",
    bgTop: "#DCE7EA",
    bgBottom: "#BFCFD6",
    gridColor: "rgba(15,118,110,0.09)",
    platformFill: "#334E58",
    platformEdge: "#182C33",
    accent: "#06B6D4",
    gravityScale: 1,
    defaultFriction: 0.48,
    spawns: {
      orange: [{ x: 240, y: 800 }, { x: 400, y: 500 }],
      blue: [{ x: 1680, y: 800 }, { x: 1520, y: 500 }]
    },
    platforms: [
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true, frictionMult: 0.4 },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true },
      { id: "deck_mid", x: 528, y: 720, w: 864, h: 48, paintable: true, frictionMult: 0.25 },
      { id: "wing_l", x: 120, y: 552, w: 336, h: 48, paintable: true, frictionMult: 0.28 },
      { id: "wing_r", x: 1464, y: 552, w: 336, h: 48, paintable: true, frictionMult: 0.28 },
      { id: "lab_top", x: 672, y: 360, w: 576, h: 48, paintable: true, frictionMult: 0.25 },
      { id: "wall_mid_l", x: 504, y: 360, w: 48, h: 192, paintable: true, restitution: 1.1 },
      { id: "wall_mid_r", x: 1368, y: 360, w: 48, h: 192, paintable: true, restitution: 1.1 }
    ],
    gimmicks: [
      { id: "conv_m", kind: "CONVEYOR", x: 528, y: 700, w: 864, h: 24, vx: 260 },
      { id: "bump_l", kind: "BUMPER", x: 300, y: 840, w: 68, h: 68, radius: 34 },
      { id: "bump_r", kind: "BUMPER", x: 1552, y: 840, w: 68, h: 68, radius: 34 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 540, w: 440, h: 180 }
    ]
  },
  ["GRAVITY_CHAMBER" /* GRAVITY_CHAMBER */]: {
    id: "GRAVITY_CHAMBER" /* GRAVITY_CHAMBER */,
    name: "GRAVITY CHAMBER",
    nameJa: "\u30B0\u30E9\u30D3\u30C6\u30A3\u30C1\u30A7\u30F3\u30D0\u30FC",
    theme: "\u91CD\u529B\u5B9F\u9A13\u5BA4",
    bgTop: "#242938",
    bgBottom: "#151924",
    gridColor: "rgba(129,140,248,0.12)",
    platformFill: "#3B4259",
    platformEdge: "#6366F1",
    accent: "#818CF8",
    gravityScale: 0.84,
    defaultFriction: 1,
    spawns: {
      orange: [{ x: 260, y: 760 }, { x: 260, y: 400 }],
      blue: [{ x: 1660, y: 760 }, { x: 1660, y: 400 }]
    },
    platforms: [
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true },
      { id: "base_c", x: 720, y: 768, w: 480, h: 48, paintable: true },
      { id: "side_l1", x: 144, y: 672, w: 360, h: 48, paintable: true },
      { id: "side_r1", x: 1416, y: 672, w: 360, h: 48, paintable: true },
      { id: "side_l2", x: 192, y: 360, w: 336, h: 48, paintable: true },
      { id: "side_r2", x: 1392, y: 360, w: 336, h: 48, paintable: true },
      { id: "mid_core", x: 816, y: 432, w: 288, h: 48, paintable: true }
    ],
    gimmicks: [
      { id: "grav_c", kind: "GRAVITY_LOW", x: 648, y: 120, w: 624, h: 640 },
      { id: "grav_l", kind: "GRAVITY_REVERSE", x: 528, y: 360, w: 120, h: 456 },
      { id: "grav_r", kind: "GRAVITY_REVERSE", x: 1272, y: 360, w: 120, h: 456 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 588, w: 440, h: 180 }
    ]
  },
  ["RAGDOLL_PARK" /* RAGDOLL_PARK */]: {
    id: "RAGDOLL_PARK" /* RAGDOLL_PARK */,
    name: "RAGDOLL PARK",
    nameJa: "\u30E9\u30B0\u30C9\u30FC\u30EB\u30D1\u30FC\u30AF",
    theme: "\u7269\u7406\u6F14\u7B97\u30A2\u30B9\u30EC\u30C1\u30C3\u30AF",
    bgTop: "#EFE4D2",
    bgBottom: "#DAC8AE",
    gridColor: "rgba(120,53,15,0.08)",
    platformFill: "#57534E",
    platformEdge: "#292524",
    accent: "#EA580C",
    gravityScale: 1,
    defaultFriction: 0.9,
    spawns: {
      orange: [{ x: 240, y: 800 }, { x: 420, y: 440 }],
      blue: [{ x: 1680, y: 800 }, { x: 1500, y: 440 }]
    },
    platforms: [
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true, restitution: 0.55 },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true, restitution: 0.85 },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true, restitution: 1.15 },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true, restitution: 1.15 },
      { id: "block_l", x: 216, y: 696, w: 288, h: 48, paintable: true, restitution: 0.9 },
      { id: "block_r", x: 1416, y: 696, w: 288, h: 48, paintable: true, restitution: 0.9 },
      { id: "center_bar", x: 744, y: 600, w: 432, h: 48, paintable: true, restitution: 0.7 },
      { id: "top_l", x: 336, y: 384, w: 240, h: 48, paintable: true, moving: { axis: "x", amp: 90, speed: 1.4, phase: 0 } },
      { id: "top_r", x: 1344, y: 384, w: 240, h: 48, paintable: true, moving: { axis: "x", amp: 90, speed: 1.4, phase: Math.PI } },
      { id: "pin_l", x: 648, y: 312, w: 48, h: 144, paintable: true, restitution: 1.25 },
      { id: "pin_r", x: 1224, y: 312, w: 48, h: 144, paintable: true, restitution: 1.25 }
    ],
    gimmicks: [
      { id: "b1", kind: "BUMPER", x: 560, y: 780, w: 80, h: 80, radius: 40 },
      { id: "b2", kind: "BUMPER", x: 1280, y: 780, w: 80, h: 80, radius: 40 },
      { id: "b3", kind: "BUMPER", x: 920, y: 360, w: 84, h: 84, radius: 42 },
      { id: "pad_c", kind: "JUMP_PAD", x: 912, y: 948, w: 96, h: 24, vy: -1150 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 420, w: 440, h: 180 }
    ]
  },
  ["COLOR_RUINS" /* COLOR_RUINS */]: {
    id: "COLOR_RUINS" /* COLOR_RUINS */,
    name: "COLOR RUINS",
    nameJa: "\u30AB\u30E9\u30FC\u30EB\u30A4\u30F3\u30BA",
    theme: "\u5D29\u58CA\u3059\u308B\u907A\u8DE1",
    bgTop: "#DDD6CE",
    bgBottom: "#B5ACA1",
    gridColor: "rgba(68,64,60,0.08)",
    platformFill: "#57504A",
    platformEdge: "#2D2824",
    accent: "#D97706",
    gravityScale: 1,
    defaultFriction: 1,
    spawns: {
      orange: [{ x: 240, y: 780 }, { x: 360, y: 480 }],
      blue: [{ x: 1680, y: 780 }, { x: 1560, y: 480 }]
    },
    platforms: [
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true },
      { id: "ruin_c", x: 744, y: 768, w: 432, h: 48, paintable: true },
      { id: "crumb_l", x: 384, y: 720, w: 240, h: 48, paintable: true, crumble: true },
      { id: "crumb_r", x: 1296, y: 720, w: 240, h: 48, paintable: true, crumble: true },
      { id: "altar_l", x: 144, y: 504, w: 312, h: 48, paintable: true },
      { id: "altar_r", x: 1464, y: 504, w: 312, h: 48, paintable: true },
      { id: "bridge_top", x: 648, y: 432, w: 624, h: 48, paintable: true, crumble: true },
      { id: "pillar_1", x: 576, y: 432, w: 48, h: 216, paintable: true },
      { id: "pillar_2", x: 1296, y: 432, w: 48, h: 216, paintable: true }
    ],
    gimmicks: [
      { id: "pad_l", kind: "JUMP_PAD", x: 168, y: 948, w: 96, h: 24, vy: -980 },
      { id: "pad_r", kind: "JUMP_PAD", x: 1656, y: 948, w: 96, h: 24, vy: -980 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 588, w: 440, h: 180 }
    ]
  },
  // === v1.1 NEW MAPS ===
  ["GEAR_FACTORY" /* GEAR_FACTORY */]: {
    id: "GEAR_FACTORY" /* GEAR_FACTORY */,
    name: "GEAR FACTORY",
    nameJa: "\u30AE\u30A2\u30D5\u30A1\u30AF\u30C8\u30EA\u30FC",
    theme: "\u6B6F\u8ECA\u30FB\u6C34\u8ECA\u30FB\u5DE8\u5927\u30D5\u30A1\u30F3",
    bgTop: "#CBD5E1",
    bgBottom: "#94A3B8",
    gridColor: "rgba(15,23,42,0.09)",
    platformFill: "#334155",
    platformEdge: "#0F172A",
    accent: "#F59E0B",
    gravityScale: 1,
    defaultFriction: 0.95,
    spawns: {
      orange: [{ x: 200, y: 780 }, { x: 320, y: 460 }],
      blue: [{ x: 1720, y: 780 }, { x: 1600, y: 460 }]
    },
    platforms: [
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true },
      { id: "gf_l", x: 144, y: 660, w: 360, h: 44, paintable: true },
      { id: "gf_r", x: 1416, y: 660, w: 360, h: 44, paintable: true },
      { id: "gf_mid", x: 744, y: 468, w: 432, h: 44, paintable: true },
      { id: "gf_top_l", x: 264, y: 312, w: 288, h: 44, paintable: true },
      { id: "gf_top_r", x: 1368, y: 312, w: 288, h: 44, paintable: true }
    ],
    gimmicks: [
      { id: "gear_1", kind: "GEAR", x: 540, y: 740, w: 144, h: 144, radius: 72, speed: 2.2 },
      { id: "gear_2", kind: "GEAR", x: 1236, y: 740, w: 144, h: 144, radius: 72, speed: -2.2 },
      { id: "wheel_c", kind: "WATERWHEEL", x: 876, y: 690, w: 168, h: 168, radius: 84, speed: 1.5 },
      { id: "fan_l", kind: "FAN", x: 72, y: 400, w: 180, h: 240, vx: 680, vy: -220 },
      { id: "fan_r", kind: "FAN", x: 1668, y: 400, w: 180, h: 240, vx: -680, vy: -220 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 292, w: 440, h: 176 }
    ]
  },
  ["PENDULUM_TOWER" /* PENDULUM_TOWER */]: {
    id: "PENDULUM_TOWER" /* PENDULUM_TOWER */,
    name: "PENDULUM TOWER",
    nameJa: "\u30DA\u30F3\u30C7\u30E5\u30E9\u30E0\u30BF\u30EF\u30FC",
    theme: "\u632F\u308A\u5B50\u30CF\u30F3\u30DE\u30FC\uFF06\u30ED\u30FC\u30D7\u7E26\u9577\u5854",
    bgTop: "#334155",
    bgBottom: "#1E293B",
    gridColor: "rgba(148,163,184,0.1)",
    platformFill: "#475569",
    platformEdge: "#F97316",
    accent: "#F97316",
    gravityScale: 0.96,
    defaultFriction: 1,
    spawns: {
      orange: [{ x: 260, y: 800 }, { x: 400, y: 420 }],
      blue: [{ x: 1660, y: 800 }, { x: 1520, y: 420 }]
    },
    platforms: [
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true },
      { id: "pt_l1", x: 168, y: 720, w: 288, h: 44, paintable: true },
      { id: "pt_r1", x: 1464, y: 720, w: 288, h: 44, paintable: true },
      { id: "pt_l2", x: 288, y: 456, w: 264, h: 44, paintable: true },
      { id: "pt_r2", x: 1368, y: 456, w: 264, h: 44, paintable: true },
      { id: "pt_mid", x: 792, y: 696, w: 336, h: 44, paintable: true },
      { id: "pt_anchor_1", x: 576, y: 216, w: 120, h: 48, paintable: true },
      { id: "pt_anchor_2", x: 1224, y: 216, w: 120, h: 48, paintable: true }
    ],
    gimmicks: [
      { id: "pend_c", kind: "PENDULUM_HAMMER", x: 960, y: 72, w: 80, h: 80, length: 420, amp: 1.05, speed: 1.6, radius: 44, phase: 0 },
      { id: "pend_l", kind: "PENDULUM_HAMMER", x: 520, y: 72, w: 72, h: 72, length: 280, amp: 0.85, speed: 2, radius: 36, phase: 1.2 },
      { id: "pend_r", kind: "PENDULUM_HAMMER", x: 1400, y: 72, w: 72, h: 72, length: 280, amp: 0.85, speed: 2, radius: 36, phase: 4.3 },
      { id: "spr_l", kind: "SPRING_FLOOR", x: 260, y: 944, w: 130, h: 28, power: 1.35 },
      { id: "spr_r", kind: "SPRING_FLOOR", x: 1530, y: 944, w: 130, h: 28, power: 1.35 },
      { id: "dom", kind: "DOMINATION", x: 760, y: 520, w: 400, h: 176 }
    ]
  },
  ["FLOOD_CHANNEL" /* FLOOD_CHANNEL */]: {
    id: "FLOOD_CHANNEL" /* FLOOD_CHANNEL */,
    name: "FLOOD CHANNEL",
    nameJa: "\u30D5\u30E9\u30C3\u30C9\u30C1\u30E3\u30F3\u30CD\u30EB",
    theme: "\u30B5\u30FC\u30D5\u30A3\u30F3\u7279\u5316\u30FB\u5927\u91CF\u6D41\u52D5\u30A4\u30F3\u30AF",
    bgTop: "#B8E0EE",
    bgBottom: "#D8F1F7",
    gridColor: "rgba(6,182,212,0.1)",
    platformFill: "#1E3A5F",
    platformEdge: "#0891B2",
    accent: "#06B6D4",
    gravityScale: 1,
    defaultFriction: 0.42,
    spawns: {
      orange: [{ x: 220, y: 780 }, { x: 340, y: 500 }],
      blue: [{ x: 1700, y: 780 }, { x: 1580, y: 500 }]
    },
    platforms: [
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true, frictionMult: 0.25 },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true },
      { id: "fc_deck_l", x: 144, y: 720, w: 528, h: 44, paintable: true, frictionMult: 0.2 },
      { id: "fc_deck_r", x: 1248, y: 720, w: 528, h: 44, paintable: true, frictionMult: 0.2 },
      { id: "fc_mid", x: 648, y: 552, w: 624, h: 44, paintable: true, frictionMult: 0.18 },
      { id: "fc_hi_l", x: 240, y: 384, w: 312, h: 44, paintable: true },
      { id: "fc_hi_r", x: 1368, y: 384, w: 312, h: 44, paintable: true }
    ],
    gimmicks: [
      { id: "conv_f1", kind: "CONVEYOR", x: 144, y: 700, w: 528, h: 24, vx: 320 },
      { id: "conv_f2", kind: "CONVEYOR", x: 1248, y: 700, w: 528, h: 24, vx: -320 },
      { id: "fan_up", kind: "FAN", x: 820, y: 760, w: 280, h: 212, vx: 0, vy: -960 },
      { id: "wheel_l", kind: "WATERWHEEL", x: 560, y: 800, w: 128, h: 128, radius: 64, speed: 2 },
      { id: "wheel_r", kind: "WATERWHEEL", x: 1232, y: 800, w: 128, h: 128, radius: 64, speed: -2 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 376, w: 440, h: 176 }
    ]
  },
  ["BROKEN_GRAVITY" /* BROKEN_GRAVITY */]: {
    id: "BROKEN_GRAVITY" /* BROKEN_GRAVITY */,
    name: "BROKEN GRAVITY",
    nameJa: "\u30D6\u30ED\u30FC\u30AF\u30F3\u30B0\u30E9\u30D3\u30C6\u30A3",
    theme: "\u91CD\u529B\u767A\u751F\u88C5\u7F6E\u30FB\u50BE\u304F\u8DB3\u5834\u30FB\u58CA\u308C\u308B\u6A4B",
    bgTop: "#1E1B3A",
    bgBottom: "#111827",
    gridColor: "rgba(167,139,250,0.12)",
    platformFill: "#312E81",
    platformEdge: "#A78BFA",
    accent: "#A78BFA",
    gravityScale: 0.85,
    defaultFriction: 1,
    spawns: {
      orange: [{ x: 240, y: 780 }, { x: 240, y: 400 }],
      blue: [{ x: 1680, y: 780 }, { x: 1680, y: 400 }]
    },
    platforms: [
      { id: "floor", x: 0, y: 972, w: 1920, h: 108, paintable: true },
      { id: "ceil", x: 0, y: 0, w: 1920, h: 48, paintable: true },
      { id: "wall_l", x: 0, y: 48, w: 48, h: 924, paintable: true },
      { id: "wall_r", x: 1872, y: 48, w: 48, h: 924, paintable: true },
      { id: "bg_l", x: 144, y: 696, w: 312, h: 44, paintable: true },
      { id: "bg_r", x: 1464, y: 696, w: 312, h: 44, paintable: true },
      { id: "bg_top_l", x: 192, y: 360, w: 264, h: 44, paintable: true },
      { id: "bg_top_r", x: 1464, y: 360, w: 264, h: 44, paintable: true }
    ],
    gimmicks: [
      { id: "tilt_c", kind: "TILT_PLATFORM", x: 744, y: 696, w: 432, h: 36 },
      { id: "brk_l", kind: "BREAK_BRIDGE", x: 480, y: 620, w: 216, h: 32 },
      { id: "brk_r", kind: "BREAK_BRIDGE", x: 1224, y: 620, w: 216, h: 32 },
      { id: "grav_g1", kind: "GRAVITY_GENERATOR", x: 840, y: 320, w: 240, h: 240, radius: 220, speed: -0.68 },
      { id: "spr_c", kind: "SPRING_FLOOR", x: 888, y: 944, w: 144, h: 28, power: 1.5 },
      { id: "dom", kind: "DOMINATION", x: 740, y: 520, w: 440, h: 176 }
    ]
  }
};
var MAP_LIST = Object.values(MAPS);

// src/shared/v11config.ts
var PX_PER_METER = 40;
var ROPE_CONFIG = {
  maxRangePx: 12 * PX_PER_METER,
  // 12m
  minLenPx: 2 * PX_PER_METER,
  // 2m
  maxLenPx: 14 * PX_PER_METER,
  // 14m
  reelSpeedPx: 4 * PX_PER_METER,
  // 4m/s
  cooldownSec: 0.4,
  swingPumpAccel: 620,
  releaseJumpVy: -680,
  ramSpeedThreshold: 440,
  maxActiveRopes: 1
};
var SURF_CONFIG = {
  minFlowSpeedPx: 2 * PX_PER_METER,
  // 2m/s
  maxSurfSpeedPx: 12 * PX_PER_METER,
  // 12m/s
  baseMoveSpeedPx: 6 * PX_PER_METER,
  // 6m/s
  airLaunchMult: 1.1,
  accelLimit: 920,
  inkDrainPerSec: 6.5
};
var RAGDOLL_GRAB_CONFIG = {
  maxRangePx: 1.5 * PX_PER_METER + 35,
  // ~1.5m reach (+ body radius)
  cooldownSec: 5,
  maxHoldSec: 1.5,
  holdMoveMult: 0.68,
  throwSpeedPx: 1080,
  slamSpeedPx: 1180,
  throwRecoverySec: 0.24,
  regrabImmunitySec: 4.5
};
var MIX_CONFIG = {
  minAmountThreshold: 0.38,
  reactionCooldownSec: 2.2,
  maxReactionsPerTick: 3,
  inkConsumeAmount: 0.26
};
var INK_REACTIONS = [
  {
    id: "SUPER_SLIDE" /* SUPER_SLIDE */,
    name: "SUPER SLIDE",
    nameJa: "\u30B9\u30FC\u30D1\u30FC\u30B9\u30E9\u30A4\u30C9",
    pair: [1 /* SLIP */, 2 /* BOUNCE */],
    color: "#38BDF8",
    radius: 110,
    durationSec: 2.4,
    effect: "\u8D85\u9AD8\u901F\u6ED1\u8D70\uFF0B\u5F37\u53CD\u767A\u3067\u30D4\u30F3\u30DC\u30FC\u30EB\u52A0\u901F\u3092\u751F\u307F\u51FA\u3059\u3002"
  },
  {
    id: "MAGNETIC_FIELD" /* MAGNETIC_FIELD */,
    name: "MAGNETIC FIELD",
    nameJa: "\u30DE\u30B0\u30CD\u30C6\u30A3\u30C3\u30AF\u30D5\u30A3\u30FC\u30EB\u30C9",
    pair: [4 /* GRAVITY */, 8 /* MAGNET */],
    color: "#818CF8",
    radius: 190,
    durationSec: 3,
    effect: "\u5468\u8FBA\u306E\u30D7\u30EC\u30A4\u30E4\u30FC\u3068\u5F3E\u3092\u5F15\u304D\u5BC4\u305B\u3001\u6D6E\u904A\u62D8\u675F\u3059\u308B\u3002"
  },
  {
    id: "FRAGMENT_BURST" /* FRAGMENT_BURST */,
    name: "FRAGMENT BURST",
    nameJa: "\u30D5\u30E9\u30B0\u30E1\u30F3\u30C8\u30D0\u30FC\u30B9\u30C8",
    pair: [9 /* HARDEN */, 7 /* EXPLODE */],
    color: "#FB7185",
    radius: 155,
    durationSec: 0.5,
    effect: "\u786C\u5316\u30A4\u30F3\u30AF\u304C\u7834\u7247\u3068\u306A\u3063\u3066\u70B8\u88C2\u3057\u3001\u5468\u56F2\u3078\u30C0\u30E1\u30FC\u30B8\u98DB\u6563\u3002"
  },
  {
    id: "BUBBLE_STORM" /* BUBBLE_STORM */,
    name: "BUBBLE STORM",
    nameJa: "\u30D0\u30D6\u30EB\u30B9\u30C8\u30FC\u30E0",
    pair: [10 /* FOAM */, 11 /* WIND */],
    color: "#67E8F9",
    radius: 185,
    durationSec: 1.8,
    effect: "\u5927\u91CF\u306E\u6CE1\u30A4\u30F3\u30AF\u304C\u98A8\u5727\u306B\u4E57\u3063\u3066\u5E83\u7BC4\u56F2\u3092\u5857\u308A\u66FF\u3048\u308B\u3002"
  },
  {
    id: "FROZEN_TRACK" /* FROZEN_TRACK */,
    name: "FROZEN TRACK",
    nameJa: "\u30D5\u30ED\u30FC\u30BA\u30F3\u30C8\u30E9\u30C3\u30AF",
    pair: [12 /* FREEZE */, 1 /* SLIP */],
    color: "#BAE6FD",
    radius: 145,
    durationSec: 3.5,
    effect: "\u6469\u64E6\u307B\u307C\u30BC\u30ED\u306E\u6C37\u7D50\u5E8A\u3092\u751F\u6210\u3057\u3001\u5F37\u5236\u6ED1\u8D70\u3055\u305B\u308B\u3002"
  },
  {
    id: "INK_PRISON" /* INK_PRISON */,
    name: "INK PRISON",
    nameJa: "\u30A4\u30F3\u30AF\u30D7\u30EA\u30BA\u30F3",
    pair: [5 /* STICKY */, 9 /* HARDEN */],
    color: "#F59E0B",
    radius: 130,
    durationSec: 2.2,
    effect: "\u6575\u306E\u79FB\u52D5\u30FB\u30B8\u30E3\u30F3\u30D7\u3092\u4E00\u6642\u7684\u306B\u7E1B\u308B\u5F37\u7C98\u7740\u62D8\u675F\u9818\u57DF\u3002"
  },
  {
    id: "BLAST_BOUNCE" /* BLAST_BOUNCE */,
    name: "BLAST BOUNCE",
    nameJa: "\u30D6\u30E9\u30B9\u30C8\u30D0\u30A6\u30F3\u30B9",
    pair: [2 /* BOUNCE */, 7 /* EXPLODE */],
    color: "#C084FC",
    radius: 170,
    durationSec: 0.6,
    effect: "\u5F37\u53CD\u767A\u885D\u6483\u6CE2\u3092\u653E\u3061\u3001\u5468\u56F2\u306E\u6575\u3092\u9AD8\u304F\u5439\u304D\u98DB\u3070\u3059\u3002"
  },
  {
    id: "GRAVITY_TORNADO" /* GRAVITY_TORNADO */,
    name: "GRAVITY TORNADO",
    nameJa: "\u30B0\u30E9\u30D3\u30C6\u30A3\u30C8\u30EB\u30CD\u30FC\u30C9",
    pair: [4 /* GRAVITY */, 11 /* WIND */],
    color: "#2DD4BF",
    radius: 205,
    durationSec: 3.2,
    effect: "\u5C40\u6240\u7684\u306A\u6E26\u5DFB\u304D\u529B\u5834\u3067\u6575\u3068\u7C92\u5B50\u3092\u5DFB\u304D\u4E0A\u3052\u7D9A\u3051\u308B\u3002"
  }
];
function matchInkReaction(a, b) {
  if (a === b) return null;
  for (const r of INK_REACTIONS) {
    if (r.pair[0] === a && r.pair[1] === b || r.pair[0] === b && r.pair[1] === a) {
      return r;
    }
  }
  return null;
}
var SPECIAL_COMBOS = [
  { id: "PINBALL_MASTER" /* PINBALL_MASTER */, name: "PINBALL MASTER", nameJa: "\u30D4\u30F3\u30DC\u30FC\u30EB\u30DE\u30B9\u30BF\u30FC", bonusScore: 220, inkBurst: 18, condition: "\u5439\u304D\u98DB\u3093\u3060\u6575\u304C\u58C1\u306B3\u56DE\u53CD\u5C04" },
  { id: "METEOR_CRASH" /* METEOR_CRASH */, name: "METEOR CRASH", nameJa: "\u30E1\u30C6\u30AA\u30AF\u30E9\u30C3\u30B7\u30E5", bonusScore: 200, inkBurst: 20, condition: "\u9AD8\u6240\u304B\u3089\u6575\u3092\u53E9\u304D\u843D\u3068\u3057\u5E8A\u3078\u6FC0\u7A81" },
  { id: "SWING_BREAKER" /* SWING_BREAKER */, name: "SWING BREAKER", nameJa: "\u30B9\u30A4\u30F3\u30B0\u30D6\u30EC\u30A4\u30AB\u30FC", bonusScore: 240, inkBurst: 22, condition: "\u30ED\u30FC\u30D7\u632F\u308A\u5B50\u4E2D\u306E\u9AD8\u901F\u4F53\u5F53\u305F\u308A\uFF0F\u653B\u6483" },
  { id: "COLOR_MIXER" /* COLOR_MIXER */, name: "COLOR MIXER", nameJa: "\u30AB\u30E9\u30FC\u30DF\u30AD\u30B5\u30FC", bonusScore: 210, inkBurst: 24, condition: "\u9023\u7D9A\u653B\u6483\u4E2D\u306B3\u7A2E\u985E\u4EE5\u4E0A\u306E\u30A4\u30F3\u30AF\u304C\u95A2\u4E0E" },
  { id: "DOUBLE_COLLISION" /* DOUBLE_COLLISION */, name: "DOUBLE COLLISION", nameJa: "\u30C0\u30D6\u30EB\u30B3\u30EA\u30B8\u30E7\u30F3", bonusScore: 250, inkBurst: 24, condition: "\u5439\u304D\u98DB\u3093\u3060\u6575\u3092\u5225\u306E\u6575\u3078\u885D\u7A81\u3055\u305B\u308B" },
  { id: "SURF_IMPACT" /* SURF_IMPACT */, name: "SURF IMPACT", nameJa: "\u30B5\u30FC\u30D5\u30A4\u30F3\u30D1\u30AF\u30C8", bonusScore: 190, inkBurst: 18, condition: "\u30A4\u30F3\u30AF\u30B5\u30FC\u30D5\u30A3\u30F3\u9AD8\u901F\u6ED1\u8D70\u4E2D\u306B\u547D\u4E2D" },
  { id: "GRAVITY_SLAM" /* GRAVITY_SLAM */, name: "GRAVITY SLAM", nameJa: "\u30B0\u30E9\u30D3\u30C6\u30A3\u30B9\u30E9\u30E0", bonusScore: 230, inkBurst: 22, condition: "\u91CD\u529B\u5909\u5316\u30BE\u30FC\u30F3\u304B\u3089\u5E8A\u3078\u53E9\u304D\u3064\u3051" },
  { id: "RAGDOLL_THROW" /* RAGDOLL_THROW */, name: "RAGDOLL THROW", nameJa: "\u30E9\u30B0\u30C9\u30FC\u30EB\u30B9\u30ED\u30FC", bonusScore: 220, inkBurst: 20, condition: "\u63B4\u3093\u3060\u6575\u3092\u58C1\u30FB\u5E8A\u3078\u5F37\u6295\u64F2" },
  { id: "CHAIN_REACTION" /* CHAIN_REACTION */, name: "CHAIN REACTION", nameJa: "\u30C1\u30A7\u30FC\u30F3\u30EA\u30A2\u30AF\u30B7\u30E7\u30F3", bonusScore: 260, inkBurst: 26, condition: "\u30A4\u30F3\u30AF\u6DF7\u5408\u53CD\u5FDC\u3092\u9023\u7D9A\u767A\u52D5" },
  { id: "INK_TORNADO" /* INK_TORNADO */, name: "INK TORNADO", nameJa: "\u30A4\u30F3\u30AF\u30C8\u30EB\u30CD\u30FC\u30C9", bonusScore: 240, inkBurst: 24, condition: "\u98A8\u5727\uFF0F\u30C8\u30EB\u30CD\u30FC\u30C9\u5834\u3068\u6D41\u4F53\u653B\u6483\u306E\u9023\u7D9A\u547D\u4E2D" }
];

// src/shared/physics.ts
var GRAVITY = 1780;
var PLAYER_W = 42;
var PLAYER_H = 74;
var MAX_INK_CELLS_FLOW_PER_TICK = 48;
var CT_LIGHT = 1 << 0;
var CT_UP = 1 << 1;
var CT_AIR = 1 << 2;
var CT_DOWN = 1 << 3;
var CT_HEAVY = 1 << 4;
var CT_WALL = 1 << 5;
var CT_FLOOR = 1 << 6;
var CT_GRAB = 1 << 7;
var CT_RECOIL = 1 << 8;
var CT_SLIDE = 1 << 9;
var RAGDOLL_CONSTRAINTS = [
  { a: RN_HEAD, b: RN_TORSO, len: 22 },
  { a: RN_TORSO, b: RN_PELVIS, len: 24 },
  { a: RN_TORSO, b: RN_L_ELBOW, len: 18 },
  { a: RN_L_ELBOW, b: RN_L_HAND, len: 17 },
  { a: RN_TORSO, b: RN_R_ELBOW, len: 18 },
  { a: RN_R_ELBOW, b: RN_R_HAND, len: 17 },
  { a: RN_PELVIS, b: RN_L_KNEE, len: 19 },
  { a: RN_L_KNEE, b: RN_L_FOOT, len: 18 },
  { a: RN_PELVIS, b: RN_R_KNEE, len: 19 },
  // Structural braces to keep silhouette human-like and limit insane folding
  { a: RN_HEAD, b: RN_PELVIS, len: 43 }
];
function createRagdollNodes(cx, cy, vx = 0, vy = 0) {
  const dt = FIXED_DT;
  const node = (x, y, radius) => ({
    x,
    y,
    px: x - vx * dt,
    py: y - vy * dt,
    radius
  });
  return [
    node(cx, cy - 26, 12),
    // HEAD
    node(cx, cy - 4, 13),
    // TORSO
    node(cx, cy + 18, 11),
    // PELVIS
    node(cx - 16, cy - 2, 6),
    // L_ELBOW
    node(cx - 28, cy + 10, 6),
    // L_HAND
    node(cx + 16, cy - 2, 6),
    // R_ELBOW
    node(cx + 28, cy + 10, 6),
    // R_HAND
    node(cx - 9, cy + 34, 7),
    // L_KNEE
    node(cx - 11, cy + 50, 7),
    // L_FOOT
    node(cx + 11, cy + 34, 7)
    // R_KNEE
  ];
}
function createPlayerSim(id, slot, name, team, weapon, inkType, isBot, difficulty, spawnX, spawnY) {
  return {
    id,
    slot,
    name,
    team,
    isBot,
    difficulty,
    weapon,
    inkType,
    ready: isBot,
    connected: true,
    x: spawnX,
    y: spawnY,
    vx: 0,
    vy: 0,
    w: PLAYER_W,
    h: PLAYER_H,
    facing: team === 1 /* ORANGE */ ? 1 : -1,
    aimAngle: team === 1 /* ORANGE */ ? 0 : Math.PI,
    grounded: false,
    wallContact: 0,
    ceilingContact: false,
    jumpsLeft: 2,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    sliding: false,
    dashingTimer: 0,
    dashCooldown: 0,
    inkDive: false,
    wallClimbing: false,
    onInkType: 0 /* NORMAL */,
    onInkOwner: 0 /* NEUTRAL */,
    state: 0 /* NORMAL */,
    stateTimer: 0,
    ragdollRecoveryBlend: 0,
    ragdollNodes: createRagdollNodes(spawnX, spawnY - PLAYER_H / 2),
    ragdollAngle: 0,
    ragdollAngVel: 0,
    techCooldown: 0,
    hitFlash: 0,
    invulnTimer: 1,
    hp: 100,
    maxHp: 100,
    ink: 100,
    maxInk: 100,
    shootCooldown: 0,
    meleeCooldown: 0,
    heavyCooldown: 0,
    specialCooldown: 0,
    attackKind: 0 /* NONE */,
    attackTimer: 0,
    attackComboStep: 0,
    attackComboReset: 0,
    grappleActive: false,
    grappleX: 0,
    grappleY: 0,
    grappleTargetId: null,
    grabTargetId: null,
    comboCount: 0,
    comboDamage: 0,
    comboInkGain: 0,
    comboTimer: 0,
    comboName: "",
    comboMult: 1,
    comboTags: 0,
    lastHitTime: 0,
    takenComboCount: 0,
    takenComboTimer: 0,
    takenComboDamage: 0,
    takenStunTime: 0,
    bulletImmunityTimer: 0,
    kos: 0,
    deaths: 0,
    damageDealt: 0,
    maxCombo: 0,
    comboScore: 0,
    paintCount: 0,
    respawnTimer: 0,
    lastProcessedSeq: 0,
    inputBuffer: 0,
    inputBufferTimer: 0,
    // v1.1 Ink Rope & Pendulum
    ropeActive: false,
    ropeAnchorX: 0,
    ropeAnchorY: 0,
    ropeAnchorPlatIdx: -1,
    ropeAnchorTargetId: null,
    ropeLen: 0,
    ropeCooldown: 0,
    ropeTaut: false,
    // v1.1 Ink Surfing
    surfing: false,
    surfWaveImpulse: 0,
    // v1.1 Ragdoll Grab & Throw
    grabCooldown: 0,
    grabHoldTimer: 0,
    regrabImmunityTimer: 0,
    grabbedById: null,
    thrownByAttackerId: null,
    thrownTimer: 0,
    // v1.1 Special Physics Combo tracking
    wallBounceComboCount: 0,
    inkTypesHitMask: 0,
    reactionChainCount: 0,
    lastReactionTime: -10,
    peakFallVy: 0,
    inGravityZone: false,
    specialComboLabel: "",
    specialComboTimer: 0
  };
}
var PaintPhysicsWorld = class {
  constructor(mapId = "PAINT_FACTORY" /* PAINT_FACTORY */, modeId = "TURF_PHYSICS" /* TURF_PHYSICS */) {
    this.tick = 0;
    this.time = 0;
    this.timeLeft = 180;
    this.countdown = 0;
    this.matchActive = true;
    this.matchEnded = false;
    this.isTraining = false;
    this.isDemo = false;
    this.platforms = [];
    this.cells = [];
    // Spatial lookup index per platform face for O(1) cell lookup
    this.faceCellStart = [];
    this.faceCellCount = [];
    this.dirtyCellIds = /* @__PURE__ */ new Set();
    this.dirtyCellsBuffer = [];
    this.paintedCellCount = 0;
    this.orangeCellCount = 0;
    this.blueCellCount = 0;
    this.players = [];
    this.projectiles = [];
    this.nextProjectileId = 1;
    this.events = [];
    // Domination mode state
    this.domOwner = 0 /* NEUTRAL */;
    this.domProgress = 0;
    // -100 blue .. +100 orange
    this.orangeDomPoints = 0;
    this.blueDomPoints = 0;
    this.orangeKos = 0;
    this.blueKos = 0;
    // v1.1 dynamic states
    this.activeFields = [];
    this.gimmickStates = [];
    this.nextFieldId = 1;
    this.nextEventId = 1;
    this.reactionsThisTick = 0;
    this.lastCellReactionTime = /* @__PURE__ */ new Map();
    this.lastOwnerByCell = /* @__PURE__ */ new Map();
    this.prevButtons = /* @__PURE__ */ new Map();
    this.rngState = 133791;
    this.flowCursor = 0;
    this.lastExplodeTime = /* @__PURE__ */ new Map();
    this.gimmickHitCooldown = /* @__PURE__ */ new Map();
    this.lastPhysicsMs = 0;
    this.mapId = mapId;
    this.map = MAPS[mapId];
    this.modeId = modeId;
    this.resetWorld(mapId, modeId);
  }
  rand() {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return (this.rngState & 268435455) / 268435456;
  }
  resetWorld(mapId, modeId) {
    this.mapId = mapId;
    this.map = MAPS[mapId];
    this.modeId = modeId;
    const modeCfg = GAME_MODES.find((m) => m.id === modeId) ?? GAME_MODES[0];
    this.timeLeft = modeCfg.durationSec;
    this.tick = 0;
    this.time = 0;
    this.matchEnded = false;
    this.matchActive = true;
    this.domOwner = 0 /* NEUTRAL */;
    this.domProgress = 0;
    this.orangeDomPoints = 0;
    this.blueDomPoints = 0;
    this.orangeKos = 0;
    this.blueKos = 0;
    this.projectiles = [];
    this.events = [];
    this.dirtyCellIds.clear();
    this.dirtyCellsBuffer = [];
    this.prevButtons.clear();
    this.lastExplodeTime.clear();
    this.lastCellReactionTime.clear();
    this.lastOwnerByCell.clear();
    this.gimmickHitCooldown.clear();
    this.activeFields = [];
    this.nextFieldId = 1;
    this.nextEventId = 1;
    this.reactionsThisTick = 0;
    this.paintedCellCount = 0;
    this.orangeCellCount = 0;
    this.blueCellCount = 0;
    this.flowCursor = 0;
    this.platforms = this.map.platforms.map((def) => ({
      def,
      x: def.x,
      y: def.y,
      vx: 0,
      vy: 0,
      crumbleTimer: 0,
      respawnTimer: 0,
      solid: true
    }));
    this.gimmickStates = this.map.gimmicks.map((g) => ({
      id: g.id,
      angle: 0,
      angVel: g.speed ?? (g.kind === "GEAR" ? 1.6 : g.kind === "WATERWHEEL" ? 0.9 : 0),
      broken: false,
      hp: 100,
      respawnTimer: 0,
      compression: 0
    }));
    this.buildPaintCells();
  }
  buildPaintCells() {
    this.cells = [];
    this.faceCellStart = [];
    this.faceCellCount = [];
    let cid = 0;
    for (let pi = 0; pi < this.platforms.length; pi++) {
      const p = this.platforms[pi].def;
      const starts = [-1, -1, -1, -1];
      const counts = [0, 0, 0, 0];
      if (!p.paintable) {
        this.faceCellStart.push(starts);
        this.faceCellCount.push(counts);
        continue;
      }
      const includeTop = p.y > 0;
      const includeBottom = p.y + p.h < WORLD_HEIGHT;
      const includeLeft = p.x > 0;
      const includeRight = p.x + p.w < WORLD_WIDTH;
      const horizCount = Math.max(1, Math.floor(p.w / CELL_SIZE));
      const vertCount = Math.max(1, Math.floor(p.h / CELL_SIZE));
      if (includeTop) {
        starts[0 /* TOP */] = cid;
        counts[0 /* TOP */] = horizCount;
        const cw = p.w / horizCount;
        for (let i = 0; i < horizCount; i++) {
          this.cells.push({
            id: cid++,
            platIndex: pi,
            face: 0 /* TOP */,
            x: p.x + i * cw,
            y: p.y,
            w: cw,
            h: 10,
            owner: 0 /* NEUTRAL */,
            amount: 0,
            inkType: 0 /* NORMAL */,
            wetness: 0,
            flowDir: 0,
            updatedAt: 0
          });
        }
      }
      if (includeBottom) {
        starts[1 /* BOTTOM */] = cid;
        counts[1 /* BOTTOM */] = horizCount;
        const cw = p.w / horizCount;
        for (let i = 0; i < horizCount; i++) {
          this.cells.push({
            id: cid++,
            platIndex: pi,
            face: 1 /* BOTTOM */,
            x: p.x + i * cw,
            y: p.y + p.h - 10,
            w: cw,
            h: 10,
            owner: 0 /* NEUTRAL */,
            amount: 0,
            inkType: 0 /* NORMAL */,
            wetness: 0,
            flowDir: 0,
            updatedAt: 0
          });
        }
      }
      if (includeLeft) {
        starts[2 /* LEFT */] = cid;
        counts[2 /* LEFT */] = vertCount;
        const ch = p.h / vertCount;
        for (let i = 0; i < vertCount; i++) {
          this.cells.push({
            id: cid++,
            platIndex: pi,
            face: 2 /* LEFT */,
            x: p.x,
            y: p.y + i * ch,
            w: 10,
            h: ch,
            owner: 0 /* NEUTRAL */,
            amount: 0,
            inkType: 0 /* NORMAL */,
            wetness: 0,
            flowDir: 1,
            updatedAt: 0
          });
        }
      }
      if (includeRight) {
        starts[3 /* RIGHT */] = cid;
        counts[3 /* RIGHT */] = vertCount;
        const ch = p.h / vertCount;
        for (let i = 0; i < vertCount; i++) {
          this.cells.push({
            id: cid++,
            platIndex: pi,
            face: 3 /* RIGHT */,
            x: p.x + p.w - 10,
            y: p.y + i * ch,
            w: 10,
            h: ch,
            owner: 0 /* NEUTRAL */,
            amount: 0,
            inkType: 0 /* NORMAL */,
            wetness: 0,
            flowDir: 1,
            updatedAt: 0
          });
        }
      }
      this.faceCellStart.push(starts);
      this.faceCellCount.push(counts);
    }
  }
  getTurfRatios() {
    const total = Math.max(1, this.cells.length);
    return {
      orange: this.orangeCellCount / total * 100,
      blue: this.blueCellCount / total * 100,
      neutral: (total - this.orangeCellCount - this.blueCellCount) / total * 100
    };
  }
  applyCellPaint(cell, team, inkType, amount, flowDir = 0, ownerId) {
    const prevOwner = cell.owner;
    const prevInkType = cell.inkType;
    const prevAmount = cell.amount;
    if (prevOwner === team) {
      cell.amount = Math.min(1, cell.amount + amount * 0.7);
      cell.wetness = Math.min(1, cell.wetness + 0.5);
      cell.inkType = inkType;
    } else {
      if (prevOwner === 1 /* ORANGE */) this.orangeCellCount--;
      else if (prevOwner === 2 /* BLUE */) this.blueCellCount--;
      else this.paintedCellCount++;
      cell.owner = team;
      cell.inkType = inkType;
      cell.amount = Math.min(1, Math.max(0.45, amount));
      cell.wetness = 1;
      if (team === 1 /* ORANGE */) this.orangeCellCount++;
      else if (team === 2 /* BLUE */) this.blueCellCount++;
    }
    if (ownerId) this.lastOwnerByCell.set(cell.id, ownerId);
    if (flowDir !== 0) cell.flowDir = Math.sign(flowDir);
    cell.updatedAt = this.time;
    this.dirtyCellIds.add(cell.id);
    if (prevOwner !== 0 /* NEUTRAL */ && prevInkType !== inkType && prevAmount >= MIX_CONFIG.minAmountThreshold && amount >= MIX_CONFIG.minAmountThreshold * 0.75 && this.reactionsThisTick < MIX_CONFIG.maxReactionsPerTick) {
      const reaction = matchInkReaction(prevInkType, inkType);
      if (reaction) {
        const lastRx = this.lastCellReactionTime.get(cell.id) ?? -100;
        if (this.time - lastRx >= MIX_CONFIG.reactionCooldownSec) {
          this.lastCellReactionTime.set(cell.id, this.time);
          this.reactionsThisTick++;
          cell.amount = Math.max(0.18, cell.amount - MIX_CONFIG.inkConsumeAmount);
          const rxOwnerId = ownerId ?? this.lastOwnerByCell.get(cell.id) ?? "";
          this.triggerMixReaction(reaction.id, cell.x + cell.w * 0.5, cell.y + cell.h * 0.5, team, rxOwnerId, prevInkType, inkType);
        }
      }
    }
    if (inkType === 7 /* EXPLODE */ && cell.amount >= 0.96) {
      const last = this.lastExplodeTime.get(cell.id) ?? -10;
      if (this.time - last > 3.2) {
        this.lastExplodeTime.set(cell.id, this.time);
        this.triggerInkExplosion(cell.x + cell.w * 0.5, cell.y + cell.h * 0.5, team, 130, 620, 14);
        cell.amount = 0.4;
      }
    }
  }
  paintRadius(x, y, radius, team, inkType, flowDir = 0, ownerId) {
    if (team === 0 /* NEUTRAL */) return 0;
    let painted = 0;
    const rSq = radius * radius;
    for (let pi = 0; pi < this.platforms.length; pi++) {
      const plat = this.platforms[pi];
      if (!plat.solid || !plat.def.paintable) continue;
      if (x + radius < plat.x || x - radius > plat.x + plat.def.w || y + radius < plat.y || y - radius > plat.y + plat.def.h) {
        continue;
      }
      const starts = this.faceCellStart[pi];
      const counts = this.faceCellCount[pi];
      for (let f = 0; f < 4; f++) {
        const s = starts[f];
        const c = counts[f];
        if (s < 0 || c <= 0) continue;
        for (let i = 0; i < c; i++) {
          const cell = this.cells[s + i];
          const cx = cell.x + cell.w * 0.5;
          const cy = cell.y + cell.h * 0.5;
          const dx = cx - x;
          const dy = cy - y;
          if (dx * dx + dy * dy <= rSq) {
            const dist = Math.sqrt(dx * dx + dy * dy);
            const amt = Math.max(0.35, 1 - dist / Math.max(1, radius));
            this.applyCellPaint(cell, team, inkType, amt, flowDir || (dx >= 0 ? 1 : -1), ownerId);
            painted++;
          }
        }
      }
    }
    return painted;
  }
  sampleCellAt(platIndex, face, worldX, worldY) {
    const plat = this.platforms[platIndex];
    if (!plat || !plat.def.paintable) return null;
    const start = this.faceCellStart[platIndex][face];
    const count = this.faceCellCount[platIndex][face];
    if (start < 0 || count <= 0) return null;
    if (face === 0 /* TOP */ || face === 1 /* BOTTOM */) {
      const t = (worldX - plat.x) / plat.def.w;
      const idx = Math.max(0, Math.min(count - 1, Math.floor(t * count)));
      return this.cells[start + idx] ?? null;
    } else {
      const t = (worldY - plat.y) / plat.def.h;
      const idx = Math.max(0, Math.min(count - 1, Math.floor(t * count)));
      return this.cells[start + idx] ?? null;
    }
  }
  syncCellPositionsForMovingPlatforms() {
    for (let pi = 0; pi < this.platforms.length; pi++) {
      const p = this.platforms[pi];
      if (!p.def.moving) continue;
      const starts = this.faceCellStart[pi];
      const counts = this.faceCellCount[pi];
      for (let f = 0; f < 4; f++) {
        const s = starts[f];
        const c = counts[f];
        if (s < 0 || c <= 0) continue;
        if (f === 0 /* TOP */ || f === 1 /* BOTTOM */) {
          const cw = p.def.w / c;
          const cy = f === 0 /* TOP */ ? p.y : p.y + p.def.h - 10;
          for (let i = 0; i < c; i++) {
            this.cells[s + i].x = p.x + i * cw;
            this.cells[s + i].y = cy;
          }
        } else {
          const ch = p.def.h / c;
          const cx = f === 2 /* LEFT */ ? p.x : p.x + p.def.w - 10;
          for (let i = 0; i < c; i++) {
            this.cells[s + i].x = cx;
            this.cells[s + i].y = p.y + i * ch;
          }
        }
      }
    }
  }
  flushDirtyCells() {
    this.dirtyCellsBuffer.length = 0;
    if (this.dirtyCellIds.size === 0) return this.dirtyCellsBuffer;
    for (const id of this.dirtyCellIds) {
      const c = this.cells[id];
      if (c) {
        this.dirtyCellsBuffer.push({
          id: c.id,
          owner: c.owner,
          amount: c.amount,
          inkType: c.inkType,
          flowDir: c.flowDir
        });
      }
    }
    this.dirtyCellIds.clear();
    return this.dirtyCellsBuffer;
  }
  applyCellDeltas(deltas) {
    for (const d of deltas) {
      const c = this.cells[d.id];
      if (!c) continue;
      if (c.owner !== d.owner) {
        if (c.owner === 1 /* ORANGE */) this.orangeCellCount--;
        else if (c.owner === 2 /* BLUE */) this.blueCellCount--;
        else this.paintedCellCount++;
        c.owner = d.owner;
        if (d.owner === 1 /* ORANGE */) this.orangeCellCount++;
        else if (d.owner === 2 /* BLUE */) this.blueCellCount++;
      }
      c.amount = d.amount;
      c.inkType = d.inkType;
      c.flowDir = d.flowDir;
      c.wetness = Math.min(1, c.wetness + 0.4);
      c.updatedAt = this.time;
    }
  }
  step(inputsByPlayerId, dt = FIXED_DT) {
    const startT = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.tick++;
    this.time += dt;
    if (this.countdown > 0) {
      const prevSec = Math.ceil(this.countdown);
      this.countdown = Math.max(0, this.countdown - dt);
      const nextSec = Math.ceil(this.countdown);
      if (nextSec !== prevSec && nextSec >= 0) {
        this.events.push({ type: "COUNTDOWN", x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, amount: nextSec });
      }
      this.updatePlatforms(dt);
      this.lastPhysicsMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - startT;
      return;
    }
    if (!this.isTraining && !this.isDemo && this.matchActive && !this.matchEnded) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.matchEnded = true;
        this.matchActive = false;
        this.events.push({ type: "MATCH_END", x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
      }
    }
    this.reactionsThisTick = 0;
    this.updatePlatforms(dt);
    this.updateGimmicks(dt);
    this.updateInkFlow(dt);
    this.updateActiveFields(dt);
    for (const p of this.players) {
      const input = inputsByPlayerId.get(p.id);
      this.stepPlayer(p, input, dt);
    }
    this.resolvePlayerCollisions();
    this.updateProjectiles(dt);
    if (this.modeId === "INK_DOMINATION" /* INK_DOMINATION */ && !this.matchEnded && !this.isDemo) {
      this.updateDomination(dt);
    }
    this.lastPhysicsMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - startT;
  }
  updatePlatforms(dt) {
    let anyMoving = false;
    for (const p of this.platforms) {
      const m = p.def.moving;
      if (m) {
        anyMoving = true;
        const prevX = p.x;
        const prevY = p.y;
        const offset = Math.sin(this.time * m.speed + m.phase) * m.amp;
        if (m.axis === "x") {
          p.x = p.def.x + offset;
        } else {
          p.y = p.def.y + offset;
        }
        p.vx = (p.x - prevX) / dt;
        p.vy = (p.y - prevY) / dt;
      }
      if (p.def.crumble) {
        if (p.crumbleTimer > 0) {
          p.crumbleTimer -= dt;
          if (p.crumbleTimer <= 0) {
            p.solid = false;
            p.respawnTimer = 4.5;
            this.events.push({ type: "SPLASH", x: p.x + p.def.w / 2, y: p.y + p.def.h / 2, team: 0 /* NEUTRAL */, inkType: 0 /* NORMAL */, amount: 8 });
          }
        } else if (!p.solid) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            p.solid = true;
            p.crumbleTimer = 0;
          }
        }
      }
    }
    if (anyMoving) {
      this.syncCellPositionsForMovingPlatforms();
    }
  }
  updateInkFlow(dt) {
    if (this.cells.length === 0) return;
    const batch = Math.min(MAX_INK_CELLS_FLOW_PER_TICK, this.cells.length);
    for (let i = 0; i < batch; i++) {
      const idx = (this.flowCursor + i) % this.cells.length;
      const cell = this.cells[idx];
      if (cell.owner === 0 /* NEUTRAL */ || cell.wetness <= 0.05) continue;
      const cfg = INK_TYPES[cell.inkType];
      cell.wetness = Math.max(0, cell.wetness - dt * 2.2 * (0.4 + cfg.viscosity));
      if (cell.amount > 0.72 && cell.wetness > 0.45 && this.rand() < (1 - cfg.viscosity) * 0.45) {
        const plat = this.platforms[cell.platIndex];
        const s = this.faceCellStart[cell.platIndex][cell.face];
        const c = this.faceCellCount[cell.platIndex][cell.face];
        if (s >= 0 && c > 1) {
          const localIdx = idx - s;
          const stepDir = cell.face === 2 /* LEFT */ || cell.face === 3 /* RIGHT */ ? 1 : cell.flowDir || (this.rand() > 0.5 ? 1 : -1);
          const neighborIdx = localIdx + stepDir;
          if (neighborIdx >= 0 && neighborIdx < c) {
            const nb = this.cells[s + neighborIdx];
            if (nb.owner !== cell.owner || nb.amount < cell.amount - 0.14) {
              this.applyCellPaint(nb, cell.owner, cell.inkType, Math.min(0.55, cell.amount * 0.45), stepDir);
              cell.amount = Math.max(0.45, cell.amount - 0.08);
              this.dirtyCellIds.add(cell.id);
            }
          }
          if (cell.face === 1 /* BOTTOM */ && plat.solid && this.rand() < 0.07) {
            this.events.push({
              type: "SPLASH",
              x: cell.x + cell.w * 0.5,
              y: cell.y + cell.h,
              team: cell.owner,
              inkType: cell.inkType,
              amount: 1
            });
            if (this.rand() < 0.25) {
              const tx = cell.x + cell.w * 0.5;
              for (let pi = 0; pi < this.platforms.length; pi++) {
                const p2 = this.platforms[pi];
                if (!p2.solid || p2.y <= cell.y + 30) continue;
                if (tx >= p2.x && tx <= p2.x + p2.def.w) {
                  const targetCell = this.sampleCellAt(pi, 0 /* TOP */, tx, p2.y);
                  if (targetCell) {
                    this.applyCellPaint(targetCell, cell.owner, cell.inkType, 0.4, 0);
                  }
                  break;
                }
              }
            }
          }
        }
      }
    }
    this.flowCursor = (this.flowCursor + batch) % this.cells.length;
  }
  getGravityFactorAt(x, y, onInkType) {
    let g = this.map.gravityScale;
    if (onInkType === 4 /* GRAVITY */) g *= INK_TYPES[4 /* GRAVITY */].gravityScale;
    for (const z of this.map.gimmicks) {
      if (z.kind === "GRAVITY_LOW" && x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        g *= 0.42;
      } else if (z.kind === "GRAVITY_REVERSE" && x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        g *= -0.58;
      } else if (z.kind === "GRAVITY_GENERATOR") {
        const gx = z.x + z.w * 0.5;
        const gy = z.y + z.h * 0.5;
        const r = z.radius ?? 220;
        if (Math.hypot(x - gx, y - gy) <= r) {
          const pulse = Math.sin(this.time * (z.speed ?? 1.2) + (z.phase ?? 0));
          g *= pulse >= 0 ? 0.28 : -0.45;
        }
      }
    }
    return g;
  }
  getGimmickState(id) {
    return this.gimmickStates.find((s) => s.id === id);
  }
  isInGravityZone(x, y) {
    for (const z of this.map.gimmicks) {
      if ((z.kind === "GRAVITY_LOW" || z.kind === "GRAVITY_REVERSE") && x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        return true;
      }
      if (z.kind === "GRAVITY_GENERATOR") {
        const r = z.radius ?? 220;
        if (Math.hypot(x - (z.x + z.w * 0.5), y - (z.y + z.h * 0.5)) <= r) return true;
      }
    }
    return false;
  }
  raycastPlatforms(x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const maxDist = Math.hypot(dx, dy);
    if (maxDist < 1) return null;
    const steps = Math.min(80, Math.max(12, Math.ceil(maxDist / 8)));
    for (let s = 2; s <= steps; s++) {
      const t = s / steps;
      const sx = x0 + dx * t;
      const sy = y0 + dy * t;
      if (sx <= 44 || sx >= WORLD_WIDTH - 44 || sy <= 44 || sy >= WORLD_HEIGHT - 44) {
        return {
          x: Math.max(44, Math.min(WORLD_WIDTH - 44, sx)),
          y: Math.max(44, Math.min(WORLD_HEIGHT - 44, sy)),
          platIdx: -1,
          dist: maxDist * t
        };
      }
      for (let pi = 0; pi < this.platforms.length; pi++) {
        const plat = this.platforms[pi];
        if (!plat.solid || plat.def.oneWay) continue;
        if (sx >= plat.x && sx <= plat.x + plat.def.w && sy >= plat.y && sy <= plat.y + plat.def.h) {
          return { x: sx, y: sy, platIdx: pi, dist: maxDist * t };
        }
      }
    }
    return null;
  }
  tryToggleRope(p) {
    if (p.ropeActive) {
      p.ropeActive = false;
      p.ropeTaut = false;
      p.ropeAnchorTargetId = null;
      p.ropeAnchorPlatIdx = -1;
      p.ropeCooldown = ROPE_CONFIG.cooldownSec;
      this.events.push({ type: "ROPE_DETACH", id: this.nextEventId++, x: p.x + p.w * 0.5, y: p.y + p.h * 0.5, playerId: p.id, team: p.team });
      return;
    }
    if (p.ropeCooldown > 0) return;
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.42;
    const tx = cx + Math.cos(p.aimAngle) * ROPE_CONFIG.maxRangePx;
    const ty = cy + Math.sin(p.aimAngle) * ROPE_CONFIG.maxRangePx;
    let bestHit = null;
    for (const tgt of this.players) {
      if (tgt.id === p.id || tgt.state !== 2 /* RAGDOLL */) continue;
      const tcx = tgt.x + tgt.w * 0.5;
      const tcy = tgt.y + tgt.h * 0.5;
      const d = Math.hypot(tcx - cx, tcy - cy);
      if (d > ROPE_CONFIG.maxRangePx || d < 40) continue;
      const ang = Math.atan2(tcy - cy, tcx - cx);
      const diff = Math.abs(Math.atan2(Math.sin(ang - p.aimAngle), Math.cos(ang - p.aimAngle)));
      if (diff < 0.28 && (!bestHit || d < bestHit.dist)) {
        bestHit = { x: tcx, y: tcy, platIdx: -1, targetId: tgt.id, dist: d };
      }
    }
    const wallHit = this.raycastPlatforms(cx, cy, tx, ty);
    if (wallHit && (!bestHit || wallHit.dist < bestHit.dist)) {
      bestHit = { x: wallHit.x, y: wallHit.y, platIdx: wallHit.platIdx, targetId: null, dist: wallHit.dist };
    }
    if (bestHit) {
      p.ropeActive = true;
      p.ropeAnchorX = bestHit.x;
      p.ropeAnchorY = bestHit.y;
      p.ropeAnchorPlatIdx = bestHit.platIdx;
      p.ropeAnchorTargetId = bestHit.targetId;
      p.ropeLen = Math.max(ROPE_CONFIG.minLenPx, Math.min(ROPE_CONFIG.maxLenPx, bestHit.dist));
      p.ropeTaut = false;
      p.ropeCooldown = ROPE_CONFIG.cooldownSec;
      this.events.push({
        type: "ROPE_ATTACH",
        id: this.nextEventId++,
        x: bestHit.x,
        y: bestHit.y,
        playerId: p.id,
        team: p.team,
        inkType: p.inkType
      });
    }
  }
  triggerMixReaction(kind, x, y, team, ownerId, inkA, inkB) {
    const colors = {
      ["SUPER_SLIDE" /* SUPER_SLIDE */]: { color: "#38BDF8", radius: 115, dur: 2.4, label: "SUPER SLIDE" },
      ["MAGNETIC_FIELD" /* MAGNETIC_FIELD */]: { color: "#818CF8", radius: 195, dur: 3, label: "MAGNETIC FIELD" },
      ["FRAGMENT_BURST" /* FRAGMENT_BURST */]: { color: "#FB7185", radius: 160, dur: 0.45, label: "FRAGMENT BURST" },
      ["BUBBLE_STORM" /* BUBBLE_STORM */]: { color: "#67E8F9", radius: 190, dur: 1.8, label: "BUBBLE STORM" },
      ["FROZEN_TRACK" /* FROZEN_TRACK */]: { color: "#BAE6FD", radius: 150, dur: 3.4, label: "FROZEN TRACK" },
      ["INK_PRISON" /* INK_PRISON */]: { color: "#F59E0B", radius: 135, dur: 2.2, label: "INK PRISON" },
      ["BLAST_BOUNCE" /* BLAST_BOUNCE */]: { color: "#C084FC", radius: 175, dur: 0.55, label: "BLAST BOUNCE" },
      ["GRAVITY_TORNADO" /* GRAVITY_TORNADO */]: { color: "#2DD4BF", radius: 210, dur: 3.2, label: "GRAVITY TORNADO" }
    };
    const cfg = colors[kind];
    if (this.activeFields.length < 18) {
      this.activeFields.push({
        id: this.nextFieldId++,
        kind,
        ownerId,
        team,
        x,
        y,
        radius: cfg.radius,
        life: cfg.dur,
        maxLife: cfg.dur,
        color: cfg.color
      });
    }
    if (kind === "FRAGMENT_BURST" /* FRAGMENT_BURST */) {
      this.triggerInkExplosion(x, y, team, cfg.radius, 760, 14, ownerId || void 0);
    } else if (kind === "BLAST_BOUNCE" /* BLAST_BOUNCE */) {
      const attacker = ownerId ? this.players.find((pl) => pl.id === ownerId) ?? null : null;
      for (const tgt of this.players) {
        if (tgt.state === 4 /* KO */) continue;
        const dist = Math.hypot(tgt.x + tgt.w * 0.5 - x, tgt.y + tgt.h * 0.5 - y);
        if (dist < cfg.radius) {
          const ang = Math.atan2(tgt.y + tgt.h * 0.5 - y - 40, tgt.x + tgt.w * 0.5 - x);
          if (attacker && tgt.team !== attacker.team) {
            this.applyHit(attacker, tgt, 10, 980, ang, 7 /* SPECIAL */, true, CT_HEAVY);
          } else {
            tgt.vx += Math.cos(ang) * 620;
            tgt.vy = Math.min(tgt.vy, -760);
          }
        }
      }
    } else if (kind === "BUBBLE_STORM" /* BUBBLE_STORM */) {
      const prevRx = this.reactionsThisTick;
      this.reactionsThisTick = MIX_CONFIG.maxReactionsPerTick;
      this.paintRadius(x, y, 125, team, 10 /* FOAM */, 0, ownerId);
      this.reactionsThisTick = prevRx;
    }
    const owner = ownerId ? this.players.find((pl) => pl.id === ownerId) : void 0;
    if (owner) {
      if (this.time - owner.lastReactionTime < 3.6) {
        owner.reactionChainCount++;
        if (owner.reactionChainCount >= 2) {
          this.awardSpecialCombo(owner, "CHAIN_REACTION" /* CHAIN_REACTION */, x, y);
        }
      } else {
        owner.reactionChainCount = 1;
      }
      owner.lastReactionTime = this.time;
      owner.inkTypesHitMask |= 1 << inkA | 1 << inkB;
      if (this.countBits(owner.inkTypesHitMask) >= 3) {
        this.awardSpecialCombo(owner, "COLOR_MIXER" /* COLOR_MIXER */, x, y);
        owner.inkTypesHitMask = 0;
      }
    }
    this.events.push({
      type: "MIX_REACTION",
      id: this.nextEventId++,
      x,
      y,
      team,
      inkType: inkB,
      amount: cfg.radius,
      text: cfg.label,
      color: cfg.color,
      playerId: ownerId || void 0
    });
  }
  updateActiveFields(dt) {
    for (let i = this.activeFields.length - 1; i >= 0; i--) {
      const f = this.activeFields[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.activeFields.splice(i, 1);
        continue;
      }
      for (const p of this.players) {
        if (p.state === 4 /* KO */) continue;
        const pcx = p.x + p.w * 0.5;
        const pcy = p.y + p.h * 0.5;
        const dx = f.x - pcx;
        const dy = f.y - pcy;
        const dist = Math.hypot(dx, dy);
        if (dist > f.radius || dist < 1) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const isEnemy = f.team !== 0 /* NEUTRAL */ && p.team !== f.team;
        if (f.kind === "MAGNETIC_FIELD" /* MAGNETIC_FIELD */ || f.kind === "GRAVITY_LOCK") {
          const pull = (isEnemy ? 840 : 280) * (1 - dist / f.radius * 0.45);
          p.vx += nx * pull * dt;
          p.vy += ny * pull * dt;
          if (p.state === 2 /* RAGDOLL */) {
            const t = p.ragdollNodes[RN_TORSO];
            t.x += nx * pull * dt * dt * 2.2;
            t.y += ny * pull * dt * dt * 2.2;
          }
        } else if (f.kind === "GRAVITY_TORNADO" /* GRAVITY_TORNADO */) {
          const swirlX = -ny;
          const swirlY = nx;
          const strength = isEnemy ? 1050 : 520;
          p.vx += (nx * 460 + swirlX * strength) * dt;
          p.vy += (ny * 180 - 920 + swirlY * 240) * dt;
          p.grounded = false;
          if (isEnemy && this.time - (p.lastHitTime ?? 0) < 3) {
            const owner = this.players.find((pl) => pl.id === f.ownerId);
            if (owner && owner.id !== p.id && Math.hypot(p.vx, p.vy) > 420) {
              this.awardSpecialCombo(owner, "INK_TORNADO" /* INK_TORNADO */, pcx, pcy);
            }
          }
        } else if (f.kind === "INK_PRISON" /* INK_PRISON */ && isEnemy && p.invulnTimer <= 0) {
          p.vx *= Math.exp(-9.5 * dt);
          p.vy = Math.max(-180, p.vy);
        } else if (f.kind === "SUPER_SLIDE" /* SUPER_SLIDE */) {
          p.vx += Math.sign(p.vx || p.facing) * 320 * dt;
        } else if (f.kind === "VACUUM" && isEnemy) {
          p.vx += nx * 980 * dt;
          p.vy += ny * 720 * dt;
        }
      }
      if (f.kind === "MAGNETIC_FIELD" /* MAGNETIC_FIELD */ || f.kind === "GRAVITY_TORNADO" /* GRAVITY_TORNADO */) {
        for (const proj of this.projectiles) {
          const dx = f.x - proj.x;
          const dy = f.y - proj.y;
          const dist = Math.hypot(dx, dy);
          if (dist < f.radius && dist > 8) {
            proj.vx += dx / dist * 620 * dt;
            proj.vy += dy / dist * 620 * dt;
          }
        }
      }
    }
  }
  updateGimmicks(dt) {
    for (let gi = 0; gi < this.map.gimmicks.length; gi++) {
      const g = this.map.gimmicks[gi];
      const st = this.gimmickStates[gi];
      if (!st) continue;
      if (g.kind === "GEAR") {
        st.angle += (g.speed ?? 1.7) * dt;
      } else if (g.kind === "WATERWHEEL") {
        const gcx = g.x + g.w * 0.5;
        const gcy = g.y + g.h * 0.5;
        const r = g.radius ?? 90;
        let flowBoost = 0;
        for (let ci = 0; ci < this.cells.length; ci += 6) {
          const c = this.cells[ci];
          if (c.owner === 0 /* NEUTRAL */ || c.wetness < 0.25) continue;
          if (Math.abs(c.x - gcx) < r + 90 && Math.abs(c.y - gcy) < r + 90) {
            flowBoost += c.wetness * 0.22;
          }
        }
        st.angVel = Math.min(4.8, (g.speed ?? 0.9) + flowBoost);
        st.angle += st.angVel * dt;
      } else if (g.kind === "PENDULUM_HAMMER") {
        const speed = g.speed ?? 1.9;
        const amp = g.amp ?? 1.05;
        st.angle = Math.sin(this.time * speed + (g.phase ?? 0)) * amp;
        st.angVel = Math.cos(this.time * speed + (g.phase ?? 0)) * amp * speed;
      } else if (g.kind === "BREAK_BRIDGE") {
        if (st.broken) {
          st.respawnTimer -= dt;
          if (st.respawnTimer <= 0) {
            st.broken = false;
            st.hp = 100;
            st.respawnTimer = 0;
          }
        }
      } else if (g.kind === "TILT_PLATFORM") {
        const gcx = g.x + g.w * 0.5;
        let torque = 0;
        for (const p of this.players) {
          if (p.state === 4 /* KO */) continue;
          const pcx = p.x + p.w * 0.5;
          const pbot = p.y + p.h;
          if (pcx >= g.x && pcx <= g.x + g.w && Math.abs(pbot - g.y) < 36) {
            torque += (pcx - gcx) / Math.max(1, g.w * 0.5) * 2.2;
          }
        }
        torque -= st.angle * 3.8;
        st.angVel = (st.angVel + torque * dt) * Math.exp(-3.2 * dt);
        st.angle = Math.max(-0.42, Math.min(0.42, st.angle + st.angVel * dt));
      } else if (g.kind === "SPRING_FLOOR") {
        st.compression = Math.max(0, st.compression - dt * 4.5);
      } else if (g.kind === "FAN") {
        st.angle += (g.speed ?? 9.5) * dt;
      } else if (g.kind === "GRAVITY_GENERATOR") {
        st.angle += (g.speed ?? 1.4) * dt;
      }
    }
  }
  applyGimmickCollisionsNormal(p, dt) {
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    for (let gi = 0; gi < this.map.gimmicks.length; gi++) {
      const g = this.map.gimmicks[gi];
      const st = this.gimmickStates[gi];
      if (!st) continue;
      if (g.kind === "CONVEYOR" && p.grounded && pcx >= g.x && pcx <= g.x + g.w && Math.abs(p.y + p.h - g.y - 20) < 34) {
        p.x += (g.vx ?? 0) * dt;
      } else if (g.kind === "JUMP_PAD" && this.aabbOverlap(p.x, p.y, p.w, p.h, g.x, g.y, g.w, g.h)) {
        p.vy = g.vy ?? -1e3;
        p.grounded = false;
        p.jumpsLeft = 1;
        this.events.push({ type: "BOUNCE", x: g.x + g.w / 2, y: g.y, power: 900 });
      } else if (g.kind === "BUMPER") {
        const bx = g.x + g.w * 0.5;
        const by = g.y + g.h * 0.5;
        const br = g.radius ?? 34;
        const dx = pcx - bx;
        const dy = pcy - by;
        const dist = Math.hypot(dx, dy);
        if (dist < br + 28 && dist > 0.1) {
          const nx = dx / dist;
          const ny = dy / dist;
          p.vx = nx * 840;
          p.vy = ny * 780;
          p.x += nx * (br + 30 - dist);
          p.y += ny * (br + 30 - dist);
          this.events.push({ type: "BOUNCE", x: bx, y: by, power: 820 });
        }
      } else if (g.kind === "GEAR" || g.kind === "WATERWHEEL") {
        const cx = g.x + g.w * 0.5;
        const cy = g.y + g.h * 0.5;
        const r = g.radius ?? 76;
        const dx = pcx - cx;
        const dy = pcy - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < r + 26 && dist > 1) {
          const nx = dx / dist;
          const ny = dy / dist;
          const spinDir = g.kind === "GEAR" ? Math.sign(g.speed ?? 1) : 1;
          const tx = -ny * spinDir;
          const ty = nx * spinDir;
          const push = g.kind === "GEAR" ? 560 : 420 * Math.max(0.8, st.angVel);
          p.x += nx * (r + 27 - dist) * 0.65;
          p.y += ny * (r + 27 - dist) * 0.65;
          p.vx = p.vx * 0.45 + tx * push + nx * 160;
          p.vy = Math.min(p.vy, ty * push - 200);
          if (ny < -0.5) {
            p.grounded = true;
            p.jumpsLeft = 2;
          }
        }
      } else if (g.kind === "PENDULUM_HAMMER") {
        const px = g.x + g.w * 0.5;
        const py = g.y;
        const len = g.length ?? 220;
        const bx = px + Math.sin(st.angle) * len;
        const by = py + Math.cos(st.angle) * len;
        const hr = g.radius ?? 40;
        const dist = Math.hypot(pcx - bx, pcy - by);
        if (dist < hr + 24 && Math.abs(st.angVel) > 0.65 && p.invulnTimer <= 0) {
          const key = `${g.id}:${p.id}`;
          const last = this.gimmickHitCooldown.get(key) ?? -10;
          if (this.time - last > 0.8) {
            this.gimmickHitCooldown.set(key, this.time);
            const swingDir = Math.sign(st.angVel) || 1;
            const ivx = swingDir * (740 + Math.abs(st.angVel) * 180);
            const ivy = -480;
            p.hp = Math.max(1, p.hp - 12);
            this.enterRagdoll(p, ivx, ivy, 0.95);
            this.events.push({ type: "HIT", x: bx, y: by, amount: 12, text: "HAMMER!", team: p.team });
          }
        }
      } else if (g.kind === "BREAK_BRIDGE" && !st.broken) {
        if (this.aabbOverlap(p.x, p.y, p.w, p.h, g.x, g.y, g.w, g.h) && p.vy >= 0 && p.y + p.h - p.vy * dt <= g.y + 18) {
          const impactDmg = Math.max(12, Math.abs(p.vy) * 0.065);
          st.hp -= impactDmg * (p.vy > 480 ? 1.8 : 0.38);
          p.y = g.y - p.h;
          p.vy = 0;
          p.grounded = true;
          p.jumpsLeft = 2;
          if (st.hp <= 0) {
            st.broken = true;
            st.respawnTimer = 5;
            this.events.push({ type: "GIMMICK_BREAK", id: this.nextEventId++, x: g.x + g.w * 0.5, y: g.y, text: "BRIDGE BREAK" });
          }
        }
      } else if (g.kind === "TILT_PLATFORM") {
        const cx = g.x + g.w * 0.5;
        const cy = g.y + g.h * 0.5;
        const dx = pcx - cx;
        if (Math.abs(dx) <= g.w * 0.52 && p.vy >= 0) {
          const surfY = cy + Math.tan(st.angle) * dx - g.h * 0.5;
          if (p.y + p.h >= surfY - 4 && p.y + p.h <= surfY + 26) {
            p.y = surfY - p.h;
            p.vy = 0;
            p.grounded = true;
            p.jumpsLeft = 2;
            p.vx += Math.sin(st.angle) * 520 * dt;
          }
        }
      } else if (g.kind === "SPRING_FLOOR") {
        if (this.aabbOverlap(p.x, p.y, p.w, p.h, g.x, g.y, g.w, g.h) && p.vy >= -40) {
          const launch = Math.max(880, Math.min(1380, Math.abs(p.vy) * 1.45 + 680));
          p.vy = -launch;
          p.grounded = false;
          p.jumpsLeft = 2;
          st.compression = 1;
          this.events.push({ type: "BOUNCE", x: g.x + g.w * 0.5, y: g.y, power: launch });
        }
      } else if (g.kind === "FAN") {
        if (pcx >= g.x && pcx <= g.x + g.w && pcy >= g.y && pcy <= g.y + g.h) {
          p.vx += (g.vx ?? 0) * dt * 2.2;
          p.vy += (g.vy ?? -680) * dt * 2.2;
          if ((g.vy ?? 0) < -200) p.grounded = false;
        }
      }
    }
  }
  countBits(mask) {
    let n = mask;
    let c = 0;
    while (n) {
      c += n & 1;
      n >>= 1;
    }
    return c;
  }
  awardSpecialCombo(attacker, comboId, x, y) {
    const def = SPECIAL_COMBOS.find((s) => s.id === comboId);
    if (!def) return;
    if (attacker.specialComboLabel === def.name && attacker.specialComboTimer > 0.7) return;
    attacker.comboScore += def.bonusScore;
    attacker.ink = Math.min(attacker.maxInk, attacker.ink + def.inkBurst);
    attacker.specialComboLabel = def.name;
    attacker.specialComboTimer = 1.9;
    this.events.push({
      type: "SPECIAL_COMBO",
      id: this.nextEventId++,
      x,
      y,
      team: attacker.team,
      playerId: attacker.id,
      text: def.name,
      amount: def.bonusScore,
      color: "#FACC15"
    });
  }
  releaseGrabbedRagdoll(holder, throwAngle, isSlam) {
    const target = this.players.find((pl) => pl.id === holder.grabTargetId);
    holder.grabTargetId = null;
    holder.grabHoldTimer = 0;
    holder.grabCooldown = RAGDOLL_GRAB_CONFIG.cooldownSec;
    holder.attackTimer = RAGDOLL_GRAB_CONFIG.throwRecoverySec;
    if (!target || target.state === 4 /* KO */) return;
    target.grabbedById = null;
    target.regrabImmunityTimer = RAGDOLL_GRAB_CONFIG.regrabImmunitySec;
    target.thrownByAttackerId = holder.id;
    target.thrownTimer = 2.1;
    const speed = isSlam ? RAGDOLL_GRAB_CONFIG.slamSpeedPx : RAGDOLL_GRAB_CONFIG.throwSpeedPx;
    const ang = isSlam ? Math.PI * 0.5 - holder.facing * 0.16 : throwAngle;
    const tvx = Math.cos(ang) * speed;
    const tvy = Math.sin(ang) * speed - (isSlam ? 0 : 120);
    const wasInvuln = target.invulnTimer > 0;
    this.applyHit(holder, target, isSlam ? 18 : 14, speed, ang, 9 /* THROW */, true, CT_GRAB | (isSlam ? CT_DOWN : CT_HEAVY));
    if (wasInvuln) {
      target.vx = tvx;
      target.vy = tvy;
      for (const n of target.ragdollNodes) {
        n.px = n.x - tvx * FIXED_DT;
        n.py = n.y - tvy * FIXED_DT;
      }
      target.state = 2 /* RAGDOLL */;
      target.stateTimer = Math.max(target.stateTimer, isSlam ? 0.9 : 0.75);
    }
    if (isSlam) {
      this.events.push({ type: "HIT", x: target.x + target.w * 0.5, y: target.y + target.h * 0.5, amount: 0, text: "SLAM!", team: holder.team });
    }
  }
  stepPlayer(p, input, dt) {
    p.shootCooldown = Math.max(0, p.shootCooldown - dt);
    p.meleeCooldown = Math.max(0, p.meleeCooldown - dt);
    p.heavyCooldown = Math.max(0, p.heavyCooldown - dt);
    p.specialCooldown = Math.max(0, p.specialCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.dashingTimer = Math.max(0, p.dashingTimer - dt);
    p.techCooldown = Math.max(0, p.techCooldown - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.attackComboReset = Math.max(0, p.attackComboReset - dt);
    p.ropeCooldown = Math.max(0, p.ropeCooldown - dt);
    p.grabCooldown = Math.max(0, p.grabCooldown - dt);
    p.regrabImmunityTimer = Math.max(0, p.regrabImmunityTimer - dt);
    p.thrownTimer = Math.max(0, p.thrownTimer - dt);
    if (p.thrownTimer <= 0) p.thrownByAttackerId = null;
    p.surfWaveImpulse = Math.max(0, p.surfWaveImpulse - dt * 2.2);
    p.specialComboTimer = Math.max(0, p.specialComboTimer - dt);
    if (p.specialComboTimer <= 0) p.specialComboLabel = "";
    if (p.inGravityZone !== this.isInGravityZone(p.x + p.w * 0.5, p.y + p.h * 0.5)) {
      p.inGravityZone = this.isInGravityZone(p.x + p.w * 0.5, p.y + p.h * 0.5);
    }
    if (!p.grounded && p.vy > p.peakFallVy) p.peakFallVy = p.vy;
    else if (p.grounded) p.peakFallVy = 0;
    if (p.attackComboReset <= 0) p.attackComboStep = 0;
    p.inputBufferTimer = Math.max(0, p.inputBufferTimer - dt);
    if (p.inputBufferTimer <= 0) p.inputBuffer = 0;
    if (p.comboTimer > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) {
        if (p.comboCount >= 2) {
          const score = Math.round(p.comboDamage * p.comboMult * 10);
          p.comboScore += score;
        }
        p.comboCount = 0;
        p.comboDamage = 0;
        p.comboInkGain = 0;
        p.comboName = "";
        p.comboMult = 1;
        p.comboTags = 0;
      }
    }
    p.bulletImmunityTimer = Math.max(0, p.bulletImmunityTimer - dt);
    if (p.state === 1 /* STAGGER */ || p.state === 2 /* RAGDOLL */) {
      p.takenStunTime += dt;
    } else {
      p.takenStunTime = Math.max(0, p.takenStunTime - dt * 1.6);
    }
    if (p.takenComboTimer > 0) {
      p.takenComboTimer -= dt;
      if (p.takenComboTimer <= 0) {
        p.takenComboCount = 0;
        p.takenComboDamage = 0;
        p.takenStunTime = 0;
      }
    }
    if (p.state === 4 /* KO */) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        this.respawnPlayer(p);
      }
      return;
    }
    const buttons = input?.buttons ?? 0;
    const prev = this.prevButtons.get(p.id) ?? 0;
    const pressed = buttons & ~prev;
    this.prevButtons.set(p.id, buttons);
    if (input) {
      p.lastProcessedSeq = input.seq;
      p.aimAngle = input.aimAngle;
    }
    if (pressed & (BTN_LIGHT | BTN_HEAVY | BTN_SPECIAL | BTN_GRAB)) {
      p.inputBuffer |= pressed & (BTN_LIGHT | BTN_HEAVY | BTN_SPECIAL | BTN_GRAB);
      p.inputBufferTimer = 0.14;
    }
    if (pressed & BTN_JUMP) p.jumpBufferTimer = 0.13;
    else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    const ownInk = p.onInkOwner === p.team;
    const enemyInk = p.onInkOwner !== 0 /* NEUTRAL */ && p.onInkOwner !== p.team;
    if (p.inkDive && ownInk) {
      p.ink = Math.min(p.maxInk, p.ink + 42 * dt);
      p.hp = Math.min(p.maxHp, p.hp + 12 * dt);
    } else {
      p.ink = Math.min(p.maxInk, p.ink + (ownInk ? 19 : 11) * dt);
    }
    if (enemyInk && p.state === 0 /* NORMAL */ && !p.invulnTimer) {
      p.hp = Math.max(10, p.hp - 3.5 * dt);
    }
    if (p.state === 2 /* RAGDOLL */) {
      this.stepRagdoll(p, input, pressed, dt);
      return;
    }
    if (p.state === 1 /* STAGGER */) {
      p.stateTimer -= dt;
      if (pressed & BTN_TECH && p.techCooldown <= 0) {
        this.performTechRecovery(p, input);
      }
      this.integrateNormalBody(p, 0, false, false, dt);
      if (p.stateTimer <= 0) {
        p.state = 0 /* NORMAL */;
      }
      return;
    }
    if (p.grabTargetId) {
      const target = this.players.find((pl) => pl.id === p.grabTargetId);
      p.grabHoldTimer += dt;
      if (!target || target.state === 4 /* KO */ || target.grabbedById !== p.id) {
        p.grabTargetId = null;
        p.grabHoldTimer = 0;
      } else if (pressed & (BTN_THROW | BTN_SHOOT)) {
        this.releaseGrabbedRagdoll(p, input ? input.aimAngle : p.facing > 0 ? -0.35 : Math.PI + 0.35, false);
      } else if (pressed & (BTN_SLAM | BTN_LIGHT | BTN_HEAVY)) {
        this.releaseGrabbedRagdoll(p, Math.PI * 0.5, true);
      } else if (p.grabHoldTimer >= RAGDOLL_GRAB_CONFIG.maxHoldSec || pressed & BTN_GRAB) {
        this.releaseGrabbedRagdoll(p, input ? input.aimAngle : p.facing > 0 ? -0.45 : Math.PI + 0.45, false);
      } else {
        target.x = p.x + p.facing * 44;
        target.y = p.y - 16;
        target.vx = p.vx;
        target.vy = p.vy;
        target.stateTimer = Math.max(target.stateTimer, 0.35);
      }
    }
    if (p.grappleActive) {
      const dx = p.grappleX - (p.x + p.w / 2);
      const dy = p.grappleY - (p.y + p.h / 2);
      const dist = Math.hypot(dx, dy);
      if (p.grappleTargetId) {
        const tgt = this.players.find((t) => t.id === p.grappleTargetId);
        if (tgt && tgt.state !== 4 /* KO */) {
          p.grappleX = tgt.x + tgt.w / 2;
          p.grappleY = tgt.y + tgt.h / 2;
          const pull = 1280 * dt;
          tgt.vx -= dx / Math.max(1, dist) * pull;
          tgt.vy -= dy / Math.max(1, dist) * pull;
        } else {
          p.grappleActive = false;
        }
      }
      if (dist < 46 || p.attackTimer <= 0) {
        p.grappleActive = false;
        p.grappleTargetId = null;
      } else {
        p.vx += dx / dist * 2100 * dt;
        p.vy += dy / dist * 2100 * dt;
      }
    }
    const moveX = input?.moveX ?? 0;
    const moveY = input?.moveY ?? 0;
    const downHeld = Boolean(buttons & BTN_DOWN) || moveY > 0.55;
    const diveHeld = Boolean(buttons & BTN_DIVE);
    const surfHeld = Boolean(buttons & BTN_SURF);
    if (pressed & BTN_ROPE && !p.grabTargetId) {
      this.tryToggleRope(p);
    }
    if (p.ropeActive) {
      if (p.ropeAnchorTargetId) {
        const tgt = this.players.find((t) => t.id === p.ropeAnchorTargetId);
        if (!tgt || tgt.state !== 2 /* RAGDOLL */) {
          p.ropeActive = false;
          p.ropeTaut = false;
          p.ropeAnchorTargetId = null;
        } else {
          p.ropeAnchorX = tgt.x + tgt.w * 0.5;
          p.ropeAnchorY = tgt.y + tgt.h * 0.5;
        }
      } else if (p.ropeAnchorPlatIdx >= 0) {
        const plat = this.platforms[p.ropeAnchorPlatIdx];
        if (!plat || !plat.solid) {
          p.ropeActive = false;
          p.ropeTaut = false;
        } else if (plat.def.moving) {
          p.ropeAnchorX += plat.vx * dt;
          p.ropeAnchorY += plat.vy * dt;
        }
      }
    }
    if (p.ropeActive) {
      if (buttons & BTN_REEL_IN) p.ropeLen = Math.max(ROPE_CONFIG.minLenPx, p.ropeLen - ROPE_CONFIG.reelSpeedPx * dt);
      if (buttons & BTN_REEL_OUT) p.ropeLen = Math.min(ROPE_CONFIG.maxLenPx, p.ropeLen + ROPE_CONFIG.reelSpeedPx * dt);
      const pcx = p.x + p.w * 0.5;
      const pcy = p.y + p.h * 0.42;
      const dx = pcx - p.ropeAnchorX;
      const dy = pcy - p.ropeAnchorY;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      if (!p.grounded && Math.abs(moveX) > 0.1) {
        const tx = -ny;
        const ty = nx;
        p.vx += tx * moveX * ROPE_CONFIG.swingPumpAccel * dt * (dy >= 0 ? 1 : -0.4);
        p.vy += ty * moveX * ROPE_CONFIG.swingPumpAccel * dt * 0.35;
      }
      if (dist > p.ropeLen) {
        p.ropeTaut = true;
        const corr = dist - p.ropeLen;
        p.x -= nx * corr;
        p.y -= ny * corr;
        const vr = p.vx * nx + p.vy * ny;
        if (vr > 0) {
          p.vx -= vr * nx;
          p.vy -= vr * ny;
        }
        if (p.ropeAnchorTargetId) {
          const tgt = this.players.find((t) => t.id === p.ropeAnchorTargetId);
          if (tgt && tgt.state === 2 /* RAGDOLL */) {
            const torso = tgt.ragdollNodes[RN_TORSO];
            torso.x += nx * Math.min(18, corr * 0.4);
            torso.y += ny * Math.min(18, corr * 0.4);
          }
        }
      } else {
        p.ropeTaut = false;
      }
      if (pressed & BTN_JUMP) {
        p.ropeActive = false;
        p.ropeTaut = false;
        p.ropeAnchorTargetId = null;
        p.ropeAnchorPlatIdx = -1;
        p.vy = Math.min(p.vy, ROPE_CONFIG.releaseJumpVy);
        p.vx *= 1.18;
        p.jumpsLeft = 1;
        p.ropeCooldown = ROPE_CONFIG.cooldownSec;
        p.jumpBufferTimer = 0;
        this.events.push({ type: "ROPE_DETACH", id: this.nextEventId++, x: pcx, y: pcy, playerId: p.id, team: p.team });
      }
    }
    p.inkDive = diveHeld && ownInk && (p.grounded || p.wallContact !== 0);
    p.sliding = downHeld && p.grounded && Math.abs(p.vx) > 210;
    p.wallClimbing = false;
    const inkCfg = INK_TYPES[p.onInkType];
    const surfableInk = p.grounded && ownInk && p.ink > 5 && !p.inkDive && (surfHeld || p.onInkType === 6 /* BOOST */ || p.onInkType === 1 /* SLIP */ || p.onInkType === 12 /* FREEZE */ || Math.abs(p.vx) > SURF_CONFIG.minFlowSpeedPx);
    p.surfing = surfableInk && (Math.abs(moveX) > 0.08 || Math.abs(p.vx) > SURF_CONFIG.minFlowSpeedPx || surfHeld);
    if (p.surfing) {
      const flowDir = Math.abs(moveX) > 0.08 ? Math.sign(moveX) : Math.sign(p.vx || p.facing);
      const targetSurfVx = flowDir * Math.min(SURF_CONFIG.maxSurfSpeedPx, SURF_CONFIG.baseMoveSpeedPx * inkCfg.speedMult * 1.48);
      if (Math.abs(p.vx) < Math.abs(targetSurfVx)) {
        p.vx += Math.sign(targetSurfVx - p.vx) * Math.min(Math.abs(targetSurfVx - p.vx), SURF_CONFIG.accelLimit * dt);
      }
      p.ink = Math.max(0, p.ink - SURF_CONFIG.inkDrainPerSec * dt);
      p.surfWaveImpulse = Math.min(1, p.surfWaveImpulse + dt * 4);
    }
    const holdMult = p.grabTargetId ? RAGDOLL_GRAB_CONFIG.holdMoveMult : 1;
    const speedFactor = (ownInk ? inkCfg.speedMult * (p.inkDive ? 1.28 : 1) : enemyInk ? p.onInkType === 5 /* STICKY */ ? 0.5 : 0.76 : 1) * holdMult;
    const maxSpeed = Math.max(p.surfing ? SURF_CONFIG.maxSurfSpeedPx : 0, 420 * speedFactor * (p.sliding ? 1.15 : 1));
    const accel = (p.grounded ? 3100 : 1950) * (p.onInkType === 1 /* SLIP */ && p.grounded ? 0.58 : 1);
    if (Math.abs(moveX) > 0.08 && p.dashingTimer <= 0 && !(p.ropeActive && !p.grounded)) {
      p.facing = moveX > 0 ? 1 : -1;
      const targetVx = moveX * maxSpeed;
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
    }
    if (pressed & BTN_DASH && p.dashCooldown <= 0 && p.ink >= 8 && !p.grabTargetId) {
      const dir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : p.facing;
      p.vx = dir * 790 * (ownInk ? 1.15 : 1);
      p.vy *= 0.25;
      p.dashingTimer = 0.17;
      p.dashCooldown = 0.65;
      p.ink = Math.max(0, p.ink - 8);
      this.paintRadius(p.x + p.w / 2, p.y + p.h, 38, p.team, p.inkType, dir, p.id);
      this.events.push({ type: "SPLASH", x: p.x + p.w / 2, y: p.y + p.h - 10, team: p.team, inkType: p.inkType, amount: 5 });
    }
    if (p.wallContact !== 0 && !p.grounded && (diveHeld || moveY < -0.3) && (ownInk || p.onInkType === 3 /* GRIP */)) {
      p.wallClimbing = true;
      p.vy = -340;
      p.jumpsLeft = 1;
    }
    if (p.jumpBufferTimer > 0) {
      const bounceBoost = ownInk && p.onInkType === 2 /* BOUNCE */ ? 1.24 : 1;
      const surfBoost = p.surfing ? SURF_CONFIG.airLaunchMult : 1;
      const stickyPenalty = enemyInk && p.onInkType === 5 /* STICKY */ ? 0.72 : 1;
      if (p.grounded || p.coyoteTimer > 0) {
        p.vy = -720 * bounceBoost * surfBoost * stickyPenalty;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.jumpsLeft = 1;
        this.events.push({ type: "SPLASH", x: p.x + p.w / 2, y: p.y + p.h, team: p.team, inkType: p.inkType, amount: 3 });
      } else if (p.wallContact !== 0) {
        p.vx = -p.wallContact * 560;
        p.vy = -685 * stickyPenalty;
        p.facing = -p.wallContact;
        p.jumpBufferTimer = 0;
        p.jumpsLeft = 1;
      } else if (p.jumpsLeft > 0) {
        p.vy = -660 * stickyPenalty;
        p.jumpsLeft--;
        p.jumpBufferTimer = 0;
        this.events.push({ type: "SPLASH", x: p.x + p.w / 2, y: p.y + p.h, team: p.team, inkType: p.inkType, amount: 4 });
      }
    }
    if ((p.weapon === 3 /* ROLLER_DASH */ || p.weapon === 13 /* FLUID_HOSE */) && p.grounded && Math.abs(p.vx) > 150) {
      this.paintRadius(p.x + p.w / 2, p.y + p.h, 30, p.team, p.inkType, p.facing, p.id);
    }
    const wp = WEAPONS[p.weapon];
    if (!p.grabTargetId) {
      if (buttons & BTN_SHOOT && p.shootCooldown <= 0 && p.ink >= wp.shootInkCost && !p.inkDive) {
        this.fireWeapon(p, wp);
      }
      if (p.inputBuffer & BTN_SPECIAL && p.specialCooldown <= 0 && p.ink >= wp.specialInkCost && !p.inkDive) {
        p.inputBuffer &= ~BTN_SPECIAL;
        this.performSpecial(p, wp, moveX, moveY);
      } else if (p.inputBuffer & BTN_HEAVY && p.heavyCooldown <= 0 && p.ink >= wp.heavyInkCost && !p.inkDive) {
        p.inputBuffer &= ~BTN_HEAVY;
        this.performMelee(p, wp, 2 /* HEAVY */, moveY);
      } else if (p.inputBuffer & BTN_GRAB && p.grabCooldown <= 0 && p.meleeCooldown <= 0 && !p.grabTargetId && !p.inkDive) {
        p.inputBuffer &= ~BTN_GRAB;
        this.performGrab(p);
      } else if (p.inputBuffer & BTN_LIGHT && p.meleeCooldown <= 0 && !p.inkDive) {
        p.inputBuffer &= ~BTN_LIGHT;
        const kind = !p.grounded ? 5 /* AIR */ : moveY < -0.5 ? 3 /* UP */ : moveY > 0.5 ? 4 /* DOWN */ : 1 /* LIGHT */;
        this.performMelee(p, wp, kind, moveY);
      }
    }
    this.integrateNormalBody(p, moveX, downHeld, p.inkDive, dt);
    if (p.ragdollRecoveryBlend > 0) {
      p.ragdollRecoveryBlend = Math.max(0, p.ragdollRecoveryBlend - dt * 4.5);
    }
  }
  integrateNormalBody(p, moveX, downHeld, diving, dt) {
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    const gravMult = this.getGravityFactorAt(cx, cy, p.onInkType);
    const fastFall = downHeld && !p.grounded ? 1.58 : 1;
    if (p.dashingTimer <= 0 && !p.wallClimbing) {
      p.vy += GRAVITY * gravMult * fastFall * dt;
    }
    p.vy = Math.max(-1350, Math.min(1350, p.vy));
    if (p.grounded && Math.abs(moveX) < 0.08 && p.dashingTimer <= 0) {
      const inkFriction = p.onInkOwner !== 0 /* NEUTRAL */ ? INK_TYPES[p.onInkType].friction : 1;
      const mapFriction = this.map.defaultFriction * inkFriction;
      const drag = Math.exp(-8.5 * mapFriction * dt);
      p.vx *= drag;
      if (Math.abs(p.vx) < 4) p.vx = 0;
    } else if (!p.grounded) {
      p.vx *= Math.exp(-1.1 * dt);
    }
    if (p.grounded && p.onInkOwner === p.team && p.onInkType === 6 /* BOOST */) {
      p.vx += p.facing * 680 * dt;
    }
    const prevX = p.x;
    p.x += p.vx * dt;
    p.wallContact = 0;
    for (let pi = 0; pi < this.platforms.length; pi++) {
      const plat = this.platforms[pi];
      if (!plat.solid || plat.def.oneWay) continue;
      if (this.aabbOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.def.w, plat.def.h)) {
        if (p.vx > 0 && prevX + p.w <= plat.x + 14) {
          p.x = plat.x - p.w;
          p.wallContact = 1;
          const cell = this.sampleCellAt(pi, 2 /* LEFT */, p.x + p.w, p.y + p.h * 0.5);
          if (cell) {
            p.onInkOwner = cell.owner;
            p.onInkType = cell.inkType;
          }
          p.vx = 0;
        } else if (p.vx < 0 && prevX >= plat.x + plat.def.w - 14) {
          p.x = plat.x + plat.def.w;
          p.wallContact = -1;
          const cell = this.sampleCellAt(pi, 3 /* RIGHT */, p.x, p.y + p.h * 0.5);
          if (cell) {
            p.onInkOwner = cell.owner;
            p.onInkType = cell.inkType;
          }
          p.vx = 0;
        }
      }
    }
    const prevGrounded = p.grounded;
    p.y += p.vy * dt;
    p.grounded = false;
    p.ceilingContact = false;
    if (prevGrounded) p.coyoteTimer = 0.11;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    for (let pi = 0; pi < this.platforms.length; pi++) {
      const plat = this.platforms[pi];
      if (!plat.solid) continue;
      if (this.aabbOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.def.w, plat.def.h)) {
        if (p.vy >= 0) {
          p.y = plat.y - p.h;
          const cell = this.sampleCellAt(pi, 0 /* TOP */, p.x + p.w * 0.5, plat.y);
          const bounceRest = Math.max(
            plat.def.restitution ?? 0,
            cell && cell.owner !== 0 /* NEUTRAL */ ? INK_TYPES[cell.inkType].restitution : 0
          );
          if (cell) {
            p.onInkOwner = cell.owner;
            p.onInkType = cell.inkType;
            if (cell.owner === p.team && cell.inkType === 6 /* BOOST */ && Math.abs(moveX) > 0.1) {
              p.vx += Math.sign(moveX) * 260;
            }
          } else {
            p.onInkOwner = 0 /* NEUTRAL */;
            p.onInkType = 0 /* NORMAL */;
          }
          if (plat.def.crumble && plat.crumbleTimer === 0) {
            plat.crumbleTimer = 1.45;
          }
          p.x += plat.vx * dt;
          if (bounceRest > 0.95 && Math.abs(p.vy) > 360) {
            p.vy = -Math.abs(p.vy) * Math.min(1.18, bounceRest * 0.88);
            this.events.push({ type: "BOUNCE", x: p.x + p.w / 2, y: p.y + p.h, power: Math.abs(p.vy) });
          } else {
            p.vy = 0;
            p.grounded = true;
            p.jumpsLeft = 2;
          }
        } else if (p.vy < 0 && !plat.def.oneWay) {
          p.y = plat.y + plat.def.h;
          const cell = this.sampleCellAt(pi, 1 /* BOTTOM */, p.x + p.w * 0.5, p.y);
          if (cell && cell.owner === p.team && cell.inkType === 3 /* GRIP */ && diving) {
            p.vy = 0;
            p.ceilingContact = true;
          } else {
            p.vy = 0;
            p.ceilingContact = true;
          }
        }
      }
    }
    this.applyGimmickCollisionsNormal(p, dt);
    p.x = Math.max(48, Math.min(WORLD_WIDTH - 48 - p.w, p.x));
    p.y = Math.max(48, Math.min(WORLD_HEIGHT - 48 - p.h, p.y));
  }
  enterRagdoll(p, impulseVx, impulseVy, duration) {
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    p.state = 2 /* RAGDOLL */;
    p.stateTimer = Math.min(2.6, Math.max(0.55, duration));
    if (p.grabTargetId) {
      const held = this.players.find((pl) => pl.id === p.grabTargetId);
      if (held) held.grabbedById = null;
      p.grabTargetId = null;
      p.grabHoldTimer = 0;
    }
    p.grappleActive = false;
    p.ropeActive = false;
    p.ropeTaut = false;
    p.ropeAnchorTargetId = null;
    p.surfing = false;
    p.inkDive = false;
    p.wallBounceComboCount = 0;
    p.ragdollNodes = createRagdollNodes(cx, cy, impulseVx, impulseVy);
    const spin = impulseVx * 8e-3 + (this.rand() - 0.5) * 4;
    p.ragdollNodes[RN_HEAD].px -= spin * 1.4;
    p.ragdollNodes[RN_L_FOOT].px += spin * 1.2;
    p.ragdollAngVel = spin * 6;
    this.events.push({ type: "RAGDOLL_START", x: cx, y: cy, playerId: p.id, team: p.team });
  }
  stepRagdoll(p, input, pressed, dt) {
    p.stateTimer -= dt;
    const moveX = input?.moveX ?? 0;
    const torso = p.ragdollNodes[RN_TORSO];
    const gravMult = this.getGravityFactorAt(torso.x, torso.y, p.onInkType);
    if (pressed & BTN_TECH && p.techCooldown <= 0 && p.stateTimer < 1.9) {
      this.performTechRecovery(p, input);
      return;
    }
    const nodes = p.ragdollNodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const vx = Math.max(-28, Math.min(28, (n.x - n.px) * 0.992));
      const vy = Math.max(-28, Math.min(28, (n.y - n.py) * 0.992));
      n.px = n.x;
      n.py = n.y;
      n.x += vx + moveX * 0.28;
      n.y += vy + GRAVITY * gravMult * dt * dt;
    }
    for (let iter = 0; iter < 4; iter++) {
      for (const c of RAGDOLL_CONSTRAINTS) {
        const a = nodes[c.a];
        const b = nodes[c.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1e-3;
        const diff = (dist - c.len) / dist * 0.5;
        a.x += dx * diff;
        a.y += dy * diff;
        b.x -= dx * diff;
        b.y -= dy * diff;
      }
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        for (let pi = 0; pi < this.platforms.length; pi++) {
          const plat = this.platforms[pi];
          if (!plat.solid) continue;
          const closestX = Math.max(plat.x, Math.min(plat.x + plat.def.w, n.x));
          const closestY = Math.max(plat.y, Math.min(plat.y + plat.def.h, n.y));
          const dx = n.x - closestX;
          const dy = n.y - closestY;
          const dSq = dx * dx + dy * dy;
          if (dSq < n.radius * n.radius) {
            const dist = Math.sqrt(dSq) || 1e-3;
            const nx = dx / dist;
            const ny = dy / dist;
            const pen = n.radius - dist;
            n.x += nx * pen;
            n.y += ny * pen;
            const vx = n.x - n.px;
            const vy = n.y - n.py;
            const speed = Math.hypot(vx, vy);
            let face = 0 /* TOP */;
            if (Math.abs(nx) > Math.abs(ny)) face = nx > 0 ? 3 /* RIGHT */ : 2 /* LEFT */;
            else face = ny > 0 ? 1 /* BOTTOM */ : 0 /* TOP */;
            const cell = this.sampleCellAt(pi, face, closestX, closestY);
            const inkCfg = cell && cell.owner !== 0 /* NEUTRAL */ ? INK_TYPES[cell.inkType] : INK_TYPES[0 /* NORMAL */];
            const rest = Math.min(1.08, Math.max(0.32, (plat.def.restitution ?? 0.38) + (cell && cell.owner !== 0 /* NEUTRAL */ ? inkCfg.restitution * 0.45 : 0)));
            const fric = Math.max(0.08, Math.min(0.95, inkCfg.friction * 0.55));
            if (iter === 0 && speed > 7.5) {
              const vn = vx * nx + vy * ny;
              if (vn < -5.5) {
                n.px = n.x + (vx - (1 + rest) * vn * nx) * (1 - fric * 0.15);
                n.py = n.y + (vy - (1 + rest) * vn * ny) * (1 - fric * 0.15);
                if (i === RN_TORSO || i === RN_HEAD) {
                  this.events.push({ type: "BOUNCE", x: n.x, y: n.y, power: speed * 60, team: p.team });
                  const lastAttacker = this.players.find(
                    (pl) => pl.id === p.thrownByAttackerId || pl.team !== p.team && this.time - pl.lastHitTime < 2.6
                  );
                  if (lastAttacker && speed > 10.5) {
                    if (Math.abs(nx) > Math.abs(ny)) {
                      p.wallBounceComboCount++;
                      if (p.wallBounceComboCount >= 3) {
                        this.awardSpecialCombo(lastAttacker, "PINBALL_MASTER" /* PINBALL_MASTER */, n.x, n.y);
                        p.wallBounceComboCount = 0;
                      }
                    }
                    if (p.thrownByAttackerId === lastAttacker.id && p.thrownTimer > 0) {
                      this.awardSpecialCombo(lastAttacker, "RAGDOLL_THROW" /* RAGDOLL_THROW */, n.x, n.y);
                      p.thrownByAttackerId = null;
                    }
                    if (ny < -0.55 && p.peakFallVy > 620) {
                      this.awardSpecialCombo(lastAttacker, "METEOR_CRASH" /* METEOR_CRASH */, n.x, n.y);
                      p.peakFallVy = 0;
                    }
                    if (ny < -0.55 && p.inGravityZone) {
                      this.awardSpecialCombo(lastAttacker, "GRAVITY_SLAM" /* GRAVITY_SLAM */, n.x, n.y);
                    }
                  }
                  if (this.modeId === "RAGDOLL_MAYHEM" /* RAGDOLL_MAYHEM */ && speed > 13) {
                    this.applySelfWallDamage(p, Math.min(10, speed * 0.35), Math.abs(nx) > Math.abs(ny) ? CT_WALL : CT_FLOOR);
                  } else if (speed > 16) {
                    this.applySelfWallDamage(p, Math.min(5, speed * 0.18), Math.abs(nx) > Math.abs(ny) ? CT_WALL : CT_FLOOR);
                  }
                }
              }
            }
          }
        }
        for (const g of this.map.gimmicks) {
          if (g.kind !== "BUMPER") continue;
          const bx = g.x + g.w * 0.5;
          const by = g.y + g.h * 0.5;
          const br = g.radius ?? 34;
          const dx = n.x - bx;
          const dy = n.y - by;
          const dist = Math.hypot(dx, dy);
          if (dist < br + n.radius && dist > 0.1) {
            const nx = dx / dist;
            const ny = dy / dist;
            n.x = bx + nx * (br + n.radius + 2);
            n.y = by + ny * (br + n.radius + 2);
            n.px = n.x - nx * 18;
            n.py = n.y - ny * 18;
            if (i === RN_TORSO) {
              this.events.push({ type: "BOUNCE", x: bx, y: by, power: 980 });
            }
          }
        }
        n.x = Math.max(54, Math.min(WORLD_WIDTH - 54, n.x));
        n.y = Math.max(54, Math.min(WORLD_HEIGHT - 54, n.y));
      }
    }
    p.x = torso.x - p.w * 0.5;
    p.y = torso.y - p.h * 0.5;
    p.vx = (torso.x - torso.px) / dt;
    p.vy = (torso.y - torso.py) / dt;
    p.ragdollAngle = Math.atan2(nodes[RN_HEAD].y - nodes[RN_PELVIS].y, nodes[RN_HEAD].x - nodes[RN_PELVIS].x) + Math.PI / 2;
    if (p.stateTimer <= 0) {
      p.state = 0 /* NORMAL */;
      p.ragdollRecoveryBlend = 1;
      p.vx *= 0.65;
      p.vy = Math.min(p.vy * 0.5, -180);
      p.jumpsLeft = 1;
      p.invulnTimer = 0.85;
      p.takenComboCount = 0;
      p.takenComboDamage = 0;
      p.takenStunTime = 0;
      this.events.push({ type: "RAGDOLL_END", x: torso.x, y: torso.y, playerId: p.id, team: p.team });
    }
  }
  performTechRecovery(p, input) {
    const dir = input && Math.abs(input.moveX) > 0.2 ? Math.sign(input.moveX) : p.facing;
    if (p.grabbedById) {
      const holder = this.players.find((pl) => pl.id === p.grabbedById);
      if (holder && holder.grabTargetId === p.id) {
        holder.grabTargetId = null;
        holder.grabHoldTimer = 0;
        holder.grabCooldown = RAGDOLL_GRAB_CONFIG.cooldownSec;
      }
      p.grabbedById = null;
      p.regrabImmunityTimer = RAGDOLL_GRAB_CONFIG.regrabImmunitySec;
    }
    p.thrownByAttackerId = null;
    p.thrownTimer = 0;
    p.state = 0 /* NORMAL */;
    p.stateTimer = 0;
    p.techCooldown = 0.9;
    p.invulnTimer = 0.8;
    p.ragdollRecoveryBlend = 1;
    p.vx = dir * 520;
    p.vy = -460;
    p.jumpsLeft = 1;
    p.takenComboCount = 0;
    p.takenComboDamage = 0;
    p.takenStunTime = 0;
    this.events.push({ type: "TECH", x: p.x + p.w / 2, y: p.y + p.h / 2, playerId: p.id, team: p.team });
  }
  applySelfWallDamage(victim, dmg, tag) {
    const attacker = this.players.find((pl) => pl.team !== victim.team && this.time - pl.lastHitTime < 2.2);
    victim.hp = Math.max(0, victim.hp - dmg);
    victim.hitFlash = 0.14;
    if (attacker) {
      attacker.damageDealt += dmg;
      attacker.comboDamage += dmg;
      attacker.comboTags |= tag;
      attacker.comboName = this.resolveComboName(attacker.comboTags, attacker.comboCount);
      attacker.comboTimer = 2;
    }
    this.events.push({ type: "HIT", x: victim.x + victim.w / 2, y: victim.y + victim.h / 2, amount: Math.round(dmg), team: victim.team });
    if (victim.hp <= 0) {
      this.triggerKO(attacker ?? null, victim);
    }
  }
  fireWeapon(p, wp) {
    p.shootCooldown = wp.shootCooldown;
    p.ink = Math.max(0, p.ink - wp.shootInkCost);
    p.attackKind = 6 /* SHOOT */;
    p.attackTimer = Math.min(0.22, wp.shootCooldown);
    const cx = p.x + p.w * 0.5 + Math.cos(p.aimAngle) * 26;
    const cy = p.y + p.h * 0.42 + Math.sin(p.aimAngle) * 26;
    for (let i = 0; i < wp.shootCount; i++) {
      const spread = (this.rand() - 0.5) * 2 * wp.shootSpread;
      const ang = p.aimAngle + spread;
      const isDisc = p.weapon === 10 /* PAINT_DISC */;
      const isBoom = p.weapon === 14 /* PAINT_BOOMERANG */;
      const isAnchor = p.weapon === 15 /* GRAVITY_ANCHOR */;
      const life = isBoom ? 1.75 : isDisc ? 2.4 : 1.5;
      this.projectiles.push({
        id: this.nextProjectileId++,
        ownerId: p.id,
        team: p.team,
        inkType: p.inkType,
        weapon: p.weapon,
        x: cx,
        y: cy,
        vx: Math.cos(ang) * wp.shootSpeed,
        vy: Math.sin(ang) * wp.shootSpeed,
        radius: wp.shootRadius,
        damage: wp.shootDamage,
        knockback: p.weapon === 6 /* PAINT_CANNON */ ? 640 : p.weapon === 9 /* SPRING_GLOVE */ ? 540 : 210,
        life,
        maxLife: life,
        gravityScale: isDisc ? 0.14 : isBoom ? 0.12 : p.weapon === 4 /* GRAVITY_BRUSH */ || isAnchor ? 0.35 : 0.72,
        isSpecial: false,
        bouncesLeft: isDisc ? 5 : 0,
        returning: false,
        isAnchor
      });
    }
    const rx = -Math.cos(p.aimAngle) * wp.shootRecoil;
    const ry = -Math.sin(p.aimAngle) * wp.shootRecoil;
    p.vx += rx * 0.65;
    if (Math.sin(p.aimAngle) > 0.45 && !p.grounded) {
      p.vy = Math.min(p.vy, 0) + ry * 1.15;
      p.comboTags |= CT_RECOIL;
    }
    this.events.push({ type: "SHOOT", x: cx, y: cy, team: p.team, weapon: p.weapon, inkType: p.inkType });
  }
  performMelee(p, wp, kind, moveY) {
    const isHeavy = kind === 2 /* HEAVY */;
    const range = isHeavy ? wp.heavyRange : wp.lightRange;
    const dmg = isHeavy ? wp.heavyDamage : wp.lightDamage;
    const kb = isHeavy ? wp.heavyKnockback : wp.lightKnockback;
    p.attackKind = kind;
    p.attackTimer = isHeavy ? 0.3 : 0.18;
    p.meleeCooldown = isHeavy ? wp.heavyCooldown * 0.6 : wp.lightCooldown;
    if (isHeavy) {
      p.heavyCooldown = wp.heavyCooldown;
      p.ink = Math.max(0, p.ink - wp.heavyInkCost);
    }
    if (kind === 1 /* LIGHT */) {
      p.attackComboStep = (p.attackComboStep + 1) % 3;
      p.attackComboReset = 0.7;
    }
    let angle = p.facing > 0 ? -0.18 : Math.PI + 0.18;
    let tag = CT_LIGHT;
    if (kind === 3 /* UP */) {
      angle = -Math.PI * 0.5 + p.facing * 0.22;
      tag = CT_UP;
    } else if (kind === 4 /* DOWN */) {
      angle = Math.PI * 0.5 - p.facing * 0.22;
      tag = CT_DOWN;
    } else if (kind === 5 /* AIR */) {
      angle = moveY > 0.4 ? Math.PI * 0.48 : p.facing > 0 ? -0.25 : Math.PI + 0.25;
      tag = CT_AIR;
    } else if (isHeavy) {
      angle = p.facing > 0 ? -0.35 : Math.PI + 0.35;
      tag = CT_HEAVY;
    }
    if (p.sliding) tag |= CT_SLIDE;
    const hx = p.x + p.w * 0.5 + Math.cos(angle) * (range * 0.62);
    const hy = p.y + p.h * 0.46 + Math.sin(angle) * (range * 0.62);
    p.vx += Math.cos(angle) * (isHeavy ? 320 : 190);
    if (kind === 3 /* UP */) p.vy = Math.min(p.vy, -240);
    this.paintRadius(hx, hy, isHeavy ? 62 : 44, p.team, p.inkType, p.facing, p.id);
    this.events.push({ type: "MELEE", x: hx, y: hy, team: p.team, weapon: p.weapon, amount: isHeavy ? 2 : 1 });
    if (p.weapon === 11 /* INK_VACUUM */ && !isHeavy) {
      let sucked = 0;
      for (const cell of this.cells) {
        if (cell.owner === 0 /* NEUTRAL */ || cell.owner === p.team) continue;
        if (Math.hypot(cell.x + cell.w * 0.5 - hx, cell.y + cell.h * 0.5 - hy) < 110) {
          this.applyCellPaint(cell, 0 /* NEUTRAL */, 0 /* NORMAL */, 0, 0);
          sucked++;
          if (sucked >= 8) break;
        }
      }
      if (sucked > 0) p.ink = Math.min(p.maxInk, p.ink + sucked * 2.5);
    }
    for (const target of this.players) {
      if (target.id === p.id || target.team === p.team || target.state === 4 /* KO */) continue;
      const tcx = target.x + target.w * 0.5;
      const tcy = target.y + target.h * 0.5;
      const dist = Math.hypot(tcx - hx, tcy - hy);
      if (dist <= range * 0.72 + 26) {
        const shouldRagdoll = isHeavy || kb >= wp.ragdollThreshold || target.takenComboCount >= 4;
        const hitAng = kb < 0 ? Math.atan2(p.y - target.y, p.x - target.x) : angle;
        this.applyHit(p, target, dmg, Math.abs(kb), hitAng, kind, shouldRagdoll, tag);
        if (p.ropeActive && Math.hypot(p.vx, p.vy) > ROPE_CONFIG.ramSpeedThreshold) {
          this.awardSpecialCombo(p, "SWING_BREAKER" /* SWING_BREAKER */, tcx, tcy);
        }
        if (p.surfing && Math.abs(p.vx) > SURF_CONFIG.minFlowSpeedPx * 1.4) {
          this.awardSpecialCombo(p, "SURF_IMPACT" /* SURF_IMPACT */, tcx, tcy);
        }
      }
    }
  }
  performGrab(p) {
    p.attackKind = 8 /* GRAB */;
    p.attackTimer = 0.24;
    p.meleeCooldown = 0.3;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.46;
    for (const target of this.players) {
      if (target.id === p.id || target.team === p.team || target.state !== 2 /* RAGDOLL */) continue;
      if (target.grabbedById || target.regrabImmunityTimer > 0) continue;
      const dist = Math.hypot(target.x + target.w * 0.5 - pcx, target.y + target.h * 0.5 - pcy);
      if (dist <= RAGDOLL_GRAB_CONFIG.maxRangePx) {
        p.grabTargetId = target.id;
        p.grabHoldTimer = 0;
        target.grabbedById = p.id;
        target.stateTimer = Math.max(target.stateTimer, RAGDOLL_GRAB_CONFIG.maxHoldSec);
        this.events.push({ type: "HIT", x: target.x + target.w * 0.5, y: target.y + target.h * 0.5, amount: 0, text: "GRABBED!", team: p.team });
        break;
      }
    }
  }
  performSpecial(p, wp, moveX, moveY) {
    p.specialCooldown = wp.specialCooldown;
    p.ink = Math.max(0, p.ink - wp.specialInkCost);
    p.attackKind = 7 /* SPECIAL */;
    p.attackTimer = 0.36;
    const dir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : p.facing;
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.48;
    switch (p.weapon) {
      case 0 /* PAINT_PISTOL */: {
        for (let i = -3; i <= 3; i++) {
          const ang = p.aimAngle + i * 0.14;
          this.projectiles.push({
            id: this.nextProjectileId++,
            ownerId: p.id,
            team: p.team,
            inkType: p.inkType,
            weapon: p.weapon,
            x: cx,
            y: cy,
            vx: Math.cos(ang) * 900,
            vy: Math.sin(ang) * 900,
            radius: 10,
            damage: wp.specialDamage,
            knockback: wp.specialKnockback,
            life: 1,
            maxLife: 1,
            gravityScale: 0.55,
            isSpecial: true
          });
        }
        break;
      }
      case 1 /* INK_BLADE */: {
        p.vx = dir * 1080;
        p.vy = moveY < -0.2 ? -420 : -80;
        this.paintRadius(cx + dir * 80, cy, 78, p.team, p.inkType, dir);
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === 4 /* KO */) continue;
          if (Math.hypot(tgt.x - p.x, tgt.y - p.y) < 190) {
            this.applyHit(p, tgt, wp.specialDamage, wp.specialKnockback, -Math.PI * 0.42, 7 /* SPECIAL */, true, CT_UP | CT_AIR);
          }
        }
        break;
      }
      case 2 /* BOUNCE_HAMMER */: {
        this.paintRadius(cx, cy + 16, 118, p.team, p.inkType, dir);
        this.triggerInkExplosion(cx, cy + 10, p.team, 170, wp.specialKnockback, wp.specialDamage, p.id);
        break;
      }
      case 3 /* ROLLER_DASH */: {
        p.vx = dir * 960;
        p.dashingTimer = 0.36;
        for (let k = 0; k < 3; k++) {
          this.paintRadius(cx + dir * (40 + k * 42), p.y + p.h, 58, p.team, p.inkType, dir);
        }
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === 4 /* KO */) continue;
          if (Math.hypot(tgt.x - p.x, tgt.y - p.y) < 165) {
            this.applyHit(p, tgt, wp.specialDamage, wp.specialKnockback, dir > 0 ? -0.45 : Math.PI + 0.45, 7 /* SPECIAL */, true, CT_SLIDE | CT_HEAVY);
          }
        }
        break;
      }
      case 4 /* GRAVITY_BRUSH */: {
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === 4 /* KO */) continue;
          if (Math.hypot(tgt.x - p.x, tgt.y - p.y) < 280) {
            this.applyHit(p, tgt, wp.specialDamage, 880, -Math.PI * 0.5, 7 /* SPECIAL */, true, CT_UP | CT_AIR);
          }
        }
        this.paintRadius(cx, cy, 128, p.team, p.inkType, 0);
        this.events.push({ type: "EXPLODE", x: cx, y: cy, team: p.team, inkType: p.inkType, amount: 150 });
        break;
      }
      case 5 /* INK_GRAPPLE */: {
        const tx = cx + Math.cos(p.aimAngle) * 520;
        const ty = cy + Math.sin(p.aimAngle) * 520;
        p.grappleActive = true;
        p.grappleX = Math.max(54, Math.min(WORLD_WIDTH - 54, tx));
        p.grappleY = Math.max(54, Math.min(WORLD_HEIGHT - 54, ty));
        p.grappleTargetId = null;
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === 4 /* KO */) continue;
          const dist = Math.hypot(tgt.x + tgt.w / 2 - cx, tgt.y + tgt.h / 2 - cy);
          if (dist < 540) {
            const toAng = Math.atan2(tgt.y + tgt.h / 2 - cy, tgt.x + tgt.w / 2 - cx);
            const diff = Math.abs(Math.atan2(Math.sin(toAng - p.aimAngle), Math.cos(toAng - p.aimAngle)));
            if (diff < 0.45) {
              p.grappleTargetId = tgt.id;
              p.grappleX = tgt.x + tgt.w / 2;
              p.grappleY = tgt.y + tgt.h / 2;
              this.applyHit(p, tgt, wp.specialDamage, 380, toAng + Math.PI, 7 /* SPECIAL */, false, CT_GRAB);
              break;
            }
          }
        }
        break;
      }
      case 6 /* PAINT_CANNON */: {
        this.projectiles.push({
          id: this.nextProjectileId++,
          ownerId: p.id,
          team: p.team,
          inkType: p.inkType,
          weapon: p.weapon,
          x: cx,
          y: cy,
          vx: Math.cos(p.aimAngle) * 860,
          vy: Math.sin(p.aimAngle) * 860,
          radius: 26,
          damage: wp.specialDamage,
          knockback: wp.specialKnockback,
          life: 1.8,
          maxLife: 1.8,
          gravityScale: 0.45,
          isSpecial: true
        });
        p.vx -= Math.cos(p.aimAngle) * 580;
        p.vy -= Math.sin(p.aimAngle) * 580;
        p.comboTags |= CT_RECOIL;
        break;
      }
      case 7 /* SPIN_YOYO */: {
        this.paintRadius(cx, cy, 130, p.team, p.inkType, dir);
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === 4 /* KO */) continue;
          const dist = Math.hypot(tgt.x + tgt.w / 2 - cx, tgt.y + tgt.h / 2 - cy);
          if (dist < 175) {
            this.applyHit(p, tgt, wp.specialDamage, wp.specialKnockback, Math.atan2(tgt.y - cy, tgt.x - cx), 7 /* SPECIAL */, true, CT_AIR | CT_LIGHT);
          }
        }
        this.events.push({ type: "MELEE", x: cx, y: cy, team: p.team, weapon: p.weapon, amount: 3 });
        break;
      }
      // === v1.1 New 8 Weapons Specials ===
      case 8 /* INK_CHAINSAW */: {
        p.vx = dir * 680;
        this.paintRadius(cx + dir * 56, cy, 86, p.team, p.inkType, dir, p.id);
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === 4 /* KO */) continue;
          if (Math.hypot(tgt.x - p.x, tgt.y - p.y) < 155) {
            this.applyHit(p, tgt, wp.specialDamage * 0.55, wp.specialKnockback * 0.55, dir > 0 ? -0.15 : Math.PI + 0.15, 7 /* SPECIAL */, false, CT_LIGHT);
            this.applyHit(p, tgt, wp.specialDamage * 0.6, wp.specialKnockback, dir > 0 ? -0.35 : Math.PI + 0.35, 7 /* SPECIAL */, true, CT_HEAVY);
          }
        }
        this.events.push({ type: "MELEE", x: cx + dir * 56, y: cy, team: p.team, weapon: p.weapon, amount: 3 });
        break;
      }
      case 9 /* SPRING_GLOVE */: {
        this.paintRadius(cx + dir * 110, cy, 72, p.team, p.inkType, dir, p.id);
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === 4 /* KO */) continue;
          if (Math.hypot(tgt.x + tgt.w * 0.5 - (cx + dir * 90), tgt.y + tgt.h * 0.5 - cy) < 175) {
            this.applyHit(p, tgt, wp.specialDamage, wp.specialKnockback, dir > 0 ? -0.25 : Math.PI + 0.25, 7 /* SPECIAL */, true, CT_HEAVY | CT_WALL);
          }
        }
        this.events.push({ type: "BOUNCE", x: cx + dir * 110, y: cy, power: 1100, team: p.team });
        break;
      }
      case 10 /* PAINT_DISC */: {
        for (let i = -1; i <= 1; i++) {
          const ang = p.aimAngle + i * 0.22;
          this.projectiles.push({
            id: this.nextProjectileId++,
            ownerId: p.id,
            team: p.team,
            inkType: p.inkType,
            weapon: p.weapon,
            x: cx,
            y: cy,
            vx: Math.cos(ang) * 980,
            vy: Math.sin(ang) * 980,
            radius: 13,
            damage: wp.specialDamage,
            knockback: wp.specialKnockback,
            life: 2.6,
            maxLife: 2.6,
            gravityScale: 0.12,
            isSpecial: true,
            bouncesLeft: 5
          });
        }
        break;
      }
      case 11 /* INK_VACUUM */: {
        if (this.activeFields.length < 18) {
          this.activeFields.push({
            id: this.nextFieldId++,
            kind: "VACUUM",
            ownerId: p.id,
            team: p.team,
            x: cx + Math.cos(p.aimAngle) * 180,
            y: cy + Math.sin(p.aimAngle) * 120,
            radius: 210,
            life: 1.6,
            maxLife: 1.6,
            color: "#38BDF8"
          });
        }
        this.events.push({ type: "SPLASH", x: cx, y: cy, team: p.team, inkType: p.inkType, amount: 12 });
        break;
      }
      case 12 /* INK_PILE_BUNKER */: {
        this.paintRadius(cx + dir * 68, cy + 20, 128, p.team, p.inkType, dir, p.id);
        this.triggerInkExplosion(cx + dir * 68, cy + 16, p.team, 185, wp.specialKnockback, wp.specialDamage, p.id);
        break;
      }
      case 13 /* FLUID_HOSE */: {
        for (let i = 0; i < 6; i++) {
          const ang = p.aimAngle + (i - 2.5) * 0.08;
          this.projectiles.push({
            id: this.nextProjectileId++,
            ownerId: p.id,
            team: p.team,
            inkType: p.inkType,
            weapon: p.weapon,
            x: cx,
            y: cy,
            vx: Math.cos(ang) * (760 + i * 55),
            vy: Math.sin(ang) * (760 + i * 55),
            radius: 13,
            damage: wp.specialDamage * 0.45,
            knockback: wp.specialKnockback * 0.7,
            life: 1.25,
            maxLife: 1.25,
            gravityScale: 0.6,
            isSpecial: true
          });
        }
        break;
      }
      case 14 /* PAINT_BOOMERANG */: {
        for (const offset of [-0.24, 0.24]) {
          const ang = p.aimAngle + offset;
          this.projectiles.push({
            id: this.nextProjectileId++,
            ownerId: p.id,
            team: p.team,
            inkType: p.inkType,
            weapon: p.weapon,
            x: cx,
            y: cy,
            vx: Math.cos(ang) * 940,
            vy: Math.sin(ang) * 940,
            radius: 14,
            damage: wp.specialDamage,
            knockback: wp.specialKnockback,
            life: 1.9,
            maxLife: 1.9,
            gravityScale: 0.1,
            isSpecial: true,
            returning: false
          });
        }
        break;
      }
      case 15 /* GRAVITY_ANCHOR */: {
        const ax = cx + Math.cos(p.aimAngle) * 260;
        const ay = cy + Math.sin(p.aimAngle) * 200;
        if (this.activeFields.length < 18) {
          this.activeFields.push({
            id: this.nextFieldId++,
            kind: "GRAVITY_LOCK",
            ownerId: p.id,
            team: p.team,
            x: Math.max(80, Math.min(WORLD_WIDTH - 80, ax)),
            y: Math.max(80, Math.min(WORLD_HEIGHT - 80, ay)),
            radius: 215,
            life: 3.2,
            maxLife: 3.2,
            color: "#818CF8"
          });
        }
        this.paintRadius(ax, ay, 96, p.team, p.inkType, dir, p.id);
        this.events.push({ type: "EXPLODE", x: ax, y: ay, team: p.team, inkType: p.inkType, amount: 140 });
        break;
      }
    }
  }
  triggerInkExplosion(x, y, team, radius, knockback, damage, ownerId) {
    this.paintRadius(x, y, radius * 0.72, team, 7 /* EXPLODE */, 0);
    this.events.push({ type: "EXPLODE", x, y, team, inkType: 7 /* EXPLODE */, amount: radius });
    const attacker = ownerId ? this.players.find((pl) => pl.id === ownerId) ?? null : null;
    for (const tgt of this.players) {
      if (tgt.state === 4 /* KO */ || team !== 0 /* NEUTRAL */ && tgt.team === team) continue;
      const dx = tgt.x + tgt.w * 0.5 - x;
      const dy = tgt.y + tgt.h * 0.5 - y;
      const dist = Math.hypot(dx, dy);
      if (dist < radius) {
        const ang = Math.atan2(dy - 24, dx);
        const falloff = 1 - dist / radius * 0.55;
        if (attacker) {
          this.applyHit(attacker, tgt, damage * falloff, knockback * falloff, ang, 7 /* SPECIAL */, true, CT_HEAVY);
        } else {
          tgt.hp = Math.max(0, tgt.hp - damage * falloff);
          this.enterRagdoll(tgt, Math.cos(ang) * knockback * falloff, Math.sin(ang) * knockback * falloff, 0.9);
          if (tgt.hp <= 0) this.triggerKO(null, tgt);
        }
      }
    }
  }
  applyHit(attacker, victim, baseDamage, baseKnockback, angle, kind, forceRagdoll, tagBit) {
    if (victim.invulnTimer > 0 || victim.state === 4 /* KO */) return;
    const isLightBullet = kind === 6 /* SHOOT */ && !forceRagdoll;
    if (isLightBullet && victim.bulletImmunityTimer > 0) return;
    victim.takenComboCount++;
    victim.takenComboTimer = 2;
    const scaling = Math.max(0.28, 1 - (victim.takenComboCount - 1) * 0.18);
    const dmg = Math.max(2, baseDamage * scaling);
    victim.takenComboDamage += dmg;
    const modeCfg = GAME_MODES.find((m) => m.id === this.modeId) ?? GAME_MODES[0];
    const pushScale = 1 + (victim.takenComboCount - 1) * 0.22;
    const kb = baseKnockback * modeCfg.knockbackMult * (1 + (1 - victim.hp / victim.maxHp) * 0.35) * pushScale;
    const ivx = Math.cos(angle) * kb;
    const ivy = Math.sin(angle) * kb - 160;
    victim.hp = Math.max(0, victim.hp - dmg);
    victim.hitFlash = 0.15;
    const shouldBreak = victim.takenComboCount >= 5 || victim.takenComboDamage >= 45 || victim.takenStunTime >= 1.5;
    if (shouldBreak) {
      victim.invulnTimer = 1.45;
      victim.bulletImmunityTimer = 1.45;
      victim.takenComboCount = 0;
      victim.takenComboDamage = 0;
      victim.takenStunTime = 0;
      victim.ink = Math.min(victim.maxInk, victim.ink + 18);
      const escapeDir = victim.x >= attacker.x ? 1 : -1;
      victim.state = 0 /* NORMAL */;
      victim.stateTimer = 0;
      victim.vx = escapeDir * 680;
      victim.vy = -520;
      victim.jumpsLeft = 2;
      this.events.push({
        type: "TECH",
        x: victim.x + victim.w * 0.5,
        y: victim.y + victim.h * 0.2,
        playerId: victim.id,
        team: victim.team,
        text: "COMBO BREAK!"
      });
    } else if (isLightBullet) {
      victim.bulletImmunityTimer = 0.22;
      if (victim.state === 0 /* NORMAL */) {
        victim.vx += Math.cos(angle) * Math.min(260, kb * 0.6);
        victim.vy = Math.min(victim.vy, -80);
      }
    } else if (forceRagdoll || kb >= 620) {
      this.enterRagdoll(victim, ivx, ivy, 0.55 + Math.min(0.85, kb / 1100));
    } else {
      victim.state = 1 /* STAGGER */;
      victim.stateTimer = 0.2;
      victim.vx = ivx;
      victim.vy = ivy;
    }
    attacker.comboCount++;
    attacker.comboDamage += dmg;
    const inkReward = Math.min(18, 4 + attacker.comboCount * 1.5);
    attacker.comboInkGain += inkReward;
    attacker.ink = Math.min(attacker.maxInk, attacker.ink + inkReward);
    attacker.comboTimer = 2.25;
    attacker.comboMult = Number((1 + Math.min(3, (attacker.comboCount - 1) * 0.25)).toFixed(2));
    attacker.comboTags |= tagBit;
    attacker.comboName = this.resolveComboName(attacker.comboTags, attacker.comboCount);
    attacker.lastHitTime = this.time;
    attacker.damageDealt += dmg;
    if (attacker.comboCount > attacker.maxCombo) attacker.maxCombo = attacker.comboCount;
    this.paintRadius(victim.x + victim.w * 0.5, victim.y + victim.h * 0.5, 42, attacker.team, attacker.inkType, Math.sign(ivx));
    this.events.push({
      type: "HIT",
      x: victim.x + victim.w * 0.5,
      y: victim.y + victim.h * 0.35,
      amount: Math.round(dmg),
      power: kb,
      team: attacker.team,
      playerId: attacker.id,
      targetId: victim.id,
      text: shouldBreak ? "BREAK!" : attacker.comboCount >= 2 ? `${attacker.comboCount} HIT \xB7 ${attacker.comboName}` : void 0
    });
    if (victim.hp <= 0) {
      this.triggerKO(attacker, victim);
    }
  }
  resolveComboName(tags, hits) {
    if (tags & CT_RECOIL && tags & CT_AIR) return "RECOIL FLY";
    if (tags & CT_WALL && tags & (CT_HEAVY | CT_FLOOR)) return "PINBALL RUSH";
    if (tags & CT_SLIDE && tags & CT_GRAB) return "INK CRASH";
    if (tags & CT_UP && tags & CT_AIR) return "AIR JUGGLE";
    if (tags & CT_HEAVY && tags & CT_FLOOR) return "GROUND SLAM";
    if (hits >= 6) return "FLUID FRENZY";
    if (hits >= 4) return "SPLASH CHAIN";
    if (hits >= 2) return "INK COMBO";
    return "";
  }
  triggerKO(attacker, victim) {
    victim.state = 4 /* KO */;
    victim.respawnTimer = 2.6;
    victim.deaths++;
    victim.hp = 0;
    victim.takenComboCount = 0;
    this.paintRadius(victim.x + victim.w / 2, victim.y + victim.h / 2, 130, attacker ? attacker.team : victim.team === 1 /* ORANGE */ ? 2 /* BLUE */ : 1 /* ORANGE */, attacker ? attacker.inkType : 0 /* NORMAL */, 0);
    if (attacker) {
      attacker.kos++;
      attacker.comboScore += 250;
      if (attacker.team === 1 /* ORANGE */) this.orangeKos++;
      else if (attacker.team === 2 /* BLUE */) this.blueKos++;
    } else {
      if (victim.team === 1 /* ORANGE */) this.blueKos++;
      else this.orangeKos++;
    }
    this.events.push({
      type: "KO",
      x: victim.x + victim.w / 2,
      y: victim.y + victim.h / 2,
      team: attacker ? attacker.team : 0 /* NEUTRAL */,
      playerId: attacker?.id,
      targetId: victim.id,
      text: `${victim.name} KO`
    });
  }
  respawnPlayer(p) {
    const spawns = p.team === 1 /* ORANGE */ ? this.map.spawns.orange : this.map.spawns.blue;
    const sp = spawns[p.slot % spawns.length];
    p.x = sp.x;
    p.y = sp.y;
    p.vx = 0;
    p.vy = 0;
    p.hp = p.maxHp;
    p.ink = p.maxInk;
    p.state = 0 /* NORMAL */;
    p.invulnTimer = 1.6;
    p.takenComboCount = 0;
    p.ropeActive = false;
    p.ropeTaut = false;
    p.ropeAnchorTargetId = null;
    p.grabTargetId = null;
    p.grabbedById = null;
    p.thrownByAttackerId = null;
    p.surfing = false;
    p.wallBounceComboCount = 0;
    p.ragdollNodes = createRagdollNodes(sp.x + p.w / 2, sp.y + p.h / 2);
  }
  resolvePlayerCollisions() {
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      if (a.state === 4 /* KO */) continue;
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j];
        if (b.state === 4 /* KO */) continue;
        const dx = b.x + b.w / 2 - (a.x + a.w / 2);
        const dy = b.y + b.h / 2 - (a.y + a.h / 2);
        const dist = Math.hypot(dx, dy);
        const minDist = 36;
        if (dist < minDist && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          const push = (minDist - dist) * 0.5;
          a.x -= nx * push;
          b.x += nx * push;
          if (a.state === 2 /* RAGDOLL */ && Math.hypot(a.vx, a.vy) > 650 && b.team !== a.team) {
            this.applyHit(a, b, 10, 650, Math.atan2(ny, nx), 2 /* HEAVY */, true, CT_WALL);
            const thrower = a.thrownByAttackerId ? this.players.find((pl) => pl.id === a.thrownByAttackerId) : void 0;
            if (thrower) this.awardSpecialCombo(thrower, "DOUBLE_COLLISION" /* DOUBLE_COLLISION */, b.x + b.w * 0.5, b.y + b.h * 0.5);
          } else if (b.state === 2 /* RAGDOLL */ && Math.hypot(b.vx, b.vy) > 650 && b.team !== a.team) {
            this.applyHit(b, a, 10, 650, Math.atan2(-ny, -nx), 2 /* HEAVY */, true, CT_WALL);
            const thrower = b.thrownByAttackerId ? this.players.find((pl) => pl.id === b.thrownByAttackerId) : void 0;
            if (thrower) this.awardSpecialCombo(thrower, "DOUBLE_COLLISION" /* DOUBLE_COLLISION */, a.x + a.w * 0.5, a.y + a.h * 0.5);
          } else if (a.ropeActive && Math.hypot(a.vx, a.vy) > ROPE_CONFIG.ramSpeedThreshold && b.team !== a.team && b.invulnTimer <= 0) {
            this.applyHit(a, b, 16, 780, Math.atan2(ny, nx), 2 /* HEAVY */, true, CT_AIR);
            this.awardSpecialCombo(a, "SWING_BREAKER" /* SWING_BREAKER */, b.x + b.w * 0.5, b.y + b.h * 0.5);
          } else if (b.ropeActive && Math.hypot(b.vx, b.vy) > ROPE_CONFIG.ramSpeedThreshold && a.team !== b.team && a.invulnTimer <= 0) {
            this.applyHit(b, a, 16, 780, Math.atan2(-ny, -nx), 2 /* HEAVY */, true, CT_AIR);
            this.awardSpecialCombo(b, "SWING_BREAKER" /* SWING_BREAKER */, a.x + a.w * 0.5, a.y + a.h * 0.5);
          }
        }
      }
    }
  }
  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= dt;
      const owner = this.players.find((pl) => pl.id === proj.ownerId) ?? null;
      if (proj.weapon === 14 /* PAINT_BOOMERANG */ && owner) {
        if (proj.life < proj.maxLife * 0.58) proj.returning = true;
        if (proj.returning) {
          const dx = owner.x + owner.w * 0.5 - proj.x;
          const dy = owner.y + owner.h * 0.45 - proj.y;
          const dist = Math.hypot(dx, dy) || 1;
          proj.vx += dx / dist * 2800 * dt;
          proj.vy += dy / dist * 2800 * dt;
          const sp = Math.hypot(proj.vx, proj.vy);
          if (sp > 1050) {
            proj.vx = proj.vx / sp * 1050;
            proj.vy = proj.vy / sp * 1050;
          }
          if (dist < 32) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      }
      proj.vy += GRAVITY * proj.gravityScale * dt;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      let remove = proj.life <= 0;
      if (!remove) {
        for (const tgt of this.players) {
          if (tgt.state === 4 /* KO */ || tgt.team === proj.team) continue;
          const isHeavyProj = proj.isSpecial || proj.weapon === 6 /* PAINT_CANNON */ || proj.weapon === 12 /* INK_PILE_BUNKER */;
          if (tgt.invulnTimer > 0 || !isHeavyProj && tgt.bulletImmunityTimer > 0) continue;
          if (proj.x + proj.radius > tgt.x && proj.x - proj.radius < tgt.x + tgt.w && proj.y + proj.radius > tgt.y && proj.y - proj.radius < tgt.y + tgt.h) {
            const ang = Math.atan2(proj.vy, proj.vx);
            if (owner) {
              this.applyHit(owner, tgt, proj.damage, proj.knockback, ang, 6 /* SHOOT */, isHeavyProj, CT_LIGHT);
              if (owner.surfing && Math.abs(owner.vx) > SURF_CONFIG.minFlowSpeedPx * 1.4) {
                this.awardSpecialCombo(owner, "SURF_IMPACT" /* SURF_IMPACT */, tgt.x + tgt.w * 0.5, tgt.y + tgt.h * 0.5);
              }
            }
            if (proj.inkType === 7 /* EXPLODE */ || proj.weapon === 6 /* PAINT_CANNON */) {
              this.triggerInkExplosion(proj.x, proj.y, proj.team, 120, proj.knockback * 1.1, proj.damage * 0.6, proj.ownerId);
            }
            if (proj.isAnchor && this.activeFields.length < 18) {
              this.activeFields.push({
                id: this.nextFieldId++,
                kind: "GRAVITY_LOCK",
                ownerId: proj.ownerId,
                team: proj.team,
                x: proj.x,
                y: proj.y,
                radius: 165,
                life: 2.4,
                maxLife: 2.4,
                color: "#818CF8"
              });
            }
            if (proj.weapon !== 14 /* PAINT_BOOMERANG */) {
              remove = true;
            }
            break;
          }
        }
      }
      if (!remove) {
        for (let pi = 0; pi < this.platforms.length; pi++) {
          const plat = this.platforms[pi];
          if (!plat.solid) continue;
          if (proj.x + proj.radius > plat.x && proj.x - proj.radius < plat.x + plat.def.w && proj.y + proj.radius > plat.y && proj.y - proj.radius < plat.y + plat.def.h) {
            const r = proj.isSpecial ? 78 : proj.weapon === 6 /* PAINT_CANNON */ ? 74 : proj.weapon === 13 /* FLUID_HOSE */ ? 58 : proj.weapon === 3 /* ROLLER_DASH */ ? 54 : 46;
            const count = this.paintRadius(proj.x, proj.y, r, proj.team, proj.inkType, Math.sign(proj.vx), proj.ownerId);
            if (owner) owner.paintCount += count;
            if ((proj.bouncesLeft ?? 0) > 0) {
              proj.bouncesLeft = (proj.bouncesLeft ?? 1) - 1;
              const overlapL = proj.x + proj.radius - plat.x;
              const overlapR = plat.x + plat.def.w - (proj.x - proj.radius);
              const overlapT = proj.y + proj.radius - plat.y;
              const overlapB = plat.y + plat.def.h - (proj.y - proj.radius);
              const minX = Math.min(overlapL, overlapR);
              const minY = Math.min(overlapT, overlapB);
              if (minX < minY) proj.vx = -proj.vx * 0.96;
              else proj.vy = -proj.vy * 0.96;
              this.events.push({ type: "BOUNCE", x: proj.x, y: proj.y, power: 600, team: proj.team });
              break;
            }
            if (proj.isAnchor && this.activeFields.length < 18) {
              this.activeFields.push({
                id: this.nextFieldId++,
                kind: "GRAVITY_LOCK",
                ownerId: proj.ownerId,
                team: proj.team,
                x: proj.x,
                y: proj.y,
                radius: 165,
                life: 2.4,
                maxLife: 2.4,
                color: "#818CF8"
              });
            }
            if (proj.weapon === 6 /* PAINT_CANNON */ || proj.isSpecial && proj.weapon === 2 /* BOUNCE_HAMMER */) {
              this.triggerInkExplosion(proj.x, proj.y, proj.team, 130, 740, proj.damage * 0.65, proj.ownerId);
            } else {
              this.events.push({ type: "SPLASH", x: proj.x, y: proj.y, team: proj.team, inkType: proj.inkType, amount: 7 });
            }
            remove = true;
            break;
          }
        }
      }
      if (proj.x < 20 || proj.x > WORLD_WIDTH - 20 || proj.y < 20 || proj.y > WORLD_HEIGHT - 20) {
        if ((proj.bouncesLeft ?? 0) > 0) {
          proj.bouncesLeft = (proj.bouncesLeft ?? 1) - 1;
          if (proj.x < 20 || proj.x > WORLD_WIDTH - 20) proj.vx = -proj.vx;
          if (proj.y < 20 || proj.y > WORLD_HEIGHT - 20) proj.vy = -proj.vy;
        } else {
          remove = true;
        }
      }
      if (remove) {
        this.projectiles.splice(i, 1);
      }
    }
  }
  updateDomination(dt) {
    const domZone = this.map.gimmicks.find((g) => g.kind === "DOMINATION");
    if (!domZone) return;
    let orangeIn = 0;
    let blueIn = 0;
    for (const p of this.players) {
      if (p.state === 4 /* KO */) continue;
      const cx = p.x + p.w * 0.5;
      const cy = p.y + p.h * 0.5;
      if (cx >= domZone.x && cx <= domZone.x + domZone.w && cy >= domZone.y && cy <= domZone.y + domZone.h) {
        if (p.team === 1 /* ORANGE */) orangeIn++;
        else if (p.team === 2 /* BLUE */) blueIn++;
      }
    }
    const diff = orangeIn - blueIn;
    if (diff !== 0) {
      this.domProgress = Math.max(-100, Math.min(100, this.domProgress + diff * 26 * dt));
    }
    if (this.domProgress >= 100) this.domOwner = 1 /* ORANGE */;
    else if (this.domProgress <= -100) this.domOwner = 2 /* BLUE */;
    if (this.domOwner === 1 /* ORANGE */) this.orangeDomPoints += dt * 4.5;
    else if (this.domOwner === 2 /* BLUE */) this.blueDomPoints += dt * 4.5;
    if (this.orangeDomPoints >= 100 || this.blueDomPoints >= 100) {
      this.matchEnded = true;
      this.matchActive = false;
      this.events.push({ type: "MATCH_END", x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
    }
  }
  buildSummary() {
    const turf = this.getTurfRatios();
    let orangeScore = Math.round(turf.orange * 10);
    let blueScore = Math.round(turf.blue * 10);
    if (this.modeId === "COMBO_ARENA" /* COMBO_ARENA */) {
      orangeScore = this.players.filter((p) => p.team === 1 /* ORANGE */).reduce((s, p) => s + p.comboScore, 0);
      blueScore = this.players.filter((p) => p.team === 2 /* BLUE */).reduce((s, p) => s + p.comboScore, 0);
    } else if (this.modeId === "RAGDOLL_MAYHEM" /* RAGDOLL_MAYHEM */) {
      orangeScore = this.orangeKos;
      blueScore = this.blueKos;
    } else if (this.modeId === "INK_DOMINATION" /* INK_DOMINATION */) {
      orangeScore = Math.round(this.orangeDomPoints);
      blueScore = Math.round(this.blueDomPoints);
    }
    const winner = orangeScore > blueScore ? 1 /* ORANGE */ : blueScore > orangeScore ? 2 /* BLUE */ : 0 /* NEUTRAL */;
    const sorted = [...this.players].sort((a, b) => b.damageDealt + b.kos * 140 + b.paintCount * 2 - (a.damageDealt + a.kos * 140 + a.paintCount * 2));
    const mvp = sorted[0];
    return {
      winner,
      mode: this.modeId,
      map: this.mapId,
      orangeTurf: Number(turf.orange.toFixed(1)),
      blueTurf: Number(turf.blue.toFixed(1)),
      orangeScore,
      blueScore,
      orangeKos: this.orangeKos,
      blueKos: this.blueKos,
      mvpId: mvp?.id ?? "",
      mvpName: mvp?.name ?? "-",
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        weapon: p.weapon,
        inkType: p.inkType,
        isBot: p.isBot,
        kos: p.kos,
        deaths: p.deaths,
        maxCombo: p.maxCombo,
        damageDealt: Math.round(p.damageDealt),
        paintCount: p.paintCount,
        comboScore: p.comboScore
      }))
    };
  }
  aabbOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
};

// src/shared/ai.ts
var botMem = /* @__PURE__ */ new Map();
var DIFF_PARAMS = {
  ["EASY" /* EASY */]: { reaction: 0.42, accuracy: 0.35, aggression: 0.38, techChance: 0.12, comboChance: 0.2 },
  ["NORMAL" /* NORMAL */]: { reaction: 0.24, accuracy: 0.62, aggression: 0.62, techChance: 0.42, comboChance: 0.5 },
  ["HARD" /* HARD */]: { reaction: 0.12, accuracy: 0.84, aggression: 0.84, techChance: 0.72, comboChance: 0.78 },
  ["EXPERT" /* EXPERT */]: { reaction: 0.05, accuracy: 0.96, aggression: 0.95, techChance: 0.92, comboChance: 0.94 }
};
function generateBotInput(world, bot, dt) {
  let mem = botMem.get(bot.id);
  if (!mem) {
    mem = {
      seq: 1,
      wanderDir: bot.facing,
      decisionTimer: 0.3,
      jumpTimer: 0.8,
      burstTimer: 0,
      targetX: WORLD_WIDTH * 0.5
    };
    botMem.set(bot.id, mem);
  }
  const cfg = DIFF_PARAMS[bot.difficulty] ?? DIFF_PARAMS["NORMAL" /* NORMAL */];
  mem.decisionTimer -= dt;
  mem.jumpTimer -= dt;
  mem.burstTimer = Math.max(0, mem.burstTimer - dt);
  let buttons = 0;
  let moveX = 0;
  let moveY = 0;
  let aimAngle = bot.facing > 0 ? 0 : Math.PI;
  if (bot.state === 2 /* RAGDOLL */ || bot.state === 1 /* STAGGER */) {
    if (Math.random() < cfg.techChance * dt * 3.5) {
      buttons |= BTN_TECH;
    }
    moveX = bot.x > WORLD_WIDTH * 0.5 ? -0.6 : 0.6;
    return { seq: mem.seq++, timestamp: world.time * 1e3, moveX, moveY, aimAngle, buttons };
  }
  let target = null;
  let bestDist = Infinity;
  for (const pl of world.players) {
    if (pl.team === bot.team || pl.state === 4 /* KO */) continue;
    const d = Math.hypot(pl.x - bot.x, pl.y - bot.y);
    if (d < bestDist) {
      bestDist = d;
      target = pl;
    }
  }
  const domZone = world.map.gimmicks.find((g) => g.kind === "DOMINATION");
  const shouldPaintFloor = world.modeId === "TURF_PHYSICS" /* TURF_PHYSICS */ && Math.sin(world.time * 1.4 + bot.slot) > 0.35 && bot.ink > 25;
  if (mem.decisionTimer <= 0) {
    mem.decisionTimer = cfg.reaction + Math.random() * 0.25;
    if (world.modeId === "INK_DOMINATION" /* INK_DOMINATION */ && domZone && Math.random() < 0.72) {
      mem.targetX = domZone.x + domZone.w * 0.5 + (Math.random() - 0.5) * 200;
    } else if (target) {
      mem.targetX = target.x;
    } else {
      mem.targetX = 240 + Math.random() * (WORLD_WIDTH - 480);
    }
  }
  const dx = target ? target.x - bot.x : mem.targetX - bot.x;
  const dy = target ? target.y - bot.y : 0;
  if (Math.abs(mem.targetX - bot.x) > 48) {
    moveX = Math.sign(mem.targetX - bot.x) * (0.7 + 0.3 * cfg.aggression);
  }
  if (bot.wallContact !== 0 || mem.jumpTimer <= 0 && (dy < -110 || Math.random() < 0.38)) {
    buttons |= BTN_JUMP;
    mem.jumpTimer = 0.55 + Math.random() * 0.7;
  }
  if (bot.ink < 22 && bot.onInkOwner === bot.team) {
    buttons |= BTN_DIVE;
    return { seq: mem.seq++, timestamp: world.time * 1e3, moveX: moveX * 0.6, moveY: 0, aimAngle, buttons };
  }
  const jitter = (1 - cfg.accuracy) * 0.55 * Math.sin(world.time * 5.2 + bot.slot * 2.1);
  if (shouldPaintFloor) {
    aimAngle = (moveX >= 0 ? 0.52 : Math.PI - 0.52) + jitter * 0.5;
    buttons |= BTN_SHOOT;
  } else if (target) {
    aimAngle = Math.atan2(dy - 14, dx) + jitter;
    if (bestDist < 680 && Math.random() < cfg.aggression) {
      buttons |= BTN_SHOOT;
    }
    if (bestDist < 115) {
      if (Math.random() < cfg.comboChance * 0.35) {
        buttons |= BTN_HEAVY;
      } else if (dy < -40) {
        moveY = -0.8;
        buttons |= BTN_LIGHT;
      } else {
        buttons |= BTN_LIGHT;
      }
    }
    if (bestDist < 260 && bot.specialCooldown <= 0 && Math.random() < cfg.comboChance * 0.14) {
      buttons |= BTN_SPECIAL;
    }
    if (bestDist < 180 && bot.dashCooldown <= 0 && Math.random() < cfg.aggression * 0.08) {
      buttons |= BTN_DASH;
      moveX = -Math.sign(dx);
    }
  } else {
    aimAngle = moveX >= 0 ? 0.25 : Math.PI - 0.25;
    buttons |= BTN_SHOOT;
  }
  if (bot.x < 140) moveX = 1;
  if (bot.x > WORLD_WIDTH - 180) moveX = -1;
  return {
    seq: mem.seq++,
    timestamp: world.time * 1e3,
    moveX,
    moveY,
    aimAngle,
    buttons
  };
}

// src/shared/protocol.ts
var MSG_INPUT = 1;
var MSG_SNAPSHOT = 2;
var MSG_INK_DELTA = 3;
var MSG_PING = 4;
var MSG_PONG = 5;
var MSG_GIMMICK_SYNC = 6;
function decodeInputPacket(buf) {
  if (buf.byteLength < 17) return null;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== MSG_INPUT) return null;
  return {
    seq: dv.getUint32(1, true),
    timestamp: dv.getUint32(5, true),
    moveX: dv.getInt16(9, true) / 32767,
    moveY: dv.getInt16(11, true) / 32767,
    aimAngle: dv.getInt16(13, true) / 32767 * Math.PI,
    buttons: dv.getUint16(15, true)
  };
}
function encodeWorldSnapshot(tick, timeLeft, orangeDom, blueDom, domProgress, domOwner, players) {
  let size = 1 + 4 + 2 + 2 + 2 + 1 + 1 + 1;
  for (const p of players) {
    size += 24;
    if (p.ropeActive) size += 6;
    if (p.state === 2 /* RAGDOLL */) {
      size += MAX_RAGDOLL_NODES * 4;
    }
  }
  const buf = new ArrayBuffer(size);
  const dv = new DataView(buf);
  let off = 0;
  dv.setUint8(off, MSG_SNAPSHOT);
  off += 1;
  dv.setUint32(off, tick, true);
  off += 4;
  dv.setUint16(off, Math.max(0, Math.round(timeLeft * 10)), true);
  off += 2;
  dv.setUint16(off, Math.max(0, Math.round(orangeDom * 10)), true);
  off += 2;
  dv.setUint16(off, Math.max(0, Math.round(blueDom * 10)), true);
  off += 2;
  dv.setInt8(off, Math.max(-100, Math.min(100, Math.round(domProgress))));
  off += 1;
  dv.setUint8(off, domOwner);
  off += 1;
  dv.setUint8(off, players.length);
  off += 1;
  for (const p of players) {
    const flags = p.state & 7 | (p.grounded ? 8 : 0) | (p.inkDive ? 16 : 0) | (p.ropeActive ? 32 : 0) | (p.surfing ? 64 : 0) | (p.grabTargetId ? 128 : 0);
    dv.setUint8(off, p.slot);
    off += 1;
    dv.setUint8(off, flags);
    off += 1;
    dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.x * 10))), true);
    off += 2;
    dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.y * 10))), true);
    off += 2;
    dv.setInt16(off, Math.max(-32767, Math.min(32767, Math.round(p.vx * 8))), true);
    off += 2;
    dv.setInt16(off, Math.max(-32767, Math.min(32767, Math.round(p.vy * 8))), true);
    off += 2;
    dv.setInt16(off, Math.round(p.aimAngle / Math.PI * 32767), true);
    off += 2;
    dv.setUint8(off, Math.max(0, Math.min(255, Math.round(p.hp))));
    off += 1;
    dv.setUint8(off, Math.max(0, Math.min(255, Math.round(p.ink))));
    off += 1;
    dv.setUint32(off, p.lastProcessedSeq, true);
    off += 4;
    dv.setUint8(off, Math.min(255, p.comboCount));
    off += 1;
    dv.setUint8(off, Math.min(255, p.kos));
    off += 1;
    dv.setUint16(off, 0, true);
    off += 2;
    if (p.ropeActive) {
      dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.ropeAnchorX * 10))), true);
      off += 2;
      dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.ropeAnchorY * 10))), true);
      off += 2;
      dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.ropeLen * 10))), true);
      off += 2;
    }
    if (p.state === 2 /* RAGDOLL */) {
      for (let i = 0; i < MAX_RAGDOLL_NODES; i++) {
        const n = p.ragdollNodes[i];
        dv.setUint16(off, Math.max(0, Math.min(65535, Math.round((n?.x ?? p.x) * 10))), true);
        off += 2;
        dv.setUint16(off, Math.max(0, Math.min(65535, Math.round((n?.y ?? p.y) * 10))), true);
        off += 2;
      }
    }
  }
  return buf;
}
function encodeGimmickStates(states) {
  const capped = states.length > 64 ? states.slice(0, 64) : states;
  const buf = new ArrayBuffer(2 + capped.length * 5);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_GIMMICK_SYNC);
  dv.setUint8(1, capped.length);
  let off = 2;
  for (let i = 0; i < capped.length; i++) {
    const s = capped[i];
    dv.setUint8(off, i);
    off += 1;
    dv.setInt16(off, Math.max(-32767, Math.min(32767, Math.round(s.angle * 500))), true);
    off += 2;
    dv.setUint8(off, s.broken ? 1 : 0);
    off += 1;
    dv.setUint8(off, Math.max(0, Math.min(255, Math.round(s.compression * 255))));
    off += 1;
  }
  return buf;
}
function encodeInkDeltas(deltas) {
  const capped = deltas.length > 512 ? deltas.slice(0, 512) : deltas;
  const buf = new ArrayBuffer(3 + capped.length * 4);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_INK_DELTA);
  dv.setUint16(1, capped.length, true);
  let off = 3;
  for (const d of capped) {
    dv.setUint16(off, d.id, true);
    const flowBits = d.flowDir < 0 ? 1 : d.flowDir > 0 ? 2 : 0;
    const packed = d.owner & 3 | (d.inkType & 15) << 2 | flowBits << 6;
    dv.setUint8(off + 2, packed);
    dv.setUint8(off + 3, Math.max(0, Math.min(255, Math.round(d.amount * 255))));
    off += 4;
  }
  return buf;
}
function encodePong(clientTimeMs, serverTimeMs) {
  const buf = new ArrayBuffer(9);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_PONG);
  dv.setUint32(1, Math.floor(clientTimeMs) >>> 0, true);
  dv.setUint32(5, Math.floor(serverTimeMs) >>> 0, true);
  return buf;
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
var MAX_BUFFER_BYTES = 64 * 1024;
var RECONNECT_GRACE_MS = 3e4;
var GameRoom = class {
  constructor(code, hostId) {
    this.phase = "LOBBY";
    this.config = {
      mode: "TURF_PHYSICS" /* TURF_PHYSICS */,
      map: "PAINT_FACTORY" /* PAINT_FACTORY */,
      botDifficulty: "NORMAL" /* NORMAL */,
      botCount: 2
    };
    this.clients = /* @__PURE__ */ new Map();
    this.memberMeta = /* @__PURE__ */ new Map();
    this.lastBroadcastAt = 0;
    this.accumulator = 0;
    this.lastTickAt = Date.now();
    this.nextSlot = 0;
    this.code = code;
    this.hostId = hostId;
    this.world = new PaintPhysicsWorld(this.config.map, this.config.mode);
  }
  addClient(client) {
    this.clients.set(client.id, client);
    client.roomCode = this.code;
    client.disconnectedAt = null;
    if (!this.memberMeta.has(client.id)) {
      const slot = this.nextSlot++;
      const team = slot % 2 === 0 ? 1 /* ORANGE */ : 2 /* BLUE */;
      this.memberMeta.set(client.id, {
        slot,
        name: client.name,
        team,
        weapon: 0 /* PAINT_PISTOL */,
        inkType: 0 /* NORMAL */,
        ready: false
      });
    }
    this.broadcastLobby();
    if (this.phase === "PLAYING" && client.ws && client.ws.readyState === WebSocket.OPEN) {
      this.sendJson(client.ws, {
        type: "MATCH_START",
        config: this.config,
        members: this.getLobbyMembers(),
        countdown: this.world.countdown
      });
      const fullInk = this.world.cells.filter((c) => c.owner !== 0 /* NEUTRAL */).map((c) => ({ id: c.id, owner: c.owner, amount: c.amount, inkType: c.inkType, flowDir: c.flowDir }));
      if (fullInk.length > 0) {
        client.ws.send(encodeInkDeltas(fullInk));
      }
      if (this.world.gimmickStates.length > 0) {
        client.ws.send(encodeGimmickStates(this.world.gimmickStates));
      }
    }
  }
  removeClientHard(clientId) {
    this.clients.delete(clientId);
    this.memberMeta.delete(clientId);
    if (this.hostId === clientId) {
      const next = this.clients.keys().next().value;
      if (next) this.hostId = next;
    }
    this.broadcastLobby();
  }
  getLobbyMembers() {
    const out = [];
    for (const [id, meta] of this.memberMeta.entries()) {
      const c = this.clients.get(id);
      out.push({
        id,
        slot: meta.slot,
        name: meta.name,
        team: meta.team,
        weapon: meta.weapon,
        inkType: meta.inkType,
        isBot: false,
        difficulty: this.config.botDifficulty,
        ready: meta.ready,
        connected: Boolean(c && c.ws && c.ws.readyState === WebSocket.OPEN),
        ping: c?.lastPingMs ?? 0
      });
    }
    let botIdx = 1;
    for (let i = 0; i < this.config.botCount && out.length < 4; i++) {
      const orangeCount = out.filter((m) => m.team === 1 /* ORANGE */).length;
      const blueCount = out.filter((m) => m.team === 2 /* BLUE */).length;
      const team = orangeCount <= blueCount ? 1 /* ORANGE */ : 2 /* BLUE */;
      out.push({
        id: `bot_${i}`,
        slot: 10 + i,
        name: `CPU-${botIdx++}`,
        team,
        weapon: (i * 2 + 1) % 16,
        inkType: (i * 3 + 1) % 13,
        isBot: true,
        difficulty: this.config.botDifficulty,
        ready: true,
        connected: true,
        ping: 0
      });
    }
    return out;
  }
  startMatch() {
    this.phase = "PLAYING";
    this.world.resetWorld(this.config.map, this.config.mode);
    this.world.countdown = 3;
    this.world.players = [];
    const members = this.getLobbyMembers();
    members.forEach((m, idx) => {
      const spawns = m.team === 1 /* ORANGE */ ? this.world.map.spawns.orange : this.world.map.spawns.blue;
      const sp = spawns[idx % spawns.length];
      this.world.players.push(
        createPlayerSim(m.id, m.slot, m.name, m.team, m.weapon, m.inkType, m.isBot, m.difficulty, sp.x, sp.y)
      );
    });
    this.broadcastJson({
      type: "MATCH_START",
      config: this.config,
      members,
      countdown: this.world.countdown
    });
  }
  tick(nowMs) {
    for (const [id, c] of this.clients.entries()) {
      if (c.disconnectedAt && nowMs - c.disconnectedAt > RECONNECT_GRACE_MS) {
        this.removeClientHard(id);
      }
    }
    if (this.phase !== "PLAYING") return;
    const dtSec = Math.min(0.05, Math.max(0, (nowMs - this.lastTickAt) / 1e3));
    this.lastTickAt = nowMs;
    this.accumulator += dtSec;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 4) {
      const inputs = /* @__PURE__ */ new Map();
      for (const p of this.world.players) {
        if (p.isBot) {
          inputs.set(p.id, generateBotInput(this.world, p, FIXED_DT));
        } else {
          const client = this.clients.get(p.id);
          if (client?.latestInput) {
            inputs.set(p.id, client.latestInput);
          }
        }
      }
      this.world.step(inputs, FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }
    if (this.world.events.length > 0) {
      const events = this.world.events.splice(0, this.world.events.length);
      this.broadcastJson({ type: "EVENTS", events });
    }
    if (this.world.matchEnded) {
      this.phase = "RESULTS";
      this.broadcastJson({ type: "MATCH_END", summary: this.world.buildSummary() });
      return;
    }
    if (nowMs - this.lastBroadcastAt >= SNAPSHOT_INTERVAL_MS) {
      this.lastBroadcastAt = nowMs;
      const turf = this.world.getTurfRatios();
      const snap = encodeWorldSnapshot(
        this.world.tick,
        this.world.timeLeft,
        this.world.orangeDomPoints,
        this.world.blueDomPoints,
        this.world.domProgress,
        this.world.domOwner,
        this.world.players
      );
      const dirty = this.world.flushDirtyCells();
      const inkBuf = dirty.length > 0 ? encodeInkDeltas(dirty) : null;
      const gimmickBuf = this.world.gimmickStates.length > 0 && this.world.tick % 3 === 0 ? encodeGimmickStates(this.world.gimmickStates) : null;
      for (const c of this.clients.values()) {
        if (!c.ws || c.ws.readyState !== WebSocket.OPEN) continue;
        if (c.ws.bufferedAmount <= MAX_BUFFER_BYTES) {
          c.ws.send(snap);
        }
        if (inkBuf && c.ws.bufferedAmount <= MAX_BUFFER_BYTES * 2) {
          c.ws.send(inkBuf);
        }
        if (gimmickBuf && c.ws.bufferedAmount <= MAX_BUFFER_BYTES * 2) {
          c.ws.send(gimmickBuf);
        }
      }
      void turf;
    }
  }
  broadcastLobby() {
    this.broadcastJson({
      type: "LOBBY_STATE",
      code: this.code,
      hostId: this.hostId,
      phase: this.phase,
      config: this.config,
      members: this.getLobbyMembers()
    });
  }
  broadcastJson(payload) {
    const str = JSON.stringify(payload);
    for (const c of this.clients.values()) {
      if (c.ws && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(str);
      }
    }
  }
  sendJson(ws, payload) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }
};
var rooms = /* @__PURE__ */ new Map();
var clientsByToken = /* @__PURE__ */ new Map();
function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
function makeId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
async function bootstrap() {
  const app = express();
  app.use(express.json());
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "PAINT PHYSICS v1.1 PHYSICS UNLEASHED",
      rooms: rooms.size,
      clients: clientsByToken.size,
      uptime: Math.round(process.uptime())
    });
  });
  app.get("/api/rooms", (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      code: r.code,
      phase: r.phase,
      players: r.clients.size,
      mode: r.config.mode,
      map: r.config.map
    }));
    res.json({ rooms: list });
  });
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws) => {
    let client = null;
    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        if (!client || !client.roomCode) return;
        const rawBuf = data instanceof Buffer ? new Uint8Array(data).buffer : data instanceof ArrayBuffer ? data : new Uint8Array(Buffer.concat(data)).buffer;
        if (rawBuf.byteLength < 1) return;
        const msgType = new DataView(rawBuf).getUint8(0);
        if (msgType === MSG_PING && rawBuf.byteLength >= 5) {
          const clientTime = new DataView(rawBuf).getUint32(1, true);
          ws.send(encodePong(clientTime, Date.now()));
          return;
        }
        if (msgType === MSG_INPUT) {
          const pkt = decodeInputPacket(rawBuf);
          if (!pkt) return;
          if (pkt.seq <= client.inputSeqSeen) return;
          client.inputSeqSeen = pkt.seq;
          client.lastInputAt = Date.now();
          client.latestInput = {
            seq: pkt.seq,
            timestamp: pkt.timestamp,
            moveX: Math.max(-1, Math.min(1, Number.isFinite(pkt.moveX) ? pkt.moveX : 0)),
            moveY: Math.max(-1, Math.min(1, Number.isFinite(pkt.moveY) ? pkt.moveY : 0)),
            aimAngle: Number.isFinite(pkt.aimAngle) ? pkt.aimAngle : 0,
            buttons: pkt.buttons & 65535
          };
        }
        return;
      }
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      const type = String(msg.type || "");
      if (type === "HELLO") {
        const token = typeof msg.token === "string" && msg.token.length >= 6 ? msg.token : makeId("tk");
        const name = typeof msg.name === "string" && msg.name.trim() ? msg.name.trim().slice(0, 16) : `PLAYER`;
        const existing = clientsByToken.get(token);
        if (existing) {
          existing.ws = ws;
          existing.name = name;
          existing.disconnectedAt = null;
          client = existing;
          ws.send(JSON.stringify({ type: "WELCOME", id: client.id, token: client.token, reconnected: Boolean(client.roomCode) }));
          if (client.roomCode) {
            const room2 = rooms.get(client.roomCode);
            if (room2) room2.addClient(client);
          }
        } else {
          client = {
            id: makeId("p"),
            token,
            name,
            ws,
            roomCode: null,
            disconnectedAt: null,
            lastPingMs: 0,
            lastInputAt: Date.now(),
            latestInput: null,
            inputSeqSeen: 0
          };
          clientsByToken.set(token, client);
          ws.send(JSON.stringify({ type: "WELCOME", id: client.id, token: client.token, reconnected: false }));
        }
        return;
      }
      if (!client) return;
      if (type === "CREATE_ROOM") {
        const code = makeCode();
        const room2 = new GameRoom(code, client.id);
        rooms.set(code, room2);
        room2.addClient(client);
        return;
      }
      if (type === "JOIN_ROOM") {
        const code = String(msg.code || "").toUpperCase().trim();
        const room2 = rooms.get(code);
        if (!room2) {
          ws.send(JSON.stringify({ type: "ERROR", message: `\u30EB\u30FC\u30E0 ${code} \u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093` }));
          return;
        }
        room2.addClient(client);
        return;
      }
      if (type === "QUICK_MATCH") {
        let target;
        for (const r of rooms.values()) {
          if (r.phase === "LOBBY" && r.clients.size < 4) {
            target = r;
            break;
          }
        }
        if (!target) {
          const code = makeCode();
          target = new GameRoom(code, client.id);
          rooms.set(code, target);
        }
        target.addClient(client);
        return;
      }
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room) return;
      if (type === "LEAVE_ROOM") {
        room.removeClientHard(client.id);
        client.roomCode = null;
        if (room.clients.size === 0) rooms.delete(room.code);
        return;
      }
      if (type === "UPDATE_MEMBER") {
        const meta = room.memberMeta.get(client.id);
        if (!meta) return;
        if (typeof msg.name === "string") meta.name = msg.name.trim().slice(0, 16) || meta.name;
        if (msg.team === 1 /* ORANGE */ || msg.team === 2 /* BLUE */) meta.team = msg.team;
        if (typeof msg.weapon === "number" && msg.weapon >= 0 && msg.weapon <= 15) meta.weapon = msg.weapon;
        if (typeof msg.inkType === "number" && msg.inkType >= 0 && msg.inkType <= 12) meta.inkType = msg.inkType;
        if (typeof msg.ready === "boolean") meta.ready = msg.ready;
        room.broadcastLobby();
        return;
      }
      if (type === "UPDATE_CONFIG" && room.hostId === client.id) {
        const cfg = msg.config;
        if (cfg) {
          if (cfg.mode) room.config.mode = cfg.mode;
          if (cfg.map) room.config.map = cfg.map;
          if (cfg.botDifficulty) room.config.botDifficulty = cfg.botDifficulty;
          if (typeof cfg.botCount === "number") room.config.botCount = Math.max(0, Math.min(3, cfg.botCount));
          room.broadcastLobby();
        }
        return;
      }
      if (type === "START_MATCH" && room.hostId === client.id) {
        room.startMatch();
        return;
      }
      if (type === "RETURN_LOBBY" && room.hostId === client.id) {
        room.phase = "LOBBY";
        room.broadcastLobby();
        return;
      }
      if (type === "REPORT_PING" && typeof msg.ping === "number") {
        client.lastPingMs = Math.max(0, Math.min(999, Math.round(msg.ping)));
        return;
      }
    });
    ws.on("close", () => {
      if (!client) return;
      client.ws = null;
      client.disconnectedAt = Date.now();
      if (client.roomCode) {
        const r = rooms.get(client.roomCode);
        if (r) r.broadcastLobby();
      }
    });
  });
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      room.tick(now);
      if (room.clients.size === 0) {
        rooms.delete(code);
      }
    }
  }, 1e3 / 60);
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    const altDist = path.resolve(process.cwd(), "dist");
    const serveDir = fs.existsSync(distPath) ? distPath : altDist;
    app.use(express.static(serveDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(serveDir, "index.html"));
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[PAINT PHYSICS] Server listening on http://0.0.0.0:${PORT} (${IS_PROD ? "prod" : "dev"})`);
  });
}
bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
