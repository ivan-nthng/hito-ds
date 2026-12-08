import { resolveSecondaryTheme, type SecondaryThemeReport, type SecondaryThemeError } from './theme-secondary';
import { secondaryOwnedProperties } from '../tokens/secondary-accent.mjs';
import { semanticSurfaceRolesById } from '../tokens/semantic-surfaces.mjs';
import { semanticFocusColorRolesById } from '../tokens/semantic-focus-colors.mjs';
export type SecondaryApplyError = Readonly<{ code: 'UNSUPPORTED_CONTEXT' | 'BLOCKED_BINDINGS' | 'DISPOSED' | SecondaryThemeError['code']; message: string; pairs?: SecondaryThemeError['pairs'] }>;
type Captured = readonly (readonly [string, string, string])[];
const names: readonly string[] = secondaryOwnedProperties;
const owners = new WeakSet<HTMLElement>();
const capture = (root: HTMLElement): Captured => names.map(name => [name,root.style.getPropertyValue(name),root.style.getPropertyPriority(name)] as const);
const restore = (root: HTMLElement, values: Captured) => { for (const [name,value,priority] of values) if(root.style.getPropertyValue(name)!==value||root.style.getPropertyPriority(name)!==priority){if(value)root.style.setProperty(name,value,priority);else root.style.removeProperty(name);} };
const color = (value: string): number[] => {
  const m=/^(rgba?\(|color\(srgb\s+)([^)]+)\)$/.exec(value);if(!m)throw new Error('Unsupported measured color: '+value);
  const n=m[2].split(/[\s,/]+/).filter(Boolean).map(Number);if(m[1].startsWith('color'))for(let i=0;i<3;i++)n[i]*=255;if(n.length===3)n.push(1);
  if(n.length!==4||n.some(v=>!Number.isFinite(v)))throw new Error('Unresolved measured color');return n;
};
const equal = (a:number[],b:number[]) => a.every((v,i)=>Math.abs(v-b[i])<.003);
const layers=['canvas','base','raised','overlay'] as const;
const contextNames=[...layers.map(id=>'--color-surface-'+id),'--focus-indicator-color'];
/** Ephemeral inspection only: no cancellation, controller creation, root write or publication. */
function inspect(root: HTMLElement, requestedPreset: string, expected?: Captured, report?: SecondaryThemeReport): SecondaryApplyError | undefined {
  const doc=root.ownerDocument,win=doc.defaultView;let probe:HTMLElement|undefined,activeProbe:HTMLElement|undefined;
  try {
    if(root!==doc.documentElement||!win||root.getAttribute('data-hito-theme')!=='neutral'||requestedPreset!=='neutral')throw new Error('Secondary enable requires an already-neutral root and requested neutral preset.');
    if(root.hasAttribute('data-hito-color-scheme')&&!['light','dark'].includes(root.getAttribute('data-hito-color-scheme')!))throw new Error('Unknown current scheme context.');
    if(!win.CSS?.supports('color','light-dark(white, black)')||!win.CSS.supports('color','rgb(from white r g b / .5)'))throw new Error('Native paired/relative color support required.');
    const current=capture(root);
    if(expected){if(current.some(([n,v,p],i)=>n!==expected[i][0]||v!==expected[i][1]||p!==expected[i][2]))throw new Error('Companion inline ownership changed externally.');}
    else if(current.some(([,v])=>!!v)||names.some(n=>win.getComputedStyle(root).getPropertyValue(n).trim()))throw new Error('Existing manual/external companion styles are not adopted.');
    probe=doc.createElement('span');activeProbe=doc.createElement('span');probe.style.cssText=activeProbe.style.cssText='display:none!important;position:absolute!important';root.append(probe,activeProbe);
    for(const n of [...contextNames,...names]){const v=root.style.getPropertyValue(n);if(v)probe.style.setProperty(n,v,root.style.getPropertyPriority(n));}
    const rootStyle=win.getComputedStyle(root),active=rootStyle.colorScheme==='dark'?'dark':rootStyle.colorScheme==='light'?'light':win.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
    const read=(value:string,scheme:string,scoped=true)=>{const node=scoped?probe!:activeProbe!;if(scoped){node.setAttribute('data-hito-theme','neutral');node.setAttribute('data-hito-color-scheme',scheme);}node.style.setProperty('color-scheme',scheme,'important');node.style.setProperty('color',value,'important');return color(win.getComputedStyle(node).color);};
    for(const scheme of ['light','dark'] as const){
      const checks: [string,string][] = layers.map(id=>['--color-surface-'+id,semanticSurfaceRolesById['color/surface/'+id].modes[scheme].resolvedWebValue]);
      checks.push(['--focus-indicator-color',semanticFocusColorRolesById[scheme==='light'?'color/focus/on-light':'color/focus/on-dark'].resolvedWebValue]);
      for(const[n,value]of checks)if(!win.getComputedStyle(root).getPropertyValue(n).trim()||!equal(read('var('+n+')',scheme),read(value,scheme))||(scheme===active&&!equal(read('var('+n+')',scheme,false),read(value,scheme,false))))throw new Error('Unsupported canonical context: '+n+'/'+scheme);
      if(report)for(const role of Object.values(report.schemes[scheme].roles)){const value=role.opacity===1?role.color:`rgb(from ${role.color} r g b / ${role.opacity})`;if(!win.getComputedStyle(root).getPropertyValue(role.cssVariable).trim()||!equal(read('var('+role.cssVariable+')',scheme),read(value,scheme))||(scheme===active&&!equal(read('var('+role.cssVariable+')',scheme,false),read(value,scheme,false))))throw new Error('Blocked companion binding: '+role.cssVariable+'/'+scheme);}
    }
    return undefined;
  } catch(e) { return Object.freeze({code:'UNSUPPORTED_CONTEXT',message:e instanceof Error?e.message:String(e)}); }
  finally {probe?.remove();activeProbe?.remove();}
}
export function checkSecondaryEligibility(root: HTMLElement, preset: string, owner?: ReturnType<typeof createSecondaryController>) {
  return owner ? owner.check(preset) : owners.has(root) ? Object.freeze({code:'UNSUPPORTED_CONTEXT' as const,message:'Secondary root already owned.'}) : inspect(root,preset);
}
/** Private shared-config participant, exactly19styles. No observer or broader color transaction. */
export function createSecondaryController(root: HTMLElement) {
  if(root!==root?.ownerDocument?.documentElement||owners.has(root))throw new TypeError('Secondary requires one document root owner.');
  const original=capture(root);let expected:Captured|undefined,applied:SecondaryThemeReport|undefined,disposed=false;owners.add(root);
  return {
    get report(){return applied;},
    check(preset:string){return disposed?Object.freeze({code:'DISPOSED' as const,message:'Secondary controller disposed.'}):inspect(root,preset,expected,applied);},
    apply(seed:string):Readonly<{ok:boolean;report?:SecondaryThemeReport;error?:SecondaryApplyError}>{
      if(disposed)return{ok:false,report:applied,error:{code:'DISPOSED',message:'Secondary controller disposed.'}};
      const next=resolveSecondaryTheme(seed);if(!next.ok)return{ok:false,report:applied,error:next.error};
      const refusal=inspect(root,'neutral',expected,applied);if(refusal)return{ok:false,report:applied,error:refusal};
      const before=capture(root);
      try{
        for(const[name,value]of Object.entries(next.styles))root.style.setProperty(name,value);
        const written=capture(root),blocked=inspect(root,'neutral',written,next.report);if(blocked)throw new Error(blocked.message);
        expected=written;applied=next.report;return{ok:true,report:applied};
      }catch(e){restore(root,before);return{ok:false,report:applied,error:Object.freeze({code:'BLOCKED_BINDINGS',message:e instanceof Error?e.message:String(e)})};}
    },
    dispose(){if(!disposed){restore(root,original);disposed=true;applied=undefined;expected=undefined;owners.delete(root);}},
  };
}
