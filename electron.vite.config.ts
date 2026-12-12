import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// 渲染层根目录为 src/，主进程 main/，预加载 preload/，与 AGENTS.md 前端目录约定一致
export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: { index: resolve('main/index.ts') }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: { index: resolve('preload/index.ts') }
      }
    }
  },
  renderer: {
    root: 'src',
    resolve: {
      alias: { '@': resolve('src') }
    },
    plugins: [react()],
    build: {
      minify: 'esbuild',
      rollupOptions: {
        input: { index: resolve('src/index.html') }
      }
    }
  }
})
