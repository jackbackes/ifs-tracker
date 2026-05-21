import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

// Browser targets: Chrome 90+, Edge 90+, Safari 14+, Firefox 90+.
// esbuild's `target` array sets the JavaScript lowering floor.
// (autoprefixer reads the browserslist field in package.json for CSS prefixing.)
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    target: ['chrome90', 'edge90', 'safari14', 'firefox90'],
    cssTarget: ['chrome90', 'edge90', 'safari14', 'firefox90'],
  },
  esbuild: {
    target: 'es2020',
  },
})
