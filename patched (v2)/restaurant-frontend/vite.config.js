import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { securityHeaders, securityHeadersPlugin } from './security-headers.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // VITE_API_URL etc. from .env files and the environment, as the app itself sees them
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  return {
    plugins: [
      react(),
      // production build only: CSP <meta> tag in dist/index.html + dist/_headers
      securityHeadersPlugin(env),
    ],
    // `npm run preview` serves the build with the real headers, including
    // frame-ancestors 'none' and X-Frame-Options (which a <meta> tag can't do).
    // The dev server (`npm run dev`) gets none: hot reload needs inline scripts.
    preview: {
      headers: securityHeaders(env),
    },
  }
})
