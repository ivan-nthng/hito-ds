import { fixedLayoutRadii } from "./semantic-radii.mjs";
import { responsiveLayoutModes } from "./responsive-layout-spacing.mjs";
import { referenceSpacingById } from "./reference-spacing.mjs";
import { radiusScale } from "./radius-geometry.mjs";

function createResponsiveRadius(size, modeIds) {
  return Object.freeze({
    id: `component/card/radius/responsive/${size}`,
    type: "responsive-dimension-alias",
    cssVariable: `--card-radius-responsive-${size}`,
    sourceTask: "SAVI-165",
    lifecycle: "admitted",
    modes: Object.freeze(Object.fromEntries(responsiveLayoutModes.map((mode, index) => {
      const semanticId = modeIds[index];
      // The accepted LG Card recipe uses space coordinates without expanding the
      // global radius candidate set or inventing a fixed semantic radius role.
      if (mode.id === "lg") {
        const reference = referenceSpacingById[semanticId];
        if (!reference || reference.kind !== "space" || semanticId !== (size === "compact" ? "space/5" : "space/7")) {
          throw new Error(`Missing admitted Card LG coordinate: ${semanticId}`);
        }
        return [mode.id, Object.freeze({
          referenceId: semanticId,
          webValue: `calc(var(${reference.cssVariable}) * var(${radiusScale.cssVariable}))`,
          resolvedSourcePx: reference.sourcePx,
        })];
      }
      const semantic = fixedLayoutRadii.find((radius) => radius.id === semanticId);
      if (!semantic) throw new Error(`Missing Card radius semantic: ${semanticId}`);
      return [mode.id, Object.freeze({
        semanticId,
        webValue: `var(${semantic.cssVariable})`,
        resolvedSourcePx: semantic.resolvedSourcePx,
      })];
    }))),
  });
}

/** Compact Card corners retain a component-owned responsive mapping. */
export const cardCompactResponsiveRadius = createResponsiveRadius("compact", [
  "radius/layout/fixed/md",
  "radius/layout/fixed/lg",
  "space/5",
  "radius/layout/fixed/xl",
]);

/** Spacious cards keep a larger minimum and stop at the admitted layout radius ceiling. */
export const cardComfortableResponsiveRadius = createResponsiveRadius("comfortable", [
  "radius/layout/fixed/xl",
  "radius/layout/fixed/xl",
  "space/7",
  "radius/layout/fixed/2xl",
]);

export const cardResponsiveRadii = Object.freeze([
  cardCompactResponsiveRadius,
  cardComfortableResponsiveRadius,
]);

/** Only Card root padding opts into layout density; header/UI spacing is independent. */
export const cardPaddingAliases = Object.freeze([
  ['fixed-compact', 'layout/space/fixed/sm', ['space/2','space/2','space/2','space/2']],
  ['fixed-comfortable', 'layout/space/fixed/lg', ['space/4','space/4','space/4','space/4']],
  ['responsive-compact', 'layout/space/responsive/sm', ['space/3','space/4','space/4','space/5']],
  ['responsive-comfortable', 'layout/space/responsive/lg', ['space/4','space/5','space/6','space/8']],
].map(([name,semanticId,references]) => Object.freeze({
  id: `component/card/padding/${name}`, cssVariable: `--card-padding-${name}`, semanticId,
  webValue: `var(--${semanticId.replaceAll('/','-')})`, sourceTask:'HDS-21', lifecycle:'admitted',
  modes: Object.freeze(Object.fromEntries(responsiveLayoutModes.map((mode,i)=>[mode.id,Object.freeze({referenceId:references[i],resolvedSourcePx:referenceSpacingById[references[i]].sourcePx})]))),
})));
