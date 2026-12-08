import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useEffect, useId, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { createGeometryController, createGeometryPreset, layoutDensityPresets, radiusPresets, type GeometryController, type GeometrySettings, type GeometryUpdateResult } from "@hito-ds/react/geometry";
import { createFontController, type FontController, type FontSnapshot } from "@hito-ds/react/fonts";
import { createStaticFillController, type FillSelection } from "@hito-ds/react/fills";
import { createThemeConfigController, type ThemeConfigSnapshot } from "@hito-ds/react/theme-config";
import { Switch } from "../components/Switch/Switch";
import { Radio } from "../components/Radio/Radio";
import { RoundPlayButton } from "../components/Media/Media";
import { generatePalette } from "../../tokens/generate-palette.mjs";
import { createPalettePreview, updatePalettePreview } from "../../tokens/palette-preview.mjs";
import { expect, userEvent, waitFor } from "storybook/test";
import { Text } from "../components/Text/Text";
import { Surface } from "../components/Surface/Surface";
import { Button } from "../components/Button/Button";
import { Field } from "../components/Field/Field";
import { TextInput } from "../components/TextInput/TextInput";
import { Checkbox } from "../components/Checkbox/Checkbox";
import { Card, CardHeader } from "../components/Card/Card";
import styles from "./NeutralPilot.module.css";

