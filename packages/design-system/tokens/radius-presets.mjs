import { fixedLayoutRadii, resolveConcentricInnerRadius } from './semantic-radii.mjs';
import { referenceSpacingById } from './reference-spacing.mjs';

/** Supported first configuration mechanism; the low-level radius scale remains finite-positive. */
export const radiusPresets = Object.freeze([0.75, 1, 1.25]);
export function createRadiusPreset(scale = 1, { compactInsetSpacingId = 'space/2' } = {}) {
  if (!radiusPresets.includes(scale)) throw new RangeError('Corners must be 0.75, 1 or 1.25.');
  const relationship = (component, outerRadiusId, insetSpacingId, separatedRadiusId) => {
    const outer = fixedLayoutRadii.find(r => r.id === outerRadiusId);
    const inset = referenceSpacingById[insetSpacingId];
    if (!outer || !inset) throw Error(`${component}: missing parent/inset recipe`);
    if (inset.sourcePx >= outer.resolvedSourcePx * scale) {
      const inner = fixedLayoutRadii.find(r => r.id === separatedRadiusId);
      if (!inner) throw Error(`${component}: separated inset ${insetSpacingId} needs an independent radius`);
      return Object.freeze({ component, kind: 'separated', outerRadiusId, insetSpacingId, outerPx: outer.resolvedSourcePx * scale, insetPx: inset.sourcePx, innerPx: inner.resolvedSourcePx * scale });
    }
    const resolved = resolveConcentricInnerRadius({ outerRadiusId, insetSpacingId, borderWidthId: 'border/width/0', scale });
    return Object.freeze({ component, kind: 'concentric', outerRadiusId, insetSpacingId, outerPx: resolved.resolvedOuterSourcePx, insetPx: resolved.resolvedInsetSourcePx, innerPx: resolved.resolvedInnerSourcePx, referenceId: resolved.innerReferenceId });
  };
  // Exact existing parent padding/radius recipes; no DOM measurement or arbitrary nesting inference.
  const compact = relationship('Compact raised card', 'radius/layout/fixed/lg', compactInsetSpacingId, null);
  const raised = relationship('Raised surface', 'radius/layout/fixed/md', 'space/3', 'radius/layout/fixed/xs');
  return Object.freeze({ scale, relationships: Object.freeze({ compact, raised }), styles: Object.freeze({
    '--radius-scale': String(scale),
    '--pilot-concentric-radius': `${compact.innerPx / 16}rem`,
    '--pilot-separated-radius': `${raised.innerPx / 16}rem`,
  }) });
}
export function updateRadiusPreset(scale, previous = createRadiusPreset()) {
  try { return { preview: createRadiusPreset(scale), error: null }; }
  catch (error) { return { preview: previous, error: error instanceof Error ? error.message : 'Invalid corner recipe; last valid geometry retained.' }; }
}
