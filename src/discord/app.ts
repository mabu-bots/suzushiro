import {
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  REST,
  Routes,
  type Interaction,
  type Message,
} from "discord.js";
import type { SuzushiroConfig } from "../config/env.js";
import {
  buildChannelRestrictionMessage,
  isCommandAllowedInChannel,
} from "../domain/channelPolicy.js";
import {
  buildCommandErrorMessage,
  buildGameErrorMessage,
  buildUnknownCommandMessage,
} from "../domain/errorMessages.js";
import { logExec } from "../platform/execLog.js";
import type { GameStore } from "../platform/gameStore.js";
import type { Logger } from "../platform/logger.js";
import {
  gameLogsCommand,
  gamePointsCommand,
  gameStatsCommand,
  handleGameLogs,
  handleGamePoints,
  handleGameStats,
} from "./commands/admin.js";
import { frameCommand, handleFrame } from "./commands/frame.js";
import {
  handleProfile,
  handleRanking,
  profileCommand,
  rankingCommand,
} from "./commands/profileRanking.js";
import {
  PREFIX_COMMANDS,
  contentCommandBuilders,
  createOmikujiEmbed,
  createRandomMessage,
  createTodayMessage,
} from "./content.js";
import { gameCommand, handleGameCommand } from "./game/command.js";
import { ExtendedGameSessions } from "./game/extended.js";
import { startPresenceCycle } from "./presence.js";

export interface AppDeps {
  config: SuzushiroConfig;
  store: GameStore;
  logger: Logger;
}

export function commandBuilders(displayName: string) {
  return [
    ...contentCommandBuilders,
    gameCommand(displayName),
    gameLogsCommand,
    gamePointsCommand,
    gameStatsCommand,
    profileCommand,
    rankingCommand,
    frameCommand,
  ];
}

function threadParentId(channel: unknown): string | null {
  const candidate = channel as {
    isThread?: () => boolean;
    parentId?: string | null;
  } | null;
  return candidate?.isThread?.() ? (candidate.parentId ?? null) : null;
}

