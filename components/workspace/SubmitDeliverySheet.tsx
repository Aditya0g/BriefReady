"use client";

import React, { useRef, useState } from "react";
import { Link2, Loader2, Paperclip, Upload, X } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { useApp } from "@/components/AppProvider";
import type { ChatAttachment } from "@/lib/types";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SubmitDeliverySheet({
  open,
  onClose,
  orderCode,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  orderCode: string;
  onSubmit: (note: string, attachments: ChatAttachment[]) => Promise<void>;
}) {
  const { session, showToast } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const [linkInput, setLinkInput] = useState("");
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const base: ChatAttachment = {
      name: file.name,
      size: formatFileSize(file.size),
      mimeType: file.type || undefined,
    };

    if (file.size > 4 * 1024 * 1024) {
      showToast("File is over 4 MB — attached as name only, or paste a link.", "warning");
      setAttachments((prev) => [...prev, base]);
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const headers: Record<string, string> = {};
      if (session?.token) {
        headers.Authorization = `Bearer ${session.token}`;
      }
      const res = await fetch("/api/upload", {
        method: "POST",
        headers,
        body: formData,
      });
      if (res.ok) {
        const data = (await res.json()) as { attachment?: ChatAttachment };
        setAttachments((prev) => [...prev, data.attachment ?? base]);
      } else {
        setAttachments((prev) => [...prev, base]);
      }
    } catch {
      setAttachments((prev) => [...prev, base]);
    } finally {
      setUploading(false);
    }
  };

  const handleAddLink = () => {
    const clean = linkInput.trim();
    if (!clean) return;
    const label = clean.replace(/^https?:\/\//i, "").slice(0, 48);
    setAttachments((prev) => [
      ...prev,
      {
        name: label || clean,
        size: "Link",
        url: /^https?:\/\//i.test(clean) ? clean : `https://${clean}`,
        mimeType: "text/uri-list",
      },
    ]);
    setLinkInput("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    try {
      await onSubmit(note.trim(), attachments);
      setNote("");
      setAttachments([]);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={`Submit Delivery · ${orderCode}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="delivery-note"
            className="block text-[13px] font-medium text-[var(--label)]"
          >
            Delivery Summary
          </label>
          <Textarea
            id="delivery-note"
            rows={4}
            placeholder="Summarize completed deliverables and preview links…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              placeholder="Staging or Figma URL…"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddLink();
                }
              }}
            />
            <Button type="button" variant="secondary" onClick={handleAddLink}>
              <Link2 className="w-4 h-4" aria-hidden="true" />
              Add
            </Button>
          </div>

          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--separator)] text-[12.5px] font-medium text-[var(--label)] hover:opacity-85 disabled:opacity-60 cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {uploading ? "Uploading…" : "Upload File"}
          </button>

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {attachments.map((att, idx) => (
                <span
                  key={`${att.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-2)] border border-[var(--separator)] text-[12.5px] text-[var(--label)]"
                >
                  <Paperclip className="w-3 h-3 text-[var(--label-3)]" aria-hidden="true" />
                  <span className="max-w-[180px] truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove ${att.name}`}
                    className="hover:text-[var(--status-review-fg)] cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !note.trim()}>
            Submit for Review
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
