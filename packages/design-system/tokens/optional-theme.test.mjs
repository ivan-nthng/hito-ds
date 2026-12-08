import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { planOptionalTheme, optionalThemeContract as contract } from './optional-theme.mjs';
import { generatePalette } from './generate-palette.mjs';
import { registryEntriesById } from './registry.mjs';
import { referenceColorsById } from './reference-colors.mjs';
import { secondaryRoles } from './secondary-accent.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const BLUE = '#2563EB', PINK = '#A83D72';
const focusRevision = 'sha256:7bec070bcc23b142eb60f6ff88340750847ec0b5882a01f75c2da81da9ce3c07';
function resolve(id, scheme) {
  const d = registryEntriesById[id].definition, m = d.modes?.[scheme];
  const reference = m?.referenceId ?? m?.baseId ?? d.referenceId ?? d.colorReferenceId ?? d.baseSemanticId;
  const opacityReference = m?.opacityReferenceId ?? d.opacityReferenceId;
  const color = m?.resolvedWebValue ?? d.resolvedWebValue ?? (/^#[\da-f]{6}$/i.test(d.webValue ?? '') ? d.webValue : reference ? resolve(reference, scheme).color : 'currentColor');
  return { color, opacity: m?.resolvedOpacity ?? d.resolvedOpacity ?? 1, reference: reference ?? 'currentColor', ...(opacityReference ? { opacityReference } : {}) };
}
function context() {
  const schemes = Object.fromEntries(['light', 'dark'].map(scheme => [scheme, Object.fromEntries(contract.requiredContextRoles.map(id => [id, resolve(id, scheme)]))]));
  const identity = 'sha256:' + createHash('sha256').update(JSON.stringify(schemes)).digest('hex');
  return { version: 'hds-optional-context/1', preset: 'neutral', identity, currentIdentity: identity,
    versions: clone(contract.versions), focus: { version: 'standard-focus-ring/1', sourceRevision: focusRevision, currentSourceRevision: focusRevision, width: 2, offset: 2 },
    primary: { seed: BLUE, palette: generatePalette(BLUE) }, secondary: { enabled: false, seed: null, palette: null, activeRoleIds: [] },
    bindings: { usd: { foreground: 'color/text/secondary', background: 'color/surface/neutral/subtle/pressed' },
      muted: { foreground: 'color/text/muted', background: 'color/surface/subtle', currentColor: 'foreground' }, inputRest: { foreground: 'color/text/primary', states: ['default', 'hover'] } }, schemes };
}
const input = () => ({ context: context(), surfaceTint: { enabled: true, seed: BLUE, source: 'independent' } });
function candidate(value = input()) { const result = planOptionalTheme(value); assert.equal(result.ok, true, JSON.stringify(result.error)); assert.equal(result.status, 'candidate'); return result.candidate; }
const rgb = color => Array.isArray(color) ? color : [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
const mix = (foreground, background, alpha) => rgb(foreground).map((v, i) => v * alpha + rgb(background)[i] * (1 - alpha));
const hex = color => '#' + color.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const luminance = color => rgb(color).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);

test('fixed BLUE paired formula and exactly seven assignments: candidate only, no consumer/application certificate', () => {
  const value = input(), before = clone(value), result = planOptionalTheme(value), c = result.candidate;
  assert.equal(result.ok, true, JSON.stringify(result.error)); assert.equal(result.status, 'candidate'); assert.equal(c.applicable, false);
  assert.equal(c.validation.consumerValidation, 'pending'); assert.equal(c.validation.scope, 'paired-seven-role-numeric-structural-only');
  for (const scheme of ['light', 'dark']) {
    assert.deepEqual(Object.keys(c.roles[scheme]).sort(), [...contract.ownedProperties].sort());
    assert.equal(Object.keys(c.roles[scheme]).length, 7);
    for (const layer of ['canvas', 'base', 'raised', 'overlay']) {
      const actual = c.roles[scheme]['--color-surface-' + layer];
      const expected = hex(mix(generatePalette(BLUE).shades[scheme === 'light' ? 700 : 300], value.context.schemes[scheme]['color/surface/' + layer].color, scheme === 'light' ? .04 : .08));
      assert.equal(actual.color, expected); assert.equal(actual.reference, 'hds-tint/1');
    }
    assert.equal(c.roles[scheme]['--color-surface-base'].color, c.roles[scheme]['--color-surface-overlay'].color);
  }
  assert.deepEqual(['canvas', 'base', 'raised', 'overlay'].map(k => c.roles.dark['--color-surface-' + k].color), ['#191B22', '#292B34', '#3D3D48', '#292B34']);
  assert.equal(c.roles.light['--color-surface-canvas'].color, '#F6F8FD');
  assert.deepEqual(value, before); assert.equal(Object.isFrozen(value.context), false); assert(Object.isFrozen(c.roles.dark));
  assert.equal(c.roles.dark['--color-text-secondary'].reference, 'color/neutral/100'); assert.equal(c.roles.dark['--color-text-muted'].reference, 'color/neutral/200');
  assert.deepEqual(c.roles.light['--color-text-secondary'], value.context.schemes.light['color/text/secondary']);
  assert(!Object.hasOwn(c.roles.dark, '--color-text-primary')); assert.equal(c.provenance.foregroundChanges.dark.primary, 'color/neutral/50 (protected)');
  assert.equal(c.source.reference, 'independent'); assert(!Object.hasOwn(c, 'styles')); assert(!Object.hasOwn(c, 'secondaryReport'));
});

test('independent WCAG math, hierarchy, USD and recomputed NEW muted currentColor stacks', () => {
  const c = candidate(); assert.equal(c.validation.pairs.length, 96);
  for (const pair of c.validation.pairs) { assert(Math.abs(pair.ratio - contrast(pair.foreground, pair.background)) < 1e-12); assert(pair.ratio >= pair.minimum); }
  for (const scheme of ['light', 'dark']) for (const layer of ['canvas', 'base', 'raised', 'overlay']) {
    const parent = c.roles[scheme]['--color-surface-' + layer].color;
    const colors = [resolve('color/text/primary', scheme).color, c.roles[scheme]['--color-text-secondary'].color, c.roles[scheme]['--color-text-muted'].color];
    assert(contrast(colors[0], parent) > contrast(colors[1], parent)); assert(contrast(colors[1], parent) > contrast(colors[2], parent));
  }
  const muted = c.validation.pairs.find(p => p.scheme === 'dark' && p.parent === 'color/surface/raised' && p.category === 'currentColor-subtle' && p.role === 'color/text/muted');
  const newMuted = referenceColorsById['color/neutral/200'].webValue, parent = c.roles.dark['--color-surface-raised'].color;
  assert.deepEqual(muted.background, mix(newMuted, parent, .08));
  assert.notDeepEqual(muted.background, mix(resolve('color/text/muted', 'dark').color, parent, .08));
  const usd = c.validation.pairs.find(p => p.scheme === 'dark' && p.parent === 'color/surface/raised' && p.category === 'usd-affix');
  assert.deepEqual(usd.background, mix(resolve('color/text/primary', 'dark').color, parent, .12));
  assert.deepEqual(rgb(usd.foreground), rgb(referenceColorsById['color/neutral/100'].webValue));
  const generic = c.validation.pairs.find(p => p.scheme === 'dark' && p.parent === 'color/surface/raised' && p.category === 'generic-muted-pressed'); assert(generic.ratio >= 4.5);
});

test('weak Input rest hover edge uses primary64 and independently retains inner and outer3, not focus validation', () => {
  const c = candidate(), p = c.roles.dark['--color-surface-raised'].color, primary = resolve('color/text/primary', 'dark').color;
  assert.deepEqual(c.roles.dark['--hito-input-rest-border'], { color: primary, opacity: .64, reference: 'color/text/primary', opacityReference: 'opacity/64' });
  const fill = mix(primary, p, .08), edge = mix(primary, fill, .64);
  const checks = c.validation.pairs.filter(row => row.scheme === 'dark' && row.parent === 'color/surface/raised' && row.state === 'hover');
  assert.equal(checks.length, 2); assert.deepEqual(checks[0].foreground, edge); assert.deepEqual(checks[0].background, fill); assert.deepEqual(rgb(checks[1].background), rgb(p));
  assert(checks.every(row => row.ratio >= 3)); assert(!c.validation.pairs.some(row => row.category.includes('focus')));
});

test('secondary seed source works with accent usage OFF and no supplied palette/19 aliases/apply report', () => {
  const value = input(); value.surfaceTint = { enabled: true, seed: null, source: 'secondary' }; value.context.secondary.seed = BLUE;
  const c = candidate(value); assert.equal(c.source.resolvedSeed, BLUE); assert.equal(c.source.secondaryAccentEnabled, false);
  assert.deepEqual(c.roles, candidate().roles); assert.deepEqual(c.input.context.secondary.activeRoleIds, []);
  assert.equal(c.request.seed, null); assert.equal(c.request.source, 'secondary'); assert(!Object.hasOwn(c, 'secondaryApplied')); assert(!Object.hasOwn(c, 'secondaryReport'));
  const enabled = clone(value); enabled.context.secondary.enabled = true; enabled.context.secondary.activeRoleIds = secondaryRoles.map(r => r.id);
  assert.deepEqual(candidate(enabled).roles, c.roles); assert.equal(candidate(enabled).source.secondaryAccentEnabled, true);
});

test('linked update recomputes source; independent ignores secondary as a seed but revalidates context', () => {
  const linked = input(); linked.surfaceTint = { enabled: true, seed: null, source: 'secondary' }; linked.context.secondary.seed = BLUE;
  const previous = candidate(linked), changed = clone(linked); changed.context.secondary.seed = PINK;
  const result = planOptionalTheme(changed, previous); assert(result.ok); assert(result.revalidation.sourceSeedChanged); assert.notEqual(result.candidate.roles.dark['--color-surface-raised'].color, previous.roles.dark['--color-surface-raised'].color);
  assert.equal(result.candidate.request.seed, null); assert.equal(result.candidate.source.reference, 'secondary');
  const independent = input(), old = candidate(independent); independent.context.secondary.seed = PINK; independent.context.primary = { seed: '#808080', palette: generatePalette('#808080') };
  const next = planOptionalTheme(independent, old); assert(next.ok); assert.deepEqual(next.candidate.roles, old.roles); assert(next.revalidation.sourceContextChanged); assert.equal(next.revalidation.sourceSeedChanged, false);
});

test('referenced seed removal refuses with exact previous candidate retained; complete off/switch allows reset', () => {
  const value = input(); value.surfaceTint = { enabled: true, seed: null, source: 'secondary' }; value.context.secondary.seed = BLUE;
  const previous = candidate(value), before = clone(previous), missing = clone(value); missing.context.secondary.seed = null;
  const refused = planOptionalTheme(missing, previous); assert.equal(refused.status, 'refused'); assert.equal(refused.error.code, 'DEPENDENCY_MISSING'); assert.equal(refused.candidate, null); assert.deepEqual(refused.retained, previous); assert.deepEqual(previous, before);
  const off = clone(missing); off.surfaceTint.enabled = false; const restored = planOptionalTheme(off, previous); assert.equal(restored.status, 'off'); assert.deepEqual(restored.restore, previous.restore);
  assert.equal(restored.restore.kind, 'logical-source-bindings-only'); assert.equal(restored.restore.assignments.dark['--hito-input-rest-border'].binding, '--color-border-strong');
  const switched = clone(missing); switched.surfaceTint = { enabled: true, source: 'independent', seed: BLUE }; assert.equal(planOptionalTheme(switched, previous).ok, true);
  const inert = planOptionalTheme({ context: context() }); assert.equal(inert.status, 'off'); assert.equal(inert.restore, null); assert.deepEqual(inert.diff, []);
});

test('forged palettes/roles/source versions/bindings and stale source identities fail paired, without partial maps or mutation', () => {
  const variants = [
    ['FORGED_PALETTE', v => { v.context.primary.palette.shades[700] = '#FFFFFF'; }],
    ['FORGED_PALETTE', v => { v.context.secondary.seed = BLUE; v.context.secondary.palette = clone(generatePalette(BLUE)); v.context.secondary.palette.algorithm = 'forged'; }],
    ['CONTEXT_ROLE_MISMATCH', v => { v.context.schemes.dark['color/text/primary'].color = '#000000'; }],
    ['CONTEXT_ROLE_MISMATCH', v => { v.context.schemes.dark['color/surface/subtle'].opacity = .01; }],
    ['BINDING_MISMATCH', v => { v.context.bindings.usd.foreground = 'color/text/muted'; }],
    ['CONTEXT_VERSION', v => { v.context.versions.mapping = 'unowned-map'; }],
    ['STALE_CONTEXT', v => { v.context.currentIdentity = 'sha256:' + '0'.repeat(64); }],
    ['STALE_FOCUS_SOURCE', v => { v.context.focus.currentSourceRevision = 'sha256:' + '0'.repeat(64); }],
    ['STALE_FOCUS_SOURCE', v => { v.context.focus.sourceRevision = v.context.focus.currentSourceRevision = 'sha256:' + '0'.repeat(64); }],
    ['SECONDARY_CONTEXT_MISMATCH', v => { v.context.secondary.activeRoleIds = ['fake-role']; }],
    ['UNSUPPORTED_PRESET', v => { v.context.preset = 'inherited'; }],
    ['AMBIGUOUS_SOURCE', v => { v.surfaceTint.source = 'secondary'; }],
    ['INVALID_SETTING', v => { v.surfaceTint.source = 'primary'; }],
    ['INVALID_SEED', v => { v.surfaceTint.seed = 'blue'; }],
    ['INVALID_SEED', v => { v.surfaceTint.seed = null; }],
  ];
  for (const [code, mutate] of variants) { const value = clone(input()); mutate(value); const before = clone(value), result = planOptionalTheme(value); assert.equal(result.error.code, code); assert.equal(result.candidate, null); assert.deepEqual(value, before); }
  const value = input(); delete value.context.schemes.dark['color/text/muted']; assert.equal(planOptionalTheme(value).error.code, 'INVALID_SHAPE');
});

test('supplied tint palette is verified, unknown/accessor/cyclic data refused without invoking getters', () => {
  const value = input(); value.palette = clone(generatePalette(BLUE)); assert(planOptionalTheme(value).ok);
  value.palette.shades[300] = '#000000'; assert.equal(planOptionalTheme(value).error.code, 'FORGED_PALETTE');
  const unknown = input(); unknown.surfaceTint.writer = true; assert.equal(planOptionalTheme(unknown).error.code, 'INVALID_SHAPE');
  const accessor = input(); let calls = 0; Object.defineProperty(accessor.context, 'secret', { enumerable: true, get() { calls++; return 1; } }); assert.equal(planOptionalTheme(accessor).error.code, 'INVALID_DATA'); assert.equal(calls, 0);
  const cyclic = input(); cyclic.self = cyclic; assert.equal(planOptionalTheme(cyclic).error.code, 'INVALID_DATA');
});

test('previous-candidate forgery is refused and every returned restoration/diff remains seven-role-only', () => {
  const previous = clone(candidate()); previous.roles.dark['--color-text-muted'].color = '#FFFFFF'; const result = planOptionalTheme(input(), previous); assert.equal(result.error.code, 'INVALID_PREVIOUS'); assert.equal(result.retained, null);
  const valid = candidate(), changed = input(); changed.surfaceTint.seed = PINK; const next = planOptionalTheme(changed, valid); assert(next.ok); assert(next.diff.every(item => contract.ownedProperties.includes(item.property)));
  const off = planOptionalTheme({ context: context(), surfaceTint: { enabled: false, seed: null } }, valid);
  assert.deepEqual(Object.keys(off.restore.assignments.dark).sort(), [...contract.ownedProperties].sort()); assert.equal(off.restore.declarationsAndPriorities, 'future-owner-capture-required');
});
