import { NextResponse } from "next/server";
import { requireStreamerForRequest } from "@/lib/auth";
import { env } from "@/lib/env";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    if (!env.googleClientId) {
      return jsonError("GOOGLE_CLIENT_ID is not configured", 500);
    }

    const origin = env.appUrl || new URL(request.url).origin;
    const redirectUri = env.googleRedirectUri || `${origin}/api/youtube/auth/callback`;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");

    authUrl.searchParams.set("client_id", env.googleClientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "https://www.googleapis.com/auth/youtube.readonly");
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
    authUrl.searchParams.set("include_granted_scopes", "true");
    authUrl.searchParams.set("state", "/dashboard/youtube");

    return NextResponse.redirect(authUrl);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to start YouTube OAuth",
      500
    );
  }
}
