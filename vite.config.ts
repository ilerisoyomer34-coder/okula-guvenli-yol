import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages subdirectory hosting: ilerisoyomer34-coder.github.io/okula-guvenli-yol/
// Local dev'de '/', production build'de '/okula-guvenli-yol/' base kullanılır
export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? '/okula-guvenli-yol/' : '/',
}))
