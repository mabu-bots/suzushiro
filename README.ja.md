# suzushiro

[English](README.md) | [日本語](README.ja.md)

おみくじ・ランダム・今日のコンテンツと、ポイント制ミニゲーム（ランキング・履歴）を統合した Discord Bot。

| 項目       | 内容                                                                     |
| ---------- | ------------------------------------------------------------------------ |
| バージョン | 2.1.2                                                                    |
| 実装       | TypeScript（Node.js 22.9.0 以上 27 未満、discord.js 14、better-sqlite3） |
| データ     | SQLite `games.db`（WAL、スキーマ版数 3）                                 |

## 機能

- `/omikuji`: 今日の運勢（7種、等確率）
- `/random`: 今日のひとことガチャ（5%で激レア）
- `/today`: 今日の○○（5%で超レア）
- `/game`: ミニゲームのメニュー（DM不可）。サイコロ、コイントス、じゃんけん、HIGH & LOW、スロット、拡張ゲーム（Blackjack / Roulette / Quiz / 数字当て）
- `/profile [user]`: ポイント、プレイ数、勝敗、勝率
- `/ranking`: ポイントランキング（上位10件）
- `/frame`: 添付画像を額縁に入れた合成画像を返す（style=金/木/黒/白/銀、shadow、title/authorで銘板表示、8MB上限。銘板が長い場合は縮小し、収まらなければ「…」で省略）
- `/game-points <user> <amount> <reason>`: 管理者（サーバー管理権限）によるポイント調整（±1,000,000まで、理由必須）
- `/game-logs [user] [game]`: 管理者によるゲーム履歴確認（最新20件）
- `/game-stats`: 管理者によるゲーム統計
- プレゼンスは Playing で1分周期に「起動して <経過時間>」と「現在時刻 HH:MM JST」を交互表示（分境界の200ms前に先行送信）
- コマンド実行ごとに `[exec]` 形式の1行ログを標準出力へ出す（入力テキストは記録しない）

テキストコマンド（完全一致のみ）も使えます。ただし特権インテントのため明示 opt-in です（下記）。

| 入力                    | コマンド   |
| ----------------------- | ---------- |
| `!omikuji` / `おみくじ` | `/omikuji` |
| `random` / `ランダム`   | `/random`  |
| `today` / `今日`        | `/today`   |

## ゲームとポイント

新規ユーザーの初期ポイントは100pt。負けて残高がマイナスになる結果は拒否されます。

| ゲーム     | 勝ち | 負け | 引き分け | 備考                          |
| ---------- | ---- | ---- | -------- | ----------------------------- |
| サイコロ   | +10  | -5   | 0        | Botと1〜6の出目勝負           |
| コイントス | -    | -    | 0        | 結果表示のみ（引き分け扱い）  |
| じゃんけん | +15  | -5   | 0        |                               |
| HIGH & LOW | +20  | -5   | 0        | 同じ数字は引き分け            |
| スロット   | +15  | -5   | -        | 3つ揃いでジャックポット +50   |
| Blackjack  | +25  | -10  | +5       | ディーラーは17以上で停止      |
| Roulette   | +20  | -10  | -        | 赤・黒・緑の色当て            |
| Quiz       | +15  | -5   | -        | 4択クイズ                     |
| 数字当て   | +20  | -5   | -        | 1〜6を3回まで、大小ヒント付き |

## クイックスタート

```bash
npm ci
cp .env.example .env   # DISCORD_TOKEN を設定
npm run build
npm start
```

トークン未設定のまま起動すると、ネットワークへ一切接続せず設定エラーで終了します。

開発用コマンド:

```bash
npm run typecheck       # 型チェック
npm test                # ビルド＋全テスト
npm run check           # 型・境界・公開スキャン・テスト
npm run format:check    # 整形チェック
npm run db:check        # DB移行と整合性チェック（トークン不要）
npm run db:backup       # バックアップ付きで同上
```

