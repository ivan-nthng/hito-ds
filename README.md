<p align="left"><img src="docs/hito-wordmark.svg" width="240" alt="Hito DS" /></p>

# Design it. Build it. Keep it together.

Hito DS connects a Figma library, reusable React components and a working Storybook. It comes from building real products: dense workspaces, forms, data tables and the small interactions that make them usable.

**[Hito DS](https://www.hitocajon.com/)** · **[Explore Storybook](https://www.hitocajon.com/storybook/)** · **[Figma Community](https://www.figma.com/community/file/1701056607203868758/hito-design-system)** · **[How design and code connect](docs/figma-and-code.md)**

**Status: alpha.** See [verification notes](docs/verification.md) before adopting.

## Hito 0.4.0 · 8 December 2026

Hito 0.4.0 adds 26 icons, 16 editable Figma counterparts for existing React components, and Figma/Storybook links for all 82 public component exports. It also improves AppShell motion and keyboard focus indicators; the changelog covers the native TextInput, typography and library-instruction updates.

[Full release notes](CHANGELOG.md#hito-040--8-december-2026).

## What’s inside

- A complete React component library with CSS Modules and semantic CSS custom properties.
- Foundations for color, typography, spacing, sizing, radius, elevation and motion.
- Light/dark appearance, responsive examples, keyboard interaction and reduced-motion behavior.
- Interactive Storybook examples with English/Portuguese and short/long content profiles.
- Figma references alongside components, token validation and interaction tests.

Hito DS is a standalone open-source design system for adaptation to different products. Product-specific backend services and business records are outside its scope. Test the components in your consuming application before adopting them.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run storybook
```

Storybook runs at http://localhost:6006. The published website is maintained separately from this public package repository.

`npm run build` builds the React package in `output/package-candidate` and Storybook in `apps/storybook/storybook-static`. Browser story checks need Playwright Chromium (`npx playwright install chromium`).

## Install and start setup

```sh
npm install @hito-ds/react@0.4.0 --save-exact
```

**Installing in a terminal:** npm installs the package; it does not start a conversation or wire it into your app. Copy this request into your coding agent:

> Install Hito if needed and set it up in this app. Read https://github.com/ivan-nthng/hito-ds/blob/main/docs/ai.md#agent-assisted-setup, inspect the installed Hito version and public APIs, and follow the guide. Preserve existing preferences and continue directly to unanswered theme questions after app wiring succeeds. If the guide cannot be accessed, ask me for its text or an accessible URL.

**Asking your agent to install:** use the same request. After verifying the installed package and actual app/CSS wiring, the agent reports what is ready and continues directly to the unanswered theme interview. Package installation and theme application are separate results; npm success alone does not mean the app is configured.

Read the [canonical agent guide](https://github.com/ivan-nthng/hito-ds/blob/main/docs/ai.md#agent-assisted-setup) directly; no clone or checkout is required to read it. [Manual setup](docs/installation.md#manual-setup) · [npm package](https://www.npmjs.com/package/@hito-ds/react)


## Use the components

Install the React package with `npm install @hito-ds/react`. See [package documentation](https://www.npmjs.com/package/@hito-ds/react) for the application and Storybook setup.

```tsx
import '@hito-ds/react/styles.css';
import { Button } from '@hito-ds/react';

export function SaveAction() {
  return <Button intent="neutral" variant="primary" onClick={() => console.log('save')}>Save changes</Button>;
}
```

The landing demonstrates a local media session using public Hito components. See [media recipe and behavior](docs/media-landing.md).

See [integration guidance](docs/figma-and-code.md) for fonts, themes, token ownership and the maintenance workflow.

## Checks

```sh
npm run check
npm run test:stories
```

The tests and examples make behavior reviewable; they do not replace testing in the consuming product.

## Repository migration

This repository now hosts Hito DS in place of the former Runner application. Its history is preserved. See [migration notes](docs/migration.md).

## License

Code and original design-system assets: [MIT](LICENSE). Third-party glyphs, fonts and marks retain their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The MIT license does not grant rights to third-party trademarks.
