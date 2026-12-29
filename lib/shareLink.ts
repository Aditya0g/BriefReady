import {
  SharePayloadSchema,
  type Brief,
  type ShareKind,
  type SharePayload,
} from "./types";
import { verifyQuotes } from "./quoteVerifier";
import { runMeaningCheck, reconcileConflicts } from "./meaningCheck";

const MAX_RECOMMENDED_BYTES = 16000;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const full = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  const binary = atob(full);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function sanitizeBriefForShare(brief: Brief): Brief {
  return {
    id: brief.id,
    title: brief.title,
    category: brief.category,
    sourceMessage: brief.sourceMessage,
    items: brief.items.map((item) => ({ ...item, original: { ...item.original } })),
    conflicts: brief.conflicts.map((c) => ({ ...c, quotes: [...c.quotes] })),
    replies: brief.replies.map((r) => ({ ...r })),
    analyzedBy: brief.analyzedBy,
    roleOrigin: brief.roleOrigin,
    handoffStage: brief.handoffStage,
    supersededQuotes: brief.supersededQuotes
      ? { ...brief.supersededQuotes }
      : undefined,
    shareHistory: brief.shareHistory ? [...brief.shareHistory] : undefined,
    linkedOrderId: brief.linkedOrderId,
    linkedThreadId: brief.linkedThreadId,
    clientName: brief.clientName,
    doerName: brief.doerName,
    ownerId: brief.ownerId,
    ownerRole: brief.ownerRole,
    giverId: brief.giverId,
    assignedDoerId: brief.assignedDoerId,
    visibility: brief.visibility,
    isPublished: brief.isPublished,
    proposal: brief.proposal
      ? {
          ...brief.proposal,
          milestones: brief.proposal.milestones.map((ms) => ({ ...ms })),
        }
      : undefined,
    createdAt: brief.createdAt,
    updatedAt: brief.updatedAt,
  };
}

async function compressUtf8(json: string): Promise<string> {
  const rawBytes = new TextEncoder().encode(json);
  if (typeof CompressionStream !== "undefined") {
    try {
      const cs = new CompressionStream("deflate-raw");
      const writer = cs.writable.getWriter();
      writer.write(rawBytes);
      writer.close();
      const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      if (compressed.length < rawBytes.length) {
        return `z.${bytesToBase64Url(compressed)}`;
      }
    } catch {
      // Fallback to raw base64url
    }
  }
  return `r.${bytesToBase64Url(rawBytes)}`;
}

async function decompressUtf8(encoded: string): Promise<string> {
  if (encoded.startsWith("z.")) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Your browser does not support opening compressed share links.");
    }
    const bytes = base64UrlToBytes(encoded.slice(2));
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(bytes as unknown as BufferSource);
    writer.close();
    const out = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(out);
  }
  if (encoded.startsWith("r.")) {
    const bytes = base64UrlToBytes(encoded.slice(2));
    return new TextDecoder().decode(bytes);
  }
  throw new Error("Unrecognized share link format.");
}

export async function encodeSharePayload(
  kind: ShareKind,
  brief: Brief,
  origin?: string
): Promise<{
  url: string;
  byteLength: number;
  tooLarge: boolean;
}> {
  const payload: SharePayload = {
    v: 1,
    kind,
    brief: sanitizeBriefForShare(brief),
  };
  const json = JSON.stringify(payload);
  const encoded = await compressUtf8(json);
  const baseOrigin =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const url = `${baseOrigin}/shared#data=${encoded}`;
  return {
    url,
    byteLength: url.length,
    tooLarge: url.length > MAX_RECOMMENDED_BYTES,
  };
}

export async function decodeShareHash(
  hashOrUrl: string
): Promise<{ ok: true; payload: SharePayload } | { ok: false; error: string }> {
  try {
    const trimmed = hashOrUrl.trim();
    const hashIdx = trimmed.indexOf("#data=");
    let encoded = "";
    if (hashIdx >= 0) {
      encoded = trimmed.slice(hashIdx + "#data=".length);
    } else if (trimmed.startsWith("data=")) {
      encoded = trimmed.slice("data=".length);
    } else if (trimmed.startsWith("z.") || trimmed.startsWith("r.")) {
      encoded = trimmed;
    } else {
      return {
        ok: false,
        error: "No share data found in this link. Ask the sender to copy the full link.",
      };
    }

    // Strip any trailing query/fragment if present
    encoded = encoded.split("&")[0].trim();
    if (!encoded) {
      return { ok: false, error: "This share link appears to be empty." };
    }

    const json = await decompressUtf8(encoded);
    const parsedJson = JSON.parse(json);
    const validated = SharePayloadSchema.safeParse(parsedJson);
    if (!validated.success) {
      return {
        ok: false,
        error: "This share link is corrupted or from an incompatible version.",
      };
    }

    // Run deterministic quote & meaning checks on imported brief data
    const brief = validated.data.brief;
    const originalItems = brief.items.filter((i) => i.quoteSource !== "reply");
    const replyItems = brief.items.filter((i) => i.quoteSource === "reply");

    const verifiedOriginal = verifyQuotes(originalItems, brief.sourceMessage);
    const meaningChecked = runMeaningCheck(
      verifiedOriginal,
      brief.sourceMessage,
      brief.conflicts
    );

    // Keep item ordering identical while applying verification results
    const checkedById = new Map<string, (typeof brief.items)[number]>();
    for (const item of meaningChecked.items) checkedById.set(item.id, item);
    for (const item of replyItems) checkedById.set(item.id, item);

    const mergedItems = brief.items.map((item) => checkedById.get(item.id) ?? item);
    const reconciledConflicts = reconcileConflicts(
      mergedItems,
      brief.sourceMessage,
      brief.replies.map((r) => r.text).join("\n"),
      meaningChecked.conflicts
    );

    const safeBrief: Brief = {
      ...brief,
      items: mergedItems,
      conflicts: reconciledConflicts,
    };

    return {
      ok: true,
      payload: {
        v: 1,
        kind: validated.data.kind,
        brief: safeBrief,
      },
    };
  } catch {
    return {
      ok: false,
      error: "Could not read this share link. It may be incomplete or corrupted.",
    };
  }
}
