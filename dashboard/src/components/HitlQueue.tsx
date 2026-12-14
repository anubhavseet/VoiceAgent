import { useState } from "react";
import { ShieldAlert, Check, X } from "lucide-react";
import { ApprovalRequest } from "../types";

interface HitlQueueProps {
  approvals: ApprovalRequest[];
  onResolve: (
    approvalId: string,
    approved: boolean,
    editedPayload?: Record<string, unknown>
  ) => Promise<void>;
}

interface EditableField {
  elementId: number;
  fieldLabel: string;
  value: string;
}

function ApprovalCard({
  item,
  onResolve
}: {
  item: ApprovalRequest;
  onResolve: HitlQueueProps["onResolve"];
}) {
  const initialFields = Array.isArray(item.payload?.fields)
    ? (item.payload.fields as EditableField[])
    : null;
  const [fields, setFields] = useState<EditableField[] | null>(initialFields);
  const [busy, setBusy] = useState(false);

  const riskBadge =
    item.risk === "high"
      ? "bg-signal/15 text-signal border-signal/30"
      : item.risk === "medium"
        ? "bg-amber/15 text-amber border-amber/30"
        : "bg-emerald/15 text-emerald border-emerald/30";

  async function handleAction(approved: boolean) {
    setBusy(true);
    try {
      const editedPayload =
        approved && fields ? { ...item.payload, fields } : undefined;
      await onResolve(item.approvalId, approved, editedPayload);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-surface border border-hairline rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ShieldAlert
            className={`w-4 h-4 ${
              item.risk === "high" ? "text-signal" : "text-amber"
            }`}
          />
          <span className="font-mono text-sm font-semibold text-ink">
            {item.actionName}
          </span>
          {item.tabId !== undefined && (
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-inset text-ink-muted">
              tab #{item.tabId}
            </span>
          )}
        </div>
        <span
          className={`font-mono text-[11px] font-semibold uppercase px-2.5 py-0.5 rounded-full border ${riskBadge}`}
        >
          {item.risk} risk
        </span>
      </div>

      <p className="text-sm text-ink leading-relaxed">{item.summary}</p>

      {/* Inline editable form fields when approving fill_form */}
      {fields && fields.length > 0 && (
        <div className="bg-inset/60 border border-hairline rounded-lg p-3.5 space-y-2.5">
          <div className="text-xs font-medium text-ink-muted">
            Review or edit values before filling:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {fields.map((field, idx) => (
              <div key={`${field.elementId}-${idx}`}>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  {field.fieldLabel}
                </label>
                <input
                  type="text"
                  value={field.value}
                  onChange={(e) => {
                    const next = [...fields];
                    next[idx] = { ...field, value: e.target.value };
                    setFields(next);
                  }}
                  className="w-full rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-xs text-ink focus:outline-none focus:border-ink"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleAction(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-signal text-white text-xs font-semibold hover:opacity-95 transition disabled:opacity-50"
        >
          <Check className="w-3.5 h-3.5" />
          Approve action
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleAction(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-hairline bg-surface text-ink text-xs font-semibold hover:bg-inset transition disabled:opacity-50"
        >
          <X className="w-3.5 h-3.5" />
          Reject
        </button>
      </div>
    </div>
  );
}

export function HitlQueue({ approvals, onResolve }: HitlQueueProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-2xl font-medium text-ink">
          Pending approvals
        </h2>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {approvals.length} awaiting decision
        </span>
      </div>

      {approvals.length === 0 ? (
        <div className="bg-surface border border-hairline rounded-xl p-6 text-sm text-ink-muted">
          No pending approvals. High-risk clicks, form submissions, and payments will pause here for your review.
        </div>
      ) : (
        <div className="space-y-3">
          {approvals.map((item) => (
            <ApprovalCard key={item.approvalId} item={item} onResolve={onResolve} />
          ))}
        </div>
      )}
    </section>
  );
}
