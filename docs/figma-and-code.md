# Figma and code

Hito DS has three complementary parts:

1. **Figma:** reusable design components, their variants, properties and variable bindings.
2. **Code:** executable React components and semantic design tokens.
3. **Storybook:** rendered states, interactions, documentation and review examples.

## Update direction

The versioned token registry in `packages/design-system/tokens/registry.mjs` owns token identities, modes and aliases. `src/tokens.css` is the web adapter. Figma is the design representation; visual changes need to be reconciled with the registry and implemented in code.

A change follows this loop: agree on the component API and states → update tokens when needed → update the Figma component and React implementation → review the corresponding Storybook states → validate the changed boundary → release together.

FRONTEND owns public React APIs, registry-derived runtime facts, stories and generated AI navigation. DESIGN SYSTEM INTEGRATION owns native assets, descriptions and the two Figma mapping inventories. PRODUCT admits changes and intentional differences. Integration Manager coordinates release evidence. Each artifact has one writer.

Before release, reconcile the source commit, package version/archive, exact built Storybook index and native verification receipt. The linkage check must reject a missing public symbol, invalid prop/value or token reference, missing story ID and conflicting node backlink. Authenticated native readback verifies node identity, properties and bindings separately. A passing structural check establishes linkage; visual and behavioral coverage require their own evidence.

## Fonts

Inherited preset: base Instrument Sans, display Poppins, explicit data Fira Mono. Neutral preset: base and display Instrument Sans; explicit data retains Fira Mono. Technical text uses Instrument Sans in both presets. Storybook serves vendored Latin/Latin Extended WOFF2 through its local CSS adapter, with upstream OFL licenses and provenance under `apps/storybook/src/fonts/`; consuming applications provide the same families or intentionally override the source font variables. React components do not require a Next.js application.

## Themes and content

Use `data-hito-theme="neutral"` or `"inherited"` independently of `data-hito-color-scheme="light"` or `"dark"`. Without a theme attribute consumers retain the inherited preset; without a color-scheme attribute they follow their parent/system. Storybook defaults to Neutral and has separate Theme and Color scheme controls, alongside viewport and content controls. No React props change.

## Figma file and mappings

Use the released React package as the reference for component behavior. Map an existing Figma master before creating a counterpart. A live node link proves that a design reference exists. Compare its properties, states and bound tokens before claiming parity. For each mismatch, record the Figma node, the matching React API or token, and whether Figma is native, a static representation, or still missing. For manual density or viewport modes and static interaction states, name the mode or example that corresponds to the runtime behavior. Agents should use the React API for runtime behavior and the Figma reference for the verified visual state.

