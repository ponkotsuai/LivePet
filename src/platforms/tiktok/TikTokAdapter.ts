import type { PlatformAdapter, PlatformEvent } from "@/platforms/types";

export class TikTokAdapter implements PlatformAdapter {
  async connect() {
    throw new Error("TikTok LIVE adapter is not implemented in the MVP.");
  }

  async disconnect() {
    return;
  }

  normalizeEvent(): PlatformEvent {
    throw new Error("TikTok LIVE event normalization is not implemented in the MVP.");
  }

  async startListening() {
    throw new Error("TikTok LIVE listening is not implemented in the MVP.");
  }
}
