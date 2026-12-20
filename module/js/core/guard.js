/*----------------------------------------------------------------
     Resource: Vital.kit
     Script: core: guard.js
     Author: ov-studio
     Developer(s): Aviril, Tron, Mario, Аниса, A-Variakojiene
     DOC: 23/11/2026
     Desc: Guard Utils
----------------------------------------------------------------*/


//////////////////
// Core: Guard //
//////////////////

// Blocks browser-native accelerators (reload, devtools, print, find, view-source)
// while the webview is focused.
const blocked_keys = new Set(['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']);
const blocked_combos = new Set(['KeyR', 'KeyU', 'KeyP', 'KeyF', 'KeyG']);

window.addEventListener('keydown', (e) => {
    if (blocked_keys.has(e.key)) e.preventDefault();
    if ((e.ctrlKey || e.metaKey) && blocked_combos.has(e.code)) e.preventDefault();
}, true);


// No native context menu: it would expose browser internals.
window.addEventListener('contextmenu', (e) => e.preventDefault(), true);


// History navigation would swap the page for the previous document (the UI vanishes and
// returns without its state), so the mouse side buttons, Alt+Left / Alt+Right and the
// browser back / forward keys are blocked.
['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick'].forEach((type) => {
    window.addEventListener(type, (e) => {
        if (e.button === 3 || e.button === 4) e.preventDefault();
    }, true);
});

window.addEventListener('keydown', (e) => {
    if ((e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) || e.key === 'BrowserBack' || e.key === 'BrowserForward') {
        e.preventDefault();
    }
}, true);


// Fallback for navigation the browser still handles natively: keeps the current entry on
// top of the history, so back / forward lands on the same page again.
try {
    history.replaceState({ vsdk: 0 }, '');
    history.pushState({ vsdk: 1 }, '');
    window.addEventListener('popstate', () => {
        try { history.pushState({ vsdk: 1 }, ''); } catch (_) {}
    });
} catch (_) {}
