import type { PlatformAdapter, PlatformEvent } from "@/platforms/types";

type YouTubeCredentials = {
  accessToken: string;
  channelId: string;
  channelTitle: string;
  liveVideoId?: string | null;
  liveChatId?: string | null;
  lastLikeCount?: number | null;
  lastSubscriberCount?: number | null;
};

type YouTubeAdapterOptions = {
  getCredentials: (streamerId: string) => Promise<YouTubeCredentials>;
  onEvent: (event: PlatformEvent) => Promise<void>;
  saveLiveState?: (
    streamerId: string,
    patch: {
      liveVideoId?: string | null;
      liveChatId?: string | null;
      lastLikeCount?: number | null;
      lastSubscriberCount?: number | null;
    }
  ) => Promise<void>;
};

type YouTubeConnectionState = {
  status: "connecting" | "connected" | "disconnected" | "error";
  accessToken: string;
  channelId: string;
  channelTitle: string;
  startedAt: string;
  liveVideoId?: string;
  liveChatId?: string;
  nextPageToken?: string;
  timer?: ReturnType<typeof setTimeout>;
  statsTimer?: ReturnType<typeof setTimeout>;
  initializedChat: boolean;
  seenMessageIds: Set<string>;
  lastMessageAt?: string;
  lastStatsAt?: string;
  lastLikeCount?: number | null;
  lastSubscriberCount?: number | null;
  error?: string;
};

type YouTubeListResponse<T> = {
  items?: T[];
  nextPageToken?: string;
  pollingIntervalMillis?: number;
};

type YouTubeBroadcast = {
  id: string;
  snippet?: {
    title?: string;
    liveChatId?: string;
  };
  status?: {
    lifeCycleStatus?: string;
  };
};

type YouTubeChatMessage = {
  id: string;
  snippet?: {
    type?: string;
    publishedAt?: string;
    displayMessage?: string;
    textMessageDetails?: {
      messageText?: string;
    };
    superChatDetails?: {
      amountMicros?: string | number;
      amountDisplayString?: string;
    };
    membershipGiftingDetails?: {
      giftMembershipsCount?: number;
    };
  };
  authorDetails?: {
    channelId?: string;
    displayName?: string;
  };
};

type YouTubeVideo = {
  id: string;
  statistics?: {
    likeCount?: string;
  };
};

type YouTubeChannel = {
  id: string;
  statistics?: {
    subscriberCount?: string;
    hiddenSubscriberCount?: boolean;
  };
};

function clampPollDelay(value: number | undefined, fallback = 5000) {
  return Math.min(30000, Math.max(3000, value ?? fallback));
}

function parseOptionalCount(value: string | number | undefined | null) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value !== "string") {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

async function youtubeGet<T>(
  accessToken: string,
  path: string,
  params: Record<string, string | number | boolean | undefined>
) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  });

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`YouTube API error ${response.status}: ${text.slice(0, 240)}`);
  }

  return response.json() as Promise<T>;
}

function getAuthor(message: YouTubeChatMessage) {
  return {
    viewerId: message.authorDetails?.channelId ?? `youtube-${message.id}`,
    viewerName: message.authorDetails?.displayName ?? "YouTube視聴者"
  };
}

function getMembershipGiftCount(message: YouTubeChatMessage) {
  return Math.max(1, message.snippet?.membershipGiftingDetails?.giftMembershipsCount ?? 1);
}

export class YouTubeAdapter implements PlatformAdapter<YouTubeChatMessage> {
  private readonly connections = new Map<string, YouTubeConnectionState>();

  constructor(private readonly options: YouTubeAdapterOptions) {}

  async connect(streamerId: string) {
    await this.startListening(streamerId);
  }

  async disconnect(streamerId: string) {
    const state = this.connections.get(streamerId);
    if (!state) return;

    state.status = "disconnected";
    if (state.timer) clearTimeout(state.timer);
    if (state.statsTimer) clearTimeout(state.statsTimer);
    this.connections.delete(streamerId);

    await this.options.saveLiveState?.(streamerId, {
      liveVideoId: null,
      liveChatId: null,
      lastLikeCount: state.lastLikeCount ?? null,
      lastSubscriberCount: state.lastSubscriberCount ?? null
    });
  }

