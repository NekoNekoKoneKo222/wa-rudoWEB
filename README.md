# AI GENESIS v7.1 — v4.0 Civilization Rebuild
v1〜v4の基礎を強化し、旧v5〜v7の簡易機能（迷宮・宇宙・発明）も残したブラウザシミュレーター。
- 160×100タイル（従来64×40の6.25倍の面積）、シード付き地形、ズーム・ドラッグ・追跡
- 変異・分岐・環境適応、微生物から人類。人類は最終段階の分岐でのみ誕生。
- 住民の年齢・健康・飢え・職業・目的地・技能・出生と死亡、建物は資源消費と建設進捗が必要。
- 国家・移住・外交、工業生産チェーン、電力、需要供給価格、企業・貿易・帳簿。
- requestAnimationFrameで位置補間。高速モードは複数周期をまとめるため動きが飛ぶ場合あり。
- 旧版セーブは localStorage の別キーに保存されたまま。新しい地図との互換性はない。
- 外部生成AIは未接続。自律ルールAIのみ。Gemini APIの利用条件は https://ai.google.dev/gemini-api/terms を参照。
## 起動
Node.js 22以上、npm install、npm start。Render: Free / Node / main / npm install / npm start。/health で応答確認。
セーブは端末ごと、ページを閉じると停止。画像や外部アセットなし。