function RadiusPreview({ children }: { children: ReactNode }) {
  const controller = useRef<GeometryController | null>(null);
  const [state, setState] = useState<GeometryUpdateResult>(() => ({ ok: true, settings: createGeometryPreset().settings }));
  useEffect(() => {
    const active = createGeometryController(); controller.current = active;
    setState({ ok: true, settings: active.settings });
    return () => { active.dispose(); controller.current = null; };
  }, []);
  const apply = (input: Partial<GeometrySettings>) => { if (controller.current) setState(controller.current.apply(input)); };
  return <>
    <div className={styles.presetControls} role="group" aria-label="Corners">
      {radiusPresets.map(scale => <Button key={scale} variant="secondary" intent="neutral" aria-pressed={state.settings.radius === scale} onClick={() => apply({ radius: scale })}>{scale === .75 ? "Sharper" : scale === 1 ? "Default corners" : "Softer"}</Button>)}
      <Button variant="ghost" intent="neutral" onClick={() => apply({ radius: 1 })}>Reset corners</Button>
      <Text role="status" data-radius-preset={state.settings.radius} data-layout-density={state.settings.density}>Corners {state.settings.radius} · spacing {state.settings.density}</Text>
      {!state.ok ? <Text role="alert">{state.error} Last valid geometry retained.</Text> : null}
    </div>
    <div className={styles.presetControls} role="group" aria-label="Layout spacing">
      {layoutDensityPresets.map(density => <Button key={density} variant="secondary" intent="neutral" aria-pressed={state.settings.density === density} onClick={() => apply({ density })}>{density === "compact" ? "Compact spacing" : density === "default" ? "Default spacing" : "Spacious spacing"}</Button>)}
      <Button variant="ghost" intent="neutral" onClick={() => apply({ density: "default" })}>Reset spacing</Button>
      <Button variant="ghost" intent="neutral" onClick={() => apply({ radius: 1, density: "default" })}>Reset both</Button>
    </div>
    {children}
  </>;
}
// Registration belongs to this Storybook application, not to the DS adapter.
async function registeredFaces({ family, requirements, signal }: Parameters<import("@hito-ds/react/fonts").FontRequest["ready"]>[0]) {
  const faces = [...document.fonts].filter(face => face.family.replace(/["']/g, "") === family && face.style === "normal");
  if (!requirements.weights.every(weight => faces.some(face => { const range = face.weight.split(/\s+/).map(Number); return weight >= range[0] && weight <= (range[1] ?? range[0]); }))) return { ready: false, reason: "Required registered weights are missing." };
  await Promise.all(faces.map(face => face.load()));
  return { ready: !signal.aborted && faces.length > 0 && faces.every(face => face.status === "loaded") };
}
function FontPreview({ children }: { children: ReactNode }) {
  const anchor = useRef<HTMLDivElement>(null), controller = useRef<FontController | null>(null);
  const [snapshot, setSnapshot] = useState<FontSnapshot>();
  useEffect(() => {
    const target = anchor.current?.closest<HTMLElement>("[data-hito-theme]") ?? document.documentElement;
    const active = createFontController(target, { onChange: setSnapshot }); controller.current = active;
    setSnapshot(active.snapshot);
    return () => { active.dispose(); controller.current = null; };
  }, []);
  const select = (missingMono = false) => controller.current?.select({
    base: { family: "Poppins", coverage: { weights: [400, 500, 600, 700], scripts: ["latin", "latin-ext"] }, ready: registeredFaces },
    display: { family: "Instrument Sans", coverage: { weights: [400, 500, 600, 700], scripts: ["latin", "latin-ext"] }, ready: registeredFaces },
    mono: { family: "Fira Mono", coverage: { weights: [400, 500, 700], scripts: ["latin", "latin-ext"], tabularNumerals: true }, requires: { weights: missingMono ? [400, 600] : [400] }, ready: registeredFaces },
  });
  return <><div ref={anchor} className={styles.presetControls} role="group" aria-label="Fonts">
    <Button variant="secondary" intent="neutral" onClick={() => void select()}>Use registered fonts</Button>
    <Button variant="secondary" intent="neutral" onClick={() => void select(true)}>Missing mono 600</Button>
    <Button variant="ghost" intent="neutral" onClick={() => controller.current?.reset()}>Reset fonts</Button>
    <Text role="status" aria-label="Font status">{snapshot ? Object.entries(snapshot.slots).map(([slot, value]) => `${slot}: ${value.status}${value.reason ? ` (${value.reason})` : ""}`).join(" · ") : "Default fonts"}</Text>
  </div>{children}</>;
}
function FillSample({ managed = false }: { managed?: boolean }) {
  const id = useId(), controller = useRef<ReturnType<typeof createStaticFillController> | null>(null);
  const [status, setStatus] = useState("baseline");
  useEffect(() => {
    if (managed) return;
    const target = document.getElementById(id)!;
    const active = createStaticFillController({ target, parent: target.parentElement!, parentRole: "base", kind: "panel", adjacent: [] }, { onChange: value => setStatus(value.reason ? `${value.status}: ${value.reason}` : value.status) });
    controller.current = active;
    return () => { active.dispose(); controller.current = null; };
  }, [id, managed]);
  const apply = async (selection: FillSelection) => {
    await document.fonts.ready;
    const result = await controller.current?.apply(selection);
    if (result) setStatus(result.ok ? result.snapshot.status : `${result.code}: ${result.reason}`);
  };
  if (managed) return <Surface data-theme-config-fill="panel" className={styles.subtle}><Text>Contextual subtle surface</Text></Surface>;
  return <><div className={styles.presetControls} role="group" aria-label="Static fill">
    <Button variant="secondary" intent="neutral" onClick={() => void apply({ recipe: "accent-fill" })}>Accent fill</Button>
    <Button variant="secondary" intent="neutral" onClick={() => void apply({ recipe: "accent-fade" })}>Accent fade</Button>
    <Button variant="ghost" intent="neutral" onClick={() => { controller.current?.reset(); setStatus("baseline"); }}>Reset fill</Button>
    <Text role="status" aria-label="Fill status">{status}</Text>
  </div><Surface id={id} className={styles.subtle}><Text>Contextual subtle surface</Text></Surface></>;
}
function ConfigPreview({ children }: { children: ReactNode }) {
  const anchor = useRef<HTMLDivElement>(null), controller = useRef<ReturnType<typeof createThemeConfigController> | null>(null);
  const [snapshot, setSnapshot] = useState<ThemeConfigSnapshot>();
  useEffect(() => {
    const target = anchor.current!.querySelector<HTMLElement>('[data-theme-config-fill="panel"]')!;
    const active = createThemeConfigController(document.documentElement, {
      fontReady: { base: registeredFaces, display: registeredFaces, mono: registeredFaces },
      fillTargets: { panel: { target, parent: target.parentElement!, parentRole: "base", kind: "panel", adjacent: [] } },
    }, { onChange: setSnapshot });
    controller.current = active; setSnapshot(active.snapshot);
    return () => { active.dispose(); controller.current = null; };
  }, []);
  const apply = async (primary?: string) => {
    await document.fonts.ready;
    await controller.current?.apply({ version: 1, ...(primary ? { colors: { primary } } : {}), geometry: { radius: .75, density: "compact" }, fills: { panel: { recipe: "accent-fade" } } });
  };
  return <div ref={anchor}><div className={styles.presetControls} role="group" aria-label="Shared config">
    <Button variant="secondary" intent="neutral" onClick={() => void apply()}>Apply shared config</Button>
    <Button variant="secondary" intent="neutral" onClick={() => void apply("#2563EB")}>Primary blue</Button>
    <Button variant="secondary" intent="neutral" onClick={() => void apply("#FACC15")}>Primary yellow</Button>
    <Button variant="secondary" intent="neutral" onClick={() => void apply("#111827")}>Primary ink</Button>
    <Button variant="ghost" intent="neutral" onClick={() => controller.current?.reset("primary")}>Reset primary</Button>
    <Button variant="ghost" intent="neutral" onClick={() => controller.current?.reset()}>Reset shared config</Button>
    <Text role="status" aria-label="Shared config status">{snapshot ? `radius: ${snapshot.radius.status} · panel: ${snapshot.fills.panel?.status ?? "baseline"} · primary: ${snapshot.primary.status} ${snapshot.primaryReport?.seed ?? ""}${snapshot.primary.reason ? ` (${snapshot.primary.reason})` : ""}` : "baseline"}</Text>
  </div>{children}</div>;
}
const defaultRadiusPreview = createGeometryPreset();
function Pilot({ sharedConfig = false }: { sharedConfig?: boolean }) {
  const errorId = useId();
  return <Surface className={styles.pilot} style={{ "--pilot-concentric-fallback": defaultRadiusPreview.styles["--pilot-concentric-radius"], "--pilot-separated-fallback": defaultRadiusPreview.styles["--pilot-separated-radius"] } as CSSProperties}>
    <Text as="h1" variant="heading-lg">Workspace preferences</Text>
    <Text>One shared composition, with independent theme and color scheme.</Text>
    <Card size="comfortable" className={styles.stack}>
      <CardHeader title="Project details" />
      <Field label="Project name" hint="Visible to everyone in your workspace.">
        {({ controlProps }) => <TextInput {...controlProps} defaultValue="North studio" />}
      </Field>
      <Field label="Contact email" error="Enter a valid email address.">
        {({ controlProps }) => <TextInput {...controlProps} defaultValue="studio@" />}
      </Field>
      <Field label="Workspace ID" hint="Managed by your administrator.">
        {({ controlProps }) => <TextInput {...controlProps} disabled defaultValue="workspace-001" />}
      </Field>
      <Checkbox label="Send project updates" defaultChecked />
      <Checkbox label="Include archived projects" />
      <Checkbox label="Some projects selected" indeterminate />
      <Checkbox label="Managed preference" disabled defaultChecked />
      <div className={styles.row}>
        <Button variant="primary" intent="accent">Save changes</Button>
        <Button variant="secondary" intent="neutral">Cancel</Button>
        <Button variant="soft" intent="accent">Preview</Button>
        <Button variant="ghost" intent="neutral" disabled>Unavailable</Button>
      </div>
    </Card>
    <Card className={styles.stack}>
      <CardHeader title="Control sizes" />
      <div className={styles.row}>{(["sm", "md", "lg", "xl"] as const).map(size => <Button key={size} variant="primary" intent="accent" size={size}>{size.toUpperCase()}</Button>)}</div>
      <div className={styles.row}><Checkbox label="Small checkbox" size="sm" /><Checkbox label="Base checkbox" size="base" /><Switch label="Radius invariant switch" defaultChecked /><Radio label="Radius invariant radio" defaultChecked /><RoundPlayButton aria-label="Radius invariant circle" /></div>
      <div className={styles.row}>{(["primary", "secondary", "soft", "ghost"] as const).map(variant => <Button key={variant} variant={variant} intent="accent">{variant}</Button>)}</div>
      <div className={styles.row}><Button variant="primary" intent="accent" loading>Saving</Button><Button variant="primary" intent="accent" icon="general/check" aria-label="Confirm" /><Button variant="secondary" intent="neutral" leadingIcon="general/check">Apply</Button></div>
      {(["sm", "md", "lg", "xl"] as const).map(size => <Field key={size} label={`Empty ${size} field`} labelSize="sm" required hint="Required project value.">{({ controlProps }) => <TextInput {...controlProps} size={size} placeholder="Enter a value" />}</Field>)}
      <Field label="Read only value">{({ controlProps }) => <TextInput {...controlProps} readOnly defaultValue="Reference value" />}</Field>
      <Checkbox label="Unavailable selection" disabled />
      <Checkbox label="Unavailable partial selection" disabled indeterminate />
      <Checkbox label="Required confirmation" aria-invalid="true" aria-describedby={errorId} />
      <Text id={errorId} variant="body-sm" className={styles.error}>Confirm this preference to continue.</Text>
      <Text variant="body-sm" className={styles.secondary}>Secondary supporting text</Text>
      <Text variant="label-base" className={styles.muted}>Muted label</Text>
      <Text variant="ui-md">Interface text</Text>
      <Text variant="data-base">workspace-001 · explicit monospace data</Text>
      <Surface className={styles.raised} data-radius-parent="separated"><Surface className={styles.separatedChild} data-radius-child="separated"><Text>Raised surface</Text></Surface></Surface>
      <FillSample managed={sharedConfig} />
      <Surface className={styles.accent}><Text className={styles.onAccent}>Strong accent surface</Text></Surface>
      <Surface className={styles.accentSubtle}><Text>Subtle accent surface</Text></Surface>
      <Card size="compact" layout="fixed" elevation="raised" data-radius-parent="concentric"><Surface className={styles.concentricChild} data-radius-child="concentric"><CardHeader title="Compact raised card" /></Surface></Card>
    </Card>
  </Surface>;
}
const meta = { title: "Start here/Neutral pilot", component: Pilot, tags: ["test", "context-matrix"], parameters: { layout: "fullscreen" } } satisfies Meta<typeof Pilot>;
export default meta;
type Story = StoryObj<typeof meta>;
export const SharedPilot: Story = {
  render: () => <RadiusPreview><FontPreview><Pilot /></FontPreview></RadiusPreview>,
  play: async ({ canvas }) => {
    const name = canvas.getByRole("textbox", { name: "Project name" });
    await userEvent.clear(name);
    await userEvent.type(name, "Shared theme preview");
    await expect(name).toHaveValue("Shared theme preview");
    const updates = canvas.getByRole("checkbox", { name: "Send project updates" });
    await userEvent.click(updates);
    await expect(updates).not.toBeChecked();
    await expect(canvas.getByRole("textbox", { name: "Contact email" })).toHaveAttribute("aria-invalid", "true");
    await expect(canvas.getByRole("button", { name: "Unavailable" })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "Accent fade" }));
    await waitFor(() => expect(canvas.getByLabelText("Fill status")).toHaveTextContent("applied"));
    await userEvent.click(canvas.getByRole("button", { name: "Reset fill" }));
    await expect(canvas.getByLabelText("Fill status")).toHaveTextContent("baseline");
    await userEvent.click(canvas.getByRole("button", { name: "Use registered fonts" }));
    await waitFor(() => expect(canvas.getByLabelText("Font status")).toHaveTextContent("base: ready · display: ready · mono: ready"));
    await userEvent.click(canvas.getByRole("button", { name: "Missing mono 600" }));
    await expect(canvas.getByLabelText("Font status")).toHaveTextContent("mono: fallback (Missing declared weights: 600.)");
    await userEvent.click(canvas.getByRole("button", { name: "Reset fonts" }));
    await expect(canvas.getByLabelText("Font status")).toHaveTextContent("base: default · display: default · mono: default");
  },
};
export const ThemeMatrix: Story = { render: () => <RadiusPreview><div className={styles.matrix}>{(["neutral", "inherited"] as const).flatMap(theme => (["light", "dark"] as const).map(scheme => <section key={`${theme}-${scheme}`} data-hito-theme={theme} data-hito-color-scheme={scheme} aria-label={`${theme} ${scheme}`}><Text as="h2" variant="heading-sm">{theme} · {scheme}</Text><FontPreview><Pilot /></FontPreview></section>))}</div></RadiusPreview> };

const standardPreview = createPalettePreview(generatePalette("#2563EB"));
function GeneratedPreview({ seed }: { seed: string }) {
  const [state, setState] = useState(() => ({ seed, ...updatePalettePreview(generatePalette(seed), standardPreview) }));
  useEffect(() => {
    setState(previous => previous.seed === seed ? previous :
      { seed, ...updatePalettePreview(generatePalette(seed), previous.preview) });
  }, [seed]);
  const preview = state.preview;
  if (!preview?.ok) return <Text role="alert">No valid standard preview.</Text>;
  return <>
    {state.error ? <Text role="alert">{state.error.code}: {state.error.message} Last valid preview retained.</Text> : null}
    <div className={styles.matrix}>{(["light", "dark"] as const).map(scheme => {
      const report = preview.schemes[scheme];
      return <section key={scheme} data-generated-preview={scheme} data-preview-seed={preview.seed}
        data-hito-theme="neutral" data-hito-color-scheme={scheme} style={report.styles as CSSProperties}
        aria-label={`${preview.seed} ${scheme}`}>
        <Text as="h2" variant="heading-sm">{preview.seed} · seed step {preview.anchorStep} · {scheme}</Text>
        <Text>Standard mapping · fill {report.fill.reference}: {report.fill.color} · foreground {report.foreground}</Text>
        <Text role="status">{report.verdict} · {report.validation.length} required pair checks · {preview.changedShades.length} changed shades · {report.changedRoles.length} changed roles</Text>
        <details><summary>Actual previous → next assignments and checks</summary>
          <pre>{JSON.stringify({ mapping: preview.mapping, shades: preview.shades, changedShades: preview.changedShades,
            changedRoles: report.changedRoles, validation: report.validation }, null, 2)}</pre>
        </details>
        <Pilot />
      </section>;
    })}</div>
  </>;
}
type PaletteStory = StoryObj<{ seed: string }>;
const generated = { render: (args: { seed: string }) => <GeneratedPreview {...args} />,
  argTypes: { seed: { control: "text" as const, description: "Opaque #RRGGBB; invalid/unsupported output retains the last valid preview." } },
};
export const GeneratedBlue: PaletteStory = { ...generated, args: { seed: "#2563EB" } };
export const GeneratedYellow: PaletteStory = { ...generated, args: { seed: "#FACC15" } };
export const GeneratedInk: PaletteStory = { ...generated, args: { seed: "#111827" } };

export const SharedConfiguration: Story = {
  render: () => <ConfigPreview><Pilot sharedConfig /></ConfigPreview>,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Apply shared config" }));
    await waitFor(() => expect(canvas.getByLabelText("Shared config status")).toHaveTextContent("radius: applied · panel: applied"));
    await userEvent.click(canvas.getByRole("button", { name: "Primary yellow" }));
    await waitFor(() => expect(canvas.getByLabelText("Shared config status")).toHaveTextContent("primary: applied #FACC15"));
    await userEvent.click(canvas.getByRole("button", { name: "Reset primary" }));
    await waitFor(() => expect(canvas.getByLabelText("Shared config status")).toHaveTextContent("primary: baseline"));
    await userEvent.click(canvas.getByRole("button", { name: "Reset shared config" }));
    await waitFor(() => expect(canvas.getByLabelText("Shared config status")).toHaveTextContent("radius: baseline · panel: baseline"));
  },
};
