import { generatePalette } from './generate-palette.mjs';
import { referenceColorsById } from './reference-colors.mjs';
import { referenceOpacityById } from './reference-opacity.mjs';
import { semanticSurfaceRolesById } from './semantic-surfaces.mjs';
import { semanticFocusColorRolesById } from './semantic-focus-colors.mjs';
import { compositeColor, contrastRatio } from './validation-helpers.mjs';
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
// Explicit optional family. No canonical palette/seed exists while these slots are off.
const assignments = [
  {
    "id": "color/text/accent-secondary/default",
    "cssVariable": "--color-text-accent-secondary-default",
    "lightDarkSteps": [
      700,
      300
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/text/accent-secondary/hover",
    "cssVariable": "--color-text-accent-secondary-hover",
    "lightDarkSteps": [
      800,
      200
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/icon/accent-secondary/default",
    "cssVariable": "--color-icon-accent-secondary-default",
    "lightDarkSteps": [
      700,
      300
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/icon/accent-secondary/hover",
    "cssVariable": "--color-icon-accent-secondary-hover",
    "lightDarkSteps": [
      800,
      200
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/surface/accent-secondary/strong/default",
    "cssVariable": "--color-surface-accent-secondary-strong-default",
    "lightDarkSteps": [
      600,
      500
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "darkMix": {
      "baseStep": 500,
      "foregroundReference": "color/basic/white",
      "opacityReference": "opacity/4",
      "round": "once-to-opaque-sRGB8"
    },
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/surface/accent-secondary/strong/hover",
    "cssVariable": "--color-surface-accent-secondary-strong-hover",
    "lightDarkSteps": [
      600,
      500
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "darkMix": {
      "baseStep": 500,
      "foregroundReference": "color/basic/white",
      "opacityReference": "opacity/4",
      "round": "once-to-opaque-sRGB8"
    },
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/surface/accent-secondary/strong/pressed",
    "cssVariable": "--color-surface-accent-secondary-strong-pressed",
    "lightDarkSteps": [
      600,
      500
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "darkMix": {
      "baseStep": 500,
      "foregroundReference": "color/basic/white",
      "opacityReference": "opacity/4",
      "round": "once-to-opaque-sRGB8"
    },
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/surface/accent-secondary/subtle/default",
    "cssVariable": "--color-surface-accent-secondary-subtle-default",
    "lightDarkSteps": [
      700,
      300
    ],
    "opacity": 0.08,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/8"
  },
  {
    "id": "color/surface/accent-secondary/subtle/hover",
    "cssVariable": "--color-surface-accent-secondary-subtle-hover",
    "lightDarkSteps": [
      700,
      300
    ],
    "opacity": 0.12,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/12"
  },
  {
    "id": "color/surface/accent-secondary/subtle/pressed",
    "cssVariable": "--color-surface-accent-secondary-subtle-pressed",
    "lightDarkSteps": [
      700,
      300
    ],
    "opacity": 0.16,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/16"
  },
  {
    "id": "color/foreground/on-accent-secondary-strong",
    "cssVariable": "--color-foreground-on-accent-secondary-strong",
    "lightDarkSteps": null,
    "opacity": 1,
    "binding": [
      "color/basic/white",
      "color/neutral/950"
    ],
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/border/accent-secondary/subtle",
    "cssVariable": "--color-border-accent-secondary-subtle",
    "lightDarkSteps": [
      700,
      300
    ],
    "opacity": 0.24,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/24"
  },
  {
    "id": "color/border/accent-secondary/default",
    "cssVariable": "--color-border-accent-secondary-default",
    "lightDarkSteps": [
      700,
      300
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "color/border/accent-secondary/hover",
    "cssVariable": "--color-border-accent-secondary-hover",
    "lightDarkSteps": [
      800,
      200
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "component/button/primary/accent-secondary/background/default",
    "cssVariable": "--button-primary-accent-secondary-background-default",
    "lightDarkSteps": null,
    "opacity": 1,
    "binding": "color/surface/accent-secondary/strong/default",
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "component/button/primary/accent-secondary/background/hover",
    "cssVariable": "--button-primary-accent-secondary-background-hover",
    "lightDarkSteps": null,
    "opacity": 1,
    "binding": "color/surface/accent-secondary/strong/hover",
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "component/button/primary/accent-secondary/background/pressed",
    "cssVariable": "--button-primary-accent-secondary-background-pressed",
    "lightDarkSteps": null,
    "opacity": 1,
    "binding": "color/surface/accent-secondary/strong/pressed",
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "component/button/primary/accent-secondary/foreground",
    "cssVariable": "--button-primary-accent-secondary-foreground",
    "lightDarkSteps": null,
    "opacity": 1,
    "binding": "color/foreground/on-accent-secondary-strong",
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  },
  {
    "id": "component/button/secondary/accent-secondary/border",
    "cssVariable": "--button-secondary-accent-secondary-border",
    "lightDarkSteps": [
      700,
      300
    ],
    "opacity": 1,
    "binding": null,
    "offDeclaration": "initial",
    "opacityReference": "opacity/100"
  }
];
export const secondaryMappingVersion = 'hds73-companion-fixed/2';
export const secondaryRoles = freeze(assignments.map(row => ({
  id: row.id, type: 'color', kind: 'optional-palette-slot', cssVariable: row.cssVariable,
  webValue: 'initial', offValue: 'initial', requiresExplicitSeed: true,
  ...(row.lightDarkSteps ? { paletteSteps: { light: row.lightDarkSteps[0], dark: row.lightDarkSteps[1] } } : {}),
  opacityReferenceId: row.opacityReference,
  ...(typeof row.binding === 'string' ? { semanticId: row.binding } : {}),
  ...(Array.isArray(row.binding) ? { modes: { light: { referenceId: row.binding[0] }, dark: { referenceId: row.binding[1] } } } : {}),
  ...(row.darkMix ? { darkMix: { referenceId: row.darkMix.foregroundReference, opacityReferenceId: row.darkMix.opacityReference, round: 'once-to-opaque-sRGB8' } } : {}),
})));
export const secondarySemanticRoles = freeze(secondaryRoles.filter(r => !r.id.startsWith('component/')));
export const secondaryComponentAliases = freeze(secondaryRoles.filter(r => r.id.startsWith('component/')));
export const secondaryOwnedProperties = freeze(secondaryRoles.map(r => r.cssVariable));
const byId = Object.fromEntries(secondaryRoles.map(r => [r.id, r]));
const parents = ['canvas','base','raised','overlay'].map(p => 'color/surface/' + p);
const hex = channels => '#' + channels.map(n => Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
const alphaCSS = (color, opacity) => opacity === 1 ? color : `rgb(from ${color} r g b / ${opacity})`;
const stateFill = state => state === 'open' ? 'pressed' : state;
/** Pure fixed-map evaluation on declared neutral canonical contexts, never DOM application. */
export function resolveSecondaryPalette(seed) {
  const palette = generatePalette(seed);
  if (!palette.ok) return freeze({ ok: false, error: { code: 'INVALID_SEED', message: 'Secondary requires opaque sRGB HEX6.', generator: palette.error } });
  const schemes = {}, pairs = [];
  for (const scheme of ['light','dark']) {
    const roles = {};
    for (const row of secondaryRoles) {
      let color;
      if (row.paletteSteps) {
        color = palette.shades[row.paletteSteps[scheme]];
        if (scheme === 'dark' && row.darkMix) color = hex(compositeColor(referenceColorsById[row.darkMix.referenceId].webValue, color, referenceOpacityById[row.darkMix.opacityReferenceId].value));
      } else if (row.modes) color = referenceColorsById[row.modes[scheme].referenceId].webValue;
      else color = roles[row.semanticId].color;
      roles[row.id] = { color, opacity: referenceOpacityById[row.opacityReferenceId].value, cssVariable: row.cssVariable, ...(row.paletteSteps ? { step: row.paletteSteps[scheme] } : {}), opacityReferenceId: row.opacityReferenceId, ...(row.semanticId ? { semanticId: row.semanticId } : {}), ...(row.modes ? { referenceId: row.modes[scheme].referenceId } : {}), ...(scheme === 'dark' && row.darkMix ? { mix: row.darkMix } : {}) };
    }
    const layerColors = Object.fromEntries(parents.map(id => [id, semanticSurfaceRolesById[id].modes[scheme].resolvedWebValue]));
    const focusId = scheme === 'light' ? 'color/focus/on-light' : 'color/focus/on-dark';
    const focus = semanticFocusColorRolesById[focusId].resolvedWebValue;
    schemes[scheme] = { roles, parents: layerColors, focus: { id: focusId, color: focus } };
    const paint = (id, parent) => compositeColor(roles[id].color, parent, roles[id].opacity);
    const check = (category, foreground, background, minimum, detail, required = true, classification = 'active') => {
      const ratio = contrastRatio(foreground, background);
      pairs.push({ scheme, ...detail, category, foreground, background, ratio, minimum, required, classification, meetsMinimum: ratio >= minimum, pass: !required || ratio >= minimum });
    };
    for (const parentId of parents) {
      const parent = layerColors[parentId];
      for (const state of ['default','hover']) for (const kind of ['text','icon']) {
        const id = `color/${kind}/accent-secondary/${state}`;
        check('semantic-' + kind, paint(id,parent),parent,kind === 'text' ? 4.5 : 3,{ parentId,state,foregroundId:id });
      }
      for (const variant of ['primary','secondary','soft','ghost']) for (const state of ['default','hover','pressed','open']) {
        const fillId = variant === 'primary' ? `component/button/primary/accent-secondary/background/${stateFill(state)}` : (variant === 'soft' || state !== 'default') ? `color/surface/accent-secondary/subtle/${stateFill(state)}` : null;
        const fill = fillId ? paint(fillId,parent) : parent;
        const foregroundId = variant === 'primary' ? 'component/button/primary/accent-secondary/foreground' : `color/text/accent-secondary/${state === 'default' ? 'default' : 'hover'}`;
        const foreground = paint(foregroundId,fill), detail = { parentId,variant,state,fillId,foregroundId };
        check('button-text',foreground,fill,4.5,detail);
        check('text-bearing-icon-spinner',foreground,fill,4.5,detail);
        check('essential-icon',foreground,fill,3,detail);
        check('mandatory-focus-fill',focus,fill,3,{ ...detail,foregroundId:focusId });
        check('mandatory-focus-outer',focus,parent,3,{ ...detail,foregroundId:focusId });
        if (variant === 'primary') check('sole-essential-strong-fill',fill,parent,3,detail);
        if (variant === 'secondary') {
          const borderId = 'component/button/secondary/accent-secondary/border', edge = paint(borderId,fill);
          check('sole-essential-border-inner',edge,fill,3,{ ...detail,borderId });
          check('sole-essential-border-outer',edge,parent,3,{ ...detail,borderId });
        }
        if (state === 'default') check('loading-content',foreground,fill,4.5,{ ...detail,state:'loading' },true,'nonactivating-currentColor');
      }
      for (const state of ['default','hover','pressed']) {
        const fillId = `color/surface/accent-secondary/subtle/${state}`,fill = paint(fillId,parent);
        for (const borderState of ['subtle','default','hover']) {
          const borderId = `color/border/accent-secondary/${borderState}`,border = paint(borderId,fill),required = borderState !== 'subtle';
          check('semantic-border-inner',border,fill,3,{ parentId,state,borderId,fillId },required,required ? 'essential' : 'decorative-only-not-sole-cue');
          check('semantic-border-outer',border,parent,3,{ parentId,state,borderId,fillId },required,required ? 'essential' : 'decorative-only-not-sole-cue');
        }
      }
    }
  }
  const failures = pairs.filter(p => p.required && !p.pass);
  const report = { inputSeed: palette.inputSeed, seed: palette.seed, anchorStep: palette.anchorStep, algorithm: palette.algorithm, template: palette.template, gamutReducedSteps: palette.gamutReducedSteps, changedTemplateShades: palette.changedShades, mapping: secondaryMappingVersion, scope: { preset:'neutral', schemes:['light','dark'], parents, context:'source-declared canonical parents/focus only; caller owns actual context verification', application:'none; app-owned styles', decorativeBorder:'not a sole essential cue' }, palette: palette.shades, schemes, validation: { pairs, required:pairs.filter(p=>p.required).length, failures:failures.length, diagnostics:pairs.filter(p=>!p.required).length } };
  if (failures.length) return freeze({ ok:false,report,error:{ code:'COMPANION_CONTRAST_FAILED',message:'Fixed companion map rejected; no shade/alpha/foreground solving.',pairs:failures } });
  const styles = Object.fromEntries(secondaryRoles.map(row => {
    if (row.semanticId) return [row.cssVariable, `var(${byId[row.semanticId].cssVariable})`];
    const light = schemes.light.roles[row.id],dark = schemes.dark.roles[row.id],a = alphaCSS(light.color,light.opacity),b = alphaCSS(dark.color,dark.opacity);
    return [row.cssVariable,a === b ? a : `light-dark(${a}, ${b})`];
  }));
  return freeze({ ok:true,styles,report });
}
