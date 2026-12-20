import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { readFileSync, readdirSync } from 'node:fs';
import { serviceWorker } from './src/pwa/swPlugin';

const version = /APP_VERSION = '([^']+)'/.exec(readFileSync(new URL('./src/version.ts', import.meta.url), 'utf8'))?.[1] ?? 'dev';

// base 를 './' 로 두면 GitHub Pages 주소(/Jins-World/)의 대소문자와 상관없이 그림 · 스크립트를 찾는다.
export default defineConfig({
  base: './',
  plugins: [preact(), serviceWorker(version, readdirSync(new URL('./public', import.meta.url)))],
  server: { host: true },
});
