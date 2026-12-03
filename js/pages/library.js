function renderLibraryView(container) {
  container.innerHTML = `
    <header class="page-header">
      <div class="page-eyebrow">Library</div>
      <h1 class="page-title">Your saved music</h1>
    </header>
    ${currentUser ? '' : `
      <aside class="library-guest-note">
        <div>
          <div class="library-guest-title">Your library on this device</div>
          <p>Favorites save here automatically. Sign in whenever you want to sync them with your account.</p>
        </div>
        <button class="btn" type="button" onclick="openSignIn('Sign in to sync your library across devices.')">Sign in to sync</button>
      </aside>`}
    <section class="page-section">
      <div class="page-section-heading"><h2 class="page-section-title">Favorite artists</h2><button class="page-text-link" onclick="navigateView('artists')">Find artists</button></div>
      <div class="library-favorites" id="libraryFavoriteArtists"></div>
      <div class="library-empty" id="libraryFavoritesEmpty" hidden>No favorite artists yet.</div>
    </section>
    <section class="page-section">
      <div class="page-section-heading"><h2 class="page-section-title">Saved playlists</h2><button class="page-text-link" onclick="navigatePage('generate-playlist')">Make a playlist</button></div>
      <div class="library-playlists" id="libraryPlaylistGrid"></div>
    </section>`;
  const favoritesGrid = document.getElementById('libraryFavoriteArtists');
  const favorites = ARTISTS.filter(artist => favoriteArtistIds.has(artist.id));
  favorites.forEach((artist) => favoritesGrid.appendChild(createArtistCard(artist)));
  const favoritesEmpty = document.getElementById('libraryFavoritesEmpty');
  favoritesEmpty.hidden = favorites.length > 0;
  favoritesEmpty.innerHTML = currentUser
    ? 'No favorite artists yet.'
    : 'No favorites yet. Tap the heart on an artist to save it here. <button class="page-text-link" type="button" onclick="navigateView(\'artists\')">Browse artists</button>';
  renderLibraryPlaylists();
}

function renderLibraryPlaylists() {
  const container = document.getElementById('libraryPlaylistGrid');
  if (!container) return;
  if (!currentUser) {
    if (lastGeneratedPlaylist?.tracks?.length) {
      const recentTracks = lastGeneratedPlaylist.tracks.slice(0, 4).map(track =>
        `<li><span>${escapeHtml(track.artist)}</span><span>${escapeHtml(track.track)}</span></li>`
      ).join('');
      container.innerHTML = `
        <article class="saved-playlist-card library-recent-card">
          <div class="playlist-eyebrow">Latest mix · this tab</div>
          <h3 class="playlist-title">${escapeHtml(lastGeneratedPlaylist.title)}</h3>
          <div class="playlist-meta">${lastGeneratedPlaylist.tracks.length} tracks · ${escapeHtml(lastGeneratedPlaylist.mood)}</div>
          <ul class="library-track-preview">${recentTracks}</ul>
          <div class="library-recent-actions">
            <button class="btn" type="button" onclick="openPlaylistInChat()">Discuss this mix</button>
            <button class="btn" type="button" onclick="downloadLastGeneratedPlaylist()">Download</button>
          </div>
          <button class="page-text-link library-sync-link" type="button" onclick="openSignIn('Sign in to save future playlists to your account.')">Sign in to save future playlists</button>
        </article>`;
      return;
    }
    container.innerHTML = `
      <div class="library-empty library-empty-card">
        <p>Your latest mix will appear here after you make one.</p>
        <button class="btn btn-gold" type="button" onclick="navigatePage('generate-playlist')">Make your first playlist</button>
        <button class="page-text-link" type="button" onclick="openSignIn()">Sign in to sync across devices</button>
      </div>`;
    return;
  }
  if (!savedPlaylists.length) {
    container.innerHTML = '<div class="library-empty">Your saved playlists will live here. Make a playlist to get started.</div>';
    return;
  }
  container.innerHTML = savedPlaylists.map((playlist) => `<article class="saved-playlist-card">
    <div class="playlist-eyebrow">${escapeHtml(playlist.mood || 'Saved mix')}</div>
    <h3 class="playlist-title" style="font-size:1.45rem;">${escapeHtml(playlist.title)}</h3>
    <div class="playlist-meta">${playlist.tracks.length} tracks · saved ${escapeHtml(new Date(playlist.savedAt).toLocaleDateString())}</div>
    <div class="playlist-rating-stars" role="group" aria-label="Rate ${escapeHtml(playlist.title)}">
      ${[1, 2, 3, 4, 5].map(value => `<button type="button" class="rating-star ${value <= (playlist.rating || 0) ? 'selected' : ''}" aria-label="Rate ${value} out of 5 stars" aria-pressed="${value === playlist.rating}" onclick="rateSavedPlaylist('${escapeHtml(playlist.id)}',${value})">${value <= (playlist.rating || 0) ? '★' : '☆'}</button>`).join('')}
    </div>
    <div class="ai-track-links">
      <button class="btn" onclick="openPlaylistManager('${escapeHtml(playlist.id)}')">Open playlist</button>
      <button class="btn" onclick="deleteSavedPlaylist('${escapeHtml(playlist.id)}')">Remove</button>
    </div>
  </article>`).join('');
}

function refreshLibraryIfActive() {
  if (activeView === 'library') renderLibraryView(document.getElementById('mainContent'));
}

