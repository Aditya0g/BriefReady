"use client";

import React from "react";
import {
  FileText,
  Mail,
  MessageCircle,
  Reply,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * Floating Liquid Glass bottom toolbar (Apple HIG).
 */
export function ExportBar({
  onCopyWhatsApp,
  onCopyEmail,
  onCopyMarkdown,
  onOpenReply,
  onClearWorkspace,
}: {
  onCopyWhatsApp: () => void;
  onCopyEmail: () => void;
  onCopyMarkdown: () => void;
  onOpenReply: () => void;
  onClearWorkspace: () => void;
}) {
  return (
    <div className="fixed bottom-4 inset-x-0 z-30 px-3 sm:px-6 pointer-events-none">
      <div
        role="toolbar"
        aria-label="Brief export and workspace actions"
        className="pointer-events-auto mx-auto max-w-[920px] glass rounded-full px-2.5 py-2 flex items-center justify-between gap-2 overflow-x-auto"
      >
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" onClick={onCopyWhatsApp}>
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>WhatsApp</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={onCopyEmail}>
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Email</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={onCopyMarkdown}>
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Markdown</span>
          </Button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="sm" variant="primary" onClick={onOpenReply}>
            <Reply className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Client Reply</span>
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={onClearWorkspace}
            aria-label="Clear workspace"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Clear Workspace</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
