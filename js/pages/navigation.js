// ============================================================
// RENDER
// ============================================================

function renderAll() {
  updateSidebarCounts();
  renderCurrentView();
}

const APP_VIEWS = new Set(['home', 'discover', 'artists', 'library']);
const APP_PAGE_FILES = Object.freeze({
  home: 'home.html',
  discover: 'discover.html',
  artists: 'artists.html',
  library: 'library.html',
  'generate-playlist': 'generate playlist.html',
  'suggest-artist': 'suggest artist.html'
});
const APP_PAGE_TITLES = Object.freeze({
  home: 'Home | Soft WAV',
  discover: 'Discover | Soft WAV',
  artists: 'Artists | Soft WAV',
  library: 'Library | Soft WAV',
  'generate-playlist': 'Generate a Playlist | Soft WAV',
  'suggest-artist': 'Suggest an Artist | Soft WAV'
});

function getAppPageFromPath(pathname = window.location.pathname) {
  const fileName = decodeURIComponent(pathname.split('/').pop() || '').toLowerCase();
  return Object.entries(APP_PAGE_FILES).find(([, pageFile]) => pageFile.toLowerCase() === fileName)?.[0] || null;
}

const initialPage = getAppPageFromPath() || document.body.dataset.appPage;
const legacyHashView = getAppPageFromPath() ? null : window.location.hash.slice(1);
let activeView = APP_VIEWS.has(legacyHashView)
  ? legacyHashView
  : (APP_VIEWS.has(initialPage) ? initialPage : 'home');
let artistSearchQuery = '';
let guestAccessRequested = false;
let activeAudioElement = null;

function updateViewNavigation() {
  const pageHasView = APP_VIEWS.has(document.body.dataset.appPage);
  document.querySelectorAll('.sidebar-link[data-view], .mobile-nav-link[data-view]').forEach((button) => {
    const active = pageHasView && button.dataset.view === activeView;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const collections = document.getElementById('artistCollectionNav');
  if (collections) collections.style.display = pageHasView && activeView === 'artists' ? 'block' : 'none';
  document.querySelectorAll('.sidebar-link[data-filter]').forEach((button) => {
    button.classList.toggle('active', pageHasView && activeView === 'artists' && button.dataset.filter === currentFilter);
  });
}

function navigatePage(page, event) {
  const pageFile = APP_PAGE_FILES[page];
  if (!pageFile) return true;
  if (event && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return true;
  event?.preventDefault();

  const currentPage = getAppPageFromPath();
  if (currentPage === page && document.body.dataset.appPage === page) return false;
  if (activeArtistId) closeDetail();
  history.pushState({ appPage: page }, '', `./${encodeURIComponent(pageFile)}`);
  document.body.dataset.appPage = page;
  document.title = APP_PAGE_TITLES[page];
  activeView = APP_VIEWS.has(page) ? page : 'home';
  updateViewNavigation();
  renderCurrentView();
  if (window.innerWidth <= 768) closeSidebar();
  return false;
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest('a[href]');
  if (!link || link.target || event.defaultPrevented) return;
  const destination = new URL(link.href, window.location.href);
  if (destination.origin !== window.location.origin) return;
  const page = getAppPageFromPath(destination.pathname);
  if (page) navigatePage(page, event);
});

function navigateView(view, btn, addHistory = true) {
  if (!APP_VIEWS.has(view)) return;
  if (getAppPageFromPath() !== view || document.body.dataset.appPage !== view) {
    navigatePage(view);
    return;
  }
  if (activeArtistId) closeDetail();
  activeView = view;
  updateViewNavigation();
  if (addHistory && window.location.hash !== `#${view}`) history.pushState({ view, filter: currentFilter }, '', `#${view}`);
  renderCurrentView();
  if (window.innerWidth <= 768) closeSidebar();
}

function restoreAppView(event) {
  const page = getAppPageFromPath();
  if (page) {
    document.body.dataset.appPage = page;
    document.title = APP_PAGE_TITLES[page];
    activeView = APP_VIEWS.has(page) ? page : 'home';
  } else {
    const hashView = window.location.hash.slice(1);
    activeView = APP_VIEWS.has(hashView)
      ? hashView
      : (APP_VIEWS.has(document.body.dataset.appPage) ? document.body.dataset.appPage : 'home');
    document.title = APP_PAGE_TITLES[activeView];
  }
  if (event.state?.filter && activeView === 'artists') currentFilter = event.state.filter;
  if (activeArtistId) closeDetail();
  updateViewNavigation();
  renderCurrentView();
}

window.addEventListener('popstate', restoreAppView);

function renderToolPage(container, eyebrow, title, description, buttonLabel, action) {
  container.innerHTML = `
    <header class="page-header">
      <div class="page-eyebrow">${eyebrow}</div>
      <h1 class="page-title">${title}</h1>
    </header>
    <section class="page-section">
      <p>${description}</p>
      <button class="btn btn-gold" type="button" onclick="${action}">${buttonLabel}</button>
    </section>`;
}

function renderCurrentView() {
  updateViewNavigation();
  const container = document.getElementById('mainContent');
  if (!container) return;
  if (document.body.dataset.appPage === 'generate-playlist') {
    return renderToolPage(container, 'Playlist builder', 'Generate a Playlist', 'Choose a mood, shape your artist pool, and build a playlist around the moment.', 'Open playlist builder', 'openPlaylistModal()');
  }
  if (document.body.dataset.appPage === 'suggest-artist') {
    const signedIn = Boolean(currentUser);
    return renderToolPage(
      container,
      'Community',
      'Suggest an Artist',
      'Know an artist who belongs in Soft WAV? Send a suggestion for review.',
      signedIn ? 'Suggest an artist' : 'Sign in to suggest an artist',
      signedIn ? 'openArtistSuggestionModal()' : "openSignIn('Sign in to suggest an artist.')"
    );
  }
  if (activeView === 'home') return renderHomeView(container);
  if (activeView === 'discover') return renderDiscoverView(container);
  if (activeView === 'library') return renderLibraryView(container);
  renderArtistsView(container);
}

