import type { PlatformAdapter, PlatformEvent } from "@/platforms/types";

type TwitchChatRawEvent = {
  line: string;
  channel?: string;
};

type TwitchCredentials = {
  twitchUserId: string;
  displayName: string;
  accessToken: string;
};

type TwitchAdapterOptions = {
  getCredentials: (streamerId: string) => Promise<TwitchCredentials>;
  onEvent: (event: PlatformEvent) => Promise<void>;
};

type TwitchConnectionState = {
  socket: WebSocket;
  status: "connecting" | "connected" | "disconnected" | "error";
  channelName: string;
  startedAt: string;
  lastMessageAt?: string;
  error?: string;
};

function messageDataToText(data: unknown) {
  if (typeof data === "string") {
    return data;
  }

  if (data instanceof ArrayBuffer) {
    return new TextDecoder().decode(data);
  }

  if (ArrayBuffer.isView(data)) {
    return new TextDecoder().decode(data);
  }

  if (Buffer.isBuffer(data)) {
    return data.toString("utf8");
  }

  return String(data);
}

function unescapeTag(value: string) {
  return value
    .replaceAll("\\s", " ")
    .replaceAll("\\:", ";")
    .replaceAll("\\r", "\r")
    .replaceAll("\\n", "\n")
    .replaceAll("\\\\", "\\");
}

function parseTags(tagSegment: string) {
  return tagSegment.split(";").reduce<Record<string, string>>((tags, pair) => {
    const [key, ...rest] = pair.split("=");
    tags[key] = unescapeTag(rest.join("=") ?? "");
    return tags;
  }, {});
}

function parsePrivmsg(line: string) {
  if (!line.includes(" PRIVMSG ")) {
    return null;
  }

  const [tagPart, remaining] = line.startsWith("@")
    ? [line.slice(1, line.indexOf(" ")), line.slice(line.indexOf(" ") + 1)]
    : ["", line];

  const tags = tagPart ? parseTags(tagPart) : {};
  const messageSeparatorIndex = remaining.indexOf(" :");
  const message = messageSeparatorIndex >= 0 ? remaining.slice(messageSeparatorIndex + 2) : "";
  const prefix = remaining.split(" ")[0] ?? "";
  const fallbackName = prefix.replace(":", "").split("!")[0] || "viewer";

  return {
    tags,
    message,
    viewerId: tags["user-id"] || fallbackName,
    viewerName: tags["display-name"] || fallbackName
  };
}

export class TwitchAdapter implements PlatformAdapter<TwitchChatRawEvent> {
  private readonly connections = new Map<string, TwitchConnectionState>();

  constructor(private readonly options: TwitchAdapterOptions) {}

  async connect(streamerId: string) {
    await this.startListening(streamerId);
  }

  async disconnect(streamerId: string) {
    const connection = this.connections.get(streamerId);
    if (!connection) return;

    connection.status = "disconnected";
    connection.socket.close();
    this.connections.delete(streamerId);
  }

  normalizeEvent(rawEvent: TwitchChatRawEvent, streamerId?: string): PlatformEvent {
    const parsed = parsePrivmsg(rawEvent.line);

    if (!parsed || !streamerId) {
      throw new Error("Unable to normalize Twitch chat event");
    }

    return {
      platform: "twitch",
      type: "comment",
      streamerId,
      viewerId: parsed.viewerId,
      viewerName: parsed.viewerName,
      message: parsed.message,
      rawPayload: {
        source: "twitch-chat",
        channel: rawEvent.channel,
        badges: parsed.tags.badges ?? null,
        color: parsed.tags.color ?? null
      },
      occurredAt: new Date().toISOString()
    };
  }

  async startListening(streamerId: string) {
    const current = this.connections.get(streamerId);
    if (
      current &&
      (current.status === "connected" || current.status === "connecting") &&
      current.socket.readyState !== WebSocket.CLOSED
    ) {
      return;
    }

    const credentials = await this.options.getCredentials(streamerId);
    const channelName = credentials.displayName.toLowerCase();
    const accessToken = credentials.accessToken.replace(/^oauth:/i, "");
    const socket = new WebSocket("wss://irc-ws.chat.twitch.tv:443");

    const state: TwitchConnectionState = {
      socket,
      status: "connecting",
      channelName,
      startedAt: new Date().toISOString()
    };

    this.connections.set(streamerId, state);

    const opened = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Timed out while connecting to Twitch chat"));
      }, 8000);

      socket.addEventListener(
        "open",
        () => {
          clearTimeout(timeout);
          socket.send("CAP REQ :twitch.tv/tags twitch.tv/commands twitch.tv/membership");
          socket.send(`PASS oauth:${accessToken}`);
          socket.send(`NICK ${channelName}`);
          socket.send(`JOIN #${channelName}`);
          state.status = "connected";
          resolve();
        },
        { once: true }
      );

      socket.addEventListener(
        "error",
        () => {
          clearTimeout(timeout);
          reject(new Error("Failed to connect to Twitch chat"));
        },
        { once: true }
      );
    });

    socket.addEventListener("message", (messageEvent) => {
      const lines = messageDataToText(messageEvent.data).split("\r\n").filter(Boolean);

      lines.forEach((line) => {
        if (line.startsWith("PING")) {
          socket.send(line.replace("PING", "PONG"));
          return;
        }

        if (line.includes(" NOTICE ")) {
          state.error = line.slice(line.indexOf(" :") + 2) || line;
          if (/login authentication failed|improperly formatted auth/i.test(line)) {
            state.status = "error";
          }
          return;
        }

        if (!line.includes(" PRIVMSG ")) {
          return;
        }

        try {
          const event = this.normalizeEvent({ line, channel: channelName }, streamerId);
          state.lastMessageAt = event.occurredAt;
          void this.options.onEvent(event);
        } catch (error) {
          state.error = error instanceof Error ? error.message : "Unknown Twitch parse error";
        }
      });
    });

    socket.addEventListener("error", () => {
      state.status = "error";
      state.error = "Twitch chat WebSocket error";
    });

    socket.addEventListener("close", () => {
      const latest = this.connections.get(streamerId);
      if (latest?.socket === socket) {
        latest.status = latest.status === "error" ? "error" : "disconnected";
      }
    });

    await opened;
  }

  getStatus(streamerId: string) {
    const state = this.connections.get(streamerId);

    if (!state) {
      return {
        status: "disconnected" as const
      };
    }

    return {
      status: state.status,
      channelName: state.channelName,
      startedAt: state.startedAt,
      lastMessageAt: state.lastMessageAt,
      error: state.error
    };
  }
}
