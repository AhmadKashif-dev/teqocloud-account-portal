// Applies the saved theme before the app renders, so the page never flashes the wrong
// colours. A separate file (not an inline <script>) because the CSP only allows scripts
// from this origin. Keep the storage key in sync with src/theme/ThemeProvider.tsx.
(function () {
  try {
    var stored = localStorage.getItem('portal.theme');
    var theme = stored === 'light' || stored === 'dark' ? stored : 'system';
    var dark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch {
    /* storage unavailable: keep the light default */
  }
})();