## 必要なインテント・権限

- 既定のインテント: `Guilds`, `GuildMessages`
- `ENABLE_MESSAGE_CONTENT_INTENT=true` のときだけ特権インテント **Message Content Intent** を要求します。テキストコマンドを使う場合は Discord Developer Portal 側でも有効化してください。無効（既定）の場合、テキストコマンドは反応しません（スラッシュコマンドは通常どおり使えます）。
- Bot 権限: チャンネルを見る、メッセージを送信する、埋め込みリンク。管理コマンド（`/game-points` など）は実行者にサーバー管理（Manage Guild）権限が必要です（定義側の既定権限に加え、実行時にも確認します）。
- スラッシュコマンドは起動時にグローバル登録（全置換）されます。

## 環境変数

| 変数                            | 必須 | 既定値       | 説明                                                                                      |
| ------------------------------- | ---- | ------------ | ----------------------------------------------------------------------------------------- |
| `DISCORD_TOKEN`                 | ○    | -            | Bot のトークン。未設定だと起動しない                                                      |
| `ENABLE_MESSAGE_CONTENT_INTENT` |      | `false`      | テキストコマンド用特権インテントの opt-in                                                 |
| `SUZUSHIRO_DISPLAY_NAME`        |      | `suzushiro`  | ゲーム画面タイトル等に使う表示名                                                          |
| `SUZUSHIRO_DATA_DIR`            |      | `./data`     | DB とバックアップの保存先                                                                 |
| `MABUSABA_DATA_DIR`             |      | -            | 旧互換の保存先指定（`SUZUSHIRO_DATA_DIR` が優先）                                         |
| `DB_BACKUP_ON_START`            |      | `true`       | 起動時に DB バックアップを取るか                                                          |
| `DB_BACKUP_RETENTION`           |      | `10`         | バックアップ保持世代数（最小1）                                                           |
| `LOG_LEVEL`                     |      | `info`       | `debug` / `info` / `warn` / `error`                                                       |
| `DEFAULT_COMMAND_CHANNELS`      |      | （制限なし） | 全コマンド共通の許可チャンネルID（カンマ・空白区切り）                                    |
| `COMMAND_CHANNELS_<NAME>`       |      | -            | コマンド別の許可チャンネルID（例: `COMMAND_CHANNELS_GAME`、`COMMAND_CHANNELS_GAME_LOGS`） |

未知の `SUZUSHIRO_*` / `COMMAND_CHANNELS_*` 等はタイプミスの疑いとして警告ログを出します。不正な真偽値・数値は起動時にエラーになります。

### コマンドの実行チャンネル制限

- コマンド別設定が無ければ `DEFAULT_COMMAND_CHANNELS`、どちらも未設定・空なら制限なし
- コマンド別設定に `*` または `all` を書くと、既定の制限を上書きして全チャンネルで実行できる
- チャンネルIDは17〜20桁の数字以外は無視される
- スレッド内では親チャンネルが許可されていれば実行できる
- 制限に引っかかったスラッシュコマンド・ボタンには案内（自分にだけ見える）が返り、テキストコマンドは無視される。ボタンは `/game` の設定で判定される

## データとバックアップ

- DB は `<データ保存先>/games.db`（SQLite、WAL）。テーブルは `users` / `game_logs` / `schema_meta`（版数3）
- 起動時に移行が走ります: バックアップ → 整合性チェック → 不足テーブル・列の追加（既存行数は不変）→ 版数記録 → 世代整理 → 整合性チェック
- バックアップは `<データ保存先>/backups/<UTC時刻>/` に世代管理されます

## 旧実装からの移行

旧実装（JavaScript 版）からの移行手順:

1. 旧プロセスを停止する。
2. データ保存先を合わせる。旧既定は `src/data`、新既定は `./data` です。**無変換で開ける**ので、次のどちらか:
   - `SUZUSHIRO_DATA_DIR=<旧>/src/data` を設定してそのまま使う、または
   - `games.db`（と `backups/`）を新しい `./data/` へコピーする。
