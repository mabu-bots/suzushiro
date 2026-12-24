// 🎨 /frame の配置ルート解決のテスト
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { frameAssetRoot, framePythonCommand } from "../src/discord/commands/frame.js";

test("frame asset root contains the script and fonts regardless of cwd", () => {
  const original = process.cwd();
  process.chdir("/");
  try {
    const root = frameAssetRoot();
    assert.ok(existsSync(join(root, "scripts", "frame_image.py")));
    assert.ok(existsSync(join(root, "assets", "fonts", "NotoSansJP-Regular.ttf")));
    assert.ok(existsSync(join(root, "assets", "fonts", "NotoSansJP-Bold.ttf")));
  } finally {
    process.chdir(original);
  }
});

test("frame python command matches the platform", () => {
  assert.equal(framePythonCommand("win32"), "python");
  assert.equal(framePythonCommand("linux"), "python3");
  assert.equal(framePythonCommand("darwin"), "python3");
});
