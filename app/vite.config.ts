import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base 를 './' 로 두면 GitHub Pages 주소(/Jins-World/)의 대소문자와 상관없이 그림 · 스크립트를 찾는다.
export default defineConfig({
  base: './',
  plugins: [preact()],
  server: { host: true },
});
