import { describe,it,expect } from 'vitest';
import { resolveThemeConfig,getThemeFontDefaults,createThemeConfigController } from './theme-config';
describe('pure shared config',()=>{
 it('keeps status reset report-free at baseline without changing other axes',()=>{
  const controller = createThemeConfigController(document.documentElement);
  try {
   const before = controller.snapshot;
   expect(controller.reset('statusSuccess')).toBe(before);
   expect(controller.reset('statusDestructive').statusReports).toBeUndefined();
  } finally { controller.dispose(); }
 });
 it('serializes linked tint as a secondary reference and preserves explicit off',()=>{
  const linked = resolveThemeConfig({scheme:'dark',colors:{secondary:{enabled:false,seed:' #facc15 '},surfaceTint:{source:'secondary'}}});
  expect(linked).toMatchObject({ok:true,config:{colors:{secondary:{enabled:false,seed:'#FACC15'},surfaceTint:{source:'secondary'}}}});
  if (linked.ok) expect(resolveThemeConfig(JSON.parse(JSON.stringify(linked.config)))).toEqual(linked);
  expect(resolveThemeConfig({colors:{surfaceTint:{source:'secondary',seed:'#FACC15'}}})).toMatchObject({ok:false,code:'unsupported'});
  expect(resolveThemeConfig({colors:{surfaceTint:{source:'secondary'}}})).toMatchObject({ok:false,code:'unsupported'});
  expect(resolveThemeConfig({colors:{surfaceTint:{source:'independent',seed:'#2563eb'}}})).toMatchObject({ok:true,config:{colors:{surfaceTint:{source:'independent',seed:'#2563EB'}}}});
  expect(resolveThemeConfig({colors:{surfaceTint:{enabled:false}}})).toMatchObject({ok:true,config:{colors:{surfaceTint:{enabled:false}}}});
 });
 it('normalizes only the admitted status seeds and preserves omission',()=>{
  const parsed = resolveThemeConfig({scheme:'dark',colors:{statuses:{success:' #177531 ',destructive:'#ef4444'}}});
  expect(parsed).toMatchObject({ok:true,config:{colors:{statuses:{success:'#177531',destructive:'#EF4444'}}}});
  expect(resolveThemeConfig({colors:{statuses:{warning:'#177531'}}})).toMatchObject({ok:false,code:'unsupported'});
  expect(resolveThemeConfig({colors:{statuses:{success:'#15803d'}}})).toMatchObject({ok:true,config:{colors:{statuses:{success:'#15803D'}}}});
  expect(resolveThemeConfig({colors:{statuses:{success:'#22C55E'}}})).toMatchObject({ok:true});
  expect(resolveThemeConfig({colors:{statuses:{destructive:'#15803D'}}})).toMatchObject({ok:false,code:'unsupported'});
  expect(resolveThemeConfig({colors:{statuses:{destructive:'#abc'}}})).toMatchObject({ok:false,code:'invalid'});
  const empty = resolveThemeConfig({colors:{statuses:{}}});
  expect(empty.ok && empty.config.colors.statuses).toBeUndefined();
 });
 it('keeps cancelled outcomes in their own request, not the next request',async()=>{
  const controller=createThemeConfigController(document.documentElement,{fontReady:{base:()=>new Promise<never>(()=>{})}});
  try{
   const pending=controller.apply({fonts:{base:{family:'Poppins',coverage:{weights:[400,500,600,700],scripts:['latin']}}},fills:{ghost:{recipe:'accent-fill'}}});
   await Promise.resolve();controller.reset('fonts');const old=await pending;expect(old.cancelled).toBe(true);expect(old.outcomes?.['fills.ghost'].status).toBe('cancelled');
   const current=await controller.apply({fills:{ghost:{recipe:'accent-fill'}}});expect(current.cancelled).toBe(false);expect(current.outcomes?.['fills.ghost'].status).toBe('unsupported');expect(current.snapshot.fills.ghost.status).toBe('unsupported');
  }finally{controller.dispose()}
 });

 it('derives real neutral/default geometry and independent scheme, with serializable idempotent output',()=>{
  const x=resolveThemeConfig();expect(x.ok).toBe(true);if(!x.ok)return;
  expect(x.config).toEqual({version:1,preset:'neutral',scheme:'system',geometry:{radius:1,density:'default'},fonts:{},fills:{},colors:{secondary:{enabled:false,seed:null}}});
  expect(resolveThemeConfig(JSON.parse(JSON.stringify(x.config)))).toEqual(x);expect(Object.isFrozen(x.config.geometry)).toBe(true);expect(x.config.fills['constructor']).toBeUndefined();
  expect(getThemeFontDefaults()).toEqual({base:'Instrument Sans',display:'Instrument Sans',mono:'Fira Mono'});expect(getThemeFontDefaults('inherited').display).toBe('Poppins');
 });
 it('accepts existing settings only and separates font metadata from runtime readiness',()=>{
  const input={preset:'inherited',scheme:'dark',geometry:{radius:.75,density:'compact'},fonts:{base:{family:'Poppins',coverage:{weights:[400,500,600,700],scripts:['latin']},source:{kind:'google-css',url:'https://example.invalid/application-owned.css'}}},fills:{panel:{recipe:'accent-fade'}}};
  const x=resolveThemeConfig(input);expect(x.ok).toBe(true);if(!x.ok)return;expect(x.config.fills.panel).toEqual({recipe:'accent-fade',strength:'opacity/8'});input.fonts.base.coverage.weights[0]=700;expect(x.config.fonts.base?.coverage.weights[0]).toBe(400);
 });
 it('rejects unknown/malformed/version/color without DOM or partial acceptance',()=>{
  for(const x of [{colors:{tint:true}},{version:2}])expect(resolveThemeConfig(x)).toMatchObject({ok:false,code:'unsupported'});
  for(const x of [{colors:{secondary:'#123456'}},null,[],{preset:null},{scheme:null},{geometry:null},{unknown:1},{geometry:{radius:2}},{geometry:{density:'tight'}},{fills:{panel:{recipe:'accent-fill',strength:'opacity/24'}}},{fonts:{body:{}}},{fonts:{base:{family:'https://example.invalid',coverage:{weights:[400],scripts:['latin']}}}},{fonts:{base:{family:'Poppins',coverage:{weights:[300],scripts:['latin']}}}},{scheme:'sepia'},{colors:{primary:'red'}},{colors:{primary:123}}])expect(resolveThemeConfig(x)).toMatchObject({ok:false,code:'invalid'});
 });
 it('rejects non-JSON values, accessors and cycles without executing accessors',()=>{
  let read=false;const getter=Object.defineProperty({},'preset',{enumerable:true,get(){read=true;return 'neutral'}});expect(resolveThemeConfig(getter).ok).toBe(false);expect(read).toBe(false);
  const cycle:{geometry?:unknown}={};cycle.geometry=cycle;for(const x of [cycle,{preset:undefined},{fonts:{base:{ready:()=>{}}}},{geometry:{radius:NaN}},{scheme:Symbol('light')}])expect(resolveThemeConfig(x).ok).toBe(false);
 });
 it('round trips only the explicit closer mode with a seed and refuses unsupported scope before mutation',async()=>{
  const colors={primary:'#FACC15',primaryMode:'closer-to-seed'};
  const parsed=resolveThemeConfig({colors});
  expect(parsed).toMatchObject({ok:true,config:{colors}});
  if(parsed.ok)expect(resolveThemeConfig(JSON.parse(JSON.stringify(parsed.config)))).toEqual(parsed);
  expect(resolveThemeConfig({colors:{primaryMode:'closer-to-seed'}})).toMatchObject({ok:false,code:'unsupported'});
  const root=document.documentElement, before=root.outerHTML;
  const controller=createThemeConfigController(root);
  try{
   const snapshot=controller.snapshot;
   expect(await controller.apply({preset:'inherited',colors})).toMatchObject({ok:false,accepted:false,code:'unsupported'});
   expect(controller.snapshot).toBe(snapshot);
   expect(root.outerHTML).toBe(before);
  }finally{controller.dispose()}
 });
});
