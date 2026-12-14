interface SettingsViewProps {
  hitlLevel: number;
  alwaysListenEnabled: boolean;
  onUpdatePreferences: (patch: {
    hitlLevel?: number;
    alwaysListenEnabled?: boolean;
  }) => Promise<void>;
}

const HITL_LEVELS = [
  {
    level: 1,
    title: "Level 1 — Autonomous",
    desc: "Auto-approve almost everything; pause only on high-risk deletes, payments, or passwords."
  },
  {
    level: 2,
    title: "Level 2 — Balanced (Recommended)",
    desc: "Auto-run navigation and reading; pause on form fills, submits, auth, and payments."
  },
  {
    level: 3,
    title: "Level 3 — Plan Approval",
    desc: "Require approval of the initial multi-step plan before execution begins."
  },
  {
    level: 4,
    title: "Level 4 — Strict",
    desc: "Pause before every state-changing click, form fill, or navigation."
  }
];

export function SettingsView({
  hitlLevel,
  alwaysListenEnabled,
  onUpdatePreferences
}: SettingsViewProps) {
  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-hairline pb-4">
        <h1 className="font-display text-3xl font-medium text-ink">
          HITL &amp; Voice Controls
        </h1>
        <p className="text-sm text-ink-muted mt-1">
          Choose how strictly VoiceAgent pauses for your confirmation before acting in your browser.
        </p>
      </div>

      <div className="space-y-2.5">
        {HITL_LEVELS.map((item) => {
          const active = hitlLevel === item.level;
          return (
            <button
              key={item.level}
              type="button"
              onClick={() => onUpdatePreferences({ hitlLevel: item.level })}
              className={`w-full text-left p-4 rounded-xl border transition ${
                active
                  ? "bg-surface border-signal"
                  : "bg-surface/70 border-hairline hover:bg-surface"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">{item.title}</span>
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    active ? "border-signal" : "border-hairline"
                  }`}
                >
                  {active && <span className="w-2 h-2 rounded-full bg-signal" />}
                </span>
              </div>
              <p className="text-xs text-ink-muted mt-1">{item.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="bg-surface border border-hairline rounded-xl p-5 flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-semibold text-ink">
            Always-on background microphone
          </div>
          <p className="text-xs text-ink-muted mt-0.5">
            Syncs your preference with the Extension Side Panel listener.
          </p>
        </div>
        <input
          type="checkbox"
          checked={alwaysListenEnabled}
          onChange={(e) =>
            onUpdatePreferences({ alwaysListenEnabled: e.target.checked })
          }
          className="w-4 h-4 accent-signal cursor-pointer"
        />
      </div>
    </div>
  );
}
