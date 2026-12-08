// Private proof participant. The installed package has no entry point for this module.
import { assessTintConsumer, tintInputSourceRevision } from '../tokens/tint-consumer-validation.mjs';
import { resolveProspectivePrimaryPalette, primaryOwnedProperties } from '../tokens/primary-theme.mjs';
import { secondaryOwnedProperties } from '../tokens/secondary-accent.mjs';
import { optionalThemeContract } from '../tokens/optional-theme.mjs';
import { themePresets } from '../tokens/themes.mjs';

import { registryEntriesById } from '../tokens/registry.mjs';
import { contrastRatio } from '../tokens/validation-helpers.mjs';
import { readStandardTintBoundary } from './theme-tint-boundary';
import { observeTintCompositions, tintComposition, tintPaintMarker, type TintGeneration, type TintSlot } from './theme-tint-membership';

const fixtureRevision = 'a8f837de92dbf3fe5b6c6f23fd885859a9e8e579fec3eb5e9b04259b8fb18a35';
const roles: readonly string[] = optionalThemeContract.ownedProperties;
const carriers = roles.map(name => name === '--hito-input-rest-border'
  ? '--hito-tint-input-rest-border' : name.replace('--color-', '--hito-tint-'));
const primaryNames: readonly string[] = primaryOwnedProperties;
const companionNames: readonly string[] = secondaryOwnedProperties;
const attributes = ['data-hito-theme', 'data-hito-color-scheme'] as const;
type Scheme = 'light' | 'dark';
type Paint = { color: string; opacity: number };
type Roles = Record<Scheme, Record<string, Paint>>;
type FixtureProof = Readonly<{ renderRevision: string; mount: HTMLElement; nested: HTMLElement }>;
type Request = Readonly<{ input: Parameters<typeof assessTintConsumer>[0]; scheme: Scheme }>;
type Assessment = ReturnType<typeof assessTintConsumer>;
type Snapshot = Readonly<{ tint: NonNullable<Assessment['candidate']>; primary: unknown; scheme: Scheme }>;

const expression = ({color,opacity}: Paint) => opacity === 1 ? color : `rgb(from ${color} r g b / ${opacity})`;

