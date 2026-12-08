import { describe, it, expect } from 'vitest';
import { resolveStaticFill, staticFillRecipes, fillStrengths, type FillContext, type FillSelection } from './theme-fills';
const context: FillContext = { scheme: 'light', parentRole: 'base', parent: [255,255,255], accent: [29,78,216], width: 320, height: 80, pairs: [{kind:'text',color:[32,30,35],start:.15,end:.85}] };
describe('bounded static fill resolver',()=>{
 it('uses existing five opacity refs, active shade and fixed same-color sRGB stops',()=>{
  expect(fillStrengths).toEqual(['opacity/0','opacity/4','opacity/8','opacity/12','opacity/16']);
  expect(staticFillRecipes['accent-fade']).toMatchObject({angle:90,interpolation:'srgb',stops:[0,100]});
  for(const scheme of ['light','dark'] as const)for(const recipe of ['accent-fill','accent-fade'] as const)for(const strength of fillStrengths){
   const c=scheme==='light'?context:{...context,scheme,parent:[14,12,15] as const,accent:[147,197,253] as const,pairs:[{kind:'text' as const,color:[246,243,238] as const,start:0,end:1}]};
   const result=resolveStaticFill({recipe,strength:strength as FillSelection['strength']},c);expect(result.ok).toBe(true);if(!result.ok)continue;
   expect(result.value.colorReference).toBe(scheme==='light'?'color/brand/700':'color/brand/300');expect(result.value.opacityReference).toBe(strength);
   expect(result.value.checks[0].ratio).toBeGreaterThanOrEqual(4.5);
   if(recipe==='accent-fade')expect(result.value.backgroundImage).toBe(`linear-gradient(90deg in srgb, rgb(${c.accent.join(' ')} / ${Number(strength.split('/')[1])/100}) 0%, rgb(${c.accent.join(' ')} / 0) 100%)`);
  }
 });
 it('defaults selected strength to8; none is distinct from transparent selected recipe',()=>{const a=resolveStaticFill({recipe:'accent-fill'},context),b=resolveStaticFill({recipe:'none'},context),z=resolveStaticFill({recipe:'accent-fill',strength:'opacity/0'},context);expect(a.ok&&a.value.alpha).toBe(.08);expect(b.ok&&b.value.selection.recipe).toBe('none');expect(b.ok&&b.value.restoreBaseline).toBe(true);expect(b.ok&&b.value.backgroundColor).toBeNull();expect(b.ok&&b.value.backgroundImage).toBeNull();expect(z.ok&&z.value.selection.recipe).toBe('accent-fill');});
 it('rejects malformed inputs and unknown context without clamping or injecting CSS',()=>{for(const input of [null,{}, {recipe:'radial'}, {recipe:'accent-fade',angle:20},{recipe:'accent-fill',strength:'opacity/24'},{recipe:'none',strength:'opacity/0'}])expect(resolveStaticFill(input as FillSelection,context)).toMatchObject({ok:false,code:'invalid'});for(const c of [{...context,parentRole:'photo'},{...context,width:0},{...context,accent:[NaN,0,0]},{...context,pairs:[{kind:'text',color:[0,0,0],start:-1,end:1}]}])expect(resolveStaticFill({recipe:'accent-fade'},c as FillContext)).toMatchObject({ok:false,code:'unsupported'});});
 it('rejects failed text, border and focus; does not recolor to force success',()=>{for(const kind of ['text','border','focus'] as const)expect(resolveStaticFill({recipe:'accent-fill'}, {...context,pairs:[{kind,color:[230,230,230],start:0,end:1}]})).toMatchObject({ok:false,code:'failed-context'});});
 it('checks interior foreground intersections and live palette rather than original HEX',()=>{
  const accent=[200,10,180] as const;const a=resolveStaticFill({recipe:'accent-fade',strength:'opacity/16'},{...context,accent});expect(a.ok&&a.value.backgroundImage).toContain('200 10 180');
  const parent=[150,80,30] as const,color=parent.map((v,i)=>v*.92+accent[i]*.08) as unknown as readonly[number,number,number];expect(resolveStaticFill({recipe:'accent-fade',strength:'opacity/16'},{...context,parent,accent,pairs:[{kind:'text',color,start:0,end:1}]})).toMatchObject({ok:false,code:'failed-context'});
 });
});
