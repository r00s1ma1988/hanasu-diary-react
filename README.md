# はなす日記（React + Vite + Tailwind サンプル）

AI との会話で 1 日を振り返るサンプルです。**Google AI Studio（Gemini API）** のキーで利用できます。

## 表示のしかた

```bash
cd hanasu-diary-react
npm install   # 初回のみ
cp .env.example .env
# .env を開き、VITE_GEMINI_API_KEY= の後に AI Studio で発行したキーを貼る（任意・空ならモック動作）
npm run dev
```

ブラウザで **http://localhost:5173/** を開いてください。

## Google AI Studio（Gemini）について

- **利用可否**: はい。本アプリは Gemini API を呼び出す形になっています。
- **キーの発行**: [Google AI Studio](https://aistudio.google.com/apikey) から API キーを作成します。
- **無料枠**: Google の無料ティアの範囲内で利用できます（上限は AI Studio の Rate limits で確認）。
- **注意**: **`.env` は Git に含めないでください**（`.gitignore` に入っています）。GitHub にキーを push しないよう注意してください。

## ドキュメント

- `docs/はなす日記_AIバックエンド実装ガイド.md` … 本番で API 代を自分が払う構成にするときの注意点・手順（高校生向けの説明付き）

## 補足

- ホームの **＋** ボタンは、大きなボタンと同じく **AI との会話で振り返り** を始めます。
- **API キー未設定**のときはモック応答で動作します。
- 使用モデルは `src/App.jsx` 内の URL（プレビュー系モデル名）です。公式の推奨モデル名は変わることがあるため、必要に応じて差し替えてください。
