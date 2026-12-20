// Disables Tab focus traversal. Runs in the capture phase, ahead of React and element handlers.
// Import once per app entry.

document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') e.preventDefault();
}, true);
