import { generatePalette, paletteGenerationMethod } from './generate-palette.mjs';
import { createPalettePreview, palettePreviewMapping } from './palette-preview.mjs';
import { referenceColorsById } from './reference-colors.mjs';
import { semanticSurfaceRolesById, semanticSurfaceRoles, semanticSurfaceForegroundRoles } from './semantic-surfaces.mjs';
import { semanticTextColorRoles } from './semantic-text-colors.mjs';
import { semanticIconColorRoles } from './semantic-icon-colors.mjs';
import { semanticBorderColorRoles } from './semantic-border-colors.mjs';
import { semanticFocusColorRolesById } from './semantic-focus-colors.mjs';
import { buttonColorAliases } from './component-button.mjs';
import { editableTextColorAliases } from './component-editable-text.mjs';
import { contrastRatio, compositeColor } from './validation-helpers.mjs';
import { themePresets } from './themes.mjs';
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const primaryRows = palettePreviewMapping.rows.filter(row => row.name !== '--elevation-tint-ambient-accent');
const colors = [...semanticSurfaceRoles, ...semanticSurfaceForegroundRoles, ...semanticTextColorRoles, ...semanticIconColorRoles, ...semanticBorderColorRoles, ...buttonColorAliases, ...editableTextColorAliases];
const byCss = Object.fromEntries(colors.map(row => [row.cssVariable, row]));
const byId = Object.fromEntries(colors.map(row => [row.id, row]));
const rgb = (color, alpha = 1) => alpha === 1 ? color : `rgb(from ${color} r g b / ${alpha})`;
const active = Object.fromEntries(paletteGenerationMethod.steps.map(step => [step, referenceColorsById[`color/brand/${step}`].webValue.toUpperCase()]));
export const primaryPolicy = freeze({ version: 'hds69-current-standard/1', mapping: palettePreviewMapping.version, presets: Object.keys(themePresets), parents: ['canvas', 'base', 'raised', 'overlay'], derivedAmbient: { variable: '--elevation-tint-ambient-accent', system: 'color/brand/700', explicit: { light: 'color/brand/700', dark: 'color/brand/300' }, application: 'source-owned' }, thresholds: { text: 4.5, selected: 3, editing: 3, focus: 3 } });
export const primaryOwnedProperties = freeze([...paletteGenerationMethod.steps.map(step => referenceColorsById[`color/brand/${step}`].cssVariable), ...primaryRows.map(row => row.name)]);
/** Resolve the CURRENT metadata behind each frozen standard alias; reject map drift instead of changing policy. */
function role(row, scheme, shades) {
  const source = row.name === '--elevation-tint-ambient-accent' ? byId['color/text/accent/default'] : byCss[row.name];
  if (!source?.modes?.[scheme]) throw new Error(`Missing current alias metadata: ${row.name}/${scheme}`);
  let mode = source.modes[scheme], reference = mode.referenceId, alpha = mode.resolvedOpacity ?? source.resolvedOpacity ?? 1;
  if (mode.baseId) { const base = byId[mode.baseId]; reference = base?.modes?.[scheme]?.referenceId ?? mode.baseId; }
  const expected = typeof row[scheme] === 'number' ? `color/brand/${row[scheme]}` : null;
  if (alpha !== row.opacity || (expected && reference !== expected) || (!expected && referenceColorsById[reference]?.webValue.toUpperCase() !== row[scheme])) throw new Error(`Standard/current role conflict: ${row.name}/${scheme}`);
  const step = /^color\/brand\/(\d+)$/.exec(reference);
  return { reference, color: step ? shades[Number(step[1])] : referenceColorsById[reference].webValue.toUpperCase(), opacity: alpha };
}
/** Registry-derived current contexts, independent of the old warm-canvas preview examples. */
export function currentPrimaryContext() {
  const context = {};
  for (const scheme of ['light', 'dark']) {
    const foreground = byId['color/foreground/on-accent-strong'].modes[scheme];
    const primary = byId['color/text/primary'].modes[scheme];
    const neutral = Object.fromEntries(['default', 'hover', 'pressed'].map(state => { const role = semanticSurfaceRolesById[`color/surface/neutral/subtle/${state}`]; return [state, { reference: role.modes[scheme].referenceId, color: role.modes[scheme].resolvedWebValue, opacity: role.resolvedOpacity }]; }));
    const focus = semanticFocusColorRolesById[`color/focus/on-${scheme === 'light' ? 'light' : 'dark'}`];
    context[scheme] = { parents: primaryPolicy.parents.map(layer => { const role = semanticSurfaceRolesById[`color/surface/${layer}`]; return { role: role.id, variable: role.cssVariable, reference: role.modes[scheme].referenceId, color: role.modes[scheme].resolvedWebValue }; }), foreground: { reference: foreground.referenceId, color: foreground.resolvedWebValue }, primary: { reference: primary.referenceId, color: primary.resolvedWebValue }, focus: { reference: focus.referenceId, color: focus.resolvedWebValue }, neutral };
  }
  return freeze(context);
}
/** @param {string} input @param {any} [previous] */
export function resolvePrimaryPalette(input, previous = null) {
  return resolvePrimary(input, previous);
}

