import test from 'node:test';
import assert from 'node:assert/strict';
import { previewDestructiveFallback, previewDestructiveTheme, previewSuccessFallback, previewSuccessTheme } from './status-theme.mjs';
import { contrastRatio } from './validation-helpers.mjs';

test('current green and a different green refuse at an exact required primary Button pair', () => {
  const previous={existing:'unchanged'};
  for (const seed of ['#177531','#16A34A']) {
    const result=previewSuccessTheme(seed,previous);
    assert.equal(result.applicable,false);
    assert.equal(result.error.code,'STATUS_CONTRAST_FAILED');
    assert.equal(result.retained,previous);
    assert.equal(Object.isFrozen(previous),false);
    assert.equal(result.error.pair.scheme,'dark');
    assert.equal(result.error.pair.parentRole,'color/surface/raised');
    assert.equal(result.error.pair.required,true);
    for(const scheme of ['light','dark']){
      assert.equal(Object.keys(result.error.assignments[scheme]).length,19);
      assert.equal(result.error.assignments[scheme]['component/button/primary/success/background/default'].step,700);
      assert.equal(result.error.assignments[scheme]['color/border/success/default'].opacity,.64);
      assert(!Object.hasOwn(result.error.assignments[scheme],'component/button/primary/success/foreground'));
    }
    assert.equal(result.error.pair.ratio,contrastRatio(result.error.pair.foreground,result.error.pair.background));
    assert(result.error.pair.ratio<result.error.pair.minimum);
  }
});

test('the dark raised conjunction is impossible for any opaque fill with the fixed white label', () => {
  const rows=previewSuccessTheme('#177531').error.rows;
  const label=rows.find(row=>row.scheme==='dark'&&row.parentRole==='color/surface/raised'&&row.category==='active-label');
  const contour=rows.find(row=>row.scheme==='dark'&&row.parentRole==='color/surface/raised'&&row.category==='essential-fill-contour');
  assert.equal(label.foreground,'#FFFFFF');
  assert.equal(contour.background,'#353138');
  assert(contrastRatio(label.foreground,contour.background)<label.minimum*contour.minimum);
  assert(contrastRatio('#000000',contour.background)<contour.minimum);
  assert.equal(previewSuccessTheme('green').error.code,'INVALID_SEED');
});

test('opt-in success Button passes all paired label, contour and focus checks without replacing the strict result', () => {
  const seed='#177531';
  const strict=previewSuccessTheme(seed);
  const fallback=previewSuccessFallback(seed);
  assert.equal(fallback.ok,true);
  assert.equal(fallback.applicable,false);
  assert.deepEqual(fallback.strict,{pass:false,pair:strict.error.pair,rows:strict.error.rows});
  assert.deepEqual(previewSuccessTheme(seed),strict);
  assert.equal(fallback.rows.length,128);
  assert(fallback.rows.every(row=>row.required&&row.pass));
  const roles=['default','hover','pressed'].map(state=>`component/button/primary/success/background/${state}`);
  assert.deepEqual(roles.map(id=>fallback.assignments.dark[id].step),[300,200,100]);
  assert.deepEqual(roles.map(id=>fallback.assignments.light[id]),roles.map(id=>strict.error.assignments.light[id]));
  assert.equal(fallback.assignments.dark['component/button/primary/success/foreground'].color,'#201E23');
  assert.equal(fallback.assignments.light['component/button/primary/success/foreground'].color,'#FFFFFF');
  assert.equal(Object.keys(fallback.assignments.dark).length,4);
  assert(fallback.rows.filter(row=>row.state==='open').every(row=>row.fillRole.endsWith('/pressed')));
  const refused=previewSuccessFallback('green',fallback);
  assert.equal(refused.error.code,'INVALID_SEED');
  assert.equal(refused.retained,fallback);
});

