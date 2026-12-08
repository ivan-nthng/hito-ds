import { resolveSecondaryPalette } from '../tokens/secondary-accent.mjs';
export type SecondaryThemePair = Readonly<{
  scheme: 'light' | 'dark'; parentId: string; state: string; variant?: string;
  category: string; foregroundId?: string; fillId?: string | null; borderId?: string;
  foreground: string | readonly number[]; background: string | readonly number[];
  ratio: number; minimum: number; required: boolean; classification: string;
  meetsMinimum: boolean; pass: boolean;
}>;
export type SecondaryThemeRole = Readonly<{
  color: string; opacity: number; cssVariable: string; step?: number;
  opacityReferenceId: string; semanticId?: string; referenceId?: string;
  mix?: Readonly<{ referenceId: string; opacityReferenceId: string; round: string }>;
}>;
export type SecondaryThemeReport = Readonly<{
  inputSeed: string; seed: string; anchorStep: number; algorithm: string; template: string; mapping: string;
  gamutReducedSteps: readonly number[]; changedTemplateShades: readonly Readonly<{ step: number; from: string; to: string }>[];
  scope: Readonly<{ preset: 'neutral'; schemes: readonly string[]; parents: readonly string[]; context: string; application: string; decorativeBorder: string }>;
  palette: Readonly<Record<string, string>>;
  schemes: Readonly<Record<'light' | 'dark', Readonly<{ roles: Readonly<Record<string, SecondaryThemeRole>>; parents: Readonly<Record<string, string>>; focus: Readonly<{ id: string; color: string }> }>>>;
  validation: Readonly<{ pairs: readonly SecondaryThemePair[]; required: number; failures: number; diagnostics: number }>;
}>;
export type SecondaryThemeError = Readonly<{ code: 'INVALID_SEED' | 'COMPANION_CONTRAST_FAILED'; message: string; pairs?: readonly SecondaryThemePair[]; generator?: unknown }>;
export type SecondaryThemeResolution = Readonly<{ ok: true; styles: Readonly<Record<string, string>>; report: SecondaryThemeReport }> | Readonly<{ ok: false; error: SecondaryThemeError; report?: SecondaryThemeReport }>;
/** Browser-safe pure foundation; no DOM application/reset or shared ThemeConfig support. */
export function resolveSecondaryTheme(seed: string): SecondaryThemeResolution {
  return resolveSecondaryPalette(seed) as SecondaryThemeResolution;
}
