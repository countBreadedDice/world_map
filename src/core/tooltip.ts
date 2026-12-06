import type { TooltipContext, TooltipOptions } from "./types.js";

export class TooltipController {
  private readonly element: HTMLDivElement;
  private enabled = false;
  private options: TooltipOptions = {};

  constructor(private readonly root: HTMLElement) {
    this.element = document.createElement("div");
    this.element.className = "wm-tooltip";
    this.element.setAttribute("role", "status");
    this.element.hidden = true;
    this.root.append(this.element);
  }

  configure(setting: boolean | TooltipOptions | undefined) {
    this.enabled = Boolean(setting);
    this.options = typeof setting === "object" ? setting : {};
    this.element.className = `wm-tooltip${this.options.className ? ` ${this.options.className}` : ""}`;
    if (!this.enabled) this.hide();
  }

  show(context: TooltipContext, clientX: number, clientY: number) {
    if (!this.enabled) return;
    const custom = this.options.render?.(context);
    const value = context.value;
    const fallback = `${context.feature.properties.name}${value === null ? "" : `: ${String(value)}`}`;
    const content = custom === undefined ? (context.datum?.tooltip ?? fallback) : custom;
    this.element.replaceChildren();
    if (content === null) {
      this.hide();
      return;
    }
    if (content instanceof Node) this.element.append(content);
    else this.element.textContent = typeof content === "string" ? content : String(content ?? fallback);
    this.element.hidden = false;

    const rect = this.root.getBoundingClientRect();
    const left = clientX - rect.left + 12;
    const top = clientY - rect.top + 12;
    this.element.style.left = `${Math.max(0, left)}px`;
    this.element.style.top = `${Math.max(0, top)}px`;
  }

  hide() {
    this.element.hidden = true;
  }

  destroy() {
    this.element.remove();
  }
}
