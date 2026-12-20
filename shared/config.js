// Vital domains and URLs: the one place they are defined. Used by the main menu, the
// dev/build tooling (kit-plugin, sync-ui) and the {{site}} / {{cdn}} tokens in every index.html.
// The domain itself lives in config/site.json, which the game also reads.
// Imports only that JSON file, so it loads in both the browser bundle and Node (20.19+/22.12+, as Vite 8 needs).

import site from '../config/site.json' with { type: 'json' };

const DOMAIN = site.domain;

const origin = (subdomain) => `https://${subdomain ? `${subdomain}.` : ''}${DOMAIN}`;

export const SITE      = origin();             // https://vital-sandbox.com
export const API       = origin('api');        // https://api.vital-sandbox.com
export const DISCORD   = origin('discord');    // invite redirect
export const DONATE    = origin('kofi');       // donation redirect

export const DOCS      = `${SITE}/docs`;
export const WORKSPACE = `${SITE}/workspace`;
export const NEWS      = `${API}/news`;        // GET -> { posts: [...] }
export const CDN       = `${SITE}/cdn`;        // theme.css, global.css
export const UI_CDN    = `${CDN}/ui`;          // shared component set (see scripts/sync-ui.mjs)
