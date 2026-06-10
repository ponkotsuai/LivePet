import type { PlatformEvent, PlatformEventType } from "@/platforms/types";
import type { DashboardPlatform } from "@/lib/platformDashboard";

export type DashboardTestEventType = Extract<
  PlatformEventType,
  "comment" | "bits" | "follow" | "subscribe" | "like" | "join"
>;

const TEST_VIEWERS: Record<
  DashboardTestEventType,
  { id: string; name: string; message?: string }
> = {
  comment: {
    id: "test-comment-viewer",
    name: "テスト視聴者",
    message: "もちたま育て!"
  },
  bits: {
    id: "test-bits-viewer",
    name: "ビッツ職人"
  },
  follow: {
    id: "test-follow-viewer",
    name: "新規登録者"
  },
  subscribe: {
    id: "test-sub-viewer",
    name: "常連サブさん"
  },
  like: {
    id: "test-youtube-like-viewer",
    name: "YouTubeいいね"
  },
  join: {
    id: "test-youtube-member-viewer",
    name: "YouTubeメンバー"
  }
};

export function createTestEvent(
  type: DashboardTestEventType,
  streamerId: string,
  platform?: DashboardPlatform
): PlatformEvent {
  const viewer = TEST_VIEWERS[type];
  const eventPlatform = platform ?? (type === "like" || type === "join" ? "youtube" : "twitch");

  return {
    platform: eventPlatform,
    type,
    streamerId,
    viewerId: viewer.id,
    viewerName: viewer.name,
    message: viewer.message,
    amount: type === "bits" ? 100 : 1,
    rawPayload: {
      source: "dashboard-test-button"
    },
    occurredAt: new Date().toISOString()
  };
}
