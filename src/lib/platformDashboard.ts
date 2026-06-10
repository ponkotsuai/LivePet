export const DASHBOARD_PLATFORMS = ["twitch", "youtube"] as const;

export type DashboardPlatform = (typeof DASHBOARD_PLATFORMS)[number];

export function normalizeDashboardPlatform(value: unknown): DashboardPlatform {
  return value === "youtube" ? "youtube" : "twitch";
}

export function getPlatformLabel(platform: DashboardPlatform) {
  return platform === "youtube" ? "YouTube Live" : "Twitch";
}

export function getPlatformDashboardPath(platform: DashboardPlatform) {
  return `/dashboard/${platform}`;
}
