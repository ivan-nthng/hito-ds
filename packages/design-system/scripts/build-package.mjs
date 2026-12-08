import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import ts from 'typescript';

const pkgRoot = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const repo = path.resolve(pkgRoot, '../..');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function files(directory, relative = '') {
  const result = [];
  for (const item of await readdir(path.join(directory, relative), { withFileTypes: true })) {
    const name = path.posix.join(relative, item.name);
    if (item.isSymbolicLink()) throw Error('Symlink in package input/output: ' + name);
    if (item.isDirectory()) result.push(...await files(directory, name));
    else if (item.isFile()) result.push({ path: name, sha256: hash(await readFile(path.join(directory, name))) });
    else throw Error('Unsupported package entry: ' + name);
  }
  return result.sort((a, b) => a.path.localeCompare(b.path, 'en'));
}
const dev = JSON.parse(await readFile(path.join(pkgRoot, 'package.json')));
const before = {};
for (const directory of ['src', 'tokens', 'assets', 'scripts']) before[directory] = await files(path.join(pkgRoot, directory));
for (const name of ['package.json', 'tsconfig.json']) before[name] = hash(await readFile(path.join(pkgRoot, name)));
before.lock = hash(await readFile(path.join(repo, 'package-lock.json')));
const metadata = new Map(await Promise.all([
  'packages/design-system/README.md', 'THIRD_PARTY_NOTICES.md', 'LICENSE',
].map(async name => [name, await readFile(path.join(repo, name))])));
before.metadata = Object.fromEntries([...metadata].map(([name, bytes]) => [name, hash(bytes)]));
const sourceSha256 = hash(JSON.stringify(before));
const candidateVersion = process.argv.includes('--final-version')
  ? dev.version
  : dev.version + '-hds23.' + sourceSha256.slice(0, 12);
