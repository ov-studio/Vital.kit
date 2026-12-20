import * as fs     from 'fs';
import * as path   from 'path';
import * as url    from 'url';
import * as config from './config.js';

// Resolved from this file, not the importing app's vite.config.js.
const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

// {{token}} placeholders usable in any index.html (values live in shared/config.js).
const html_tokens = { site: config.SITE, cdn: config.CDN };

// The site's Brand component loads '/logo/logo.svg', which doesn't resolve inside the game's
// embedded UI (and a cross-origin CSS mask would need CORS), so the logo is inlined at build time.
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

  // Fills {{site}} / {{cdn}} in index.html; unknown tokens are left as is.
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/\{\{(\w+)\}\}/g, (match, key) => html_tokens[key] ?? match)
  },

  // Dev only: serves the game module (module/js) as one script.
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
