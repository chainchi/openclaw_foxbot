import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'
import os from 'os'

function getOpenClawConfig() {
  try {
    const configPath = path.join(os.homedir(), '.openclaw', 'openclaw.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return {
        token: config.gateway?.auth?.token || '',
        port: config.gateway?.port || 18789
      };
    }
  } catch (e) {
    console.warn("Could not read openclaw.json:", e.message);
  }
  return { token: '', port: 18789 };
}

const ocConfig = getOpenClawConfig();

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  
  return {
    plugins: [react()],
    define: {
      '__OPENCLAW_TOKEN__': JSON.stringify(ocConfig.token),
      '__REMOTE_GATEWAY_TOKEN__': JSON.stringify(env.VITE_REMOTE_GATEWAY_TOKEN || ''),
      '__ZEABUR_TOKEN__': JSON.stringify(env.VITE_ZEABUR_TOKEN || '')
    },
    server: {
      proxy: {
        '/openclaw-ws': {
          target: `ws://127.0.0.1:${ocConfig.port}`,
          ws: true,
          changeOrigin: true,
          headers: {
            Origin: `http://127.0.0.1:${ocConfig.port}`
          },
          rewrite: (path) => path.replace(/^\/openclaw-ws/, '')
        },
        '/openclaw-remote-ws': {
          target: 'wss://chainchimoltbot.zeabur.app/',
          ws: true,
          changeOrigin: true,
          headers: {
            Origin: 'https://chainchimoltbot.zeabur.app'
          },
          rewrite: (path) => path.replace(/^\/openclaw-remote-ws/, '')
        }
      }
    }
  };
});
