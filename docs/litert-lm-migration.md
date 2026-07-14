# LiteRT-LM 移行ガイド

このプロジェクトは、既存の表示UIと分析結果の仕様を維持したまま、Chrome Built-in AI依存を `@litert-lm/core` と Gemma 4 E2B Webモデルへ移行しています。

## 採用した実装

- ランタイム: `@litert-lm/core@0.14.0`
- モデル: `gemma-4-E2B-it-web.litertlm`
- 実行: WebGPU
- ページデータ: 拡張機能内で処理
- content scriptの推論要求: service worker経由でoffscreen extension pageへ委譲
- LiteRT-LM Wasm: npmからビルド時にローカル配布
- Gemmaモデル: 初回分析時に公式モデルURLから取得

モデルファイルは約2GB規模のため、Gitや拡張機能リポジトリへ同梱していません。WebGPU対応、十分なGPUメモリ、初回のモデル取得時間が必要です。モデル取得に失敗した場合やWebGPUが利用できない場合は、既存のローカル限定分析へ切り替えます。

## 実装手順

1. 依存関係をインストールする

   ```bash
   pnpm install
   ```

2. LiteRT-LMのWasmを公開ディレクトリへコピーする

   ```bash
   pnpm prepare:litert
   ```

   この処理は `node_modules/@litert-lm/core/wasm/` の実行ファイルを `public/wasm/litert-lm/` へ配置します。Wasmは拡張機能へローカル同梱し、実行コードを外部URLから読み込みません。

3. 開発または本番ビルドを実行する

   ```bash
   pnpm dev
   pnpm build
   ```

   `pnpm build` はWasmコピーを自動実行します。

4. Chromeで拡張機能を読み込む

   `chrome://extensions` でデベロッパーモードを有効にし、`dist` をパッケージ化されていない拡張機能として読み込みます。

5. 初回分析を実行する

   初期化時はWebGPUの有無だけを確認します。分析を開始するとモデルの取得、LiteRT-LM初期化、チャンク分析、結果集約の順に進みます。

## 実装の流れ

```text
既存UI
  -> use-copilot-store
  -> 既存のチャンク抽出・JSON検証
  -> LiteRT-LMアダプター
  -> Gemma 4 E2B / WebGPU
  -> JSON応答
  -> 既存UI
```

LiteRT-LMアダプターはWasmの初期化、モデルURL、ストリーミング応答の結合だけを担当します。ページ分析のプロンプト、JSON候補抽出、Zod検証、修復リトライ、ローカル限定フォールバックは分析層に残しています。

content scriptはWebページoriginで動作するため、モデル取得とWebGPU推論はoffscreen extension pageへ委譲します。これにより、ページoriginのCORS制約やページ側のCSPを推論経路へ持ち込みません。side panelでは同じアダプターがextension origin上で直接実行します。

## プライバシーと失敗時の挙動

- ページ本文や選択範囲はLiteRT-LMの推論用に端末内で処理します
- 外部へ取得するのはモデルファイルです
- WebGPUがない場合はモデルを取得せず、ローカル限定モードを使います
- モデル取得や推論が失敗した場合も、ページ本文を別のAI APIへ送らず、ローカル限定モードへ切り替えます

## モデルの保存場所と削除タイミング

現在の実装では、Gemmaモデルを `dist`、リポジトリ、`chrome.storage`、IndexedDBへ保存しません。

`Engine.create()` がHugging FaceのモデルURLを `fetch()` し、LiteRT-LMのWebAssemblyメモリおよびWebGPU実行用のリソースへ読み込みます。モデルは実行中の拡張機能プロセス内に保持されます。分析ごとに削除しているのは会話オブジェクトであり、約2GBのモデル本体は次の分析で再利用するため、エンジンが生きている間は保持します。

ブラウザのHTTPキャッシュに取得済みレスポンスが残る可能性はありますが、これはアプリが管理する永続キャッシュではありません。保存場所、保持期間、容量整理のタイミングはChromeのキャッシュ管理に依存し、再利用は保証していません。

