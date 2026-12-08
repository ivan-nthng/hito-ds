import { semanticTextColorRolesById } from "./semantic-text-colors.mjs";

/** Keep the selected theme's semantic chain live; resolved values are diagnostic only. */
export const inputFrameColorAliases = Object.freeze([Object.freeze({
  id: "component/input-frame/placeholder/active",
  type: "color",
  kind: "mode-semantic-alias",
  purpose: "active-native-input-placeholder",
  cssVariable: "--input-frame-placeholder-active-color",
  modes: Object.freeze(Object.fromEntries(
    Object.entries({ light: "color/text/muted", dark: "color/text/secondary" }).map(([mode, referenceId]) => {
      const semantic = semanticTextColorRolesById[referenceId];
      return [mode, Object.freeze({
        referenceId,
        webValue: `var(${semantic.cssVariable})`,
        resolvedWebValue: semantic.modes[mode].resolvedWebValue,
      })];
    }),
  )),
  sourceTask: "HDS-57",
  lifecycle: "admitted",
})]);
