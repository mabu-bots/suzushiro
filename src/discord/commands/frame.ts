// 🎨 額縁合成コマンド
// 添付画像を額縁に入れた合成画像を返す。
// 合成は scripts/frame_image.py（Python / Pillow）が行う。

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  AttachmentBuilder,
  MessageFlags,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import type { Logger } from "../../platform/logger.js";

const execFileAsync = promisify(execFile);

// 🎨 合成スクリプトとフォントのある配置ルートを探す
// 💡 起動時の作業ディレクトリ依存だと、配置先と違う場所から起動しただけで
// /frame が壊れる。モジュール位置（dist 配下でも src 配下でも）から祖先を
// たどり、scripts/frame_image.py のある場所をルートとする。
export function frameAssetRoot(startDir: string = dirname(fileURLToPath(import.meta.url))): string {
  let dir = resolve(startDir);
  for (;;) {
    if (existsSync(join(dir, "scripts", "frame_image.py"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return resolve(startDir);
    dir = parent;
  }
}

// 🎨 Python 実行ファイル名（Windows では python3 が使えないことが多い）
export function framePythonCommand(platform: string = process.platform): string {
  return platform === "win32" ? "python" : "python3";
}

// 🎨 上限値
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
const ALLOWED_CONTENT_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

// 🎨 コマンド定義
export const frameCommand = new SlashCommandBuilder()
  .setName("frame")
  .setDescription("添付した画像を額縁に入れた合成画像を作ります")
  .addAttachmentOption((option) =>
    option.setName("image").setDescription("額縁に入れる画像").setRequired(true),
  )
  .addStringOption((option) =>
    option
      .setName("style")
      .setDescription("額縁の種類（既定: 金）")
      .addChoices(
        { name: "金", value: "gold" },
        { name: "木", value: "wood" },
        { name: "黒", value: "black" },
        { name: "白", value: "white" },
        { name: "銀", value: "silver" },
      ),
  )
  .addBooleanOption((option) =>
    option.setName("shadow").setDescription("壁に掛けたような影を付けるか（既定: 付ける）"),
  )
  .addStringOption((option) =>
    option.setName("title").setDescription("銘板に入れるタイトル（任意）").setMaxLength(60),
  )
  .addStringOption((option) =>
    option.setName("author").setDescription("銘板に入れる作者名（任意）").setMaxLength(40),
  );

// 🎨 コマンド実行
export async function handleFrame(
  interaction: ChatInputCommandInteraction,
  logger: Logger,
): Promise<void> {
  const attachment = interaction.options.getAttachment("image", true);
  const style = interaction.options.getString("style") ?? "gold";
  const shadow = interaction.options.getBoolean("shadow") ?? true;
  const title = interaction.options.getString("title") ?? "";
  const author = interaction.options.getString("author") ?? "";

  // 🎨 添付の検証（種類とサイズ）
  if (attachment.contentType === null || !ALLOWED_CONTENT_TYPES.has(attachment.contentType)) {
    await interaction.reply({
      content: `❌ 画像ファイル（PNG / JPEG / WebP / GIF）を添付してください（受け取った形式: ${attachment.contentType ?? "不明"}）。`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  if (attachment.size > MAX_ATTACHMENT_BYTES) {
    await interaction.reply({
      content: `❌ 画像が大きすぎます（${(attachment.size / 1024 / 1024).toFixed(1)}MB、上限 8MB）。縮小してからもう一度お試しください。`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply();
  const workDir = await mkdtemp(join(tmpdir(), "suzushiro-frame-"));
  try {
    const response = await fetch(attachment.url);
    if (!response.ok) {
      throw new Error(`添付画像の取得に失敗しました: ${response.status}`);
    }
    const inputPath = join(workDir, "input");
    const outputPath = join(workDir, "framed.png");
    await writeFile(inputPath, Buffer.from(await response.arrayBuffer()));

    // 🎨 合成スクリプトを実行する
    const root = frameAssetRoot();
    await execFileAsync(
      framePythonCommand(),
      [
        join(root, "scripts", "frame_image.py"),
        inputPath,
        outputPath,
        "--style",
        style,
        "--shadow",
        shadow ? "true" : "false",
        "--title",
        title,
        "--author",
        author,
        "--font",
        join(root, "assets", "fonts", "NotoSansJP-Regular.ttf"),
        "--font-bold",
        join(root, "assets", "fonts", "NotoSansJP-Bold.ttf"),
      ],
      { timeout: 30_000 },
    );
    const output = await readFile(outputPath);
    await interaction.editReply({
      files: [new AttachmentBuilder(output, { name: "framed.png" })],
    });
  } catch (error) {
    logger.error("❌ 額縁合成に失敗しました:", error);
    await interaction.editReply({
      content:
        "❌ 合成に失敗しました。画像形式（PNG / JPEG / WebP / GIF）とサイズ（8MB以下）を確認して、もう一度お試しください。繰り返す場合は管理者にお知らせください。",
    });
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
