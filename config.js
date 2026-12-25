// Shared by the screens (index.html) and the remote (kumanda.html).
// The remote publishes the chosen look on this channel; every open screen listens and switches at once.
window.DPT_CONFIG = {
  channel: 'f5419640ac807223',
  defaultStyle: 'renkli',   // look 1 — used until the remote sends something (and when offline)
};
