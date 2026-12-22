const HOME_DAILY_PICK_COUNT = 6;
const HOME_DAILY_CACHE_PREFIX = 'softwav_daily_picks_v5';
const HOME_DAILY_DISCOVERY_GROUPS = new Set(['g2', 'g3', 'g4']);
const HOME_DAILY_IMAGE_HOSTS = [
  'cdn-images.dzcdn.net',
  'cdns-images.dzcdn.net',
  'e-cdns-images.dzcdn.net',
  'e-cdn-images.dzcdn.net',
];
const homeDailyRequests = new Map();

function getHomeDailyDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function readHomeDailyCache(dateKey) {
  try {
    const raw = localStorage.getItem(`${HOME_DAILY_CACHE_PREFIX}:${dateKey}`);
    if (!raw) return null;
    const tracks = JSON.parse(raw);
    if (!Array.isArray(tracks) || tracks.length !== HOME_DAILY_PICK_COUNT) return null;
    const validTracks = tracks.every(track =>
      typeof track?.artist?.name === 'string' &&
      typeof track?.title === 'string' &&
      track?.preview?.available === true &&
      typeof track?.preview?.url === 'string'
    );
    return validTracks ? tracks : null;
  } catch (error) {
    console.warn('Today’s saved picks could not be restored:', error);
    return null;
  }
}

function saveHomeDailyCache(dateKey, tracks) {
  try {
    localStorage.setItem(`${HOME_DAILY_CACHE_PREFIX}:${dateKey}`, JSON.stringify(tracks));
  } catch (error) {
    console.warn('Today’s picks could not be cached:', error);
  }
}

function renderHomeDailyTracks(container, tracks) {
  container.innerHTML = tracks.map((track, index) => {
    const artistName = track.artist?.name || 'Soft WAV selection';
    const trackTitle = track.title || 'Untitled track';
    const albumTitle = track.album?.title || 'Daily listening';
    const mood = track.dailyMood || findCatalogArtist(artistName)?.moods?.[0] || 'Soulful';
    const artwork = safeMusicLink(track.artwork || track.album?.cover || '', HOME_DAILY_IMAGE_HOSTS);
    const query = `${artistName} ${trackTitle}`;
    const safeTrackJson = escapeHtml(JSON.stringify(track));

    return `<article class="home-daily-card ${index === 0 ? 'home-daily-card-lead' : ''}">
      <div class="home-daily-artwork">
        ${artwork ? `<img src="${escapeHtml(artwork)}" alt="Cover art for ${escapeHtml(trackTitle)}" loading="lazy">` : '<span class="home-daily-artwork-fallback" aria-hidden="true">Soft WAV</span>'}
        <button type="button" class="home-daily-artwork-play" aria-label="Preview ${escapeHtml(trackTitle)} by ${escapeHtml(artistName)}" onclick="playDeezerPreview(${safeTrackJson},this)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.8v10.4a.8.8 0 0 0 1.2.7l8.4-5.2a.8.8 0 0 0 0-1.4l-8.4-5.2a.8.8 0 0 0-1.2.7Z" fill="currentColor"/></svg>
        </button>
      </div>
      <div class="home-daily-card-copy">
        <div class="home-daily-card-kicker">${escapeHtml(mood)}</div>
        <h3>${escapeHtml(trackTitle)}</h3>
        <p>${escapeHtml(artistName)} <span aria-hidden="true">·</span> ${escapeHtml(albumTitle)}</p>
        <div class="home-daily-card-actions">
          ${renderStreamingServiceLink(query, 'home-streaming-link')}
        </div>
      </div>
    </article>`;
  }).join('');
}

function renderHomeDailyUnavailable(container, dateKey) {
  container.innerHTML = `
    <div class="home-daily-unavailable" role="status">
      <span>Today’s picks are taking a moment to arrive.</span>
      <button type="button" class="page-text-link" data-home-daily-retry>Try again</button>
    </div>`;
  container.querySelector('[data-home-daily-retry]')?.addEventListener('click', () => {
    loadHomeDailySongs(container, dateKey, true);
  });
}

async function fetchHomeDailyTrack(candidate) {
  const query = `${candidate.artist} ${candidate.track}`;
  const response = await fetch(apiUrl(`/api/deezer/search?q=${encodeURIComponent(query)}&limit=8`));
  if (!response.ok) throw new Error(`Daily music search failed (${response.status}).`);
  const payload = await response.json();
  const engine = globalThis.SoftWavRecommendationEngine;
  if (!engine || typeof engine.findExactDeezerTrackMatch !== 'function') {
    throw new Error('Exact music matching is unavailable.');
  }
  const match = engine.findExactDeezerTrackMatch(candidate, payload?.results);
  if (!match?.preview?.available || !match.preview.url) return null;
  return { ...match, dailyMood: candidate.mood };
}

