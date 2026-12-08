// Pure, source-bound P2 assessment. It does not authorize applying a tint.
import { accentTintPreviewContract, projectTintPair } from './accent-tint-preview.mjs';
import { planOptionalTheme } from './optional-theme.mjs';
import { registryEntriesById } from './registry.mjs';
import { resolveSecondaryPalette } from './secondary-accent.mjs';
import { contrastRatio } from './validation-helpers.mjs';

export const tintConsumerCoverage = 'hds-tint-consumer/1';
export const tintInputSourceRevision = 'sha256:ace6ce8691fa35f030ce879ed6f10559bdc979121316ce7b70bc762e27b20150';

const { layers, requiredRoles } = accentTintPreviewContract;
const schemes = ['light', 'dark'];
const states = ['default', 'hover', 'pressed', 'open'];
const intents = ['neutral', 'accent', 'info', 'success', 'warning', 'destructive'];
const roleId = (kind, name) => `color/${kind}/${name}`;
const text = name => roleId('text', name);
const focus = scheme => roleId('focus', 'on-' + scheme);
const fillState = state => state === 'open' ? 'pressed' : state;
const surface = (intent, kind, state) => roleId('surface', `${intent}/${kind}/${fillState(state)}`);
const clone = value => JSON.parse(JSON.stringify(value));
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

function sourceRole(id, scheme, visited = []) {
  const definition = registryEntriesById[id]?.definition;
  if (!definition || visited.includes(id)) throw Error(`Missing source paint: ${scheme}/${id}`);
  const mode = definition.modes?.[scheme];
  const reference = mode?.referenceId ?? mode?.baseId ?? definition.referenceId ?? definition.colorReferenceId ?? definition.baseSemanticId;
  const color = mode?.resolvedWebValue ?? definition.resolvedWebValue ??
    (/^#[\da-f]{6}$/i.test(definition.webValue) ? definition.webValue :
      reference ? sourceRole(reference, scheme, [...visited, id]).color :
        definition.kind === 'contextual-alpha' ? 'currentColor' : null);
  if (!color) throw Error(`Missing source paint: ${scheme}/${id}`);
  return { color, opacity: mode?.resolvedOpacity ?? definition.resolvedOpacity ?? 1 };
}

function companionRows(companion, scheme, parent, roles, rows) {
  const palette = companion.report.schemes[scheme];
  const paints = { ...roles, ...palette.roles };
  const project = (row, foreground, stack) => ({
    ...projectTintPair(paints, scheme, row.category, foreground, stack, row.minimum, row.state, row.required, row.classification),
    consumer: 'companion Button', variant: row.variant ?? null, sourceBaselineRatio: row.ratio,
  });
  for (const row of companion.report.validation.pairs) {
    if (row.scheme !== scheme || row.parentId !== parent) continue;
    const stack = row.fillId ? [parent, row.fillId] : [parent];
    switch (row.category) {
      case 'sole-essential-strong-fill':
        rows.push(project(row, row.fillId, [parent]));
        break;
      case 'mandatory-focus-outer':
        rows.push(project(row, palette.focus.id, [parent]));
        break;
      case 'mandatory-focus-fill':
        rows.push(project(row, palette.focus.id, stack));
        break;
      case 'sole-essential-border-inner':
      case 'semantic-border-inner':
        rows.push(project(row, row.borderId, stack));
        break;
      case 'sole-essential-border-outer':
      case 'semantic-border-outer':
        rows.push(project(row, row.borderId, [parent]));
        break;
      default:
        rows.push(project(row, row.foregroundId, stack));
    }
  }
}

