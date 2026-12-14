import { ActionExecutionResult, BrowserActionInstruction, HitlLevel, RiskLevel } from "../common/types";

/**
 * Execution context passed to every isolated LLM action.
 * Actions remain stateless and testable because all side effects
 * go through `dispatchToExtension` and `requestHitlApproval`.
 */
export interface ActionContext {
  taskId: string;
  userId: string;
  tabId?: number;
  hitlLevel: HitlLevel;
  /** Sends a low-level DOM/tab instruction to the user's browser extension. */
  dispatchToExtension: (instruction: BrowserActionInstruction) => Promise<ActionExecutionResult>;
  /** Pauses execution until the user approves/rejects via Web PWA or Side Panel. */
  requestHitlApproval: (params: {
    actionName: string;
    summary: string;
    risk: RiskLevel;
    targetElementId?: number;
    payload: Record<string, unknown>;
  }) => Promise<{ approved: boolean; editedPayload?: Record<string, unknown> }>;
  /** Checks whether the task was aborted via voice interrupt ("cancel task" / "stop all"). */
  isCancelled: () => boolean;
}

export interface AgentActionDefinition {
  name: string;
  description: string;
  defaultRisk: RiskLevel;
  parametersSchema: Record<string, unknown>;
}

export interface AgentActionHandler {
  readonly definition: AgentActionDefinition;
  execute(ctx: ActionContext, params: Record<string, unknown>): Promise<ActionExecutionResult>;
}