  normalizeEvent(rawEvent: YouTubeChatMessage, streamerId?: string): PlatformEvent {
    if (!streamerId) {
      throw new Error("Unable to normalize YouTube event without streamer id");
    }

    const messageType = rawEvent.snippet?.type;
    const author = getAuthor(rawEvent);
    const occurredAt = rawEvent.snippet?.publishedAt ?? new Date().toISOString();
    const displayMessage =
      rawEvent.snippet?.textMessageDetails?.messageText ??
      rawEvent.snippet?.displayMessage ??
      "";

    switch (messageType) {
      case "textMessageEvent":
        return {
          platform: "youtube",
          type: "comment",
          streamerId,
          viewerId: author.viewerId,
          viewerName: author.viewerName,
          message: displayMessage,
          rawPayload: {
            source: "youtube-live-chat",
            messageId: rawEvent.id,
            messageType
          },
          occurredAt
        };
      case "newSponsorEvent":
      case "memberMilestoneChatEvent":
      case "giftMembershipReceivedEvent":
        return {
          platform: "youtube",
          type: "join",
          streamerId,
          viewerId: author.viewerId,
          viewerName: author.viewerName,
          message: displayMessage,
          amount: 1,
          rawPayload: {
            source: "youtube-live-chat",
            messageId: rawEvent.id,
            messageType
          },
          occurredAt
        };
      case "membershipGiftingEvent":
        return {
          platform: "youtube",
          type: "gift",
          streamerId,
          viewerId: author.viewerId,
          viewerName: author.viewerName,
          message: displayMessage,
          amount: getMembershipGiftCount(rawEvent),
          rawPayload: {
            source: "youtube-live-chat",
            messageId: rawEvent.id,
            messageType
          },
          occurredAt
        };
      case "superChatEvent":
      case "superStickerEvent":
        return {
          platform: "youtube",
          type: "gift",
          streamerId,
          viewerId: author.viewerId,
          viewerName: author.viewerName,
          message: displayMessage,
          amount: 1,
          rawPayload: {
            source: "youtube-live-chat",
            messageId: rawEvent.id,
            messageType,
            amountDisplayString: rawEvent.snippet?.superChatDetails?.amountDisplayString ?? null
          },
          occurredAt
        };
      default:
        throw new Error(`Unsupported YouTube chat message type: ${messageType ?? "unknown"}`);
    }
  }

