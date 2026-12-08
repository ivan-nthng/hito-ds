import test from 'node:test';
import assert from 'node:assert/strict';
import {previewPrimaryCloserToSeed} from './primary-closer-to-seed.mjs';
import {resolvePrimaryPalette} from './primary-theme.mjs';

const scope={cue:'visible-label',focusGeometry:'verified-offset-gap'};
test('yellow keeps exact order, four aliases, actual focus, and separate strict contour failure', () => {
  const before=resolvePrimaryPalette('#FACC15');
  const result=previewPrimaryCloserToSeed('#FACC15',scope);
  assert.equal(result.ok,true);
  assert.equal(result.applicable,false);
  assert.equal(result.anchorStep,200);
  assert.deepEqual(result.candidateOrder,[0,1,-1,2,-2]);
  assert.deepEqual(result.selected.light.steps,[200,300,400]);
  assert.deepEqual(result.selected.dark.steps,[200,100,50]);
  assert.equal(result.selected.light.ink,'#201E23');
  assert.equal(result.strict.pass,false);
  assert.equal(result.strict.pair.minimum,3);
  assert.equal(result.strict.pair.required,true);
  assert.equal(result.strict.pair.scheme,'light');
  assert(result.strict.pair.ratio<3);
  for(const scheme of ['light','dark']){
    const selected=result.selected[scheme];
    assert.equal(Object.keys(result.assignments[scheme]).length,4);
    assert(Object.keys(result.assignments[scheme]).every(id=>id.startsWith('component/button/primary/accent/')));
    assert(selected.rows.every(row=>row.pass));
    assert(selected.rows.filter(row=>row.category.startsWith('focus-')).every(row=>row.required&&row.minimum===3));
    assert(selected.rows.filter(row=>row.category==='active-label').every(row=>row.minimum===4.5));
    assert.equal(selected.rows.find(row=>row.state==='open'&&row.category==='active-label').background,selected.colors[2]);
  }
  assert.deepEqual(resolvePrimaryPalette('#FACC15'),before);
});

test('unsupported cues and focus geometry retain the previous report with exact refusals', () => {
  const previous=previewPrimaryCloserToSeed('#FACC15',scope);
  for(const cue of ['icon-only','blank','unknown','contour-only']){
    const result=previewPrimaryCloserToSeed('#FACC15',{...scope,cue},previous);
    assert.equal(result.error.code,'STRICT_CONTOUR_REFUSAL');
    assert.equal(result.retained,previous);
    assert.deepEqual(result.error.strict,previous.strict);
  }
  for(const focusGeometry of ['unknown','clipped','inset']){
    const result=previewPrimaryCloserToSeed('#FACC15',{...scope,focusGeometry},previous);
    assert.equal(result.error.code,'UNSUPPORTED_FOCUS_GEOMETRY');
    assert.equal(result.retained,previous);
  }
});

test('no improvement retains standard BLUE and finite candidates skip out-of-range states', () => {
  const blue=previewPrimaryCloserToSeed('#2563EB',scope);
  assert.equal(blue.error.code,'NO_CLOSER_SELECTION');
  assert.deepEqual(blue.error.selected.light.steps,[600,700,800]);
  assert.equal(blue.error.selected.light.changed,false);
  const edge=previewPrimaryCloserToSeed('#000000',scope);
  assert.equal(edge.ok,true);
  assert(edge.selected.light.attempts.some(attempt=>attempt.reason==='OUT_OF_RANGE'));
  assert.equal(previewPrimaryCloserToSeed('yellow',scope).error.code,'STANDARD_REFUSAL');
});
