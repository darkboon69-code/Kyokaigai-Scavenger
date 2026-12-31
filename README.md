# Kyokaigai-Scavenger

『境界外スカベンジャー（仮）』— スマホ横画面・単一HTMLの探索型アクションRPG。現在はP0（操作テスト版）。

- [01 企画書](docs/01_PROPOSAL.md)
- [02 設計書](docs/02_ARCHITECTURE_DESIGN.md)
- [03 開発計画書](docs/03_DEVELOPMENT_PLAN.md)
- [04 ジェミニへの素材注文書](docs/04_GEMINI_ASSET_ORDER.md)
- [Geminiに貼る指示文（B0〜B5）](docs/gemini/B0.md)

## 開発

Node.js 22以上。

```sh
npm ci
npm run dev      # 開発用サーバー
npm run assets   # assets-raw/ からゲーム用の画像を作る
npm run build    # dist/index.html（1ファイル）を作る
npm run verify   # 型・静的検査・単体試験・ビルド・通し試験
```