3. テキストコマンドを従来どおり使う場合は `ENABLE_MESSAGE_CONTENT_INTENT=true` を設定する（既定では無効）。
4. 旧タイトル表示を維持したい場合は `SUZUSHIRO_DISPLAY_NAME` に旧表示名を設定する（既定は `suzushiro`）。
5. `npm ci && npm run build && npm start`。起動時にバックアップと移行が走り、スラッシュコマンドが再登録されます（定義は旧と同一。表示名を変えた場合のみ `/game` の説明文が変わります）。

環境変数名（`DISCORD_TOKEN`、`DB_BACKUP_*`、`SUZUSHIRO_DATA_DIR` / `MABUSABA_DATA_DIR`、`DEFAULT_COMMAND_CHANNELS`、`COMMAND_CHANNELS_*`）は旧のまま使えます。`.env` の読み込みは dotenv から Node 標準の `--env-file-if-exists=.env`（`npm start` と pm2 テンプレート）に変わりました。

## ディレクトリ構成

```
src/
  index.ts            composition root（設定→移行→配線→起動）
  config/env.ts       環境変数の解析・検証（旧名フォールバック、タイプミス警告）
  platform/           logger、execLog、database（移行・バックアップ）、gameStore
  domain/             純ロジック: games/（9種）、content/、points、channelPolicy、presence
  discord/            discord.js を使う唯一の層: app、content、presence、commands/、game/
tests/                node:test（ドメイン・ストア・設定・パリティ fixture 比較）
scripts/              check-boundaries.mjs / check-public.mjs / frame_image.py ほか
deploy/               pm2 / systemd テンプレート
docs/parity.md        旧実装とのパリティ確認表
```

層の依存方向は `scripts/check-boundaries.mjs` で強制されます（discord → domain/platform/config、domain → platform/config、platform → config）。

## `/frame` の配置注意

- `/frame` は v2.1.0 でこのリポジトリへ取り込み済みです。合成スクリプト `scripts/frame_image.py` と銘板フォント `assets/fonts/` が同梱されています。**`dist/` だけをコピーする再配置では `/frame` が動かない**ので、`scripts/` と `assets/` も一緒に配置してください。
- 実行には Python 3（Windows では `python`、それ以外では `python3`）と Pillow が必要です。
- スクリプトとフォントの場所はモジュール位置から解決するため、起動時の作業ディレクトリには依存しません。
- v2.1.0 より前の「サーバー内配置のみ」の版へ戻す場合や旧配置そのものを復元する場合は、その版はリポジトリに無いため、バックアップから戻してください。現行版はリポジトリから再配置できます。

## デプロイ

- pm2: `deploy/ecosystem.config.cjs`
- systemd: `deploy/suzushiro.service`（パスは環境に合わせて編集）
- Docker: `Dockerfile`（node:24-slim、マルチステージ、非 root 実行。
  `/frame` 用に python3＋Pillow、`scripts/frame_image.py`、`assets/` を同梱）と
  [compose.example.yaml](compose.example.yaml) を用意しています。秘密値は
  イメージへ焼かず `env_file` で渡し、`data/` をバインドマウントして
  SQLite データベースを保持します。ポート公開はありません

## 関連ドキュメント

- 設計: [DESIGN.md](DESIGN.md)
- 変更履歴: [CHANGELOG.md](CHANGELOG.md)
- パリティ確認: [docs/parity.md](docs/parity.md)
- 貢献: [CONTRIBUTING.ja.md](CONTRIBUTING.ja.md)
- セキュリティ: [SECURITY.ja.md](SECURITY.ja.md)

## ライセンス

MIT（[LICENSE](LICENSE)）。`package.json` の `"private": true` は npm への誤公開防止のための設定です。
