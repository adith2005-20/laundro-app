import { Platform } from "react-native";

import { authClient } from "@/lib/auth-client";
import { getServerBaseUrl } from "@/lib/server-url";

type UploadForumImageInput = {
  base64: string;
  mimeType?: string | null;
  fileName?: string | null;
};

export async function uploadForumImage({ base64, mimeType, fileName }: UploadForumImageInput) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const normalizedFileName = fileName?.trim() ? fileName.trim() : undefined;

  if (Platform.OS !== "web") {
    const cookies = authClient.getCookie();
    if (cookies) {
      headers.Cookie = cookies;
    }
  }

  const response = await fetch(`${getServerBaseUrl()}/api/uploads/forum-image`, {
    method: "POST",
    headers,
    credentials: Platform.OS === "web" ? "include" : "omit",
    body: JSON.stringify({
      base64,
      mimeType: mimeType ?? "image/jpeg",
      ...(normalizedFileName ? { fileName: normalizedFileName } : {}),
    }),
  });

  if (!response.ok) {
    let message = "Image upload failed";

    try {
      const payload = (await response.json()) as { message?: string };
      if (payload.message) {
        message = payload.message;
      }
    } catch {
      // Ignore parse failures and keep the fallback error.
    }

    throw new Error(message);
  }

  const payload = (await response.json()) as { imageUrl?: string };
  if (!payload.imageUrl) {
    throw new Error("Image upload did not return a URL");
  }

  return payload.imageUrl;
}
