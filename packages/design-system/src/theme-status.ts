import { registryEntriesById } from "../tokens/registry.mjs";
import { previewDestructiveFallback, previewDestructiveTheme, previewSuccessFallback, previewSuccessTheme } from "../tokens/status-theme.mjs";
import { compositeColor, contrastRatio } from "../tokens/validation-helpers.mjs";

export const statusFamilies = ["success", "destructive"] as const;
type Family = typeof statusFamilies[number];
type Scheme = "light" | "dark";
export type StatusSettings = Readonly<Partial<Record<Family, string>>>;
const approvedDestructive = ["#B01E25", "#EF4444"];
export const supportsStatusSeed = (family: Family, seed: string) =>
  family === "success" ? previewSuccessFallback(seed).ok === true : approvedDestructive.includes(seed);

export const statusPaintMarker = "data-hito-status-paint";
export const statusBadgePaintMarker = "data-hito-status-badge-paint";
const states = ["default", "hover", "pressed"] as const;
const properties = [...states, "foreground"].map(state => "--hito-status-button-" + state);
const aliases = [...states.map(state => "--button-strong-" + state), "--button-on-strong"];
const badgeProperties = [...states, "foreground"].map(state => "--hito-status-badge-" + state);
const badgeAliases = {
  soft: ["--badge-soft", "--badge-hover", "--badge-pressed", "--badge-ink"],
  solid: ["--badge-solid", "--badge-solid-hover", "--badge-solid-pressed"],
};
const parents = ["canvas", "base", "raised", "overlay"].map(role => registryEntriesById["color/surface/" + role].definition);
const focusRole = (scheme: Scheme) => registryEntriesById["color/focus/on-" + scheme].definition;
const tint = ["surface-canvas", "surface-base", "surface-raised", "surface-overlay", "text-secondary", "text-muted", "input-rest-border"];
const hasTint = (style: CSSStyleDeclaration) => tint.some(role => style.getPropertyValue("--hito-tint-" + role).trim());
type Recipe = ReturnType<typeof previewSuccessFallback>;
type BadgeEvidence = Readonly<{ host: "span" | "button"; variant: "soft" | "solid"; scheme: Scheme;
  parent: string; rows: readonly Readonly<{ state: typeof states[number]; fill: string; ink: string; label: number; solidContour?: number }>[]; focus?: number }>;
export type StatusReport = Readonly<{ seed: string; scope: "visible-label-primary-button"; recipe: Recipe; appliedButtons: number;
  appliedBadgeSpans: number; appliedBadgeButtons: number; badgeEvidence: readonly BadgeEvidence[] }>;
export type StatusReports = Readonly<Partial<Record<Family, StatusReport>>>;
type BadgeVariant = "soft" | "solid";
type Plans = Partial<Record<Family, { recipe: Recipe; values: Record<Scheme, readonly string[]>;
  badge: Record<Scheme, Record<BadgeVariant, readonly string[]>> }>>;
type Cue = { parentPaint: string; focusPaint: string };
type ButtonBinding = { kind: "button"; node: HTMLButtonElement; family: Family; cue: () => Cue | undefined };
type BadgeBinding = { kind: "badge"; node: HTMLElement; family: Family; variant: BadgeVariant;
  host: "span" | "button"; label: HTMLSpanElement; cue: () => Cue | undefined };
type Binding = ButtonBinding | BadgeBinding;
type Declaration = readonly [value: string, priority: string];
const bindings = new WeakMap<Document, Set<Binding>>();
const participants = new WeakMap<Document, (binding: Binding, remove?: boolean) => void>();
const managedStyles = new WeakMap<HTMLElement, string | null>();
const managedMarks = new WeakMap<HTMLElement, string | null>();

export function registerStatusButton(binding: Omit<ButtonBinding, "kind">) {
  return registerBinding({ ...binding, kind: "button" });
}

export function registerStatusBadge(binding: Omit<BadgeBinding, "kind">) {
  return registerBinding({ ...binding, kind: "badge" });
}

