// Security headers for the PRODUCTION build: one policy, defined here, used in three places.
//
//   1. <meta http-equiv="Content-Security-Policy"> injected into dist/index.html
//      (only in `npm run build`; the dev server needs inline scripts for hot reload).
//   2. Real HTTP headers for `npm run preview` (vite.config.js).
//   3. dist/_headers, the headers file read by Netlify and Cloudflare Pages.
//      For other servers (nginx, Apache, ...) copy the values; see README "Security headers".
//
// WHY BOTH A META TAG AND HEADERS: browsers ignore `frame-ancestors` inside a
// <meta> CSP, and ignore X-Frame-Options in a <meta> tag entirely. Protection
// against being shown in someone else's <iframe> (clickjacking) only works when
// the server sends these as HTTP headers. So the meta tag carries every other
// directive, and the headers carry the full policy plus frame-ancestors 'none'
// and X-Frame-Options: DENY. src/main.jsx also refuses to start inside a frame,
// as a backup for hosts that can't send headers.

const DEFAULT_API_URL = "http://127.0.0.1:8000"; // same fallback as src/api/config.js

/** Origin (scheme://host:port) of a URL, or throw a clear error for a bad value. */
function originOf(url, name) {
  try {
    return new URL(url).origin;
  } catch {
    throw new Error(`${name} is not a valid URL: ${JSON.stringify(url)}`);
  }
}

/**
 * Build the CSP directives.
 * @param {object} env  Vite env (VITE_API_URL, optional VITE_CSP_IMG_ORIGINS)
 */
export function cspDirectives(env = {}) {
  const api = originOf(env.VITE_API_URL || DEFAULT_API_URL, "VITE_API_URL");
  // Menu pictures come from the API (image_url). If the backend's PUBLIC_BASE_URL
  // or a CDN uses another address, list it in VITE_CSP_IMG_ORIGINS (space separated).
  const extraImg = (env.VITE_CSP_IMG_ORIGINS || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((u) => originOf(u, "VITE_CSP_IMG_ORIGINS"));

  return {
    "default-src": ["'self'"],
    "script-src": ["'self'"], // only our own bundled files: no inline scripts, no eval
    "style-src": ["'self'", "https://fonts.googleapis.com"],
    "font-src": ["'self'", "https://fonts.gstatic.com"],
    "img-src": ["'self'", "data:", api, ...extraImg],
    "connect-src": ["'self'", api], // axios calls to the backend
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-src": ["'none'"], // the app embeds no frames itself
  };
}

function serialize(directives) {
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${[...new Set(values)].join(" ")}`)
    .join("; ");
}

/** Policy for the <meta> tag (no frame-ancestors: browsers ignore it there). */
export function metaCsp(env) {
  return serialize(cspDirectives(env));
}

/** Full policy for the HTTP header, including the clickjacking protection. */
export function headerCsp(env) {
  return serialize({ ...cspDirectives(env), "frame-ancestors": ["'none'"] });
}

/** All HTTP security headers to send with the site. */
export function securityHeaders(env) {
  return {
    "Content-Security-Policy": headerCsp(env),
    "X-Frame-Options": "DENY", // older browsers that don't know frame-ancestors
    "X-Content-Type-Options": "nosniff",
  };
}

const escapeAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

/** Vite plugin: adds the CSP <meta> tag and dist/_headers to production builds only. */
export function securityHeadersPlugin(env) {
  return {
    name: "savoria-security-headers",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const tag = `<meta http-equiv="Content-Security-Policy" content="${escapeAttr(metaCsp(env))}" />`;
        // as early as possible in <head>, so it covers everything after it
        return html.replace(/<meta charset="UTF-8" \/>/i, (m) => `${m}\n    ${tag}`);
      },
    },
    generateBundle() {
      const lines = Object.entries(securityHeaders(env)).map(([k, v]) => `  ${k}: ${v}`);
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: `# Netlify / Cloudflare Pages: security headers for every page\n/*\n${lines.join("\n")}\n`,
      });
    },
  };
}
