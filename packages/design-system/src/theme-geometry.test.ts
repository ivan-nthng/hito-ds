import { afterEach, expect, it } from "vitest";
import { createGeometryController, createGeometryPreset, radiusPresets, layoutDensityPresets, type GeometryController } from "./theme-geometry";
let active: GeometryController | undefined;
afterEach(() => { active?.dispose(); active = undefined; document.documentElement.removeAttribute("style"); document.documentElement.removeAttribute("data-hito-layout-density"); });
it("applies supported pairs atomically, resets independently and leaves other axes intact", () => {
 const root=document.documentElement; root.dataset.hitoTheme="neutral";root.dataset.hitoColorScheme="dark";root.style.setProperty("--type-family-base","Example");
 active=createGeometryController(root);
 for(const density of layoutDensityPresets)for(const radius of radiusPresets){expect(active.apply({radius,density})).toEqual({ok:true,settings:{radius,density}});expect(root.style.getPropertyValue("--radius-scale")).toBe(String(radius));expect(root.dataset.hitoLayoutDensity).toBe(density);}
 active.apply({radius:1.25,density:"compact"});const previous=active.settings,styles=root.getAttribute("style");
 for(const input of [{radius:.9,density:"spacious"},{radius:NaN},{density:"unknown"},{radius:null},{tint:"blue"}]){expect(active.apply(input as never).ok).toBe(false);expect(active.settings).toBe(previous);expect(root.getAttribute("style")).toBe(styles);expect(root.dataset.hitoLayoutDensity).toBe("compact");}
 expect(active.resetRadius().settings).toEqual({radius:1,density:"compact"});active.apply({radius:.75});expect(active.resetDensity().settings).toEqual({radius:.75,density:"default"});expect(active.reset().settings).toEqual({radius:1,density:"default"});
 expect(root.dataset.hitoTheme).toBe("neutral");expect(root.dataset.hitoColorScheme).toBe("dark");expect(root.style.getPropertyValue("--type-family-base")).toBe("Example");
});
it("enforces root/single-owner scope and restores original bindings/priorities on dispose", () => {
 const root=document.documentElement;root.style.setProperty("--radius-scale","1.1","important");root.setAttribute("data-hito-layout-density","compact");
 expect(()=>createGeometryController(document.createElement("section"))).toThrow(/documentElement/);active=createGeometryController(root);expect(()=>createGeometryController(root)).toThrow(/already/);active.dispose();active.dispose();expect(root.style.getPropertyValue("--radius-scale")).toBe("1.1");expect(root.style.getPropertyPriority("--radius-scale")).toBe("important");expect(root.dataset.hitoLayoutDensity).toBe("compact");expect(active.apply({radius:.75}).ok).toBe(false);active=createGeometryController(root);
});
it("resolves only accepted pure recipes without mutating DOM or promising arbitrary settings", () => {
 const before=document.documentElement.outerHTML;expect(createGeometryPreset({radius:.75,density:"spacious"}).settings).toEqual({radius:.75,density:"spacious"});expect(document.documentElement.outerHTML).toBe(before);expect(()=>createGeometryPreset({density:"bad"} as never)).toThrow(/spacing/);expect(()=>createGeometryPreset({font:"Example"} as never)).toThrow(/Unsupported/);
});
