import { UsageSummary } from "../types";

interface UsageViewProps {
  usage: UsageSummary;
  onSwitchPlan: (plan: "free" | "pro") => Promise<void>;
}

export function UsageView({ usage, onSwitchPlan }: UsageViewProps) {
  const tokenCap = usage.plan === "pro" ? 2_000_000 : 100_000;

  const meters = [
    {
      label: "Tasks executed",
      value: usage.usage.tasksExecuted,
      max: usage.limits.maxTasksPerMonth,
      unit: "tasks"
    },
    {
      label: "Voice transcription",
      value: usage.usage.voiceSecondsUsed,
      max: usage.limits.maxVoiceSecondsPerMonth,
      unit: "sec"
    },
    {
      label: "LLM tokens",
      value: usage.usage.llmTokensUsed,
      max: tokenCap,
      unit: "tokens"
    }
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline pb-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-ink">
            Usage &amp; Subscription
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Billing period <span className="font-mono">{usage.period}</span> · Up to{" "}
            <span className="font-mono font-semibold text-ink">
              {usage.limits.maxParallelTasks}
            </span>{" "}
            parallel browser tabs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSwitchPlan("free")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
              usage.plan === "free"
                ? "bg-ink text-white border-ink"
                : "bg-surface text-ink border-hairline hover:bg-inset"
            }`}
          >
            Free plan
          </button>
          <button
            type="button"
            onClick={() => onSwitchPlan("pro")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
              usage.plan === "pro"
                ? "bg-signal text-white border-signal"
                : "bg-surface text-ink border-hairline hover:bg-inset"
            }`}
          >
            Pro plan
          </button>
        </div>
      </div>

      <div className="bg-surface border border-hairline rounded-xl p-6 space-y-5">
        {meters.map((m) => {
          const pct = Math.min(100, Math.round((m.value / m.max) * 100));
          return (
            <div key={m.label} className="space-y-2">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium text-ink">{m.label}</span>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {m.value.toLocaleString()} / {m.max.toLocaleString()} {m.unit}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-inset overflow-hidden">
                <div
                  className="h-full rounded-full bg-signal transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