export function createInternalTintFixtureController(root: HTMLElement, proof: FixtureProof) {
  const doc = root.ownerDocument, win = doc.defaultView;
  const {mount,nested} = proof;
  const scopeMatches = () => root === doc.documentElement && win &&
    win.location.origin === 'http://127.0.0.1:6134' && win.location.pathname === '/fixture.html' &&
    proof.renderRevision === fixtureRevision && root.getAttribute(attributes[0]) === 'neutral' &&
    doc.body.childElementCount === 1 && doc.body.firstElementChild === mount &&
    mount.childElementCount === 1 && mount.firstElementChild?.getAttribute('aria-label') === 'Pinned tint proof' &&
    nested.parentElement === mount.firstElementChild && nested === mount.firstElementChild?.lastElementChild &&
    nested.getAttribute(attributes[1]) === 'dark' && !nested.hasAttribute(attributes[0]);
  if (!scopeMatches() || !win?.CSS.supports('color', 'light-dark(white, black)') ||
    !win.CSS.supports('color', 'rgb(from white r g b / .5)')) throw new Error('Unsupported internal fixture context.');

  const capture = (names: readonly string[]) => names.map(name =>
    [name, root.style.getPropertyValue(name), root.style.getPropertyPriority(name)] as const);
  const checkpoint = () => ({
    declarations: capture([...carriers, ...primaryNames]),
    attributes: attributes.map(name => [name, root.getAttribute(name)] as const),
  });
  const restore = (state: ReturnType<typeof checkpoint>) => {
    for (const [name,value,priority] of state.declarations) {
      if (value) root.style.setProperty(name,value,priority);
      else root.style.removeProperty(name);
    }
    for (const [name,value] of state.attributes) {
      if (value === null) root.removeAttribute(name);
      else root.setAttribute(name,value);
    }
  };
  const baseline = checkpoint(), protectedBaseline = JSON.stringify(capture(companionNames));
  let expected = baseline;
  let snapshot: Snapshot | null = null;
  if (baseline.declarations.some(([,value]) => value) || capture(companionNames).some(([,value]) => value)) {
    throw new Error('Existing inline color owners are outside the internal fixture.');
  }

  const measure = (values: readonly string[], scheme?: Scheme, parent = root) => {
    const node = doc.createElement('span');
    node.hidden = true;
    if (scheme) {
      node.dataset.hitoTheme = 'neutral';
      node.dataset.hitoColorScheme = scheme;
    }
    parent.append(node);
    try {
      return values.map(value => {
        node.style.color = value;
        return win.getComputedStyle(node).color;
      });
    } finally {
      node.remove();
    }
  };
  const checkPaint = (paint: Roles, active: Scheme) => {
    const variables = roles.map(name => `var(${name})`);
    for (const scheme of ['light','dark'] as const) {
      const expectedValues = roles.map(name => expression(paint[scheme][name]));
      const actual = measure(variables,scheme), wanted = measure(expectedValues,scheme);
      for (const [i,name] of roles.entries()) {
        if (actual[i] !== wanted[i]) throw new Error(`Blocked fixture role: ${scheme}/${name}`);
      }
      if (scheme === active) {
        const rootValues = measure(variables);
        for (const [i,name] of roles.entries()) {
          if (rootValues[i] !== wanted[i]) throw new Error(`Blocked root role: ${scheme}/${name}`);
        }
      }
      if (scheme === 'dark') {
        const nestedValues = measure(variables, undefined, nested);
        for (const [i,name] of roles.entries()) {
          if (nestedValues[i] !== wanted[i]) throw new Error(`Blocked owned nested role: dark/${name}`);
        }
      }
    }
  };
  const refused = (reason: unknown) => ({ok:false as const, reason, snapshot});
  return {
    get snapshot() { return snapshot; },
    apply({input,scheme}: Request) {
      if (!scopeMatches() || !['light','dark'].includes(scheme) ||
        JSON.stringify(checkpoint()) !== JSON.stringify(expected) ||
        JSON.stringify(capture(companionNames)) !== protectedBaseline) return refused('Fixture ownership changed.');
      const assessment = assessTintConsumer(input, {
        primaryCue:'visible-label', checkboxGeometry:'verified-offset-gap',
        inputSourceRevision:tintInputSourceRevision, currentInputSourceRevision:tintInputSourceRevision,
      }, snapshot?.tint ?? null);
      if (!assessment.ok) return refused(assessment.error);
      if (input.context.primary.seed !== '#2563EB' || input.context.secondary.enabled) {
        return refused('The pinned fixture uses the canonical BLUE primary and inactive companion.');
      }
      const before = checkpoint();
      if (assessment.status === 'off') {
        restore(baseline);
        expected = baseline;
        snapshot = null;
        return {ok:true as const, snapshot};
      }
      const tint = assessment.candidate;
      if (!tint) return refused('Missing validated tint candidate.');
      const primary = resolveProspectivePrimaryPalette('#2563EB', tint.plan.roles);
      if (!primary.ok) return refused(primary.error);
      try {
        // Stage the exact paired values in one synchronous fixture transaction.
        root.setAttribute(attributes[1],scheme);
        for (const name of primaryNames) root.style.setProperty(name, primary.report.styles[name]);
        for (const [i,name] of roles.entries()) {
          root.style.setProperty(carriers[i],`light-dark(${expression(tint.plan.roles.light[name])}, ${expression(tint.plan.roles.dark[name])})`);
        }
        checkPaint(tint.plan.roles,scheme);
        const activePrimary = measure(primaryNames.map(name => `var(${name})`));
        const expectedPrimary = measure(primaryNames.map(name => primary.report.styles[name]));
        if (activePrimary.some((value,index) => value !== expectedPrimary[index]) ||
          JSON.stringify(capture(companionNames)) !== protectedBaseline) throw new Error('Blocked primary or protected companion declarations.');
        expected = checkpoint();
        snapshot = Object.freeze({tint,primary:primary.report,scheme});
        return {ok:true as const, snapshot};
      } catch (error) {
        restore(before);
        return refused(error instanceof Error ? error.message : String(error));
      }
    },
  };
}

