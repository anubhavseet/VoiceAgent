export type RiskLevel = "low" | "medium" | "high";

export type TaskStatus =
  | "queued"
  | "running"
  | "awaiting_approval"
  | "completed"
  | "cancelled"
  | "failed";

export interface UserProfile {
  fullName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  resumeSummary?: string;
  customFields?: Record<string, string>;
}

export interface User {
  id: string;
  email: string;
  name?: string;
  hitlLevel: number;
  subscriptionPlan: "free" | "pro";
  alwaysListenEnabled: boolean;
}

export interface ApprovalRequest {
  approvalId: string;
  taskId: string;
  userId: string;
  tabId?: number;
  targetElementId?: number;
  actionName: string;
  summary: string;
  risk: RiskLevel;
  payload: Record<string, unknown>;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
}

export interface QueuedTask {
  taskId: string;
  taskNumber: number;
  userId: string;
  tabId?: number;
  prompt: string;
  status: TaskStatus;
  lastStep: string;
  summary?: string;
  data?: unknown;
  createdAt: string;
}

export interface UsageSummary {
  period: string;
  plan: "free" | "pro";
  limits: {
    maxTasksPerMonth: number;
    maxVoiceSecondsPerMonth: number;
    maxParallelTasks: number;
  };
  usage: {
    tasksExecuted: number;
    llmTokensUsed: number;
    voiceSecondsUsed: number;
  };
}
