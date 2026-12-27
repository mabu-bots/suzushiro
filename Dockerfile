# 📦 suzushiro のコンテナイメージ（マルチステージ、非root実行）
# 🔐 秘密値はイメージへ焼かない。トークン等は実行時に env_file / 環境変数で渡す
# 📌 ベースは node:24-slim を digest 固定する。更新時は digest を上げて再ビルドする
# 💡 better-sqlite3（ネイティブ）と /frame 用の python3＋Pillow＋scripts/assets が必須

# 🔨 ビルドステージ（TypeScript コンパイル）
FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
COPY tests ./tests
COPY scripts/clean-dist.mjs ./scripts/clean-dist.mjs
RUN npm run build

# 📚 本番依存ステージ（dev 依存を含めない。ネイティブビルド用ツールを用意する）
FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS prod-deps
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# 🚀 実行ステージ（dist・本番依存・/frame 用スクリプトと素材。tzdata はベース同梱分）
FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS runtime
ENV NODE_ENV=production TZ=Asia/Tokyo
WORKDIR /app
# 🎨 /frame の額縁合成（scripts/frame_image.py）に python3 と Pillow が要る
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-pil \
  && rm -rf /var/lib/apt/lists/*
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist/src ./dist/src
COPY package.json ./
COPY scripts/frame_image.py ./scripts/frame_image.py
COPY assets ./assets
# 📁 データ置き場。実運用ではホストのデータディレクトリをここへ
# バインドマウントする（compose.example.yaml 参照）
RUN mkdir -p /app/data && chown node:node /app/data
USER node
CMD ["node", "dist/src/index.js"]
