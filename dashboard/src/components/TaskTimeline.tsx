import { Square, OctagonX } from "lucide-react";
import { QueuedTask } from "../types";

interface TaskTimelineProps {
  tasks: QueuedTask[];
  onCancelTask: (taskId: string) => Promise<void>;
  onCancelAll: () => Promise<void>;
}

const STATUS_STYLE: Record<QueuedTask["status"], string> = {
  queued: "bg-inset text-ink-muted border-hairline",
  running: "bg-amber/15 text-amber border-amber/30",
  awaiting_approval: "bg-signal/15 text-signal border-signal/30",
  completed: "bg-emerald/15 text-emerald border-emerald/30",
  cancelled: "bg-inset text-ink-muted border-hairline",
  failed: "bg-signal/15 text-signal border-signal/30"
};

export function TaskTimeline({ tasks, onCancelTask, onCancelAll }: TaskTimelineProps) {
  const hasActive = tasks.some((t) =>
    ["queued", "running", "awaiting_approval"].includes(t.status)
  );

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-medium text-ink">
            Live task queue
          </h2>
          <p className="text-xs text-ink-muted">
            Tasks run in isolated browser tabs and stream step-by-step progress.
          </p>
        </div>

        {hasActive && (
          <button
            type="button"
            onClick={onCancelAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-signal/40 bg-signal/10 text-signal text-xs font-semibold hover:bg-signal/15 transition"
          >
            <OctagonX className="w-3.5 h-3.5" />
            Stop all
          </button>
        )}
      </div>

      {tasks.length === 0 ? (
        <div className="bg-surface border border-hairline rounded-xl p-6 text-sm text-ink-muted">
          No tasks queued yet. Speak a command or run a prompt from the Extension Side Panel.
        </div>
      ) : (
        <div className="bg-surface border border-hairline rounded-xl divide-y divide-hairline">
          {tasks.map((task) => {
            const canCancel = ["queued", "running", "awaiting_approval"].includes(
              task.status
            );
            return (
              <div
                key={task.taskId}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
                      #{task.taskNumber}
                    </span>
                    <span className="text-sm font-semibold text-ink truncate">
                      {task.prompt}
                    </span>
                    {task.tabId !== undefined && (
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-inset text-ink-muted">
                        tab {task.tabId}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-muted truncate">
                    {task.lastStep || task.summary || "Waiting..."}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono text-[11px] px-2.5 py-0.5 rounded-full border ${
                      STATUS_STYLE[task.status]
                    }`}
                  >
                    {task.status.replace("_", " ")}
                  </span>
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => onCancelTask(task.taskId)}
                      title="Cancel task"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-hairline text-xs font-medium text-ink hover:border-signal hover:text-signal transition"
                    >
                      <Square className="w-3 h-3" />
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
