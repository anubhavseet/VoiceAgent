import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ClassifiedDomElement, DomElementNode, RiskLevel } from "../common/types";

/**
 * Tier 1 DOM Perception Service (JEV Classifier Hook).
 * Classifies raw DOM elements into semantic roles and risk levels before
 * passing compact candidates to the Tier 2 LLM planner.
 *
 * When `JEV_CLASSIFIER_URL` is configured, it delegates classification to the
 * external JEV model service; otherwise it uses the built-in heuristic classifier.
 */
@Injectable()
export class JevClassifierService {
  private readonly logger = new Logger(JevClassifierService.name);
  private readonly jevUrl: string;

  constructor(configService: ConfigService) {
    this.jevUrl = (configService.get<string>("JEV_CLASSIFIER_URL") || "").trim();
  }

  async classifyElements(elements: DomElementNode[]): Promise<ClassifiedDomElement[]> {
    if (elements.length === 0) return [];

    if (this.jevUrl) {
      try {
        const res = await fetch(this.jevUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ elements })
        });
        if (res.ok) {
          const data = (await res.json()) as { classified?: ClassifiedDomElement[] };
          if (Array.isArray(data.classified)) {
            return data.classified;
          }
        }
      } catch (err) {
        this.logger.warn(`External JEV classifier unavailable, falling back to local scorer: ${err}`);
      }
    }

    return elements.filter((el) => el.isVisible).map((el) => this.classifyHeuristic(el));
  }

  private classifyHeuristic(el: DomElementNode): ClassifiedDomElement {
    const label = [el.ariaLabel, el.placeholder, el.text, el.name, el.formContext]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const tag = el.tag.toLowerCase();
    const type = (el.type || "").toLowerCase();
    const role = (el.role || "").toLowerCase();

    let semanticRole: ClassifiedDomElement["semanticRole"] = "unknown";
    let risk: RiskLevel = "low";
    let confidence = 0.72;

    if (/(delete|remove|cancel subscription|unsubscribe|pay|purchase|checkout|transfer|send)/i.test(label)) {
      semanticRole = "destructive_button";
      risk = "high";
      confidence = 0.9;
    } else if (type === "search" || role === "searchbox" || /\bsearch\b/.test(label)) {
      semanticRole = "search_input";
      risk = "low";
      confidence = 0.88;
    } else if (tag === "input" || tag === "textarea" || tag === "select") {
      semanticRole = "form_field";
      risk = type === "password" ? "high" : "low";
      confidence = 0.85;
    } else if (type === "submit" || /\b(submit|sign in|log in|continue|apply|save)\b/.test(label)) {
      semanticRole = "submit_button";
      risk = "medium";
      confidence = 0.84;
    } else if (tag === "a" && el.href) {
      semanticRole = "nav_link";
      risk = "low";
      confidence = 0.82;
    } else if (tag === "button" || role === "button") {
      semanticRole = "action_button";
      risk = "medium";
      confidence = 0.76;
    }

    return {
      ...el,
      semanticRole,
      risk,
      confidence
    };
  }
}
