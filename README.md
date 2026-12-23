# BLACKBOARD BATTLE（黒板バトル）

学校の黒板を舞台にした2Dオンライン対戦アクションゲームです。  
**チョークで戦い、地形を描き、黒板消しで相手の戦術を破壊せよ。**

## 主な機能

- **エンジン**: TypeScript + Phaser 3 + Matter.js統合
- **オンライン通信**: Node.js + Express + Socket.IO（サーバー権威方式）
- **自由描画システム**: 自由線・防御壁・トゲ・バネ・一方通行床（RDP単純化、チョーク消費・回復、禁止領域チェック付き）
- **全12武器**: チョークソード、定規ブレード、チョークスリング、ジャイアントイレーサー、チョークランチャー、コンパス、分度器、黒板消しハンマー、赤チョークワンド、青チョークボウ、マーカーガン、ノートブック
- **全6属性**: 白(リペア)、赤(バーニング)、青(フリーズ)、緑(リカバリー)、黄(スパーク)、紫(グラビティ)
- **4対戦モード**: FREE FOR ALL / TEAM BATTLE / CHALK DOMINATION / LAST DRAWING
- **4マップ**: CLASSIC BOARD / FLOATING LESSON / GEOMETRY CHAOS / BROKEN BOARD
- **CPU AI & カジュアルランダムイベント**: 先生の巡回、チョーク不足、落書き暴走、粉塵嵐、数学の時間、黒板反転
- **PC / iPad / スマートフォン対応**: キーボード＋マウス、仮想ジョイスティック＋タッチボタン、`touch-action: none` による拡大・スクロール防止

## ローカル起動

```bash
npm install
npm run dev
```

ブラウザで `http://localhost:3000` を開きます。

## 本番ビルド

```bash
npm run build
npm start
```

## GitHub → Render 公開手順

1. このリポジトリを **GitHub** にプッシュします。
2. **Render** ダッシュボードで **New → Blueprint**（または **Web Service**）を選び、GitHub リポジトリを接続します。
3. Blueprint の場合は同梱の `render.yaml` が自動認識されます。手動設定の場合は以下を入力してください：
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
   - **Environment Variable**: `NODE_ENV=production`
4. デプロイ完了後、発行された URL で PC・iPad・スマホからオンライン対戦が遊べます。