function assessScheme(plan, scheme, context, companion) {
  const rows = [];
  const roles = Object.fromEntries([...new Set([...requiredRoles, focus(scheme),
    'color/text/destructive/default', 'color/border/destructive/default', 'color/border/destructive/hover',
    'color/text/success/default', 'color/border/success/hover',
  ])].map(id => [id, sourceRole(id, scheme)]));
  const assignments = plan.roles[scheme];
  for (const id of [...layers, text('secondary'), text('muted')]) roles[id] = assignments['--' + id.replaceAll('/', '-')];
  roles['input/rest-edge'] = assignments['--hito-input-rest-border'];
  const add = (consumer, category, foreground, stack, minimum, state, required = true, classification = 'active') => {
    rows.push({ ...projectTintPair(roles, scheme, category, foreground, stack, minimum, state, required, classification), consumer });
  };
  const boundary = (consumer, category, foreground, stack, state) => {
    const inner = projectTintPair(roles, scheme, category + '-inner', foreground, stack, 3, state);
    const outer = roles[stack[0]].color;
    const ratio = contrastRatio(inner.composedForeground, outer);
    rows.push({ ...inner, consumer }, { ...inner, consumer, category: category + '-outer',
      background: stack[0], composedBackground: outer, ratio, meetsMinimum: ratio >= 3, pass: ratio >= 3 });
  };

  for (const parent of layers) {
    for (const name of ['primary', 'secondary', 'muted']) {
      add('Text', 'text', text(name), [parent], 4.5, 'default');
      add('Text', 'contextual-text', text(name), [parent, 'color/surface/subtle'], 4.5, 'default');
    }
    for (const name of ['default', 'secondary', 'muted']) add('Icon', 'essential-icon', roleId('icon', name), [parent], 3, 'default');
    add('Scrim', 'scrim-content', 'color/foreground/on-scrim', [parent, 'color/surface/scrim'], 4.5, 'default');

    for (const state of ['default', 'hover', 'pressed', 'focus']) {
      const stack = [parent, surface('neutral', 'subtle', state === 'focus' ? 'pressed' : state)];
      add('Input', 'input-text', text('primary'), stack, 4.5, state);
      add('Input', 'input-affix', text('secondary'), stack, 4.5, state);
      add('Input', 'active-placeholder', text(scheme === 'light' ? 'muted' : 'secondary'), stack, 4.5, state);
      boundary('Input', 'input-boundary', state === 'focus' ? 'component/editable-text/editing-border' : 'input/rest-edge', stack, state);
      for (const intent of ['destructive', 'success']) {
        const edge = state === 'hover' || state === 'focus'
          ? `color/border/${intent}/hover` : text(`${intent}/default`);
        boundary('Input', 'validation-boundary', edge, stack, `${intent}/${state}`);
      }
    }
    // HDS90 verified the writable Input's 2px outline and 2px gap on the parent.
    add('Input', 'focus-inner-gap', focus(scheme), [parent], 3, 'focus');
    add('Input', 'focus-outer', focus(scheme), [parent], 3, 'focus');

    for (const intent of intents) for (const state of states) {
      const phase = state === 'default' ? 'default' : 'hover';
      const strong = surface(intent, 'strong', state);
      const on = 'color/foreground/on-' + intent + '-strong';
      const primary = intent === 'neutral' ? strong : `component/button/primary/${intent}/background/${fillState(state)}`;
      const content = intent === 'neutral' ? on : `component/button/primary/${intent}/foreground`;
      if (state !== 'open') add('Semantic strong content', 'strong-content', on, [parent, strong], 4.5, `${intent}/${state}`);
      const labelled = context.primaryCue === 'visible-label';
      const glyph = context.primaryCue === 'reviewed-glyph';
      add('Button', 'button-primary-content', content, [parent, primary], glyph ? 3 : 4.5, `${intent}/${state}`, labelled || glyph);
      add('Button', 'button-primary-boundary', primary, [parent], 3, `${intent}/${state}`, !labelled && !glyph,
        labelled || glyph ? 'supporting-fill' : 'essential');
      if (intent !== 'neutral') add('Icon', 'essential-intent-icon', roleId('icon', `${intent}/${phase}`), [parent], 3, `${intent}/${state}`);
      const foreground = intent === 'neutral' ? text('primary') :
        ['info', 'warning', 'destructive'].includes(intent) ? `component/button/${intent}/foreground/${phase}` : text(`${intent}/${phase}`);
      for (const variant of ['secondary', 'soft', 'ghost']) {
        const stack = variant === 'soft' || state !== 'default' ? [parent, surface(intent, 'subtle', state)] : [parent];
        const ink = intent === 'neutral' && variant === 'soft' ? text('secondary') : foreground;
        add('Button', `button-${variant}-text`, ink, stack, 4.5, `${intent}/${state}`);
        if (variant === 'secondary') add('Button', 'button-secondary-border', `component/button/secondary/${intent}/border`, stack, 3, `${intent}/${state}`, false, 'supporting-border');
      }
    }
    add('Button', 'focus-inner-gap', focus(scheme), [parent], 3, 'focus');
    add('Button', 'focus-outer', focus(scheme), [parent], 3, 'focus');
    for (const state of ['default', 'hover', 'pressed']) {
      const checked = surface('accent', 'strong', state);
      const rest = [parent, 'color/surface/base'];
      const border = 'color/border/strong';
      boundary('Checkbox', 'checkbox-rest-boundary', border, rest, state);
      const invalidBorder = 'color/border/destructive/default';
      boundary('Checkbox', 'checkbox-invalid-boundary', invalidBorder, rest, 'unchecked/' + state);
      add('Checkbox', 'checkbox-selected-boundary', checked, [parent], 3, state);
      add('Checkbox', 'checkbox-mark', 'color/foreground/on-accent-strong', [parent, checked], 3, state);
      add('Checkbox', 'focus-outer', focus(scheme), [parent], 3, state);
      add('Checkbox', 'focus-inner-gap', focus(scheme), [parent], 3, state);
      add('Checkbox', 'nonadjacent-focus-fill', focus(scheme), [parent, checked], 3, state, false, 'verified-offset-gap');
      add('Radio', 'radio-rest-boundary', state === 'default' ? border : 'color/border/accent/hover', rest, 3, state);
      add('Radio', 'radio-selected-boundary', 'color/border/accent/' + (state === 'default' ? 'default' : 'hover'), rest, 3, state);
      add('Radio', 'radio-selected-dot', surface('accent', 'strong', 'default'), rest, 3, state);
      add('Switch', 'switch-thumb', 'color/icon/default', rest, 3, state);
      add('Switch', 'switch-selected-thumb', 'color/foreground/on-accent-strong', [parent, checked], 3, state);
      for (const consumer of ['Radio', 'Switch']) {
        add(consumer, 'focus-outer', focus(scheme), [parent], 3, state);
        add(consumer, 'focus-inner-gap', focus(scheme), [parent], 3, state);
      }
    }
    // The enabled invalid selected rule outranks the ordinary hover and pressed paint.
    const invalidStack = [parent, 'color/surface/base'];
    for (const value of ['checked', 'indeterminate']) for (const state of ['default', 'hover', 'pressed', 'focus']) {
      const selectedState = value + '/' + state;
      const ink = text('destructive/default');
      boundary('Checkbox', 'checkbox-invalid-boundary', ink, invalidStack, selectedState);
      add('Checkbox', 'checkbox-invalid-mark', ink, invalidStack, 3, selectedState);
    }
    for (const name of ['text', 'icon']) add('Inactive control', 'disabled', roleId(name, 'disabled'),
      [parent, surface('neutral', 'subtle', 'default')], 4.5, 'disabled', false, 'inactive-native-unchanged');
    for (const variant of ['primary', 'secondary', 'soft', 'ghost']) {
      const inactiveStack = ['primary', 'soft'].includes(variant) ? [parent, surface('neutral', 'subtle', 'pressed')] : [parent];
      add('Button', 'disabled', text('disabled'), inactiveStack, 4.5, variant, false, 'inactive-native-unchanged');
      add('Button', 'loading', text('disabled'), inactiveStack, 4.5, variant, false, 'nonactivating-currentColor');
    }
    if (companion) companionRows(companion, scheme, parent, roles, rows);
  }
  return rows;
}

