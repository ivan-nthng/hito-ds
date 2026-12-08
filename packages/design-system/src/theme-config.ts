import { createSecondaryController, checkSecondaryEligibility, type SecondaryApplyError } from './theme-secondary-controller';
import type { SecondaryThemeReport } from './theme-secondary';
import { createPrimaryController, type PrimaryReport, type PrimaryError } from './theme-primary';
import { createGeometryController, createGeometryPreset, type GeometryController, type GeometrySettings } from './theme-geometry';
import { createFontController, type FontController, type FontCoverage, type FontRequest, type FontSelection, type FontSlot, type FontSnapshot } from './theme-fonts';
import { createStaticFillController, fillStrengths, staticFillRecipes, type FillRegistration, type FillSelection, type FillSnapshot } from './theme-fills';
import { semanticFontFamilies } from '../tokens/semantic-font-families.mjs';
import { referenceFontWeights } from '../tokens/reference-font-weights.mjs';
import { themeAxes, themePresets } from '../tokens/themes.mjs';
import { previewPrimaryCloserToSeed } from '../tokens/primary-closer-to-seed.mjs';
import { createStatusParticipant, statusFamilies, supportsStatusSeed, type StatusReports, type StatusSettings } from './theme-status';
import { createSharedTintParticipant, type SharedTintReport, type SurfaceTintSetting } from './theme-tint';
export type ThemeFontSetting = Readonly<{ family: string; coverage: FontCoverage; requires?: Partial<FontCoverage>; source?: Readonly<{ kind: 'registered' | 'google-css' | 'adobe-project' | 'woff2'; url?: string }> }>;
export type ThemeSecondarySetting = Readonly<{ enabled: boolean; seed: string | null }>;
export type ThemeConfig = Readonly<{ version?: 1; preset?: 'neutral' | 'inherited'; scheme?: 'light' | 'dark' | 'system'; colors?: Readonly<{ primary?: string; primaryMode?: 'closer-to-seed'; secondary?: ThemeSecondarySetting; statuses?: StatusSettings; surfaceTint?: SurfaceTintSetting }>; geometry?: Partial<GeometrySettings>; fonts?: Readonly<Partial<Record<FontSlot, ThemeFontSetting>>>; fills?: Readonly<Record<string, FillSelection>> }>;
export type ResolvedThemeConfig = Readonly<{ version: 1; preset: 'neutral' | 'inherited'; scheme: 'light' | 'dark' | 'system'; colors: Readonly<{ primary?: string; primaryMode?: 'closer-to-seed'; secondary: ThemeSecondarySetting; statuses?: StatusSettings; surfaceTint?: SurfaceTintSetting }>; geometry: GeometrySettings; fonts: Readonly<Partial<Record<FontSlot, ThemeFontSetting>>>; fills: Readonly<Record<string, FillSelection>> }>;
export type ThemeConfigResolution = Readonly<{ ok: true; config: ResolvedThemeConfig }> | Readonly<{ ok: false; code: 'invalid' | 'unsupported'; reason: string }>;
export type ThemeSettingState<T = unknown> = Readonly<{ status: 'baseline' | 'applied' | 'default' | 'pending' | 'fallback' | 'unsupported' | 'error' | 'cancelled'; requested?: T; applied?: T; reason?: string }>;
export type ThemeConfigSnapshot = Readonly<{ active: boolean; requested?: ResolvedThemeConfig; preset: ThemeSettingState; scheme: ThemeSettingState; radius: ThemeSettingState; density: ThemeSettingState; primary: ThemeSettingState; primaryReport?: PrimaryReport; primaryModeReport?: ReturnType<typeof previewPrimaryCloserToSeed>; primaryError?: PrimaryError; secondary: ThemeSettingState<ThemeSecondarySetting>; secondaryReport?: SecondaryThemeReport; secondaryError?: SecondaryApplyError; statusReports?: StatusReports; surfaceTintReport?: SharedTintReport; fonts: Readonly<Record<FontSlot, ThemeSettingState>>; fills: Readonly<Record<string, ThemeSettingState>> }>;
export type ThemeConfigApplyResult = Readonly<{ ok: boolean; accepted: boolean; cancelled: boolean; snapshot: ThemeConfigSnapshot; code?: string; reason?: string; outcomes?: Readonly<Record<string, ThemeSettingState>> }>;
export type ThemeConfigBindings = Readonly<{ fontReady?: Readonly<Partial<Record<FontSlot, FontRequest['ready']>>>; fillTargets?: Readonly<Record<string, FillRegistration>> }>;
export type ThemeConfigOptions = Readonly<{ onChange?: (snapshot: ThemeConfigSnapshot) => void; fontTimeoutMs?: number }>;
export type ThemeResetAxis = 'all' | 'preset' | 'scheme' | 'radius' | 'density' | 'fonts' | 'fills' | 'primary' | 'secondary' | 'statusSuccess' | 'statusDestructive' | 'surfaceTint';
const fontSlots: readonly FontSlot[] = ['base', 'display', 'mono'];
function object(value: unknown, keys?: readonly string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Reflect.ownKeys(value).some(k => typeof k !== 'string' || (keys && !keys.includes(k)))) throw new TypeError('Expected a plain object with known settings.');
}
function serializable(value: unknown, seen = new Set<unknown>()): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return;
  if (typeof value !== 'object' || seen.has(value)) throw new TypeError('Theme config must contain finite JSON values, without functions, undefined or cycles.');
  seen.add(value); if (!Array.isArray(value)) object(value); else if (Object.keys(value).length !== value.length) throw new TypeError('Config arrays must be dense JSON arrays.');
  for (const key of Reflect.ownKeys(value)) { if (Array.isArray(value) && key === 'length') continue; if (typeof key !== 'string' || !Object.hasOwn(Object.getOwnPropertyDescriptor(value, key)!, 'value')) throw new TypeError('Config accessors/symbols are unsupported.'); serializable((value as Record<string, unknown>)[key], seen); }
  seen.delete(value);
}
function freeze<T>(value: T): T { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
/** Preset family names, not a claim that the application loaded these faces. */
export function getThemeFontDefaults(preset: 'neutral' | 'inherited' = 'neutral'): Readonly<Record<FontSlot, string>> {
  if (!Object.hasOwn(themePresets, preset)) throw new TypeError('Unknown preset.');
  const family = (slot: FontSlot) => semanticFontFamilies.find(f => f.id === `font/family/${slot}`)!.preferredFamily;
  return Object.freeze({ base: family('base'), display: family(preset === 'neutral' ? 'base' : 'display'), mono: family('mono') });
}
/** Pure version1 JSON configuration. Runtime callbacks and DOM registration are separate. */
export function resolveThemeConfig(input: unknown = {}): ThemeConfigResolution {
  try {
    serializable(input); object(input);
    const primaryColors: {primary?: string; primaryMode?: 'closer-to-seed'; secondary: ThemeSecondarySetting; statuses?: StatusSettings; surfaceTint?: SurfaceTintSetting} = { secondary: { enabled: false, seed: null } };
    if (input.colors !== undefined) {
      object(input.colors);
      if (Object.keys(input.colors).some(k => !['primary', 'primaryMode', 'secondary', 'statuses', 'surfaceTint'].includes(k))) return { ok: false, code: 'unsupported', reason: 'Unknown color overrides are unsupported.' };
      const seed = input.colors.primary;
      if (seed !== undefined) { if (typeof seed !== 'string' || !/^#[0-9a-f]{6}$/i.test(seed.trim())) throw new TypeError('Primary requires opaque sRGB HEX6.'); primaryColors.primary = seed; }
      if (input.colors.primaryMode !== undefined) {
        if (input.colors.primaryMode !== 'closer-to-seed' || seed === undefined) return { ok:false, code:'unsupported', reason:'Closer-to-seed requires its explicit mode and primary seed.' };
        primaryColors.primaryMode = 'closer-to-seed';
      }
      if (input.colors.statuses !== undefined) {
        const raw = input.colors.statuses;
        object(raw);
        if (Object.keys(raw).some(key => !statusFamilies.some(family => family === key))) {
          return { ok: false, code: 'unsupported', reason: 'Unknown status family.' };
        }
        const statuses: Partial<Record<typeof statusFamilies[number], string>> = {};
        for (const family of statusFamilies) {
          const value = raw[family];
          if (value === undefined) continue;
          if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.trim())) throw new TypeError('Status requires opaque sRGB HEX6.');
          const seed = value.trim().toUpperCase();
          if (!supportsStatusSeed(family, seed)) return { ok: false, code: 'unsupported', reason: 'Status seed has no verified Button recipe.' };
          statuses[family] = seed;
        }
        if (Object.keys(statuses).length) primaryColors.statuses = statuses;
      }
      if (input.colors.secondary !== undefined) {
        const secondary = input.colors.secondary; object(secondary, ['enabled', 'seed']);
        if (typeof secondary.enabled !== 'boolean' || !(secondary.seed === null || typeof secondary.seed === 'string')) throw new TypeError('Secondary requires enabled boolean and seed string or null.');
        if (secondary.enabled && (typeof secondary.seed !== 'string' || !/^#[0-9a-f]{6}$/i.test(secondary.seed.trim()))) throw new TypeError('Enabled secondary requires opaque sRGB HEX6.');
        primaryColors.secondary = { enabled: secondary.enabled, seed: secondary.seed };
      }
    }
    if (input.colors && (input.colors as Record<string, unknown>).surfaceTint !== undefined) {
      const raw = (input.colors as Record<string, unknown>).surfaceTint;
      object(raw);
      if (raw.enabled === false && Object.keys(raw).length === 1) {
        primaryColors.surfaceTint = { enabled: false };
      } else if (raw.source === 'independent' && Object.keys(raw).length === 2 && typeof raw.seed === 'string' &&
          /^#[0-9a-f]{6}$/i.test(raw.seed.trim())) {
        const seed = raw.seed.trim().toUpperCase();
        if (seed !== '#2563EB') return { ok: false, code: 'unsupported', reason: 'Independent surface tint seed is unsupported.' };
        primaryColors.surfaceTint = { source: 'independent', seed };
      } else if (raw.source === 'secondary' && Object.keys(raw).length === 1) {
        const seed = primaryColors.secondary.seed?.trim().toUpperCase();
        if (seed !== '#FACC15') return { ok: false, code: 'unsupported', reason: 'Linked surface tint requires the configured #FACC15 secondary seed.' };
        primaryColors.secondary = { ...primaryColors.secondary, seed };
        primaryColors.surfaceTint = { source: 'secondary' };
      } else {
        return { ok: false, code: 'unsupported', reason: 'Unsupported surface tint request or inline linked seed.' };
      }
    }
    object(input, ['version', 'preset', 'scheme', 'geometry', 'fonts', 'fills', 'colors']);
    if (input.version !== undefined && input.version !== 1) return { ok: false, code: 'unsupported', reason: 'Only theme config version1 is supported.' };
    const preset = input.preset === undefined ? 'neutral' : input.preset, scheme = input.scheme === undefined ? 'system' : input.scheme;
    if (typeof preset !== 'string' || !Object.hasOwn(themePresets, preset) || typeof scheme !== 'string' || !themeAxes.colorScheme.includes(scheme)) throw new TypeError('Unknown theme preset or scheme.');
    if (input.geometry !== undefined) object(input.geometry, ['radius', 'density']);
    const geometry = createGeometryPreset((input.geometry ?? {}) as Partial<GeometrySettings>).settings;
    const fonts: Partial<Record<FontSlot, ThemeFontSetting>> = {}, fills: Record<string, FillSelection> = Object.create(null);
    if (input.fonts !== undefined) {
      object(input.fonts, fontSlots);
      for (const slot of fontSlots) {
        const raw = input.fonts[slot]; if (raw === undefined) continue;
        object(raw, ['family', 'coverage', 'requires', 'source']);
        if (typeof raw.family !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,99}$/u.test(raw.family) || raw.family.trim() !== raw.family) throw new TypeError('Font family must name one family, separately from its source URL.');
        const coverage = (value: unknown, partial = false) => {
          object(value, ['weights', 'scripts', 'tabularNumerals']);
          const weights = value.weights, scripts = value.scripts;
          if ((!partial || weights !== undefined) && (!Array.isArray(weights) || !weights.length || new Set(weights).size !== weights.length || weights.some(w => !referenceFontWeights.some(f => f.value === w)))) throw new TypeError('Unsupported declared font weights.');
          if ((!partial || scripts !== undefined) && (!Array.isArray(scripts) || !scripts.length || new Set(scripts).size !== scripts.length || scripts.some(s => typeof s !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(s)))) throw new TypeError('Explicit font script coverage required.');
          if (value.tabularNumerals !== undefined && typeof value.tabularNumerals !== 'boolean') throw new TypeError('Invalid tabular coverage.');
        };
        coverage(raw.coverage); if (raw.requires !== undefined) coverage(raw.requires, true);
        if (raw.source !== undefined) { object(raw.source, ['kind', 'url']); if (!['registered', 'google-css', 'adobe-project', 'woff2'].includes(raw.source.kind as string) || (raw.source.url !== undefined && (typeof raw.source.url !== 'string' || !raw.source.url.trim()))) throw new TypeError('Invalid font-source metadata.'); }
        fonts[slot] = JSON.parse(JSON.stringify(raw)) as ThemeFontSetting;
      }
    }
    if (input.fills !== undefined) {
      object(input.fills);
      for (const [id, raw] of Object.entries(input.fills)) {
        if (!/^[a-z][a-z0-9-]{0,47}$/.test(id)) throw new TypeError('Invalid registered fill ID.');
        object(raw, ['recipe', 'strength']);
        if (typeof raw.recipe !== 'string' || !Object.hasOwn(staticFillRecipes, raw.recipe) || (raw.strength !== undefined && !fillStrengths.includes(raw.strength as never)) || (raw.recipe === 'none' && raw.strength !== undefined)) throw new TypeError('Unknown recipe or unsupported fill strength.');
        fills[id] = raw.recipe === 'none' ? { recipe: 'none' } : { recipe: raw.recipe, strength: raw.strength ?? 'opacity/8' } as FillSelection;
      }
    }
    return { ok: true, config: freeze({ version: 1, preset, scheme, geometry, fonts, fills, colors: primaryColors }) as ResolvedThemeConfig };
  } catch (e) { return { ok: false, code: 'invalid', reason: e instanceof Error ? e.message : 'Invalid theme config.' }; }
}
const owners = new WeakSet<HTMLElement>();
const closerStates = ['default', 'hover', 'pressed', 'foreground'];
const closerProperties = closerStates.map(state => '--hito-closer-button-' + state);
const closerAliases = closerStates.map(state => '--button-primary-accent-' + (state === 'foreground' ? state : 'background-' + state));
const radiusProperties = ['--radius-scale', '--pilot-concentric-radius', '--pilot-separated-radius'];
const baseline = <T = unknown>(): ThemeSettingState<T> => Object.freeze({ status: 'baseline' });
/** One document root owner. Existing adapters retain their original scope and validation. */
export function createThemeConfigController(root: HTMLElement, bindings: ThemeConfigBindings = {}, options: ThemeConfigOptions = {}) {
  if (root !== root?.ownerDocument?.documentElement || root.localName !== 'html') throw new TypeError('Shared config requires documentElement.');
  if (owners.has(root)) throw new Error('Shared theme root already owned; dispose first.');
  if (options.onChange !== undefined && typeof options.onChange !== 'function') throw new TypeError('Invalid theme observer.');
  if (options.fontTimeoutMs !== undefined && (!Number.isFinite(options.fontTimeoutMs) || options.fontTimeoutMs <= 0)) throw new TypeError('Invalid font timeout.');
  const fontReady = Object.freeze({ ...bindings.fontReady }), targets = Object.freeze(Object.fromEntries(Object.entries(bindings.fillTargets ?? {}).map(([id, r]) => {
    if (!/^[a-z][a-z0-9-]{0,47}$/.test(id) || r.target === root || !root.contains(r.target) || r.target.ownerDocument !== root.ownerDocument) throw new TypeError('Fill bindings require local registered static descendants.');
    return [id, Object.freeze({ ...r, adjacent: Object.freeze([...r.adjacent]) })];
  })));
  if (Reflect.ownKeys(fontReady).some(k => !fontSlots.includes(k as FontSlot) || typeof fontReady[k as FontSlot] !== 'function')) throw new TypeError('Font bindings require slot readiness functions.');
  const attributes = ['data-hito-theme', 'data-hito-color-scheme', 'data-hito-layout-density'] as const;
  const originalAttributes = attributes.map(name => [name, root.getAttribute(name)] as const);
  const captureRadius = () => radiusProperties.map(name => [name, root.style.getPropertyValue(name), root.style.getPropertyPriority(name)] as const);
  const captureCloser = () => closerProperties.map(name => [name, root.style.getPropertyValue(name), root.style.getPropertyPriority(name)] as const);
  const originalCloser = captureCloser();
  const restoreCloser = (rows = originalCloser) => {
    for (const [name,value,priority] of rows) {
      if (value) root.style.setProperty(name,value,priority);
      else root.style.removeProperty(name);
    }
  };
  const originalRadius = captureRadius();
  const restoreRadius = (values: ReturnType<typeof captureRadius>) => { for (const [name, value, priority] of values) if (value) root.style.setProperty(name, value, priority); else root.style.removeProperty(name); };
  const restoreAttribute = (name: typeof attributes[number]) => { const value = originalAttributes.find(row => row[0] === name)![1]; if (value === null) root.removeAttribute(name); else root.setAttribute(name, value); };
  let secondary: ReturnType<typeof createSecondaryController> | undefined;
  let primary: ReturnType<typeof createPrimaryController> | undefined;
  let geometry: GeometryController | undefined, fonts: FontController | undefined, disposed = false, version = 0;
  const fills = new Map<string, ReturnType<typeof createStaticFillController>>();
  let awaitingFonts = new Set<string>();
  let snapshot: ThemeConfigSnapshot = Object.freeze({ active: true, preset: baseline(), scheme: baseline(), radius: baseline(), density: baseline(), primary: baseline(), secondary: baseline<ThemeSecondarySetting>(), fonts: Object.freeze({ base: baseline(), display: baseline(), mono: baseline() }), fills: Object.freeze({}) });
  type Collector = { states: Record<string, ThemeSettingState>; cancelled: Set<string> };
  let collector: Collector | undefined;
  const cancelPending = (axis: ThemeResetAxis = 'all') => { if (!collector) return; for (const [id, value] of Object.entries(collector.states)) if (value.status === 'pending' && (axis === 'all' || id === axis || id.startsWith(axis + '.'))) { collector.cancelled.add(id); collector.states[id] = Object.freeze({ ...value, status: 'cancelled', applied: undefined, reason: 'Superseded or reset before completion.' }); } };
  const publish = (patch: Partial<ThemeConfigSnapshot>) => { snapshot = Object.freeze({ ...snapshot, ...patch }); if (collector) { const rows: Record<string, ThemeSettingState> = { preset: snapshot.preset, scheme: snapshot.scheme, radius: snapshot.radius, density: snapshot.density, primary: snapshot.primary, secondary: snapshot.secondary }; for (const [slot, value] of Object.entries(snapshot.fonts)) rows[`fonts.${slot}`] = value; for (const [id, value] of Object.entries(snapshot.fills)) rows[`fills.${id}`] = value; for (const [id, value] of Object.entries(rows)) if (!collector.cancelled.has(id)) collector.states[id] = value; } const value = snapshot; if (options.onChange) queueMicrotask(() => { if (!disposed && snapshot === value) options.onChange?.(value); }); return snapshot; };
  const statuses = createStatusParticipant(root, reports => publish({ statusReports: reports }));
  const tint = createSharedTintParticipant(root, report => publish({ surfaceTintReport: report }));
  const setting = <T>(requested: T, applied: T): ThemeSettingState<T> => Object.freeze({ status: 'applied', requested, applied });
  const fontChanged = (state: FontSnapshot) => {
    const rows = { ...snapshot.fonts };
    for (const slot of fontSlots) {
      const requested = snapshot.requested?.fonts[slot], value = state.slots[slot];
      rows[slot] = Object.freeze(requested && !fontReady[slot] ? { status: 'unsupported', requested, reason: 'Application readiness binding missing; preset fallback retained.' } : { status: value.status === 'ready' ? 'applied' : value.status === 'loading' ? 'pending' : value.status, ...(requested ? { requested } : {}), ...(value.status === 'ready' ? { applied: requested } : {}), ...(value.reason ? { reason: value.reason } : {}) });
    }
    publish({ fonts: Object.freeze(rows) });
  };
  const fillChanged = (id: string, state: FillSnapshot) => { publish({ fills: Object.freeze({ ...snapshot.fills, [id]: Object.freeze({ status: state.status === 'disposed' ? 'baseline' : awaitingFonts.has(id) && state.status === 'fallback' ? 'pending' : state.status, requested: snapshot.requested?.fills[id], ...(state.applied ? { applied: state.applied } : {}), ...(state.reason ? { reason: state.reason } : {}) }) }) }); };
  owners.add(root);
  const controller = {
    get snapshot() { return snapshot; },
    async apply(input: unknown = {}): Promise<ThemeConfigApplyResult> {
      if (disposed) return { ok: false, accepted: false, cancelled: false, code: 'disposed', reason: 'Shared theme controller disposed.', snapshot };
      const parsed = resolveThemeConfig(input); if (!parsed.ok) return { ...parsed, accepted: false, cancelled: false, snapshot };
      if (parsed.config.colors.secondary.enabled) {
        const error = checkSecondaryEligibility(root, parsed.config.preset, secondary);
        if (error) return { ok: false, accepted: false, cancelled: false, code: 'unsupported', reason: error.message, snapshot };
      }
      const unsupported = (reason: string): ThemeConfigApplyResult => ({ok:false,accepted:false,cancelled:false,code:'unsupported',reason,snapshot});
      const { colors: requestedColors, preset: requestedPreset, scheme: requestedScheme } = parsed.config;
      const tintSetting = requestedColors.surfaceTint;
      const tintRequested = !!tintSetting && !('enabled' in tintSetting);
      if ((tintRequested && (requestedPreset !== 'neutral' || requestedScheme === 'system' || secondary?.report ||
          requestedColors.secondary.enabled || requestedColors.statuses || requestedColors.primaryMode ||
          (requestedColors.primary !== undefined && requestedColors.primary.trim().toUpperCase() !== '#2563EB'))) ||
          (requestedColors.statuses && tint.report?.status === 'applied')) {
        return unsupported('Surface tint is limited to the verified neutral BLUE context without companion, closer mode or statuses.');
      }
      let statusStage: ReturnType<typeof statuses.stage>;
      try {
        const {colors, preset, scheme} = parsed.config;
        statusStage = statuses.stage(colors.statuses ?? {}, preset, scheme);
      } catch (error) {
        return unsupported(error instanceof Error ? error.message : 'Status context refused.');
      }
      let tintStage: ReturnType<typeof tint.stage>;
      try {
        tintStage = tint.stage(tintRequested ? { setting: tintSetting!, secondarySeed: requestedColors.secondary.seed,
          scheme: requestedScheme as 'light' | 'dark' } : undefined, requestedPreset, requestedScheme);
      } catch (error) {
        statusStage.rollback();
        return unsupported(error instanceof Error ? error.message : 'Surface tint context refused.');
      }
      const refuseStaged = (reason: string) => {
        tintStage.rollback();
        statusStage.rollback();
        return unsupported(reason);
      };
      let closer: ReturnType<typeof previewPrimaryCloserToSeed> | undefined;
      let stagedPrimary: ReturnType<ReturnType<typeof createPrimaryController>['apply']> | undefined;
      if (parsed.config.colors.primaryMode === 'closer-to-seed') {
        const config = parsed.config;
        const view = root.ownerDocument.defaultView;
        if (config.preset !== 'neutral' || config.colors.secondary.enabled || !view?.CSS?.supports('color','light-dark(white, black)') ||
          originalCloser.some(([,value]) => value) ||
          ['surface-canvas','surface-base','surface-raised','surface-overlay','text-secondary','text-muted','input-rest-border']
            .some(name => view.getComputedStyle(root).getPropertyValue('--hito-tint-'+name).trim())) {
          return refuseStaged('Closer-to-seed requires a supported neutral primary context.');
        }
        closer = previewPrimaryCloserToSeed(config.colors.primary!.trim(),{cue:'visible-label',focusGeometry:'verified-offset-gap'});
        if (!closer.ok) return refuseStaged(closer.error?.code ?? 'Closer-to-seed preview refused.');
        const previousCloser = captureCloser();
        const previousAttrs = attributes.slice(0,2).map(name => [name,root.getAttribute(name)] as const);
        const previousPrimary = primary;
        try {
          const paints = closer.assignments as Record<'light'|'dark',Record<string,{cssVariable:string;color:string}>>;
          const values = closerAliases.map(alias => {
            const value = (scheme: 'light'|'dark') => Object.values(paints[scheme]).find(row => row.cssVariable === alias)!.color;
            return `light-dark(${value('light')}, ${value('dark')})`;
          });
          for (const [i,name] of closerProperties.entries()) root.style.setProperty(name,values[i]);
          if (closerProperties.some((name,i) => view.getComputedStyle(root).getPropertyValue(name).trim() !== values[i])) {
            throw new Error('A closer-to-seed binding is blocked.');
          }
          root.setAttribute('data-hito-theme',config.preset);
          if (config.scheme === 'system') root.removeAttribute('data-hito-color-scheme');
          else root.setAttribute('data-hito-color-scheme',config.scheme);
          primary ??= createPrimaryController(root);
          stagedPrimary = primary.apply(config.colors.primary!);
          if (!stagedPrimary.ok) throw new Error(stagedPrimary.error?.message ?? 'Standard primary context refused.');
        } catch (error) {
          restoreCloser(previousCloser);
          for (const [name,value] of previousAttrs) {
            if (value === null) root.removeAttribute(name);
            else root.setAttribute(name,value);
          }
          if (!previousPrimary) { primary?.dispose(); primary = undefined; }
          return refuseStaged(error instanceof Error ? error.message : 'Closer-to-seed context refused.');
        }
      } else if (snapshot.primaryModeReport) restoreCloser();
      cancelPending(); const own: Collector = { states: {}, cancelled: new Set() }; collector = own;
      const config = parsed.config, request = ++version;
      // Cancel obsolete pending fill work immediately; validated fills may remain until their context changes.
      for (const [id, controller] of fills) if (!config.fills[id] || controller.snapshot.status === 'pending') { controller.dispose(); fills.delete(id); }
      awaitingFonts = new Set(Object.entries(config.fills).filter(([, value]) => value.recipe !== 'none').map(([id]) => id));
      const statusReports = statusStage.commit();
      const surfaceTintReport = tintStage.commit();
      publish({ requested: config, primaryModeReport: closer, statusReports: Object.keys(statusReports).length ? statusReports : undefined, surfaceTintReport });
      for (const [id, selected] of Object.entries(config.fills)) if (selected.recipe !== 'none') publish({ fills: Object.freeze({ ...snapshot.fills, [id]: Object.freeze({ ...snapshot.fills[id], status: 'pending' as const, requested: selected, reason: 'Waiting for font outcomes before measuring fill bounds.' }) }) });
      const finish = (): ThemeConfigApplyResult => { const cancelled = disposed || request !== version; if (cancelled) for (const [id, state] of Object.entries(own.states)) if (state.status === 'pending') own.states[id] = Object.freeze({ ...state, status: 'cancelled', applied: undefined, reason: 'Request superseded or reset before completion.' }); return { ok: !cancelled && !Object.values(own.states).some(value => ['fallback', 'unsupported', 'error', 'pending', 'cancelled'].includes(value.status)), accepted: true, cancelled, snapshot, outcomes: Object.freeze({ ...own.states }) }; };
      if (!config.colors.secondary.enabled) {
        secondary?.dispose(); secondary = undefined;
        publish({ secondary: setting(config.colors.secondary, { enabled: false, seed: null }), secondaryReport: undefined, secondaryError: undefined });
      }
      root.setAttribute('data-hito-theme', config.preset); if (config.scheme === 'system') root.removeAttribute('data-hito-color-scheme'); else root.setAttribute('data-hito-color-scheme', config.scheme);
      publish({ preset: setting(config.preset, config.preset), scheme: setting(config.scheme, config.scheme) });
      if (config.colors.primary !== undefined) {
        try {
          primary ??= createPrimaryController(root); const result = stagedPrimary ?? primary.apply(config.colors.primary), state = result.snapshot;
          publish({ primary: Object.freeze({ status: result.ok ? 'applied' : state.status === 'unsupported' ? 'unsupported' : 'error', requested: config.colors.primary, ...(state.applied ? { applied: state.applied.seed } : {}), ...(result.error ? { reason: result.error.message } : {}) }), primaryReport: state.applied, primaryError: result.error });
        } catch (e) { publish({ primary: Object.freeze({ ...snapshot.primary, status: 'error', requested: config.colors.primary, reason: e instanceof Error ? e.message : String(e) }) }); }
      } else { primary?.dispose(); primary = undefined; publish({ primary: baseline(), primaryReport: undefined, primaryError: undefined }); }
      if (config.colors.secondary.enabled) {
        secondary ??= createSecondaryController(root);
        const result = secondary.apply(config.colors.secondary.seed!);
        publish({ secondary: Object.freeze({ status: result.ok ? 'applied' : result.error?.code === 'UNSUPPORTED_CONTEXT' ? 'unsupported' : 'error', requested: config.colors.secondary, ...(result.report ? { applied: { enabled: true, seed: result.report.seed } } : {}), ...(result.error ? { reason: result.error.message } : {}) }), secondaryReport: result.report, secondaryError: result.error });
      }
      statuses.revalidate();
      tint.revalidate();
      for (const controller of fills.values()) controller.refresh();
      try { geometry ??= createGeometryController(root); const result = geometry.apply(config.geometry); if (!result.ok) throw new Error(result.error); publish({ radius: setting(config.geometry.radius, result.settings.radius), density: setting(config.geometry.density, result.settings.density) }); }
      catch (e) { const reason = String(e instanceof Error ? e.message : e); publish({ radius: Object.freeze({ ...snapshot.radius, requested: config.geometry.radius, status: 'error', reason }), density: Object.freeze({ ...snapshot.density, requested: config.geometry.density, status: 'error', reason }) }); }
      const jobs: Promise<unknown>[] = [];
      try {
        fonts ??= createFontController(root, { timeoutMs: options.fontTimeoutMs, onChange: fontChanged });
        const selections: Partial<Record<FontSlot, FontRequest>> = {};
        for (const slot of fontSlots) if (config.fonts[slot] && fontReady[slot]) { const { family, coverage, requires } = config.fonts[slot]!; selections[slot] = { family, coverage, ready: fontReady[slot]!, ...(requires ? { requires } : {}) }; }
        jobs.push(fonts.select(selections as FontSelection).then(result => { if (request !== version || disposed) return; if (result.ok) fontChanged(result.snapshot); else publish({ fonts: Object.freeze(Object.fromEntries(fontSlots.map(slot => [slot, Object.freeze({ status: 'error', requested: config.fonts[slot], reason: result.error })])) as Record<FontSlot, ThemeSettingState> ) }); }));
        fontChanged(fonts.snapshot);
      } catch (e) { publish({ fonts: Object.freeze(Object.fromEntries(fontSlots.map(slot => [slot, Object.freeze({ status: 'error', requested: config.fonts[slot], reason: String(e instanceof Error ? e.message : e) })])) as Record<FontSlot, ThemeSettingState>) }); }
      // Fill validation uses settled font outcomes; slots still resolve and report independently.
      await Promise.all(jobs); jobs.length = 0;
      if (disposed || request !== version) return finish();
      awaitingFonts.clear();
      for (const [id, controller] of fills) if (!config.fills[id]) { controller.dispose(); fills.delete(id); fillChanged(id, { status: 'baseline' }); }
      for (const id of Object.keys(snapshot.fills)) if (!config.fills[id] && !fills.has(id)) fillChanged(id, { status: 'baseline' });
      for (const [id, selection] of Object.entries(config.fills)) {
        if (!Object.hasOwn(targets, id)) { publish({ fills: Object.freeze({ ...snapshot.fills, [id]: Object.freeze({ status: 'unsupported', requested: selection, reason: 'Registered static fill target binding missing.' }) }) }); continue; }
        if (selection.recipe === 'none') { fills.get(id)?.dispose(); fills.delete(id); fillChanged(id, { status: 'baseline' }); continue; }
        try {
          let controller = fills.get(id); if (!controller) { controller = createStaticFillController(targets[id], { onChange: state => fillChanged(id, state) }); fills.set(id, controller); }
          jobs.push(controller.apply(selection).then(result => { if (request !== version || disposed) return; fillChanged(id, result.snapshot); if (!result.ok && !result.cancelled) publish({ fills: Object.freeze({ ...snapshot.fills, [id]: Object.freeze({ ...snapshot.fills[id], status: (result.code === 'unsupported' ? 'unsupported' : 'error') as ThemeSettingState['status'], reason: result.reason }) }) }); }));
        } catch (e) { publish({ fills: Object.freeze({ ...snapshot.fills, [id]: Object.freeze({ status: 'error', requested: selection, reason: String(e instanceof Error ? e.message : e) }) }) }); }
      }
      await Promise.all(jobs);
      return finish();
    },
    reset(axis: ThemeResetAxis = 'all') {
      if (disposed) return snapshot;
      if (!['all', 'preset', 'scheme', 'radius', 'density', 'fonts', 'fills', 'primary', 'secondary', 'statusSuccess', 'statusDestructive', 'surfaceTint'].includes(axis)) throw new TypeError('Unknown reset axis.');
      const tintSetting = snapshot.requested?.colors.surfaceTint;
      const tintRequested = !!tintSetting && !('enabled' in tintSetting);
      if (axis === 'secondary' && tintRequested && tintSetting.source === 'secondary') {
        return publish({ secondary: Object.freeze({ ...snapshot.secondary, status: 'unsupported',
          reason: 'Reset surface tint before clearing its configured secondary source.' }) });
      }
      if ((axis === 'preset' || axis === 'scheme') && tintRequested && snapshot.requested) {
        const config = snapshot.requested;
        const captured = originalAttributes.find(row => row[0] === (axis === 'preset' ? 'data-hito-theme' : 'data-hito-color-scheme'))![1];
        const preset = axis === 'preset' ? captured : config.preset;
        const scheme = axis === 'scheme' ? captured : config.scheme;
        if (preset !== 'neutral' || (scheme !== 'light' && scheme !== 'dark')) {
          return publish({ [axis]: Object.freeze({ ...snapshot[axis], status: 'unsupported', requested: captured,
            reason: 'Reset surface tint before restoring an unsupported root context.' }) });
        }
        try {
          const stage = tint.stage({setting: tintSetting, secondarySeed: config.colors.secondary.seed, scheme},preset,scheme);
          publish({surfaceTintReport:stage.commit()});
        } catch (error) {
          return publish({[axis]:Object.freeze({...snapshot[axis],status:'unsupported',requested:captured,
            reason:error instanceof Error ? error.message : 'Surface tint context refused.'})});
        }
      }
      if (axis === 'surfaceTint' || axis === 'all') {
        tint.clear();
        const config = snapshot.requested;
        if (config?.colors.surfaceTint) {
          const {surfaceTint: _setting, ...colors} = config.colors;
          publish({surfaceTintReport:undefined,requested:freeze({...config,colors})});
        }
        if (axis === 'surfaceTint') return snapshot;
      }
      if (secondary?.report && (axis === 'preset' || axis === 'scheme')) {
        const target = originalAttributes.find(row => row[0] === (axis === 'preset' ? 'data-hito-theme' : 'data-hito-color-scheme'))![1];
        if ((axis === 'preset' ? target !== 'neutral' : target !== null && !['light', 'dark'].includes(target)) || secondary.check('neutral')) {
          return publish({ [axis]: Object.freeze({ ...snapshot[axis], status: 'unsupported', requested: target, reason: 'Captured context is unsupported while secondary is active; turn secondary off first.' }) });
        }
      }
      if ((axis === 'preset' || axis === 'scheme') && snapshot.requested?.colors.statuses) {
        const { preset, scheme, colors } = snapshot.requested;
        const captured = originalAttributes.find(row => row[0] === (axis === 'preset' ? 'data-hito-theme' : 'data-hito-color-scheme'))![1];
        try {
          const restored = statuses.stage(colors.statuses!, axis === 'preset' ? captured ?? 'inherited' : preset,
            axis === 'scheme' ? captured ?? 'system' : scheme);
          publish({ statusReports: restored.commit() });
        } catch (error) {
          return publish({ [axis]: Object.freeze({ ...snapshot[axis], status: 'unsupported', requested: captured,
            reason: error instanceof Error ? error.message : 'Status context refused.' }) });
        }
      }
      if (axis === 'statusSuccess' || axis === 'statusDestructive' || axis === 'all') {
        const family = axis === 'statusSuccess' ? 'success' : axis === 'statusDestructive' ? 'destructive' : undefined;
        const statusReports = statuses.reset(family);
        const requested = snapshot.requested;
        const settings = requested?.colors.statuses;
        if (settings && requested) {
          const {statuses: _previous, ...colors} = requested.colors;
          const remaining = family ? Object.fromEntries(Object.entries(settings).filter(([key]) => key !== family)) : {};
          publish({ statusReports: Object.keys(statusReports).length ? statusReports : undefined,
            requested: freeze({...requested, colors: {...colors, ...(Object.keys(remaining).length ? {statuses: remaining} : {})}}) });
        }
        if (family) return snapshot;
      }
      if (snapshot.primaryModeReport && ['all','primary','preset','scheme'].includes(axis)) {
        restoreCloser();
        const requested = snapshot.requested;
        if (requested) {
          const {primaryMode: _mode,...colors} = requested.colors;
          publish({ primaryModeReport:undefined,requested:freeze({...requested,colors}) });
        } else publish({primaryModeReport:undefined});
      }
      cancelPending(axis); version++;
      if (axis === 'all' || axis === 'secondary') {
        secondary?.dispose(); secondary = undefined;
        publish({ secondary: baseline<ThemeSecondarySetting>(), secondaryReport: undefined, secondaryError: undefined, ...(snapshot.requested ? { requested: freeze({ ...snapshot.requested, colors: { ...snapshot.requested.colors, secondary: { enabled: false, seed: null } } }) } : {}) });
      }
      for (const id of awaitingFonts) { collector?.cancelled.add(`fills.${id}`); if (collector) collector.states[`fills.${id}`] = Object.freeze({ ...snapshot.fills[id], status: 'cancelled', reason: 'Shared request reset before font-dependent fill validation.' }); publish({ fills: Object.freeze({ ...snapshot.fills, [id]: Object.freeze({ ...snapshot.fills[id], status: 'cancelled' as const, reason: 'Shared request reset before font-dependent fill validation.' }) }) }); }
      awaitingFonts.clear();
      if (axis === 'all' || axis === 'preset') { restoreAttribute('data-hito-theme'); publish({ preset: baseline() }); }
      if (axis === 'all' || axis === 'scheme') { restoreAttribute('data-hito-color-scheme'); publish({ scheme: baseline() }); }
      if (axis === 'all') { geometry?.dispose(); geometry = undefined; restoreRadius(originalRadius); restoreAttribute('data-hito-layout-density'); publish({ radius: baseline(), density: baseline() }); }
      else if (axis === 'radius') { const density = root.getAttribute('data-hito-layout-density'); geometry?.resetRadius(); restoreRadius(originalRadius); if (density === null) root.removeAttribute('data-hito-layout-density'); else root.setAttribute('data-hito-layout-density', density); publish({ radius: baseline() }); }
      else if (axis === 'density') { const radius = captureRadius(); geometry?.resetDensity(); restoreRadius(radius); restoreAttribute('data-hito-layout-density'); publish({ density: baseline() }); }
      if (axis === 'all' || axis === 'primary') { primary?.dispose(); primary = undefined; publish({ primary: baseline(), primaryReport: undefined, primaryError: undefined }); for (const controller of fills.values()) controller.refresh(); }
      if (axis === 'all' || axis === 'fonts') { fonts?.dispose(); fonts = undefined; publish({ fonts: Object.freeze({ base: baseline(), display: baseline(), mono: baseline() }) }); }
      if (axis === 'all' || axis === 'fills') { for (const controller of fills.values()) controller.dispose(); fills.clear(); publish({ fills: Object.freeze(Object.fromEntries(Object.keys(snapshot.fills).map(id => [id, baseline()]))) }); }
      if (axis === 'primary' || axis === 'secondary') statuses.revalidate();
      if (axis === 'all') publish({ requested: undefined });
      return snapshot;
    },
    refresh() { for (const controller of fills.values()) controller.refresh(); return snapshot; },
    dispose(): void { if (!disposed) { controller.reset(); statuses.dispose(); tint.dispose(); disposed = true; owners.delete(root); publish({ active: false }); } },
  };
  return controller;
}
