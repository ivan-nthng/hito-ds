# Hito DS React

`@hito-ds/react` supplies React components, patterns and semantic design tokens for client-side ESM applications. The supported local baseline uses Node.js 24, Vite 8.2.2 and TypeScript 5.9.3. Install React and React DOM 19.2.8 as application dependencies. Use the matching React type packages in TypeScript applications.

## Install

```sh
npm install --save-exact @hito-ds/react@0.4.0
```

Import the aggregate stylesheet once from your application entry point. Import components from the package root and patterns from `@hito-ds/react/patterns`.

```tsx
import { Button } from '@hito-ds/react';
import '@hito-ds/react/styles.css';
```

The package uses CSS font fallbacks. Your application owns licensed font files and their registration. Storybook bundles its own licensed fonts and their notices separately.

See `docs/installation.md` in the source checkout for the verified consumer setup, fonts and update procedure.

Storybook documents the shared design roles through interactive examples. Figma Community provides the last published snapshot. The GitHub guide maps catalogue names to runtime tokens. [Figma Community](https://www.figma.com/community/file/1701056607203868758/hito-design-system) · [Live Storybook](https://www.hitocajon.com/storybook/) · [Figma and code guide](https://github.com/ivan-nthng/hito-ds/blob/main/docs/figma-and-code.md#figma-variable-catalogue)

See [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md) in this archive.
