import { referenceSpacingById } from "./reference-spacing.mjs";
import { fixedLayoutSpacingById } from "./fixed-layout-spacing.mjs";
import { semanticDurationsById, motionEasings } from "./motion.mjs";

const owned = definition => Object.freeze({ ...definition, sourceTask: "HDS-60", lifecycle: "admitted" });
const dimension = (id, variable, referenceId) => {
  const reference = referenceSpacingById[referenceId];
  return owned({ id, type: "dimension-alias", cssVariable: variable, referenceId,
    webValue: `var(${reference.cssVariable})`, resolvedSourcePx: reference.sourcePx });
};
const duration = semanticDurationsById["motion/duration/emphasis"];
const easing = motionEasings.find(role => role.id === "motion/easing/standard");
const inset = fixedLayoutSpacingById["layout/space/fixed/md"];
const mobileInset = fixedLayoutSpacingById["layout/space/fixed/lg"];
/** Six reusable defaults, not the application artwork recipe. WEB hooks remain caller-overridable. */
export const mediaDefaults = Object.freeze([
  dimension("component/media/dot/size", "--media-dot-size", "space/1"),
  dimension("component/media/live/dot-size", "--media-live-dot-size", "space/1.5"),
  owned({ id: "component/media/live/dim", type: "number", cssVariable: "--media-live-dim", value: 0.45, webValue: "0.45" }),
  owned({ id: "component/media/live/cycle", type: "duration-recipe", cssVariable: "--media-live-cycle",
    semanticId: duration.id, multiplier: 4, resolvedMilliseconds: duration.resolvedMilliseconds * 4,
    webValue: `calc(var(${duration.cssVariable}) * 4)` }),
  owned({ id: "component/media/live/easing", type: "easing-alias", cssVariable: "--media-live-easing",
    referenceId: easing.id, webValue: `var(${easing.cssVariable})` }),
  owned({ id: "component/media/body/inset", type: "responsive-dimension-alias", cssVariable: "--media-body-inset",
    referenceId: inset.id, mobileReferenceId: mobileInset.id, mobileMaxWidth: "64rem",
    webValue: `var(${inset.cssVariable})`, mobileWebValue: `var(${mobileInset.cssVariable})`,
    resolvedSourcePx: inset.resolvedSourcePx, mobileResolvedSourcePx: mobileInset.resolvedSourcePx }),
]);