export type SurfaceTintSetting = Readonly<{ enabled: false } | { source: 'independent'; seed: string } | { source: 'secondary' }>;
type SharedTintRequest = { setting: SurfaceTintSetting; secondarySeed: string | null; scheme: Scheme };
type Candidate = NonNullable<Assessment['candidate']>;
type PerimeterRow = { intent: string; parent: string; fill: string; ink: string; edge: string; strictFill: number; inner: number; outer: number; text: number };
export type SharedTintReport = Readonly<{ status: 'applied'; candidate: Candidate; hosts: number; perimeters: readonly PerimeterRow[] } |
  { status: 'unsupported'; reason: string }>;
type Write = { host: HTMLElement; name: string; value: string; attribute?: true };
type Owned = Write & { before: string; priority: string };
const perimeter = 'data-hito-tint-primary-perimeter';
const background = '--hito-owned-tint-background';
const secondary = '--hito-owned-tint-secondary';
const contextIdentity = 'sha256:222d0b650fa768ebcac4b29378f7da0af4563cc710a6b5fa413540c43c5ebd89';
const rgba = (paint: string) => /^rgb\((\d+), (\d+), (\d+)\)$/.exec(paint)?.slice(1).map(Number);
const primaryButtons = themePresets.neutral.overrides.filter(({cssVariable}: {cssVariable:string}) =>
  cssVariable.startsWith('--button-primary-accent-'));
const standardParents = ['canvas','base','raised','overlay'].map(role =>
  registryEntriesById['color/surface/' + role].definition);

function tintSourceRole(id: string, scheme: Scheme): { color: string; opacity: number; reference: string; opacityReference?: string } {
  const source = registryEntriesById[id].definition, mode = source.modes?.[scheme];
  const reference = mode?.referenceId ?? mode?.baseId ?? source.referenceId ?? source.colorReferenceId ?? source.baseSemanticId;
  const opacityReference = mode?.opacityReferenceId ?? source.opacityReferenceId;
  const color = mode?.resolvedWebValue ?? source.resolvedWebValue ??
    (/^#[\da-f]{6}$/i.test(source.webValue ?? '') ? source.webValue : reference ? tintSourceRole(reference, scheme).color : 'currentColor');
  return { color, opacity: mode?.resolvedOpacity ?? source.resolvedOpacity ?? 1,
    reference: reference ?? 'currentColor', ...(opacityReference ? { opacityReference } : {}) };
}

function compileSharedTint(request: SharedTintRequest): Candidate {
  const { setting, secondarySeed } = request;
  if ('enabled' in setting) throw new Error('Surface tint is off.');
  const schemes = Object.fromEntries((['light', 'dark'] as const).map(scheme => [scheme, Object.fromEntries(
    optionalThemeContract.requiredContextRoles.map((id: string) => [id, tintSourceRole(id, scheme)]))]));
  const focus = optionalThemeContract.acceptedFocusSourceRevision;
  const context = { version: optionalThemeContract.contextVersion, preset: 'neutral', identity: contextIdentity, currentIdentity: contextIdentity,
    versions: optionalThemeContract.versions, focus: { version: 'standard-focus-ring/1', sourceRevision: focus, currentSourceRevision: focus, width: 2, offset: 2 },
    primary: { seed: '#2563EB', palette: null }, secondary: { enabled: false, seed: setting.source === 'secondary' ? secondarySeed : null, palette: null, activeRoleIds: [] },
    bindings: optionalThemeContract.bindings, schemes };
  const assessment = assessTintConsumer({ context, surfaceTint: { enabled: true, source: setting.source,
    seed: setting.source === 'independent' ? setting.seed : null } },
    { inputSourceRevision: tintInputSourceRevision, currentInputSourceRevision: tintInputSourceRevision,
      checkboxGeometry: 'verified-offset-gap', primaryCue: 'visible-label' });
  if (!assessment.ok || !assessment.candidate) throw new Error(assessment.error?.code ?? 'No paired surface tint plan.');
  return assessment.candidate;
}

function paintRole(slot: TintSlot) {
  if (slot.kind === 'shell' || slot.kind === 'sidebar') return '--color-surface-canvas';
  if (slot.kind === 'surface') return '--color-surface-base';
  if (slot.kind === 'card') return slot.raised ? '--color-surface-raised' : '--color-surface-base';
  if (slot.kind === 'dialog') return '--color-surface-overlay';
}

const activePerimeter = (slot: TintSlot, scheme: Scheme) => !!slot.requiredPerimeter &&
  (slot.requiredPerimeter === 'warning' ? scheme === 'light' : scheme === 'dark') &&
  !slot.host!.matches(':disabled,[aria-disabled="true"],[data-loading="true"]');

function within(outer: DOMRect, inner: DOMRect, gap = 0) {
  return inner.width > 0 && inner.height > 0 && inner.left - gap >= outer.left &&
    inner.top - gap >= outer.top && inner.right + gap <= outer.right && inner.bottom + gap <= outer.bottom;
}

function compositesPaint(style: CSSStyleDeclaration) {
  return style.opacity !== '1' || style.visibility !== 'visible' || style.filter !== 'none' ||
    style.backdropFilter !== 'none' || style.maskImage !== 'none' || style.mixBlendMode !== 'normal' ||
    style.contentVisibility === 'hidden';
}

function affectedPaint(style: CSSStyleDeclaration) {
  return compositesPaint(style) || style.clipPath !== 'none' || (style.clip !== 'auto' && style.clip !== '');
}

function samplePaint(node: HTMLElement, values: readonly string[]) {
  const probe = node.ownerDocument.createElement('span');
  probe.hidden = true;
  node.append(probe);
  try {
    return values.map(value => {
      probe.style.setProperty('color', value, 'important');
      return getComputedStyle(probe).color;
    });
  } finally { probe.remove(); }
}

function nearestOpaque(node: HTMLElement) {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.backgroundColor === 'rgba(0, 0, 0, 0)') continue;
    if (rgba(style.backgroundColor) && style.backgroundImage === 'none') return { parent, color: style.backgroundColor };
    break;
  }
}

