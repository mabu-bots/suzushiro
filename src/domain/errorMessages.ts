// 📌 利用者向けエラー文面
// 💡 内部エラーの詳細は出さず、次にどうすればよいかだけを伝える

// 💡 利用者が直せるエラーは、その理由をそのまま伝えてよいものだけに限る
const USER_ACTIONABLE_PATTERNS = [/ポイントが不足/, /ポイントが0未満/];

// ❌ コマンド実行エラーの文面を作る
export function buildCommandErrorMessage(commandName: string, error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (USER_ACTIONABLE_PATTERNS.some((pattern) => pattern.test(message))) {
    return `❌ ${message}\n所持ポイントは \`/profile\` で確認できます。`;
  }
  return (
    `❌ \`/${commandName}\` の実行中にエラーが発生しました。` +
    "少し時間をおいて、もう一度お試しください。" +
    "繰り返す場合は、管理者にこのコマンド名と発生時刻をお知らせください。"
  );
}

// ❌ 未対応コマンドの文面を作る（無応答にしない）
export function buildUnknownCommandMessage(commandName: string): string {
  return (
    `❌ \`/${commandName}\` はこのBotでは対応していないコマンドです。` +
    "コマンド一覧から選び直してください。" +
    "古いコマンドが残っている場合は、管理者に再登録をお願いしてください。"
  );
}

// ❌ ゲーム操作エラーの文面を作る
export function buildGameErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (USER_ACTIONABLE_PATTERNS.some((pattern) => pattern.test(message))) {
    return `❌ ${message}\n所持ポイントは \`/profile\` で確認できます。`;
  }
  return (
    "❌ ゲーム処理中にエラーが発生しました。" +
    "ポイントが減ったかどうかは `/profile` で確認できます。" +
    "少し時間をおいて、もう一度お試しください。"
  );
}
