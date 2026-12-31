"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldAlert,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { SmartImage } from "@/components/ui/SmartImage";
import { AuthGuard } from "@/components/nav/AuthGuard";
import { SubmitDeliverySheet } from "@/components/workspace/SubmitDeliverySheet";
import type { MarketplaceOrder, OrderStatus } from "@/lib/types";

type TabValue = "all" | OrderStatus;

function statusStyles(status: OrderStatus): {
  bg: string;
  fg: string;
  icon: React.ReactNode;
} {
  switch (status) {
    case "completed":
      return {
        bg: "var(--status-confirmed-bg)",
        fg: "var(--status-confirmed-fg)",
        icon: <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />,
      };
    case "review":
      return {
        bg: "var(--status-unclear-bg)",
        fg: "var(--status-unclear-fg)",
        icon: <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />,
      };
    case "proposed":
    case "active":
      return {
        bg: "var(--accent-soft)",
        fg: "var(--accent)",
        icon: <Clock className="w-3.5 h-3.5" aria-hidden="true" />,
      };
    default:
      return {
        bg: "var(--separator)",
        fg: "var(--label-2)",
        icon: <FileText className="w-3.5 h-3.5" aria-hidden="true" />,
      };
  }
}

function OrdersContent() {
  const router = useRouter();
  const { role, orders, threads, updateOrderStatus, openSellerChat, showToast } =
    useApp();
  const isDoer = role === "doer";

  const [tab, setTab] = useState<TabValue>("all");
  const [revisionOrder, setRevisionOrder] = useState<MarketplaceOrder | null>(
    null
  );
  const [revisionNote, setRevisionNote] = useState("");
  const [deliveryOrder, setDeliveryOrder] = useState<MarketplaceOrder | null>(
    null
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      proposed: orders.filter((o) => o.status === "proposed").length,
      active: orders.filter((o) => o.status === "active").length,
      review: orders.filter((o) => o.status === "review").length,
      completed: orders.filter((o) => o.status === "completed").length,
      draft: orders.filter((o) => o.status === "draft").length,
      escrow: orders
        .filter((o) => o.status === "active" || o.status === "review")
        .reduce((sum, o) => sum + o.price, 0),
    }),
    [orders]
  );

  const filtered = useMemo(
    () => (tab === "all" ? orders : orders.filter((o) => o.status === tab)),
    [orders, tab]
  );

  const handleApprove = async (order: MarketplaceOrder) => {
    setBusyId(order.id);
    try {
      const updated = await updateOrderStatus(order.id, "approve");
      if (updated) showToast(`${order.code} approved`, "success");
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptProposal = async (order: MarketplaceOrder) => {
    setBusyId(order.id);
    try {
      const updated = await updateOrderStatus(order.id, "accept_proposal");
      if (updated) showToast(`${order.code} started`, "success");
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionOrder) return;
    setBusyId(revisionOrder.id);
    try {
      const updated = await updateOrderStatus(
        revisionOrder.id,
        "request_revision",
        { note: revisionNote.trim() }
      );
      if (updated) {
        showToast("Revision requested", "info");
        setRevisionOrder(null);
        setRevisionNote("");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleMessage = async (order: MarketplaceOrder) => {
    const existing = threads.find(
      (t) =>
        t.orderId === order.id ||
        (order.briefId && t.briefId === order.briefId)
    );
    if (existing) {
      router.push(`/messages?thread=${encodeURIComponent(existing.id)}`);
      return;
    }
    const thread = await openSellerChat({
      sellerName: order.sellerName,
      sellerAvatar: order.sellerAvatar,
      clientName: order.clientName,
      serviceId: order.serviceId,
      briefId: order.briefId,
      isSpecialist: !order.briefId,
    });
    router.push(
      thread ? `/messages?thread=${encodeURIComponent(thread.id)}` : "/messages"
    );
  };

  return (
    <div className="max-w-[1040px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[30px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            Orders
          </h1>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[12px] font-medium text-[var(--label-2)]">
            {isDoer ? "Task Doer" : "Task Giver"}
          </span>
        </div>
        <Link
          href={isDoer ? "/dashboard" : "/explore"}
          className="inline-flex items-center justify-center h-[36px] px-4 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[13.5px] font-medium hover:bg-[var(--accent-hover)] transition-hig"
        >
          {isDoer ? "Open Briefs" : "Browse Talent"}
        </Link>
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Active", value: String(counts.active) },
          { label: "In Review", value: String(counts.review) },
          { label: "Completed", value: String(counts.completed) },
          { label: "In Escrow", value: `$${counts.escrow.toLocaleString()}` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="surface-card rounded-[16px] px-4 py-3.5 space-y-1"
          >
            <p className="text-[12px] font-medium text-[var(--label-3)]">
              {kpi.label}
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--label)] tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      <SegmentedControl<TabValue>
        ariaLabel="Order status filter"
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: `All (${orders.length})` },
          ...(counts.proposed > 0
            ? [{ value: "proposed" as TabValue, label: `Proposed (${counts.proposed})` }]
            : []),
          { value: "active", label: `Active (${counts.active})` },
          { value: "review", label: `In Review (${counts.review})` },
          { value: "completed", label: `Completed (${counts.completed})` },
          { value: "draft", label: `Drafts (${counts.draft})` },
        ]}
      />

      {filtered.length === 0 ? (
        <div className="surface-card rounded-[18px] p-12 text-center">
          <p className="text-[15px] font-semibold text-[var(--label)]">
            No orders
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const st = statusStyles(order.status);
            const totalTasks = order.milestones?.length ?? 0;
            const doneTasks = order.milestones?.filter((m) => m.done).length ?? 0;

            return (
              <article
                key={order.id}
                className="surface-card rounded-[18px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <SmartImage
                  src={order.image}
                  alt={order.title}
                  className="w-full sm:w-[96px] h-[140px] sm:h-[72px] rounded-[12px] object-cover shrink-0"
                />

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-mono text-[var(--label-3)]">
                      {order.code}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-semibold"
                      style={{ backgroundColor: st.bg, color: st.fg }}
                    >
                      {st.icon}
                      {order.statusLabel}
                    </span>
                    {totalTasks > 0 && (
                      <span className="text-[12px] text-[var(--label-3)] tabular-nums">
                        {doneTasks}/{totalTasks} tasks
                      </span>
                    )}
                  </div>

                  <h2 className="text-[16px] font-semibold text-[var(--label)] truncate">
                    {order.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--label-2)]">
                    <span>{isDoer ? order.clientName || "Client" : order.sellerName}</span>
                    <span>·</span>
                    <span>{order.tierLabel}</span>
                    <span>·</span>
                    <span>{order.dueLabel}</span>
                    <span>·</span>
                    <span className="font-semibold text-[var(--label)] tabular-nums">
                      ${order.price}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {order.briefId && (
                    <Link
                      href={`/workspace/${order.briefId}?tab=work`}
                      className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-full border border-[var(--separator-strong)] text-[12.5px] font-medium text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig"
                    >
                      <FileText className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                      {isDoer ? "Workspace" : "Brief"}
                    </Link>
                  )}

                  {order.status === "proposed" && !isDoer && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busyId === order.id}
                      onClick={() => void handleAcceptProposal(order)}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Accept (${order.price})
                    </Button>
                  )}

                  {order.status === "active" && isDoer && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busyId === order.id}
                      onClick={() => setDeliveryOrder(order)}
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      Submit Delivery
                    </Button>
                  )}

                  {order.status === "review" && !isDoer && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === order.id}
                        onClick={() => setRevisionOrder(order)}
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        Revision
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busyId === order.id}
                        onClick={() => void handleApprove(order)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Approve
                      </Button>
                    </>
                  )}

                  {order.status === "review" && isDoer && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setDeliveryOrder(order)}
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      Update Delivery
                    </Button>
                  )}

                  {order.status === "draft" ? (
                    <Link
                      href={`/checkout/${order.serviceId}`}
                      className="inline-flex items-center h-[34px] px-3.5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[12.5px] font-medium hover:bg-[var(--accent-hover)] transition-hig"
                    >
                      Resume
                    </Link>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleMessage(order)}
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      Message
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Sheet
        open={Boolean(revisionOrder)}
        onClose={() => setRevisionOrder(null)}
        title={`Request Revision · ${revisionOrder?.code ?? ""}`}
      >
        <form onSubmit={handleSubmitRevision} className="space-y-4">
          <Textarea
            rows={4}
            aria-label="Revision notes"
            placeholder="Describe what needs updating…"
            value={revisionNote}
            onChange={(e) => setRevisionNote(e.target.value)}
          />
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setRevisionOrder(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={busyId === revisionOrder?.id}
            >
              Send Request
            </Button>
          </div>
        </form>
      </Sheet>

      {deliveryOrder && (
        <SubmitDeliverySheet
          open={Boolean(deliveryOrder)}
          onClose={() => setDeliveryOrder(null)}
          orderCode={deliveryOrder.code}
          onSubmit={async (note, attachments) => {
            const ok = await updateOrderStatus(deliveryOrder.id, "submit_delivery", {
              note,
              deliveryAttachments: attachments,
            });
            if (ok) showToast(`${deliveryOrder.code} submitted`, "success");
          }}
        />
      )}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1040px] mx-auto px-6 py-12 text-[var(--label-3)] text-[14px]">
          Loading…
        </div>
      }
    >
      <AuthGuard>
        <OrdersContent />
      </AuthGuard>
    </Suspense>
  );
}
