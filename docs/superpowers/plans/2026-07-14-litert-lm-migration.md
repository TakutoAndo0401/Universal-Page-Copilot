# LiteRT-LM 移行実装計画

> **実装ルール:** この計画を実行するときは、各タスクを順番に進め、テストを先に書き、各チェックポイントで検証する。

**目的:** 既存のUI・分析結果契約を維持したまま、AI実行部分を `@litert-lm/core` と Gemma 4 E2B Webモデルへ移行する。

**方式:** LiteRT-LMの薄いアダプターを追加し、既存分析層からProvider固有のLanguageModel/Summarizer処理を除去する。モデルはHugging Face公式URLから取得し、LiteRT-LMのWasmはnpm依存からビルド時にローカルへコピーする。

## タスク1: 設計と依存関係を固定する

**対象:** `package.json`, `pnpm-lock.yaml`, `.gitignore`, `scripts/prepare-litert-lm.mjs`

- `@litert-lm/core@0.14.0` を追加する
- LiteRT-LMのWasmを `public/wasm/litert-lm/` へコピーする準備スクリプトを追加する
- `pnpm dev` と `pnpm build` の両方から準備スクリプトを呼び出す
- `build` から準備スクリプトを呼び出す
- 生成済みWasmをGit管理対象外にする

## タスク2: ManifestをLiteRT-LM実行向けに更新する

**対象:** `src/extension/manifest.ts`, `src/extension/manifest.test.ts`, `src/extension/background/service-worker.ts`, `src/app/side-panel.tsx`, `src/shared/lib/litert-lm-offscreen.ts`

- `offscreen` permissionを追加し、推論用offscreen extension pageを作る
- 拡張機能ページCSPへ `wasm-unsafe-eval` を追加する
- Gemmaモデル取得先のhost permissionを追加する
- ローカルWasmを必要なページから参照できるように登録する
- content scriptの要求をservice workerからoffscreen extension pageへ転送する
- 既存の権限、side panel、content scriptの設定を壊さないテストを追加する

## タスク3: LiteRT-LMアダプターをTDDで追加する

**対象:** `src/shared/lib/litert-lm.ts`, `src/shared/lib/litert-lm.test.ts`, `src/shared/lib/litert-lm-remote.ts`, `src/shared/lib/litert-lm-offscreen.test.ts`

- まずLiteRT-LM APIをモックした失敗テストを書く
- WebGPUなしの可用性結果を確認する
- `loadLiteRtLm` が拡張機能内のWasmパスで一度だけ呼ばれることを確認する
- `Engine.create` がGemma 4 E2BモデルURLで呼ばれることを確認する
- ストリーミングテキストを結合し、会話を破棄することを確認する
- content script相当のページコンテキストからservice worker/offscreen経由で要求を転送することを確認する
- テストを通す実装を追加する

## タスク4: 既存分析層のProviderを置換する

**対象:** `src/shared/lib/ai.ts`, `src/shared/lib/ai.test.ts`

- 既存のLanguageModel/SummarizerモックをLiteRT-LMモックへ置き換える
- JSONプロンプト、修復、Zod検証、チャンク集約の流れを維持する
- `API: LiteRT-LM` のエラー契約へ統一する
- LiteRT-LM失敗時は既存のローカル限定結果へ切り替えるテストを追加する

## タスク5: ストアとUIの表示契約を更新する

**対象:** `src/features/run-copilot-analysis/model/use-copilot-store.ts`, `src/widgets/availability-banner/ui/availability-banner.tsx`, 関連テスト

- ストアの公開API、進捗フェーズ、結果型は維持する
- Built-in AI固有の案内だけをLiteRT-LM/WebGPU/モデル取得の説明へ更新する
- ユーザー向け表示に旧Provider名が残らないことを確認する

## タスク6: プロジェクトドキュメントを追加する

**対象:** `README.md`, `docs/litert-lm-migration.md`

- インストール、Wasm準備、ビルド、拡張機能読み込み、WebGPU要件を説明する
- モデルが大きく初回取得が必要であること、モデル取得先、データ送信境界を説明する
- `@litertjs/core` + 自前LLM実行基盤の構成、必要な実装要素、採用判断を説明する
- 複数の小型モデル + ローカルルールの構成、ルーティング、統合、採用判断を説明する

## タスク7: 検証する

- `pnpm test`
- `pnpm check`
- `pnpm build`
- 生成されたWasmが拡張機能のbuild成果物に含まれることを確認する
- WebGPUなしの限定モード、WebGPUありのモデル初期化、モデル取得失敗を実機で確認する