function registerBinding(binding: Binding) {
  const document = binding.node.ownerDocument;
  let set = bindings.get(document);
  if (!set) bindings.set(document, set = new Set());
  set.add(binding);
  const refresh = () => participants.get(document)?.(binding);
  refresh();
  return {
    refresh,
    ownsStyleMutation: () => managedStyles.has(binding.node) &&
      managedStyles.get(binding.node) === binding.node.getAttribute("style"),
    ownsMarkerMutation: () => managedMarks.has(binding.node) &&
      managedMarks.get(binding.node) === binding.node.getAttribute(markerFor(binding)),
    cleanup() {
      set.delete(binding);
      participants.get(document)?.(binding, true);
    },
  };
}

const rgb = (paint: string) => /^rgb\((\d+), (\d+), (\d+)\)$/.exec(paint)?.slice(1).map(Number);
const hex = (paint: string) => paint.slice(1).match(/../g)!.map(channel => parseInt(channel, 16));
const propertiesFor = (binding: Binding) => binding.kind === "badge"
  ? badgeProperties.slice(0, badgeAliases[binding.variant].length) : properties;
const markerFor = (binding: Binding) => binding.kind === "badge" ? statusBadgePaintMarker : statusPaintMarker;
const markerValue = (binding: Binding) => binding.kind === "badge" ? `${binding.family}-${binding.variant}` : binding.family;

function paintOn(paint: string, parent: number[]) {
  const channels = paint.match(/[\d.]+/g)?.map(Number);
  if (!channels || channels.length < 3 || (!paint.startsWith("rgb") && !paint.startsWith("color(srgb "))) return;
  const scale = paint.startsWith("color(srgb ") ? 255 : 1;
  return compositeColor(channels.slice(0, 3).map(channel => channel * scale), parent, channels[3] ?? 1);
}

function readBadgeEvidence(binding: BadgeBinding, scheme: Scheme, values: readonly string[], cue: Cue) {
  const { node, variant, host } = binding;
  const parent = rgb(cue.parentPaint);
  const focus = rgb(cue.focusPaint);
  if (!parent || (host === "button" && (!focus || contrastRatio(focus, parent) < 3))) return;
  const probe = node.ownerDocument.createElement("span");
  probe.hidden = true;
  node.append(probe);
  const color = (paint: string) => {
    probe.style.setProperty("color", paint, "important");
    return getComputedStyle(probe).color;
  };
  try {
    const rows: BadgeEvidence["rows"][number][] = [];
    for (const [index, state] of states.entries()) {
      if (host === "span" && index > 0) break;
      const fill = color(values[index]);
      const ink = color(variant === "soft" ? values[3]
        : index === 0 ? "var(--status-badge-solid-foreground)" : "var(--badge-solid-active-ink)");
      if (variant === "solid") {
        const standard = index === 0 ? registryEntriesById["component/status-badge/solid/foreground"].definition.resolvedWebValue
          : registryEntriesById[`color/foreground/on-${binding.family}-strong`].definition.modes[scheme].resolvedWebValue;
        if (ink !== color(standard)) return;
      }
      const composited = paintOn(fill, parent), foreground = composited && paintOn(ink, composited);
      if (!foreground || !composited) return;
      const label = contrastRatio(foreground, composited);
      if (label < 4.5) return;
      rows.push(Object.freeze({ state, fill, ink, label,
        ...(variant === "solid" ? { solidContour: contrastRatio(composited, parent) } : {}) }));
    }
    return Object.freeze({ host, variant, scheme, parent: cue.parentPaint, rows: Object.freeze(rows),
      ...(host === "button" && focus ? { focus: contrastRatio(focus, parent) } : {}) });
  } finally { probe.remove(); }
}

