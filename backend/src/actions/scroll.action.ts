import { Injectable } from "@nestjs/common";
import { ActionExecutionResult } from "../common/types";
import { ActionContext, AgentActionDefinition, AgentActionHandler } from "./base.action";

/** Isolated read-safe action for scrolling the task's tab. */
@Injectable()
export class ScrollAction implements AgentActionHandler {
  readonly definition: AgentActionDefinition = {
    name: "scroll",
    description: "Scroll the page up, down, to top, or to bottom.",
    defaultRisk: "low",
    parametersSchema: {
      type: "object",
      required: ["direction"],
      properties: {
        direction: { type: "string", enum: ["down", "up", "top", "bottom"] }
      }
    }
  };

  async execute(ctx: ActionContext, params: Record<string, unknown>): Promise<ActionExecutionResult> {
    if (ctx.isCancelled()) return { ok: false, message: "Task cancelled" };
    const direction = typeof params.direction === "string" ? params.direction : "down";
    return ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "scroll",
      params: { direction }
    });
  }
}