async function fetchHomeDailySearch(artist) {
  const query = artist.name;
  const response = await fetch(apiUrl(`/api/deezer/search?q=${encodeURIComponent(query)}&limit=10`));
  if (!response.ok) throw new Error(`Daily music search failed (${response.status}).`);
  const payload = await response.json();
  const engine = globalThis.SoftWavRecommendationEngine;
  const expectedArtist = engine.normalizeSearchText(artist.name);
  return Array.isArray(payload?.results)
    ? payload.results
      .filter(track => engine.normalizeSearchText(track?.artist?.name) === expectedArtist)
      .map(track => ({ ...track, dailyMood: artist.moods?.[0] || artist.genre || 'Curated' }))
    : [];
}

function createHomeDailyRandom(date) {
  let seed = Math.floor(Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ) / 86400000) >>> 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function getHomeDailyArtistInterests(engine) {
  const interests = {};
  ARTISTS.forEach((artist) => {
    const interest = Number(userProfile?.artistInterests?.[artist.id]) || 0;
    if (interest > 0) interests[engine.normalizeSearchText(artist.name)] = interest;
  });

  const feedback = typeof getTrackFeedbackState === 'function' ? getTrackFeedbackState() : {};
  Object.entries(feedback.plays || {}).forEach(([key, play]) => {
    const artistKey = engine.normalizeSearchText(String(key).split('::')[0].replace(/-/g, ' '));
    const playCount = Number(play?.count) || 0;
    if (artistKey && playCount > 0) {
      interests[artistKey] = (interests[artistKey] || 0) + Math.min(3, Math.log2(playCount + 1));
    }
  });
  try {
    const details = JSON.parse(localStorage.getItem('softwav_track_details') || '{}');
    Object.entries(details).forEach(([key, track]) => {
      const artistKey = engine.normalizeSearchText(track?.artist || '');
      if (!artistKey) return;
      const rating = Number(feedback.ratings?.[key]) || 0;
      const liked = Boolean(feedback.likes?.[key]);
      const interest = (rating >= 4 ? 2 : 0) + (liked ? 2 : 0);
      if (interest > 0) interests[artistKey] = (interests[artistKey] || 0) + interest;
    });
  } catch (error) {
    console.warn('Listening preferences could not be restored for today’s picks:', error);
  }
  return interests;
}

function rankHomeDailyTracks(engine, candidates, date) {
  if (!candidates.size) return [];
  const feedback = typeof getTrackFeedbackState === 'function' ? getTrackFeedbackState() : {};
  const recentlySuggested = typeof getRecentlySuggestedTrackKeys === 'function'
    ? getRecentlySuggestedTrackKeys()
    : [];
  const knownTrackKeys = typeof getKnownTrackKeys === 'function'
    ? getKnownTrackKeys(feedback)
    : [];
  return engine.selectDailyTrackRotation([...candidates.values()], {
    count: HOME_DAILY_PICK_COUNT,
    feedback,
    knownTrackKeys,
    recentlySuggested,
    artistInterests: getHomeDailyArtistInterests(engine),
    editorialArtistNames: ARTISTS
      .filter(artist => HOME_DAILY_DISCOVERY_GROUPS.has(artist.group))
      .map(artist => artist.name),
    random: createHomeDailyRandom(date),
  });
}

