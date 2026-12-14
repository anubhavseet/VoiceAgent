import { Injectable } from "@nestjs/common";
import { ActionExecutionResult } from "../common/types";
import { ProfileService } from "../profile/profile.service";
import { ActionContext, AgentActionDefinition, AgentActionHandler } from "./base.action";
import { HitlGateService } from "./hitl-gate.service";

export interface FormFieldAssignment {
  elementId: number;
  fieldLabel: string;
  profileKey?: string;
  value?: string;
}

/**
 * Isolated action for filling multi-field web forms using the User-Level Data Vault.
 * Profile values are resolved server-side so sensitive user data is only attached
 * to form-filling tasks, and can be reviewed/edited via HITL before applying.
 */
@Injectable()
export class FillFormAction implements AgentActionHandler {
  readonly definition: AgentActionDefinition = {
    name: "fill_form",
    description: "Fill multiple form fields using the user's saved profile vault or explicit values.",
    defaultRisk: "medium",
    parametersSchema: {
      type: "object",
      required: ["fields"],
      properties: {
        fields: {
          type: "array",
          items: {
            type: "object",
            properties: {
              elementId: { type: "number" },
              fieldLabel: { type: "string" },
              profileKey: { type: "string", description: "Key from User Data Vault (e.g. fullName, email, phone)" },
              value: { type: "string", description: "Fallback literal value if not from profileKey" }
            }
          }
        }
      }
    }
  };

  constructor(
    private readonly profileService: ProfileService,
    private readonly hitlGate: HitlGateService
  ) {}

  async execute(ctx: ActionContext, params: Record<string, unknown>): Promise<ActionExecutionResult> {
    if (ctx.isCancelled()) return { ok: false, message: "Task cancelled" };

    const rawFields = Array.isArray(params.fields) ? (params.fields as FormFieldAssignment[]) : [];
    if (rawFields.length === 0) {
      return { ok: false, message: "fill_form requires at least one field mapping" };
    }

    const vault = await this.profileService.getFormFillContext(ctx.userId);
    let resolvedFields = rawFields
      .map((field) => {
        const vaultVal = field.profileKey ? vault[field.profileKey] : undefined;
        const finalValue = vaultVal ?? field.value ?? "";
        return {
          elementId: Number(field.elementId),
          fieldLabel: field.fieldLabel || field.profileKey || `Field #${field.elementId}`,
          value: finalValue
        };
      })
      .filter((f) => Number.isFinite(f.elementId) && f.value.length > 0);

    if (resolvedFields.length === 0) {
      return {
        ok: false,
        message: "No matching non-empty values found in your User Data Vault. Update your profile in the Dashboard."
      };
    }

    // Highlight the first target field so the user sees which form is being filled.
    await ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "highlight_element",
      params: {
        elementId: resolvedFields[0].elementId,
        label: `Fill ${resolvedFields.length} form field(s)`,
        risk: "medium"
      }
    });

    if (this.hitlGate.requiresApproval(ctx.hitlLevel, "medium", true)) {
      const summary = resolvedFields.map((f) => `${f.fieldLabel}: "${f.value}"`).join(", ");
      const decision = await ctx.requestHitlApproval({
        actionName: this.definition.name,
        summary: `Fill form (${summary})`,
        risk: "medium",
        targetElementId: resolvedFields[0].elementId,
        payload: { fields: resolvedFields }
      });
      if (!decision.approved) return { ok: false, message: "Form fill rejected by user" };
      if (Array.isArray(decision.editedPayload?.fields)) {
        resolvedFields = decision.editedPayload.fields as typeof resolvedFields;
      }
    }

    return ctx.dispatchToExtension({
      taskId: ctx.taskId,
      tabId: ctx.tabId,
      action: "fill_form",
      params: { fields: resolvedFields }
    });
  }
}
