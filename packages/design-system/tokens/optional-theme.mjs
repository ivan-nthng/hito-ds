// Pure internal planning only. Numeric candidates never authorize consumer paint or DOM writes.
import { generatePalette, paletteGenerationMethod } from './generate-palette.mjs';
import { compositeColor, contrastRatio } from './validation-helpers.mjs';
import { referenceColorsById } from './reference-colors.mjs';
import { referenceOpacityById } from './reference-opacity.mjs';
import { registryEntriesById } from './registry.mjs';
import { themePresets } from './themes.mjs';
import { secondaryRoles, secondaryMappingVersion } from './secondary-accent.mjs';

const schemes = ['light', 'dark'];
const layers = ['canvas', 'base', 'raised', 'overlay'].map(name => 'color/surface/' + name);
const textRoles = ['primary', 'secondary', 'muted'].map(name => 'color/text/' + name);
const requiredRoles = [...layers, ...textRoles, 'color/surface/subtle', 'color/border/strong',
  ...['default', 'hover', 'pressed'].map(state => 'color/surface/neutral/subtle/' + state)];
const properties = [...layers.map(id => '--' + id.replaceAll('/', '-')), '--color-text-secondary', '--color-text-muted', '--hito-input-rest-border'];
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const copy = value => JSON.parse(JSON.stringify(value));
const stable = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
const same = (a, b) => stable(a) === stable(b);
const hex = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
const revision = value => typeof value === 'string' && /^sha256:[\da-f]{64}$/i.test(value);
const fail = (code, path, message, pair) => { throw { code, path, message, ...(pair ? { pair } : {}) }; };
function data(value, path = 'input', seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return;
  if (!value || typeof value !== 'object' || seen.has(value)) fail('INVALID_DATA', path, 'Finite acyclic plain data is required.');
  if (Array.isArray(value) ? Object.getPrototypeOf(value) !== Array.prototype : ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('INVALID_DATA', path, 'Unsupported data prototype.');
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (typeof key !== 'string' || !Object.hasOwn(descriptor, 'value') || !descriptor.enumerable && !(Array.isArray(value) && key === 'length')) fail('INVALID_DATA', path, 'Accessors, symbols and hidden fields are unsupported.');
    if (Array.isArray(value) && key !== 'length' && !/^(0|[1-9]\d*)$/.test(key)) fail('INVALID_DATA', path, 'Array metadata is unsupported.');
    if (key !== 'length' || !Array.isArray(value)) data(descriptor.value, path + '.' + key, seen);
  }
  seen.delete(value);
}
function keys(value, allowed, required, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key)) || required.some(key => !Object.hasOwn(value, key))) fail('INVALID_SHAPE', path, 'Unexpected or missing fields.');
}
function role(id, scheme, trail = []) {
  if (trail.includes(id) || !registryEntriesById[id]) fail('SOURCE_ROLE_ERROR', id, 'Unresolvable source role.');
  const definition = registryEntriesById[id].definition, mode = definition.modes?.[scheme];
  const reference = mode?.referenceId ?? mode?.baseId ?? definition.referenceId ?? definition.colorReferenceId ?? definition.baseSemanticId;
  const opacity = mode?.resolvedOpacity ?? definition.resolvedOpacity ?? 1;
  const opacityReference = mode?.opacityReferenceId ?? definition.opacityReferenceId;
  let color = mode?.resolvedWebValue ?? definition.resolvedWebValue;
  if (!color && hex(definition.webValue)) color = definition.webValue;
  if (!color && reference) color = role(reference, scheme, [...trail, id]).color;
  if (!color && definition.kind === 'contextual-alpha') color = 'currentColor';
  if (!color) fail('SOURCE_ROLE_ERROR', id, 'Missing source paint.');
  return { color, opacity, reference: reference ?? 'currentColor', ...(opacityReference ? { opacityReference } : {}) };
}
const canonical = Object.fromEntries(schemes.map(scheme => [scheme, Object.fromEntries(requiredRoles.map(id => [id, role(id, scheme)]))]));
const bindings = {
  usd: { foreground: 'color/text/secondary', background: 'color/surface/neutral/subtle/pressed' },
  muted: { foreground: 'color/text/muted', background: 'color/surface/subtle', currentColor: 'foreground' },
  inputRest: { foreground: 'color/text/primary', states: ['default', 'hover'] },
};
const acceptedFocusSourceRevision = 'sha256:7bec070bcc23b142eb60f6ff88340750847ec0b5882a01f75c2da81da9ce3c07';
const versions = { generator: paletteGenerationMethod.algorithm, template: paletteGenerationMethod.template,
  recipe: 'hds-tint/1', mapping: 'hds-tint-owned-seven/1', roles: 'hds-neutral-context/1',
  secondary: secondaryMappingVersion, inputRestAlias: themePresets.neutral.aliases['--hito-input-rest-border'] };