function compile(settings: StatusSettings): Plans {
  const plans: Plans = {};
  for (const family of statusFamilies) {
    const seed = settings[family];
    if (!seed) continue;
    const recipe = (family === "success" ? previewSuccessFallback : previewDestructiveFallback)(seed);
    const strict = (family === "success" ? previewSuccessTheme : previewDestructiveTheme)(seed);
    if (!recipe.ok || !recipe.strict || !recipe.assignments) throw new Error("The reviewed status recipe refused the seed.");
    const values = (scheme: Scheme) => [...states.map(state => `background/${state}`), "foreground"].map(role =>
      recipe.assignments[scheme][`component/button/primary/${family}/${role}`].color as string);
    const badge = (scheme: Scheme) => {
      const assignments = strict.error.assignments[scheme];
      const paint = (role: string) => {
        const {color, opacity} = assignments[role];
        return opacity === 1 ? color as string : `rgb(from ${color} r g b / ${opacity})`;
      };
      return {
        soft: [...states.map(state => paint(`color/surface/${family}/subtle/${state}`)), paint(`color/text/${family}/default`)],
        solid: [paint(`component/status-badge/solid/${family}`), ...states.slice(1).map(state => paint(`color/surface/${family}/strong/${state}`))],
      };
    };
    plans[family] = { recipe, values: { light: values("light"), dark: values("dark") },
      badge: { light: badge("light"), dark: badge("dark") } };
  }
  return plans;
}

