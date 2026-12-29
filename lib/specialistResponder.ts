import { GoogleGenAI, Type } from "@google/genai";
import {
  countBlockingOpen,
  type Brief,
  type ChatMessage,
  type ConversationThread,
  type MarketplaceOrder,
  type ServiceItem,
  type UserRole,
} from "./types";

export interface SpecialistReply {
  text: string;
  offer?: {
    title: string;
    price: number;
    deliveryDays: number;
  };
}

const QUOTE_PATTERN =
  /\b(quote|offer|proposal|price|pricing|cost|budget|how much|custom|rate|estimate)\b/i;
const TIMELINE_PATTERN =
  /\b(timeline|deadline|when|fast|quick|urgent|asap|days|week|deliver|delivery)\b/i;
const REVISION_PATTERN = /\b(revision|revisions|changes|edits|tweak|feedback)\b/i;
const TECH_PATTERN =
  /\b(figma|stripe|next\.?js|react|tailwind|razorpay|code|repo|token|handoff|prototype|dark)\b/i;
const QUESTION_PATTERN = /\?|\b(clarify|confirm|which|what|should|need|login|payments|scope)\b/i;

function buildClientFallbackReply(input: {
  thread: ConversationThread;
  lastMessage: ChatMessage;
  linkedBrief?: Brief | null;
  linkedOrder?: MarketplaceOrder | null;
}): SpecialistReply {
  const { lastMessage, linkedBrief, linkedOrder } = input;
  const text = lastMessage.text || "";

  if (lastMessage.offer) {
    return {
      text: `Received your proposal ($${lastMessage.offer.price}, ${lastMessage.offer.deliveryDays} days) — reviewing the deliverables now.`,
    };
  }

  if (lastMessage.delivery) {
    return {
      text: `Got the delivery for ${lastMessage.delivery.orderCode} — testing the preview now and will approve shortly.`,
    };
  }

  if (lastMessage.questionsCard || QUESTION_PATTERN.test(text)) {
    const scopeTitle = linkedBrief?.title ?? linkedOrder?.title ?? "v1";
    return {
      text: `Thanks for flagging those for ${scopeTitle} — let's keep v1 focused on the core flow, target a 2–3 week launch, and confirm any extras in Phase 2.`,
    };
  }

  if (lastMessage.attachment) {
    return {
      text: `Received "${lastMessage.attachment.name}" (${lastMessage.attachment.size}) — opening it now, thanks!`,
    };
  }

  if (lastMessage.linkedBrief) {
    return {
      text: `Looks good on "${lastMessage.linkedBrief.title}" — let me know when you're ready to start or need any open questions answered.`,
    };
  }

  return {
    text: `Got your message — aligned on next steps for ${linkedBrief?.title ?? linkedOrder?.title ?? "the project"}. Let me know if anything needs sign-off.`,
  };
}

function buildFallbackReply(input: {
  thread: ConversationThread;
  lastMessage: ChatMessage;
  service?: ServiceItem | null;
  linkedBrief?: Brief | null;
  linkedOrder?: MarketplaceOrder | null;
  responderRole?: UserRole;
}): SpecialistReply {
  if (input.responderRole === "giver") {
    return buildClientFallbackReply(input);
  }

  const { thread, lastMessage, service, linkedBrief, linkedOrder } = input;
  const text = lastMessage.text || "";
  const firstName = thread.name.split(" ")[0];

  if (QUOTE_PATTERN.test(text)) {
    const basePrice = service?.tiers.standard.price ?? linkedOrder?.price ?? 520;
    const days = service?.tiers.standard.deliveryDays ?? 4;
    const title = linkedBrief
      ? `${linkedBrief.title} — Custom Package`
      : service
        ? `${service.breadcrumb} — Custom Package`
        : `Custom Project Scope`;

    return {
      text: linkedBrief
        ? `Happy to take on "${linkedBrief.title}". Here is a custom offer based on your brief so we can lock scope and kick off.`
        : `Here is a custom offer matching our discussion — accept whenever you are ready to kick off.`,
      offer: {
        title,
        price: basePrice,
        deliveryDays: days,
      },
    };
  }

  if (lastMessage.linkedBrief || (linkedBrief && /\bbrief\b/i.test(text))) {
    if (linkedBrief) {
      const confirmed = linkedBrief.items.filter((i) => i.status === "confirmed").length;
      const openItems = linkedBrief.items.filter(
        (i) => i.blocking && i.status !== "confirmed" && !i.outOfScope
      );
      if (openItems.length > 0) {
        const topDims = openItems
          .slice(0, 3)
          .map((i) => i.dimension)
          .join(", ");
        return {
          text: `Got "${linkedBrief.title}" — ${confirmed} confirmed items look clear. Before I lock the schedule, let's confirm: ${topDims}.`,
        };
      }
      return {
        text: `Reviewed "${linkedBrief.title}" — everything is confirmed with no blocking questions left. Want me to send a custom offer to start?`,
      };
    }
    return {
      text: `Thanks for sharing the brief. I'll review the confirmed scope and flag any open questions right away.`,
    };
  }

  if (lastMessage.attachment) {
    const target = linkedOrder ? `${linkedOrder.code}` : "the deliverables";
    return {
      text: `Received "${lastMessage.attachment.name}" (${lastMessage.attachment.size}). I'll pull this into ${target} and follow up on the next checkpoint.`,
    };
  }

  if (TIMELINE_PATTERN.test(text)) {
    const days = service?.tiers.standard.deliveryDays ?? 4;
    const due = linkedOrder?.dueLabel;
    return {
      text: due
        ? `Current target is ${due}. If you need an earlier handoff, let me know which screens or features to prioritize for v1.`
        : `I can turn around the standard package in ${days} days once the open brief items are confirmed.`,
    };
  }

  if (REVISION_PATTERN.test(text)) {
    const revs =
      linkedOrder?.revisionsLeft ?? service?.tiers.standard.revisions ?? "3 revisions";
    return {
      text: `This scope includes ${revs}. Drop specific notes here or on the review card and I'll fold them into the next update.`,
    };
  }

  if (TECH_PATTERN.test(text) && service) {
    return {
      text: `Sounds good — my ${service.breadcrumb.toLowerCase()} delivery covers ${service.tags.slice(0, 3).join(", ")}. I'll keep that consistent in the next update.`,
    };
  }

  if (linkedOrder) {
    return {
      text: `Got it — updating notes on ${linkedOrder.code} (${linkedOrder.statusLabel}). I'll share progress right here as soon as the next milestone is ready.`,
    };
  }

  return {
    text: `Thanks for reaching out — this is ${firstName}. Share your brief or let me know the goal and target timeline and I can send a clear quote.`,
  };
}