export function createClient(deps: AppDeps): {
  client: Client;
  stopPresence: () => void;
} {
  const { config, store, logger } = deps;
  const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages];
  if (config.enableMessageContentIntent) {
    // 📌 Privileged intent, opt-in: only needed for prefix commands.
    intents.push(GatewayIntentBits.MessageContent);
  }
  const client = new Client({ intents });
  const extendedSessions = new ExtendedGameSessions(store, logger);
  let stopPresence: () => void = () => {};

  const replyWithInteractionError = async (
    interaction: Interaction,
    content: string,
  ): Promise<void> => {
    if (!interaction.isRepliable()) return;
    try {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
      } else {
        await interaction.reply({ content, flags: MessageFlags.Ephemeral });
      }
    } catch (error) {
      logger.error("❌ エラー応答の送信に失敗しました:", error);
    }
  };

  client.once(Events.ClientReady, async () => {
    logger.info(`${client.user?.tag} がオンラインになりました！`);
    stopPresence = startPresenceCycle(client, logger);
    const commands = commandBuilders(config.displayName).map((command) => command.toJSON());
    const rest = new REST({ version: "10" }).setToken(config.token ?? "");
    try {
      await rest.put(Routes.applicationCommands(client.user!.id), {
        body: commands,
      });
      logger.info(`スラッシュコマンドの登録が完了しました（${commands.length}件）。`);
    } catch (error) {
      logger.error("スラッシュコマンドの登録に失敗しました:", error);
    }
  });

  client.on("interactionCreate", async (interaction) => {
    if (interaction.isChatInputCommand()) {
      const execBase = {
        cmd: interaction.commandName,
        route: "slash" as const,
        guild: interaction.guildId,
        channel: interaction.channelId,
        user: interaction.user.id,
      };
      if (
        !isCommandAllowedInChannel(
          interaction.commandName,
          interaction.channelId,
          threadParentId(interaction.channel),
          config.channelPolicyEnv,
        )
      ) {
        await replyWithInteractionError(
          interaction,
          buildChannelRestrictionMessage(interaction.commandName, config.channelPolicyEnv),
        );
        logExec({ ...execBase, result: "ok" });
        return;
      }
      try {
        switch (interaction.commandName) {
          case "omikuji":
            await interaction.reply({
              embeds: [createOmikujiEmbed(interaction.user)],
            });
            break;
          case "random":
            await interaction.reply(createRandomMessage());
            break;
          case "today":
            await interaction.reply(createTodayMessage());
            break;
          case "game":
            await handleGameCommand(interaction, {
              store,
              displayName: config.displayName,
              logger,
              extendedSessions,
            });
            break;
          case "game-points":
            await handleGamePoints(interaction, store);
            break;
          case "game-logs":
            await handleGameLogs(interaction, store);
            break;
          case "game-stats":
            await handleGameStats(interaction, store, config.displayName);
            break;
          case "profile":
            await handleProfile(interaction, store);
            break;
          case "ranking":
            await handleRanking(interaction, store, config.displayName);
            break;
          case "frame":
            await handleFrame(interaction, logger);
            break;
          default:
            // 📌 未対応コマンドは無応答にせず、理由を本人だけに伝える
            await replyWithInteractionError(
              interaction,
              buildUnknownCommandMessage(interaction.commandName),
            );
            break;
        }
        logExec({ ...execBase, result: "ok" });
      } catch (error) {
        logger.error(`❌ コマンド「${interaction.commandName}」の実行に失敗しました:`, error);
        logExec({ ...execBase, result: "error", error });
        await replyWithInteractionError(
          interaction,
          buildCommandErrorMessage(interaction.commandName, error),
        );
      }
      return;
    }

    if (interaction.isButton()) {
      // 📌 Button operations follow the /game channel policy.
      if (
        !isCommandAllowedInChannel(
          "game",
          interaction.channelId,
          threadParentId(interaction.channel),
          config.channelPolicyEnv,
        )
      ) {
        await replyWithInteractionError(
          interaction,
          buildChannelRestrictionMessage("game", config.channelPolicyEnv),
        );
        return;
      }
      try {
        await extendedSessions.handleButton(interaction);
      } catch (error) {
        logger.error("❌ ゲームボタンの処理に失敗しました:", error);
        await replyWithInteractionError(interaction, buildGameErrorMessage(error));
      }
    }
  });

  client.on("messageCreate", async (message: Message) => {
    if (message.author.bot) return;
    if (!config.enableMessageContentIntent) return;
    const commandName = PREFIX_COMMANDS.get(message.content);
    if (!commandName) return;
    const execBase = {
      cmd: commandName,
      route: "prefix" as const,
      guild: message.guildId,
      channel: message.channelId,
      user: message.author.id,
    };
    // 📌 Text commands outside allowed channels are ignored silently.
    if (
      !isCommandAllowedInChannel(
        commandName,
        message.channelId,
        threadParentId(message.channel),
        config.channelPolicyEnv,
      )
    ) {
      return;
    }
    try {
      let content: string | { embeds: ReturnType<typeof createOmikujiEmbed>[] };
      if (commandName === "omikuji") {
        content = { embeds: [createOmikujiEmbed(message.author)] };
      } else if (commandName === "random") {
        content = createRandomMessage();
      } else {
        content = createTodayMessage();
      }
      let replyError: unknown = null;
      try {
        await message.reply(content);
      } catch (error) {
        logger.error("❌ メッセージへの返信に失敗しました:", error);
        replyError = error;
      }
      logExec(
        replyError
          ? { ...execBase, result: "error", error: replyError }
          : { ...execBase, result: "ok" },
      );
    } catch (error) {
      logger.error(`❌ コマンド「${commandName}」の実行に失敗しました:`, error);
      logExec({ ...execBase, result: "error", error });
    }
  });

  client.on("error", (error) => {
    logger.error("Discord Client Error:", error);
  });

  return {
    client,
    stopPresence: () => stopPresence(),
  };
}
