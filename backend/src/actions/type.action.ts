import { Injectable } from "@nestjs/common";
import { ActionExecutionResult } from "../common/types";
import { ActionContext, AgentActionDefinition, AgentActionHandler } from "./base.action";
import { HitlGateService } from "./hitl-gate.service";

/**
 * Isolated action for typing text into a specific indexed input/textarea/contenteditable.
 */
@Injectable()
export class TypeAction implements AgentActionHandler {
  readonly definition: AgentActionDefinition = {
    name: "type",
    description: "Type text into an indexed input field on the page.",
    defaultRisk: "medium",
    parametersSchema: {
      type: "object",
      required: ["elementId", "text"],
      properties: {
        elementId: { type: "number" },
        text: { type: "string" },
        submitAfter: { type: "boolean", description: "Press Enter after typing" }
      }
    }
  };

  constructor(private readonly hitlGate: HitlGateService) {}

  async execute(ctx: ActionContext, params: Record<string, unknown>): Promise<ActionExecutionResult> {
    if (ctx.isCancelled()) return { ok: false, message: "Task cancelled" };

    const elementId = Number(params.elementId);
    let text = typeof params.text === "string" ? params.text : "";
    const submitAfter = Boolean(params.submitAfter);

    if (!Number.isFinite(elementId)) {
      return { ok: false, message: "type requires a valid numeric elementId" };
    }

    await ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "highlight_element",
      params: { elementId, label: `Type text`, risk: submitAfter ? "medium" : "low" }
    });

    if (this.hitlGate.requiresApproval(ctx.hitlLevel, submitAfter ? "medium" : "low", true)) {
      const decision = await ctx.requestHitlApproval({
        actionName: this.definition.name,
        summary: `Type "${text}" into element #${elementId}${submitAfter ? " and submit" : ""}`,
        risk: submitAfter ? "medium" : "low",
        targetElementId: elementId,
        payload: { elementId, text, submitAfter }
      });
      if (!decision.approved) return { ok: false, message: "Type action rejected by user" };
      if (typeof decision.editedPayload?.text === "string") {
        text = decision.editedPayload.text;
      }
    }

    return ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "type",
      params: { elementId, text, submitAfter }
    });
  }
}
