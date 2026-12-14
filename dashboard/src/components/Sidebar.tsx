import { Activity, Database, BarChart3, Sliders, LogOut, Bell } from "lucide-react";

export type NavTab = "command" | "vault" | "usage" | "settings";

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  connected: boolean;
  pendingCount: number;
  userEmail: string;
  plan: string;
  onEnableNotifications: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Activity }> = [
  { id: "command", label: "Command Center", icon: Activity },
  { id: "vault", label: "Data Vault", icon: Database },
  { id: "usage", label: "Usage & Plan", icon: BarChart3 },
  { id: "settings", label: "HITL & Voice", icon: Sliders }
];

export function Sidebar({
  activeTab,
  onSelectTab,
  connected,
  pendingCount,
  userEmail,
  plan,
  onEnableNotifications,
  onLogout
}: SidebarProps) {
  return (
    <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-hairline bg-inset/50 flex flex-col justify-between p-5">
      <div>
        <div className="flex items-center justify-between pb-5 border-b border-hairline">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                connected ? "bg-emerald" : "bg-ink-muted/50"
              }`}
              title={connected ? "Live WebSocket connected" : "Disconnected"}
            />
            <span className="font-display text-xl font-medium tracking-tight text-ink">
              VoiceAgent
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase px-2 py-0.5 rounded-full border border-hairline bg-surface text-ink-muted">
            {plan}
          </span>
        </div>

        <nav className="mt-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? "bg-surface text-ink border border-hairline"
                    : "text-ink-muted hover:text-ink hover:bg-surface/60"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? "text-signal" : ""}`} />
                  {item.label}
                </span>
                {item.id === "command" && pendingCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-signal text-white tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 pt-5 border-t border-hairline space-y-3">
        <button
          type="button"
          onClick={onEnableNotifications}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-hairline bg-surface text-xs font-medium text-ink hover:bg-inset transition"
        >
          <Bell className="w-3.5 h-3.5 text-amber" />
          Enable desktop alerts
        </button>

        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs text-ink-muted truncate" title={userEmail}>
            {userEmail}
          </span>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="p-1.5 rounded-md text-ink-muted hover:text-signal hover:bg-surface transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
