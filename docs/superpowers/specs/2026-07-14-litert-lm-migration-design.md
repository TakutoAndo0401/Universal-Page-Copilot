# LiteRT-LM 移行設計

日付: 2026-07-14
対象: Universal Page Copilot

## 目的

既存の Chrome Built-in AI / Gemini Nano 依存を、`@litert-lm/core` と Gemma 4 E2B Webモデルによるオンデバイス推論へ置き換える。サイドパネル、ページ上オーバーレイ、進捗表示、構造化された分析結果、限定モードのローカルフォールバックなど、既存UIと外部仕様は維持する。

## 採用構成

```text
content script / side panel
        |
        v
  LiteRT-LM adapter
        |
        +-- side panel: direct extension-origin execution
        |
        +-- content script: runtime message
              |
              v
          service worker
              |
              v
          offscreen extension page
              |
              +-- local LiteRT-LM WASM
              +-- Gemma 4 E2B Web model (first-run download)
        |
        v
  structured JSON analysis
        |
        v
  existing Zod validation / UI / local fallback
```

- ランタイム: `@litert-lm/core@0.14.0`
- モデル: `gemma-4-E2B-it-web.litertlm`
- 実行バックエンド: WebGPU
- 実行場所: side panelまたはoffscreen extension page。content scriptからはruntime messageで委譲
- Wasm: npmパッケージからビルド時に `public/wasm/litert-lm/` へコピー
- モデル: 約2GB規模のためGit・拡張機能パッケージへ同梱せず、公式URLから初回取得

LiteRT-LMはテキスト入出力の会話APIを提供するため、既存のチャンク分析と集約分析のプロンプトをそのままアダプターへ渡す。JSONのパース、Zod検証、リトライ、ローカル文分割フォールバックは既存の分析層に残す。

## 境界と責務

### LiteRT-LMアダプター

- WebGPUの有無を確認する
- content scriptではservice worker経由でoffscreen extension pageへ要求を委譲する
- ローカルWasmを一度だけ初期化する
- `Engine` と会話を一度だけ生成し、分析ごとに会話を破棄する
- ストリーミング応答をテキストへ結合する
- モデルURL、Wasmパス、進捗通知を一箇所に集約する
- 推論失敗は呼び出し元へそのまま返し、分析層が限定モードへ切り替える

### 分析層

- 既存のチャンク抽出、構造化JSONプロンプト、Zod検証を維持する
- LiteRT-LMの応答をJSONとして候補抽出・検証する
- JSON不正時は修復プロンプトを最大2回試す
- LiteRT-LMが利用できない、または実行に失敗した場合は既存のローカルヒューリスティック結果へ切り替える
- UIが読む `full / limited / unavailable` と進捗フェーズを維持する

### 拡張機能設定

- `offscreen` permissionを追加し、content script由来のモデル取得を拡張機能originへ移す
- Manifest V3の拡張機能ページCSPへ `wasm-unsafe-eval` を追加する
- モデル取得先のHugging Faceをhost permissionへ追加する
- 必要なWasmファイルを `web_accessible_resources` へ登録する
- 外部JavaScript/Wasmを実行時に読み込まず、Wasm実行コードはビルド成果物へ含める

## 初期化と実行フロー

1. ストア初期化時はモデルをダウンロードせず、WebGPU可否だけを確認する
2. content scriptの分析要求はservice workerがoffscreen extension pageを作成し、そこへ転送する
3. 分析開始時に進捗を `downloading-model` へ遷移する
4. ローカルWasmを初期化し、Gemma 4 E2Bモデルを `Engine.create` へ渡す
5. チャンク単位で構造化JSONを要求する
6. 応答を検証し、必要なら修復プロンプトを送る
7. チャンク結果を既存の集約プロンプトでまとめる
8. 既存UIへ結果と進捗を返す
9. WebGPU・モデル取得・推論のいずれかが失敗した場合は限定モードへ切り替える

## エラー契約

- WebGPUなし: 可用性表示は `unavailable`。分析開始時はアダプターが即時失敗し、既存の分析ステップがローカル限定結果へフォールバック
- モデル取得失敗: `limited`。ページ本文を外部へ送らずローカル限定モード
- LiteRT-LM推論失敗: `limited`。既存の文分割・キーワード抽出へフォールバック
- JSON検証失敗: LiteRT-LMへ修復要求後、それでも失敗したら限定モード
- ページデータ: モデルURL以外の外部サービスへ送信しない

## 代替案を採用しなかった理由

### `@litertjs/core` + 自前LLM実行基盤

`.tflite`モデルを実行する低レベル推論層としては利用できるが、LLMのトークン化、KVキャッシュ、会話管理、ストリーミング、停止条件、モデル変換・互換性確認まで実装範囲が広い。今回の既存分析機能を保った移行では、LiteRT-LMの会話APIを使う方が変更面積とリスクが小さい。

### 複数の小型モデル + ローカルルール

分類、重要文抽出、要約、優先度付けを専用モデルとルールに分解する構成。オフライン性と予測可能性は高いが、モデル管理、複数回推論、結果統合、精度評価が必要になる。将来的な高速モードや低メモリモードの候補として残すが、今回の標準経路にはしない。

## 検証方針

- LiteRT-LMアダプターの初期化、モデルURL、ストリーミング結合、会話破棄をユニットテストする
- 既存分析層はLiteRT-LMをモックし、構造化出力、JSON修復、限定フォールバックをテストする
- ManifestのCSP、host permission、Wasm公開設定をテストする
- `pnpm check` と `pnpm build` を実行する
- 実機ではWebGPU対応Chrome、約2GBのモデル取得、メモリ使用量、WebGPU失敗時の限定モードを確認する
