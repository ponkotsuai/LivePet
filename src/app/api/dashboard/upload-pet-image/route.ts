import { randomUUID } from "crypto";
import { requireStreamerForRequest } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BUCKET_NAME = "pet-assets";
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif"
]);

function getExtension(file: File) {
  const nameExtension = file.name.split(".").pop()?.toLowerCase();

  if (nameExtension && /^[a-z0-9]+$/.test(nameExtension)) {
    return nameExtension === "jpeg" ? "jpg" : nameExtension;
  }

  switch (file.type) {
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "image/png":
    default:
      return "png";
  }
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) {
    return error.message;
  }

  if (error && typeof error === "object") {
    const maybeError = error as { message?: unknown; details?: unknown; hint?: unknown };
    const parts = [maybeError.message, maybeError.details, maybeError.hint].filter(
      (part): part is string => typeof part === "string" && part.length > 0
    );

    if (parts.length > 0) {
      return parts.join(" ");
    }
  }

  return fallback;
}

function shouldCreateBucket(error: unknown) {
  const message = getErrorMessage(error, "").toLowerCase();
  return message.includes("not found") || message.includes("does not exist");
}

async function ensureBucket() {
  const admin = createAdminSupabaseClient();
  const { error: getBucketError } = await admin.storage.getBucket(BUCKET_NAME);

  if (!getBucketError) {
    return admin;
  }

  if (!shouldCreateBucket(getBucketError)) {
    throw new Error(getErrorMessage(getBucketError, "Failed to read storage bucket"));
  }

  const { error: createBucketError } = await admin.storage.createBucket(BUCKET_NAME, {
    public: true,
    allowedMimeTypes: Array.from(ALLOWED_MIME_TYPES),
    fileSizeLimit: MAX_FILE_SIZE
  });

  if (createBucketError && !getErrorMessage(createBucketError, "").toLowerCase().includes("already exists")) {
    throw new Error(getErrorMessage(createBucketError, "Failed to create storage bucket"));
  }

  return admin;
}

export async function POST(request: Request) {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return jsonError("画像ファイルを選択してください", 422);
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return jsonError("PNG / JPG / WebP / GIF の画像を選択してください", 422);
    }

    if (file.size > MAX_FILE_SIZE) {
      return jsonError("画像サイズは5MB以下にしてください", 422);
    }

    const admin = await ensureBucket();
    const extension = getExtension(file);
    const uploadedAt = Date.now();
    const objectPath = `${context.streamer.id}/${uploadedAt}-${randomUUID()}.${extension}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    const { data: uploadData, error: uploadError } = await admin.storage
      .from(BUCKET_NAME)
      .upload(objectPath, bytes, {
        contentType: file.type,
        upsert: false
      });

    if (uploadError) {
      throw new Error(getErrorMessage(uploadError, "Failed to upload image"));
    }

    const { data: publicData } = admin.storage
      .from(BUCKET_NAME)
      .getPublicUrl(uploadData.path);

    return jsonOk({
      ok: true,
      imagePath: publicData.publicUrl,
      storagePath: uploadData.path
    });
  } catch (error) {
    return jsonError(getErrorMessage(error, "Failed to upload image"), 500);
  }
}
