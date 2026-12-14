import { Injectable } from "@nestjs/common";
import { ActionExecutionResult } from "../common/types";
import { ActionContext, AgentActionDefinition, AgentActionHandler } from "./base.action";

/** Isolated read-only action for gathering structured text/tables from a page. */
@Injectable()
export class ExtractDataAction implements AgentActionHandler {
  readonly definition: AgentActionDefinition = {
    name: "extract_data",
    description: "Gather visible page text, headings, and tables for analysis.",
    defaultRisk: "low",
    parametersSchema: {
      type: "object",
      properties: {
        maxChars: { type: "number", description: "Maximum characters to return (default 6000)" }
      }
    }
  };

  async execute(ctx: ActionContext, params: Record<string, unknown>): Promise<ActionExecutionResult> {
    if (ctx.isCancelled()) return { ok: false, message: "Task cancelled" };
    const maxChars = Number(params.maxChars) || 6000;
    return ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "extract_data",
      params: { maxChars }
    });
  }
}
