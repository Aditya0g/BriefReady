import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (fits under Vercel 4.5 MB limit)
const BUCKET_NAME = "briefready-attachments";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getSupabaseStorageConfig(): { url: string; serviceKey: string } | null {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.STORAGE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_STORAGE_SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.STORAGE_SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return (cleaned || "file").slice(0, 100);
}

const globalForBucket = globalThis as unknown as {
  __briefReadyBucketReady?: boolean;
};

async function ensurePublicBucket(url: string, serviceKey: string): Promise<void> {
  if (globalForBucket.__briefReadyBucketReady) return;
  const res = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id: BUCKET_NAME,
      name: BUCKET_NAME,
      public: true,
    }),
  });
  // 200/201 created, or 409 already exists
  if (res.ok || res.status === 409) {
    globalForBucket.__briefReadyBucketReady = true;
    return;
  }
  const text = await res.text().catch(() => "");
  if (text.toLowerCase().includes("already exists") || text.toLowerCase().includes("duplicate")) {
    globalForBucket.__briefReadyBucketReady = true;
    return;
  }
  throw new Error(`Bucket creation failed (${res.status})`);
}

export async function POST(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
  }

  const entry = formData.get("file");
  if (!(entry instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }

  if (entry.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File exceeds 4 MB limit. Paste an external link instead." },
      { status: 413 }
    );
  }

  const baseAttachment = {
    name: entry.name || "attachment",
    size: formatFileSize(entry.size),
    mimeType: entry.type || undefined,
  };

  const storage = getSupabaseStorageConfig();
  if (!storage) {
    return NextResponse.json({
      attachment: baseAttachment,
      stored: "metadata" as const,
    });
  }

  try {
    await ensurePublicBucket(storage.url, storage.serviceKey);
    const objectPath = `${user.id}/${Date.now()}-${sanitizeFilename(entry.name)}`;
    const bytes = await entry.arrayBuffer();

    const uploadRes = await fetch(
      `${storage.url}/storage/v1/object/${BUCKET_NAME}/${objectPath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${storage.serviceKey}`,
          apikey: storage.serviceKey,
          "Content-Type": entry.type || "application/octet-stream",
          "x-upsert": "true",
        },
        body: bytes,
      }
    );

    if (!uploadRes.ok) {
      console.error("Supabase Storage upload failed:", uploadRes.status);
      return NextResponse.json({
        attachment: baseAttachment,
        stored: "metadata" as const,
      });
    }

    const publicUrl = `${storage.url}/storage/v1/object/public/${BUCKET_NAME}/${objectPath}`;
    return NextResponse.json(
      {
        attachment: { ...baseAttachment, url: publicUrl },
        stored: "supabase" as const,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/upload error:", err);
    return NextResponse.json({
      attachment: baseAttachment,
      stored: "metadata" as const,
    });
  }
}
