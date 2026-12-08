import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { registryEntriesById } from './registry.mjs';
import { referenceOpacityById } from './reference-opacity.mjs';
import { generatePalette } from './generate-palette.mjs';
import { compositeColor, contrastRatio } from './validation-helpers.mjs';
import { themePresets } from './themes.mjs';
import { createAccentTintPreview, projectTintPair, accentTintPreviewContract as contract } from './accent-tint-preview.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const seeds = ['#2563EB', '#A83D72', '#808080', '#FFFACD'];
const required = [...contract.requiredRoles, 'color/focus/on-light', 'color/focus/on-dark', 'color/border/default'];
function canonicalRole(id, scheme, trail = []) {
  assert(!trail.includes(id), 'Canonical fixture cycle: ' + id);
  const entry = registryEntriesById[id]; assert(entry, 'Unknown canonical fixture role: ' + id);
  const d = entry.definition, mode = d.modes?.[scheme];
  const reference = mode?.referenceId ?? mode?.baseId ?? d.referenceId ?? d.colorReferenceId ?? d.baseSemanticId;
  const opacity = mode?.resolvedOpacity ?? d.resolvedOpacity ?? 1;
  const opacityReference = mode?.opacityReferenceId ?? d.opacityReferenceId;
  let color = mode?.resolvedWebValue ?? d.resolvedWebValue;
  if (!color && /^#[0-9A-F]{6}$/i.test(d.webValue)) color = d.webValue;
  if (!color && reference) color = canonicalRole(reference, scheme, [...trail, id]).color;
  if (!color && d.kind === 'contextual-alpha') color = 'currentColor';
  assert(color, 'Unresolved canonical fixture: ' + id);
  return { color, opacity, reference: reference ?? (color === 'currentColor' ? 'currentColor' : id), ...(opacityReference ? { opacityReference } : {}) };
}
function baseline(synthetic = false) {
  const modes = Object.fromEntries(['light', 'dark'].map(scheme => [scheme, {
    roles: Object.fromEntries(required.map(id => [id, canonicalRole(id, scheme)])),
    aliases: { focus: 'color/focus/on-' + (scheme === 'light' ? 'light' : 'dark'), inputBorder: 'color/border/strong', checkboxBorder: 'color/border/strong' },
  }]));
  // Explicit synthetic conforming theme for transaction mechanics; NEVER canonical usability proof.
  // No such recoloring occurs in the planner or any protected source.
  if (synthetic) for (const [scheme, snapshot] of Object.entries(modes)) {
    for (const [id, role] of Object.entries(snapshot.roles)) {
      if (contract.layers.includes(id)) role.color = scheme === 'light' ? '#FFFFFF' : ({
        'color/surface/canvas': '#000000', 'color/surface/base': '#050505',
        'color/surface/raised': '#0A0A0A', 'color/surface/overlay': '#050505',
      })[id];
      else if (id === 'color/surface/scrim') role.color = '#000000';
      else if (id.startsWith('color/foreground/') || id.endsWith('/foreground')) role.color = '#FFFFFF';
      else if (id.includes('/strong/') || (id.startsWith('component/button/primary/') && id.includes('/background/'))) role.color = '#767676';
      else if (role.color !== 'currentColor') role.color = scheme === 'light' ? '#000000' : '#FFFFFF';
      role.reference = 'synthetic-conforming-fixture/' + id;
    }
  }
  const identity = { source: synthetic ? 'synthetic-conforming-fixture' : 'current-registry', theme: synthetic ? 'synthetic' : 'neutral-current-colors', mapping: contract.coverage,
    revision: createHash('sha256').update(JSON.stringify(modes)).digest('hex') };
  return { identity, currentIdentity: { ...identity }, coverage: { version: contract.coverage, parents: [...contract.layers],
    inputBoundary: 'essential', checkboxBoundary: 'essential', secondaryButtonBoundary: 'decorative-with-label',
    focusWidth: 2, focusOffset: 2, disabled: 'inactive-native-unchanged', loading: 'nonactivating-currentColor' }, schemes: modes };
}
const input = (base, seed) => ({ baseline: base, surfaceTint: { enabled: true, seed } });
test('pair projection preserves the original coverage/2 row shape and currentColor math', () => {
  const base = baseline();
  const result = createAccentTintPreview(input(base, seeds[0]));
  const row = result.validation.inherited.find(pair => pair.scheme === 'dark' &&
    pair.category === 'contextual-text' && pair.foreground === 'color/text/muted' &&
    pair.parent === 'color/surface/raised');
  const projected = projectTintPair(base.schemes.dark.roles, row.scheme, row.category, row.foreground,
    row.stack, row.minimum, row.state, row.required, row.classification);
  assert.deepEqual(projected, row);
  assert.equal(result.validation.coverage, 'hds-tint-coverage/2');
});
const success = () => {
  const result = createAccentTintPreview(input(baseline(true), seeds[0]));
  assert.equal(result.ok, true, JSON.stringify(result.error)); return result.applied;
};

test('paired recipe is deterministic, immutable, four opaque layers only; protected alpha roles unchanged', () => {
  for (const seed of seeds) {
    const base = baseline(true), before = clone(base), first = createAccentTintPreview(input(base, seed)), second = createAccentTintPreview(input(base, seed));
    assert.equal(first.ok, true, JSON.stringify(first.error)); assert.deepEqual(first, second); assert.deepEqual(base, before);
    assert(!Object.isFrozen(base)); assert(Object.isFrozen(first.applied.schemes.dark.roles));
    const palette = generatePalette(seed);
    for (const scheme of ['light', 'dark']) {
      const actual = first.applied.schemes[scheme], step = scheme === 'light' ? 700 : 300, mix = scheme === 'light' ? .04 : .08;
      assert.deepEqual(Object.keys(actual.styles).sort(), contract.layers.map(id => '--' + id.replaceAll('/', '-')).sort());
      for (const [id, role] of Object.entries(actual.roles)) {
        if (!contract.layers.includes(id)) { assert.deepEqual(role, base.schemes[scheme].roles[id]); continue; }
        const expected = '#' + compositeColor(palette.shades[step], base.schemes[scheme].roles[id].color, mix).map(n => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase();
        assert.equal(role.color, expected); assert.equal(role.opacity, 1); assert.match(role.color, /^#[A-F0-9]{6}$/);
        assert.equal(role.tint.recipe, 'hds-tint/1'); assert.equal(role.tint.step, step); assert.equal(role.tint.mix, mix); assert.deepEqual(role.tint.baseline, base.schemes[scheme].roles[id]);
      }
      assert.equal(actual.roles['color/surface/base'].color, actual.roles['color/surface/overlay'].color);
    }
    assert(first.applied.validation.candidate.some(pair => pair.stack.length > 1 && pair.category === 'input-text'));
    assert(first.applied.validation.candidate.some(pair => pair.classification === 'decorative-with-label' && !pair.meetsMinimum && pair.pass));
    assert(first.applied.validation.candidate.some(pair => pair.classification === 'inactive-native-unchanged' && !pair.required));
  }
});

test('off, independent inactive drafts and single/combined reset restore exact baseline roles', () => {
  const base = baseline(true), previous = success();
  for (const settings of [{}, { surfaceTint: { enabled: false, seed: 'not-a-color' } },
    { surfaceTint: { enabled: false, seed: null } }, { secondAccent: { enabled: false, seed: null }, surfaceTint: { enabled: false, seed: null } }]) {
    const result = createAccentTintPreview({ baseline: base, ...settings }, previous);
    assert.equal(result.ok, true); for (const scheme of ['light', 'dark']) assert.deepEqual(result.applied.schemes[scheme].roles, base.schemes[scheme].roles);
    assert.equal(result.applied.schemes.light.roles['color/surface/base'].color, '#FFFFFF');
  }
  const result = createAccentTintPreview({ ...input(base, seeds[1]), secondAccent: { enabled: false, seed: 'inactive-unrelated-draft' } }, previous);
  assert(result.ok); assert.equal(result.applied.settings.secondAccent.seed, 'inactive-unrelated-draft');
  assert.notDeepEqual(result.applied.schemes.dark.roles['color/surface/base'], previous.schemes.dark.roles['color/surface/base']);
  const resetSecond = createAccentTintPreview({ ...input(base, seeds[0]), secondAccent: { enabled: false, seed: null } }, previous);
  assert(resetSecond.ok); assert.equal(resetSecond.applied.settings.surfaceTint.enabled, true);
  for (const scheme of ['light', 'dark']) assert.deepEqual(resetSecond.applied.schemes[scheme].styles, previous.schemes[scheme].styles);
});

test('enabled second accent is explicitly unsupported, even if tint/baseline would be invalid', () => {
  const previous = { untouched: { draft: true } };
  const result = createAccentTintPreview({ secondAccent: { enabled: true, seed: null }, surfaceTint: 'bad' }, previous);
  assert.equal(result.error.code, 'SECOND_ACCENT_NOT_IMPLEMENTED'); assert.equal(result.applied, previous);
  assert(!Object.isFrozen(previous)); assert(!Object.isFrozen(previous.untouched));
});

test('invalid active seeds preserve exact entire previous object and never freeze it', () => {
  const previous = { bothSchemesAndOtherSetting: { value: 1 } };
  for (const seed of [null, '#FFF', '#12345678', 'red', '#GG0000']) {
    const result = createAccentTintPreview(input(baseline(true), seed), previous);
    assert.equal(result.error.code, 'INVALID_SEED'); assert.equal(result.applied, previous);
  }
  assert(!Object.isFrozen(previous)); previous.bothSchemesAndOtherSetting.value = 2;
  assert.equal(createAccentTintPreview(null).applied, null);
});

test('incomplete/unknown parents, roles, alpha provenance, control aliases and stale identities fail closed', () => {
  const previous = success();
  const mutations = [b => delete b.schemes.dark, b => delete b.schemes.light.roles['color/text/muted'],
    b => b.coverage.parents.pop(), b => b.coverage.parents.push('color/surface/custom'),
    b => b.coverage.parents[0] = b.coverage.parents[1], b => delete b.coverage.focusOffset,
    b => b.schemes.dark.aliases.focus = 'unknown', b => delete b.schemes.light.roles['color/surface/subtle'].opacityReference,
    b => b.schemes.dark.roles['color/surface/base'].opacity = .5,
    b => b.schemes.light.roles['color/surface/overlay'].color = '#FFFFFE',
    b => b.currentIdentity.revision = 'stale', b => b.schemes.light.roles['color/text/primary'].color = 'currentColor'];
  for (const mutate of mutations) { const base = baseline(true); mutate(base); const result = createAccentTintPreview(input(base, seeds[0]), previous); assert.equal(result.ok, false); assert.equal(result.applied, previous); }
  const stale = baseline(true); stale.currentIdentity.theme = 'another-theme'; assert.equal(createAccentTintPreview({ baseline: stale }).error.code, 'STALE_BASELINE');
});

test('paired contrast is atomic and one-scheme baseline failure rejects reset without solving', () => {
  const base = baseline(true), previous = success(); base.schemes.dark.roles['color/text/muted'].color = '#000000';
  const result = createAccentTintPreview({ baseline: base, surfaceTint: { enabled: false, seed: null } }, previous);
  assert.equal(result.ok, false); assert.equal(result.applied, previous); assert.equal(result.error.scheme, 'dark');
  assert.equal(result.error.foreground, 'color/text/muted'); assert.equal(result.error.code, 'BASELINE_CONTRAST_FAILED');
  assert(result.validation.inherited.filter(pair => !pair.pass).every(pair => pair.scheme === 'dark'));
});

test('an explicitly essential secondary boundary cannot inherit the decorative exemption', () => {
  const base = baseline(true); base.coverage.secondaryButtonBoundary = 'essential';
  const result = createAccentTintPreview({ baseline: base });
  assert.equal(result.ok, false);
  assert(result.validation.inherited.some(pair => pair.category === 'button-secondary-border' && pair.required && !pair.pass));
});

test('a new tint-only failure rejects both schemes and reports candidate versus baseline ratios', () => {
  const base = baseline(true), previous = success();
  // Essential standalone icon is just above3:1 on white; tint alone crosses its limit.
  base.schemes.light.roles['color/icon/muted'].color = '#949494';
  assert.equal(createAccentTintPreview({ baseline: base }).ok, true);
  const result = createAccentTintPreview(input(base, '#000000'), previous);
  assert.equal(result.ok, false); assert.equal(result.applied, previous);
  assert.equal(result.error.code, 'CONTRAST_FAILED'); assert.equal(result.error.scheme, 'light');
  assert.equal(result.error.foreground, 'color/icon/muted');
  assert(result.validation.inherited.every(pair => pair.pass));
  assert(result.validation.candidate.some(pair => pair.change === 'regression' && pair.baselineRatio >= 3 && pair.ratio < 3));
  assert(result.validation.candidate.filter(pair => !pair.pass).every(pair => pair.scheme === 'light'));
  // Reset is itself validated and restores the known valid pre-tint snapshot.
  assert.equal(createAccentTintPreview({ baseline: base, surfaceTint: { enabled: false, seed: null } }, previous).ok, true);
});

test('current canonical both-off baseline and corresponding tint reports distinguish inherited failures/regressions', async () => {
  const base = baseline(), off = createAccentTintPreview({ baseline: base });
  // Verify the claimed neutral fixture against today's explicit theme overrides, not old preview parents.
  for (const scheme of ['light', 'dark']) for (const id of required) {
    const css = registryEntriesById[id].definition.cssVariable;
    const override = themePresets.neutral.overrides.find(row => row.cssVariable === css);
    if (override) {
      assert.equal(base.schemes[scheme].roles[id].color, override.modes[scheme].resolvedWebValue);
      assert.equal(base.schemes[scheme].roles[id].opacity, override.modes[scheme].opacity);
    }
  }
  assert.equal(off.ok, false); assert.equal(off.error.code, 'BASELINE_CONTRAST_FAILED');
  const contextual = off.validation.inherited.find(pair => pair.scheme === 'light' && pair.category === 'contextual-text' && pair.foreground === 'color/text/muted' && pair.parent === 'color/surface/canvas');
  assert.deepEqual(contextual.composedBackground, compositeColor(base.schemes.light.roles['color/text/muted'].color, '#FFFFFF', .08));
  const variants = seeds.map(seed => ({ seed, result: createAccentTintPreview(input(base, seed)) }));
  for (const { result } of variants) {
    assert.equal(result.ok, false); assert.equal(result.applied, null);
    assert(result.validation.inherited.some(pair => !pair.pass));
    for (const pair of result.validation.candidate) {
      assert.equal(pair.baselinePass, off.validation.inherited.find(old => old.scheme === pair.scheme && old.category === pair.category && old.state === pair.state && old.foreground === pair.foreground && JSON.stringify(old.stack) === JSON.stringify(pair.stack)).pass);
    }
  }
  assert.equal(referenceOpacityById['opacity/8'].value, base.schemes.light.roles['color/surface/subtle'].opacity);
  if (process.env.HDS53_EVIDENCE_DIR) {
    await mkdir(process.env.HDS53_EVIDENCE_DIR, { recursive: true });
    await writeFile(process.env.HDS53_EVIDENCE_DIR + '/canonical-reports.json', JSON.stringify({ identity: base.identity, off, variants }, null, 2));
    await writeFile(process.env.HDS53_EVIDENCE_DIR + '/synthetic-pass.json', JSON.stringify({ explicitlySynthetic: true, result: createAccentTintPreview(input(baseline(true), seeds[0])) }, null, 2));
  }
});

const buttonIntents = ['info', 'warning', 'destructive'];
const buttonVariants = ['secondary', 'soft', 'ghost'];
const buttonStates = ['default', 'hover', 'pressed', 'open'];
const isButtonText = pair => /^button-(secondary|soft|ghost)-text$/.test(pair.category);
// v1 tuple identity: scheme/category/state/foreground/stack, plus unchanged policy fields.
const coverageKey = ({ scheme, category, state, foreground, stack, minimum, required, classification }) =>
  [scheme, category, state, foreground, stack, minimum, required, classification];
const legacyProjection = pairs => pairs.filter(pair => !isButtonText(pair)).map(pair => {
  if (pair.category !== 'semantic-intent-text') return pair;
  const [variant, ...state] = pair.state.split('/');
  return { ...pair, category: 'button-' + variant + '-text', state: state.join('/') };
});

test('v2 actual Button foregrounds follow current CSS aliases and registry in both schemes/states', () => {
  const css = readFileSync(new URL('../src/components/Button/Button.module.css', import.meta.url), 'utf8');
  const base = baseline(), pairs = createAccentTintPreview({ baseline: base }).validation.inherited;
  for (const intent of buttonIntents) {
    const section = css.split('.root[data-intent="' + intent + '"] {')[1].split('}')[0];
    for (const state of ['default', 'hover']) {
      const property = state === 'default' ? '--button-foreground' : '--button-foreground-hover';
      assert(section.includes(property + ': var(--button-' + intent + '-foreground-' + state + ');'));
    }
    assert(section.includes('--button-soft-foreground: var(--button-foreground);'));
    assert(section.includes('--button-soft-foreground-hover: var(--button-foreground-hover);'));
  }
  // Base, hover, held press and open route all three variants through the same foreground chain.
  for (const variable of ['button-foreground', 'button-soft-foreground', 'button-foreground-hover', 'button-soft-foreground-hover']) {
    assert(css.includes('color: var(--button-context-foreground, var(--' + variable + '));'));
  }
  for (const variant of buttonVariants) for (const state of buttonStates) {
    const marker = state === 'default' ? '.root[data-variant="' + variant + '"] {'
      : state === 'open' && variant !== 'soft' ? '.root:is([data-variant="secondary"], [data-variant="ghost"]):is('
      : '.root[data-variant="' + variant + '"]' + (state === 'open' ? ':is(' : state === 'pressed' ? ':active' : ':hover');
    const declaration = css.split(marker)[1].split('}')[0].split('{').at(-1);
    const variable = variant === 'soft' ? 'button-soft-foreground' : 'button-foreground';
    assert(declaration.includes('color: var(--button-context-foreground, var(--' + variable + (state === 'default' ? '' : '-hover') + '));'));
  }
  for (const scheme of ['light', 'dark']) for (const intent of buttonIntents) for (const state of buttonStates) {
    const id = 'component/button/' + intent + '/foreground/' + (state === 'default' ? 'default' : 'hover');
    assert(contract.requiredRoles.includes(id));
    assert.deepEqual(base.schemes[scheme].roles[id], canonicalRole(id, scheme));
    for (const variant of buttonVariants) {
      const actual = pairs.filter(pair => pair.scheme === scheme && pair.category === 'button-' + variant + '-text' && pair.state === intent + '/' + state);
      assert.equal(actual.length, 4);
      for (const pair of actual) {
        assert.equal(pair.foreground, id); assert.equal(pair.minimum, 4.5); assert(pair.required);
        const stack = [pair.parent];
        if (variant === 'soft' || state !== 'default') stack.push('color/surface/' + intent + '/subtle/' + (state === 'open' ? 'pressed' : state));
        assert.deepEqual(pair.stack, stack);
        let background = base.schemes[scheme].roles[pair.parent].color;
        for (const role of stack.slice(1)) {
          const paint = base.schemes[scheme].roles[role];
          background = compositeColor(paint.color, background, paint.opacity);
        }
        const foreground = base.schemes[scheme].roles[id];
        assert.equal(pair.ratio, contrastRatio(compositeColor(foreground.color, background, foreground.opacity), background));
      }
    }
  }
  for (const intent of buttonIntents) assert.notEqual(base.schemes.light.roles['component/button/' + intent + '/foreground/default'].color, base.schemes.light.roles['color/text/' + intent + '/default'].color);
});

test('distinct generic/component fixtures retain generic failures and reject the exact last valid pair', () => {
  const previous = success();
  for (const failing of ['generic', 'component']) {
    const base = baseline(true), roles = base.schemes.light.roles;
    const generic = 'color/text/info/default', component = 'component/button/info/foreground/default';
    roles[generic].color = failing === 'generic' ? '#FFFFFF' : '#000000';
    roles[component].color = failing === 'component' ? '#FFFFFF' : '#000000';
    const result = createAccentTintPreview(input(base, seeds[0]), previous);
    assert.equal(result.ok, false); assert.equal(result.applied, previous);
    assert.equal(result.error.code, 'BASELINE_CONTRAST_FAILED');
    assert.equal(result.error.category, failing === 'generic' ? 'semantic-intent-text' : 'button-secondary-text');
    assert.equal(result.error.state, failing === 'generic' ? 'secondary/info/default' : 'info/default');
    const semantic = result.validation.inherited.filter(pair => pair.category === 'semantic-intent-text' && pair.state === 'soft/info/default' && pair.scheme === 'light');
    const actual = result.validation.inherited.filter(pair => pair.category === 'button-soft-text' && pair.state === 'info/default' && pair.scheme === 'light');
    assert.equal(semantic.length, 4); assert.equal(actual.length, 4);
    assert(semantic.every(pair => pair.pass === (failing !== 'generic')));
    assert(actual.every(pair => pair.pass === (failing !== 'component')));
  }
});

test('six missing aliases, obsolete coverage and stale baseline reject without migration or previous mutation', () => {
  const previous = { paired: { light: true, dark: true } };
  const before = clone(previous);
  for (const scheme of ['light', 'dark']) for (const intent of buttonIntents) for (const state of ['default', 'hover']) {
    const base = baseline(true), id = 'component/button/' + intent + '/foreground/' + state;
    delete base.schemes[scheme].roles[id];
    const result = createAccentTintPreview(input(base, seeds[0]), previous);
    assert.equal(result.error.code, 'INVALID_BASELINE'); assert(result.error.message.includes(id));
    assert.equal(result.applied, previous); assert.equal(result.validation.candidate.length, 0);
  }
  const obsolete = baseline(true); obsolete.coverage.version = 'hds-tint-coverage/1';
  const result = createAccentTintPreview({ baseline: obsolete }, previous);
  assert.equal(result.error.code, 'INVALID_BASELINE'); assert.equal(result.applied, previous);
  assert.equal(result.validation.coverage, 'hds-tint-coverage/2');
  const stale = baseline(true); stale.currentIdentity.revision = 'stale'; stale.coverage.version = 'hds-tint-coverage/1';
  const rejected = createAccentTintPreview({ baseline: stale }, previous);
  assert.equal(rejected.error.code, 'STALE_BASELINE'); assert.equal(rejected.applied, previous);
  assert.deepEqual(previous, before); assert(!Object.isFrozen(previous.paired));
  assert.equal(contract.recipe, 'hds-tint/1'); assert.equal(contract.coverage, 'hds-tint-coverage/2');
});

test('every v1 pair identity/policy survives as a distinct semantic guarantee or unchanged check', () => {
  const result = createAccentTintPreview({ baseline: baseline() });
  const old = legacyProjection(result.validation.inherited);
  assert.equal(old.length, 2384); assert.equal(new Set(old.map(pair => JSON.stringify(coverageKey(pair)))).size, 2384);
  assert.equal(result.validation.inherited.length, 2960);
  // Frozen v1 identity/policy digest from accepted HDS-54 report; numeric comparisons live in HDS-56 evidence.
  assert.equal(createHash('sha256').update(JSON.stringify(old.map(coverageKey))).digest('hex'), '18c5f6efe8be8b2348a6bdececdebdcf55f834876139933f6921cf88a73fa073');
  const semantic = result.validation.inherited.filter(pair => pair.category === 'semantic-intent-text');
  assert.equal(semantic.length, 576); assert(semantic.every(pair => pair.minimum === 4.5 && pair.required));
  for (const scheme of ['light', 'dark']) for (const intent of ['neutral', 'accent', 'success']) for (const variant of buttonVariants) for (const state of buttonStates) {
    const actual = result.validation.inherited.filter(pair => pair.scheme === scheme && pair.category === 'button-' + variant + '-text' && pair.state === intent + '/' + state);
    const generic = semantic.filter(pair => pair.scheme === scheme && pair.state === variant + '/' + intent + '/' + state);
    assert.deepEqual(actual.map(coverageKey).map(row => row.slice(3)), generic.map(coverageKey).map(row => row.slice(3)));
    assert.deepEqual(actual.map(pair => pair.ratio), generic.map(pair => pair.ratio));
  }
});
