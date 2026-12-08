// Pure preview for the named primary accent Button. The standard resolver stays authoritative.
import { resolvePrimaryPalette } from './primary-theme.mjs';
import { paletteGenerationMethod } from './generate-palette.mjs';
import { registryEntriesById } from './registry.mjs';
import { referenceColorsById } from './reference-colors.mjs';
import { contrastRatio } from './validation-helpers.mjs';

const policy = 'hds-primary-closer-to-seed/1';
const offsets = [0,1,-1,2,-2];
const steps = paletteGenerationMethod.steps;
const states = ['default','hover','pressed'];
const variants = ['light','dark'];
const roles = [...states.map(state=>`component/button/primary/accent/background/${state}`),
  'component/button/primary/accent/foreground'];
const names = roles.map(id=>registryEntriesById[id].definition.cssVariable);
const freeze = value => {
  if (value && typeof value==='object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

function checks(context, scheme, colors, ink) {
  const rows=[];
  for (const {role,color:parent} of context.parents) {
    for (const state of [...states,'open']) {
      const index=state==='open'?2:states.indexOf(state);
      const fill=colors[index];
      for (const [category,foreground,background,minimum,required] of [
        ['active-label',ink,fill,4.5,true],
        ['essential-fill-contour',fill,parent,3,false],
        ['focus-inner-gap',context.focus.color,parent,3,true],
        ['focus-outer',context.focus.color,parent,3,true],
      ]) {
        const ratio=contrastRatio(foreground,background);
        rows.push({consumer:'primary accent Button',scheme,parentRole:role,state,category,
          foreground,background,minimum,required,ratio,meetsMinimum:ratio>=minimum,pass:!required||ratio>=minimum});
      }
    }
  }
  return rows;
}

function select(report, scheme, anchor) {
  const standard=report.schemes[scheme].roles;
  const stepOf=role=>Number(role.reference.split('/').at(-1));
  const standardSteps=names.slice(0,3).map(name=>stepOf(standard[name]));
  const standardInk=standard[names[3]].reference;
  const distance=Math.abs(steps.indexOf(standardSteps[0])-anchor);
  const direction=scheme==='light'?1:-1;
  const alternatives=[standardInk,standardInk==='color/basic/white'?'color/neutral/950':'color/basic/white'];
  const attempts=[];
  const evaluate=(triplet,reference,changed)=>{
    const colors=triplet.map(step=>report.shades[step]);
    const ink=referenceColorsById[reference].webValue;
    const rows=checks(report.context[scheme],scheme,colors,ink);
    const failed=rows.find(row=>!row.pass);
    if (failed) {
      attempts.push({steps:triplet,ink:reference,reason:'PAIR_REFUSAL',pair:failed});
      return null;
    }
    return {steps:triplet,inkReference:reference,colors,ink,changed,rows,
      strictFailure:rows.find(row=>!row.meetsMinimum)??null,attempts};
  };
  for (const offset of offsets) {
    const index=anchor+offset;
    const triplet=[index,index+direction,index+2*direction].map(i=>steps[i]);
    if (triplet.some(step=>step===undefined)) { attempts.push({offset,reason:'OUT_OF_RANGE'}); continue; }
    if (Math.abs(offset)>=distance) { attempts.push({offset,reason:'NO_IMPROVEMENT'}); continue; }
    for (const ink of alternatives) {
      const candidate=evaluate(triplet,ink,true);
      if (candidate) return candidate;
    }
  }
  return evaluate(standardSteps,standardInk,false);
}

export function previewPrimaryCloserToSeed(seed, context, previous = null) {
  const refused=(code,detail={})=>Object.freeze({ok:false,policy,applicable:false,retained:previous,error:freeze({code,...detail})});
  const standard=resolvePrimaryPalette(seed);
  if (!standard.ok) return refused('STANDARD_REFUSAL',{detail:standard.error});
  if (context?.focusGeometry!=='verified-offset-gap') return refused('UNSUPPORTED_FOCUS_GEOMETRY');
  const report=standard.report, anchor=steps.indexOf(report.anchorStep);
  const selected=Object.fromEntries(variants.map(scheme=>[scheme,select(report,scheme,anchor)]));
  if (Object.values(selected).some(value=>value===null)) return refused('NO_SUPPORTED_PAIRED_SELECTION');
  if (Object.values(selected).every(value=>!value.changed)) return refused('NO_CLOSER_SELECTION',{selected});
  const strictFailure=Object.values(selected).find(value=>value.strictFailure)?.strictFailure??null;
  const strict={pass:strictFailure===null,pair:strictFailure?{...strictFailure,required:true,pass:false}:null};
  if (context.cue!=='visible-label') return refused(strict.pass?'UNVERIFIED_CUE':'STRICT_CONTOUR_REFUSAL',{strict});
  const assignments=Object.fromEntries(variants.map(scheme=>{
    const {steps:triplet,inkReference,colors,ink}=selected[scheme];
    return [scheme,Object.fromEntries(roles.map((id,i)=>[id,{cssVariable:names[i],color:i<3?colors[i]:ink,
      reference:i<3?`color/brand/${triplet[i]}`:inkReference,
      changed:report.schemes[scheme].roles[names[i]].color.toUpperCase()!==(i<3?colors[i]:ink).toUpperCase()}]))];
  }));
  return freeze({ok:true,policy,applicable:false,mode:'closer-to-seed',coverage:'hds-tint-consumer/1',
    seed:report.seed,inputSeed:report.inputSeed,anchorStep:report.anchorStep,algorithm:report.algorithm,template:report.template,
    candidateOrder:[...offsets],selected,assignments,strict});
}