モデル本体がメモリから解放される主なタイミングは次のとおりです。

- Chromeを終了する
- 拡張機能を再読み込み、更新、または無効化する
- 拡張機能のside panelやoffscreen実行コンテキストが破棄される
- LiteRT-LMの `Engine.delete()` を呼び出す

現在の拡張機能は、モデルを再利用するためエンジンをシングルトンとして保持しており、通常の分析完了時には `Engine.delete()` を呼び出しません。したがって、実行コンテキストが生きている間はモデルを保持します。実行コンテキストが終了した後、HTTPキャッシュが残っていれば再取得が短縮される可能性はありますが、ネットワーク再取得が必要になる場合もあります。

完全オフラインで確実に利用する場合は、次のいずれかを別途実装します。

1. モデルファイルを拡張機能へ同梱する
2. IndexedDBやOPFSなどへモデルを明示的に保存し、次回は保存済みBlobやReadableStreamを `Engine.create()` へ渡す
3. 2GB級モデルではなく、より小さいモデルを採用する

モデル同梱や永続キャッシュを採用すると、拡張機能の配布サイズ、初回インストール時間、ストレージ使用量、モデル更新処理が増えるため、現在はHugging Faceからの初回取得方式を採用しています。

## 代替案A: `@litertjs/core` + 自前LLM実行基盤

### 何を組み合わせるか

`@litertjs/core` は `.tflite` モデルをブラウザで実行する推論ランタイムです。これに自前のLLM実行基盤を組み合わせる場合、アプリ側で次を実装します。

```text
Tokenizer
  -> prompt template
  -> token ids
  -> LiteRT.js model.run()
  -> logits / next-token sampling
  -> KV cache
  -> stop token / max tokens
  -> streamed text
```

### 対応手順

1. Gemmaなどの元モデルを、ブラウザ対応の固定形状・対応データ型の `.tflite` へ変換する
2. tokenizerと語彙ファイルを配布する
3. `@litertjs/core` のWasm/WebGPU初期化とモデルコンパイルを実装する
4. tokenizer、プロンプトテンプレート、デコードループ、KVキャッシュを実装する
5. ストリーミング、キャンセル、メモリ解放、量子化を追加する
6. JSON制約、壊れたJSONの修復、エラー時のフォールバックを分析層へ接続する
7. Model Testerと対象Chromeで演算子・形状・メモリを検証する

### 向いているケース

低レベルな実行制御、独自モデル、独自サンプリング、複数の推論バックエンドを細かく制御したい場合に向いています。一方、LLMとして必要な周辺機能を自前で保守するため、今回の移行では採用していません。

## 代替案B: 複数の小型モデル + ローカルルール

### 構成例

```text
ページ抽出
  -> ルールでURL・言語・長さを判定
  -> 小型モデルを用途別に選択
       ├─ 重要文分類
       ├─ エンティティ抽出
       └─ 短文要約
  -> ルールでスコアと表示順を統合
  -> 既存UI
```

### 対応手順

1. 必要な機能を分類、抽出、要約、優先度付けに分解する
2. 各タスクに小型 `.tflite` モデルまたは決定的ルールを割り当てる
3. URL、言語、入力長、信頼度に基づくルーターを作る
4. 複数モデルの出力を共通スキーマへ変換する
5. 競合時の優先順位、信頼度の閾値、欠損時のフォールバックを定義する
6. オフライン精度、レイテンシ、メモリ使用量をタスク単位で評価する

この方式は小さい端末、予測可能な出力、完全オフラインを重視する場合に向いています。モデル数が増えるほど配布物、初期化、評価、結果統合が複雑になるため、現在は将来の軽量モード候補として整理しています。

## 関連資料

- [LiteRT-LM for Web](https://developers.google.com/edge/litert-lm/js)
- [Gemma 4 E2B LiteRT-LM model](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm)
- [LiteRT.js getting started](https://developers.google.com/edge/litert/web/get_started)
- [LiteRT.js overview](https://developers.googleblog.com/en/litertjs-googles-high-performance-web-ai-inference/)
