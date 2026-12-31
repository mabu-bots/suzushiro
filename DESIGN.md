# DESIGN — suzushiro再設計

[English](DESIGN.en.md) | [日本語](DESIGN.md)

## 概要

JavaScript製の本番BotをTypeScriptで書き直し、コマンド、ゲーム、ポイント配当、日本語文字列、環境変数名、SQLiteのデータ形式を保持します。従来のサーバー固有の表示名と特権Message Content intentは明示的な設定（`SUZUSHIRO_DISPLAY_NAME`、`ENABLE_MESSAGE_CONTENT_INTENT`）になり、リポジトリは公開可能で、既定で安全になりました。

## レイヤー

- `src/config/` — 環境変数の解析・検証、旧来のフォールバック（`MABUSABA_DATA_DIR`）、監視対象プレフィックスへのタイプミス警告。
- `src/platform/` — ロガー（`LOG_LEVEL`）、実行ログ、DBマイグレーションとバックアップ、`GameStore`。discord.jsは使いません。
- `src/domain/` — 純粋なロジック: 9種のゲーム（注入可能なRNG）、コンテンツカタログ、ポイント表、チャンネルポリシー、プレゼンス文、ゲームサービス。discord.jsの型は使いません。
- `src/discord/` — discord.jsをインポートする唯一のレイヤー: クライアント配線、コマンドハンドラー、ゲームメニュー・コレクター、拡張ゲームセッション、プレゼンスサイクルドライバー。
- `src/index.ts` — コンポジションルートのみ。

`scripts/check-boundaries.mjs` が依存方向とdiscord.jsの封じ込めを強制し、`scripts/check-public.mjs` が、パリティフィクスチャの外にある秘密、snowflake風ID、プライベートIP、インフラ名、従来のサーバー名をスキャンします（CIの `--history` モードを含む）。

## 判断

1. **既存DBは変換なしで開く。** スキーマ、テーブル・カラム名、スキーマバージョン3、WALモード、バックアップ配置、マイグレーション順序は同一です。既定ディレクトリだけが移り（`src/data` -> `./data`）、その場での利用には環境変数で上書きできます。
2. **特権intentはオプトイン。** プレフィックスコマンドにはMessage Contentが必要で、`ENABLE_MESSAGE_CONTENT_INTENT=true` の場合にだけ要求します。スラッシュコマンドはそれなしで動きます。
3. **表示名は設定可能。** サーバー名を埋め込んでいたタイトル・説明は `SUZUSHIRO_DISPLAY_NAME` を使うようになりました。旧名を設定すれば旧文字列を正確に再現します（抽出したフィクスチャに対するパリティテストで証明）。
4. **決定的なドメインテスト。** ゲームは注入可能なRNGを受け取るため、従来テストされていなかったゲームロジックを正確にカバーできます。旧統合検証スクリプトのアサーションは `node:test` スイートへ移植しました。
5. **dotenvなし。** Nodeの `--env-file-if-exists=.env` が `npm start` とpm2テンプレートをカバーし、systemdでは `EnvironmentFile=` を使います。
6. **フェイルファストな設定。** 不正な真偽値・保持期間・ログレベルは、対処可能なメッセージとともに起動を中止し、未知の監視対象キーは警告します。
7. **グレースフルシャットダウン**（SIGINT/SIGTERM時。プレゼンスタイマー停止、クライアント破棄、DBクローズ）と、既存の未処理rejectionガード。
