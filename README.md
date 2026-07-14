# Universal Page Copilot

Universal Page Copilotは、Chrome拡張機能（Manifest V3）です。現在のページを取得し、LiteRT-LMとGemma 4 E2Bを使って端末上で分析します。分析結果は、ブラウザのコンテキストメニューから開く既存のページ上オーバーレイに表示します。

## 必要な環境

- Manifest V3に対応したChromium系ブラウザ
- WebGPUが有効で、Gemma 4 E2B Webモデルを実行できるGPUメモリ
- プロジェクトで使用するパッケージマネージャー `pnpm`

Webモデルの容量は約2GBです。モデルはリポジトリへコミットせず、拡張機能にも同梱していません。初回の分析時に、公式の[Gemma 4 E2B LiteRT-LMモデル](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm)をダウンロードします。LiteRT-LMのWasmランタイムは、ビルド時に拡張機能へコピーされます。

## LiteRT-LMのセットアップ

1. 依存関係をインストールします。

   ```bash
   pnpm install
   ```

2. 必要に応じて、LiteRT-LMのWasmファイルを準備します。

   ```bash
   pnpm prepare:litert
   ```

3. 拡張機能をビルドします。

   ```bash
   pnpm build
   ```

4. 対応ページを開き、右クリックして `Analyze this page` を選択します。

拡張機能は初期化時にWebGPUの利用可否を確認します。モデルのダウンロード、LiteRT-LMの初期化、ページ分割分析、結果の集約は既存の進捗UIに表示されます。content scriptからのオーバーレイ要求は、モデル読み込み前にservice worker経由で拡張機能originの非表示offscreenページへ転送されます。そのため、閲覧中のWebページのoriginやCSPがモデル取得を妨げません。WebGPU、モデルのダウンロード、推論のいずれかに失敗した場合は、可能な範囲で既存のローカル限定結果へフォールバックします。

## 対応ページ

- Zenn
- Qiita
- note
- Medium
- GitHubのREADMEページ
- GitHubのPull Requestディスカッションページ
- 記事形式の一般的なブログ・ドキュメントページ

## 開発

```bash
pnpm install
pnpm dev
```

## ビルド

```bash
pnpm build
```

本番用の拡張機能バンドルは `dist/` に出力されます。開発サーバーの起動時とビルド時には、LiteRT-LMのWasmファイルが自動的に準備されます。

## Chrome拡張機能として読み込む

1. `pnpm build` を実行します。
2. `chrome://extensions` を開きます。
3. 「デベロッパーモード」を有効にします。
4. 「パッケージ化されていない拡張機能を読み込む」をクリックします。
5. 生成された `dist` ディレクトリを選択します。
6. 対応ページを開き、右クリックして `Analyze this page` を選択します。

## コマンド

- `pnpm dev`：開発サーバーを起動
- `pnpm prepare:litert`：LiteRT-LMのWasmファイルを公開ディレクトリへコピー
- `pnpm build`：型チェックを実行して本番ビルド
- `pnpm lint`：静的解析を実行
- `pnpm format`：コードを整形
- `pnpm check`：型チェック、静的解析、フォーマット検査、テストを実行

## プライバシー

- ページ分析に外部AI APIやAPIキーは使用しません。
- ページ本文や抽出したメタデータは拡張機能内で処理し、アプリケーションサーバーへ送信しません。
- Gemmaモデルはリポジトリへ含めるには大きすぎるため、初回分析時にHugging Faceからダウンロードします。
- モデルのダウンロードやローカル推論に失敗した場合も、ページ分析を外部AI APIへ切り替えません。

## 既知の制限

- 標準のLiteRT-LM経路にはWebGPUが必要です。
- 初回のモデルダウンロードには時間がかかる場合があり、ストレージとGPUメモリを大きく消費します。
- モデルは拡張機能の実行環境へ読み込んで再利用しますが、アプリは `chrome.storage` やIndexedDBへ永続保存しません。ChromeのHTTPキャッシュにコピーが残る可能性はありますが、保持期間は拡張機能から制御できません。詳しくは[モデルの保存場所と削除タイミング](docs/litert-lm-migration.md#モデルの保存場所と削除タイミング)を参照してください。
- Chrome内部ページや未対応URLは、content scriptで分析できない場合があります。
- 主なUI経路は、コンテキストメニューから開くページ上オーバーレイです。side panelは補助的なフォールバック画面として残しています。

## LiteRT-LM移行ドキュメント

- [LiteRT-LM移行ガイド](docs/litert-lm-migration.md)：実装手順、実行境界、プライバシー、モデルの保存・削除仕様、検証内容
- [LiteRT-LM移行設計](docs/superpowers/specs/2026-07-14-litert-lm-migration-design.md)：採用したアーキテクチャとエラー契約
- [LiteRT-LM移行計画](docs/superpowers/plans/2026-07-14-litert-lm-migration.md)：実装タスクごとの計画

移行ガイドには、`@litertjs/core`と自前のLLM実行基盤を組み合わせる方法や、複数の小型モデルとローカルルールを組み合わせる方法も代替案として記載しています。これらは、現在採用しているLiteRT-LM方式よりもモデル・ランタイムの統合やオーケストレーションの実装範囲が広くなるため、代替案として整理しています。