async function resolveHomeDailySongs(dateKey, date) {
  const engine = globalThis.SoftWavRecommendationEngine;
  if (
    !engine ||
    typeof engine.getDailyTrackSuggestions !== 'function' ||
    typeof engine.getDailyDiscoverySeeds !== 'function' ||
    typeof engine.selectDailyTrackRotation !== 'function'
  ) {
    throw new Error('Daily curation is unavailable.');
  }

  const candidates = new Map();
  const addCandidate = (track) => {
    if (!track?.preview?.available || !track.preview.url) return;
    const key = getTrackFeedbackKey(track);
    if (key && !candidates.has(key)) candidates.set(key, track);
  };
  const deeperArtists = ARTISTS.filter(artist => HOME_DAILY_DISCOVERY_GROUPS.has(artist.group));
  const widerArtists = ARTISTS.filter(artist => !HOME_DAILY_DISCOVERY_GROUPS.has(artist.group));
  const artistInterests = getHomeDailyArtistInterests(engine);
  const familiarArtists = Object.entries(artistInterests)
    .sort((left, right) => right[1] - left[1])
    .map(([name]) => ARTISTS.find(artist => engine.normalizeSearchText(artist.name) === name))
    .filter(Boolean)
    .slice(0, 2);
  const selectedArtists = [
    ...engine.getDailyDiscoverySeeds(deeperArtists.map(artist => artist.name), 6, date),
    ...familiarArtists,
  ].map(name => typeof name === 'string' ? ARTISTS.find(artist => artist.name === name) : name)
    .filter(Boolean)
    .filter((artist, index, artists) => artists.findIndex(item => item.id === artist.id) === index);
  const discoveryResults = await Promise.all(selectedArtists.map(async (artist) => {
    try {
      return await fetchHomeDailySearch(artist);
    } catch (error) {
      console.warn(`Could not search today’s ${artist.name} tracks:`, error);
      return [];
    }
  }));
  discoveryResults.flat().forEach(addCandidate);

  let picks = rankHomeDailyTracks(engine, candidates, date);
  if (picks.length < HOME_DAILY_PICK_COUNT) {
    const deepAndFamiliarArtists = [...new Map(
      [...deeperArtists, ...familiarArtists].map(artist => [artist.id, artist])
    ).values()];
    const fallbackPools = [deepAndFamiliarArtists, widerArtists];
    for (const artistPool of fallbackPools) {
      if (picks.length >= HOME_DAILY_PICK_COUNT) break;
      const catalogCandidates = engine.getDailyTrackSuggestions(
        artistPool,
        Math.min(24, artistPool.length * 3),
        date
      );
      for (let offset = 0; offset < catalogCandidates.length && picks.length < HOME_DAILY_PICK_COUNT; offset += 3) {
        const batch = catalogCandidates.slice(offset, offset + 3);
        const results = await Promise.all(batch.map(async candidate => {
          try {
            return await fetchHomeDailyTrack(candidate);
          } catch (error) {
            console.warn(`Could not verify today’s pick ${candidate.artist} — ${candidate.track}:`, error);
            return null;
          }
        }));
        results.filter(Boolean).forEach(addCandidate);
        picks = rankHomeDailyTracks(engine, candidates, date);
      }
    }
  }

  if (picks.length !== HOME_DAILY_PICK_COUNT) {
    throw new Error(`Only ${picks.length} playable daily picks were found.`);
  }
  saveHomeDailyCache(dateKey, picks);
  recordRecentlySuggestedTracks(picks);
  return picks;
}

async function loadHomeDailySongs(container, dateKey = getHomeDailyDateKey(), forceRefresh = false) {
  if (!container) return;
  if (!forceRefresh) {
    const cached = readHomeDailyCache(dateKey);
    if (cached) {
      renderHomeDailyTracks(container, cached);
      return;
    }
  }

  container.innerHTML = '<div class="home-daily-loading" role="status">Finding today’s records…</div>';
  try {
    let request = homeDailyRequests.get(dateKey);
    if (!request || forceRefresh) {
      const today = new Date(`${dateKey}T12:00:00`);
      request = resolveHomeDailySongs(dateKey, today);
      homeDailyRequests.set(dateKey, request);
      const clearRequest = () => {
        if (homeDailyRequests.get(dateKey) === request) homeDailyRequests.delete(dateKey);
      };
      request.then(clearRequest, clearRequest);
    }
    const tracks = await request;
    if (container.isConnected) renderHomeDailyTracks(container, tracks);
  } catch (error) {
    console.error('Today’s song selection failed:', error);
    if (container.isConnected) renderHomeDailyUnavailable(container, dateKey);
  }
}

function renderHomeView(container) {
  const moodOptions = getDailyMoodSuggestions(4);
  const today = new Date();
  const dailyDateKey = getHomeDailyDateKey(today);
  const dailyDateLabel = today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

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
    <section class="home-daily-section" aria-labelledby="homeDailyTitle">
      <div class="home-daily-heading">
        <div>
          <div class="home-daily-eyebrow">The Soft WAV edit · ${escapeHtml(dailyDateLabel)}</div>
            <h2 id="homeDailyTitle">On rotation today</h2>
            <p>A balanced mix of fresh finds, familiar sounds, and deeper cuts.</p>
        </div>
      </div>
      <div class="home-daily-grid" id="homeDailySongs" aria-live="polite">
        <div class="home-daily-loading" role="status">Finding today’s records…</div>
      </div>
    </section>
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
  loadHomeDailySongs(document.getElementById('homeDailySongs'), dailyDateKey);
}

