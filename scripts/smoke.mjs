// Install the distributable as an independent Expo consumer. Use the workspace's
// Expo toolchain and host peers. Only the second build may import animation peers.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const root = process.cwd();
const dir = mkdtempSync(join(root, '.pack-test-'));
const write = (name, value) => writeFileSync(join(dir, name), value);
const run = (bin, args) => execFileSync(bin, args, { cwd: dir, stdio: 'inherit' });
try {
  // A release candidate can be supplied directly so we test the exact bytes
  // intended for publication. CI creates a disposable pack by default.
  const tarball = process.argv[2]
    ? resolve(process.argv[2])
    : join(
        dir,
        execFileSync(
          'npm',
          ['pack', '--ignore-scripts', '--silent', '--pack-destination', dir],
          { encoding: 'utf8' },
        ).trim(),
      );
  const require = createRequire(import.meta.url);
  write('package.json', JSON.stringify({ name: 'test-consumer', private: true }));
  // Install from disk without asking npm to resolve the host app's peers.
  run('npm', [
    'install',
    '--ignore-scripts',
    '--offline',
    '--no-package-lock',
    '--legacy-peer-deps',
    '--no-audit',
    '--no-fund',
    '--prefix',
    dir,
    tarball,
    '--omit=dev',
  ]);
  const installed = join(dir, 'node_modules', 'react-native-cue');
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
  assert.equal(manifest.name, 'react-native-cue');
  assert.equal(manifest.version, require('../package.json').version);
  assert.equal(manifest.license, 'MIT');
  for (const file of ['LICENSE', 'README.md', 'CHANGELOG.md']) {
    assert.equal(
      readFileSync(join(installed, file), 'utf8'),
      readFileSync(join(root, file), 'utf8'),
      file,
    );
  }
  write(
    'package.json',
    JSON.stringify({
      name: 'test-consumer',
      private: true,
      main: 'index.tsx',
      dependencies: {
        expo: require('expo/package.json').version,
        'react-native': require('react-native/package.json').version,
      },
    }),
  );
  // Compile and bundle the same first tour people copy from npm.
  const readme = readFileSync(join(installed, 'README.md'), 'utf8');
  const demo = readme.match(/## A first tour\n[\s\S]*?```tsx\n([\s\S]*?)\n```/);
  assert(demo, 'Missing first tour example in README.md');
  write('App.tsx', demo[1]);
  const guide = readme.match(
    /## Guided support with Expo Router[\s\S]*?```tsx\n([\s\S]*?)\n```/,
  );
  assert(guide, 'Missing play example in README.md');
  write('Guide.tsx', guide[1]);
  write(
    'index.tsx',
    `
 import {registerRootComponent} from 'expo';
 import App from './App';
 registerRootComponent(App);
 `,
  );
  write(
    'motion.tsx',
    `
 import {registerRootComponent} from 'expo';
 import {CueProvider, type CueProviderProps} from 'react-native-cue';
 import {MovingSpotlight, FadeSlide, createCardTransition} from 'react-native-cue/reanimated';
 import {FadeIn} from 'react-native-reanimated';
 export const motion: Partial<CueProviderProps> = {
   transition: createCardTransition(FadeIn.duration(180)),
   cardEntrance: 'tour',
   cardTransition: 'follow',
 };
 function AnimatedApp() {
   return (
     <CueProvider tours={[]} transition={FadeSlide} spotlightTransition={MovingSpotlight}>
       {null}
     </CueProvider>
   );
 }
 registerRootComponent(AnimatedApp);
 `,
  );
  write(
    'metro.config.js',
    `
 const {getDefaultConfig}=require('expo/metro-config');
 const path=require('node:path');
 const config=getDefaultConfig(__dirname);
 config.watchFolders=[path.resolve(__dirname,'../node_modules')];
 config.resolver.nodeModulesPaths=[path.resolve(__dirname,'../node_modules')];
 const blocked=['react-native-mmkv','@react-native-async-storage/async-storage'];
 if(process.env.CUE_TEST_MOTION!=='1')blocked.push('react-native-reanimated','react-native-worklets');
 config.resolver.resolveRequest=(context,name,platform)=>{
 if(blocked.includes(name))throw Error('Optional dependency reached: '+name);
 return context.resolveRequest(context,name,platform);
 };
 module.exports=config;
 `,
  );
  run('tsc', [
    '--ignoreConfig',
    '--noEmit',
    '--strict',
    '--skipLibCheck',
    '--moduleResolution',
    'bundler',
    '--module',
    'esnext',
    '--target',
    'es2022',
    '--jsx',
    'react-jsx',
    'index.tsx',
    'Guide.tsx',
    'motion.tsx',
  ]);
  const bundle = (motion) =>
    execFileSync('expo', ['export', '--platform', 'all'], {
      cwd: dir,
      stdio: 'inherit',
      env: { ...process.env, CUE_TEST_MOTION: motion ? '1' : '0' },
    });
  bundle(false);
  // The playground aliases source files. Exercise the built Reanimated
  // subpath from the installed package as a real Metro dependency too.
  write('index.tsx', "import './motion';\n");
  bundle(true);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
