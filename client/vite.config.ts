import { defineConfig, loadConfigFromFile, loadEnv, type UserConfig } from 'vite';
import { lan, openBrowser } from './lan';

/**
 * FRONTEND picks which client `npm start` and `npm run build` use:
 *   phaser  this folder, the main client (default)
 *   three   ../client-three, the Three.js experiment (docs/THREE_CLIENT.md)
 * Set it in the root .env, or for one run: $env:FRONTEND='three'; npm start
 */
export default defineConfig(async (env): Promise<UserConfig> => {
  // Real environment variables win over the .env file.
  const { FRONTEND = 'phaser' } = loadEnv(env.mode, '..', 'FRONTEND');
  if (FRONTEND === 'three') return (await loadConfigFromFile(env, '../client-three/vite.config.ts'))!.config;
  if (FRONTEND !== 'phaser') throw new Error(`FRONTEND must be "phaser" or "three", not "${FRONTEND}"`);
  return {
    server: { ...lan, open: openBrowser },
    preview: lan,
    build: {
      outDir: 'dist',
      sourcemap: true
    }
  };
});
