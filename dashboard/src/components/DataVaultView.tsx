import { FormEvent, useState } from "react";
import { Plus, Trash2, Check } from "lucide-react";
import { UserProfile } from "../types";

interface DataVaultViewProps {
  profile: UserProfile;
  onSave: (updated: UserProfile) => Promise<void>;
}

const STANDARD_FIELDS: Array<{
  key: keyof Omit<UserProfile, "customFields" | "resumeSummary">;
  label: string;
  placeholder: string;
}> = [
  { key: "fullName", label: "Full name", placeholder: "Ada Lovelace" },
  { key: "email", label: "Email", placeholder: "ada@example.com" },
  { key: "phone", label: "Phone", placeholder: "+1 555 014 2200" },
  { key: "address", label: "Street address", placeholder: "42 Analytical Engine Way" },
  { key: "city", label: "City", placeholder: "San Francisco" },
  { key: "country", label: "Country", placeholder: "United States" },
  { key: "linkedinUrl", label: "LinkedIn URL", placeholder: "https://linkedin.com/in/..." },
  { key: "githubUrl", label: "GitHub URL", placeholder: "https://github.com/..." },
  { key: "portfolioUrl", label: "Portfolio / Website", placeholder: "https://..." }
];

export function DataVaultView({ profile, onSave }: DataVaultViewProps) {
  const [form, setForm] = useState<UserProfile>(profile);
  const [customFields, setCustomFields] = useState<Record<string, string>>(
    profile.customFields || {}
  );
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  function addCustomField() {
    const k = newKey.trim();
    const v = newVal.trim();
    if (!k || !v) return;
    setCustomFields((prev) => ({ ...prev, [k]: v }));
    setNewKey("");
    setNewVal("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ ...form, customFields });
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline pb-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-ink">
            User Data Vault
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Values stay on your backend and are only attached server-side when executing <code className="font-mono text-xs bg-inset px-1.5 py-0.5 rounded">fill_form</code>.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-signal text-white text-xs font-semibold hover:opacity-95 transition disabled:opacity-50"
        >
          {savedBanner ? <Check className="w-3.5 h-3.5" /> : null}
          {saving ? "Saving..." : savedBanner ? "Vault saved" : "Save vault"}
        </button>
      </div>

      <div className="bg-surface border border-hairline rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {STANDARD_FIELDS.map((field) => (
          <div key={field.key}>
            <label className="block text-xs font-medium text-ink-muted mb-1.5">
              {field.label}
            </label>
            <input
              type="text"
              value={(form[field.key] as string) || ""}
              placeholder={field.placeholder}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, [field.key]: e.target.value }))
              }
              className="w-full rounded-lg border border-hairline bg-canvas/50 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
            />
          </div>
        ))}

        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-ink-muted mb-1.5">
            Resume / Bio summary
          </label>
          <textarea
            rows={3}
            value={form.resumeSummary || ""}
            placeholder="Short bio or experience summary for application forms..."
            onChange={(e) =>
              setForm((prev) => ({ ...prev, resumeSummary: e.target.value }))
            }
            className="w-full rounded-lg border border-hairline bg-canvas/50 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
          />
        </div>
      </div>

      <div className="bg-surface border border-hairline rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-xl font-medium text-ink">
            Custom vault keys
          </h2>
          <p className="text-xs text-ink-muted">
            Add arbitrary keys like <code className="font-mono">companyName</code>, <code className="font-mono">taxId</code>, or <code className="font-mono">preferredSalary</code>.
          </p>
        </div>

        {Object.entries(customFields).length > 0 && (
          <div className="space-y-2">
            {Object.entries(customFields).map(([k, v]) => (
              <div key={k} className="flex items-center gap-2">
                <input
                  type="text"
                  value={k}
                  disabled
                  className="w-40 rounded-lg border border-hairline bg-inset px-3 py-1.5 text-xs font-mono text-ink-muted"
                />
                <input
                  type="text"
                  value={v}
                  onChange={(e) =>
                    setCustomFields((prev) => ({ ...prev, [k]: e.target.value }))
                  }
                  className="flex-1 rounded-lg border border-hairline bg-canvas/50 px-3 py-1.5 text-sm text-ink focus:outline-none focus:border-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCustomFields((prev) => {
                      const next = { ...prev };
                      delete next[k];
                      return next;
                    });
                  }}
                  className="p-2 rounded-lg border border-hairline text-ink-muted hover:text-signal hover:border-signal transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2 border-t border-hairline">
          <input
            type="text"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder="Key (e.g. companyName)"
            className="w-full sm:w-44 rounded-lg border border-hairline bg-inset/50 px-3 py-2 text-xs font-mono text-ink focus:outline-none focus:border-ink"
          />
          <input
            type="text"
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            placeholder="Value"
            className="flex-1 rounded-lg border border-hairline bg-canvas/50 px-3 py-2 text-sm text-ink focus:outline-none focus:border-ink"
          />
          <button
            type="button"
            onClick={addCustomField}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-hairline bg-surface text-xs font-semibold text-ink hover:bg-inset transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add key
          </button>
        </div>
      </div>
    </form>
  );
}
