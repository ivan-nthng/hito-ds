import { readFile, writeFile } from "node:fs/promises";
import { themePresets } from "./themes.mjs";
import { primaryOwnedProperties } from "./primary-theme.mjs";
const url = new URL("../src/tokens.css", import.meta.url);
const marker = "/* HITO-001 generated theme adapter; run node tokens/build-themes.mjs. */";
const tintCarriers = new Map([
  ...["canvas", "base", "raised", "overlay"].map(name => [`--color-surface-${name}`, `--hito-tint-surface-${name}`]),
  ...["secondary", "muted"].map(name => [`--color-text-${name}`, `--hito-tint-text-${name}`]),
  ["--hito-input-rest-border", "--hito-tint-input-rest-border"],
]);
const withTintCarrier = (name, value) => tintCarriers.has(name) ? `var(${tintCarriers.get(name)}, ${value})` : value;
const css = (await readFile(url, "utf8")).split(marker)[0].trimEnd();
const modes = { light: new Map(), dark: new Map() };
// The existing adapter uses flat declaration rules inside media/layer blocks.
for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  if (!selector.includes(":root") && !selector.includes("data-hito-color-scheme")) continue;
  const targets = selector.includes('="dark"') || selector.includes(':root:not') ? ["dark"] : selector.includes('="light"') ? ["light"] : ["light", "dark"];
  for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    if (!/^(--focus-indicator-color|--color-|--button-.*(?:background|foreground|border)|--editable-text-editing-border|--input-frame-placeholder-active-color$|--type-family-|--status-badge-)/.test(name)) continue;
    for (const mode of targets) modes[mode].set(name, value.trim().replace(/\s+/g, " "));
  }
}
// Guaranteed-invalid reset enables the component's distinct rest/hover fallbacks.
// Neutral scopes still bind this alias to strong, including nested scheme scopes.
modes.light.set("--hito-input-rest-border", "initial");
modes.dark.set("--hito-input-rest-border", "initial");
modes.light.set("--hito-choice-rest-border", "var(--color-border-default)");
modes.dark.set("--hito-choice-rest-border", "var(--color-border-default)");
const declarations = [...modes.light].map(([name, light]) => {
  const dark = modes.dark.get(name) ?? light;
  return `    ${name}: ${withTintCarrier(name, light === dark ? light : `light-dark(${light}, ${dark})`)};`;
}).join("\n");
// Match the authored root and explicit scheme specificity. Keep their canonical mappings
// in place for registry validation and browsers without light-dark support.
const carrierBoundaries = [...tintCarriers.keys()].filter(name => name !== "--hito-input-rest-border").map(name => {
  const light = modes.light.get(name), dark = modes.dark.get(name);
  if (!light || !dark) throw new Error(`Missing tint fallback: ${name}`);
  return `      ${name}: ${withTintCarrier(name, `light-dark(${light}, ${dark})`)};`;
}).join("\n");
const overrides = themePresets.neutral.overrides.map(({ cssVariable, modes }) => `      ${cssVariable}: ${withTintCarrier(cssVariable, `light-dark(${modes.light.webValue}, ${modes.dark.webValue})`)};`).join("\n");
const aliases = Object.entries(themePresets.neutral.aliases).map(([name, target]) => `      ${name}: ${withTintCarrier(name, `var(${target})`)};`).join("\n");
const familyOverrides = Object.entries(themePresets.neutral.familyOverrides).map(([name, value]) => `      ${name}: ${value};`).join("\n");
const boundary = "[data-hito-standard-tint-boundary]";
const boundaryScopes = `${boundary}, ${boundary} [data-hito-color-scheme], ${boundary} [data-hito-theme]`;
const neutralBoundary = new Map([
  ...themePresets.neutral.overrides.map(({ cssVariable, modes }) => [cssVariable, `light-dark(${modes.light.webValue}, ${modes.dark.webValue})`]),
  ...Object.entries(themePresets.neutral.aliases).map(([name, target]) => [name, `var(${target})`]),
]);
const boundaryBindings = (neutral = false) => [...tintCarriers].flatMap(([name, carrier]) => {
  const light = modes.light.get(name), dark = modes.dark.get(name);
  const fallback = (neutral && neutralBoundary.get(name)) || (light === dark ? light : `light-dark(${light}, ${dark})`);
  return [
    `      ${carrier}: initial;`,
    `      ${name}: ${withTintCarrier(name, fallback)};`,
    `      --hito-standard-tint-reference-${name.slice(2)}: ${fallback};`,
  ];
}).join("\n");
// Correct only the admitted accent aliases for inherited system-dark; keep statuses/surfaces/ambient source-owned.
const inheritedSystemAccent = primaryOwnedProperties.filter(name => !name.startsWith("--ref-color-")).map(name => {
  const value = modes.dark.get(name); if (!value) throw new Error(`Missing canonical dark accent alias: ${name}`);
  return `      ${name}: ${value};`;
}).join("\n");
const result = `${css}\n\n${marker}\n@layer hito.tokens {\n  :where([data-hito-theme], [data-hito-color-scheme]) {\n${declarations}\n  }\n  @supports (color: light-dark(white, black)) {\n    :root, [data-hito-color-scheme] {\n${carrierBoundaries}\n    }\n  }\n  [data-hito-color-scheme="light"] { color-scheme: light; }\n  [data-hito-color-scheme="dark"] { color-scheme: dark; }\n  @scope ([data-hito-theme="neutral"]) to ([data-hito-theme="inherited"]) {\n    :scope, [data-hito-color-scheme] {\n${overrides}\n${aliases}\n${familyOverrides}\n    }\n  }\n  ${boundaryScopes} {\n${boundaryBindings()}\n  }\n  @scope ([data-hito-theme="neutral"]) to ([data-hito-theme="inherited"]) {\n    ${boundaryScopes} {\n${boundaryBindings(true)}\n    }\n  }\n  @media (prefers-color-scheme: dark) {\n    :root[data-hito-theme="inherited"]:not([data-hito-color-scheme]) {\n${inheritedSystemAccent}\n    }\n  }\n}\n`;
if (process.argv.includes("--check")) {
  if (await readFile(url, "utf8") !== result) throw new Error("Theme adapter is stale; run tokens/build-themes.mjs");
} else await writeFile(url, result);
