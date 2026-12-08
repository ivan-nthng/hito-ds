import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {layoutDensityPresets,snapLayoutSpacing,createLayoutDensityPreset,updateLayoutDensityPreset,cardDensityAdapterCss,pilotDensityAdapterCss} from './layout-density-presets.mjs';import {radiusPresets} from './radius-presets.mjs';
test('snapping selects admitted coordinates, larger ties, bounded nonzero and zero',()=>{assert.equal(snapLayoutSpacing('space/0','spacious').sourcePx,0);assert.equal(snapLayoutSpacing('space/1','compact').sourcePx,4);assert.equal(snapLayoutSpacing('space/3','compact').sourcePx,10);assert.equal(snapLayoutSpacing('space/3','spacious').sourcePx,16);assert.equal(snapLayoutSpacing('space/10','spacious').sourcePx,40);assert.throws(()=>snapLayoutSpacing('unknown'));});
test('all nine pairs resolve actual inset atomically; independent and combined resets preserve other setting',()=>{for(const density of layoutDensityPresets)for(const scale of radiusPresets){const p=createLayoutDensityPreset(density,scale),r=p.relationships.compact;assert.equal(r.insetPx,snapLayoutSpacing('space/2',density).sourcePx);assert(r.innerPx<r.outerPx);assert.equal(p.relationships.raised.insetPx,12);const cornerReset=updateLayoutDensityPreset({scale:1},p).preview;assert.equal(cornerReset.density,density);const spacingReset=updateLayoutDensityPreset({density:'default'},p).preview;assert.equal(spacingReset.scale,scale);const reset=updateLayoutDensityPreset({scale:1,density:'default'},p).preview;assert.deepEqual(reset,createLayoutDensityPreset());for(const bad of [{density:'bad',scale:1},{density:'compact',scale:2},{density:null},{scale:null}]){const error=updateLayoutDensityPreset(bad,p);assert.equal(error.preview,p);assert(error.error)}}});
test('generated adapters match authoritative opt-in and never multiply/override global/UI namespaces',async()=>{for(const [file,text,marker] of [['../src/tokens.css',cardDensityAdapterCss(),'/* HDS-21 generated Card padding density'],['../src/foundations/NeutralPilot.module.css',pilotDensityAdapterCss(),'/* HDS-21 generated opted-in Pilot properties']]){const css=await readFile(new URL(file,import.meta.url),'utf8');const end=css.indexOf('/* HITO-001 generated theme adapter',css.indexOf(marker));assert.equal(css.slice(css.indexOf(marker),end<0?undefined:end).trimEnd(),text.trimEnd());assert(!/--(?:ref-space|ui-space|layout-space)[\w-]*\s*:/.test(text));assert(!text.includes('* var('));}const css=await readFile(new URL('../src/components/Card/Card.module.css',import.meta.url),'utf8');assert(css.includes('padding: var(--card-padding-responsive-compact)'));assert(css.includes('gap: var(--layout-space-fixed-lg)'));assert(css.includes('gap: var(--layout-space-fixed-sm)'));});

test('Fieldset and AppShell opt-in aliases match the density snap rules', async () => {
 const fieldset = await readFile(new URL('../src/components/Fieldset/Fieldset.module.css', import.meta.url), 'utf8');
 const shell = await readFile(new URL('../src/components/AppShell/AppShell.module.css', import.meta.url), 'utf8');
 const {responsiveLayoutModes, responsiveLayoutSpacingById} = await import('./responsive-layout-spacing.mjs');
 for (const density of ['compact', 'spacious']) {
  const group = fieldset.split(`data-hito-layout-density="${density}"])`)[1].split('}')[0];
  assert(group.includes(`--fieldset-density-group-gap: var(${snapLayoutSpacing('space/4', density).cssVariable})`));
  assert(group.includes(`--fieldset-density-control-gap: var(${snapLayoutSpacing('space/2', density).cssVariable})`));
  const padding = shell.split(`data-hito-layout-density="${density}"])`).slice(1)
   .map(rule => rule.match(/--app-shell-density-main-padding: var\(([^)]+)\)/)?.[1]);
  assert.deepEqual(padding, responsiveLayoutModes.map(mode => {
   const reference = responsiveLayoutSpacingById['layout/space/responsive/xs'].modes[mode.id].referenceId;
   return snapLayoutSpacing(reference, density).cssVariable;
  }));
 }
});
