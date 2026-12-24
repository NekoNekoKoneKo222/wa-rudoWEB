# DIMENSION GUNNERS — v1.0 DIMENSION BREAK

2D横スクロール銃撃戦と3D次元切替アクション（DIMENSION SHIFT）を組み合わせた、最大8人対戦のWebシューターです。

## GitHub → Render 公開手順

1. AI Studioの **GitHub** ボタンからリポジトリを作成・プッシュします。
2. [Render](https://render.com/) で **New + → Blueprint** を選び、プッシュしたGitHubリポジトリを指定します（同梱の `render.yaml` が自動読込されます）。
3. 手動作成（**New + → Web Service**）の場合は以下を設定してください。
   - **Runtime**: `Node`
   - **Build Command**: `npm install --include=dev && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/healthz`
   - **Environment Variables**: `NODE_ENV=production`（`PORT` はRenderが自動設定します）

## ローカル実行

```bash
npm install
npm run dev
```

本番ビルド確認：

```bash
npm run build
npm start
```

## 操作方法

- **PC**: `A/D` 移動 / `W` ジャンプ（二段・壁ジャンプ） / `S` しゃがみ・スライディング / `Space` ダッシュ / `Shift` 次元切替（2D↔3D） / `Q・C` 極薄化（3D中） / `E` 武器強奪・拾い / `F` 武器投げ / `R` リロード / `V・右クリック` パリィ / マウス左 射撃
- **iPad / タッチ**: 左スティック移動（2D上フリックでジャンプ） / 右スティック360°照準＋自動射撃（ON/OFF切替可） / `3D SHIFT`・`JUMP`・`射撃(CHARGE)`・`奪う/拾う`・`投げる`・`リロード`・`パリィ`・`DASH`・`極薄`
