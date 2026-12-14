// Install the distributable as an independent Expo consumer. Use the workspace's
// Expo toolchain and host peers, but reject optional modules during resolution.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const root = process.cwd();
const dir = mkdtempSync(join(root, '.pack-test-'));
const write = (name, value) => writeFileSync(join(dir, name), value);
const run = (bin, args) => execFileSync(bin, args, { cwd: dir, stdio: 'inherit' });
try {
  const tarball = execFileSync(
    'npm',
    ['pack', '--ignore-scripts', '--silent', '--pack-destination', dir],
    { encoding: 'utf8' },
  ).trim();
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
    './' + tarball,
    '--omit=dev',
  ]);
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
  write(
    'index.tsx',
    `
 import {registerRootComponent} from 'expo';
 import {Text} from 'react-native';
 import {CueProvider,Spotlight, type Tour} from 'react-native-cue';
 const tours: Tour[]=[{id:'tour',title:'Tour',steps:[{id:'tab',title:'Tab',body:'Tip'}]}];
 function App(){return <CueProvider tours={tours}><Spotlight id="tab"><Text>Tab</Text></Spotlight></CueProvider>}
 registerRootComponent(App);
 `,
  );
  write(
    'motion.tsx',
    `
 import type {CueProviderProps} from 'react-native-cue';
 import {MovingSpotlight, FadeSlide, createCardTransition} from 'react-native-cue/reanimated';
 import {FadeIn} from 'react-native-reanimated';
 export const motion: Partial<CueProviderProps> = {
   transition: createCardTransition(FadeIn.duration(180)),
   cardEntrance: 'tour',
   cardTransition: 'follow',
 };
 export const spotlightTransition:CueProviderProps['spotlightTransition']=MovingSpotlight;
 export const transition:CueProviderProps['transition']=FadeSlide;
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
 config.resolver.resolveRequest=(context,name,platform)=>{
 if(['react-native-reanimated','react-native-worklets','react-native-mmkv','@react-native-async-storage/async-storage'].includes(name))throw Error('Optional dependency reached: '+name);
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
    'motion.tsx',
  ]);
  run('expo', ['export', '--platform', 'all']);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
