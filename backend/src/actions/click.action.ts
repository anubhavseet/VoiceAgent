import { Injectable } from "@nestjs/common";
import { ActionExecutionResult, RiskLevel } from "../common/types";
import { ActionContext, AgentActionDefinition, AgentActionHandler } from "./base.action";
import { HitlGateService } from "./hitl-gate.service";

/**
 * Isolated action for clicking an indexed DOM element.
 * Always triggers a visual highlight on the target element before clicking
 * (and while waiting for HITL approval) so the user can see what will be clicked.
 */
@Injectable()
export class ClickAction implements AgentActionHandler {
  readonly definition: AgentActionDefinition = {
    name: "click",
    description: "Click a visible interactive element by its indexed DOM id.",
    defaultRisk: "medium",
    parametersSchema: {
      type: "object",
      required: ["elementId"],
      properties: {
        elementId: { type: "number", description: "Indexed element ID from page snapshot" },
        label: { type: "string", description: "Human-readable description of the element" },
        risk: { type: "string", enum: ["low", "medium", "high"] }
      }
    }
  };

  constructor(private readonly hitlGate: HitlGateService) {}

  async execute(ctx: ActionContext, params: Record<string, unknown>): Promise<ActionExecutionResult> {
    if (ctx.isCancelled()) return { ok: false, message: "Task cancelled" };

    const elementId = Number(params.elementId);
    if (!Number.isFinite(elementId)) {
      return { ok: false, message: "click requires a valid numeric elementId" };
    }

    const label = typeof params.label === "string" ? params.label : `element #${elementId}`;
    const risk = (params.risk as RiskLevel) || "medium";

    // Highlight the element visually before asking for approval or clicking.
    await ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "highlight_element",
      params: { elementId, label: `Click: ${label}`, risk }
    });

    if (this.hitlGate.requiresApproval(ctx.hitlLevel, risk, true)) {
      const decision = await ctx.requestHitlApproval({
        actionName: this.definition.name,
        summary: `Click "${label}" (#${elementId})`,
        risk,
        targetElementId: elementId,
        payload: { elementId, label }
      });
      if (!decision.approved) return { ok: false, message: "Click rejected by user" };
    }

    return ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "click",
      params: { elementId }
    });
  }
}
