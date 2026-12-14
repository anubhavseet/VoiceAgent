import { useCallback, useEffect, useState } from "react";
import { api, getToken, setToken } from "./lib/api";
import { useAgentSocket } from "./lib/socket";
import { ApprovalRequest, QueuedTask, UsageSummary, User, UserProfile } from "./types";
import { AuthScreen } from "./components/AuthScreen";
import { NavTab, Sidebar } from "./components/Sidebar";
import { HitlQueue } from "./components/HitlQueue";
import { TaskTimeline } from "./components/TaskTimeline";
import { DataVaultView } from "./components/DataVaultView";
import { UsageView } from "./components/UsageView";
import { SettingsView } from "./components/SettingsView";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>("command");
  const [profile, setProfile] = useState<UserProfile>({});
  const [usage, setUsage] = useState<UsageSummary | null>(null);

  const { connected, approvals, setApprovals, tasks, setTasks } = useAgentSocket(
    Boolean(user)
  );

  const loadWorkspaceData = useCallback(async () => {
    const [prof, usg, tsk, app] = await Promise.all([
      api<UserProfile>("/profile"),
      api<UsageSummary>("/usage"),
      api<QueuedTask[]>("/tasks"),
      api<ApprovalRequest[]>("/tasks/approvals/pending")
    ]);
    setProfile(prof || {});
    setUsage(usg);
    setTasks(tsk || []);
    setApprovals(app || []);
  }, [setApprovals, setTasks]);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api<User>("/auth/me")
      .then((me) => {
        setUser(me);
        return loadWorkspaceData();
      })
      .catch(() => {
        setToken("");
        setUser(null);
      })
      .finally(() => setBooting(false));
  }, [loadWorkspaceData]);

  async function handleAuthSuccess(loggedInUser: User) {
    setUser(loggedInUser);
    await loadWorkspaceData();
  }

  async function handleResolveApproval(
    approvalId: string,
    approved: boolean,
    editedPayload?: Record<string, unknown>
  ) {
    await api(`/tasks/approvals/${approvalId}`, {
      method: "POST",
      body: JSON.stringify({ approved, editedPayload })
    });
    setApprovals((prev) => prev.filter((a) => a.approvalId !== approvalId));
  }

  async function handleCancelTask(taskId: string) {
    await api(`/tasks/${taskId}/cancel`, { method: "POST" });
  }

  async function handleCancelAll() {
    await api("/tasks/cancel-all", { method: "POST" });
  }

  async function handleSaveProfile(updated: UserProfile) {
    const saved = await api<UserProfile>("/profile", {
      method: "PUT",
      body: JSON.stringify(updated)
    });
    setProfile(saved);
  }

  async function handleSwitchPlan(plan: "free" | "pro") {
    const updated = await api<UsageSummary>("/usage/plan", {
      method: "POST",
      body: JSON.stringify({ plan })
    });
    setUsage(updated);
  }

  async function handleUpdatePreferences(patch: {
    hitlLevel?: number;
    alwaysListenEnabled?: boolean;
  }) {
    const updated = await api<Partial<User>>("/auth/preferences", {
      method: "PATCH",
      body: JSON.stringify(patch)
    });
    setUser((prev) => (prev ? { ...prev, ...updated } : prev));
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center text-sm text-ink-muted">
        Loading VoiceAgent workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onSuccess={handleAuthSuccess} />;
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col md:flex-row">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        connected={connected}
        pendingCount={approvals.length}
        userEmail={user.email}
        plan={usage?.plan || user.subscriptionPlan || "free"}
        onEnableNotifications={() => {
          if (typeof Notification !== "undefined" && Notification.requestPermission) {
            void Notification.requestPermission();
          }
        }}
        onLogout={() => {
          setToken("");
          setUser(null);
        }}
      />

      <main className="flex-1 p-6 lg:p-10 max-w-5xl space-y-8">
        {activeTab === "command" && (
          <>
            <HitlQueue approvals={approvals} onResolve={handleResolveApproval} />
            <TaskTimeline
              tasks={tasks}
              onCancelTask={handleCancelTask}
              onCancelAll={handleCancelAll}
            />
          </>
        )}

        {activeTab === "vault" && (
          <DataVaultView profile={profile} onSave={handleSaveProfile} />
        )}

        {activeTab === "usage" && usage && (
          <UsageView usage={usage} onSwitchPlan={handleSwitchPlan} />
        )}

        {activeTab === "settings" && (
          <SettingsView
            hitlLevel={user.hitlLevel || 2}
            alwaysListenEnabled={Boolean(user.alwaysListenEnabled)}
            onUpdatePreferences={handleUpdatePreferences}
          />
        )}
      </main>
    </div>
  );
}