const output = path.join(repo, 'output/package-candidate');
await mkdir(output, { recursive: true });
const stage = await mkdtemp(path.join(output, '.stage-'));
const candidate = path.join(stage, 'package');
await mkdir(candidate);
try {
  const entries = {};
  const sourceEntries = new Map();
  for (const [subpath, target] of Object.entries(dev.exports)) {
    if (typeof target !== 'string' || !/\.(ts|mjs)$/.test(target) || target.endsWith('.d.ts')) continue;
    const entry = target.replace(/^\.\/src\//, '').replace(/^\.\//, '').replace(/\.(ts|mjs)$/, '');
    entries[entry] = path.join(pkgRoot, target);
    sourceEntries.set(subpath, { entry, target });
  }
  entries["focus-navigation"] = path.join(pkgRoot, "src/focus-navigation.ts");
  await build({ configFile: false, root: pkgRoot, publicDir: false,
    build: { outDir: path.join(candidate, 'dist'), emptyOutDir: true, minify: false,
      cssCodeSplit: false, sourcemap: false,
      lib: { entry: entries, formats: ['es'], fileName: (_format, name) => name + (name.startsWith('tokens/') ? '.mjs' : '.js'), cssFileName: 'components' },
      rolldownOptions: { external: id => /^(react|react-dom)(\/|$)/.test(id) } },
  });
  const config = ts.readConfigFile(path.join(pkgRoot, 'tsconfig.json'), ts.sys.readFile);
  if (config.error) throw Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, pkgRoot);
  const options = { ...parsed.options, noEmit: false, declaration: true, emitDeclarationOnly: true,
    declarationMap: false, allowJs: true, checkJs: false, rootDir: pkgRoot, outDir: path.join(candidate, 'types') };
  const program = ts.createProgram([...Object.values(entries), path.join(pkgRoot, "src/css-modules.d.ts")], options);
  const emitted = program.emit();
  const diagnostics = ts.getPreEmitDiagnostics(program).concat(emitted.diagnostics);
  if (diagnostics.length || emitted.emitSkipped) throw Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCurrentDirectory: () => pkgRoot, getCanonicalFileName: f => f, getNewLine: () => '\n' }));
  await mkdir(path.join(candidate, 'types/tokens'), { recursive: true });
  await cp(path.join(pkgRoot, 'tokens/types.d.ts'), path.join(candidate, 'types/tokens/types.d.ts'));
  // The source ambient module is compilation-only. Do not compete with a host's vite/client types.
  const sourceAmbient = await readFile(path.join(pkgRoot, 'src/css-modules.d.ts'), 'utf8');
  assert.equal(sourceAmbient.replace(/\s/g, ''), 'declaremodule"*.module.css"{constclassNames:Readonly<Record<string,string>>;exportdefaultclassNames;}', 'Source CSS type changed; review declaration adaptation');
  const frameDeclaration = path.join(candidate, 'types/src/components/input-frame/InputFrame.d.ts');
  const frameTypes = await readFile(frameDeclaration, 'utf8');
  const cssImport = 'import styles from "./InputFrame.module.css";';
  const cssExport = 'export { styles as inputFrameStyles };';
  assert.equal(frameTypes.split(cssImport).length, 2, 'Known CSS default import shape changed');
  assert.equal(frameTypes.split(cssExport).length, 2, 'Known style export shape changed');
  await writeFile(frameDeclaration, frameTypes.replace(cssImport, 'declare const styles: Readonly<Record<string, string>>;'));
  for (const file of await files(path.join(candidate, 'types'))) {
    const text = await readFile(path.join(candidate, 'types', file.path), 'utf8');
    assert(!/^import[^\n]*["'][^"']*\.css["']/m.test(text) && !/reference path=.*css-modules/.test(text), 'Unexpected CSS declaration dependency: ' + file.path);
  }
  for (const [source, destination] of [['src/tokens.css', 'tokens.css'], ['src/base.css', 'base.css']]) await cp(path.join(pkgRoot, source), path.join(candidate, destination));
  const componentCss = await readFile(path.join(candidate, 'dist/components.css'), 'utf8');
  await writeFile(path.join(candidate, 'styles.css'), [await readFile(path.join(candidate, 'tokens.css'), 'utf8'), await readFile(path.join(candidate, 'base.css'), 'utf8'), componentCss].join('\n'));
  const exports = {};
  for (const [subpath, target] of Object.entries(dev.exports)) {
    const entry = sourceEntries.get(subpath);
    if (entry) exports[subpath] = { types: './types/' + entry.target.replace(/^\.\//, '').replace(/\.mjs$/, '.d.mts').replace(/(?<!\.d)\.ts$/, '.d.ts'), import: './dist/' + entry.entry + (entry.entry.startsWith('tokens/') ? '.mjs' : '.js') };
    else if (subpath === './tokens/types') exports[subpath] = { types: './types/tokens/types.d.ts' };
    else if (subpath === './tokens.css' || subpath === './base.css') exports[subpath] = subpath;
    else throw Error('Unclassified public export: ' + subpath);
  }
  exports['./styles.css'] = './styles.css'; exports['./components.css'] = './dist/components.css';
  const typeRegression = path.join(stage, 'declaration-regression.ts');
  await writeFile(typeRegression, 'import {inputFrameStyles} from "./package/types/src/components/input-frame/InputFrame";\ntype Same<A,B>=(<T>()=>T extends A?1:2) extends (<T>()=>T extends B?1:2)?true:false;\nconst same:Same<typeof inputFrameStyles,Readonly<Record<string,string>>>=true;void same;\n');
  const publicTypeRoots = Object.values(exports).filter(target => typeof target === 'object' && target.types).map(target => path.join(candidate, target.types));
  const declarationChecks = [];
  for (const host of ['react', 'vite']) {
    const roots = [...publicTypeRoots, typeRegression];
    const check = ts.createProgram(roots, { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler, noEmit: true, strict: true, skipLibCheck: false,
      esModuleInterop: true, types: host === 'vite' ? ['react', 'react-dom', 'vite/client'] : ['react', 'react-dom'] });
    const errors = ts.getPreEmitDiagnostics(check);
    if (errors.length) throw Error(ts.formatDiagnosticsWithColorAndContext(errors, { getCurrentDirectory: () => pkgRoot, getCanonicalFileName: f => f, getNewLine: () => '\n' }));
    declarationChecks.push({ host, publicRoots: publicTypeRoots.length, strict: true, skipLibCheck: false, exactStyleType: true, pass: true });
  }
  const brandNotices = metadata.get('THIRD_PARTY_NOTICES.md').toString('utf8')
    .split(/\r?\n\s*\r?\n/).filter(paragraph => paragraph.startsWith('The icon catalog contains recognizable third-party brand glyphs'));
  assert.equal(brandNotices.length, 1, 'Expected exactly one brand glyph notice');
  await writeFile(path.join(candidate, 'THIRD_PARTY_NOTICES.md'), '# Third-party notices\n\n' + brandNotices[0].trimEnd() + '\n');
  await writeFile(path.join(candidate, 'README.md'), metadata.get('packages/design-system/README.md'));
  await writeFile(path.join(candidate, 'LICENSE'), metadata.get('LICENSE'));
  // Keep provenance values distinct and consistent across JS and declarations without exposing internal issue IDs.
  for (const { path: relativePath } of await files(candidate)) {
    if (!/\.(?:m?js|m?ts|css)$/.test(relativePath)) continue;
    const filename = path.join(candidate, relativePath);
    const original = await readFile(filename, 'utf8');
    const sanitized = original.replace(/\b(?:SAVI|HDS)-\d+\b/g, id => `source-${hash(id).slice(0, 12)}`);
    if (sanitized !== original) await writeFile(filename, sanitized);
  }
  const manifest = { name: dev.name, version: candidateVersion, type: 'module', main: './dist/index.js', module: './dist/index.js', types: './types/src/index.d.ts',
    exports, sideEffects: ['**/*.css', '**/focus-navigation*.js'], peerDependencies: dev.peerDependencies, description: dev.description, license: dev.license, repository: dev.repository, homepage: dev.homepage, bugs: dev.bugs,
    files: ['dist', 'types', 'tokens.css', 'base.css', 'styles.css', 'LICENSE', 'README.md', 'THIRD_PARTY_NOTICES.md'] };
  await writeFile(path.join(candidate, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
  const payload = await files(candidate);
  assert(!payload.some(p => /(^|\/)(apps|work|storybook|foundations|scripts)(\/|$)|\.(stories|test|story)\.|media-recipe|assets\/media\//.test(p.path)), 'Forbidden package path');
  for (const exported of Object.values(exports)) for (const target of typeof exported === 'string' ? [exported] : Object.values(exported)) {
    if (!target.includes('*')) assert(payload.some(p => './' + p.path === target), 'Missing export target: ' + target);
  }
  for (const directory of ['src', 'tokens', 'assets', 'scripts']) assert.deepEqual(await files(path.join(pkgRoot, directory)), before[directory], 'Input drift: ' + directory);
  for (const name of ['package.json', 'tsconfig.json']) assert.equal(hash(await readFile(path.join(pkgRoot, name))), before[name]);
  assert.equal(hash(await readFile(path.join(repo, 'package-lock.json'))), before.lock);
  for (const [name, sha256] of Object.entries(before.metadata)) {
    assert.equal(hash(await readFile(path.join(repo, name))), sha256, 'Input drift: ' + name);
  }
  await writeFile(path.join(stage, 'build-receipt.json'), JSON.stringify({ kind: 'local-compiled-candidate/1', candidateVersion, sourceSha256, before, payload, declarationChecks }, null, 2) + '\n');
  const destination = path.join(output, candidateVersion);
  await rename(stage, destination);
  const npmCli = process.env.npm_execpath;
  if (!npmCli?.endsWith('npm-cli.js')) throw Error('Run through npm run build:package for exact npm CLI attribution');
  const pack = JSON.parse(execFileSync(process.execPath, [npmCli, 'pack', '--ignore-scripts', '--json', '--pack-destination', destination], { cwd: path.join(destination, 'package'), encoding: 'utf8' }));
  const tarball = path.join(destination, pack[0].filename);
  await writeFile(path.join(destination, 'artifact.json'), JSON.stringify({ candidateVersion, sourceSha256, tarball, sha256: hash(await readFile(tarball)), npmPack: pack[0] }, null, 2) + '\n');
  console.log(JSON.stringify({ candidateVersion, tarball, sha256: hash(await readFile(tarball)), files: pack[0].files.length }));
} catch (error) { await rm(stage, { recursive: true, force: true }); throw error; }