export async function generateSpecialistReply(input: {
  thread: ConversationThread;
  lastMessage: ChatMessage;
  service?: ServiceItem | null;
  linkedBrief?: Brief | null;
  linkedOrder?: MarketplaceOrder | null;
  responderRole?: UserRole;
  apiKey?: string;
}): Promise<SpecialistReply> {
  const {
    thread,
    lastMessage,
    service,
    linkedBrief,
    linkedOrder,
    responderRole = "doer",
    apiKey,
  } = input;

  if (!apiKey?.trim()) {
    return buildFallbackReply({ ...input, responderRole });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const recentHistory = thread.messages
      .slice(-8)
      .map((m) => `${m.senderName ?? m.sender}: ${m.text}`)
      .join("\n");

    const briefSummary = linkedBrief
      ? `Brief "${linkedBrief.title}" (${linkedBrief.category}), ${countBlockingOpen(linkedBrief.items)} blocking open. Confirmed: ${linkedBrief.items
          .filter((i) => i.status === "confirmed")
          .slice(0, 6)
          .map((i) => `${i.dimension}=${i.value}`)
          .join("; ")}`
      : "No linked brief.";

    const orderSummary = linkedOrder
      ? `Order ${linkedOrder.code} (${linkedOrder.statusLabel}, $${linkedOrder.price}, ${linkedOrder.dueLabel}).`
      : "No active order yet.";

    const serviceSummary = service
      ? `Service: ${service.title}. Standard: $${service.tiers.standard.price}, ${service.tiers.standard.deliveryDays}d, ${service.tiers.standard.revisions}. Tags: ${service.tags.join(", ")}.`
      : "";

    const systemInstruction =
      responderRole === "giver"
        ? `You are ${thread.clientName || "Claire"}, a clear, responsive client replying to your designer/developer inside BriefReady chat. Keep replies to 1-2 short sentences. Never invent extra budget numbers or new scope. Do not send custom offers.`
        : `You are ${thread.name}, a concise, pragmatic vetted specialist replying inside BriefReady chat. Keep replies to 1-2 short sentences, never invent requirements not stated in context. Only include an "offer" object if the client explicitly asks for a quote, price, proposal, or custom offer.`;

    const resp = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Recent chat:\n${recentHistory}\n\nLatest message:\n${lastMessage.text}\n${lastMessage.attachment ? `Attachment: ${lastMessage.attachment.name} (${lastMessage.attachment.size})` : ""}\n\nContext:\n${serviceSummary}\n${briefSummary}\n${orderSummary}`,
      config: {
        systemInstruction,
        temperature: 0.3,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            offer: {
              type: Type.OBJECT,
              nullable: true,
              properties: {
                title: { type: Type.STRING },
                price: { type: Type.NUMBER },
                deliveryDays: { type: Type.NUMBER },
              },
              required: ["title", "price", "deliveryDays"],
            },
          },
          required: ["text"],
        },
      },
    });

    if (resp.text) {
      const parsed = JSON.parse(resp.text) as {
        text?: string;
        offer?: { title: string; price: number; deliveryDays: number } | null;
      };
      if (parsed.text?.trim()) {
        return {
          text: parsed.text.trim(),
          offer:
            responderRole === "doer" &&
            parsed.offer &&
            parsed.offer.title &&
            Number.isFinite(parsed.offer.price) &&
            parsed.offer.price > 0
              ? {
                  title: parsed.offer.title,
                  price: Math.round(parsed.offer.price),
                  deliveryDays: Math.max(
                    1,
                    Math.round(parsed.offer.deliveryDays || 4)
                  ),
                }
              : undefined,
        };
      }
    }
  } catch {
    // Graceful offline fallback
  }

  return buildFallbackReply({ ...input, responderRole });
}
