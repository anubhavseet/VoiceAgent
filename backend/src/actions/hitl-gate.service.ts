import { Injectable } from "@nestjs/common";
import { randomUUID } from "crypto";
import { ApprovalRequest, HitlLevel, RiskLevel } from "../common/types";

interface PendingApprovalEntry {
  request: ApprovalRequest;
  resolve: (decision: { approved: boolean; editedPayload?: Record<string, unknown> }) => void;
}

/**
 * Human-in-the-Loop (HITL) Gate Service.
 * Evaluates whether an action should auto-run or pause for human approval
 * based on the user's configured strictness level (1-4) and action risk.
 */
@Injectable()
export class HitlGateService {
  private readonly pending = new Map<string, PendingApprovalEntry>();
  private onApprovalCreated?: (request: ApprovalRequest) => void;
  private onApprovalResolved?: (request: ApprovalRequest) => void;

  /** Registers WebSocket broadcast callbacks from GatewayModule without circular DI. */
  registerBroadcasters(callbacks: {
    onCreated: (req: ApprovalRequest) => void;
    onResolved: (req: ApprovalRequest) => void;
  }) {
    this.onApprovalCreated = callbacks.onCreated;
    this.onApprovalResolved = callbacks.onResolved;
  }

  /**
   * Determines whether an action requires human approval under the user's strictness level.
   */
  requiresApproval(hitlLevel: HitlLevel, risk: RiskLevel, isMutating: boolean): boolean {
    switch (hitlLevel) {
      case HitlLevel.AUTONOMOUS:
        return risk === "high";
      case HitlLevel.BALANCED:
        return risk === "high" || (risk === "medium" && isMutating);
      case HitlLevel.PLAN_APPROVAL:
        // Plan-level approval gates the initial plan; individual low/medium steps run unless high-risk.
        return risk === "high";
      case HitlLevel.STRICT:
        return isMutating || risk !== "low";
      default:
        return risk !== "low";
    }
  }

  /** Creates a pending approval request and suspends the calling action until resolved. */
  requestApproval(params: {
    taskId: string;
    userId: string;
    tabId?: number;
    targetElementId?: number;
    actionName: string;
    summary: string;
    risk: RiskLevel;
    payload: Record<string, unknown>;
  }): Promise<{ approved: boolean; editedPayload?: Record<string, unknown> }> {
    const approvalId = randomUUID();
    const request: ApprovalRequest = {
      approvalId,
      taskId: params.taskId,
      userId: params.userId,
      tabId: params.tabId,
      targetElementId: params.targetElementId,
      actionName: params.actionName,
      summary: params.summary,
      risk: params.risk,
      payload: params.payload,
      createdAt: new Date().toISOString(),
      status: "pending"
    };

    return new Promise((resolve) => {
      this.pending.set(approvalId, { request, resolve });
      this.onApprovalCreated?.(request);
    });
  }

  /** Resolves an approval from the Web Dashboard PWA or Extension Side Panel. */
  resolveApproval(
    approvalId: string,
    approved: boolean,
    editedPayload?: Record<string, unknown>
  ): ApprovalRequest | null {
    const entry = this.pending.get(approvalId);
    if (!entry) return null;

    this.pending.delete(approvalId);
    entry.request.status = approved ? "approved" : "rejected";
    this.onApprovalResolved?.(entry.request);
    entry.resolve({ approved, editedPayload });
    return entry.request;
  }

  /** Cancels any pending approvals belonging to a cancelled task (voice interrupt). */
  cancelApprovalsForTask(taskId: string) {
    for (const [approvalId, entry] of this.pending.entries()) {
      if (entry.request.taskId === taskId) {
        this.pending.delete(approvalId);
        entry.request.status = "rejected";
        this.onApprovalResolved?.(entry.request);
        entry.resolve({ approved: false });
      }
    }
  }

  listPendingForUser(userId: string): ApprovalRequest[] {
    return Array.from(this.pending.values())
      .map((e) => e.request)
      .filter((r) => r.userId === userId);
  }
}
