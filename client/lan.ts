import type { ProxyOptions } from 'vite';

declare const process: { env: Record<string, string | undefined> };

/**
 * Both frontends are reached through one port, from this PC, the LAN or WSL. The page
 * server passes lobby calls and game sockets on to the game server beside it, so only
 * this port has to be open. GAME_SERVER points it at a game server elsewhere.
 */
const target = process.env.GAME_SERVER ?? 'http://127.0.0.1:2567';
const proxy: Record<string, ProxyOptions> = {
  '/api/': { target },
  '/matchmake/': { target },
  // A room's socket: /<process>/<room>?sessionId=...
  '^/[\\w-]+/[\\w-]+\\?(.*&)?sessionId=': { target, ws: true },
};

export const lan = {
  host: true, // every network address, not just localhost
  port: 1234,
  strictPort: true, // friends and the port forwarding expect this number
  proxy,
};
/** Inside WSL there is no browser to open. */
export const openBrowser = !process.env.WSL_DISTRO_NAME;
