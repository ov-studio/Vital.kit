import * as fs     from 'fs';
import * as path   from 'path';
import * as url    from 'url';
import * as config from './config.js';

// __dirname here is fixed at Vital.kit/shared/, regardless of which app's
// vite.config.js imports this — so the manifest path is resolved relative
// to this file's own location, not the caller's.
const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

// {{token}} placeholders usable in any index.html (values live in shared/config.js).
const html_tokens = { site: config.SITE, cdn: config.CDN };

// The site's Brand component loads its logo from '/logo/logo.svg' (CSS mask, and the <img> of the neon variant), a path that
// doesn't resolve inside the game's embedded UI (and a cross-origin mask would need CORS). So the site's own logo.svg is
// inlined into the component at build time.
let logo_uri;
const load_logo_uri = () => logo_uri ??= fetch(`${config.SITE}/logo/logo.svg`)
  .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.text(); })
  .then(svg => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);

export const kit_plugin = () => ({
  name: 'kit',
  enforce: 'pre',

  async transform(code, id) {
    if (!/\/ui\/brand\/index\.(css|jsx)$/.test(id.split('?')[0]) || !code.includes('/logo/logo.svg')) return;
    try { return code.replace(/(['"])\/logo\/logo\.svg\1/g, `"${await load_logo_uri()}"`); }
    catch (err) { this.warn(`brand logo not inlined: ${err.message}`); }
  },

  // Fill {{site}} / {{cdn}} in index.html (dev and build). Unknown tokens are left untouched.
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/\{\{(\w+)\}\}/g, (match, key) => html_tokens[key] ?? match)
  },

  // Dev only: serves the bundled game module so the browser can stub the host.
  configureServer(server) {
    server.middlewares.use('/kit', (req, res) => {
      try {
        const manifest_path = path.resolve(__dirname, '../module/js/manifest.json');
        const manifest = JSON.parse(fs.readFileSync(manifest_path, 'utf-8'));
        const bundle = manifest.sources
          .map(src => fs.readFileSync(path.resolve(__dirname, '../module/js', src), 'utf-8'))
          .join('\n');
        res.setHeader('Content-Type', 'application/javascript');
        res.end(bundle);
      }
      catch (e) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/javascript');
        res.end(`console.error(${JSON.stringify('kit failed: ' + e.message)})`);
      }
    });
  }
});
