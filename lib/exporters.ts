import {
  countBlockingOpen,
  formatBlockingLabel,
  type Brief,
  type BriefItem,
} from "./types";

function groupItems(items: BriefItem[]) {
  return {
    confirmed: items.filter((i) => i.status === "confirmed"),
    unclear: items.filter((i) => i.status === "unclear"),
    needsReview: items.filter((i) => i.status === "needs_review"),
    missing: items.filter((i) => i.status === "missing"),
  };
}

export function exportWhatsApp(brief: Brief): string {
  const { confirmed, unclear, needsReview, missing } = groupItems(brief.items);
  const openCount = countBlockingOpen(brief.items);

  const lines: string[] = [];
  lines.push(`Hi! Thanks for sharing the details for *${brief.title}*.`);
  lines.push("");

  if (confirmed.length > 0) {
    lines.push("*What I have confirmed so far:*");
    for (const item of confirmed) {
      lines.push(`• ${item.dimension}: ${item.value}`);
    }
    lines.push("");
  }

  const questions = [...needsReview, ...unclear, ...missing];
  if (questions.length > 0) {
    lines.push(`*Quick questions before I quote (${formatBlockingLabel(openCount)}):*`);
    questions.forEach((item, idx) => {
      const suggestionText =
        item.suggestions && item.suggestions.length > 0
          ? ` (e.g., ${item.suggestions.slice(0, 3).join(", ")})`
          : "";
      const label =
        item.status === "missing"
          ? `${item.dimension} — To be confirmed`
          : `${item.dimension}: ${item.value}`;
      lines.push(`${idx + 1}. ${label}${suggestionText}`);
    });
    lines.push("");
  }

  if (brief.conflicts.length > 0) {
    lines.push("*Note to double-check:*");
    for (const c of brief.conflicts) {
      lines.push(`⚠️ ${c.message}`);
    }
    lines.push("");
  }

  lines.push("Once you reply, I'll lock the brief and share the next steps!");
  return lines.join("\n");
}

export function exportEmail(brief: Brief): string {
  const { confirmed, unclear, needsReview, missing } = groupItems(brief.items);
  const openCount = countBlockingOpen(brief.items);

  const lines: string[] = [];
  lines.push(`Subject: Confirming project brief — ${brief.title}`);
  lines.push("");
  lines.push("Hi,");
  lines.push("");
  lines.push(
    `Thank you for reaching out regarding ${brief.title} (${brief.category}). Before we finalize scope and timeline, here is a summary strictly based on what you shared—no assumptions added.`
  );
  lines.push("");
  lines.push(`Status: ${formatBlockingLabel(openCount)}`);
  lines.push("");

  if (confirmed.length > 0) {
    lines.push("CONFIRMED DETAILS");
    for (const item of confirmed) {
      const quotePart = item.quote ? ` — "${item.quote}"` : "";
      lines.push(`- ${item.dimension}: ${item.value}${quotePart}`);
    }
    lines.push("");
  }

  if (needsReview.length > 0) {
    lines.push("NEEDS REVIEW (PLEASE CONFIRM)");
    for (const item of needsReview) {
      const reason = item.reviewReason ? ` (${item.reviewReason})` : "";
      lines.push(`- ${item.dimension}: ${item.value}${reason}`);
    }
    lines.push("");
  }

  if (unclear.length > 0) {
    lines.push("OPEN / UNCLEAR QUESTIONS");
    for (const item of unclear) {
      const opts =
        item.suggestions && item.suggestions.length > 0
          ? ` [Options: ${item.suggestions.join(" / ")}]`
          : "";
      lines.push(`- ${item.dimension}: ${item.value}${opts}`);
    }
    lines.push("");
  }

  if (missing.length > 0) {
    lines.push("TO BE CONFIRMED");
    for (const item of missing) {
      lines.push(`- ${item.dimension}: To be confirmed`);
    }
    lines.push("");
  }

  if (brief.conflicts.length > 0) {
    lines.push("SCOPE / TIMELINE RISKS TO ALIGN ON");
    for (const c of brief.conflicts) {
      lines.push(`- ${c.message}`);
    }
    lines.push("");
  }

  lines.push("Please reply inline with any updates or clarifications.");
  lines.push("");
  lines.push("Best regards,");
  return lines.join("\n");
}

export function exportMarkdown(brief: Brief): string {
  const openCount = countBlockingOpen(brief.items);
  const lines: string[] = [];

  lines.push(`# ${brief.title}`);
  lines.push("");
  lines.push(`- **Category:** ${brief.category}`);
  lines.push(`- **Status:** ${formatBlockingLabel(openCount)}`);
  lines.push(
    `- **Analyzed by:** ${brief.analyzedBy === "gemini" ? "Gemini 2.5 Flash" : "Demo Analyzer (offline)"}`
  );
  lines.push(`- **Updated:** ${new Date(brief.updatedAt).toLocaleString()}`);
  lines.push("");

  if (brief.conflicts.length > 0) {
    lines.push("## Conflicts & Risks");
    lines.push("");
    for (const c of brief.conflicts) {
      lines.push(`> **${c.severity === "risk" ? "Risk" : "Warning"}:** ${c.message}`);
    }
    lines.push("");
  }

  lines.push("## Brief Details");
  lines.push("");
  lines.push("| Dimension | Status | Value | Verbatim Quote |");
  lines.push("| --- | --- | --- | --- |");
  for (const item of brief.items) {
    const statusLabel =
      item.status === "confirmed"
        ? "Confirmed"
        : item.status === "unclear"
        ? "Unclear"
        : item.status === "needs_review"
        ? "Needs Review"
        : "Missing";
    const quoteCell = item.quote ? `"${item.quote.replace(/\|/g, "\\|")}"` : "—";
    const valCell = item.value.replace(/\|/g, "\\|");
    lines.push(`| ${item.dimension} | ${statusLabel} | ${valCell} | ${quoteCell} |`);
  }
  lines.push("");

  lines.push("## Original Client Message");
  lines.push("");
  lines.push(
    brief.sourceMessage
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n")
  );
  lines.push("");

  if (brief.replies.length > 0) {
    lines.push("## Client Replies");
    lines.push("");
    brief.replies.forEach((reply, idx) => {
      lines.push(`### Reply ${idx + 1} (${new Date(reply.at).toLocaleString()})`);
      lines.push("");
      lines.push(
        reply.text
          .split("\n")
          .map((line) => `> ${line}`)
          .join("\n")
      );
      lines.push("");
    });
  }

  return lines.join("\n");
}