// Private fixture entry. Only the four paired P1 surfaces replace canonical parents.
export function resolveProspectivePrimaryPalette(input, tint) {
  return resolvePrimary(input, null, tint);
}

function resolvePrimary(input, previous, tint = null) {
  const generated = generatePalette(input);
  if (!generated.ok) return freeze({ ok: false, error: { code: generated.error.code, message: generated.error.message } });
  const historical = createPalettePreview(generated);

  try {
    const canonical = currentPrimaryContext();
    const context = tint === null ? canonical : Object.fromEntries(Object.entries(canonical).map(([scheme, value]) => [scheme, {
      ...value,
      parents: value.parents.map(parent => ({ ...parent, color: tint[scheme][parent.variable].color })),
    }]));
    const checks = [], schemes = {};
    const check = (preset, scheme, pair, first, second, minimum) => { const ratio = contrastRatio(first, second); checks.push({ preset, scheme, pair, ratio, minimum, pass: ratio >= minimum }); };
    for (const scheme of ['light', 'dark']) {
      const c = context[scheme], roles = Object.fromEntries(primaryRows.map(row => [row.name, role(row, scheme, generated.shades)]));
      const before = previous?.schemes?.[scheme]?.roles ?? Object.fromEntries(primaryRows.map(row => [row.name, role(row, scheme, active)]));
      schemes[scheme] = { roles, styles: Object.fromEntries(Object.entries(roles).map(([name, value]) => [name, rgb(value.color, value.opacity)])), changedRoles: Object.entries(roles).flatMap(([name, after]) => before[name]?.color === after.color && before[name]?.opacity === after.opacity ? [] : [{ name, before: before[name], after }]) };
      for (const preset of primaryPolicy.presets) {
        for (const row of themePresets[preset].overrides) if (roles[row.cssVariable]) { const m = row.modes[scheme], frozen = primaryRows.find(x => x.name === row.cssVariable); if (m.referenceId !== (typeof frozen[scheme] === 'number' ? `color/brand/${frozen[scheme]}` : byCss[row.cssVariable].modes[scheme].referenceId) || m.opacity !== frozen.opacity) throw new Error(`Preset/current role conflict: ${preset}/${row.cssVariable}`); }
        for (const p of c.parents) {
          for (const step of scheme === 'light' ? [600,700,800] : [400,300,200]) { check(preset,scheme,`strong${step}/foreground/${p.role}`,generated.shades[step],c.foreground.color,4.5);check(preset,scheme,`selected${step}/${p.role}`,generated.shades[step],p.color,3); }
          for (const step of scheme === 'light' ? [700,800] : [300,200]) check(preset,scheme,`accent-text${step}/${p.role}`,generated.shades[step],p.color,4.5);
          for (const [i, alpha] of [.08,.12,.16].entries()) check(preset,scheme,`soft${alpha}/${p.role}`,generated.shades[scheme === 'light' ? (i ? 800 : 700) : (i ? 200 : 300)],compositeColor(generated.shades[scheme === 'light' ? 700 : 300],p.color,alpha),4.5);
          for (const [state,n] of Object.entries(c.neutral)) { const input = compositeColor(n.color,p.color,n.opacity), edge = compositeColor(generated.shades[scheme === 'light' ? 800 : 200],input,.8);check(preset,scheme,`editing-inner/${state}/${p.role}`,edge,input,3);check(preset,scheme,`editing-outer/${state}/${p.role}`,edge,p.color,3); }
          check(preset,scheme,`focus/${p.role}`,c.focus.color,p.color,3);
        }
      }
    }
    const failed = checks.filter(x => !x.pass);
    if (failed.length) { const f = failed[0]; return freeze({ ok: false, error: { code: 'CONTRAST_FAILED', message: `${f.preset}/${f.scheme}: ${f.pair} requires ${f.minimum}:1; got ${f.ratio.toFixed(3)}:1.`, failed } }); }
    if (!historical.ok) return historical;
    const styles = Object.fromEntries(paletteGenerationMethod.steps.map(step => [referenceColorsById[`color/brand/${step}`].cssVariable, generated.shades[step]]));
    for (const row of primaryRows) styles[row.name] = `light-dark(${schemes.light.styles[row.name]}, ${schemes.dark.styles[row.name]})`;
    const old = previous?.shades ?? active;
    return freeze({ ok: true, report: { inputSeed: generated.inputSeed, seed: generated.seed, anchorStep: generated.anchorStep, algorithm: generated.algorithm, template: generated.template, mapping: palettePreviewMapping.version, policy: primaryPolicy.version, derivedAmbient: primaryPolicy.derivedAmbient, shades: generated.shades, changedShades: paletteGenerationMethod.steps.flatMap(step => old[step] === generated.shades[step] ? [] : [{ step, before: old[step], after: generated.shades[step] }]), context, schemes, validation: checks, styles } });
  } catch (e) { return freeze({ ok: false, error: { code: 'POLICY_CONFLICT', message: e.message } }); }
}
