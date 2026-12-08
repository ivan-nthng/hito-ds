// HDS-53: pure local paired planning, not a registry export or DOM writer.
import { generatePalette } from './generate-palette.mjs';
import { compositeColor, contrastRatio } from './validation-helpers.mjs';
import { referenceOpacityById } from './reference-opacity.mjs';

const schemes = ['light', 'dark'];
const layers = ['canvas', 'base', 'raised', 'overlay'].map(name => 'color/surface/' + name);
const intents = ['neutral', 'accent', 'info', 'success', 'warning', 'destructive'];
const states = ['default', 'hover', 'pressed', 'open'];
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze); Object.freeze(value);
  }
  return value;
};
const copy = value => JSON.parse(JSON.stringify(value));
const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const opaqueHex = channels => '#' + channels.map(n => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase();
const stateFill = state => state === 'open' ? 'pressed' : state;
const textRole = (intent, state) => intent === 'neutral' ? 'color/text/primary' : 'color/text/' + intent + '/' + (state === 'default' ? 'default' : 'hover');
const componentForegroundIntents = ['info', 'warning', 'destructive'];
const buttonTextRole = (intent, state) => componentForegroundIntents.includes(intent)
  ? 'component/button/' + intent + '/foreground/' + (state === 'default' ? 'default' : 'hover')
  : textRole(intent, state);
const required = new Set([...layers, 'color/surface/subtle', 'color/surface/scrim', 'color/foreground/on-scrim',
  'color/text/primary', 'color/text/secondary', 'color/text/muted', 'color/text/disabled',
  'color/icon/default', 'color/icon/secondary', 'color/icon/muted', 'color/icon/disabled',
  'color/border/strong', 'color/border/accent/default', 'color/border/accent/hover', 'component/editable-text/editing-border']);
for (const intent of intents) {
  required.add('color/foreground/on-' + intent + '-strong');
  required.add('component/button/secondary/' + intent + '/border');
  if (intent !== 'neutral') required.add('component/button/primary/' + intent + '/foreground');
  for (const state of ['default', 'hover', 'pressed']) {
    if (intent !== 'neutral') required.add('component/button/primary/' + intent + '/background/' + state);
    for (const kind of ['strong', 'subtle']) required.add('color/surface/' + intent + '/' + kind + '/' + state);
  }
  if (intent !== 'neutral') for (const state of ['default', 'hover']) {
    required.add('color/text/' + intent + '/' + state); required.add('color/icon/' + intent + '/' + state);
  }
}
for (const intent of componentForegroundIntents) for (const state of ['default', 'hover']) {
  required.add(buttonTextRole(intent, state));
}
export const accentTintPreviewContract = freeze({
  version: 'hds-tint-planner/1', recipe: 'hds-tint/1', coverage: 'hds-tint-coverage/2',
  layers, requiredRoles: [...required],
});

function validateBaseline(baseline) {
  const invalid = message => { throw { code: 'INVALID_BASELINE', setting: 'baseline', message }; };
  const identity = baseline?.identity, current = baseline?.currentIdentity;
  const identityKeys = ['source', 'theme', 'mapping', 'revision'];
  if (!identity || !current || identityKeys.some(key => typeof identity[key] !== 'string' || !identity[key] || typeof current[key] !== 'string' || !current[key])) invalid('Explicit snapshot and current source/theme/mapping/revision identities are required.');
  if (identityKeys.some(key => identity[key] !== current[key])) throw { code: 'STALE_BASELINE', setting: 'baseline', message: 'Snapshot identity differs from caller current identity.' };
  const coverage = baseline.coverage;
  if (coverage?.version !== accentTintPreviewContract.coverage || !Array.isArray(coverage.parents) || coverage.parents.length !== 4 || new Set(coverage.parents).size !== 4 || coverage.parents.some(id => !layers.includes(id))) invalid('Current coverage version and exactly the four admitted parent roles are required.');
  if (coverage.inputBoundary !== 'essential' || coverage.checkboxBoundary !== 'essential' || !['essential', 'decorative-with-label'].includes(coverage.secondaryButtonBoundary) || coverage.focusWidth !== 2 || coverage.focusOffset !== 2 || coverage.disabled !== 'inactive-native-unchanged' || coverage.loading !== 'nonactivating-currentColor') invalid('Complete boundary/focus/disabled/loading coverage is required.');
  for (const scheme of schemes) {
    const snapshot = baseline.schemes?.[scheme], roles = snapshot?.roles, aliases = snapshot?.aliases;
    if (!roles || !aliases || ['focus', 'inputBorder', 'checkboxBorder'].some(key => typeof aliases[key] !== 'string' || !roles[aliases[key]])) invalid('Paired resolved roles and control/focus aliases are required: ' + scheme);
    if (!['color/focus/on-light', 'color/focus/on-dark'].includes(aliases.focus) || ['inputBorder', 'checkboxBorder'].some(key => !['color/border/default', 'color/border/strong'].includes(aliases[key]))) invalid('Unsupported control/focus alias: ' + scheme);
    for (const id of required) if (!Object.hasOwn(roles, id)) invalid('Missing ' + scheme + ' role: ' + id);
    for (const [id, role] of Object.entries(roles)) {
      if (!role || !(hex(role.color) || role.color === 'currentColor') || typeof role.reference !== 'string' || !role.reference || !Number.isFinite(role.opacity) || role.opacity < 0 || role.opacity > 1) invalid('Invalid resolved role/provenance: ' + scheme + '/' + id);
      if (role.color === 'currentColor' && !['color/surface/subtle', 'color/border/subtle', 'color/border/default', 'color/border/strong', 'color/border/disabled'].includes(id)) invalid('Unsupported currentColor role: ' + id);
      if (role.opacity < 1 && (!referenceOpacityById[role.opacityReference] || referenceOpacityById[role.opacityReference].value !== role.opacity)) invalid('Missing or inconsistent alpha provenance: ' + id);
    }
    for (const id of layers) if (!hex(roles[id].color) || roles[id].opacity !== 1) invalid('Tint parent must be opaque: ' + id);
    if (roles[layers[1]].color.toUpperCase() !== roles[layers[3]].color.toUpperCase()) invalid('Base and overlay must be equal.');
    if (roles[aliases.focus].opacity !== 1 || !hex(roles[aliases.focus].color)) invalid('Focus must be explicitly resolved and opaque.');
  }
}

// Internal paint projection shared by the separately versioned assessments.
export function projectTintPair(roles, scheme, category, foreground, stack, minimum, state, required = true, classification = 'active') {
  const color = id => roles[id].color === 'currentColor' ? roles['color/text/primary'].color : roles[id].color;
  const paint = (id, parent, currentColor) => compositeColor(roles[id].color === 'currentColor' ? currentColor : color(id), parent, roles[id].opacity);

  let background = color(stack[0]);
  const currentColor = color(foreground);
  for (const id of stack.slice(1)) background = paint(id, background, currentColor);
  const renderedForeground = paint(foreground, background, currentColor), ratio = contrastRatio(renderedForeground, background);
  return { scheme, category, state, foreground, background: stack.at(-1), parent: stack[0], stack: [...stack],
    composedForeground: renderedForeground, composedBackground: background, ratio, minimum, required,
    meetsMinimum: ratio >= minimum, pass: !required || ratio >= minimum, classification };
}

// Coverage is generated here, never supplied as a caller PASS verdict or reduced threshold.
function evaluate(snapshot, scheme) {
  const { roles, aliases } = snapshot, report = [];
  const check = (...args) => report.push(projectTintPair(roles, scheme, ...args));
  for (const parent of layers) {
    for (const foreground of ['color/text/primary', 'color/text/secondary', 'color/text/muted']) {
      check('text', foreground, [parent], 4.5, 'default');
      check('contextual-text', foreground, [parent, 'color/surface/subtle'], 4.5, 'default');
    }
    for (const foreground of ['color/icon/default', 'color/icon/secondary', 'color/icon/muted']) check('essential-icon', foreground, [parent], 3, 'default');
    check('scrim-content', 'color/foreground/on-scrim', [parent, 'color/surface/scrim'], 4.5, 'default');
    for (const intent of intents) for (const state of states) {
      const fill = 'color/surface/' + intent + '/strong/' + stateFill(state), on = 'color/foreground/on-' + intent + '-strong';
      check('strong-content-spinner', on, [parent, fill], 4.5, intent + '/' + state);
      check('essential-selected-boundary', fill, [parent], 3, intent + '/' + state);
      const buttonFill = intent === 'neutral' ? fill : 'component/button/primary/' + intent + '/background/' + stateFill(state);
      const buttonOn = intent === 'neutral' ? on : 'component/button/primary/' + intent + '/foreground';
      check('button-primary-content', buttonOn, [parent, buttonFill], 4.5, intent + '/' + state);
      check('button-primary-boundary', buttonFill, [parent], 3, intent + '/' + state);
      if (state === 'default') check('loading-spinner', buttonOn, [parent, buttonFill], 4.5, intent + '/loading', true, 'nonactivating-currentColor');
      if (intent !== 'neutral') check('essential-intent-icon', 'color/icon/' + intent + '/' + (state === 'default' ? 'default' : 'hover'), [parent], 3, intent + '/' + state);
      for (const variant of ['secondary', 'soft', 'ghost']) {
        const stack = [parent];
        if (variant === 'soft' || state !== 'default') stack.push('color/surface/' + intent + '/subtle/' + stateFill(state));
        // Keep every v1 generic semantic guarantee, with its original stack and threshold.
        const genericForeground = intent === 'neutral' && variant === 'soft' ? 'color/text/secondary' : textRole(intent, state);
        check('semantic-intent-text', genericForeground, stack, 4.5, variant + '/' + intent + '/' + state);
        const foreground = intent === 'neutral' && variant === 'soft' ? 'color/text/secondary' : buttonTextRole(intent, state);
        check('button-' + variant + '-text', foreground, stack, 4.5, intent + '/' + state);
        if (variant === 'secondary') check('button-secondary-border', 'component/button/secondary/' + intent + '/border', stack, 3, intent + '/' + state,
          snapshot.secondaryButtonBoundary === 'essential', snapshot.secondaryButtonBoundary);
      }
    }
    for (const state of ['default', 'hover', 'pressed', 'editing/default', 'editing/hover', 'editing/pressed']) {
      const editing = state.startsWith('editing/');
      const fill = 'color/surface/neutral/subtle/' + (editing ? state.slice(8) : state);
      const stack = [parent, fill], border = editing ? 'component/editable-text/editing-border' : aliases.inputBorder;
      for (const foreground of ['color/text/primary', 'color/text/secondary', 'color/text/muted']) check('input-text', foreground, stack, 4.5, state);
      check('input-boundary', border, stack, 3, state);
      check('focus-outer', aliases.focus, [parent], 3, 'input/' + state);
      check('focus-inner', aliases.focus, stack, 3, 'input/' + state);
    }
    for (const state of states) {
      const rest = [parent, 'color/surface/base'];
      check('checkbox-rest-boundary', state === 'default' ? aliases.checkboxBorder : 'color/border/accent/' + (state === 'hover' ? 'default' : 'hover'), rest, 3, state);
      check('focus-outer', aliases.focus, [parent], 3, 'checkbox-unchecked/' + state);
      check('focus-inner', aliases.focus, rest, 3, 'checkbox-unchecked/' + state);
      const stack = [parent, 'color/surface/accent/strong/' + stateFill(state)];
      check('checkbox-content', 'color/foreground/on-accent-strong', stack, 4.5, state);
      check('focus-outer', aliases.focus, [parent], 3, 'checkbox/' + state);
      check('focus-inner', aliases.focus, stack, 3, 'checkbox/' + state);
      const neutral = [parent]; if (state !== 'default') neutral.push('color/surface/neutral/subtle/' + stateFill(state));
      check('focus-outer', aliases.focus, [parent], 3, 'neutral-secondary/' + state);
      check('focus-inner', aliases.focus, neutral, 3, 'neutral-secondary/' + state);
    }
    for (const foreground of ['color/text/disabled', 'color/icon/disabled']) check('disabled', foreground, [parent, 'color/surface/neutral/subtle/default'], 4.5, 'disabled', false, 'inactive-native-unchanged');
  }
  return report;
}

/**
 * Internal snapshot: identity/currentIdentity {source,theme,mapping,revision}; coverage matches
 * accentTintPreviewContract; schemes.light/dark {roles:{id:{color,opacity,reference,opacityReference?}},
 * aliases:{focus,inputBorder,checkboxBorder}}. Caller owns freshness of currentIdentity.
 * Reset is {enabled:false,seed:null}; omitted settings default off, not previous-setting merge.
 * Never freezes/mutates previousApplied or caller baseline. No prior object => caller keeps baseline.
 */
export function createAccentTintPreview(input, previousApplied = null) {
  let validation = { coverage: accentTintPreviewContract.coverage, inherited: [], candidate: [] };
  const fail = error => Object.freeze({ ok: false, applied: previousApplied, error: freeze(error), validation: freeze(validation) });
  try {
    if (!input || typeof input !== 'object') throw { code: 'INVALID_INPUT', setting: 'interaction', message: 'Explicit input is required.' };
    const setting = (value, name) => {
      if (value === undefined) return { enabled: false, seed: null };
      if (!value || typeof value.enabled !== 'boolean' || !(value.seed === null || typeof value.seed === 'string')) throw { code: 'INVALID_SETTING', setting: name, message: 'Expected enabled boolean and seed string/null.' };
      return { enabled: value.enabled, seed: value.seed };
    };
    const secondAccent = setting(input.secondAccent, 'secondAccent');
    if (secondAccent.enabled) throw { code: 'SECOND_ACCENT_NOT_IMPLEMENTED', setting: 'secondAccent', message: 'This slice plans tint only.' };
    const settings = { secondAccent, surfaceTint: setting(input.surfaceTint, 'surfaceTint') };
    validateBaseline(input.baseline);
    const baseline = copy(input.baseline), candidate = copy(baseline.schemes);
    let palette = null;
    if (settings.surfaceTint.enabled) {
      if (!hex(settings.surfaceTint.seed)) throw { code: 'INVALID_SEED', setting: 'surfaceTint', message: 'Enabled tint requires opaque #RRGGBB.' };
      palette = generatePalette(settings.surfaceTint.seed);
      if (!palette.ok) throw { code: 'INVALID_SEED', setting: 'surfaceTint', message: 'Enabled tint requires opaque #RRGGBB.', generator: palette.error };
      settings.surfaceTint.seed = palette.seed;
    }
    for (const scheme of schemes) {
      baseline.schemes[scheme].secondaryButtonBoundary = baseline.coverage.secondaryButtonBoundary;
      candidate[scheme].secondaryButtonBoundary = baseline.coverage.secondaryButtonBoundary;
      validation.inherited.push(...evaluate(baseline.schemes[scheme], scheme));
      if (palette) for (const id of layers) {
        const step = scheme === 'light' ? 700 : 300, mix = scheme === 'light' ? .04 : .08;
        const before = baseline.schemes[scheme].roles[id];
        candidate[scheme].roles[id] = { ...before, reference: 'hds-tint/1', color: opaqueHex(compositeColor(palette.shades[step], before.color, mix)), opacity: 1,
          tint: { recipe: 'hds-tint/1', seed: palette.seed, step, mix, baseline: copy(before), generator: palette.algorithm } };
      }
      validation.candidate.push(...evaluate(candidate[scheme], scheme));
    }
    const pairKey = pair => JSON.stringify([pair.scheme, pair.category, pair.state, pair.foreground, pair.stack]);
    const inheritedByKey = new Map(validation.inherited.map(pair => [pairKey(pair), pair]));
    validation.candidate = validation.candidate.map(pair => {
      const before = inheritedByKey.get(pairKey(pair));
      return { ...pair, baselineRatio: before.ratio, baselinePass: before.pass,
        change: !before.pass ? (!pair.pass ? (pair.ratio === before.ratio ? 'inherited-unchanged' : 'inherited-changed') : 'resolved-baseline-failure') : (!pair.pass ? 'regression' : 'pass') };
    });
    const inheritedFailures = validation.inherited.filter(pair => !pair.pass);
    const failures = validation.candidate.filter(pair => !pair.pass);
    if (inheritedFailures.length || failures.length) {
      const pair = inheritedFailures[0] ?? failures[0];
      return fail({ code: inheritedFailures.length ? 'BASELINE_CONTRAST_FAILED' : 'CONTRAST_FAILED', setting: inheritedFailures.length ? 'baseline' : 'surfaceTint',
        message: 'Paired transaction rejected; no foreground, focus, step or opacity solving.', ...pair,
        inheritedFailures: inheritedFailures.length, candidateFailures: failures.length });
    }
    for (const scheme of schemes) {
      delete candidate[scheme].secondaryButtonBoundary;
      candidate[scheme].styles = Object.fromEntries(layers.map(id => ['--' + id.replaceAll('/', '-'), candidate[scheme].roles[id].color]));
    }
    return Object.freeze({ ok: true, error: null, applied: freeze({ version: accentTintPreviewContract.version,
      baselineIdentity: baseline.identity, settings, schemes: candidate, validation }) });
  } catch (error) {
    return fail(error?.code ? error : { code: 'INVALID_BASELINE', setting: 'baseline', message: 'Snapshot must be complete serializable resolved data.' });
  }
}
