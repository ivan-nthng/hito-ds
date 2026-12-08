import { describe, expect, it } from 'vitest';
import { resolveSecondaryTheme } from './theme-secondary';
describe('pure secondary foundation', () => {
  it('returns frozen scoped styles without touching the document or implying application', () => {
    const before=document.documentElement.style.cssText;
    const result=resolveSecondaryTheme('#FACC15');
    expect(result.ok).toBe(true);
    if(!result.ok)throw new Error('Expected bounded fixture');
    expect(Object.keys(result.styles)).toHaveLength(19);
    expect(result.report.scope.preset).toBe('neutral');
    expect(result.report.scope.application).toContain('none');
    expect(result.report.validation.required).toBe(896);
    expect(Object.isFrozen(result.report.schemes.dark.roles)).toBe(true);
    expect(document.documentElement.style.cssText).toBe(before);
  });
  it('returns exact unsafe pairs with no applicable style result', () => {
    const result=resolveSecondaryTheme('#003366');expect(result.ok).toBe(false);
    if(result.ok)throw new Error('Unsafe seed must reject');
    expect(result.error.code).toBe('COMPANION_CONTRAST_FAILED');
    expect(result.error.pairs?.some(p=>p.required&&p.ratio<p.minimum)).toBe(true);
  });
});
