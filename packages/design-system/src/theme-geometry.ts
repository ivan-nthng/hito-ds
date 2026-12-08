import { radiusPresets as supportedRadii } from "../tokens/radius-presets.mjs";
import { createLayoutDensityPreset, layoutDensityPresets as supportedDensities } from "../tokens/layout-density-presets.mjs";

export type RadiusPreset = 0.75 | 1 | 1.25;
export type LayoutDensityPreset = "compact" | "default" | "spacious";
export type GeometrySettings = Readonly<{ radius: RadiusPreset; density: LayoutDensityPreset }>;
export type GeometryStyles = Readonly<Record<"--radius-scale" | "--pilot-concentric-radius" | "--pilot-separated-radius", string>>;
export type GeometryPreset = Readonly<{ settings: GeometrySettings; styles: GeometryStyles }>;
export type GeometryUpdateResult =
  | Readonly<{ ok: true; settings: GeometrySettings }>
  | Readonly<{ ok: false; settings: GeometrySettings; error: string }>;
export type GeometryController = {
  readonly settings: GeometrySettings;
  apply(input: Partial<GeometrySettings>): GeometryUpdateResult;
  resetRadius(): GeometryUpdateResult;
  resetDensity(): GeometryUpdateResult;
  reset(): GeometryUpdateResult;
  dispose(): void;
};
export const radiusPresets: readonly RadiusPreset[] = supportedRadii as readonly RadiusPreset[];
export const layoutDensityPresets: readonly LayoutDensityPreset[] = supportedDensities as readonly LayoutDensityPreset[];

function assertInput(input: Partial<GeometrySettings>): void {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))) {
    throw new TypeError("Geometry requires a plain object with radius/density settings.");
  }
  for (const key of Reflect.ownKeys(input)) if (key !== "radius" && key !== "density") {
    throw new TypeError(`Unsupported geometry setting: ${String(key)}.`);
  }
}
/** Pure resolution of the accepted presets and TWO named Pilot nested recipes, not arbitrary nesting. */
export function createGeometryPreset(input: Partial<GeometrySettings> = {}): GeometryPreset {
  assertInput(input);
  const preset = createLayoutDensityPreset(input.density === undefined ? "default" : input.density, input.radius === undefined ? 1 : input.radius);
  return Object.freeze({ settings: Object.freeze({ radius: preset.scale as RadiusPreset, density: preset.density as LayoutDensityPreset }), styles: preset.styles as GeometryStyles });
}

const owners = new WeakSet<HTMLElement>();
const densityAttribute = "data-hito-layout-density";
/** One owner per document root. No Node dependency or DOM access occurs until called. */
export function createGeometryController(target: HTMLElement = document.documentElement): GeometryController {
  if (!target || target.localName !== "html" || target !== target.ownerDocument?.documentElement) {
    throw new TypeError("Geometry target must be the HTML documentElement; subtree configuration is unsupported.");
  }
  if (owners.has(target)) throw new Error("The document root already has a geometry controller; dispose it before replacing it.");
  let current = createGeometryPreset();
  const properties = Object.keys(current.styles) as (keyof GeometryStyles)[];
  const capture = () => ({ density: target.getAttribute(densityAttribute), styles: properties.map(name => [name, target.style.getPropertyValue(name), target.style.getPropertyPriority(name)] as const) });
  const restore = (snapshot: ReturnType<typeof capture>) => {
    if (snapshot.density === null) target.removeAttribute(densityAttribute); else target.setAttribute(densityAttribute, snapshot.density);
    for (const [name, value, priority] of snapshot.styles) if (value) target.style.setProperty(name, value, priority); else target.style.removeProperty(name);
  };
  const write = (preset: GeometryPreset) => {
    const previous = capture();
    try {
      for (const name of properties) target.style.setProperty(name, preset.styles[name]);
      target.setAttribute(densityAttribute, preset.settings.density);
    } catch (error) { restore(previous); throw error; }
  };
  const original = capture();
  write(current);
  owners.add(target);
  let disposed = false;
  const apply = (input: Partial<GeometrySettings>): GeometryUpdateResult => {
    try {
      if (disposed) throw new Error("Geometry controller has been disposed.");
      assertInput(input);
      const next = createGeometryPreset({ radius: input.radius === undefined ? current.settings.radius : input.radius, density: input.density === undefined ? current.settings.density : input.density });
      write(next); current = next;
      return Object.freeze({ ok: true, settings: current.settings });
    } catch (error) {
      return Object.freeze({ ok: false, settings: current.settings, error: error instanceof Error ? error.message : "Invalid geometry; last valid pair retained." });
    }
  };
  return {
    get settings() { return current.settings; },
    apply,
    resetRadius: () => apply({ radius: 1 }),
    resetDensity: () => apply({ density: "default" }),
    reset: () => apply({ radius: 1, density: "default" }),
    dispose() { if (!disposed) { restore(original); owners.delete(target); disposed = true; } },
  };
}