function verifyPerimeter(slot: TintSlot, scheme: Scheme): PerimeterRow[] {
  const button = slot.host!, label = slot.label;
  const style = getComputedStyle(button);
  const box = button.getBoundingClientRect();
  const source = nearestOpaque(button);
  if (!label?.textContent?.trim() || !source || !within(source.parent.getBoundingClientRect(), box, 4) ||
      affectedPaint(style) || affectedPaint(getComputedStyle(label)) ||
      getComputedStyle(label).color !== style.color ||
      style.getPropertyValue('--focus-indicator-width').trim() !== '2px' ||
      style.getPropertyValue('--focus-indicator-offset').trim() !== '2px' ||
      style.borderTopWidth !== '1px' || style.borderTopStyle !== 'solid') {
    throw new Error('A primary status Button has no verified visible label, perimeter or focus geometry.');
  }
  const text = label.ownerDocument.createRange();
  text.selectNodeContents(label);
  if (!within(box, text.getBoundingClientRect())) throw new Error('A primary Button label is clipped.');
  for (let parent = button.parentElement; parent; parent = parent.parentElement) {
    const paint = getComputedStyle(parent);
    if (affectedPaint(paint) ||
        (/hidden|clip|auto|scroll/.test(`${paint.overflowX} ${paint.overflowY}`) && !within(parent.getBoundingClientRect(), box, 4))) {
      throw new Error('A primary Button focus gap crosses a clipped or altered parent.');
    }
    if (parent.matches('dialog[open]')) break;
  }
  const [ink, focus, ...fills] = samplePaint(button, ['var(--button-on-strong)', 'var(--focus-indicator-color)',
    'var(--button-strong-default)', 'var(--button-strong-hover)', 'var(--button-strong-pressed)']);
  const edge = rgba(style.borderTopColor), ring = rgba(focus), outer = rgba(source.color), foreground = rgba(ink);
  const view = button.ownerDocument.defaultView!;
  const state = button.matches(':active,[aria-expanded="true"],[data-open="true"]') ? 2
    : button.matches(':hover') && view.matchMedia('(hover: hover)').matches ? 1 : 0;
  if (!edge || !ring || !outer || !foreground || contrastRatio(ring, outer) < 3 ||
      style.backgroundColor !== fills[state] || style.color !== ink ||
      (button.ownerDocument.documentElement.hasAttribute('data-hito-keyboard-navigation') && button.matches(':focus') && (style.outlineWidth !== '2px' || style.outlineOffset !== '2px' || style.outlineColor !== focus))) {
    throw new Error('A primary Button perimeter or focus paint could not be verified.');
  }
  return fills.map(fill => {
    const inner = rgba(fill);
    if (!inner) throw new Error('A primary Button fill is not opaque.');
    const row = { intent: slot.requiredPerimeter!, parent: source.color, fill, ink, edge: style.borderTopColor,
      strictFill: contrastRatio(inner, outer), inner: contrastRatio(edge, inner), outer: contrastRatio(edge, outer), text: contrastRatio(foreground, inner) };
    if (row.inner < 3 || row.outer < 3 || row.text < 4.5) throw new Error(`A ${scheme} status Button perimeter pairing failed.`);
    return row;
  });
}