export function assessTintConsumer(input, context, previous = null) {
  const coverage = tintConsumerCoverage;
  let retained = null;
  const refused = (error, rows = []) => freeze({ ok: false, status: 'refused', applicable: false, coverage, retained, error, rows });
  if (previous !== null) {
    const replay = assessTintConsumer(previous.input, previous.context);
    if (replay.status !== 'candidate' || JSON.stringify(replay.candidate) !== JSON.stringify(previous)) return refused({ code: 'INVALID_PREVIOUS' });
    retained = clone(replay.candidate);
  }
  const planned = planOptionalTheme(input, retained?.plan ?? null);
  if (!planned.ok) return refused(planned.error);
  if (planned.status === 'off') return freeze({ ok: true, status: 'off', coverage, applicable: false, restore: planned.restore });
  if (context?.inputSourceRevision !== tintInputSourceRevision || context.currentInputSourceRevision !== tintInputSourceRevision) {
    return refused({ code: 'INPUT_SOURCE_MISMATCH' });
  }
  if (context?.checkboxGeometry !== 'verified-offset-gap') return refused({ code: 'UNSUPPORTED_CHECKBOX_GEOMETRY', geometry: context?.checkboxGeometry ?? null });
  if (!['visible-label', 'reviewed-glyph', 'blank', 'aria-label-only', 'unknown'].includes(context?.primaryCue)) return refused({ code: 'UNKNOWN_PRIMARY_CUE' });
  const plan = planned.candidate;
  try {
    const companion = input.context.secondary.enabled ? resolveSecondaryPalette(input.context.secondary.seed) : null;
    if (companion && !companion.ok) return refused(companion.error);
    const rows = schemes.flatMap(scheme => assessScheme(plan, scheme, context, companion));
    // Keep the specific admitted companion regression visible even if another pair also fails.
    const failed = rows.find(row => !row.pass && row.consumer === 'companion Button') ?? rows.find(row => !row.pass);
    if (failed) return refused({ code: 'PAIR_REFUSAL', pair: failed }, rows);
    return freeze({ ok: true, status: 'candidate', coverage, applicable: false,
      candidate: { input: clone(input), context: clone(context), plan, rows } });
  } catch (error) {
    return refused({ code: 'MISSING_SOURCE_BINDING', message: error.message });
  }
}
