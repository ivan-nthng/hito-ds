import { referenceSpacing, referenceSpacingById } from './reference-spacing.mjs';
import { responsiveLayoutModes, responsiveLayoutSpacingById } from './responsive-layout-spacing.mjs';
import { cardPaddingAliases } from './component-card.mjs';
import { createRadiusPreset } from './radius-presets.mjs';
export const layoutDensityPresets = Object.freeze(['compact','default','spacious']);
const factors = Object.freeze({compact:.75,default:1,spacious:1.25});
const candidates = referenceSpacing.filter(t=>t.kind==='space'&&t.sourcePx>=4&&t.sourcePx<=40);
export function snapLayoutSpacing(referenceId,density='default') {
  if(!layoutDensityPresets.includes(density))throw new RangeError('Layout spacing must be compact, default or spacious.');
  const source=referenceSpacingById[referenceId];if(!source||source.kind!=='space')throw Error(`Unknown layout spacing reference: ${referenceId}`);
  if(source.sourcePx===0)return source;
  const target=source.sourcePx*factors[density];
  return candidates.toSorted((a,b)=>Math.abs(a.sourcePx-target)-Math.abs(b.sourcePx-target)||b.sourcePx-a.sourcePx)[0];
}
export function createLayoutDensityPreset(density='default',scale=1) {
  const inset=snapLayoutSpacing('space/2',density);
  const radius=createRadiusPreset(scale,{compactInsetSpacingId:inset.id});
  return Object.freeze({...radius,density,compactInsetSpacingId:inset.id});
}
export function updateLayoutDensityPreset(input,previous=createLayoutDensityPreset()) {
  try{if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Layout pair must provide named radius/spacing settings.');return {preview:createLayoutDensityPreset(input.density===undefined?previous.density:input.density,input.scale===undefined?previous.scale:input.scale),error:null}}
  catch(error){return {preview:previous,error:error instanceof Error?error.message:'Invalid layout pair; last valid pair retained.'}}
}
export function cardDensityAdapterCss() {
 const defaults=cardPaddingAliases.map(t=>`    ${t.cssVariable}: ${t.webValue};`).join('\n');
 let css=`/* HDS-21 generated Card padding density; source layout-density-presets.mjs */\n@layer hito.tokens {\n  :root {\n${defaults}\n  }\n`;
 for(const mode of responsiveLayoutModes){let rules='';for(const density of ['compact','spacious']){const declarations=cardPaddingAliases.map(t=>{const selected=snapLayoutSpacing(t.modes[mode.id].referenceId,density);return `    ${t.cssVariable}: var(${selected.cssVariable});`}).join('\n');rules+=`  :root[data-hito-layout-density="${density}"] {\n${declarations}\n  }\n`;}css+=mode.minWidthWebValue?`  @media (min-width: ${mode.minWidthWebValue}) {\n${rules}  }\n`:rules;}
 return css+'}\n';
}
export function pilotDensityAdapterCss() {
 let css='/* HDS-21 generated opted-in Pilot properties; source layout-density-presets.mjs */\n';
 for(const mode of responsiveLayoutModes){let rules='';for(const density of ['compact','spacious']){
 const pad=snapLayoutSpacing(responsiveLayoutSpacingById['layout/space/responsive/md'].modes[mode.id].referenceId,density);
 const section=snapLayoutSpacing(responsiveLayoutSpacingById['layout/space/responsive/sm'].modes[mode.id].referenceId,density);
 const gap=snapLayoutSpacing('space/3',density),host=`:global(html[data-hito-layout-density="${density}"])`;
 rules+=`${host} .pilot { --pilot-density-padding: var(${pad.cssVariable}); }\n${host} :is(.pilot, .stack, .matrix) { --pilot-density-gap: var(${gap.cssVariable}); }\n${host} .matrix > section { --pilot-density-section-padding: var(${section.cssVariable}); }\n`;
 }css+=mode.minWidthWebValue?`@media (min-width: ${mode.minWidthWebValue}) {\n${rules}}\n`:rules;}
 return css;
}
