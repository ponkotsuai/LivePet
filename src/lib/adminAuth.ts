import type { User } from "@supabase/supabase-js";
import { getAuthenticatedUser } from "@/lib/auth";
import { env } from "@/lib/env";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function getAdminEmails() {
  return env.adminEmails
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean);
}

export function isAdminUser(user: User | null) {
  const email = user?.email ? normalizeEmail(user.email) : "";
  const adminEmails = getAdminEmails();

  return Boolean(email && adminEmails.includes(email));
}

export async function requireAdminForRequest() {
  const user = await getAuthenticatedUser();

  if (!user) {
    return {
      error: "ログインが必要です",
      status: 401 as const,
      user: null
    };
  }

  if (!env.adminEmails.trim()) {
    return {
      error: "ADMIN_EMAILS が未設定です",
      status: 403 as const,
      user
    };
  }

  if (!isAdminUser(user)) {
    return {
      error: "管理者権限がありません",
      status: 403 as const,
      user
    };
  }

  return {
    error: null,
    status: 200 as const,
    user
  };
}
