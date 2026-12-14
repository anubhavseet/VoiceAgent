import { Injectable } from "@nestjs/common";
import { ActionExecutionResult } from "../common/types";
import { ActionContext, AgentActionDefinition, AgentActionHandler } from "./base.action";

/** Isolated read-only action for extracting outbound/internal links and anchor text. */
@Injectable()
export class ExtractLinksAction implements AgentActionHandler {
  readonly definition: AgentActionDefinition = {
    name: "extract_links",
    description: "Extract links, anchor text, and rel attributes (dofollow/nofollow) from the page.",
    defaultRisk: "low",
    parametersSchema: {
      type: "object",
      properties: {
        externalOnly: { type: "boolean" }
      }
    }
  };

  async execute(ctx: ActionContext, params: Record<string, unknown>): Promise<ActionExecutionResult> {
    if (ctx.isCancelled()) return { ok: false, message: "Task cancelled" };
    return ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "extract_links",
      params: { externalOnly: Boolean(params.externalOnly) }
    });
  }
}
