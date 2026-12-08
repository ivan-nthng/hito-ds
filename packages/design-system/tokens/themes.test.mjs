import "./palette-validation.test.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { themePresets, themeAxes } from "./themes.mjs";
import { registryEntries, registryWebAdapter } from "./registry.mjs";
import { readFile } from "node:fs/promises";
test("neutral overrides preserve owned CSS identities and resolved reference inputs", () => {
  const variables = new Set(registryEntries.flatMap(entry => entry.declaredCssVariables));
  for (const entry of themePresets.neutral.overrides) {
    assert.ok(variables.has(entry.cssVariable), entry.cssVariable);
    assert.ok(!/identity|success|warning|error|destructive/.test(entry.cssVariable));
    for (const mode of ["light", "dark"]) {
      assert.match(entry.modes[mode].referenceId, /^color\/(brand|basic|neutral)\//);
      assert.ok(entry.modes[mode].opacity > 0 && entry.modes[mode].opacity <= 1);
    }
  }
  for (const [name, target] of Object.entries(themePresets.neutral.aliases)) {
    assert.ok(variables.has(name) || registryWebAdapter.internalCompositionVariables.includes(name), name);
    assert.ok(variables.has(target), target);
  }
  assert.deepEqual(themePresets.inherited.overrides, []);
  assert.deepEqual(themeAxes.theme, ["neutral", "inherited"]);
});

test("input borders retain inherited hover and neutral overrides through nested scheme boundaries", async () => {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const tokens = await readFile(new URL("../src/tokens.css", import.meta.url), "utf8");
    const controls = await readFile(new URL("../src/components/input-frame/InputFrame.module.css", import.meta.url), "utf8");
    for (const scheme of ["light", "dark"]) {
      const page = await browser.newPage({ colorScheme: scheme });
      // Actual adapter and component CSS, including native hover; no copied token resolver.
      await page.setContent(`<style>${tokens}\n${controls}</style><main></main>`);
      const cases = [
        { path: [{ theme: "inherited", scheme }], neutral: false },
        { path: [{ theme: "neutral", scheme }], neutral: true },
        { path: [{}], neutral: false },
        { path: [{ theme: "neutral", scheme }, { theme: "inherited" }], neutral: false },
        { path: [{ theme: "inherited", scheme }, { theme: "neutral" }], neutral: true },
        { path: [{ theme: "neutral", scheme: scheme === "light" ? "dark" : "light" }, { scheme }], neutral: true },
        { path: [{ theme: "neutral", scheme }, { theme: "inherited" }, { scheme }], neutral: false },
      ];
      for (const { path, neutral } of cases) {
        await page.evaluate(path => {
          const main = document.querySelector("main"); main.replaceChildren();
          let parent = main;
          for (const context of path) {
            const node = document.createElement("div");
            if (context.theme) node.dataset.hitoTheme = context.theme;
            if (context.scheme) node.dataset.hitoColorScheme = context.scheme;
            parent.append(node); parent = node;
          }
          parent.innerHTML = '<div class="surface" data-appearance="outlined"><input class="input" aria-label="Sample"></div>';
        }, path);
        const frame = page.locator(".surface");
        const read = () => frame.evaluate(frame => {
          const probe = document.createElement("span"); frame.append(probe);
          const expected = {};
          for (const role of ["subtle", "default", "strong"]) {
            probe.style.borderColor = `var(--color-border-${role})`;
            expected[role] = getComputedStyle(probe).borderColor;
          }
          probe.remove();
          return { actual: getComputedStyle(frame).borderColor, expected };
        });
        await page.mouse.move(0, 0);
        await page.waitForTimeout(200);
        const rest = await read();
        await frame.hover();
        await page.waitForTimeout(200);
        const hover = await read();
        const label = `${scheme}/${JSON.stringify(path)}`;
        assert.equal(rest.actual, rest.expected[neutral ? "strong" : "subtle"], `${label} rest`);
        assert.equal(hover.actual, hover.expected[neutral ? "strong" : "default"], `${label} hover`);
        if (!neutral) assert.notEqual(rest.actual, hover.actual, `${label} inherited edge changes`);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

test("InputFrame active placeholder is a live semantic mode alias with native guards", async () => {
  const { inputFrameColorAliases } = await import("./component-input-frame.mjs");
  const { semanticTextColorRolesById } = await import("./semantic-text-colors.mjs");
  const alias = inputFrameColorAliases[0];
  assert.equal(inputFrameColorAliases.length, 1); assert(Object.isFrozen(alias.modes));
  assert.equal(alias.id, "component/input-frame/placeholder/active");
  assert.equal(alias.cssVariable, "--input-frame-placeholder-active-color");
  for (const [scheme, id] of Object.entries({ light: "color/text/muted", dark: "color/text/secondary" })) {
    assert.equal(alias.modes[scheme].referenceId, id);
    assert.equal(alias.modes[scheme].webValue, `var(${semanticTextColorRolesById[id].cssVariable})`);
    assert.equal(alias.modes[scheme].resolvedWebValue, semanticTextColorRolesById[id].modes[scheme].resolvedWebValue);
  }
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const tokens = await readFile(new URL("../src/tokens.css", import.meta.url), "utf8");
    const controls = await readFile(new URL("../src/components/input-frame/InputFrame.module.css", import.meta.url), "utf8");
    for (const scheme of ["light", "dark"]) {
      const page = await browser.newPage({ colorScheme: scheme });
      await page.setContent(`<style>${tokens}\n${controls}</style><main></main>`);
      for (const theme of ["inherited", "neutral"]) for (const nested of [false, true]) {
        await page.evaluate(({ scheme, theme, nested }) => {
          const main = document.querySelector("main");
          main.innerHTML = `<div data-hito-theme="${theme}" data-hito-color-scheme="${nested ? (scheme === "light" ? "dark" : "light") : scheme}">${nested ? `<div data-hito-color-scheme="${scheme}"></div>` : ""}</div>`;
          const root = nested ? main.firstElementChild.firstElementChild : main.firstElementChild;
          // Overrides at the existing token/theme boundary, not at an unsupported descendant scope.
          root.style.setProperty("--color-text-muted", "rgb(31, 43, 59)");
          root.style.setProperty("--color-text-secondary", "rgb(211, 223, 239)");
          root.innerHTML = `<span class="surface"><input class="input" id="active" placeholder="Active"></span>
            <span class="surface" data-disabled="true"><input class="input" disabled placeholder="Disabled"></span>
            <span class="surface" data-read-only="true"><input class="input" readonly placeholder="Readonly"></span>
            <span class="surface" data-loading="true"><input class="input" readonly placeholder="Loading"></span>
            <span class="surface"><input class="input" readonly placeholder="Unmarked readonly"></span>
            <span class="surface"><input class="input" disabled placeholder="Unmarked disabled"></span>
            <fieldset disabled><span class="surface"><input class="input" placeholder="Fieldset"></span></fieldset>
            <span class="surface"><span><input class="input" id="segment" placeholder="Nested segment"></span></span>`;
        }, { scheme, theme, nested });
        const values = await page.locator("input").evaluateAll(inputs => inputs.map(input => getComputedStyle(input, "::placeholder").color));
        const active = scheme === "light" ? "rgb(31, 43, 59)" : "rgb(211, 223, 239)";
        assert.deepEqual(values, [active, ...Array(6).fill("rgb(31, 43, 59)"), active], `${theme}/${scheme}/nested=${nested}`);
      }
      // System fallback on an unscoped document uses the same canonical scheme alias.
      await page.setContent(`<style>${tokens}\n${controls}</style><span class="surface"><input class="input" placeholder="System"></span>`);
      const result = await page.locator("input").evaluate(input => {
        const probe = document.createElement("span");
        probe.style.color = `var(--color-text-${matchMedia("(prefers-color-scheme: dark)").matches ? "secondary" : "muted"})`;
        input.parentElement.append(probe); const expected = getComputedStyle(probe).color; probe.remove();
        return { expected, actual: getComputedStyle(input, "::placeholder").color };
      });
      assert.equal(result.actual, result.expected); await page.close();
    }
  } finally { await browser.close(); }
});

test("inherited system-dark correction is exactly the admitted20 accent aliases", async () => {
  const { primaryOwnedProperties } = await import('./primary-theme.mjs');
  const css = await readFile(new URL('../src/tokens.css', import.meta.url), 'utf8');
  const block = css.match(/:root\[data-hito-theme="inherited"\]:not\(\[data-hito-color-scheme\]\)\s*\{([^}]+)\}/)?.[1];
  assert.ok(block, 'targeted inherited/system media rule');
  const names = [...block.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]);
  assert.equal(names.length, 20);
  assert.deepEqual(names.sort(), primaryOwnedProperties.filter(name => !name.startsWith('--ref-color-')).sort());
  assert.ok(names.every(name => name.includes('accent') || name === '--editable-text-editing-border'));
  assert.ok(!names.includes('--elevation-tint-ambient-accent'));
  assert.match(block, /--button-primary-accent-background-default:\s*var\(--ref-color-brand-400\)/);
  assert.match(block, /--color-foreground-on-accent-strong:\s*var\(--ref-color-neutral-950\)/);
  assert.ok(css.indexOf('@media (prefers-color-scheme: dark)', css.indexOf('/* HITO-001 generated theme adapter')) < css.indexOf(block));
});

test("seven private tint carriers preserve fallback paint and resolve through nested scheme boundaries", async () => {
  const { chromium } = await import("playwright");
  const tokens = await readFile(new URL("../src/tokens.css", import.meta.url), "utf8");
  const frameCSS = await readFile(new URL("../src/components/input-frame/InputFrame.module.css", import.meta.url), "utf8");
  const roles = ["--color-surface-canvas", "--color-surface-base", "--color-surface-raised", "--color-surface-overlay",
    "--color-text-secondary", "--color-text-muted", "--hito-input-rest-border"];
  const names = ["surface-canvas", "surface-base", "surface-raised", "surface-overlay", "text-secondary", "text-muted", "input-rest-border"];
  const carriers = names.map(name => "--hito-tint-" + name);
  const wrapper = /^(\s*)(--[\w-]+): var\((--hito-tint-[\w-]+), ([^;]+)\);/gm;
  const wrapped = new Map();
  const boundary = /^  @supports \(color: light-dark\(white, black\)\) \{\n    :root, \[data-hito-color-scheme\] \{[^}]+\}\n  \}\n/m;
  assert.match(tokens,boundary);
  const original = tokens.replace(boundary,"").replace(wrapper, (_, indent, name, carrier, fallback) => {
    wrapped.set(name, carrier);
    return `${indent}${name}: ${fallback};`;
  });
  assert.deepEqual([...wrapped].sort(), roles.map((name, index) => [name, carriers[index]]).sort());
  const fence = /^ {2,4}\[data-hito-standard-tint-boundary\], \[data-hito-standard-tint-boundary\] \[data-hito-color-scheme\], \[data-hito-standard-tint-boundary\] \[data-hito-theme\] \{([^}]+)\}/gm;
  const carrierDeclarations = /(--hito-tint-[\w-]+)\s*:\s*([^;]+);/g;
  const fencedRules = [...tokens.matchAll(fence)];
  assert.equal(fencedRules.length, 2);
  const resets = carriers.map(carrier => [carrier, "initial"]).sort();
  for (const [, declarations] of fencedRules) {
    assert.deepEqual([...declarations.matchAll(carrierDeclarations)].map(([, name, value]) => [name, value.trim()]).sort(), resets);
  }
  assert(!/--hito-tint-[\w-]+\s*:/.test(tokens.replace(fence, "")), "Carriers may only be reset at the opaque boundary");
  const contexts = [
    { name:"root", path:[] },
    { name:"inherited", path:[{theme:"inherited"}] },
    { name:"neutral", path:[{theme:"neutral"}] },
    { name:"nested-light", path:[{theme:"neutral",scheme:"dark"},{scheme:"light"}] },
    { name:"nested-dark", path:[{theme:"neutral",scheme:"light"},{scheme:"dark"}] },
    { name:"nested-inherited", path:[{theme:"neutral",scheme:"light"},{theme:"inherited",scheme:"dark"}] },
    { name:"nested-neutral", path:[{theme:"inherited",scheme:"dark"},{theme:"neutral",scheme:"light"}] },
  ];
  const browser = await chromium.launch();
  try {
    for (const scheme of ["light","dark"]) {
      const page = await browser.newPage({colorScheme:scheme,reducedMotion:"reduce"});
      const mount = async css => {
        await page.setContent(`<style>${css}\n${frameCSS}</style><main></main>`);
        await page.evaluate(contexts => {
          const main = document.querySelector("main");
          for (const {name,path} of contexts) {
            let parent = main;
            for (const {theme,scheme} of path) {
              const scope = document.createElement("div");
              if (theme) scope.dataset.hitoTheme = theme;
              if (scheme) scope.dataset.hitoColorScheme = scheme;
              parent.append(scope);
              parent = scope;
            }
            const probe = document.createElement("div");
            probe.dataset.probe = name;
            probe.innerHTML = '<div class="surface" data-appearance="outlined"><input class="input" placeholder="Sample"></div>';
            parent.append(probe);
          }
        }, contexts);
      };
      const read = () => page.locator("[data-probe]").evaluateAll((probes, roles) => probes.map(probe => {
        const style = getComputedStyle(probe);
        const frame = probe.querySelector(".surface");
        const ink = document.createElement("span");
        probe.append(ink);
        const colors = roles.map(role => {
          ink.style.color = `var(${role}, rgb(1, 2, 3))`;
          return getComputedStyle(ink).color;
        });
        ink.remove();
        return { name:probe.dataset.probe, colors, border:getComputedStyle(frame).borderTopColor,
          placeholder:getComputedStyle(frame.firstElementChild, "::placeholder").color,
          effectiveScheme:style.colorScheme };
      }), roles);
      await mount(original);
      const baseline = await read();
      await mount(tokens);
      assert.deepEqual(await read(),baseline,`${scheme} no-carrier paint`);
      const light = roles.map((_,i) => `rgb(${20+i}, 60, 100)`);
      const dark = roles.map((_,i) => `rgb(${120+i}, 160, 200)`);
      await page.evaluate(({carriers,light,dark}) => {
        carriers.forEach((name,i) => document.documentElement.style.setProperty(name,`light-dark(${light[i]}, ${dark[i]})`));
      }, {carriers,light,dark});
      const tinted = await read();
      for (const row of tinted) {
        const isDark = row.effectiveScheme === "dark" || (row.effectiveScheme === "light dark" && scheme === "dark");
        const selected = isDark ? dark : light;
        const fallback = baseline.find(item => item.name === row.name);
        assert.deepEqual(row.colors,row.name === "root" ? [...selected.slice(0,6),fallback.colors[6]] : selected,row.name);
        assert.equal(row.border,row.name === "root" ? fallback.border : selected[6],row.name);
        assert.equal(row.placeholder,selected[isDark ? 4 : 5],row.name);
      }
      await page.evaluate(() => {
        document.querySelector('[data-probe="nested-dark"]').parentElement.style.setProperty("--color-text-secondary","rgb(1, 2, 3)","important");
        document.documentElement.style.setProperty("--color-surface-canvas","rgb(4, 5, 6)","important");
      });
      const blocked = await read();
      assert.equal(blocked.find(row => row.name === "nested-dark").colors[4],"rgb(1, 2, 3)");
      assert.equal(blocked.find(row => row.name === "nested-dark").placeholder,"rgb(1, 2, 3)");
      assert.equal(blocked.find(row => row.name === "root").colors[0],"rgb(4, 5, 6)");
      await page.evaluate(carriers => carriers.forEach(name => document.documentElement.style.removeProperty(name)),carriers);
      const off = await read();
      assert.equal(off.find(row => row.name === "nested-dark").colors[4],"rgb(1, 2, 3)");
      assert.equal(off.find(row => row.name === "root").colors[0],"rgb(4, 5, 6)");
      const overrides = await page.evaluate(() => [
        [document.documentElement, "--color-surface-canvas"],
        [document.querySelector('[data-probe="nested-dark"]').parentElement, "--color-text-secondary"],
      ].map(([node,name]) => [node.style.getPropertyValue(name),node.style.getPropertyPriority(name)]));
      assert.deepEqual(overrides,[["rgb(4, 5, 6)","important"],["rgb(1, 2, 3)","important"]]);
      await page.evaluate(() => {
        document.querySelector('[data-probe="nested-dark"]').parentElement.style.removeProperty("--color-text-secondary");
        document.documentElement.style.removeProperty("--color-surface-canvas");
      });
      assert.deepEqual(await read(),baseline,`${scheme} off restores fallback paint`);
      for (const theme of ["neutral","inherited"]) {
        const markRoot = () => page.evaluate(({theme,scheme}) => {
          document.documentElement.dataset.hitoTheme = theme;
          document.documentElement.dataset.hitoColorScheme = scheme;
        }, {theme,scheme});
        await mount(original);
        await markRoot();
        const rootBaseline = (await read()).find(row => row.name === "root");
        await mount(tokens);
        await markRoot();
        assert.deepEqual((await read()).find(row => row.name === "root"),rootBaseline);
        await page.evaluate(({carriers,light,dark}) => {
          carriers.forEach((name,i) => document.documentElement.style.setProperty(name,`light-dark(${light[i]}, ${dark[i]})`));
        }, {carriers,light,dark});
        const marked = (await read()).find(row => row.name === "root");
        assert.deepEqual(marked.colors,scheme === "dark" ? dark : light,theme);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
