import { referenceOpacityById } from './reference-opacity.mjs';
import { semanticIntentColorReferences } from './semantic-color-references.mjs';
// Recipe parameters, not a new reference scale. No arbitrary caller CSS/stops.
export const fillStrengths = Object.freeze(['opacity/0', 'opacity/4', 'opacity/8', 'opacity/12', 'opacity/16']);
export const fillAccentReferences = semanticIntentColorReferences.accent.default;
export const staticFillRecipes = Object.freeze({
  none: Object.freeze({ id: 'none' }),
  'accent-fill': Object.freeze({ id: 'accent-fill', defaultStrength: 'opacity/8' }),
  'accent-fade': Object.freeze({ id: 'accent-fade', defaultStrength: 'opacity/8', angle: 90, interpolation: 'srgb', stops: Object.freeze([0, 100]) }),
});
export function fillAlpha(id) {
  if (!fillStrengths.includes(id) || !referenceOpacityById[id]) throw new TypeError('Unsupported fill strength.');
  return referenceOpacityById[id].value;
}
for (const id of fillStrengths) fillAlpha(id);
if (fillAccentReferences.light !== 'color/brand/700' || fillAccentReferences.dark !== 'color/brand/300') throw new Error('Static fill accent contract changed; review required.');
