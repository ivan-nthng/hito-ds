import { semanticFontFamilies } from "../tokens/semantic-font-families.mjs";

export type FontSlot = "base" | "display" | "mono";
export type FontWeight = 400 | 500 | 600 | 700;
export type FontCoverage = Readonly<{ weights: readonly FontWeight[]; scripts: readonly string[]; tabularNumerals?: boolean }>;
export type FontReadiness = Readonly<{ ready: boolean; reason?: string }>;
export type FontRequest = Readonly<{
  family: string;
  coverage: FontCoverage;
  /** Caller loads/registers licensed faces and affirms these exact requirements, never just a family-name check. */
  ready(context: Readonly<{ family: string; requirements: FontCoverage; signal: AbortSignal }>): Promise<FontReadiness>;
  requires?: Partial<FontCoverage>;
}>;
export type FontSelection = Readonly<Partial<Record<FontSlot, FontRequest>>>;
export type FontSlotState = Readonly<{ status: "default" | "loading" | "ready" | "fallback"; family?: string; reason?: string; coverage?: FontCoverage; requires?: FontCoverage }>;
export type FontSnapshot = Readonly<{ active: boolean; preset: "neutral" | "inherited"; slots: Readonly<Record<FontSlot, FontSlotState>> }>;
export type FontUpdateResult = Readonly<{ ok: true; snapshot: FontSnapshot; cancelled: boolean }> | Readonly<{ ok: false; snapshot: FontSnapshot; error: string }>;
export type FontController = { readonly snapshot: FontSnapshot; select(selection: FontSelection): Promise<FontUpdateResult>; reset(): FontSnapshot; dispose(): void };
export type FontControllerOptions = { timeoutMs?: number; onChange?: (snapshot: FontSnapshot) => void };

