"use client";

import React from "react";
import { Copy, Download } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import {
  exportEmail,
  exportMarkdown,
  exportWhatsApp,
} from "@/lib/exporters";
import type { Brief } from "@/lib/types";
import type { ExportFormat } from "./ExportBar";

export function ExportPreviewSheet({
  brief,
  format,
  onClose,
  onCopy,
}: {
  brief: Brief;
  format: ExportFormat | null;
  onClose: () => void;
  onCopy: (label: string, text: string) => void;
}) {
  if (!format) return null;

  const title =
    format === "whatsapp"
      ? "WhatsApp / Chat Message"
      : format === "email"
      ? "Formal Email"
      : "Editable Brief Markdown";

  const content =
    format === "whatsapp"
      ? exportWhatsApp(brief)
      : format === "email"
      ? exportEmail(brief)
      : exportMarkdown(brief);

  const handleDownloadMarkdown = () => {
    const slug = brief.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "brief";
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Sheet
      open={Boolean(format)}
      onClose={onClose}
      title={`Preview: ${title}`}
      description="Inspect the exact message before copying or sharing."
    >
      <div className="space-y-4">
        <pre className="rounded-[14px] p-4 bg-[var(--surface)] border border-[var(--separator)] text-[13px] leading-relaxed text-[var(--label)] whitespace-pre-wrap break-words font-mono max-h-[50vh] overflow-y-auto">
          {content}
        </pre>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {format === "markdown" && (
            <Button variant="secondary" onClick={handleDownloadMarkdown}>
              <Download className="w-4 h-4" aria-hidden="true" />
              Download .md
            </Button>
          )}
          <Button
            variant="primary"
            onClick={() => {
              onCopy(title, content);
              onClose();
            }}
          >
            <Copy className="w-4 h-4" aria-hidden="true" />
            Copy to Clipboard
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
