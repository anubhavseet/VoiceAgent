import { FormEvent, useState } from "react";
import { Mic, ShieldCheck, Layers } from "lucide-react";
import { api, getApiBase, setApiBase, setToken } from "../lib/api";
import { User } from "../types";

interface AuthScreenProps {
  onSuccess: (user: User) => void;
}

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [backendUrl, setBackendUrl] = useState(getApiBase());
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    setApiBase(backendUrl);

    try {
      const payload =
        mode === "register"
          ? { email: email.trim(), password, name: name.trim() }
          : { email: email.trim(), password };
      const res = await api<{ accessToken: string; user: User }>(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      setToken(res.accessToken);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col lg:flex-row">
      {/* Left editorial brand column */}
      <div className="lg:w-5/12 border-b lg:border-b-0 lg:border-r border-hairline bg-inset/60 p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-surface border border-hairline text-xs font-medium text-ink">
            <span className="w-2 h-2 rounded-full bg-signal" />
            VoiceAgent Studio
          </div>

          <h1 className="mt-8 font-display text-4xl lg:text-5xl font-medium tracking-tight text-ink leading-[1.1]">
            Your browser co-pilot, kept under human command.
          </h1>
          <p className="mt-4 text-ink-muted text-base max-w-md leading-relaxed">
            Manage your User Data Vault, review high-risk actions before they execute, and monitor parallel browser tasks in real time.
          </p>
        </div>

        <div className="mt-10 space-y-4 border-t border-hairline pt-6">
          <div className="flex items-start gap-3">
            <Mic className="w-4 h-4 text-signal mt-0.5 shrink-0" />
            <div className="text-sm">
              <span className="font-semibold text-ink">Hands-free voice &amp; instant interrupt</span>
              <p className="text-ink-muted">Say "stop all" or "cancel task 2" anytime.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-emerald mt-0.5 shrink-0" />
            <div className="text-sm">
              <span className="font-semibold text-ink">4-level HITL approval gate</span>
              <p className="text-ink-muted">Edit form values inline before anything submits.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Layers className="w-4 h-4 text-amber mt-0.5 shrink-0" />
            <div className="text-sm">
              <span className="font-semibold text-ink">Authenticated local tab isolation</span>
              <p className="text-ink-muted">Runs inside your active browser session—no cloud CAPTCHAs.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right auth form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md bg-surface border border-hairline rounded-2xl p-8">
          <div className="flex items-center justify-between border-b border-hairline pb-4 mb-6">
            <h2 className="font-display text-2xl font-medium text-ink">
              {mode === "login" ? "Sign in to workspace" : "Create your account"}
            </h2>
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError("");
              }}
              className="text-xs font-semibold text-signal hover:underline"
            >
              {mode === "login" ? "Create account" : "Sign in instead"}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1.5">
                Backend API URL
              </label>
              <input
                type="url"
                value={backendUrl}
                onChange={(e) => setBackendUrl(e.target.value)}
                required
                className="w-full rounded-lg border border-hairline bg-inset/50 px-3 py-2 text-sm font-mono text-ink focus:outline-none focus:border-ink"
              />
            </div>

            {mode === "register" && (
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1.5">
                Email address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@domain.com"
                className="w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="At least 6 characters"
                className="w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-signal bg-signal/10 border border-signal/30 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-signal text-white font-semibold text-sm py-2.5 hover:opacity-95 transition disabled:opacity-50"
            >
              {loading ? "Connecting..." : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