export function createSharedTintParticipant(root: HTMLElement, onChange: (report?: SharedTintReport) => void) {
  const document = root.ownerDocument;
  const view = document.defaultView!;
  const forced = view.matchMedia?.('(forced-colors: active)');
  let committed: SharedTintRequest | undefined;
  let report: SharedTintReport | undefined;
  let published: SharedTintReport | undefined;
  let owned: Owned[] = [];
  let generation: TintGeneration | undefined;
  const observer = view.MutationObserver ? new view.MutationObserver(records => {
    if (records.some(record => record.type === 'attributes') ||
        generation?.slots.some(slot => !slot.host?.isConnected)) reconcile();
  }) : undefined;
  const sizes = view.ResizeObserver ? new view.ResizeObserver(() => {
    if (committed && generation) {
      try { verify(generation, committed, currentCandidate!); }
      catch { reconcile(); }
    }
  }) : undefined;
  let currentCandidate: Candidate | undefined;

  function notify() {
    const value = report;
    queueMicrotask(() => {
      if (report !== value || published === value) return;
      if (published?.status === 'applied' && value?.status === 'applied' &&
          published.candidate.plan.source.resolvedSeed === value.candidate.plan.source.resolvedSeed &&
          published.candidate.plan.source.reference === value.candidate.plan.source.reference &&
          published.hosts === value.hosts && JSON.stringify(published.perimeters) === JSON.stringify(value.perimeters)) return;
      if (published?.status === 'unsupported' && value?.status === 'unsupported' && published.reason === value.reason) return;
      published = value;
      onChange(value);
    });
  }

  const read = ({host, name, attribute}: Write) => attribute ? host.getAttribute(name) ?? '' : host.style.getPropertyValue(name);
  const write = ({host, name, attribute}: Write, value: string, priority = '') => {
    if (attribute) { if (value) host.setAttribute(name, value); else host.removeAttribute(name); }
    else if (value) host.style.setProperty(name, value, priority);
    else host.style.removeProperty(name);
  };
  const remove = (entries: readonly Owned[]) => entries.forEach(entry => {
    if (read(entry) === entry.value && (entry.attribute || !entry.host.style.getPropertyPriority(entry.name))) {
      write(entry, entry.before, entry.priority);
    }
  });
  function withoutTransition(hosts: readonly HTMLElement[], action: () => void) {
    const rows = [...new Set(hosts)].map(host => ({host, name: 'transition-property', value: 'none',
      before: host.style.getPropertyValue('transition-property'), priority: host.style.getPropertyPriority('transition-property')}));
    for (const row of rows) write(row, 'none', 'important');
    try {
      for (const {host} of rows) void getComputedStyle(host).backgroundColor;
      action();
      for (const {host} of rows) void getComputedStyle(host).backgroundColor;
    } finally {
      for (const row of rows) write(row, row.before, row.priority);
    }
  }
  const watch = () => {
    observer?.disconnect(); sizes?.disconnect();
    if (!committed) return;
    let observed: TintGeneration;
    try { observed = generation ?? tintComposition(document); }
    catch { return; }
    observer?.observe(root, {attributes:true,attributeFilter:['style','class','data-hito-theme','data-hito-color-scheme','data-hito-keyboard-navigation']});
    for (let node = observed.shell.host?.parentElement; node && node !== root; node = node.parentElement) {
      observer?.observe(node, {childList:true,attributes:true,attributeFilter:['style','class','hidden','data-hito-theme','data-hito-color-scheme']});
    }
    for (const {host} of observed.slots) if (host) {
      observer?.observe(host, {childList:true,attributes:true,attributeFilter:['style','class','hidden','open','data-state','disabled','aria-disabled','data-loading','data-hito-color-scheme',tintPaintMarker,perimeter]});
      sizes?.observe(host);
    }
  };

  function writes(member: TintGeneration, request: SharedTintRequest, candidate: Candidate) {
    const paints = candidate.plan.roles[request.scheme] as Record<string, Paint>;
    const output: Write[] = [];
    for (const slot of member.slots) {
      const host = slot.host!, role = paintRole(slot);
      if (role) output.push({host, name: background, value: expression(paints[role])});
      if (slot.kind === 'header' || slot.kind === 'sidebar') {
        output.push({host, name: secondary, value: expression(paints['--color-text-secondary'])});
      }
      if (role || slot.kind === 'header') output.push({host, name: tintPaintMarker, value: slot.kind, attribute: true});
      if (activePerimeter(slot, request.scheme)) output.push({host, name: perimeter, value: request.scheme, attribute: true});
    }
    return output;
  }

  function verify(member: TintGeneration, request: SharedTintRequest, candidate: Candidate) {
    if (tintComposition(document) !== member || root.dataset.hitoTheme !== 'neutral' ||
        root.dataset.hitoColorScheme !== request.scheme || forced?.matches) throw new Error('Surface tint scope changed.');
    const {scheme} = request;
    for (let node = member.shell.host; node; node = node.parentElement ?? undefined) {
      if (affectedPaint(getComputedStyle(node))) throw new Error('The AppShell has an altered paint ancestor.');
    }
    const roles = [...primaryButtons, ...standardParents];
    const rootPaint = samplePaint(root, roles.flatMap(binding => [`var(${binding.cssVariable})`, binding.modes[scheme].resolvedWebValue]));
    if (roles.some((_, index) => rootPaint[index * 2] !== rootPaint[index * 2 + 1])) {
      throw new Error('Surface tint requires canonical BLUE and standard neutral root paint.');
    }
    const paints = candidate.plan.roles[scheme] as Record<string, Paint>;
    const perimeters: PerimeterRow[] = [];
    for (const slot of member.slots) {
      const host = slot.host!, style = getComputedStyle(host), role = paintRole(slot);
      if (style.colorScheme !== scheme || host.closest('[data-hito-theme]') !== root) {
        throw new Error('A registered tint host uses another theme context.');
      }
      if (compositesPaint(style)) throw new Error(`The ${slot.kind} host has an altered compositing context.`);
      if (role) {
        const box = host.getBoundingClientRect();
        const closedDialog = slot.kind === 'dialog' && !host.hasAttribute('open');
        if (!closedDialog && (box.width <= 0 || box.height <= 0)) {
          throw new Error(`The ${slot.kind} host has no visible paint bounds.`);
        }
        const actual = slot.kind === 'sidebar' && !view.matchMedia('(max-width: 63.999rem)').matches
          ? getComputedStyle(host, '::before').backgroundColor : style.backgroundColor;
        if (actual !== samplePaint(host, [expression(paints[role])])[0] ||
            style.backgroundImage !== 'none' || affectedPaint(style)) {
          throw new Error(`The ${slot.kind} host could not verify its staged paint.`);
        }
      }
      if (slot.kind === 'boundary') {
        if (!readStandardTintBoundary(host, scheme).ok || [...host.children].some(child =>
          !(child instanceof view.HTMLElement) || !readStandardTintBoundary(host, scheme, child).ok)) {
          throw new Error('An owned standard Surface lost its opaque coverage.');
        }
      }
      if (slot.kind === 'header') {
        const dialog = slot.parent?.host;
        const descriptionId = dialog?.getAttribute('aria-describedby');
        const description = descriptionId && document.getElementById(descriptionId);
        if (description && (!host.contains(description) ||
          getComputedStyle(description).color !== samplePaint(host, [expression(paints['--color-text-secondary'])])[0])) {
          throw new Error('The Dialog description could not verify its staged paint.');
        }
      }
      if (slot.kind === 'text' && !host.closest('dialog:not([open])')) {
        const foreground = rgba(style.color), parent = nearestOpaque(host);
        if (!foreground || !parent || affectedPaint(style) || contrastRatio(foreground, rgba(parent.color)!) < 4.5) {
          throw new Error('A source-owned Text label cannot verify contrast on its tint parent.');
        }
      }
      if (activePerimeter(slot, scheme) && !host.closest('dialog:not([open])')) {
        perimeters.push(...verifyPerimeter(slot, scheme));
      }
    }
    return perimeters;
  }

  function place(request?: SharedTintRequest): SharedTintReport | undefined {
    observer?.disconnect();
    const member = request ? tintComposition(document) : undefined;
    const candidate = request ? compileSharedTint(request) : undefined;
    const desired = member && request && candidate ? writes(member, request, candidate) : [];
    const previous = owned;
    const hosts = [...previous, ...desired].map(row => row.host);
    let next: Owned[] = [];
    let perimeters: PerimeterRow[] = [];
    try {
      withoutTransition(hosts, () => {
        remove(previous);
        for (const entry of desired) {
          const before = read(entry), priority = entry.attribute ? '' : entry.host.style.getPropertyPriority(entry.name);
          if (before || priority) throw new Error('A scoped tint binding has a competing paint owner.');
          const ownedEntry = {...entry, before, priority};
          next.push(ownedEntry);
          write(entry, entry.value);
        }
        if (member && request && candidate) perimeters = verify(member, request, candidate);
      });
      if (member && request && candidate) perimeters = verify(member, request, candidate);
      owned = next; generation = member; currentCandidate = candidate;
      return candidate && member ? Object.freeze({status:'applied',candidate,hosts:member.slots.length,perimeters:Object.freeze(perimeters)}) : undefined;
    } catch (error) {
      withoutTransition(hosts, () => remove(next));
      owned = []; generation = undefined; currentCandidate = undefined;
      throw error;
    }
  }

  function reconcile() {
    if (!committed) return;
    if (generation && currentCandidate && owned.every(entry =>
      read(entry) === entry.value && (entry.attribute || !entry.host.style.getPropertyPriority(entry.name)))) {
      try {
        const perimeters = verify(generation, committed, currentCandidate);
        if (report?.status === 'applied' && JSON.stringify(report.perimeters) !== JSON.stringify(perimeters)) {
          report = Object.freeze({...report,perimeters:Object.freeze(perimeters)});
          notify();
        }
        return;
      }
      catch { /* Verify again against a fresh owned generation below. */ }
    }
    try { report = place(committed); }
    catch (error) {
      withoutTransition(owned.map(row => row.host), () => remove(owned));
      owned = []; generation = undefined; currentCandidate = undefined;
      report = Object.freeze({status:'unsupported',reason:error instanceof Error ? error.message : 'Surface tint scope refused.'});
    }
    watch();
    notify();
  }

  const stop = observeTintCompositions(document, reconcile);
  forced?.addEventListener('change', reconcile);
  return {
    get report() { return report; },
    stage(request: SharedTintRequest | undefined, preset: string, scheme: string) {
      if (!request && !committed) return {commit: () => report, rollback: () => {}};
      if (request && (preset !== 'neutral' || !forced || forced.matches || carriers.some(name => getComputedStyle(root).getPropertyValue(name).trim()))) {
        throw new Error('Surface tint requires an ordinary neutral AppShell without an external tint owner.');
      }
      const previous = committed;
      const saved = attributes.map(name => root.getAttribute(name));
      const setAttrs = (values: readonly (string | null)[]) => attributes.forEach((name,index) => {
        const value = values[index];
        if (value === null) root.removeAttribute(name);
        else root.setAttribute(name,value);
      });
      const rollback = () => {
        setAttrs(saved);
        try { report = place(previous); }
        catch (error) {
          report = Object.freeze({status:'unsupported',reason:error instanceof Error ? error.message : 'Previous tint paint could not be restored.'});
          published = report;
          onChange(report);
        }
        watch();
      };
      let next: SharedTintReport | undefined;
      try {
        setAttrs([preset, scheme === 'system' ? null : scheme]);
        next = place(request);
      } catch (error) { rollback(); throw error; }
      return {rollback,commit() { committed = request; report = next; published = report; watch(); return report; }};
    },
    clear() {
      committed = undefined;
      report = place();
      published = report;
      watch();
    },
    revalidate() { reconcile(); },
    dispose() { observer?.disconnect(); sizes?.disconnect(); stop(); forced?.removeEventListener('change', reconcile); },
  };
}
