/**
 * Shared domain types for the VoiceAgent NestJS orchestrator.
 * Keeping these contracts in one place ensures type safety across
 * the isolated action modules, JEV perception layer, queue, and WebSocket gateway.
 */

export enum HitlLevel {
  /** Level 1: Auto-approve almost everything except destructive/financial actions. */
  AUTONOMOUS = 1,
  /** Level 2: Auto-run safe actions; pause on submits, auth, payments, or deletes. */
  BALANCED = 2,
  /** Level 3: Require approval of the full multi-step plan before executing. */
  PLAN_APPROVAL = 3,
  /** Level 4: Pause before every state-changing click, form fill, or navigation. */
  STRICT = 4
}

export type RiskLevel = "low" | "medium" | "high";

export type TaskStatus =
  | "queued"
  | "running"
  | "awaiting_approval"
  | "completed"
  | "cancelled"
  | "failed";

/** Raw interactive DOM element extracted by the extension's content script. */
export interface DomElementNode {
  id: number;
  tag: string;
  role?: string;
  type?: string;
  name?: string;
  ariaLabel?: string;
  placeholder?: string;
  text?: string;
  href?: string;
  formContext?: string;
  isVisible: boolean;
}

/** DOM element enriched by Tier 1 (JEV / heuristic classifier). */
export interface ClassifiedDomElement extends DomElementNode {
  semanticRole:
    | "search_input"
    | "form_field"
    | "submit_button"
    | "nav_link"
    | "action_button"
    | "destructive_button"
    | "media_control"
    | "unknown";
  risk: RiskLevel;
  confidence: number;
}

export interface PageSnapshot {
  tabId: number;
  url: string;
  title: string;
  elements: DomElementNode[];
}

/** Command sent from Backend -> Extension background -> content.js. */
export interface BrowserActionInstruction {
  taskId: string;
  tabId?: number;
  action:
    | "navigate"
    | "click"
    | "type"
    | "fill_form"
    | "scroll"
    | "extract_data"
    | "extract_links"
    | "highlight_element";
  params: Record<string, unknown>;
}

export interface ActionExecutionResult {
  ok: boolean;
  message: string;
  data?: unknown;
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