/** The shared config owns this synchronous checkpoint. Registered Buttons own their marks. */
export function createStatusParticipant(root: HTMLElement, onChange: (reports: StatusReports) => void) {
  const document = root.ownerDocument;
  const view = document.defaultView!;
  const owned = new Map<Binding, readonly string[]>();
  const evidence = new Map<Binding, BadgeEvidence>();
  let plans: Plans = {};
  let scheme: Scheme | undefined;
  let reports: StatusReports = Object.freeze({});

  function readCanvas() {
    const probe = document.createElement("span");
    probe.hidden = true;
    probe.style.setProperty("background-color", "var(--color-surface-canvas)", "important");
    root.append(probe);
    try { return rgb(view.getComputedStyle(probe).backgroundColor); }
    finally { probe.remove(); }
  }

  function verifiesRoot(target: Scheme, customCanvas: boolean) {
    const style = view.getComputedStyle(root);
    if (style.colorScheme !== target || hasTint(style)) return false;
    const probe = document.createElement("span");
    probe.hidden = true;
    root.append(probe);
    try {
      const check = (name: string, expected: string) => {
        probe.style.setProperty("color", `var(${name})`, "important");
        return rgb(view.getComputedStyle(probe).color)?.join(",") === hex(expected).join(",");
      };
      return parents.every(role => customCanvas && role.cssVariable === "--color-surface-canvas"
        ? !!readCanvas() : check(role.cssVariable, role.modes[target].resolvedWebValue)) &&
        check("--focus-indicator-color", focusRole(target).resolvedWebValue);
    } finally {
      probe.remove();
    }
  }

  const capture = (binding: Binding): Declaration[] => propertiesFor(binding).map(name =>
    [binding.node.style.getPropertyValue(name), binding.node.style.getPropertyPriority(name)]);
  const set = (binding: Binding, values: readonly Declaration[]) => values.forEach(([value, priority], index) => {
    const name = propertiesFor(binding)[index];
    if (value) binding.node.style.setProperty(name, value, priority);
    else binding.node.style.removeProperty(name);
  });
  const remove = (binding: Binding) => {
    const values = owned.get(binding);
    if (!values) return;
    const { node } = binding;
    capture(binding).forEach(([value, priority], index) => {
      if (value === values[index] && !priority) node.style.removeProperty(propertiesFor(binding)[index]);
    });
    if (node.getAttribute(markerFor(binding)) === markerValue(binding)) node.removeAttribute(markerFor(binding));
    owned.delete(binding);
    evidence.delete(binding);
    managedStyles.set(node, node.getAttribute("style"));
    managedMarks.set(node, node.getAttribute(markerFor(binding)));
  };
  const evaluate = (binding: Binding, strict: boolean) => {
    const { node, family } = binding;
    const plan = plans[family];
    if (!plan || !scheme || root.dataset.hitoColorScheme !== scheme || root.dataset.hitoTheme !== "neutral" ||
        !root.contains(node) || node.matches(':disabled,[aria-disabled="true"],[data-loading="true"]') ||
        (binding.kind === "badge" && node.matches('[data-collapsed="true"],[aria-busy="true"]')) ||
        hasTint(view.getComputedStyle(root)) || hasTint(view.getComputedStyle(node))) {
      remove(binding);
      return;
    }
    const cue = binding.cue();
    if (!cue) { remove(binding); return; }
    const parent = rgb(cue.parentPaint), focus = rgb(cue.focusPaint);
    const standardParent = parent && parents.some(role =>
      hex(role.modes[scheme!].resolvedWebValue).every((value, index) => value === parent[index]));
    const customCanvas = parent && !standardParent && family === "success" && !plans.destructive &&
      readCanvas()?.every((value, index) => value === parent[index]);
    if (!parent || (!standardParent && !customCanvas)) {
      remove(binding);
      return;
    }
    const values = binding.kind === "badge" ? plan.badge[scheme][binding.variant] : plan.values[scheme];
    const badge = binding.kind === "badge" ? readBadgeEvidence(binding, scheme, values, cue) : undefined;
    if (binding.kind === "badge" ? !badge : !focus || contrastRatio(focus, parent) < 3 ||
        values.slice(0, 3).some(value => {
          const fill = hex(value);
          return contrastRatio(fill, parent) < 3 || contrastRatio(hex(values[3]), fill) < 4.5;
        })) { remove(binding); return; }

    const previous = owned.get(binding);
    const marker = markerFor(binding), mark = markerValue(binding);
    if (capture(binding).some(([value, priority], index) => priority || value !== (previous?.[index] ?? "")) ||
        node.getAttribute(marker) !== (previous ? mark : null)) {
      if (strict) throw new Error("A registered status consumer has a conflicting paint owner.");
      remove(binding);
      return;
    }
    if (!previous?.every((value, index) => value === values[index])) {
      set(binding, values.map(value => [value, ""]));
      node.setAttribute(marker, mark);
      owned.set(binding, values);
      managedStyles.set(node, node.getAttribute("style"));
      managedMarks.set(node, mark);
    }

    const style = view.getComputedStyle(node);
    const state = binding.kind === "badge" && binding.host === "span" ? 0
      : node.matches(binding.kind === "badge" ? ':active,[aria-expanded="true"]' : ':active,[aria-expanded="true"],[data-open="true"]') ? 2
      : node.matches(":hover") && view.matchMedia("(hover: hover)").matches ? 1 : 0;
    const matches = (paint: string, index: number) => rgb(paint)?.join(",") === hex(values[index]).join(",");
    const bindingAliases = binding.kind === "badge" ? badgeAliases[binding.variant] : aliases;
    const aliasesMatch = propertiesFor(binding).every((name, index) => style.getPropertyValue(name).trim() === values[index] &&
      style.getPropertyValue(bindingAliases[index]).trim() === values[index]);
    let paintsMatch = false;
    if (badge && binding.kind === "badge") {
      const row = badge.rows[state];
      const composited = paintOn(style.backgroundColor, parent);
      paintsMatch = !!row && !!composited && row.fill === style.backgroundColor && row.ink === style.color &&
        getComputedStyle(binding.label).color === row.ink &&
        [...node.querySelectorAll("[data-icon-name]")].every(icon => {
          const ink = paintOn(getComputedStyle(icon).color, composited);
          return !!ink && contrastRatio(ink, composited) >= 3;
        });
    } else if (binding.kind === "button") {
      paintsMatch = matches(style.backgroundColor, state) && matches(style.color, 3);
    }
    if (!aliasesMatch || !paintsMatch || !binding.cue()) {
      if (strict) throw new Error("A registered status consumer could not verify its staged paint.");
      remove(binding);
    } else if (badge && JSON.stringify(evidence.get(binding)) !== JSON.stringify(badge)) {
      evidence.set(binding, badge);
    }
  };
  const readReports = () => {
    const next: Partial<Record<Family, StatusReport>> = {};
    for (const family of statusFamilies) {
      const plan = plans[family];
      if (!plan) continue;
      const applied = [...owned.keys()].filter(binding => binding.family === family);
      const appliedButtons = applied.filter(binding => binding.kind === "button").length;
      const appliedBadgeSpans = applied.filter(binding => binding.kind === "badge" && binding.host === "span").length;
      const appliedBadgeButtons = applied.filter(binding => binding.kind === "badge" && binding.host === "button").length;
      const badgeEvidence = applied.flatMap(binding => evidence.get(binding) ?? []);
      const prior = reports[family];
      next[family] = prior && prior.recipe === plan.recipe && prior.appliedButtons === appliedButtons &&
        prior.appliedBadgeSpans === appliedBadgeSpans && prior.appliedBadgeButtons === appliedBadgeButtons &&
        prior.badgeEvidence.length === badgeEvidence.length && prior.badgeEvidence.every((row, index) => row === badgeEvidence[index])
        ? prior : Object.freeze({ seed: plan.recipe.seed, scope: "visible-label-primary-button", recipe: plan.recipe,
          appliedButtons, appliedBadgeSpans, appliedBadgeButtons, badgeEvidence: Object.freeze(badgeEvidence) });
    }
    if (statusFamilies.some(family => reports[family] !== next[family])) {
      reports = Object.freeze(next);
      return true;
    }
    return false;
  };
  const update = (binding: Binding, detach = false) => {
    if (detach) remove(binding);
    else evaluate(binding, false);
    if (readReports()) onChange(reports);
  };
  participants.set(document, update);
  const all = () => bindings.get(document) ?? [];
  return {
    get reports() { return reports; },
    stage(settings: StatusSettings, preset: string, target: string) {
      const next = compile(settings);
      const requested = Object.keys(next).length > 0;
      if (requested && (preset !== "neutral" || (target !== "light" && target !== "dark") ||
          !view.CSS?.supports("color", "light-dark(white, black)") || hasTint(view.getComputedStyle(root)))) {
        throw new Error("Status paint requires explicit light or dark on standard neutral surfaces without active tint.");
      }
      if (!requested && !Object.keys(plans).length) return { commit: () => reports, rollback: () => {} };
      const previous = plans, previousScheme = scheme;
      const attrs = ["data-hito-theme", "data-hito-color-scheme"] as const;
      const baseline = attrs.map(name => root.getAttribute(name));
      const writeAttrs = (values: readonly (string | null)[]) => attrs.forEach((name, index) => {
        const value = values[index];
        if (value === null) root.removeAttribute(name);
        else root.setAttribute(name, value);
      });
      const rollback = () => {
        plans = previous;
        scheme = previousScheme;
        writeAttrs(baseline);
        for (const binding of all()) evaluate(binding, false);
        if (readReports()) onChange(reports);
      };
      try {
        writeAttrs([preset, target === "system" ? null : target]);
        if (requested && !verifiesRoot(target as Scheme, !!next.success && !next.destructive)) {
          throw new Error("Status root paint is outside the standard neutral context.");
        }
        plans = next;
        scheme = requested ? target as Scheme : undefined;
        for (const family of statusFamilies) for (const binding of all()) {
          if (binding.family === family) evaluate(binding, true);
        }
      } catch (error) {
        rollback();
        throw error;
      }
      return { rollback, commit() { readReports(); return reports; } };
    },
    reset(family?: Family) {
      plans = family ? Object.fromEntries(Object.entries(plans).filter(([key]) => key !== family)) : {};
      for (const binding of owned.keys()) if (!family || binding.family === family) remove(binding);
      readReports();
      return reports;
    },
    revalidate() {
      for (const binding of all()) evaluate(binding, false);
      if (readReports()) onChange(reports);
    },
    dispose() { participants.delete(document); },
  };
}