const slots: readonly FontSlot[] = ["base", "display", "mono"];
const weights: readonly FontWeight[] = [400, 500, 600, 700];
const families = Object.fromEntries(slots.map(slot => [slot, semanticFontFamilies.find(f => f.id === `font/family/${slot}`)!])) as Record<FontSlot, typeof semanticFontFamilies[number]>;
const owners = new WeakSet<HTMLElement>();
const defaults = (slot: FontSlot): FontCoverage => ({ weights: slot === "mono" ? [400] : weights, scripts: ["latin"], ...(slot === "mono" ? { tabularNumerals: true } : {}) });
function object(value: unknown, keys: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new TypeError(`${label} must be a plain object.`);
  for (const key of Reflect.ownKeys(value)) if (typeof key !== "string" || !keys.includes(key)) throw new TypeError(`Unknown ${label} key: ${String(key)}.`);
}
function coverage(value: unknown): FontCoverage {
  object(value, ["weights", "scripts", "tabularNumerals"], "coverage");
  if (!Array.isArray(value.weights) || !value.weights.length || value.weights.some(w => !weights.includes(w)) || new Set(value.weights).size !== value.weights.length) throw new TypeError("Coverage must declare unique reachable weights from 400/500/600/700.");
  if (!Array.isArray(value.scripts) || !value.scripts.length || value.scripts.some(s => typeof s !== "string" || !/^[a-z][a-z0-9-]{0,31}$/.test(s)) || new Set(value.scripts).size !== value.scripts.length) throw new TypeError("Coverage needs explicit unique script/subset identifiers, such as latin and latin-ext.");
  if (value.tabularNumerals !== undefined && typeof value.tabularNumerals !== "boolean") throw new TypeError("Tabular numeral coverage must be boolean.");
  return Object.freeze({ weights: Object.freeze([...value.weights]) as readonly FontWeight[], scripts: Object.freeze([...value.scripts]) as readonly string[], ...(value.tabularNumerals === undefined ? {} : { tabularNumerals: value.tabularNumerals }) });
}
type Checked = { request: FontRequest; requires: FontCoverage };
function validate(selection: FontSelection): Partial<Record<FontSlot, Checked>> {
  object(selection, slots, "font selection");
  const result: Partial<Record<FontSlot, Checked>> = {};
  for (const slot of slots) {
    const input = selection[slot]; if (input === undefined) continue;
    object(input, ["family", "coverage", "ready", "requires"], `${slot} request`);
    if (typeof input.family !== "string" || !/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,99}$/u.test(input.family) || input.family.trim() !== input.family) throw new TypeError(`${slot}: family must name ONE registered family, not CSS, a URL or a stack.`);
    if (typeof input.ready !== "function") throw new TypeError(`${slot}: caller readiness callback required.`);
    if (input.requires !== undefined) object(input.requires, ["weights", "scripts", "tabularNumerals"], `${slot} requirements`);
    result[slot] = { request: Object.freeze({ family: input.family, coverage: coverage(input.coverage), ready: input.ready, ...(input.requires === undefined ? {} : { requires: input.requires }) }) as FontRequest, requires: coverage({ ...defaults(slot), ...(input.requires ?? {}) }) };
  }
  return result;
}
function missing(actual: FontCoverage, needed: FontCoverage): string | undefined {
  const w = needed.weights.filter(weight => !actual.weights.includes(weight));
  const s = needed.scripts.filter(script => !actual.scripts.includes(script));
  if (w.length) return `Missing declared weights: ${w.join(", ")}.`;
  if (s.length) return `Missing declared scripts: ${s.join(", ")}.`;
  if (needed.tabularNumerals && !actual.tabularNumerals) return "Tabular/monospaced numeral coverage is not declared.";
}
/** Scoped family selection only. This adapter never downloads fonts, changes metrics or certifies glyph rendering. */
export function createFontController(target: HTMLElement, options: FontControllerOptions = {}): FontController {
  if (!target?.ownerDocument || (target !== target.ownerDocument.documentElement && !target.hasAttribute("data-hito-theme"))) throw new TypeError("Font target must be documentElement or an explicit data-hito-theme boundary.");
  if (owners.has(target)) throw new Error("This font boundary already has an owner; dispose it first.");
  const timeout = options.timeoutMs ?? 10000;
  if (!Number.isFinite(timeout) || timeout <= 0 || (options.onChange !== undefined && typeof options.onChange !== "function")) throw new TypeError("Invalid font controller options.");
  const names = slots.flatMap(slot => [families[slot].selectionCssVariable, families[slot].cssVariable]);
  const original = names.map(name => [name, target.style.getPropertyValue(name), target.style.getPropertyPriority(name)] as const);
  let version = 0, disposed = false;
  let state: Record<FontSlot, FontSlotState> = { base: Object.freeze({ status: "default" }), display: Object.freeze({ status: "default" }), mono: Object.freeze({ status: "default" }) };
  let snapshot: FontSnapshot;
  const pending = new Set<AbortController>();
  const paint = () => {
    const preset = target.closest("[data-hito-theme]")?.getAttribute("data-hito-theme") === "neutral" ? "neutral" : "inherited";
    for (const slot of slots) {
      const family = families[slot], selected = state[slot];
      target.style.setProperty(family.selectionCssVariable, selected.status === "ready" ? JSON.stringify(selected.family) : "initial");
      target.style.setProperty(family.cssVariable, preset === "neutral" ? family.neutralWebValue : family.webValue);
    }
    snapshot = Object.freeze({ active: true, preset, slots: Object.freeze({ ...state }) });
    const emitted = snapshot;
    if (options.onChange) queueMicrotask(() => { if (!disposed && snapshot === emitted) options.onChange?.(emitted); });
    return snapshot;
  };
  const cancel = () => { version++; for (const controller of pending) controller.abort(); pending.clear(); };
  const reset = () => { cancel(); state = { base: Object.freeze({ status: "default" }), display: Object.freeze({ status: "default" }), mono: Object.freeze({ status: "default" }) }; return paint(); };
  paint(); owners.add(target);
  const observer = new MutationObserver(() => { if (!disposed) paint(); });
  observer.observe(target, { attributes: true, attributeFilter: ["data-hito-theme"] });
  return {
    get snapshot() { return snapshot; },
    async select(selection) {
      let checked: ReturnType<typeof validate>;
      try { if (disposed) throw new Error("Font controller disposed."); checked = validate(selection); }
      catch (error) { return Object.freeze({ ok: false, snapshot, error: error instanceof Error ? error.message : "Invalid font selection; last valid selection retained." }); }
      cancel(); const requestVersion = version;
      state = { base: Object.freeze({ status: "default" }), display: Object.freeze({ status: "default" }), mono: Object.freeze({ status: "default" }) };
      for (const slot of slots) if (checked[slot]) {
        const { request, requires } = checked[slot]!, reason = missing(request.coverage, requires);
        state[slot] = Object.freeze({ status: reason ? "fallback" : "loading", family: request.family, coverage: request.coverage, requires, ...(reason ? { reason } : {}) });
      }
      paint();
      await Promise.all(slots.map(async slot => {
        const entry = checked[slot]; if (!entry || state[slot].status !== "loading") return;
        const controller = new AbortController(); pending.add(controller);
        const report = await new Promise<FontReadiness>(resolve => {
          let settled = false;
          const finish = (value: FontReadiness) => { if (!settled) { settled = true; clearTimeout(timer); controller.signal.removeEventListener("abort", abort); pending.delete(controller); resolve(value); } };
          const abort = () => finish({ ready: false, reason: "Font request cancelled." });
          const timer = setTimeout(() => { finish({ ready: false, reason: "Font readiness timed out." }); controller.abort(); }, timeout);
          controller.signal.addEventListener("abort", abort, { once: true });
          Promise.resolve().then(() => controller.signal.aborted ? { ready: false, reason: "Font request cancelled." } : entry.request.ready({ family: entry.request.family, requirements: entry.requires, signal: controller.signal })).then(value => finish(value?.ready === true ? { ready: true } : { ready: false, reason: value?.reason || "Caller did not affirm registered-face readiness." }), error => finish({ ready: false, reason: error instanceof Error ? error.message : "Registered font faces failed to load." }));
        });
        if (disposed || version !== requestVersion) return;
        state[slot] = Object.freeze({ status: report.ready ? "ready" : "fallback", family: entry.request.family, coverage: entry.request.coverage, requires: entry.requires, ...(report.ready ? {} : { reason: report.reason }) });
        paint();
      }));
      return Object.freeze({ ok: true, snapshot, cancelled: disposed || version !== requestVersion });
    },
    reset() { if (disposed) return snapshot; return reset(); },
    dispose() { if (!disposed) { cancel(); disposed = true; snapshot = Object.freeze({ ...snapshot, active: false }); observer.disconnect(); for (const [name, value, priority] of original) if (value) target.style.setProperty(name, value, priority); else target.style.removeProperty(name); owners.delete(target); } },
  };
}
