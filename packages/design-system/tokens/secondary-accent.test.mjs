import test from 'node:test';
import assert from 'node:assert/strict';
import { secondaryRoles, secondarySemanticRoles, secondaryComponentAliases, secondaryOwnedProperties, resolveSecondaryPalette } from './secondary-accent.mjs';
import { generatePalette } from './generate-palette.mjs';
import { compositeColor } from './validation-helpers.mjs';
import { referenceColorsById } from './reference-colors.mjs';
import { referenceOpacityById } from './reference-opacity.mjs';

test('optional family has exactly19 distinct OFF slots and no implicit reference palette', () => {
  assert.equal(secondarySemanticRoles.length,14);assert.equal(secondaryComponentAliases.length,5);
  assert.equal(new Set(secondaryOwnedProperties).size,19);
  assert(secondaryRoles.every(r=>r.webValue==='initial'&&r.offValue==='initial'&&r.requiresExplicitSeed));
  assert(secondaryOwnedProperties.every(p=>p.includes('accent-secondary')&&!p.startsWith('--ref-')));
});
test('fixed three-seed paired outputs retain every required and decorative diagnostic row', () => {
  for(const seed of ['#2563EB','#FACC15','#111827']) {
    const first=resolveSecondaryPalette(seed),again=resolveSecondaryPalette(seed);assert(first.ok);assert.deepEqual(first,again);
    assert.equal(first.report.validation.required,896);assert.equal(first.report.validation.diagnostics,48);assert.equal(first.report.validation.failures,0);
    assert.equal(first.report.validation.pairs.length,944);assert(first.report.validation.pairs.filter(p=>p.required).every(p=>p.pass));
    assert(first.report.validation.pairs.filter(p=>!p.required).every(p=>p.classification==='decorative-only-not-sole-cue'&&!p.meetsMinimum));
    assert.deepEqual(Object.keys(first.styles),secondaryOwnedProperties);assert(Object.isFrozen(first.report.validation.pairs[0]));assert(Object.isFrozen(first.styles));
    const strong=first.report.schemes.dark.roles['color/surface/accent-secondary/strong/default'];
    const expected='#'+compositeColor(referenceColorsById['color/basic/white'].webValue,generatePalette(seed).shades[500],referenceOpacityById['opacity/4'].value).map(n=>Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
    assert.equal(strong.color,expected);assert.equal(strong.opacity,1);
    for(const mode of ['light','dark']) {
      const s=first.report.schemes[mode];assert.equal(s.parents['color/surface/base'],s.parents['color/surface/overlay']);
      const strongStates=['default','hover','pressed'].map(state=>s.roles['color/surface/accent-secondary/strong/'+state].color);assert.equal(new Set(strongStates).size,1);
      assert.equal(s.roles['component/button/secondary/accent-secondary/border'].opacity,1);
    }
  }
});
test('unsafe and malformed seeds never expose usable styles or silently solve foregrounds', () => {
  const rejected=resolveSecondaryPalette('#003366');assert.equal(rejected.ok,false);assert.equal(rejected.error.code,'COMPANION_CONTRAST_FAILED');
  assert.equal(rejected.styles,undefined);assert(rejected.error.pairs.some(p=>p.category==='button-text'&&p.minimum===4.5&&p.ratio<4.5));
  for(const seed of ['red','#FFF','#FFFFFF80',null,{},'']) {const r=resolveSecondaryPalette(seed);assert.equal(r.ok,false);assert.equal(r.error.code,'INVALID_SEED');assert.equal(r.styles,undefined);}
});