  async startListening(streamerId: string) {
    const current = this.connections.get(streamerId);
    if (current && (current.status === "connected" || current.status === "connecting")) {
      return;
    }

    const credentials = await this.options.getCredentials(streamerId);
    const state: YouTubeConnectionState = {
      status: "connecting",
      accessToken: credentials.accessToken,
      channelId: credentials.channelId,
      channelTitle: credentials.channelTitle,
      startedAt: new Date().toISOString(),
      liveVideoId: credentials.liveVideoId ?? undefined,
      liveChatId: credentials.liveChatId ?? undefined,
      initializedChat: false,
      seenMessageIds: new Set(),
      lastLikeCount: credentials.lastLikeCount ?? null,
      lastSubscriberCount: credentials.lastSubscriberCount ?? null
    };

    this.connections.set(streamerId, state);

    try {
      const broadcast = await this.findActiveBroadcast(state.accessToken);
      if (!broadcast?.snippet?.liveChatId) {
        throw new Error("YouTubeで配信中のライブチャットが見つかりません");
      }

      state.liveVideoId = broadcast.id;
      state.liveChatId = broadcast.snippet.liveChatId;
      state.status = "connected";

      await this.initializeStats(streamerId, state);
      await this.options.saveLiveState?.(streamerId, {
        liveVideoId: state.liveVideoId,
        liveChatId: state.liveChatId,
        lastLikeCount: state.lastLikeCount ?? null,
        lastSubscriberCount: state.lastSubscriberCount ?? null
      });

      void this.pollChat(streamerId);
      void this.pollStats(streamerId);
    } catch (error) {
      state.status = "error";
      state.error = error instanceof Error ? error.message : "Failed to start YouTube listener";
      throw error;
    }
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
      channelName: state.channelTitle,
      liveVideoId: state.liveVideoId,
      liveChatId: state.liveChatId,
      startedAt: state.startedAt,
      lastMessageAt: state.lastMessageAt,
      lastStatsAt: state.lastStatsAt,
      error: state.error
    };
  }

  private async findActiveBroadcast(accessToken: string) {
    const activeResponse = await youtubeGet<YouTubeListResponse<YouTubeBroadcast>>(
      accessToken,
      "liveBroadcasts",
      {
        part: "snippet,status",
        broadcastStatus: "active",
        broadcastType: "all",
        maxResults: 5
      }
    );

    const activeBroadcast = activeResponse.items?.find(
      (broadcast) => Boolean(broadcast.snippet?.liveChatId)
    );

    if (activeBroadcast) {
      return activeBroadcast;
    }

    const ownBroadcastsResponse = await youtubeGet<YouTubeListResponse<YouTubeBroadcast>>(
      accessToken,
      "liveBroadcasts",
      {
        part: "snippet,status",
        mine: true,
        broadcastType: "all",
        maxResults: 50
      }
    );

    return (
      ownBroadcastsResponse.items?.find(
        (broadcast) =>
          Boolean(broadcast.snippet?.liveChatId) &&
          ["live", "liveStarting", "testing"].includes(
            broadcast.status?.lifeCycleStatus ?? ""
          )
      ) ?? null
    );
  }

  private async fetchChatMessages(state: YouTubeConnectionState) {
    if (!state.liveChatId) {
      throw new Error("YouTube liveChatId is missing");
    }

    return youtubeGet<YouTubeListResponse<YouTubeChatMessage>>(
      state.accessToken,
      "liveChat/messages",
      {
        liveChatId: state.liveChatId,
        part: "id,snippet,authorDetails",
        maxResults: 200,
        pageToken: state.nextPageToken
      }
    );
  }

  private async fetchVideoStats(state: YouTubeConnectionState) {
    if (!state.liveVideoId) return null;

    const response = await youtubeGet<YouTubeListResponse<YouTubeVideo>>(
      state.accessToken,
      "videos",
      {
        part: "statistics",
        id: state.liveVideoId
      }
    );

    return parseOptionalCount(response.items?.[0]?.statistics?.likeCount);
  }

  private async fetchSubscriberStats(state: YouTubeConnectionState) {
    const response = await youtubeGet<YouTubeListResponse<YouTubeChannel>>(
      state.accessToken,
      "channels",
      {
        part: "statistics",
        mine: true,
        maxResults: 1
      }
    );
    const channel = response.items?.[0];

    if (!channel || channel.statistics?.hiddenSubscriberCount) {
      return null;
    }

    return parseOptionalCount(channel.statistics?.subscriberCount);
  }

  private async initializeStats(streamerId: string, state: YouTubeConnectionState) {
    const [likeCount, subscriberCount] = await Promise.all([
      this.fetchVideoStats(state).catch(() => state.lastLikeCount ?? null),
      this.fetchSubscriberStats(state).catch(() => state.lastSubscriberCount ?? null)
    ]);

    state.lastLikeCount = likeCount;
    state.lastSubscriberCount = subscriberCount;
    state.lastStatsAt = new Date().toISOString();

    await this.options.saveLiveState?.(streamerId, {
      lastLikeCount: likeCount,
      lastSubscriberCount: subscriberCount
    });
  }

  private async pollChat(streamerId: string) {
    const state = this.connections.get(streamerId);
    if (!state || state.status !== "connected") return;

    let delay = 5000;

    try {
      const response = await this.fetchChatMessages(state);
      delay = clampPollDelay(response.pollingIntervalMillis, delay);
      state.nextPageToken = response.nextPageToken;

      for (const message of response.items ?? []) {
        if (state.seenMessageIds.has(message.id)) {
          continue;
        }

        state.seenMessageIds.add(message.id);

        if (!state.initializedChat) {
          continue;
        }

        try {
          const event = this.normalizeEvent(message, streamerId);
          state.lastMessageAt = event.occurredAt;
          await this.options.onEvent(event);
        } catch (error) {
          if (error instanceof Error && error.message.startsWith("Unsupported YouTube")) {
            continue;
          }
          state.error = error instanceof Error ? error.message : "Unknown YouTube event error";
        }
      }

      state.initializedChat = true;
    } catch (error) {
      state.error = error instanceof Error ? error.message : "YouTube chat polling failed";
      delay = 10000;
    } finally {
      if (state.status === "connected") {
        state.timer = setTimeout(() => {
          void this.pollChat(streamerId);
        }, delay);
      }
    }
  }

  private async pollStats(streamerId: string) {
    const state = this.connections.get(streamerId);
    if (!state || state.status !== "connected") return;

    try {
      const [likeCount, subscriberCount] = await Promise.all([
        this.fetchVideoStats(state),
        this.fetchSubscriberStats(state)
      ]);
      const occurredAt = new Date().toISOString();

      if (
        typeof likeCount === "number" &&
        typeof state.lastLikeCount === "number" &&
        likeCount > state.lastLikeCount
      ) {
        const amount = likeCount - state.lastLikeCount;
        await this.options.onEvent({
          platform: "youtube",
          type: "like",
          streamerId,
          viewerId: "youtube-like-counter",
          viewerName: "YouTubeいいね",
          message: `${amount}件のいいね`,
          amount,
          rawPayload: {
            source: "youtube-video-statistics",
            previousLikeCount: state.lastLikeCount,
            currentLikeCount: likeCount
          },
          occurredAt
        });
      }

      if (
        typeof subscriberCount === "number" &&
        typeof state.lastSubscriberCount === "number" &&
        subscriberCount > state.lastSubscriberCount
      ) {
        const amount = subscriberCount - state.lastSubscriberCount;
        await this.options.onEvent({
          platform: "youtube",
          type: "follow",
          streamerId,
          viewerId: "youtube-subscriber-counter",
          viewerName: "YouTube登録者",
          message: `${amount}人のチャンネル登録`,
          amount,
          rawPayload: {
            source: "youtube-channel-statistics",
            previousSubscriberCount: state.lastSubscriberCount,
            currentSubscriberCount: subscriberCount
          },
          occurredAt
        });
      }

      state.lastLikeCount = likeCount;
      state.lastSubscriberCount = subscriberCount;
      state.lastStatsAt = occurredAt;

      await this.options.saveLiveState?.(streamerId, {
        lastLikeCount: likeCount,
        lastSubscriberCount: subscriberCount
      });
    } catch (error) {
      state.error = error instanceof Error ? error.message : "YouTube statistics polling failed";
    } finally {
      if (state.status === "connected") {
        state.statsTimer = setTimeout(() => {
          void this.pollStats(streamerId);
        }, 30000);
      }
    }
  }
}