test('destructive keeps the red source bindings and independently refuses the strict dark raised contour', () => {
  const prior = previewSuccessFallback('#177531');
  for (const [seed,fill,ratio] of [['#B01E25','#C4363A',2.3885792946385713],['#EF4444','#D2251F',2.44248350085771]]) {
    const result = previewDestructiveTheme(seed,prior);
    assert.equal(result.error.code,'STATUS_CONTRAST_FAILED');
    assert.equal(result.applicable,false);
    assert.equal(result.retained,prior);
    const {assignments,rows,pair}=result.error;
    assert.equal(rows.length,64);
    assert.deepEqual([pair.scheme,pair.state,pair.parentRole,pair.foreground,pair.background,pair.ratio,pair.minimum],
      ['dark','default','color/surface/raised',fill,'#353138',ratio,3]);
    assert(rows.filter(row=>row.category==='active-label').every(row=>row.foreground==='#FFFFFF'&&row.minimum===4.5));
    assert(rows.filter(row=>row.state==='open').every(row=>row.fillRole.endsWith('/pressed')));
    for(const [scheme,bindings] of Object.entries(assignments)){
      assert.equal(Object.keys(bindings).length,22);
      assert(Object.values(bindings).every(role=>role.reference.startsWith('color/red/')));
      assert.deepEqual(['default','hover','pressed'].map(state=>bindings['component/button/primary/destructive/background/'+state].step),[600,700,800]);
      assert.equal(bindings['color/text/error/default'].step,scheme==='light'?700:300);
      assert.equal(bindings['component/button/destructive/foreground/default'].step,scheme==='light'?800:300);
      assert.equal(bindings['component/button/destructive/foreground/hover'].step,scheme==='light'?700:200);
      assert.equal(bindings['component/button/secondary/destructive/border'].opacity,.32);
      assert(!Object.hasOwn(bindings,'component/button/primary/destructive/foreground'));
    }
  }
  const invalid=previewDestructiveTheme('red',prior);
  assert.equal(invalid.error.code,'INVALID_SEED');
  assert.equal(invalid.retained,prior);
});

test('dark destructive opt-in uses the source strong triplet and preserves the exact strict refusal', () => {
  for (const [seed, minimumDarkContour] of [['#B01E25',6.810318831881659],['#EF4444',6.89397782752617]]) {
    const strict=previewDestructiveTheme(seed);
    const fallback=previewDestructiveFallback(seed);
    assert.equal(fallback.ok,true);
    assert.equal(fallback.applicable,false);
    assert.deepEqual(fallback.strict,{pass:false,pair:strict.error.pair,rows:strict.error.rows});
    assert.equal(fallback.rows.length,128);
    assert(fallback.rows.every(row=>row.required&&row.pass));
    const bindings=['default','hover','pressed'].map(state=>'component/button/primary/destructive/background/'+state);
    assert.deepEqual(bindings.map(id=>fallback.assignments.dark[id].step),[300,200,100]);
    assert.deepEqual(bindings.map(id=>fallback.assignments.light[id]),bindings.map(id=>strict.error.assignments.light[id]));
    const foreground='component/button/primary/destructive/foreground';
    assert.equal(fallback.assignments.dark[foreground].color,'#201E23');
    assert.equal(fallback.assignments.light[foreground].color,'#FFFFFF');
    assert.equal(Object.keys(fallback.assignments.dark).length,4);
    assert(fallback.rows.filter(row=>row.state==='open').every(row=>row.fillRole.endsWith('/pressed')));
    const contour=fallback.rows.filter(row=>row.scheme==='dark'&&row.category==='essential-fill-contour');
    assert.equal(Math.min(...contour.map(row=>row.ratio)),minimumDarkContour);
    const focus=fallback.rows.filter(row=>row.category.startsWith('focus-'));
    assert.equal(focus.length,64);
    assert(focus.every(row=>row.minimum===3&&row.pass));
    const refused=previewDestructiveFallback('red',fallback);
    assert.equal(refused.error.code,'INVALID_SEED');
    assert.equal(refused.retained,fallback);
  }
});
