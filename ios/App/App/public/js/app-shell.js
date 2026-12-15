(() => {
  const appRoot = document.getElementById('appRoot');
  const appLoading = document.getElementById('appLoading');
  const scripts = [
    './js/data.js',
    './js/state.js',
    './js/pages/navigation.js',
    './js/pages/home.js',
    './js/pages/discover.js',
    './js/pages/artists.js',
    './js/pages/library.js',
    './js/pages/artist-catalog.js',
    './js/features/artist-detail.js',
    './js/features/playlist-generator.js',
    './js/features/saved-playlists.js',
    './js/features/ai-track-renderer.js',
    './js/features/chat.js',
    './js/features/artist-suggestions.js',
    './js/auth.js'
  ];

  function loadScript(source) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = source;
      script.async = false;
      script.addEventListener('load', resolve, { once: true });
      script.addEventListener('error', () => reject(new Error(`Failed to load ${source}`)), { once: true });
      document.body.appendChild(script);
    });
  }

  async function loadApp() {
    const response = await fetch('./app-shell.html');
    if (!response.ok) throw new Error(`App shell request failed with HTTP ${response.status}`);
    appRoot.innerHTML = await response.text();
    for (const source of scripts) await loadScript(source);
    appRoot.hidden = false;
    appLoading.hidden = true;
  }

  loadApp().catch((error) => {
    console.error('Soft WAV failed to load:', error);
    const message = document.createElement('p');
    message.className = 'app-load-error';
    message.setAttribute('role', 'alert');
    message.textContent = 'Soft WAV could not load. Please refresh the page to try again.';
    appRoot.replaceChildren(message);
    appRoot.hidden = false;
    appLoading.hidden = true;
  });
})();
