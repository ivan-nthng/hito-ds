import { registryEntriesById } from "../tokens/registry.mjs";

const marker = "[data-hito-standard-tint-boundary]";
const scopeSelector = `${marker}, [data-hito-color-scheme], [data-hito-theme]`;
const bindings = [
  ...["canvas", "base", "raised", "overlay"].map(role => `color/surface/${role}`),
  ...["secondary", "muted"].map(role => `color/text/${role}`),
].map(id => registryEntriesById[id].definition);
const inputOpacity = registryEntriesById["color/border/strong"].definition.resolvedOpacity;
const registered = new WeakMap<HTMLElement, symbol>();

export function registerStandardTintBoundary(node: HTMLElement) {
  const registration = Symbol();
  registered.set(node, registration);
  return () => {
    if (registered.get(node) === registration) registered.delete(node);
  };
}

const ownsBoundary = (node: HTMLElement) =>
  node.isConnected && node.matches(marker) && registered.has(node);

function containsRect(outer: DOMRectReadOnly, inner: DOMRectReadOnly) {
  return inner.width > 0 && inner.height > 0 && outer.left <= inner.left &&
    outer.top <= inner.top && outer.right >= inner.right && outer.bottom >= inner.bottom;
}

function hasPaintEffect(style: CSSStyleDeclaration) {
  return style.opacity !== "1" || style.filter !== "none" ||
    style.backdropFilter !== "none" || style.maskImage !== "none" ||
    style.clipPath !== "none" || style.mixBlendMode !== "normal" || style.transform !== "none" ||
    (style.clip !== "auto" && style.clip !== "");
}

function insideRoundedCoverage(style: CSSStyleDeclaration, outer: DOMRectReadOnly, claim: DOMRectReadOnly) {
  const radii = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius];
  let horizontal = 0, vertical = 0;
  for (const radius of radii) {
    const [x, y = x] = radius.split(" ");
    if (!x.endsWith("px") || !y.endsWith("px")) return false;
    horizontal = Math.max(horizontal, parseFloat(x));
    vertical = Math.max(vertical, parseFloat(y));
  }
  // The center strips are fully painted even when the corners are rounded.
  return (claim.left >= outer.left + horizontal && claim.right <= outer.right - horizontal) ||
    (claim.top >= outer.top + vertical && claim.bottom <= outer.bottom - vertical);
}

function readPaint<T>(node: HTMLElement, read: (color: (value: string) => string | undefined) => T) {
  const probe = node.ownerDocument.createElement("span");
  probe.hidden = true;
  node.append(probe);
  try {
    return read(value => {
      probe.style.removeProperty("color");
      probe.style.setProperty("color", value, "important");
      if (probe.style.color) return getComputedStyle(probe).color;
    });
  } finally {
    probe.remove();
  }
}

function readBindings(node: HTMLElement) {
  const style = getComputedStyle(node);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return readPaint(node, color => {
    const schemePaint = color("light-dark(black, white)");
    if (schemePaint !== "rgb(0, 0, 0)" && schemePaint !== "rgb(255, 255, 255)") return false;
    const scheme = schemePaint === "rgb(0, 0, 0)" ? "light" : "dark";
    const neutral = node.closest('[data-hito-theme="neutral"], [data-hito-theme="inherited"]')
      ?.getAttribute("data-hito-theme") === "neutral";
    function matches(alias: string, carrier: string, expected: string) {
      if (read(carrier)) return false;
      const witness = read(`--hito-standard-tint-reference-${alias.slice(2)}`);
      const actual = read(alias);
      if (!expected) return !witness && !actual;
      const reference = color(expected);
      return !!reference && !!witness && !!actual && color(witness) === reference && color(actual) === reference;
    }
    return bindings.every(binding => matches(binding.cssVariable, binding.cssVariable.replace("--color-", "--hito-tint-"),
      binding.modes[scheme].resolvedWebValue)) &&
      matches("--hito-input-rest-border", "--hito-tint-input-rest-border",
        neutral ? `rgb(from currentColor r g b / ${inputOpacity})` : "");
  });
}

/** Read the current host and an optional claimed region before relying on its standard paint. */
export function readStandardTintBoundary(
  node: HTMLElement,
  scheme: "light" | "dark",
  region?: HTMLElement,
) {
  if (!ownsBoundary(node)) return { ok: false, reason: "ownership" } as const;
  if (node.ownerDocument.defaultView?.matchMedia("(forced-colors: active)").matches) {
    return { ok: false, reason: "forced-colors" } as const;
  }
  const style = getComputedStyle(node);
  const background = scheme === "light" ? "rgb(255, 255, 255)" : "rgb(32, 30, 35)";
  const standardBase = "light-dark(var(--ref-color-basic-white), var(--ref-color-neutral-950))";
  if (readPaint(node, color => color(standardBase)) !== background ||
      style.backgroundColor !== background || style.backgroundImage !== "none" ||
      style.backgroundClip !== "border-box" || style.visibility !== "visible") {
    return { ok: false, reason: "background" } as const;
  }
  const bounds = node.getBoundingClientRect();
  const claim = region?.getBoundingClientRect() ?? bounds;
  if (!containsRect(bounds, claim) ||
      (region && (!node.contains(region) || !insideRoundedCoverage(style, bounds, claim)))) {
    return { ok: false, reason: "coverage" } as const;
  }
  for (let current: HTMLElement | null = region ?? node; current; current = current.parentElement) {
    const currentStyle = getComputedStyle(current);
    if (hasPaintEffect(currentStyle)) return { ok: false, reason: "paint-effect" } as const;
    if (current !== region && /hidden|clip|scroll|auto/.test(`${currentStyle.overflowX} ${currentStyle.overflowY}`) &&
        !containsRect(current.getBoundingClientRect(), claim)) {
      return { ok: false, reason: "coverage" } as const;
    }
  }
  for (const scope of [node, ...node.querySelectorAll<HTMLElement>(scopeSelector)]) {
    if (scope.matches(marker) && !ownsBoundary(scope)) {
      return { ok: false, reason: "ownership" } as const;
    }
    if (!readBindings(scope)) return { ok: false, reason: "bindings" } as const;
  }
  return { ok: true, background, bounds } as const;
}
