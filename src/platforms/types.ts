export type PlatformName = "twitch" | "youtube" | "tiktok" | "kick";

export type PlatformEventType =
  | "comment"
  | "bits"
  | "follow"
  | "subscribe"
  | "gift"
  | "like"
  | "join";

export type PlatformEvent = {
  platform: PlatformName;
  type: PlatformEventType;
  streamerId: string;
  viewerId: string;
  viewerName: string;
  message?: string;
  amount?: number;
  rawPayload?: Record<string, unknown>;
  occurredAt: string;
};

export interface PlatformAdapter<TRawEvent = unknown> {
  connect(streamerId: string): Promise<void>;
  disconnect(streamerId: string): Promise<void>;
  normalizeEvent(rawEvent: TRawEvent, streamerId?: string): PlatformEvent;
  startListening(streamerId: string): Promise<void>;
}
