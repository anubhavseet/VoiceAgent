import { Injectable } from "@nestjs/common";
import { ActionExecutionResult } from "../common/types";
import { ActionContext, AgentActionDefinition, AgentActionHandler } from "./base.action";
import { HitlGateService } from "./hitl-gate.service";

/**
 * Isolated action for navigating the task's assigned tab to a URL or history step.
 */
@Injectable()
export class NavigateAction implements AgentActionHandler {
  readonly definition: AgentActionDefinition = {
    name: "navigate",
    description: "Navigate the task's browser tab to a URL, or go back/forward/reload.",
    defaultRisk: "low",
    parametersSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Destination URL (e.g. https://example.com)" },
        direction: { type: "string", enum: ["url", "back", "forward", "reload"] }
      }
    }
  };

  constructor(private readonly hitlGate: HitlGateService) {}

  async execute(ctx: ActionContext, params: Record<string, unknown>): Promise<ActionExecutionResult> {
    if (ctx.isCancelled()) return { ok: false, message: "Task cancelled" };

    const url = typeof params.url === "string" ? params.url.trim() : "";
    const direction = typeof params.direction === "string" ? params.direction : "url";

    if (this.hitlGate.requiresApproval(ctx.hitlLevel, "low", true)) {
      const decision = await ctx.requestHitlApproval({
        actionName: this.definition.name,
        summary: url ? `Navigate to ${url}` : `Browser navigation: ${direction}`,
        risk: "low",
        payload: { url, direction }
      });
      if (!decision.approved) return { ok: false, message: "Navigation rejected by user" };
    }

    return ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "navigate",
      params: { url, direction }
    });
  }
}
