import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSecondaryController, checkSecondaryEligibility } from './theme-secondary-controller';
import { createThemeConfigController, resolveThemeConfig } from './theme-config';
import { secondaryOwnedProperties } from '../tokens/secondary-accent.mjs';
const root = document.documentElement;
afterEach(() => { vi.restoreAllMocks(); root.removeAttribute('style'); root.removeAttribute('data-hito-theme'); root.removeAttribute('data-hito-color-scheme'); });
describe('secondary shared configuration boundaries', () => {
  it('normalizes missing/off drafts and rejects incomplete/unknown/enabled invalid shapes', () => {
    expect(resolveThemeConfig()).toMatchObject({ok:true,config:{colors:{secondary:{enabled:false,seed:null}}}});
    expect(resolveThemeConfig({colors:{secondary:{enabled:false,seed:'unfinished draft'}}})).toMatchObject({ok:true,config:{colors:{secondary:{enabled:false,seed:'unfinished draft'}}}});
    for (const secondary of [null, {}, {enabled:false}, {seed:null}, {enabled:1,seed:null}, {enabled:true,seed:null}, {enabled:true,seed:'#fff'}, {enabled:false,seed:null,unknown:1}]) expect(resolveThemeConfig({colors:{secondary}})).toMatchObject({ok:false,code:'invalid'});
    expect(resolveThemeConfig({colors:{secondary:{enabled:true,seed:'#ffd500'}}})).toMatchObject({ok:true});
  });
  it('is inert on construction and exactly restores all19 inline values/priorities', () => {
    secondaryOwnedProperties.forEach((name: string, i: number) => root.style.setProperty(name, `draft-${i}`, i % 2 ? 'important' : ''));
    const before = root.getAttribute('style'); const helper = createSecondaryController(root);
    expect(root.getAttribute('style')).toBe(before); expect(helper.report).toBeUndefined();
    expect(helper.apply('#ffd500')).toMatchObject({ok:false,error:{code:'UNSUPPORTED_CONTEXT'}});
    helper.dispose(); expect(root.getAttribute('style')).toBe(before);
  });
  it('refuses unsupported enable without publishing or cancelling an existing pending font request', async () => {
    const onChange = vi.fn(); const controller = createThemeConfigController(root, {fontReady:{base:()=>new Promise<never>(()=>{})}}, {onChange});
    try {
      const pending = controller.apply({fonts:{base:{family:'Poppins',coverage:{weights:[400,500,600,700],scripts:['latin']}}}});
      await Promise.resolve(); await Promise.resolve(); onChange.mockClear();
      const before = controller.snapshot, html = root.outerHTML;
      const result = await controller.apply({colors:{secondary:{enabled:true,seed:'#ffd500'}}});
      expect(result).toMatchObject({accepted:false,cancelled:false,code:'unsupported'}); expect(result.snapshot).toBe(before);
      expect(root.outerHTML).toBe(html); expect(onChange).not.toHaveBeenCalled(); expect(controller.snapshot.fonts.base.status).toBe('pending');
      controller.reset('fonts'); expect((await pending).cancelled).toBe(true);
    } finally { controller.dispose(); }
  });
  it('disabled draft never generates a palette; secondary reset clears only its draft and all/dispose restore baseline', async () => {
    const controller = createThemeConfigController(root);
    try {
      const result = await controller.apply({preset:'inherited',scheme:'dark',geometry:{radius:.75,density:'compact'},colors:{secondary:{enabled:false,seed:'not a color'}}});
      expect(result.accepted).toBe(true); expect(result.snapshot.secondary).toMatchObject({status:'applied',requested:{enabled:false,seed:'not a color'},applied:{enabled:false,seed:null}});
      expect(result.snapshot.secondaryReport).toBeUndefined(); expect(secondaryOwnedProperties.every((n: string)=>!root.style.getPropertyValue(n))).toBe(true);
      controller.reset('secondary'); expect(controller.snapshot.requested?.colors.secondary).toEqual({enabled:false,seed:null});
      expect(root.getAttribute('data-hito-theme')).toBe('inherited'); expect(controller.snapshot.radius.applied).toBe(.75);
      controller.reset(); expect(root.hasAttribute('data-hito-theme')).toBe(false);
    } finally { controller.dispose(); }
  });
  it('removes ephemeral probes when native measurement fails', () => {
    root.setAttribute('data-hito-theme','neutral'); const count=root.childElementCount;
    expect(checkSecondaryEligibility(root,'neutral')).toMatchObject({code:'UNSUPPORTED_CONTEXT'}); expect(root.childElementCount).toBe(count);
  });
});
