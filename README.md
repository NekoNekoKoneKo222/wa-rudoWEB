# VERSION WAR — バージョン戦争

WebGL 3D見下ろしアクション。8ファイター × 6バージョン、初回無料抽選、ゲーム内コイン、CPU対戦、2〜10人ルーム、5分KO戦、パッチノート。Three.jsによるオリジナル手続き型モデル・テクスチャ・材質・ライティング・影。外部画像・CDN不要。

## 起動
```sh
npm install
npm test
npm start
```
http://localhost:3035

## Render
Node Web Service / Build: npm install / Start: npm start / Health: /health。PORTは自動。EnvironmentにSESSION_SECRET（長いランダムな秘密文字列）を設定すると再起動後も署名済みプロフィールを復元可能。ブラウザ保存トークンによる簡易プロフィールであり、本格アカウントDBではない。試合中の再接続・別端末同期は未対応。

## 操作
PC: WASD/矢印、マウス照準、クリックまたはSPACEで射撃、Eで必殺技。iPad/スマホ: 左右スティック、SUPER。

## v1.0の範囲
バージョン別HP/攻撃力/弾数/装填/貫通・特殊必殺技。通常6バージョン。隠しバージョン、チーム戦、トレード、商用水準のアート検証は今後の課題。旧文明シミュレーションは backup-civilization-before-version-war ブランチに保存。
