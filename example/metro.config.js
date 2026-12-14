const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');
const config = getDefaultConfig(__dirname);
// Mirror the example's tsconfig alias for live library edits without rebuilding dist.
config.watchFolders.push(path.resolve(__dirname, '../src'));
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === 'react-native-cue/reanimated')
    return { type: 'sourceFile', filePath: path.resolve(__dirname, '../src/reanimated.tsx') };
  if (name === 'react-native-cue')
    return { type: 'sourceFile', filePath: path.resolve(__dirname, '../src/index.ts') };
  return context.resolveRequest(context, name, platform);
};
module.exports = config;
