import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ActionContext, AgentActionHandler } from "../actions/base.action";
import { ClickAction } from "../actions/click.action";
import { ExtractDataAction } from "../actions/extract-data.action";
import { ExtractLinksAction } from "../actions/extract-links.action";
import { FillFormAction } from "../actions/fill-form.action";
import { HitlGateService } from "../actions/hitl-gate.service";
import { NavigateAction } from "../actions/navigate.action";
import { ScrollAction } from "../actions/scroll.action";
import { TypeAction } from "../actions/type.action";
import { ClassifiedDomElement, HitlLevel } from "../common/types";
import { AgentGateway } from "../gateway/agent.gateway";
import { JevClassifierService } from "../perception/jev-classifier.service";
import { ProfileService } from "../profile/profile.service";
import { UsageService } from "../usage/usage.service";
import { UsersService } from "../users/users.service";

export interface AgentRunInput {
  taskId: string;
  userId: string;
  tabId?: number;
  prompt: string;
  isCancelled: () => boolean;
  onStep: (message: string) => void;
}

interface LlmToolCall {
  action?: string;
  params?: Record<string, unknown>;
  done?: boolean;
  finalSummary?: string;
}

/**
 * Orchestrates the Observe -> JEV Classify -> Plan -> HITL Gate -> Isolated Action loop.
 */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private readonly actionMap = new Map<string, AgentActionHandler>();
  private readonly llmBase: string;
  private readonly llmKey: string;
  private readonly llmModel: string;

  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly profileService: ProfileService,
    private readonly usageService: UsageService,
    private readonly jevClassifier: JevClassifierService,
    private readonly hitlGate: HitlGateService,
    private readonly gateway: AgentGateway,
    navigateAction: NavigateAction,
    clickAction: ClickAction,
    typeAction: TypeAction,
    fillFormAction: FillFormAction,
    scrollAction: ScrollAction,
    extractDataAction: ExtractDataAction,
    extractLinksAction: ExtractLinksAction
  ) {
    this.llmBase = (configService.get<string>("LLM_API_BASE") || "https://api.groq.com/openai/v1").replace(/\/$/, "");
    this.llmKey = (configService.get<string>("LLM_API_KEY") || "").trim();
    this.llmModel = configService.get<string>("LLM_MODEL") || "llama-3.3-70b-versatile";

    const handlers: AgentActionHandler[] = [
      navigateAction,
      clickAction,
      typeAction,
      fillFormAction,
      scrollAction,
      extractDataAction,
      extractLinksAction
    ];
    for (const h of handlers) {
      this.actionMap.set(h.definition.name, h);
    }
  }

  async runTask(input: AgentRunInput): Promise<{ summary: string; data?: unknown }> {
    const hitlLevel = await this.usersService.getHitlLevel(input.userId);
    const history: Array<{ step: number; action: string; result: string }> = [];
    let lastData: unknown;
    let planApproved = hitlLevel !== HitlLevel.PLAN_APPROVAL;

    const ctx: ActionContext = {
      taskId: input.taskId,
      userId: input.userId,
      tabId: input.tabId,
      hitlLevel,
      isCancelled: input.isCancelled,
      dispatchToExtension: (instruction) => this.gateway.dispatchToExtension(input.userId, instruction),
      requestHitlApproval: (params) =>
        this.hitlGate.requestApproval({
          taskId: input.taskId,
          userId: input.userId,
          tabId: input.tabId,
          ...params
        })
    };

    const MAX_STEPS = 8;
    for (let step = 1; step <= MAX_STEPS; step++) {
      if (input.isCancelled()) {
        return { summary: "Task cancelled by user" };
      }

      input.onStep(`Step ${step}: Observing page...`);
      const snapshot = await this.gateway.requestPageSnapshot(input.userId, input.tabId);
      const classified = snapshot
        ? await this.jevClassifier.classifyElements(snapshot.elements)
        : [];

      const nextCall = await this.planNextStep(input.userId, input.prompt, snapshot?.url || "", snapshot?.title || "", classified, history);

      if (nextCall.done) {
        await this.usageService.incrementUsage(input.userId, { tasksExecuted: 1 });
        return { summary: nextCall.finalSummary || "Completed task", data: lastData };
      }

      if (!planApproved) {
        const decision = await ctx.requestHitlApproval({
          actionName: "plan_approval",
          summary: `Approve plan starting with "${nextCall.action}" for: "${input.prompt}"`,
          risk: "medium",
          payload: { firstAction: nextCall.action, params: nextCall.params }
        });
        if (!decision.approved) {
          return { summary: "Plan rejected by user" };
        }
        planApproved = true;
      }

      const handler = nextCall.action ? this.actionMap.get(nextCall.action) : undefined;
      if (!handler) {
        history.push({ step, action: nextCall.action || "none", result: `Unknown action: ${nextCall.action}` });
        continue;
      }

      input.onStep(`Step ${step}: Executing ${nextCall.action}...`);
      const result = await handler.execute(ctx, nextCall.params || {});
      if (result.data !== undefined) {
        lastData = result.data;
      }
      history.push({ step, action: handler.definition.name, result: result.message });

      if (!this.llmKey) {
        // Without an external LLM key, deterministic single-step execution finishes after 1 action.
        await this.usageService.incrementUsage(input.userId, { tasksExecuted: 1 });
        return { summary: result.message, data: lastData };
      }
    }

    await this.usageService.incrementUsage(input.userId, { tasksExecuted: 1 });
    return { summary: history.map((h) => h.result).join(" → "), data: lastData };
  }

  private async planNextStep(
    userId: string,
    prompt: string,
    url: string,
    title: string,
    elements: ClassifiedDomElement[],
    history: Array<{ step: number; action: string; result: string }>
  ): Promise<LlmToolCall> {
    if (!this.llmKey) {
      return this.fallbackPlan(prompt, elements);
    }

    const compactElements = elements.slice(0, 45).map((e) => ({
      id: e.id,
      role: e.semanticRole,
      risk: e.risk,
      tag: e.tag,
      label: (e.ariaLabel || e.placeholder || e.text || e.name || "").slice(0, 80)
    }));

    const availableTools = Array.from(this.actionMap.values()).map((h) => ({
      name: h.definition.name,
      description: h.definition.description,
      parameters: h.definition.parametersSchema
    }));

    // Only attach profile keys (not raw values) to help the LLM map fill_form fields.
    const profileKeys = Object.keys(await this.profileService.getFormFillContext(userId));

    const systemPrompt = [
      "You are an autonomous browser voice agent. Decide the next single action or mark done=true.",
      "Respond ONLY with valid JSON: { \"done\": boolean, \"finalSummary\"?: string, \"action\"?: string, \"params\"?: object }.",
      `Available actions: ${JSON.stringify(availableTools)}`,
      `Available User Data Vault profileKeys for fill_form: ${JSON.stringify(profileKeys)}`
    ].join("\n");

    const userMessage = JSON.stringify({
      goal: prompt,
      currentPage: { url, title },
      classifiedElements: compactElements,
      previousSteps: history
    });

    try {
      const res = await fetch(`${this.llmBase}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.llmKey}`
        },
        body: JSON.stringify({
          model: this.llmModel,
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage }
          ]
        })
      });

      if (!res.ok) {
        this.logger.warn(`LLM request failed (${res.status}); using fallback planner`);
        return this.fallbackPlan(prompt, elements);
      }

      const data = (await res.json()) as {
        usage?: { total_tokens?: number };
        choices?: Array<{ message?: { content?: string } }>;
      };

      if (data.usage?.total_tokens) {
        await this.usageService.incrementUsage(userId, { llmTokensUsed: data.usage.total_tokens });
      }

      const raw = data.choices?.[0]?.message?.content || "{}";
      const parsed = JSON.parse(raw) as LlmToolCall;
      if (parsed.done) return parsed;
      if (parsed.action) return { action: parsed.action, params: parsed.params || {} };
    } catch (err) {
      this.logger.warn(`LLM planning error: ${err}`);
    }

    return this.fallbackPlan(prompt, elements);
  }

  /** Deterministic fallback planner when no LLM_API_KEY is configured. */
  private fallbackPlan(prompt: string, elements: ClassifiedDomElement[]): LlmToolCall {
    const lower = prompt.toLowerCase().trim();

    if (/scroll\s+(down|up|top|bottom)/.test(lower)) {
      const match = lower.match(/scroll\s+(down|up|top|bottom)/);
      return { action: "scroll", params: { direction: match?.[1] || "down" } };
    }

    if (/(find|extract|get|check)\s+.*backlinks?|links?/.test(lower)) {
      return { action: "extract_links", params: { externalOnly: lower.includes("backlink") } };
    }

    if (/(gather|extract|analyze|summarize)\s+/.test(lower)) {
      return { action: "extract_data", params: { maxChars: 6000 } };
    }

    if (/fill\s+.*form|auto\s*fill/.test(lower)) {
      const formFields = elements.filter((e) => e.semanticRole === "form_field" || e.semanticRole === "search_input");
      const fields = formFields.map((e) => {
        const label = [e.ariaLabel, e.placeholder, e.name, e.text].filter(Boolean).join(" ").toLowerCase();
        let profileKey = "";
        if (/email/.test(label)) profileKey = "email";
        else if (/phone|mobile|tel/.test(label)) profileKey = "phone";
        else if (/name/.test(label)) profileKey = "fullName";
        else if (/city/.test(label)) profileKey = "city";
        else if (/country/.test(label)) profileKey = "country";
        else if (/address/.test(label)) profileKey = "address";
        else if (/linkedin/.test(label)) profileKey = "linkedinUrl";
        else if (/github/.test(label)) profileKey = "githubUrl";
        else if (/portfolio|website/.test(label)) profileKey = "portfolioUrl";
        return { elementId: e.id, fieldLabel: label || `Field #${e.id}`, profileKey };
      }).filter((f) => f.profileKey);

      return { action: "fill_form", params: { fields } };
    }

    const openMatch = lower.match(/^(?:open|go to|navigate to)\s+(.+)$/);
    if (openMatch) {
      let url = openMatch[1].trim();
      if (!/^https?:\/\//i.test(url)) {
        url = url.includes(".") ? `https://${url}` : `https://www.google.com/search?q=${encodeURIComponent(url)}`;
      }
      return { action: "navigate", params: { url, direction: "url" } };
    }

    const clickMatch = lower.match(/^click\s+(.+)$/);
    if (clickMatch) {
      const target = clickMatch[1].trim();
      const found = elements.find((e) =>
        [e.text, e.ariaLabel, e.placeholder].some((t) => t && t.toLowerCase().includes(target))
      );
      if (found) {
        return { action: "click", params: { elementId: found.id, label: target, risk: found.risk } };
      }
    }

    return {
      done: true,
      finalSummary: `Could not map "${prompt}" deterministically. Add LLM_API_KEY in backend .env for full natural-language planning.`
    };
  }
}
