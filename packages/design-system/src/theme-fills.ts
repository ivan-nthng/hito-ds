import { fillAlpha, fillStrengths as supportedStrengths, staticFillRecipes as supportedRecipes, fillAccentReferences } from '../tokens/static-fill-recipes.mjs';
export const fillStrengths: readonly FillStrength[] = supportedStrengths as readonly FillStrength[];
export const staticFillRecipes = supportedRecipes;
export type FillRecipe = 'none' | 'accent-fill' | 'accent-fade';
export type FillStrength = 'opacity/0' | 'opacity/4' | 'opacity/8' | 'opacity/12' | 'opacity/16';
export type FillSelection = Readonly<{ recipe: FillRecipe; strength?: FillStrength }>;
export type FillRGB = readonly [number, number, number];
export type FillPair = Readonly<{ kind: 'text' | 'border' | 'focus'; color: FillRGB; start: number; end: number }>;
/** Measured, explicitly registered opaque parent, active palette and content bounds. Not a universal CSS certificate. */
export type FillContext = Readonly<{ scheme: 'light' | 'dark'; parentRole: 'canvas' | 'base' | 'raised'; parent: FillRGB; accent: FillRGB; width: number; height: number; pairs: readonly FillPair[] }>;
export type FillResolution = Readonly<{ selection: FillSelection; colorReference: string; opacityReference: FillStrength; alpha: number; restoreBaseline: boolean; backgroundColor: string | null; backgroundImage: string | null; checks: readonly { kind: FillPair['kind']; minimum: number; ratio: number }[] }>;
export type FillResult = { ok: true; value: FillResolution } | { ok: false; code: 'invalid' | 'unsupported' | 'failed-context'; reason: string };
export type FillRegistration = Readonly<{ target: HTMLElement; parent: HTMLElement; parentRole: FillContext['parentRole']; kind: 'panel' | 'decorative'; adjacent: readonly HTMLElement[] }>;
export type FillSnapshot = Readonly<{ status: 'baseline' | 'pending' | 'applied' | 'fallback' | 'disposed'; requested?: FillSelection; applied?: FillSelection; context?: string; reason?: string }>;
export type FillApplyResult = Readonly<{ ok: boolean; cancelled?: boolean; snapshot: FillSnapshot; code?: string; reason?: string }>;
const luminance = (rgb: FillRGB) => rgb.reduce((sum, value, i) => sum + [0.2126, 0.7152, 0.0722][i] * (value / 255 <= .04045 ? value / 255 / 12.92 : ((value / 255 + .055) / 1.055) ** 2.4), 0);
const blend = (a: FillRGB, b: FillRGB, alpha: number): FillRGB => a.map((v, i) => v * alpha + b[i] * (1 - alpha)) as unknown as FillRGB;
function rgb(value: unknown): asserts value is FillRGB { if (!Array.isArray(value) || value.length !== 3 || value.some(x => !Number.isFinite(x) || x < 0 || x > 255)) throw new Error('Expected opaque sRGB channels.'); }
function selection(input: FillSelection): FillSelection {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || Object.keys(input).some(k => !['recipe', 'strength'].includes(k)) || !Object.hasOwn(staticFillRecipes, input.recipe)) throw new TypeError('Unknown or malformed fill recipe.');
  if (input.strength !== undefined && !fillStrengths.includes(input.strength)) throw new TypeError('Unsupported fill strength; use opacity/0,4,8,12,16.');
  if (input.recipe === 'none' && input.strength !== undefined) throw new TypeError('none has no strength.');
  return Object.freeze(input.recipe === 'none' ? { recipe: 'none' } : { recipe: input.recipe, strength: input.strength ?? 'opacity/8' });
}
/** Minimum contrast over the ENTIRE interval, including interiors. sRGB luminance is convex along this blend. */
function contrastInterval(fg: FillRGB, parent: FillRGB, accent: FillRGB, low: number, high: number) {
  const l = (t: number) => luminance(blend(accent, parent, t));
  let a = low, b = high;
  for (let n = 0; n < 70; n++) { const c = a + (b - a) / 3, d = b - (b - a) / 3; if (l(c) < l(d)) b = d; else a = c; }
  const min = Math.max(0, Math.min(l(low), l(high), l((a + b) / 2)) - 1e-10), max = Math.max(l(low), l(high)) + 1e-10, f = luminance(fg);
  return f >= min && f <= max ? 1 : f < min ? (min + .05) / (f + .05) : (f + .05) / (max + .05);
}
export function resolveStaticFill(input: FillSelection, context: FillContext): FillResult {
  let chosen: FillSelection;
  try { chosen = selection(input); } catch (e) { return { ok: false, code: 'invalid', reason: String(e instanceof Error ? e.message : e) }; }
  try {
    if (!context || !['light', 'dark'].includes(context.scheme) || !['canvas', 'base', 'raised'].includes(context.parentRole) || !Number.isFinite(context.width) || !Number.isFinite(context.height) || context.width <= 0 || context.height <= 0 || !Array.isArray(context.pairs)) throw new Error('Unknown registered context or empty rendered bounds.');
    rgb(context.parent); rgb(context.accent);
    const strength = chosen.strength ?? 'opacity/0', alpha = fillAlpha(strength), color = context.accent.join(' ');
    const checks = context.pairs.map(pair => {
      rgb(pair.color);
      if (!['text', 'border', 'focus'].includes(pair.kind) || !Number.isFinite(pair.start) || !Number.isFinite(pair.end) || pair.start < 0 || pair.end > 1 || pair.start > pair.end) throw new Error('Invalid rendered pair bounds.');
      // Include the parent endpoint conservatively for antialiased/rounded fill edges.
      const range = chosen.recipe === 'accent-fade' ? [0, alpha * (1 - pair.start)] : [0, alpha];
      return Object.freeze({ kind: pair.kind, minimum: pair.kind === 'text' ? 4.5 : 3, ratio: contrastInterval(pair.color, context.parent, context.accent, range[0], range[1]) });
    });
    if (checks.some(c => c.ratio < c.minimum)) return { ok: false, code: 'failed-context', reason: 'Composed text/border/focus contrast fails in the registered rendered interval.' };
    return { ok: true, value: Object.freeze({ selection: chosen, colorReference: fillAccentReferences[context.scheme], opacityReference: strength, alpha, restoreBaseline: chosen.recipe === 'none', backgroundColor: chosen.recipe === 'none' ? null : chosen.recipe === 'accent-fill' ? `rgb(${color} / ${alpha})` : 'transparent', backgroundImage: chosen.recipe === 'none' ? null : chosen.recipe === 'accent-fade' ? `linear-gradient(90deg in srgb, rgb(${color} / ${alpha}) 0%, rgb(${color} / 0) 100%)` : 'none', checks: Object.freeze(checks) }) };
  } catch (e) { return { ok: false, code: 'unsupported', reason: String(e instanceof Error ? e.message : e) }; }
}
function parseColor(value: string): FillRGB {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (hex) { const channels = hex[1].length === 3 ? [...hex[1]].map(c => c + c).join('') : hex[1]; return [0, 2, 4].map(i => parseInt(channels.slice(i, i + 2), 16)) as unknown as FillRGB; }
  const m = /^(rgba?\(|color\(srgb\s+)([^)]+)\)$/.exec(value.trim());
  if (!m) throw new Error(`Unsupported measured color: ${value}`);
  const values = m[2].split(/[\s,/]+/).filter(Boolean).map(Number), scale = m[1].startsWith('color') ? 255 : 1;
  if (values.length < 3 || (values.length === 4 && values[3] !== 1)) throw new Error('Only opaque measured pairs/parents are admitted.');
  const result = values.slice(0, 3).map(x => x * scale); rgb(result); return result;
}
const sameColor = (a: FillRGB, b: FillRGB) => a.every((v, i) => Math.abs(v - b[i]) < .01);
/** Browser measurement rejects unregistered/nested/transparent/image/effect contexts. */
export function measureStaticFill(r: FillRegistration): FillContext {
  const { target, parent } = r, doc = target.ownerDocument, win = doc.defaultView!;
  if (!target.isConnected || target.parentElement !== parent || !Array.isArray(r.adjacent) || !['panel', 'decorative'].includes(r.kind) || !['canvas', 'base', 'raised'].includes(r.parentRole)) throw new Error('Target must have its explicitly registered immediate parent.');
  if (target.matches('button,input,select,textarea,a') || target.querySelector('button,input,select,textarea,a,img,svg,canvas,video,iframe')) throw new Error('Only static panels/decorative fills; interactive/media descendants are unsupported.');
  const style = win.getComputedStyle(target), ps = win.getComputedStyle(parent), rect = target.getBoundingClientRect();
  const token = (name: string) => parseColor(style.getPropertyValue(name));
  const pr = parent.getBoundingClientRect();
  if (rect.left < pr.left + parseFloat(ps.borderLeftWidth) - 1 || rect.right > pr.right - parseFloat(ps.borderRightWidth) + 1 || rect.top < pr.top + parseFloat(ps.borderTopWidth) - 1 || rect.bottom > pr.bottom - parseFloat(ps.borderBottomWidth) + 1) throw new Error('Fill escapes registered parent background bounds.');
  const parentColor = parseColor(ps.backgroundColor);
  if (!sameColor(parentColor, token(`--color-surface-${r.parentRole}`)) || ps.backgroundImage !== 'none' || ps.backgroundBlendMode !== 'normal' || ps.backgroundClip.includes('text')) throw new Error('Actual parent does not match the registered opaque semantic surface.');
  const scheme = target.closest('[data-hito-color-scheme]')?.getAttribute('data-hito-color-scheme') ?? (win.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  if (scheme !== 'light' && scheme !== 'dark') throw new Error('Unsupported scheme.');
  for (let e: HTMLElement | null = target; e; e = e.parentElement) { const s = win.getComputedStyle(e); if (s.opacity !== '1' || s.filter !== 'none' || s.mixBlendMode !== 'normal' || s.transform !== 'none' || s.backdropFilter !== 'none' || s.maskImage !== 'none' || s.clipPath !== 'none' || s.animationName !== 'none') throw new Error('Opacity/transforms/filters/blending contexts are unsupported.'); }
  for (const e of [target, ...target.querySelectorAll<HTMLElement>('*')]) for (const pseudo of ['::before', '::after']) { const p = win.getComputedStyle(e, pseudo); if (p.content !== 'none' && p.content !== 'normal' && p.content !== '') throw new Error('Generated painted content is unsupported.'); }
  const primary = token('--color-text-primary'), pairs: FillPair[] = [];
  const bounds = (b: DOMRect) => ({ start: Math.max(0, Math.min(1, (b.left - rect.left) / rect.width)), end: Math.max(0, Math.min(1, (b.right - rect.left) / rect.width)) });
  const walker = doc.createTreeWalker(target, 4); let node: Node | null;
  while ((node = walker.nextNode())) {
    if (!node.textContent?.trim()) continue;
    if (r.kind !== 'panel') throw new Error('Decorative target contains text.');
    const e = node.parentElement!, s = win.getComputedStyle(e), color = parseColor(s.color);
    if (!sameColor(color, primary)) throw new Error('Content must use the actual paired primary foreground.');
    const range = doc.createRange(); range.selectNodeContents(node);
    for (const b of range.getClientRects()) { if (b.width === 0 || b.height === 0) continue; if (b.left < rect.left - 1 || b.right > rect.right + 1 || b.top < rect.top - 1 || b.bottom > rect.bottom + 1) throw new Error('Rendered content escapes registered fill bounds.'); pairs.push({ kind: 'text', color, ...bounds(b) }); }
  }
  for (const e of target.querySelectorAll<HTMLElement>('*')) {
    const s = win.getComputedStyle(e);
    if ((s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') || s.backgroundImage !== 'none' || s.opacity !== '1' || s.filter !== 'none' || s.transform !== 'none' || s.mixBlendMode !== 'normal' || s.backdropFilter !== 'none' || s.maskImage !== 'none' || s.clipPath !== 'none' || s.animationName !== 'none') throw new Error('Nested painted/effect backgrounds are unsupported.');
  }
  for (const e of [target, ...(r.adjacent ?? [])]) {
    const s = win.getComputedStyle(e);
    if (e.ownerDocument !== doc || !e.isConnected) throw new Error('Adjacent context is not registered in this document.');
    for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) if (parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== 'none' && !/^rgba\([^)]*,\s*0\)$/.test(s[`border${side}Color`]) && s[`border${side}Color`] !== 'transparent') pairs.push({ kind: 'border', color: parseColor(s[`border${side}Color`]), start: 0, end: 1 });
    if (parseFloat(s.outlineWidth) > 0 && s.outlineStyle !== 'none') pairs.push({ kind: 'focus', color: parseColor(s.outlineColor), start: 0, end: 1 });
  }
  if (r.kind === 'panel' && !pairs.some(p => p.kind === 'text')) throw new Error('Panel needs visible paired text.');
  return Object.freeze({ scheme, parentRole: r.parentRole, parent: parentColor, accent: token(scheme === 'light' ? '--ref-color-brand-700' : '--ref-color-brand-300'), width: rect.width, height: rect.height, pairs: Object.freeze(pairs) });
}
export type FillControllerOptions = Readonly<{ onChange?: (snapshot: FillSnapshot) => void }>;
const owners = new WeakSet<HTMLElement>();
export function createStaticFillController(registration: FillRegistration, options: FillControllerOptions = {}) {
  if (options.onChange !== undefined && typeof options.onChange !== "function") throw new TypeError("Invalid fill observer.");
  registration = Object.freeze({ ...registration, adjacent: Object.freeze([...registration.adjacent]) });
  const { target } = registration, win = target.ownerDocument.defaultView!;
  if (owners.has(target)) throw new Error('Static fill target already has an owner.');
  const baselineImage = win.getComputedStyle(target).backgroundImage;
  const original = [...target.style].filter(n => n === 'background' || n.startsWith('background-')).map(n => [n, target.style.getPropertyValue(n), target.style.getPropertyPriority(n)] as const);
  let version = 0, disposed = false, appliedContext: string | undefined;
  let snapshot: FillSnapshot = Object.freeze({ status: 'baseline' });
  let settled = snapshot;
  const publish = (value: FillSnapshot) => { const next = Object.freeze(value); if (options.onChange) queueMicrotask(() => { if (!disposed && snapshot === next) options.onChange?.(next); }); return next; };
  const restore = () => { for (const n of [...target.style]) if (n === 'background' || n.startsWith('background-')) target.style.removeProperty(n); for (const [n, v, p] of original) target.style.setProperty(n, v, p); };
  const read = () => { if (baselineImage !== 'none') throw new Error('Original image/gradient backgrounds are unsupported.'); const context = measureStaticFill(registration); return { context, key: JSON.stringify(context) }; };
  const refresh = () => {
    if (disposed || !appliedContext) return snapshot;
    try { if (read().key === appliedContext) return snapshot; } catch { /* baseline on unsupported context */ }
    version++; appliedContext = undefined; restore(); snapshot = publish({ status: 'fallback', requested: snapshot.requested, reason: 'Measured context changed; baseline restored. Apply again to revalidate.' }); settled = snapshot; return snapshot;
  };
  const observer = new win.MutationObserver(refresh); observer.observe(target.ownerDocument.documentElement, { subtree: true, attributes: true, childList: true, characterData: true });
  const resize = new win.ResizeObserver(refresh); resize.observe(target); resize.observe(registration.parent);
  const media = win.matchMedia('(prefers-color-scheme: dark)'); media.addEventListener('change', refresh);
  win.addEventListener('resize', refresh); target.ownerDocument.addEventListener('focusin', refresh); target.ownerDocument.addEventListener('focusout', refresh); target.ownerDocument.addEventListener('load', refresh, true);
  owners.add(target);
  return {
    get snapshot() { return snapshot; }, refresh,
    async apply(input: FillSelection): Promise<FillApplyResult> {
      if (disposed) return { ok: false, code: 'disposed', snapshot, reason: 'Static fill controller disposed.' };
      refresh(); let chosen: FillSelection;
      try { chosen = selection(input); } catch (e) { return { ok: false, code: 'invalid', snapshot, reason: String(e instanceof Error ? e.message : e) }; }
      const request = ++version;
      if (chosen.recipe === 'none') { appliedContext = undefined; restore(); snapshot = publish({ status: 'baseline', requested: chosen }); settled = snapshot; return { ok: true, snapshot }; }
      let measured: ReturnType<typeof read>;
      try { measured = read(); } catch (e) { snapshot = publish({ ...settled, status: settled.applied ? 'applied' : 'fallback', requested: chosen, reason: String(e instanceof Error ? e.message : e) }); settled = snapshot; return { ok: false, code: 'unsupported', snapshot, reason: snapshot.reason }; }
      const previous = settled;
      snapshot = publish({ ...previous, status: 'pending', requested: chosen });
      await new Promise<void>(resolve => win.requestAnimationFrame(() => resolve()));
      if (disposed || request !== version) return { ok: false, cancelled: true, code: 'cancelled', snapshot };
      try { if (read().key !== measured.key) { restore(); appliedContext = undefined; snapshot = publish({ status: 'fallback', requested: chosen, reason: 'Context changed while validation was pending.' }); settled = snapshot; return { ok: false, code: 'failed-context', snapshot, reason: snapshot.reason }; } } catch (e) { restore(); appliedContext = undefined; snapshot = publish({ status: 'fallback', requested: chosen, reason: String(e instanceof Error ? e.message : e) }); settled = snapshot; return { ok: false, code: 'unsupported', snapshot, reason: snapshot.reason }; }
      const result = resolveStaticFill(chosen, measured.context);
      if (!result.ok) { snapshot = publish({ ...previous, requested: chosen, reason: result.reason }); settled = snapshot; return { ok: false, code: result.code, reason: result.reason, snapshot }; }
      const { backgroundColor, backgroundImage } = result.value;
      if (backgroundColor === null || backgroundImage === null || !win.CSS.supports('background-image', backgroundImage)) { snapshot = publish({ ...previous, requested: chosen, reason: 'Browser lacks fixed sRGB gradient support.' }); settled = snapshot; return { ok: false, code: 'unsupported', snapshot, reason: snapshot.reason }; }
      target.style.setProperty('background-color', backgroundColor); target.style.setProperty('background-image', backgroundImage);
      appliedContext = measured.key; snapshot = publish({ status: 'applied', requested: chosen, applied: chosen, context: measured.key }); settled = snapshot; return { ok: true, snapshot };
    },
    reset() { if (!disposed) { version++; appliedContext = undefined; restore(); snapshot = publish({ status: 'baseline' }); settled = snapshot; } return snapshot; },
    dispose() { if (!disposed) { version++; disposed = true; appliedContext = undefined; observer.disconnect(); resize.disconnect(); media.removeEventListener('change', refresh); win.removeEventListener('resize', refresh); target.ownerDocument.removeEventListener('focusin', refresh); target.ownerDocument.removeEventListener('focusout', refresh); target.ownerDocument.removeEventListener('load', refresh, true); restore(); owners.delete(target); snapshot = publish({ status: 'disposed' }); } },
  };
}
