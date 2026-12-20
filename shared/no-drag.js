// Disables native dragging (image ghosts, links, selected text) and stops dropped files
// from navigating the webview away. Import once per app entry.

const stop = (e) => e.preventDefault();
document.addEventListener('dragstart', stop, true);
document.addEventListener('dragover', stop, true);
document.addEventListener('drop', stop, true);

// -webkit-user-drag is not inherited, so it is set on every element
const style = document.createElement('style');
style.textContent = '*, *::before, *::after { -webkit-user-drag: none; user-drag: none; }';
document.head.appendChild(style);
