// Internal status previews for the current strict source contract.
import { generatePalette } from './generate-palette.mjs';
import { registryEntriesById } from './registry.mjs';
import { contrastRatio } from './validation-helpers.mjs';

const states = ['default', 'hover', 'pressed'];
const schemes = ['light', 'dark'];
const parentRoles = ['raised', 'canvas', 'base', 'overlay'].map(name => 'color/surface/' + name);
const ownedRoles = family => [
  ...['text', 'icon'].flatMap(kind => ['default','hover'].map(state => `color/${kind}/${family}/${state}`)),
  ...['subtle','strong'].flatMap(kind => states.map(state => `color/surface/${family}/${kind}/${state}`)),
  ...['subtle','default','hover'].map(state => `color/border/${family}/${state}`),
  ...states.map(state => `component/button/primary/${family}/background/${state}`),
  `component/button/secondary/${family}/border`,`component/status-badge/solid/${family}`,`elevation/tint/ambient/${family}`,
];
const primaryInkRole = family => `component/button/primary/${family}/foreground`;
const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const definition = id => {
  const value = registryEntriesById[id]?.definition;
  if (!value) throw Error('Missing status source: ' + id);
  return value;
};
const mode = (source,scheme) => source.modes?.[scheme] ?? source;

export function previewSuccessTheme(seed, previous = null) {
  return previewStatusTheme('success', 'green', seed, previous);
}

export function previewDestructiveTheme(seed, previous = null) {
  return previewStatusTheme('destructive', 'red', seed, previous);
}

function previewStatusTheme(family, referenceFamily, seed, previous) {
  const policy = `hds-status-${family}/1`;
  const foregroundRole = primaryInkRole(family);
  const owned = ownedRoles(family);
  if (family === 'destructive') owned.push('color/text/error/default',
    'component/button/destructive/foreground/default', 'component/button/destructive/foreground/hover');
  const refused = (code, detail) => Object.freeze({ok:false,policy,applicable:false,retained:previous,error:freeze({code,...detail})});
  const generated = generatePalette(seed);
  if (!generated.ok) return refused('INVALID_SEED',{detail:generated.error});
  try {
    const assignments = Object.fromEntries(schemes.map(scheme => [scheme,Object.fromEntries(owned.map(id => {
      const source=definition(id), paint=mode(source,scheme), reference=paint.referenceId??paint.baseId;
      const step=Number(reference?.match(new RegExp(`^color/${referenceFamily}/(\\d+)$`))?.[1]);
      if (!source.cssVariable || !generated.shades[step]) throw Error(`Unsupported ${family} mapping: ${scheme}/${id}`);
      const opacity=paint.resolvedOpacity??source.resolvedOpacity??1;
      return [id,{cssVariable:source.cssVariable,reference,step,color:generated.shades[step],opacity}];
    }))]));
    const rows=[];
    for (const scheme of schemes) for (const parentRole of parentRoles) {
      const parent=mode(definition(parentRole),scheme).resolvedWebValue;
      const ink=mode(definition(foregroundRole),scheme).resolvedWebValue;
      if (!parent || !ink) throw Error('Missing protected parent or primary foreground');
      for (const state of [...states,'open']) {
        const fillRole=`component/button/primary/${family}/background/${state==='open'?'pressed':state}`;
        const fill=assignments[scheme][fillRole].color;
        for (const [category,foreground,background,minimum] of [
          ['active-label',ink,fill,4.5],['essential-fill-contour',fill,parent,3],
        ]) {
          const ratio=contrastRatio(foreground,background);
          rows.push({family,scheme,consumer:'primary Button',state,parentRole,fillRole,foregroundRole,
            category,foreground,background,minimum,ratio,required:true,pass:ratio>=minimum});
        }
      }
    }
    const failed=rows.find(row=>!row.pass&&row.scheme==='dark'&&row.parentRole==='color/surface/raised')??
      rows.find(row=>!row.pass);
    if (failed) return refused('STATUS_CONTRAST_FAILED',{seed:generated.seed,algorithm:generated.algorithm,pair:failed,assignments,rows});
    // This first proof deliberately stops at the necessary primary gate. A changed source
    // that makes it pass must receive a fresh assessment of the remaining consumers.
    return refused('REMAINING_STATUS_COVERAGE_UNVERIFIED',{seed:generated.seed,rows});
  } catch (error) {
    return refused('STATUS_SOURCE_MISMATCH',{message:error.message});
  }
}

// Separate opt-in evidence for the ordinary primary status Button with its offset focus ring.
export function previewSuccessFallback(seed, previous = null) {
  return previewStatusFallback('success', previewSuccessTheme(seed, previous), previous);
}

export function previewDestructiveFallback(seed, previous = null) {
  return previewStatusFallback('destructive', previewDestructiveTheme(seed, previous), previous);
}

function previewStatusFallback(family, strict, previous) {
  const foregroundRole = primaryInkRole(family);
  if (strict.error.code !== 'STATUS_CONTRAST_FAILED') return strict;
  const {assignments: source,rows: strictRows} = strict.error;
  const assignments = {}, rows = [];
  for (const scheme of schemes) {
    const inkMode = mode(definition(scheme === 'dark' ? `color/foreground/on-${family}-strong` : foregroundRole), scheme);
    const inkSource = inkMode.referenceId;
    const ink = inkMode.resolvedWebValue;
    const focusRole = `color/focus/on-${scheme}`;
    const focus = definition(focusRole).resolvedWebValue;
    const fills = states.map(state => {
      const id = `component/button/primary/${family}/background/${state}`;
      const paint = scheme === 'dark' ? source.dark[`color/surface/${family}/strong/${state}`] : source.light[id];
      return [id,{...paint,cssVariable:definition(id).cssVariable}];
    });
    assignments[scheme] = Object.fromEntries([...fills,[foregroundRole,{reference:inkSource,color:ink,opacity:1,
      cssVariable:definition(foregroundRole).cssVariable}]]);
    for (const parentRole of parentRoles) {
      const parent = mode(definition(parentRole),scheme).resolvedWebValue;
      for (const state of [...states,'open']) {
        const fillRole = `component/button/primary/${family}/background/${state === 'open' ? 'pressed' : state}`;
        const fill = assignments[scheme][fillRole].color;
        // The normal Button outline has a gap. Its two immediate neighbors are the parent.
        for (const [category,foreground,background,minimum] of [
          ['active-label',ink,fill,4.5],['essential-fill-contour',fill,parent,3],
          ['focus-inner-gap',focus,parent,3],['focus-outer',focus,parent,3],
        ]) {
          const ratio = contrastRatio(foreground,background);
          rows.push({scheme,parentRole,state,fillRole,category,foreground,background,minimum,ratio,required:true,pass:ratio>=minimum});
        }
      }
    }
  }
  const pair = rows.find(row => !row.pass);
  const evidence = freeze({policy:`hds-status-${family}-button-fallback/1`,applicable:false,seed:strict.error.seed,
    consumer:`primary ${family} Button`,focusGeometry:'ordinary-offset-gap',assignments,rows,
    strict:{pass:false,pair:strict.error.pair,rows:strictRows}});
  return pair
    ? Object.freeze({...evidence,ok:false,error:freeze({code:'STATUS_FALLBACK_CONTRAST_FAILED',pair}),retained:previous})
    : Object.freeze({...evidence,ok:true});
}