The [customer Figma library](https://www.figma.com/design/WzxP3PfefGcN1dGdelGtHI/hito-DS-0.1.0?node-id=11571-33) is the design reference for the public React package and Storybook. Maintain family/master rows in `figma/components.json` and reciprocal story references in `figma/mapping.json`. Each supported connection identifies the canonical file/master or set, public import/export symbol, supported property/slot mapping, semantic token IDs and exact Storybook ID. Derive API facts from public types, token facts from the registry and story IDs from the selected built index. Native descriptions and story parameters provide reciprocal links.

Report public component families, subcomponents, active native masters/sets and icon glyphs as separate denominators. Classify verified connections, intentional static/manual/runtime-only differences, missing mappings and missing implementations explicitly. A source path or file-level URL alone does not complete a connection. Recheck native references for the selected release; stored node counts and earlier receipts do not establish current coverage. The direct Figma link uses the file's existing permissions. Use the [Figma Community listing](https://www.figma.com/community/file/1701056607203868758/hito-design-system) to get a copy. Native Code Connect is a separate integration.

## Figma variable catalogue

These 44 roles use the current names from the editable Figma library. The local Storybook source and the live HDS-127 build use the HDS-126 names for the four affected roles. Use the registry IDs and CSS variables for runtime integration. Where a Figma role spans several modes, the table lists the mapped runtime identifiers. Responsive Card uses the two Card padding aliases and responds to `data-hito-layout-density` on the document root. Default uses the existing responsive spacing values.

| Figma collection | Figma role | Registry IDs | CSS variables |
| --- | --- | --- | --- |
| Controls · size | Radius/Base | `radius/ui/sm`, `radius/ui/md`, `radius/ui/lg`, `radius/ui/xl` | `--radius-ui-lg`, `--radius-ui-md`, `--radius-ui-sm`, `--radius-ui-xl` |
| Controls · size | Height | `ui/control/height/sm`, `ui/control/height/md`, `ui/control/height/lg`, `ui/control/height/xl` | `--ui-control-height-lg`, `--ui-control-height-md`, `--ui-control-height-sm`, `--ui-control-height-xl` |
| Controls · size | Icon/Size | `ui/icon/size/sm`, `ui/icon/size/md`, `ui/icon/size/lg`, `ui/icon/size/xl` | `--ui-icon-size-lg`, `--ui-icon-size-md`, `--ui-icon-size-sm`, `--ui-icon-size-xl` |
| Controls · size | Shape/Round | `radius/shape/round` | `--radius-shape-round` |
| Controls · size | Target/Minimum | `ui/interaction/target/min` | `--ui-interaction-target-min` |
| Controls · size | Text/Line height | `typography/ui/sm`, `typography/ui/md`, `typography/ui/lg`, `typography/ui/xl` | `--type-ui-lg-line-height`, `--type-ui-md-line-height`, `--type-ui-sm-line-height`, `--type-ui-xl-line-height` |
| Controls · size | Text/Size | `typography/ui/sm`, `typography/ui/md`, `typography/ui/lg`, `typography/ui/xl` | `--type-ui-lg-font-size`, `--type-ui-md-font-size`, `--type-ui-sm-font-size`, `--type-ui-xl-font-size` |
| Corners | Control/LG | `radius/ui/lg` | `--radius-ui-lg` |
| Corners | Control/MD | `radius/ui/md` | `--radius-ui-md` |
| Corners | Control/SM | `radius/ui/sm` | `--radius-ui-sm` |
| Corners | Control/XL | `radius/ui/xl` | `--radius-ui-xl` |
| Corners | Control/XS | `radius/ui/xs` | `--radius-ui-xs` |
| Fonts | Data | `font/family/mono` | `--type-family-mono` |
| Fonts | Headings | `font/family/display` | `--type-family-display` |
| Fonts | Interface | `font/family/base` | `--type-family-base` |
| Layout · density | App shell/Main padding LG | `layout/space/responsive/xs` | `--app-shell-density-main-padding`, `--layout-space-responsive-xs` |
| Layout · density | App shell/Main padding XL | `layout/space/responsive/xs` | `--app-shell-density-main-padding`, `--layout-space-responsive-xs` |
| Layout · density | Card/Comfortable padding | `component/card/padding/fixed-comfortable` | `--card-padding-fixed-comfortable` |
| Layout · density | Card/Compact padding | `component/card/padding/fixed-compact` | `--card-padding-fixed-compact` |
| Layout · density | Fieldset/Control gap | `ui/space/sm` | `--fieldset-density-control-gap`, `--ui-space-sm` |
| Layout · density | Fieldset/Group gap | `ui/space/2xl` | `--fieldset-density-group-gap`, `--ui-space-2xl` |
| Layout · viewport | Padding/Responsive comfortable | `component/card/padding/responsive-comfortable` | `--card-padding-responsive-comfortable` |
| Layout · viewport | Padding/Responsive compact | `component/card/padding/responsive-compact` | `--card-padding-responsive-compact` |
| Layout · viewport | Radius/Comfortable Card | `component/card/radius/responsive/comfortable` | `--card-radius-responsive-comfortable` |
| Layout · viewport | Radius/Compact Card | `component/card/radius/responsive/compact` | `--card-radius-responsive-compact` |
| Layout · viewport | Radius/Fixed 2XL | `radius/layout/fixed/2xl` | `--radius-layout-fixed-2xl` |
| Layout · viewport | Radius/Fixed LG | `radius/layout/fixed/lg` | `--radius-layout-fixed-lg` |
| Layout · viewport | Radius/Fixed MD | `radius/layout/fixed/md` | `--radius-layout-fixed-md` |
| Layout · viewport | Radius/Fixed SM | `radius/layout/fixed/sm` | `--radius-layout-fixed-sm` |
| Layout · viewport | Radius/Fixed XL | `radius/layout/fixed/xl` | `--radius-layout-fixed-xl` |
| Layout · viewport | Radius/Fixed XS | `radius/layout/fixed/xs` | `--radius-layout-fixed-xs` |
| Layout · viewport | Radius/Outer | `radius/layout/responsive/outer` | `--radius-layout-responsive-outer` |
| Layout · viewport | Spacing/Fixed 2XL | `layout/space/fixed/2xl` | `--layout-space-fixed-2xl` |
| Layout · viewport | Spacing/Fixed LG | `layout/space/fixed/lg` | `--layout-space-fixed-lg` |
| Layout · viewport | Spacing/Fixed MD | `layout/space/fixed/md` | `--layout-space-fixed-md` |
| Layout · viewport | Spacing/Fixed SM | `layout/space/fixed/sm` | `--layout-space-fixed-sm` |
| Layout · viewport | Spacing/Fixed XL | `layout/space/fixed/xl` | `--layout-space-fixed-xl` |
| Layout · viewport | Spacing/Fixed XS | `layout/space/fixed/xs` | `--layout-space-fixed-xs` |
| Layout · viewport | Spacing/Responsive 2XL | `layout/space/responsive/2xl` | `--layout-space-responsive-2xl` |
| Layout · viewport | Spacing/Responsive LG | `layout/space/responsive/lg` | `--layout-space-responsive-lg` |
| Layout · viewport | Spacing/Responsive MD | `layout/space/responsive/md` | `--layout-space-responsive-md` |
| Layout · viewport | Spacing/Responsive SM | `layout/space/responsive/sm` | `--layout-space-responsive-sm` |
| Layout · viewport | Spacing/Responsive XL | `layout/space/responsive/xl` | `--layout-space-responsive-xl` |
| Layout · viewport | Spacing/Responsive XS | `layout/space/responsive/xs` | `--layout-space-responsive-xs` |

## AI-assisted implementation

Give your assistant the exported component APIs, token registry and an existing Storybook example before asking it to build a screen. Ask it to reuse components, list missing capabilities, preserve keyboard behavior and use semantic tokens. MCP can provide Figma context when configured by the consuming team. This repository does not include an MCP server or an automatic synchronization service.

## Native Code Connect

On December 8, 2026, DESIGN SYSTEM INTEGRATION checked the canonical customer file and Icon master `8221:2`. The Code Connect map was empty, and a registration attempt was rejected because the library requires an Organization or Enterprise plan. No connection was registered. Recheck capability against the actual file and account before a future registration, then read back the registered mapping.

Where registration is unavailable, use master descriptions, the existing mapping inventories and exact Storybook backlinks, with the limitation stated in the release receipt. These references establish a discoverable handoff. They do not establish native Code Connect registration or automatic two-way synchronization.


## Runtime theme contract

The `neutral` and `inherited` presets retain existing component APIs and CSS token identities. `packages/design-system/tokens/themes.mjs` owns the neutral overrides and is exported through `tokens/registry` and `tokens/themes`. `tokens/build-themes.mjs` generates the final theme section of `src/tokens.css`; run it after changing preset or inherited adapter values, and use `--check` to verify freshness.

Theme and color scheme are independent axes. The adapter uses `light-dark()` and CSS `@scope` to support nested boundaries. Consumers need modern CSS color and `@scope` support. Portals outside a themed subtree must receive the same theme and scheme attributes from their host. Storybook’s Neutral pilot composition exercises all four combinations; focused coverage is Chromium only.

## Identity migration

Active branding uses the original monochrome Hito wordmark and symbol from the former Runner repository. The five previous Hito-specific color families, identity aliases and `@hito-ds/react/tokens/identity-colors` export have been retired. Remove obsolete identity swatches and use the SVG assets for branding. Generic Blue, Green and the other general palettes, semantic statuses and the blue Brand remain available. Historical Figma artwork is not evidence of the current runtime identity.
