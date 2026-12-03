function renderHomeView(container) {
  const moodOptions = getDailyMoodSuggestions(4);

  const recentHistoryEntries = [];
  const topArtist = topProfileArtist();
  const savedArtists = [...favoriteArtistIds]
    .map(id => ARTISTS.find(artist => artist.id === id))
    .filter(Boolean)
    .slice(0, 2);

  const hasGeneratedPlaylist = Boolean(lastGeneratedPlaylist && lastGeneratedPlaylist.tracks?.length);
  const hasSavedPlaylist = Boolean(savedPlaylists[0] && savedPlaylists[0].tracks?.length);
  const newestSavedPlaylist = savedPlaylists[0] || null;
  const sameNewestSavedAsGenerated = Boolean(
    hasGeneratedPlaylist &&
    newestSavedPlaylist &&
    newestSavedPlaylist.title === lastGeneratedPlaylist.title &&
    newestSavedPlaylist.mood === lastGeneratedPlaylist.mood &&
    newestSavedPlaylist.tracks?.length === lastGeneratedPlaylist.tracks?.length
  );
  const hasRecentListening = hasGeneratedPlaylist || Boolean(topArtist);
  const hasFavoriteArtists = savedArtists.length > 0;

  if (hasGeneratedPlaylist) {
    recentHistoryEntries.push({
      kind: 'playlist',
      id: 'generated',
      title: lastGeneratedPlaylist.title,
      saved: false,
      meta: `${lastGeneratedPlaylist.tracks.length} tracks · ${escapeHtml(lastGeneratedPlaylist.mood || 'Generated playlist')}`
    });
  } else if (hasSavedPlaylist && !sameNewestSavedAsGenerated) {
    recentHistoryEntries.push({
      kind: 'playlist',
      id: savedPlaylists[0].id,
      title: savedPlaylists[0].title,
      saved: true,
      meta: `${savedPlaylists[0].tracks.length} tracks · ${escapeHtml(savedPlaylists[0].mood || 'Saved playlist')}`
    });
  }

  if (topArtist) {
    recentHistoryEntries.push({
      kind: 'artist',
      id: topArtist.id,
      title: topArtist.name,
      meta: `${escapeHtml(topArtist.genre.split('/')[0].trim())} · ${escapeHtml(topArtist.moods[0])}`
    });
  }

  savedArtists.forEach((artist) => {
    if (!recentHistoryEntries.some(item => item.title === artist.name)) {
      recentHistoryEntries.push({
        kind: 'artist',
        id: artist.id,
        title: artist.name,
        meta: `${escapeHtml(artist.genre.split('/')[0].trim())} · ${escapeHtml(artist.moods[0])}`
      });
    }
  });

  const historyExists = recentHistoryEntries.length > 0;
  const historyTitle = hasRecentListening
    ? 'Pick up where you left off'
    : (hasSavedPlaylist && !hasGeneratedPlaylist ? 'Recently saved' : (hasFavoriteArtists ? 'Your favorites' : ''));
  const featuredPlaylist = lastGeneratedPlaylist || newestSavedPlaylist || null;
  const featuredTitle = featuredPlaylist ? featuredPlaylist.title : 'No saved playlist yet';
  const featuredTitleClass = featuredPlaylist ? 'featured-playlist-title' : 'featured-playlist-title featured-playlist-title-empty';
  const featuredDescription = featuredPlaylist
    ? (featuredPlaylist.tracks?.length
      ? 'Curated from your recent listening.'
      : 'Saved from your latest session.')
    : 'Create a playlist from the artists in your pool and it will appear here.';
  const featuredButtonLabel = featuredPlaylist
    ? 'Open playlist'
    : 'Create a playlist';

  const historyMarkup = historyTitle ? `
    <section class="page-section">
      <div class="page-section-heading">
        <h2 class="page-section-title">${historyTitle}</h2>
        <button class="page-text-link" onclick="navigateView('library')">Library</button>
      </div>
      <div class="home-history-row">
        ${recentHistoryEntries.slice(0, 4).map((item) => `
          <button class="home-history-card" type="button" data-kind="${item.kind}" data-id="${escapeHtml(item.id)}" aria-label="Open ${escapeHtml(item.title)}">
            <span class="home-history-label">${item.kind === 'playlist' ? (item.saved ? 'Recently saved' : 'Recent playlist') : 'Artist'}</span>
            <span class="home-history-name">${escapeHtml(item.title)}</span>
            <span class="home-history-meta">${item.meta}</span>
          </button>
        `).join('')}
      </div>
    </section>
  ` : '';

  const featuredMarkup = featuredPlaylist ? `
    <section class="page-section">
      <div class="page-section-heading">
        <h2 class="page-section-title">Featured</h2>
        <button class="page-text-link featured-header-link" type="button" data-featured-kind="${featuredPlaylist.tracks?.length ? 'playlist' : 'saved'}" data-featured-id="${featuredPlaylist.id || 'new'}">Open</button>
      </div>
      <article class="featured-playlist">
        <div class="featured-playlist-body">
          <div class="featured-playlist-eyebrow">${featuredPlaylist.tracks?.length ? 'Recent playlist' : 'Saved playlist'}</div>
          <h3 class="featured-playlist-title">${escapeHtml(featuredTitle)}</h3>
          <p class="featured-playlist-dek">${featuredDescription}</p>
          <div class="featured-playlist-meta">
            <span>${featuredPlaylist.tracks?.length || 0} tracks</span>
            <span>${escapeHtml(featuredPlaylist.mood || 'Curated')}</span>
          </div>
          <div class="featured-playlist-actions">
            <button class="btn btn-gold home-featured-cta" type="button" data-featured-kind="${featuredPlaylist.tracks?.length ? 'playlist' : 'saved'}" data-featured-id="${featuredPlaylist.id || 'new'}">${featuredButtonLabel}</button>
          </div>
        </div>
      </article>
    </section>
  ` : '';

  container.innerHTML = `
    <header class="page-header">
      <div class="page-eyebrow">Home</div>
      <h1 class="page-title">Your listening</h1>
    </header>
    <section class="page-section">
      <div class="page-section-heading"><h2 class="page-section-title">Today's moods</h2><button class="page-text-link" onclick="navigateView('discover')">Explore all</button></div>
      <div class="home-mood-grid">
        ${moodOptions.map((mood, index) => `
          <button class="home-mood-button" type="button" data-mood-name="${escapeHtml(mood.name)}">
            <span class="home-mood-copy">
              <span class="home-mood-title">${escapeHtml(mood.name)}</span>
              <span class="home-mood-description">${escapeHtml(mood.description)}</span>
            </span>
            <span class="home-mood-index">0${index + 1}</span>
          </button>
        `).join('')}
      </div>
    </section>
    ${featuredMarkup}
    ${historyMarkup}
    <section class="page-section">
      <div class="page-section-heading"><h2 class="page-section-title">Recently added</h2><button class="page-text-link" onclick="navigateView('artists')">View all</button></div>
      <div class="home-artist-row" id="homeArtistGrid"></div>
    </section>`;

  container.querySelectorAll('.home-mood-button[data-mood-name]').forEach((button) => {
    button.addEventListener('click', () => startPlaylistForMood(button.dataset.moodName));
  });

  document.querySelectorAll('.home-history-card').forEach((button) => {
    const kind = button.dataset.kind;
    const id = button.dataset.id;
    button.addEventListener('click', () => {
      if (kind === 'artist') {
        openDetail(id);
        return;
      }
      if (kind === 'playlist' && id === 'generated') {
        renderPlaylistOutput({
          title: lastGeneratedPlaylist.title,
          mood: lastGeneratedPlaylist.mood,
          tracks: lastGeneratedPlaylist.tracks.map(track => {
            const item = { artist: track.artist, track: track.track };
            if (track.reason) item.reason = track.reason;
            return item;
          }),
          providerStates: {},
          attribution: [],
          providerKnowledge: {}
        }, lastGeneratedPlaylist.mood || 'Curated');
        return;
      }
      if (kind === 'playlist' && id) openPlaylistManager(id);
    });
  });

  document.querySelectorAll('.home-featured-cta, .featured-header-link').forEach((button) => {
    button.addEventListener('click', () => {
      const kind = button.dataset.featuredKind;
      const id = button.dataset.featuredId;
      if (kind === 'generate' || !featuredPlaylist) {
        openPlaylistModal();
        return;
      }
      if (kind === 'playlist' && featuredPlaylist.tracks?.length) {
        renderPlaylistOutput({
          title: featuredPlaylist.title,
          mood: featuredPlaylist.mood,
          tracks: featuredPlaylist.tracks.map(track => {
            const item = { artist: track.artist, track: track.track };
            if (track.reason) item.reason = track.reason;
            return item;
          }),
          providerStates: {},
          attribution: [],
          providerKnowledge: {}
        }, featuredPlaylist.mood || 'Curated');
        return;
      }
      if (id && id !== 'new') openPlaylistManager(id);
    });
  });

  const grid = document.getElementById('homeArtistGrid');
  ARTISTS.filter(artist => artist.group === 'g4').slice(0, 6).forEach((artist) => {
    const card = createArtistCard(artist);
    card.classList.add('home-artist-card');
    grid.appendChild(card);
  });
}

