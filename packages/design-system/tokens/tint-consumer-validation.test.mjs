import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { optionalThemeContract as contract } from './optional-theme.mjs';
import { generatePalette } from './generate-palette.mjs';
import { registryEntriesById } from './registry.mjs';
import { secondaryRoles } from './secondary-accent.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const BLUE = '#2563EB';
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

import { readFileSync } from 'node:fs';
import { assessTintConsumer, tintConsumerCoverage, tintInputSourceRevision } from './tint-consumer-validation.mjs';

const proof = { primaryCue:'visible-label', checkboxGeometry:'verified-offset-gap',
  inputSourceRevision:tintInputSourceRevision, currentInputSourceRevision:tintInputSourceRevision };

test('BLUE passes with repaired checked and mixed invalid paint across all admitted states', () => {
  const inputCSS = readFileSync(new URL('../src/components/input-frame/InputFrame.module.css', import.meta.url));
  assert.equal('sha256:' + createHash('sha256').update(inputCSS).digest('hex'), tintInputSourceRevision);
  const result = assessTintConsumer(input(), proof);
  assert.equal(result.status, 'candidate', JSON.stringify(result.error));
  assert.equal(result.coverage,tintConsumerCoverage);
  assert.equal(result.applicable,false);
  const rows = result.candidate.rows;
  assert.deepEqual([...new Set(rows.map(row => row.scheme))], ['light','dark']);
  assert.equal(new Set(rows.map(row => row.parent)).size,4);
  const invalid = rows.filter(row => row.category.startsWith('checkbox-invalid-') &&
    /^(checked|indeterminate)\//.test(row.state));
  assert.equal(invalid.length, 192);
  assert(invalid.every(row => row.required && row.minimum === 3 && row.pass &&
    row.foreground === 'color/text/destructive/default' && row.stack.at(-1) === 'color/surface/base'));
  for (const state of ['default','hover','pressed']) {
    assert(rows.filter(row=>row.category==='checkbox-rest-boundary-inner' && row.state===state)
      .every(row=>row.foreground==='color/border/strong'));
  }
  for (const [consumer,category,state] of [
    ['Input','input-affix','focus'], ['Input','active-placeholder','pressed'],
    ['Input','validation-boundary-outer','destructive/pressed'], ['Input','validation-boundary-inner','success/default'],
    ['Button','button-soft-text','neutral/open'], ['Checkbox','checkbox-selected-boundary','pressed'],
    ['Radio','radio-selected-dot','pressed'], ['Switch','switch-selected-thumb','pressed'],
  ]) assert.equal(rows.filter(row => row.consumer===consumer && row.category===category && row.state===state && row.required).length,8);
  assert(rows.some(row => row.category==='nonadjacent-focus-fill' && !row.required && !row.meetsMinimum));
});

test('exact BLUE companion boundary refuses and retains a reproducible repaired candidate', () => {
  const previous = assessTintConsumer(input(),proof).candidate;
  const value = input();
  value.context.secondary = {enabled:true,seed:'#FACC15',palette:null,activeRoleIds:secondaryRoles.map(role=>role.id)};
  const result = assessTintConsumer(value,proof,previous);
  assert.equal(result.status,'refused');
  assert.deepEqual(result.retained,previous);
  assert.equal(result.error.code,'PAIR_REFUSAL');
  const {scheme,parent,variant,state,category,ratio,minimum,required} = result.error.pair;
  assert.deepEqual({scheme,parent,variant,state,category,ratio,minimum,required},
    {scheme:'dark',parent:'color/surface/raised',variant:'primary',state:'default',
      category:'sole-essential-strong-fill',ratio:2.992449476863624,minimum:3,required:true});
  assert(result.rows.some(row=>row.consumer==='companion Button' && row.category==='mandatory-focus-fill' && row.required));
  assert.equal(assessTintConsumer(input(),proof,{...previous,rows:[]}).error.code,'INVALID_PREVIOUS');
});

test('linked tint with companion off passes and explicit off restores the baseline', () => {
  const value = input();
  value.context.secondary.seed='#FACC15';
  value.surfaceTint={enabled:true,seed:null,source:'secondary'};
  const linked=assessTintConsumer(value,proof);
  assert.equal(linked.status,'candidate', JSON.stringify(linked.error));
  assert.equal(linked.candidate.plan.source.reference,'secondary');
  assert.equal(linked.candidate.plan.source.resolvedSeed,'#FACC15');
  assert(!linked.candidate.rows.some(row=>row.consumer==='companion Button'));
  const off=assessTintConsumer({context:value.context,surfaceTint:{enabled:false,seed:null}},proof,linked.candidate);
  assert.equal(off.status,'off');
  assert.deepEqual(off.restore,linked.candidate.plan.restore);
  assert.equal(off.applicable,false);
});

test('unverified geometry and paint provenance refuse, and unknown cues keep the 3:1 contour', () => {
  for (const checkboxGeometry of ['clipped','inset','unknown']) {
    assert.equal(assessTintConsumer(input(),{...proof,checkboxGeometry}).error.code,'UNSUPPORTED_CHECKBOX_GEOMETRY');
  }
  for (const primaryCue of ['blank','aria-label-only','unknown']) {
    const result=assessTintConsumer(input(),{...proof,primaryCue});
    assert.equal(result.status,'refused');
    assert(result.rows.some(row=>row.category==='button-primary-boundary' && row.minimum===3 && row.required && !row.pass));
  }
  assert.equal(assessTintConsumer(input(),{...proof,currentInputSourceRevision:'forged'}).error.code,'INPUT_SOURCE_MISMATCH');
  const forged=input();
  forged.context.schemes.light['color/surface/canvas'].color='#F6F8FD';
  assert.equal(assessTintConsumer(forged,proof).error.code,'CONTEXT_ROLE_MISMATCH');
});
