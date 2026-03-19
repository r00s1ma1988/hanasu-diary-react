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

## データの保存について

- **記録一覧・詳細**は **ブラウザの localStorage**（キー: `hanasu-diary-history-v1`）に保存されます。  
- 同じPC・同じブラウザなら、**ページを更新しても消えません**。  
- **別のブラウザ・シークレット・別PC**では共有されません。  
- ホーム下部の「保存データをすべて消去」で localStorage を空にできます。  
- 詳細画面から **1件ずつ削除** もできます。

## 数日かけた検証（おすすめの使い方）

1. `.env` に `VITE_GEMINI_API_KEY` を入れる  
2. `npm run dev` で毎日試す（**保存した記録はリロード後も残ります**）  
3. 本番に近い動作確認だけしたい場合: `npm run build` のあと `npm run preview`  

**注意（公開 URL に載せる前に）**  
`VITE_` 付きのキーは **ビルド結果に含まれる**ため、インターネットに公開するとキーが見える可能性があります。**自分の PC での数日検証**には問題ありませんが、不特定多数に配る前はバックエンド経由に切り替えるのが安全です（`docs/はなす日記_AIバックエンド実装ガイド.md` 参照）。

## 補足

- ホームの **＋** ボタンは、大きなボタンと同じく **AI との会話で振り返り** を始めます。
- **API キー未設定**のときはモック応答で動作します。
- 使用モデルは `src/App.jsx` の `GEMINI_MODEL`（既定: `gemini-2.5-flash`）です。エラー時は [公式モデル一覧](https://ai.google.dev/gemini-api/docs/models) で名前を確認してください。
