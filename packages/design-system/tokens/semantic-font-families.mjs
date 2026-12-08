const familyDefinitions = [
  {
    id: "font/family/base",
    cssVariable: "--type-family-base",
    sourceCssVariable: "--font-hito-base-source",
    preferredFamily: "Instrument Sans",
    figmaAdapterFamily: "Instrument Sans",
    webFallbacks: Object.freeze([
      "system-ui",
      "-apple-system",
      "BlinkMacSystemFont",
      '"Segoe UI"',
      "sans-serif",
    ]),
  },
  {
    id: "font/family/display",
    cssVariable: "--type-family-display",
    sourceCssVariable: "--font-hito-display-source",
    preferredFamily: "Poppins",
    figmaAdapterFamily: "Poppins",
    webFallbacks: Object.freeze([
      'var(--font-hito-base-selection, var(--font-hito-base-source, "Instrument Sans"))',
      "system-ui",
      "-apple-system",
      "BlinkMacSystemFont",
      '"Segoe UI"',
      "sans-serif",
    ]),
  },
  {
    id: "font/family/mono",
    cssVariable: "--type-family-mono",
    sourceCssVariable: "--font-hito-mono-source",
    preferredFamily: "Fira Mono",
    figmaAdapterFamily: "Fira Mono",
    webFallbacks: Object.freeze([
      "ui-monospace",
      '"SFMono-Regular"',
      "Menlo",
      "Monaco",
      "Consolas",
      '"Liberation Mono"',
      "monospace",
    ]),
  },
];

export const semanticFontFamilies = Object.freeze(
  familyDefinitions.map((definition) => {
    const selectionCssVariable = definition.sourceCssVariable.replace("-source", "-selection");
    const webValue = [`var(${selectionCssVariable}, var(${definition.sourceCssVariable}, "${definition.preferredFamily}"))`, ...definition.webFallbacks].join(", ");
    return Object.freeze({ ...definition, selectionCssVariable, webValue,
      neutralWebValue: definition.id === "font/family/display" ? `var(${selectionCssVariable}, var(--type-family-base))` : webValue,
      identityStatus: "active-replaceable-adapter", source: "google-fonts-vendored-woff2" });
  }),
);

export const semanticFontFamiliesById = Object.freeze(
  Object.fromEntries(semanticFontFamilies.map((family) => [family.id, family])),
);

export const semanticFontFamilyPolicy = Object.freeze({
  canonicalOwner: "frontend-registry",
  preferredFamilies: "ivan-accepted-google-font-adapters",
  rejectedLegacyFamilies: Object.freeze(["Inter", "Roboto Mono"]),
  actualFontFiles: "storybook-local-woff2-assets",
  licenseEvidence: "vendored-upstream-ofl-1.1",
  automaticFontFetch: "none-vendored-assets",
  browserExternalRequest: "none",
  fallbackRequired: true,
  directComponentFamilyValue: "prohibited",
  familyReplacement: "rebind-semantic-slot-without-changing-metric-role-ids",
  figmaDirection: "downstream-adapter-only",
});
