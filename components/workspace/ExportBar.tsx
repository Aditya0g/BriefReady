"use client";

import React, { useState } from "react";
import {
  FileText,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Reply,
  Send,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import type { UserRole } from "@/lib/types";

export type ExportFormat = "whatsapp" | "email" | "markdown";

/**
 * Floating Liquid Glass bottom toolbar (Apple HIG).
 * Desktop: full action strip. Mobile (<640px): compact primary CTA + Action Sheet (zero clipping).
 */
export function ExportBar({
  role,
  onPreviewExport,
  onOpenShare,
  onOpenReply,
  onClearWorkspace,
}: {
  role: UserRole;
  onPreviewExport: (format: ExportFormat) => void;
  onOpenShare: () => void;
  onOpenReply: () => void;
  onClearWorkspace: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  const shareLabel = role === "giver" ? "Share Answers Link" : "Send Questions Link";

  return (
    <>
      <div className="fixed bottom-4 inset-x-0 z-30 px-3 sm:px-6 pointer-events-none">
        {/* Desktop bar */}
        <div
          role="toolbar"
          aria-label="Brief export and workspace actions"
          className="hidden lg:flex pointer-events-auto mx-auto max-w-[1040px] glass rounded-full px-2.5 py-2 items-center justify-between gap-2"
        >
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onPreviewExport("whatsapp")}
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>WhatsApp</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onPreviewExport("email")}
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Email</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onPreviewExport("markdown")}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Markdown</span>
            </Button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button size="sm" variant="tinted" onClick={onOpenShare}>
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{shareLabel}</span>
            </Button>
            {role === "doer" && (
              <Button size="sm" variant="primary" onClick={onOpenReply}>
                <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Client Reply</span>
              </Button>
            )}
            <Button
              size="sm"
              variant="destructive"
              onClick={onClearWorkspace}
              aria-label="Clear workspace"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Clear</span>
            </Button>
          </div>
        </div>

        {/* Mobile & tablet compact bar (zero overflow clipping) */}
        <div
          role="toolbar"
          aria-label="Brief actions"
          className="flex lg:hidden pointer-events-auto mx-auto max-w-[440px] glass rounded-full px-2 py-2 items-center gap-2"
        >
          <Button
            variant="primary"
            className="flex-1 min-h-[44px]"
            onClick={role === "giver" ? onOpenShare : onOpenReply}
          >
            {role === "giver" ? (
              <>
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{shareLabel}</span>
              </>
            ) : (
              <>
                <Reply className="w-4 h-4" aria-hidden="true" />
                <span>Add Reply</span>
              </>
            )}
          </Button>
          <Button
            variant="secondary"
            className="min-h-[44px] px-4 shrink-0"
            aria-label="Export and more actions"
            onClick={() => setMoreOpen(true)}
          >
            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>More</span>
          </Button>
        </div>
      </div>

      {/* Mobile Action Sheet */}
      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        variant="action"
        title="Export & Actions"
        description="Preview before copying, share a link, or reset this workspace."
      >
        <div className="space-y-2 pb-2">
          {role === "doer" && (
            <Button
              variant="tinted"
              className="w-full justify-start"
              onClick={() => {
                setMoreOpen(false);
                onOpenShare();
              }}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{shareLabel}</span>
            </Button>
          )}
          <Button
            variant="secondary"
            className="w-full justify-start"
            onClick={() => {
              setMoreOpen(false);
              onPreviewExport("whatsapp");
            }}
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>Preview WhatsApp Message</span>
          </Button>
          <Button
            variant="secondary"
            className="w-full justify-start"
            onClick={() => {
              setMoreOpen(false);
              onPreviewExport("email");
            }}
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>Preview Formal Email</span>
          </Button>
          <Button
            variant="secondary"
            className="w-full justify-start"
            onClick={() => {
              setMoreOpen(false);
              onPreviewExport("markdown");
            }}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>Preview &amp; Download Markdown</span>
          </Button>
          <div className="pt-2 border-t border-[var(--separator)]">
            <Button
              variant="destructive"
              className="w-full justify-start"
              onClick={() => {
                setMoreOpen(false);
                onClearWorkspace();
              }}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Clear Workspace</span>
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
