import { resolvePrimaryPalette, primaryOwnedProperties } from '../tokens/primary-theme.mjs';
export type PrimaryPair = Readonly<{preset:string;scheme:'light'|'dark';pair:string;ratio:number;minimum:number;pass:boolean}>;
export type PrimaryRole = Readonly<{reference:string;color:string;opacity:number}>;
export type PrimarySchemeContext = Readonly<{parents:readonly {role:string;variable:string;reference:string;color:string}[];foreground:{reference:string;color:string};primary:{reference:string;color:string};focus:{reference:string;color:string};neutral:Readonly<Record<string,{reference:string;color:string;opacity:number}>>}>;
export type PrimaryObservation = Readonly<{changes:readonly {scheme:string;name:string;before:string;after:string}[];derivedAmbient:Readonly<{mode:'system'|'explicit';reference:string;before:string;after:string}>}>;
export type PrimaryReport = Readonly<{inputSeed:string;seed:string;anchorStep:number;algorithm:string;template:string;mapping:string;policy:string;shades:Readonly<Record<number,string>>;changedShades:readonly {step:number;before:string;after:string}[];context:Readonly<Record<'light'|'dark',PrimarySchemeContext>>;schemes:Readonly<Record<'light'|'dark',{roles:Readonly<Record<string,PrimaryRole>>;styles:Readonly<Record<string,string>>;changedRoles:readonly {name:string;before:PrimaryRole;after:PrimaryRole}[]}>>;validation:readonly PrimaryPair[];styles:Readonly<Record<string,string>>;observation?:PrimaryObservation}>;
export type PrimaryError = Readonly<{code:string;message:string;failed?:readonly PrimaryPair[]}>;
export type PrimaryResolution = Readonly<{ok:true;report:PrimaryReport}>|Readonly<{ok:false;error:PrimaryError}>;
export type PrimarySnapshot = Readonly<{status:'baseline'|'applied'|'error'|'unsupported'|'disposed';requested?:string;applied?:PrimaryReport;error?:PrimaryError;actualChanges?:readonly {scheme:string;name:string;before:string;after:string}[]}>;
export function resolvePrimaryTheme(seed: string, previous?: PrimaryReport): PrimaryResolution { return resolvePrimaryPalette(seed, previous) as unknown as PrimaryResolution; }
const owners = new WeakSet<HTMLElement>();
const tuple = (value:string):number[] => { const m=/^(rgba?\(|color\(srgb\s+)([^)]+)\)$/.exec(value);if(!m)throw new Error(`Unsupported measured color ${value}`);const n=m[2].split(/[\s,/]+/).filter(Boolean).map(Number);if(m[1].startsWith('color'))for(let i=0;i<3;i++)n[i]*=255;if(n.length===3)n.push(1);if(n.length!==4||n.some(x=>!Number.isFinite(x)))throw new Error('Unknown color context.');return n; };
const equal = (a:number[],b:number[]) => a.every((v,i)=>Math.abs(v-b[i])<(i===3?1e-5:.002));
/** Canonical root accent palette only. No component/global registry mutation or provider side effect. */
export function createPrimaryController(root: HTMLElement) {
  if(root!==root?.ownerDocument?.documentElement||root.localName!=='html'||!root.ownerDocument.defaultView)throw new TypeError('Primary palette requires documentElement.');
  if(owners.has(root))throw new Error('Primary root already owned.');
  const win=root.ownerDocument.defaultView!,capture=()=>primaryOwnedProperties.map((name:string)=>[name,root.style.getPropertyValue(name),root.style.getPropertyPriority(name)] as const),original=capture();
  let disposed=false,snapshot:PrimarySnapshot=Object.freeze({status:'baseline'});owners.add(root);
  const restore=(values=original)=>{for(const [name,value,priority] of values)if(value)root.style.setProperty(name,value,priority);else root.style.removeProperty(name)};
  return {
    get snapshot(){return snapshot},
    apply(seed:string):Readonly<{ok:boolean;snapshot:PrimarySnapshot;error?:PrimaryError}>{
      if(disposed)return{ok:false,snapshot,error:{code:'DISPOSED',message:'Primary controller disposed.'}};
      const next=resolvePrimaryTheme(seed,snapshot.applied);if(!next.ok){snapshot=Object.freeze({...snapshot,status:'error',requested:seed,error:next.error});return{ok:false,snapshot,error:next.error}};
      const probe=root.ownerDocument.createElement('span'),activeProbe=root.ownerDocument.createElement('span');probe.style.cssText=activeProbe.style.cssText='display:none!important;position:absolute!important';root.append(probe,activeProbe);let rollback:typeof original|undefined;
      const rootStyle=win.getComputedStyle(root), preset=root.getAttribute('data-hito-theme')??'inherited';
      const active: 'light'|'dark'=rootStyle.colorScheme==='dark'?'dark':rootStyle.colorScheme==='light'?'light':win.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
      const protectedNames=['--color-surface-canvas','--color-surface-base','--color-surface-raised','--color-surface-overlay','--color-foreground-on-accent-strong','--button-primary-accent-foreground','--color-text-primary','--focus-indicator-color',...['default','hover','pressed'].map(s=>`--color-surface-neutral-subtle-${s}`)];
      for(const name of new Set<string>([...primaryOwnedProperties,...protectedNames])) { const value=root.style.getPropertyValue(name);if(value)probe.style.setProperty(name,value,root.style.getPropertyPriority(name)); }
      const copyInline=()=>{for(const name of new Set<string>([...primaryOwnedProperties,...protectedNames])) { const value=root.style.getPropertyValue(name);if(value)probe.style.setProperty(name,value,root.style.getPropertyPriority(name));else probe.style.removeProperty(name) }};
      const read=(value:string,scheme:'light'|'dark',scoped=true)=>{const node=scoped?probe:activeProbe;if(scoped){node.setAttribute('data-hito-theme',preset);node.setAttribute('data-hito-color-scheme',scheme)}node.style.setProperty('color-scheme',scheme,'important');node.style.setProperty('color',value,'important');return win.getComputedStyle(node).color};
      try{
        if(!['neutral','inherited'].includes(preset)||root.hasAttribute('data-hito-color-scheme')&&!['light','dark'].includes(root.getAttribute('data-hito-color-scheme')!))throw new Error('Unsupported root preset/scheme context.');
        if(!win.CSS.supports('color','light-dark(white, black)'))throw new Error('light-dark color support required.');
        const context=next.report.context;
        for(const scheme of ['light','dark'] as const){const c=context[scheme],checks=[...c.parents.map(p=>[p.variable,p.color]),['--color-foreground-on-accent-strong',c.foreground.color],['--button-primary-accent-foreground',c.foreground.color],['--color-text-primary',c.primary.color],['--focus-indicator-color',c.focus.color]];
          for(const [name,expected]of checks){if(!win.getComputedStyle(root).getPropertyValue(name).trim()||!equal(tuple(read(`var(${name})`,scheme)),tuple(read(expected,scheme)))||(scheme===active&&!equal(tuple(read(`var(${name})`,scheme,false)),tuple(read(expected,scheme,false)))))throw new Error(`Unsupported protected context: ${name}/${scheme}`)}
          for(const [state,n]of Object.entries(c.neutral)){const name=`--color-surface-neutral-subtle-${state}`;if(!equal(tuple(read(`var(${name})`,scheme)),tuple(read(`rgb(from ${n.color} r g b / ${n.opacity})`,scheme))))throw new Error(`Unsupported input context: ${name}/${scheme}`)}
        }
        const ambient='--elevation-tint-ambient-accent', ambientBefore=read(win.getComputedStyle(root).getPropertyValue(ambient),active,false);
        const actualChanges:{scheme:string;name:string;before:string;after:string}[]=[];
        for(const scheme of ['light','dark'] as const)for(const name of primaryOwnedProperties){if(!win.getComputedStyle(root).getPropertyValue(name).trim())throw new Error(`Missing current color alias ${name}`);const before=read(`var(${name})`,scheme,scheme!==active),after=read(next.report.styles[name],scheme);if(!equal(tuple(before),tuple(after)))actualChanges.push({scheme,name,before,after})}
        rollback=capture();for(const [name,value]of Object.entries(next.report.styles))root.style.setProperty(name,value);
        copyInline();for(const scheme of ['light','dark'] as const)for(const name of primaryOwnedProperties)if(!equal(tuple(read(`var(${name})`,scheme,scheme!==active)),tuple(read(next.report.styles[name],scheme))))throw new Error(`Palette binding blocked: ${name}/${scheme}`);
        const derivedAmbient={mode:root.hasAttribute('data-hito-color-scheme')?'explicit' as const:'system' as const,reference:root.style.getPropertyValue(ambient).trim()?'caller-owned-binding':root.getAttribute('data-hito-color-scheme')==='dark'?'color/brand/300':'color/brand/700',before:ambientBefore,after:read(win.getComputedStyle(root).getPropertyValue(ambient),active,false)};
        const report=Object.freeze({...next.report,observation:Object.freeze({changes:Object.freeze(actualChanges),derivedAmbient:Object.freeze(derivedAmbient)})});
        rollback=undefined;snapshot=Object.freeze({status:'applied',requested:seed,applied:report,actualChanges:Object.freeze(actualChanges)});return{ok:true,snapshot};
      }catch(e){if(rollback)restore(rollback);const error={code:'UNSUPPORTED_CONTEXT',message:e instanceof Error?e.message:String(e)};snapshot=Object.freeze({...snapshot,status:'unsupported',requested:seed,error});return{ok:false,snapshot,error}}
      finally{probe.remove();activeProbe.remove()}
    },
    reset(){if(!disposed){restore();snapshot=Object.freeze({status:'baseline'})}return snapshot},
    dispose(){if(!disposed){restore();disposed=true;owners.delete(root);snapshot=Object.freeze({status:'disposed'})}},
  };
}