export const optionalThemeContract = freeze({ version: 'hds-optional-theme/1', contextVersion: 'hds-optional-context/1',
  versions, acceptedFocusSourceRevision, ownedProperties: properties, requiredContextRoles: requiredRoles, bindings,
  validationScope: 'paired-seven-role-numeric-structural-only', consumerValidation: 'pending', applicable: false });

function palette(seed, supplied, path) {
  if (!hex(seed)) fail('INVALID_SEED', path, 'An explicit opaque HEX6 seed is required.');
  const generated = generatePalette(seed);
  if (!generated.ok) fail('INVALID_PALETTE', path, 'Existing generator refused the seed.');
  if (supplied !== null && supplied !== undefined) {
    const expected = hex(supplied.inputSeed) ? generatePalette(supplied.inputSeed) : null;
    if (!expected?.ok || expected.seed !== generated.seed || !same(supplied, expected)) fail('FORGED_PALETTE', path, 'Palette must exactly match the existing generator identity and all generated data.');
  }
  return generated;
}
function context(value) {
  keys(value, ['version', 'preset', 'identity', 'currentIdentity', 'versions', 'focus', 'primary', 'secondary', 'bindings', 'schemes'],
    ['version', 'preset', 'identity', 'currentIdentity', 'versions', 'focus', 'primary', 'secondary', 'bindings', 'schemes'], 'context');
  if (value.version !== optionalThemeContract.contextVersion || !same(value.versions, versions)) fail('CONTEXT_VERSION', 'context.versions', 'Known source/mapping/generator versions are required.');
  if (value.preset !== 'neutral') fail('UNSUPPORTED_PRESET', 'context.preset', 'This paired source contract supports the neutral preset only.');
  if (!revision(value.identity) || value.identity !== value.currentIdentity) fail('STALE_CONTEXT', 'context.identity', 'Explicit matching snapshot/current source identities are required.');
  keys(value.focus, ['version', 'sourceRevision', 'currentSourceRevision', 'width', 'offset'], ['version', 'sourceRevision', 'currentSourceRevision', 'width', 'offset'], 'context.focus');
  if (value.focus.version !== 'standard-focus-ring/1' || value.focus.width !== 2 || value.focus.offset !== 2 || value.focus.sourceRevision !== acceptedFocusSourceRevision || value.focus.sourceRevision !== value.focus.currentSourceRevision) fail('STALE_FOCUS_SOURCE', 'context.focus', 'The accepted source-owned focus identity and geometry are required; pixels are not certified here.');
  if (!same(value.bindings, bindings)) fail('BINDING_MISMATCH', 'context.bindings', 'Consumer source references must match the fixed mapping.');
  keys(value.schemes, schemes, schemes, 'context.schemes');
  for (const scheme of schemes) {
    keys(value.schemes[scheme], requiredRoles, requiredRoles, 'context.schemes.' + scheme);
    for (const id of requiredRoles) if (!same(value.schemes[scheme][id], canonical[scheme][id])) fail('CONTEXT_ROLE_MISMATCH', 'context.schemes.' + scheme + '.' + id, 'Known untinted source paint/reference/alpha metadata is required.');
  }
  keys(value.primary, ['seed', 'palette'], ['seed', 'palette'], 'context.primary');
  if (value.primary.seed === null) { if (value.primary.palette !== null) fail('AMBIGUOUS_PRIMARY', 'context.primary', 'No seed means no supplied primary palette.'); }
  else palette(value.primary.seed, value.primary.palette, 'context.primary');
  keys(value.secondary, ['enabled', 'seed', 'palette', 'activeRoleIds'], ['enabled', 'seed', 'palette', 'activeRoleIds'], 'context.secondary');
  if (typeof value.secondary.enabled !== 'boolean') fail('INVALID_SECONDARY', 'context.secondary.enabled', 'Explicit accent usage is required.');
  if (value.secondary.seed === null) {
    if (value.secondary.enabled || value.secondary.palette !== null) fail('INVALID_SECONDARY', 'context.secondary', 'Active usage or supplied palette requires a seed.');
  } else palette(value.secondary.seed, value.secondary.palette, 'context.secondary');
  const active = value.secondary.enabled ? secondaryRoles.map(item => item.id).sort() : [];
  if (!Array.isArray(value.secondary.activeRoleIds) || !same([...value.secondary.activeRoleIds].sort(), active)) fail('SECONDARY_CONTEXT_MISMATCH', 'context.secondary.activeRoleIds', 'Explicit prospective active role identities must agree with accent usage; no apply report is inferred.');
}
function requested(value = { enabled: false, seed: null, source: 'independent' }) {
  keys(value, ['enabled', 'seed', 'source'], ['enabled', 'seed'], 'surfaceTint');
  const result = { enabled: value.enabled, seed: value.seed, source: value.source ?? 'independent' };
  if (typeof result.enabled !== 'boolean' || !['independent', 'secondary'].includes(result.source)) fail('INVALID_SETTING', 'surfaceTint', 'Explicit enabled and supported source are required.');
  if (result.source === 'secondary' && result.seed !== null) fail('AMBIGUOUS_SOURCE', 'surfaceTint.seed', 'A secondary source serializes the reference, never a copied independent seed.');
  if (result.source === 'independent' && result.seed !== null && !hex(result.seed)) fail('INVALID_SEED', 'surfaceTint.seed', 'Inactive drafts also require HEX6 or null.');
  if (hex(result.seed)) result.seed = result.seed.toUpperCase();
  return result;
}
const opaque = channels => '#' + channels.map(value => Math.round(value).toString(16).padStart(2, '0')).join('').toUpperCase();
function assignments(sourcePalette) {
  return Object.fromEntries(schemes.map(scheme => {
    const base = canonical[scheme], roles = {};
    for (const id of layers) roles['--' + id.replaceAll('/', '-')] = sourcePalette ? {
      color: opaque(compositeColor(sourcePalette.shades[scheme === 'light' ? 700 : 300], base[id].color, scheme === 'light' ? .04 : .08)),
      opacity: 1, reference: versions.recipe, baseline: copy(base[id]), step: scheme === 'light' ? 700 : 300,
      mix: scheme === 'light' ? .04 : .08,
    } : copy(base[id]);
    for (const name of ['secondary', 'muted']) roles['--color-text-' + name] = sourcePalette && scheme === 'dark'
      ? { color: referenceColorsById['color/neutral/' + (name === 'secondary' ? 100 : 200)].webValue, opacity: 1, reference: 'color/neutral/' + (name === 'secondary' ? 100 : 200) }
      : copy(base['color/text/' + name]);
    roles['--hito-input-rest-border'] = sourcePalette
      ? { color: base['color/text/primary'].color, opacity: referenceOpacityById['opacity/64'].value, reference: 'color/text/primary', opacityReference: 'opacity/64' }
      : { ...copy(base['color/border/strong']), binding: versions.inputRestAlias };
    return [scheme, roles];
  }));
}
function evaluate(roles) {
  const pairs = [];
  const check = (scheme, category, parent, foreground, background, minimum, detail = {}) => {
    const ratio = contrastRatio(foreground, background);
    pairs.push({ scheme, category, parent, foreground, background, minimum, ratio, pass: ratio >= minimum, ...detail });
  };
  for (const scheme of schemes) for (const id of layers) {
    const base = canonical[scheme], candidate = roles[scheme], parent = candidate['--' + id.replaceAll('/', '-')].color;
    const content = [base['color/text/primary'].color, candidate['--color-text-secondary'].color, candidate['--color-text-muted'].color];
    const ratios = content.map(color => contrastRatio(color, parent));
    if (!(ratios[0] > ratios[1] && ratios[1] > ratios[2])) fail('HIERARCHY_REFUSAL', scheme + '/' + id, 'Fixed primary > secondary > muted hierarchy failed.', { scheme, parent: id, ratios });
    for (const [index, color] of content.entries()) {
      check(scheme, 'text', id, color, parent, 4.5, { role: textRoles[index] });
      check(scheme, 'currentColor-subtle', id, color, compositeColor(color, parent, base['color/surface/subtle'].opacity), 4.5, { role: textRoles[index], opacityReference: base['color/surface/subtle'].opacityReference });
    }
    const fill = compositeColor(base['color/surface/neutral/subtle/pressed'].color, parent, base['color/surface/neutral/subtle/pressed'].opacity);
    check(scheme, 'usd-affix', id, content[1], fill, 4.5, { role: bindings.usd.foreground, opacityReference: 'opacity/12' });
    check(scheme, 'generic-muted-pressed', id, content[2], fill, 4.5, { role: bindings.muted.foreground, opacityReference: 'opacity/12' });
    for (const state of bindings.inputRest.states) {
      const layer = base['color/surface/neutral/subtle/' + state], inputFill = compositeColor(layer.color, parent, layer.opacity);
      const edge = compositeColor(candidate['--hito-input-rest-border'].color, inputFill, candidate['--hito-input-rest-border'].opacity);
      check(scheme, 'input-edge-inner', id, edge, inputFill, 3, { state, opacityReference: 'opacity/64' });
      check(scheme, 'input-edge-outer', id, edge, parent, 3, { state, opacityReference: 'opacity/64' });
    }
  }
  const failed = pairs.find(pair => !pair.pass);
  if (failed) fail('PAIR_REFUSAL', failed.scheme + '/' + failed.parent + '/' + failed.category, 'Fixed assignment failed; no tuning is permitted.', failed);
  return pairs;
}
function diff(before, after) {
  return schemes.flatMap(scheme => properties.filter(property => !same(before?.[scheme]?.[property] ?? null, after[scheme][property]))
    .map(property => ({ scheme, property, before: copy(before?.[scheme]?.[property] ?? null), after: copy(after[scheme][property]) })));
}
/** Source identities are consistency inputs, not external attestation or DOM/consumer validation. */
export function planOptionalTheme(input, previous = null) {
  let retained = null;
  try {
    if (previous !== null) {
      data(previous, 'previous');
      const replay = planOptionalTheme(previous.input);
      if (!replay.ok || replay.status !== 'candidate' || !same(replay.candidate, previous)) fail('INVALID_PREVIOUS', 'previous', 'Only an unchanged reproducible numeric candidate may be retained/restored.');
      retained = copy(previous);
    }
    data(input); keys(input, ['context', 'surfaceTint', 'palette'], ['context'], 'input'); context(input.context);
    const setting = requested(input.surfaceTint);
    if (!setting.enabled && input.palette != null) fail('INVALID_SETTING', 'input.palette', 'An off plan cannot accept an unused source palette.');
    if (!setting.enabled) return freeze({ ok: true, status: 'off', applicable: false, candidate: null,
      request: setting, restore: retained ? copy(retained.restore) : null, diff: retained ? diff(retained.roles, retained.restore.assignments) : [], consumerValidation: 'pending' });
    const sourceSeed = setting.source === 'secondary' ? input.context.secondary.seed : setting.seed;
    if (setting.source === 'secondary' && sourceSeed === null) fail('DEPENDENCY_MISSING', 'context.secondary.seed', 'Enabled linked tint requires the configured secondary seed, independently of accent usage.');
    const sourcePalette = palette(sourceSeed, input.palette, 'surfaceTint.source');
    const roles = assignments(sourcePalette), validation = evaluate(roles);
    const candidate = { version: optionalThemeContract.version, input: copy(input), request: setting,
      source: { reference: setting.source, resolvedSeed: sourcePalette.seed, generator: sourcePalette.algorithm, template: sourcePalette.template,
        secondaryAccentEnabled: input.context.secondary.enabled },
      provenance: { versions: copy(versions), contextIdentity: input.context.identity, focusSourceRevision: input.context.focus.sourceRevision,
        foregroundChanges: { light: 'untinted source bindings retained', dark: { primary: 'color/neutral/50 (protected)', secondary: 'color/neutral/100', muted: 'color/neutral/200' } } },
      roles, restore: { kind: 'logical-source-bindings-only', assignments: assignments(null), declarationsAndPriorities: 'future-owner-capture-required' },
      validation: { scope: optionalThemeContract.validationScope, pairs: validation, consumerValidation: 'pending' }, applicable: false };
    return freeze({ ok: true, status: 'candidate', applicable: false, candidate, diff: diff(retained?.roles, roles), consumerValidation: 'pending',
      revalidation: { sourceContextChanged: retained ? !same(retained.input.context, input.context) : true,
        sourceSeedChanged: retained ? retained.source.resolvedSeed !== sourcePalette.seed : true } });
  } catch (error) {
    return freeze({ ok: false, status: 'refused', applicable: false, candidate: null, retained,
      error: error?.code ? copy(error) : { code: 'INVALID_DATA', path: 'input', message: 'Unsupported input data.' }, consumerValidation: 'pending' });
  }
}
