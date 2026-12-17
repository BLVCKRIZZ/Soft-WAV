// ============================================================
// DETAIL PANEL
// ============================================================

const artistImageCache = {};
const starterTrackArtworkCache = new Map();
let previewRequestSequence = 0;
let activePreviewButton = null;

function beginPreviewRequest() {
  previewRequestSequence += 1;
  const previousButton = activePreviewButton;
  activePreviewButton = null;
  if (previousButton) setPreviewButtonLoading(previousButton, false);
  return previewRequestSequence;
}

function isCurrentPreviewRequest(requestId) {
  return requestId === previewRequestSequence;
}

function matchesPreviewArtist(candidate, requested) {
  const actual = normalizeSearchText(candidate);
  const target = normalizeSearchText(requested);
  return Boolean(actual && target && (
    actual === target ||
    actual.startsWith(`${target} feat `) ||
    actual.startsWith(`${target} ft `) ||
    actual.startsWith(`${target} featuring `)
  ));
}

function matchesPreviewTitle(candidate, requested) {
  const actual = normalizeSearchText(candidate);
  const target = normalizeSearchText(requested);
  return Boolean(actual && target && (actual === target || actual.startsWith(`${target} `)));
}

function isAlternatePreviewVersion(title) {
  return /\b(remix|cover|edit|bootleg|flip|rework|live|radio|instrumental|mashup|mix|karaoke|sped up|slowed)\b/i.test(String(title || ''));
}

function setPreviewButtonLoading(button, loading) {
  if (!button) return;
  if (loading && activePreviewButton && activePreviewButton !== button) {
    const previousButton = activePreviewButton;
    activePreviewButton = null;
    setPreviewButtonLoading(previousButton, false);
  }
  if (loading) activePreviewButton = button;
  else if (activePreviewButton === button) activePreviewButton = null;
  const artworkButton = button.classList.contains('home-daily-artwork-play');
  if (loading) {
    if (!('previewText' in button.dataset)) button.dataset.previewText = button.textContent;
    button.disabled = true;
    button.classList.add('preview-loading');
    button.setAttribute('aria-busy', 'true');
    if (!artworkButton) button.textContent = 'Loading…';
    return;
  }

  button.disabled = false;
  button.classList.remove('preview-loading');
  button.removeAttribute('aria-busy');
  if (!artworkButton && 'previewText' in button.dataset) {
    button.textContent = button.dataset.previewText;
  }
  delete button.dataset.previewText;
}

function discardPreviewAudio(audio) {
  audio.pause();
  audio.removeAttribute('src');
  audio.load?.();
  audio.remove();
}

function resolveArtistImageUrl(artist) {
  if (!artist) return Promise.resolve('');
  if (artist.image) return Promise.resolve(artist.image);

  const key = artist.id || artist.name;
  if (artistImageCache[key]) {
    artist.image = artistImageCache[key];
    return Promise.resolve(artist.image);
  }

  const query = (artist.name || '').trim();
  if (!query) return Promise.resolve('');

  const normalizedName = normalizeSearchText(query);
  return fetch(apiUrl(`/api/deezer/artist/search?q=${encodeURIComponent(query)}&limit=5`))
    .then((response) => {
      if (!response.ok) return '';
      return response.json();
    })
    .then((data) => {
      const artistResult = (data?.results || []).find(result => normalizeSearchText(result?.name) === normalizedName);
      const url = safeMusicLink(artistResult?.picture || '', ['cdn-images.dzcdn.net']);
      if (url) {
        artistImageCache[key] = url;
        artist.image = url;
      }
      return url;
    })
    .catch(() => '');
}

function resolveStarterTrackArtwork(artistName, trackName) {
  const cacheKey = `${normalizeSearchText(artistName)}::${normalizeSearchText(trackName)}`;
  if (starterTrackArtworkCache.has(cacheKey)) return starterTrackArtworkCache.get(cacheKey);

  const query = `${artistName} ${trackName}`.trim();
  const artworkPromise = fetch(apiUrl(`/api/deezer/search?q=${encodeURIComponent(query)}&limit=5`))
    .then((response) => response.ok ? response.json() : null)
    .then((payload) => {
      const match = (payload?.results || []).find((result) =>
        normalizeSearchText(result?.artist?.name) === normalizeSearchText(artistName) &&
        normalizeSearchText(result?.title) === normalizeSearchText(trackName)
      );
      return safeMusicLink(match?.artwork || match?.album?.cover || '', ['cdn-images.dzcdn.net']);
    })
    .catch(() => '');

  starterTrackArtworkCache.set(cacheKey, artworkPromise);
  return artworkPromise;
}

function createTrackArtworkMarkup(artistName, trackName, trackKey = '') {
  return `<span class="track-album-art" data-track-key="${escapeHtml(trackKey)}" data-art-artist="${escapeHtml(artistName)}" data-art-track="${escapeHtml(trackName)}" role="img" aria-label="Album artwork for ${escapeHtml(trackName)}"></span>`;
}

function hydrateTrackArtwork(container) {
  if (!container) return;
  container.querySelectorAll('.track-album-art[data-art-artist][data-art-track]').forEach(async (element) => {
    const artwork = await resolveStarterTrackArtwork(element.dataset.artArtist, element.dataset.artTrack);
    if (artwork && element.isConnected) element.style.backgroundImage = `url("${artwork}")`;
  });
}

function openDetail(artistId) {
  const artist = ARTISTS.find(a => a.id === artistId);
  if (!artist) return;

  activeArtistId = artistId;

  document.querySelectorAll('.artist-card').forEach(c => {
    c.classList.toggle('active', c.dataset.id === artistId);
  });

  const panel = document.getElementById('detailInner');
  const moodTagsHtml = artist.moods.map(m => `<span class="mood-tag">${escapeHtml(m)}</span>`).join('');
  const tracksHtml = artist.tracks.map((t, i) => {
    const raw = artist.name + ' ' + t;
    const trackKey = getTrackFeedbackKey({ artist: artist.name, track: t });
    return `<div class="track-item" style="display:flex;align-items:center;gap:0.75rem;padding:0.6rem 0;border-bottom:1px solid var(--border);">
      <span class="track-num">0${i+1}</span>
      ${createTrackArtworkMarkup(artist.name, t, trackKey)}
      <span class="track-name" style="flex:1;">${escapeHtml(t)}</span>
      <button type="button" class="track-spotify" onclick="playChatTrackPreview(${escapeHtml(JSON.stringify(artist.name))},${escapeHtml(JSON.stringify(t))},this)" aria-label="Preview ${escapeHtml(t)} by ${escapeHtml(artist.name)}">Preview</button>
      ${renderStreamingServiceLink(raw, 'track-spotify')}
    </div>`;
  }).join('');

  const artistRatings = JSON.parse(localStorage.getItem('softwav_artist_ratings') || '{}');
  const currentArtistRating = Number(artistRatings[artist.id] || 0);

  panel.innerHTML = `
    <button class="detail-close" onclick="closeDetail()">✕</button>

    <div class="detail-artist-header">
      <div class="detail-art-thumb" hidden role="img" aria-label="${escapeHtml(artist.name)} artist portrait"></div>
      <div class="detail-artist-meta">
        <div class="detail-group-label">${escapeHtml(SECTION_LABELS[artist.group] || 'Artist')}</div>
        <div class="detail-name">${escapeHtml(artist.name)}</div>
        <div class="detail-artist-sub">${escapeHtml(artist.genre.toUpperCase())}</div>
      </div>
    </div>

    <div class="detail-genre">${escapeHtml(artist.genre)}</div>
    ${artist.verified === false ? '<div class="detail-about" role="status">AI-generated profile; tracks and details have not been independently verified.</div>' : ''}

    <div class="detail-platform-grid">
      ${renderStreamingServiceLink(artist.name, 'detail-platform-btn')}
    </div>

    <div class="detail-star-row" aria-label="Rate this artist">
      ${[1, 2, 3, 4, 5].map(value => `<button type="button" class="star-rating-btn ${value <= currentArtistRating ? 'active' : ''}" data-value="${value}" aria-label="Rate ${value} out of 5 stars" aria-pressed="${value === currentArtistRating}" onclick="rateArtist('${artist.id}', ${value})">★</button>`).join('')}
    </div>

    <hr class="detail-divider">

    <div class="detail-section-label">About</div>
    <div class="detail-about">${escapeHtml(artist.about)}</div>

    <hr class="detail-divider">

    <div class="detail-section-label">Sound</div>
    <div class="detail-sound">${escapeHtml(artist.sound)}</div>

    <hr class="detail-divider">

    <div class="detail-section-label">Moods</div>
    <div class="mood-tags">${moodTagsHtml}</div>

    ${tracksHtml ? `<hr class="detail-divider"><div class="detail-section-label">Starter Tracks</div><div class="tracks-list">${tracksHtml}</div><hr class="detail-divider">` : ''}

    <div class="sounds-like-section">
      <div class="detail-section-label">Sounds Like This</div>
      <div style="font-size:0.65rem;color:var(--muted);margin-bottom:0.6rem;">Describe a feeling or reference track — get 5 matches from the artist pool</div>
      <div class="sounds-like-input-wrap">
        <input type="text" class="sounds-like-input" id="soundsLikeInput" placeholder="e.g. Nights by Frank Ocean but sadder...">
        <button class="btn" onclick="runSoundsLike('${artist.id}')" id="soundsLikeBtn">Find</button>
      </div>
      <div id="soundsLikeResults"></div>
    </div>

    <hr class="detail-divider">

    <div class="detail-section">
      <div class="detail-section-label">Deezer Preview</div>
      <div class="sounds-like-input-wrap">
        <input type="text" class="sounds-like-input" id="deezerSearchInput" value="${escapeHtml(artist.name)}" placeholder="Search Deezer by artist or title">
        <button class="btn" onclick="searchDeezerForArtist()">Search</button>
      </div>
      <div id="deezerResults" class="audius-results"></div>
    </div>
  `;

  const detailArtThumb = document.querySelector('.detail-art-thumb');
  if (detailArtThumb) {
    resolveArtistImageUrl(artist).then((imageUrl) => {
      if (imageUrl && activeArtistId === artist.id) {
        detailArtThumb.style.backgroundImage = `url('${escapeHtml(imageUrl)}')`;
        detailArtThumb.hidden = false;
      }
    });
  }
  hydrateTrackArtwork(panel);

  document.getElementById('detailPanel').classList.add('open');
  document.getElementById('detailOverlay').classList.add('open');
  window.setTimeout(() => {
    searchDeezerForArtist();
  }, 80);
}

function updateMiniPlayer(audio = activeAudioElement) {
  if (!audio || audio !== activeAudioElement) return;
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  const currentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  document.getElementById('miniPlayerCurrentTime').textContent = formatPlaybackTime(currentTime);
  document.getElementById('miniPlayerDuration').textContent = formatPlaybackTime(duration);
  document.getElementById('miniPlayerSeek').value = String(duration > 0 ? (currentTime / duration) * 100 : 0);
  const toggle = document.getElementById('miniPlayerToggle');
  toggle.textContent = audio.paused ? '▶' : 'Ⅱ';
  toggle.setAttribute('aria-label', audio.paused ? 'Play preview' : 'Pause preview');
}

function setMiniPlayer(track, provider, audio) {
  activeAudioElement = audio;
  const player = document.getElementById('miniPlayer');
  const artist = typeof track.artist === 'string'
    ? track.artist
    : track.artist?.name || track.user?.name || 'Unknown artist';
  const artwork = track.artwork || track.artworkUrl || track.album?.cover_medium || track.album?.cover || track.user?.profile_picture || '';
  document.getElementById('miniPlayerTitle').textContent = track.title || track.track || 'Audio preview';
  document.getElementById('miniPlayerArtist').textContent = `${artist} · ${provider}`;
  const art = document.getElementById('miniPlayerArt');
  art.src = artwork || './Assets/soft-wav-app-icon-dark.svg';
  player.hidden = false;
  document.body.classList.add('has-mini-player');
  audio.addEventListener('timeupdate', () => updateMiniPlayer(audio));
  audio.addEventListener('loadedmetadata', () => updateMiniPlayer(audio));
  audio.addEventListener('play', () => updateMiniPlayer(audio));
  audio.addEventListener('pause', () => updateMiniPlayer(audio));
  audio.addEventListener('ended', () => {
    if (!savedPlaylistPlayback) hideMiniPlayer(audio);
  });
  audio.addEventListener('error', () => {
    if (activeAudioElement === audio) {
      hideMiniPlayer(audio);
      showTooltip('This audio preview is no longer available.');
    }
  });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || track.track || 'Audio preview',
      artist,
      album: provider,
      artwork: artwork ? [{ src: artwork, sizes: '512x512', type: 'image/jpeg' }] : []
    });
    navigator.mediaSession.setActionHandler('play', () => toggleMiniPlayerPlayback());
    navigator.mediaSession.setActionHandler('pause', () => toggleMiniPlayerPlayback());
    navigator.mediaSession.setActionHandler('stop', () => {
      beginPreviewRequest();
      savedPlaylistPlayback = null;
      clearInjectedAudio();
    });
  }
  window.SoftWavNative?.hapticSuccess();
  updateMiniPlayer(audio);
}

function hideMiniPlayer(audio) {
  if (audio && activeAudioElement !== audio) return;
  activeAudioElement = null;
  document.getElementById('miniPlayer').hidden = true;
  document.body.classList.remove('has-mini-player');
}

async function toggleMiniPlayerPlayback() {
  if (!activeAudioElement) return;
  if (!activeAudioElement.paused) {
    activeAudioElement.pause();
    return;
  }
  try {
    await activeAudioElement.play();
  } catch (error) {
    console.error('toggleMiniPlayerPlayback:', error);
    showTooltip('The preview could not resume. Try playing it again.');
  }
}

function setupMiniPlayerControls() {
  document.getElementById('miniPlayerToggle').addEventListener('click', toggleMiniPlayerPlayback);
  document.getElementById('miniPlayerStop').addEventListener('click', () => {
    beginPreviewRequest();
    savedPlaylistPlayback = null;
    clearInjectedAudio();
  });
  document.getElementById('miniPlayerSeek').addEventListener('input', (event) => {
    if (!activeAudioElement || !Number.isFinite(activeAudioElement.duration)) return;
    activeAudioElement.currentTime = (Number(event.currentTarget.value) / 100) * activeAudioElement.duration;
    updateMiniPlayer(activeAudioElement);
  });
}

function clearInjectedAudio() {
  hideMiniPlayer();
  document.querySelectorAll('audio, video').forEach(node => {
    node.pause?.();
    node.removeAttribute('src');
    node.load?.();
    node.remove();
  });
}

function closeDetail() {
  document.getElementById('detailPanel').classList.remove('open');
  document.getElementById('detailOverlay').classList.remove('open');
  document.querySelectorAll('.artist-card').forEach(c => c.classList.remove('active'));
  activeArtistId = null;
}

function getTrackFeedbackState() {
  const ratings = JSON.parse(localStorage.getItem('softwav_track_ratings') || '{}');
  const likes = JSON.parse(localStorage.getItem('softwav_track_likes') || '{}');
  const plays = JSON.parse(localStorage.getItem('softwav_track_plays') || '{}');
  const details = JSON.parse(localStorage.getItem('softwav_track_details') || '{}');
  const albumTotals = {};

  Object.entries(details).forEach(([key, track]) => {
    const albumKey = normalizeSearchText(track.album || '');
    if (!albumKey) return;
    const rating = Number(ratings[key] || 0);
    const preference = (rating >= 4 ? rating - 3 : rating > 0 && rating <= 2 ? rating - 3 : 0) + (likes[key] ? 1 : 0);
    if (!preference) return;
    albumTotals[albumKey] = (albumTotals[albumKey] || 0) + preference;
  });

  const albumPreferences = Object.fromEntries(
    Object.entries(albumTotals).map(([album, preference]) => [album, Math.max(-2, Math.min(2, preference))])
  );

  return { ratings, likes, plays, albumPreferences };
}

function getKnownTrackKeys(feedback = getTrackFeedbackState()) {
  const explicitlyKnown = JSON.parse(localStorage.getItem('softwav_known_tracks') || '{}');
  const known = new Set([
    ...Object.keys(explicitlyKnown).filter(key => explicitlyKnown[key]),
    ...Object.keys(feedback.likes).filter(key => feedback.likes[key]),
    ...Object.keys(feedback.ratings).filter(key => Number(feedback.ratings[key]) > 0),
    ...Object.keys(feedback.plays).filter(key => Number(feedback.plays[key]?.count) > 0),
  ]);

  const playlists = [lastGeneratedPlaylist, ...(Array.isArray(savedPlaylists) ? savedPlaylists : [])];
  try {
    const storedPlaylists = JSON.parse(localStorage.getItem('softwav_local_playlists') || '[]');
    if (Array.isArray(storedPlaylists)) playlists.push(...storedPlaylists);
  } catch {}

  playlists.forEach((playlist) => {
    (Array.isArray(playlist?.tracks) ? playlist.tracks : []).forEach((track) => {
      known.add(getTrackFeedbackKey({ artist: track.artist, track: track.track || track.title }));
    });
  });
  if (typeof getRecentChatTracks === 'function') {
    getRecentChatTracks().forEach(track => {
      known.add(getTrackFeedbackKey(track));
    });
  }

  return [...known];
}

function recordSuggestedTrackDetails(track) {
  const key = getTrackFeedbackKey(track);
  const details = JSON.parse(localStorage.getItem('softwav_track_details') || '{}');
  details[key] = {
    artist: track?.artist?.name || track?.artist || '',
    title: track?.title || track?.track || '',
    album: track?.album?.title || '',
  };
  localStorage.setItem('softwav_track_details', JSON.stringify(details));
}

function recordDeezerPreviewPlay(track) {
  const key = getTrackFeedbackKey(track);
  const plays = JSON.parse(localStorage.getItem('softwav_track_plays') || '{}');
  const previous = plays[key] || { count: 0 };
  plays[key] = { count: Number(previous.count || 0) + 1, lastPlayedAt: Date.now() };
  localStorage.setItem('softwav_track_plays', JSON.stringify(plays));
}

function getRecentlySuggestedTrackKeys() {
  try {
    const recent = JSON.parse(localStorage.getItem('softwav_recently_suggested') || '[]');
    return Array.isArray(recent) ? recent.filter(Boolean) : [];
  } catch {
    return [];
  }
}

function recordRecentlySuggestedTracks(tracks) {
  const recent = getRecentlySuggestedTrackKeys();
  const nextKeys = Array.from(new Set([
    ...(Array.isArray(tracks) ? tracks.map((track) => getTrackFeedbackKey(track)).filter(Boolean) : []),
    ...recent,
  ])).slice(0, 30);
  localStorage.setItem('softwav_recently_suggested', JSON.stringify(nextKeys));
}

function diversifyTrackMatches(tracks, query = '', requiredArtist = '') {
  const engine = globalThis.SoftWavRecommendationEngine;
  const feedback = getTrackFeedbackState();
  const recentlySuggested = getRecentlySuggestedTrackKeys();
  const knownTrackKeys = getKnownTrackKeys(feedback);

  if (engine && typeof engine.rankTrackMatches === 'function') {
    const ranked = engine.rankTrackMatches(tracks, query, feedback, { recentlySuggested, knownTrackKeys, requiredArtist });
    recordRecentlySuggestedTracks(ranked);
    return ranked;
  }

  const requestedArtist = normalizeSearchText(requiredArtist || query);
  const seen = new Set();
  const scored = (Array.isArray(tracks) ? tracks : [])
    .map((track) => {
      const artistName = String(track?.artist?.name || track?.artist || '').trim();
      const title = String(track?.title || '').trim();
      const artistKey = normalizeSearchText(artistName);
      const titleKey = normalizeSearchText(title);
      const key = `${artistKey}::${titleKey}`;
      if (!title || seen.has(key)) return null;
      seen.add(key);

      const isSameArtist = !requestedArtist || artistKey === requestedArtist || artistKey.includes(requestedArtist) || requestedArtist.includes(artistKey);
      const isPlayable = !!track?.preview?.available && !!track?.preview?.url;
      const isNoise = /(remix|cover|live|instrumental|session|mix|edit|bootleg|radio|acoustic|interlude)/i.test(`${artistName} ${title}`);
      if (!isSameArtist || !isPlayable || isNoise) return null;

      const vibeBonus = title.length <= 30 ? 10 : 0;
      const freshnessBonus = /\b(official|album|version|session|demo)\b/i.test(title) ? 4 : 0;
      const recencyIndex = recentlySuggested.findIndex((entry) => entry === key);
      const recencyPenalty = recencyIndex >= 0 ? 60 + (recencyIndex * 20) : 0;
      const score = vibeBonus + freshnessBonus + (Math.random() * 5) - recencyPenalty;
      return { track, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);

  if (!scored.length) return [];
  const ranked = scored.slice(0, 5).map((item) => item.track);
  recordRecentlySuggestedTracks(ranked);
  return ranked;
}

function getTrackFeedbackKey(track) {
  const engine = globalThis.SoftWavRecommendationEngine;
  if (engine && typeof engine.buildTrackFeedbackKey === 'function') {
    return engine.buildTrackFeedbackKey(track);
  }
  const artist = String(track?.artist?.name || track?.artist || '').trim();
  const title = String(track?.title || track?.track || '').trim();
  return `${normalizeSearchText(artist).replace(/\s+/g, '-') || 'unknown'}::${normalizeSearchText(title).replace(/\s+/g, '-') || 'track'}`;
}

function getStoredPlaylistLibrary() {
  const saved = Array.isArray(savedPlaylists) ? savedPlaylists : [];
  const raw = localStorage.getItem('softwav_local_playlists');
  const local = raw ? JSON.parse(raw) : [];
  const merged = Array.isArray(local) ? [...local] : [];

  saved.forEach((playlist) => {
    if (!playlist || !playlist.title) return;
    const matchIndex = merged.findIndex((item) => item.id === playlist.id || item.title === playlist.title);
    if (matchIndex >= 0) {
      merged[matchIndex] = {
        ...merged[matchIndex],
        ...playlist,
        tracks: Array.isArray(playlist.tracks) ? playlist.tracks : (merged[matchIndex].tracks || [])
      };
    } else {
      merged.push({
        id: playlist.id || `playlist-${Date.now()}-${merged.length}`,
        title: playlist.title,
        mood: playlist.mood || 'saved',
        tracks: Array.isArray(playlist.tracks) ? playlist.tracks : []
      });
    }
  });

  return merged;
}

function saveStoredPlaylistLibrary(playlists) {
  const branched = Array.isArray(playlists) ? playlists : [];
  localStorage.setItem('softwav_local_playlists', JSON.stringify(branched));
}

function isTrackAlreadyInPlaylist(playlist, track) {
  if (!playlist || !Array.isArray(playlist.tracks)) return false;
  const candidateKey = getTrackFeedbackKey({ artist: track?.artist?.name || track?.artist || '', track: track?.title || track?.track || '' });
  return playlist.tracks.some((entry) => {
    const existingKey = getTrackFeedbackKey({ artist: entry?.artist || '', track: entry?.track || entry?.title || '' });
    return existingKey === candidateKey;
  });
}

function toggleSuggestedTrackLike(track) {
  const key = getTrackFeedbackKey(track);
  recordSuggestedTrackDetails(track);
  const likes = JSON.parse(localStorage.getItem('softwav_track_likes') || '{}');
  const nextValue = !Boolean(likes[key]);
  likes[key] = nextValue;
  localStorage.setItem('softwav_track_likes', JSON.stringify(likes));
  const button = document.querySelector(`[data-track-key="${CSS.escape(key)}"]`);
  if (button) button.textContent = nextValue ? '♥ Liked' : '♡ Like';
  showTooltip(nextValue ? 'Saved to likes' : 'Removed from likes');
}

function toggleKnownTrack(track) {
  const key = getTrackFeedbackKey(track);
  const knownTracks = JSON.parse(localStorage.getItem('softwav_known_tracks') || '{}');
  knownTracks[key] = !Boolean(knownTracks[key]);
  localStorage.setItem('softwav_known_tracks', JSON.stringify(knownTracks));
  recordSuggestedTrackDetails(track);
  const button = document.querySelector(`[data-known-track-key="${CSS.escape(key)}"]`);
  if (button) {
    button.textContent = knownTracks[key] ? '✓ Know it' : 'Know it';
    button.setAttribute('aria-pressed', String(knownTracks[key]));
  }
  showTooltip(knownTracks[key] ? 'We’ll show you fewer familiar tracks.' : 'Track removed from familiar songs.');
}

function renderStarRatingButtons(trackKey, currentRating = 0, track = {}) {
  const escapedTrackKeyLiteral = escapeHtml(JSON.stringify(trackKey));
  const escapedTrackLiteral = escapeHtml(JSON.stringify(track));
  return [1, 2, 3, 4, 5].map((value) => `
    <button type="button" class="star-rating-btn ${value <= Number(currentRating) ? 'active' : ''}" data-track-key="${escapeHtml(trackKey)}" data-value="${value}" aria-label="Rate ${value} out of 5 stars" onclick="rateSuggestedTrack(${escapedTrackKeyLiteral}, ${value}, ${escapedTrackLiteral})">★</button>
  `).join('');
}

function rateSuggestedTrack(trackKey, value, track = {}) {
  const safeValue = Number(value);
  if (!safeValue || safeValue < 1 || safeValue > 5) return;
  recordSuggestedTrackDetails(track);
  const ratings = JSON.parse(localStorage.getItem('softwav_track_ratings') || '{}');
  ratings[String(trackKey)] = safeValue;
  localStorage.setItem('softwav_track_ratings', JSON.stringify(ratings));

  const buttons = document.querySelectorAll(`.star-rating-btn[data-track-key="${CSS.escape(String(trackKey))}"]`);
  buttons.forEach((button) => {
    const selectedValue = Number(button.dataset.value || 0);
    button.classList.toggle('active', selectedValue <= safeValue);
  });

  showTooltip(`Rated ${safeValue}/5`);
}

function rateArtist(artistId, value) {
  const rating = Number(value);
  if (!artistId || !Number.isInteger(rating) || rating < 1 || rating > 5) return;
  const ratings = JSON.parse(localStorage.getItem('softwav_artist_ratings') || '{}');
  ratings[artistId] = rating;
  localStorage.setItem('softwav_artist_ratings', JSON.stringify(ratings));

  document.querySelectorAll('.detail-star-row .star-rating-btn').forEach((button) => {
    const selectedValue = Number(button.dataset.value || 0);
    button.classList.toggle('active', selectedValue <= rating);
    button.setAttribute('aria-pressed', String(selectedValue === rating));
  });
  showTooltip(`Rated artist ${rating}/5`);
}

function handleSuggestedTrackPlaylistAdd(track, playlistId) {
  if (!playlistId) return;
  const playlists = getStoredPlaylistLibrary();
  const playlist = playlists.find((entry) => String(entry.id) === String(playlistId));
  if (!playlist) return;

  const engine = globalThis.SoftWavRecommendationEngine;
  const result = engine && typeof engine.addTrackToPlaylist === 'function'
    ? engine.addTrackToPlaylist(playlist, {
        artist: track?.artist?.name || track?.artist || '',
        track: track?.title || track?.track || '',
      })
    : { added: false, reason: 'no engine' };

  if (!result.added) {
    showTooltip('Already in this playlist');
    return;
  }

  const index = playlists.findIndex((entry) => String(entry.id) === String(playlistId));
  if (index >= 0) {
    playlists[index] = result.playlist;
    saveStoredPlaylistLibrary(playlists);
  }
  if (Array.isArray(savedPlaylists)) {
    const savedIndex = savedPlaylists.findIndex((entry) => String(entry.id) === String(playlistId));
    if (savedIndex >= 0) {
      savedPlaylists[savedIndex] = { ...savedPlaylists[savedIndex], tracks: result.playlist.tracks };
    }
  }
  showTooltip(`Added to ${playlist.title}`);
}

function renderEmptyState(container, title, message, hint = '') {
  if (!container) return;
  container.innerHTML = `
    <div class="empty-state">
      <div class="empty-state-title">${escapeHtml(title)}</div>
      <div class="empty-state-message">${escapeHtml(message)}</div>
      ${hint ? `<div class="empty-state-hint">${escapeHtml(hint)}</div>` : ''}
    </div>
  `;
}

async function searchDeezerForArtist() {
  const input = document.getElementById('deezerSearchInput');
  const resultsEl = document.getElementById('deezerResults');
  const query = (input?.value || '').trim();
  const selectedArtist = ARTISTS.find(artist => artist.id === activeArtistId);

  if (!resultsEl) return;
  if (!query) {
    resultsEl.innerHTML = '';
    return;
  }

  resultsEl.innerHTML = '<div class="loading-pulse" style="margin-top:1rem;">checking official Deezer previews...</div>';

  try {
    const response = await fetch(apiUrl(`/api/deezer/search?q=${encodeURIComponent(query)}&limit=12`));
    if (!response.ok) throw new Error(`Deezer search failed (${response.status})`);
    const payload = await response.json();
    const tracks = Array.isArray(payload?.results) ? payload.results : [];
    const exactMatches = diversifyTrackMatches(tracks, query, selectedArtist?.name || '');

    if (selectedArtist) {
      exactMatches.forEach((track) => {
        const artistMatch = normalizeSearchText(track?.artist?.name) === normalizeSearchText(selectedArtist.name);
        const starterTitle = selectedArtist.tracks.find(title => normalizeSearchText(title) === normalizeSearchText(track?.title));
        if (!artistMatch || !starterTitle) return;
        const artwork = safeMusicLink(track.artwork || track.album?.cover || '', ['cdn-images.dzcdn.net']);
        if (!artwork) return;
        const trackKey = getTrackFeedbackKey({ artist: selectedArtist.name, track: starterTitle });
        const artworkElement = document.querySelector(`.track-item .track-album-art[data-track-key="${CSS.escape(trackKey)}"]`);
        if (artworkElement) artworkElement.style.backgroundImage = `url("${artwork}")`;
      });
    }

    if (!exactMatches.length) {
      renderEmptyState(resultsEl, 'No official Deezer preview found', 'No official previews match this search right now.', 'Try a broader mood or add more artists');
      return;
    }

    resultsEl.innerHTML = exactMatches.map((track) => {
      const artwork = track.artwork || track.album?.cover || '';
      const rawTitle = String(track.title || 'Deezer track').trim();
      const rawArtist = String(track.artist?.name || 'Deezer').trim();
      const title = escapeHtml(rawTitle);
      const artist = escapeHtml(rawArtist);
      const safeTrackJson = escapeHtml(JSON.stringify(track));
      const previewButton = track.preview?.available && track.preview?.url
        ? `<button type="button" class="btn btn-gold" onclick="playDeezerPreview(${safeTrackJson},this)">Preview</button>`
        : '<span class="ai-track-link" style="opacity:0.7;">No official preview</span>';

      const trackKey = getTrackFeedbackKey(track);
      const likes = JSON.parse(localStorage.getItem('softwav_track_likes') || '{}');
      const ratings = JSON.parse(localStorage.getItem('softwav_track_ratings') || '{}');
      const currentRating = Number(ratings[trackKey] || 0);
      const knownTracks = JSON.parse(localStorage.getItem('softwav_known_tracks') || '{}');
      return `
        <div class="audius-result">
          <div class="audius-result-art" style="background-image:url('${artwork || 'https://www.deezer.com/favicon.ico'}')"></div>
          <div class="audius-result-body">
            <div class="audius-result-title">${title}${track.explicit === true ? ' <span class="explicit-badge" aria-label="Explicit content" title="Explicit content">E</span>' : ''}</div>
            <div class="audius-result-artist">${artist}</div>
            <div class="audius-result-genre">${escapeHtml(track.album?.title || 'Official catalog')}</div>
            <div class="audius-result-actions">
              <div class="row-top">
                ${previewButton}
              </div>
              <div class="row-middle">
                ${renderStreamingServiceLink(`${rawArtist} ${rawTitle}`)}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:0.45rem;align-items:center;margin-top:0.55rem;">
                <button type="button" class="btn" data-track-key="${escapeHtml(trackKey)}" onclick="toggleSuggestedTrackLike(${safeTrackJson})" style="font-size:0.52rem;padding:0.35rem 0.55rem;min-height:0;">${likes[trackKey] ? '♥ Liked' : '♡ Like'}</button>
                <button type="button" class="btn" data-known-track-key="${escapeHtml(trackKey)}" aria-pressed="${Boolean(knownTracks[trackKey])}" onclick="toggleKnownTrack(${safeTrackJson})" style="font-size:0.52rem;padding:0.35rem 0.55rem;min-height:0;">${knownTracks[trackKey] ? '✓ Know it' : 'Know it'}</button>
                <div style="display:flex;gap:0.2rem;align-items:center;">
                  ${renderStarRatingButtons(trackKey, currentRating, track)}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (error) {
    console.error('searchDeezerForArtist:', error);
    renderEmptyState(
      resultsEl,
      'Official Deezer previews are temporarily unavailable',
      'The catalog is busy right now. Try searching again in a moment.',
      'You can still browse the artist and use the other music links.'
    );
  }
}

async function playDeezerPreview(track, trigger = null, requestId = beginPreviewRequest(), showFailure = true) {
  if (trigger) {
    savedPlaylistPlayback = null;
    setPreviewButtonLoading(trigger, true);
  }
  clearInjectedAudio();
  let audio = null;
  try {
    if (!track?.preview?.available || !track.preview.url) {
      if (showFailure && isCurrentPreviewRequest(requestId)) showTooltip('Preview unavailable on Deezer.');
      return false;
    }

    audio = document.createElement('audio');
    audio.id = 'deezerAudio';
    audio.preload = 'metadata';
    audio.src = track.preview.url;
    audio.volume = 0.8;
    audio.setAttribute('playsinline', '');
    if (savedPlaylistPlayback) {
      audio.addEventListener('ended', () => {
        if (!savedPlaylistPlayback) return;
        savedPlaylistPlayback.index += 1;
        if (savedPlaylistPlayback.index >= savedPlaylistPlayback.tracks.length) {
          savedPlaylistPlayback = null;
          showTooltip('Playlist preview finished.');
          return;
        }
        playNextSavedPlaylistTrack();
      }, { once: true });
    }
    document.body.appendChild(audio);
    await audio.play();
    if (!isCurrentPreviewRequest(requestId)) {
      discardPreviewAudio(audio);
      return false;
    }
    setMiniPlayer(track, 'Deezer', audio);
    recordDeezerPreviewPlay(track);
    showTooltip('Official Deezer preview is playing.');
    return true;
  } catch (error) {
    console.error('playDeezerPreview:', error);
    if (isCurrentPreviewRequest(requestId)) {
      clearInjectedAudio();
      if (savedPlaylistPlayback) savedPlaylistPlayback = null;
      if (showFailure) showTooltip('This Deezer preview is not available right now.');
    } else if (audio) {
      discardPreviewAudio(audio);
    }
    return false;
  } finally {
    setPreviewButtonLoading(trigger, false);
  }
}

async function playDeezerTrackPreview(artistName, trackName, requestId = beginPreviewRequest()) {
  savedPlaylistPlayback = null;
  const artist = String(artistName || '').trim();
  const title = String(trackName || '').trim();
  const query = [artist, title].filter(Boolean).join(' ');

  if (!query) {
    if (isCurrentPreviewRequest(requestId)) showTooltip('Preview unavailable on Deezer.');
    return false;
  }

  try {
    const response = await fetch(apiUrl(`/api/deezer/search?q=${encodeURIComponent(query)}&limit=5`));
    if (!isCurrentPreviewRequest(requestId)) return false;
    if (!response.ok) throw new Error(`Deezer preview search failed (${response.status}).`);
    const payload = await response.json();
    if (!isCurrentPreviewRequest(requestId)) return false;
    const results = Array.isArray(payload?.results) ? payload.results : [];
    const matches = results.filter((item) =>
      item?.preview?.available && item?.preview?.url &&
        matchesPreviewArtist(item?.artist?.name, artist) &&
        matchesPreviewTitle(item?.title, title)
    );
    const match = matches.find((item) =>
      normalizeSearchText(item.artist?.name) === normalizeSearchText(artist) &&
      normalizeSearchText(item.title) === normalizeSearchText(title)
    ) || matches.find((item) => !isAlternatePreviewVersion(item.title)) || null;

    if (!match) {
      return false;
    }

    return await playDeezerPreview(match, null, requestId, false);
  } catch (error) {
    console.error('playDeezerTrackPreview:', error);
    return false;
  }
}

async function playAppleMusicTrackPreview(artistName, trackName, requestId = beginPreviewRequest()) {
  const artist = String(artistName || '').trim();
  const title = String(trackName || '').trim();
  if (!artist || !title) return false;

  try {
    const query = encodeURIComponent(`${artist} ${title}`);
    const response = await fetch(`https://itunes.apple.com/search?term=${query}&entity=song&limit=10`);
    if (!response.ok) throw new Error(`Apple Music preview search failed (${response.status}).`);
    if (!isCurrentPreviewRequest(requestId)) return false;

    const payload = await response.json();
    if (!isCurrentPreviewRequest(requestId)) return false;
    const matches = (Array.isArray(payload?.results) ? payload.results : []).filter((item) => {
      return item?.previewUrl &&
        matchesPreviewArtist(item?.artistName, artist) &&
        matchesPreviewTitle(item?.trackName, title);
    });
    const match = matches.find((item) =>
      normalizeSearchText(item.artistName) === normalizeSearchText(artist) &&
      normalizeSearchText(item.trackName) === normalizeSearchText(title)
    ) || matches.find((item) =>
      !isAlternatePreviewVersion(item.trackName)
    );
    if (!match) return false;

    const previewUrl = new URL(match.previewUrl);
    if (
      previewUrl.protocol !== 'https:' ||
      !['audio-ssl.itunes.apple.com', 'audio.itunes.apple.com'].includes(previewUrl.hostname)
    ) return false;

    if (!isCurrentPreviewRequest(requestId)) return false;
    clearInjectedAudio();
    const audio = document.createElement('audio');
    audio.id = 'appleMusicAudio';
    audio.src = previewUrl.href;
    audio.preload = 'metadata';
    audio.volume = 0.8;
    audio.setAttribute('playsinline', '');
    document.body.appendChild(audio);

    try {
      await audio.play();
      if (!isCurrentPreviewRequest(requestId)) {
        discardPreviewAudio(audio);
        return false;
      }
      setMiniPlayer({
        title: match.trackName,
        artist: match.artistName,
        artwork: match.artworkUrl100 || '',
      }, 'Apple Music', audio);
      showTooltip('Official Apple Music preview is playing.');
      return true;
    } catch (error) {
      console.error('playAppleMusicTrackPreview:', error);
      if (isCurrentPreviewRequest(requestId)) clearInjectedAudio();
      else discardPreviewAudio(audio);
      return false;
    }
  } catch (error) {
    console.error('playAppleMusicTrackPreview:', error);
    return false;
  }
}

async function searchAudiusForArtist(artistId) {
  const artist = ARTISTS.find(a => a.id === artistId);
  const input = document.getElementById('audiusSearchInput');
  const resultsEl = document.getElementById('audiusResults');
  if (!artist || !resultsEl) return;

  const requestedArtist = (input?.value || '').trim() || artist.name;
  resultsEl.innerHTML = '<div class="loading-pulse" style="margin-top:1rem;">identifying exact Audius artist...</div>';

  function normalizeArtistName(value = '') {
    return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }

  try {
    const artistLookup = await fetch(apiUrl(`/api/audius/artist/search?q=${encodeURIComponent(requestedArtist)}&limit=5`));
    const artistPayload = await artistLookup.json();
    const userMatches = Array.isArray(artistPayload?.exactMatches) ? artistPayload.exactMatches : [];
    const exactArtist = userMatches.find((user) => {
      const name = [user?.name, user?.handle, user?.username].filter(Boolean).join(' ');
      return normalizeArtistName(name) === normalizeArtistName(requestedArtist);
    }) || (Array.isArray(artistPayload?.results) ? artistPayload.results.find((user) => {
      const name = [user?.name, user?.handle, user?.username].filter(Boolean).join(' ');
      return normalizeArtistName(name) === normalizeArtistName(requestedArtist);
    }) : null);

    if (!exactArtist) {
      resultsEl.innerHTML = '';
      return;
    }

    const artistTracks = await fetch(apiUrl(`/api/audius/artist/${encodeURIComponent(exactArtist.id)}/tracks?limit=24`));
    const artistTrackPayload = await artistTracks.json();
    const officialTracks = Array.isArray(artistTrackPayload?.results) ? artistTrackPayload.results : [];
    const playableOfficial = officialTracks
      .filter((track) => {
        const trackArtist = String(track.user?.name || track.artist || '').trim();
        const isExact = normalizeArtistName(trackArtist) === normalizeArtistName(requestedArtist);
        const isPlayable = track.playable !== false && track.isStreamable !== false && track.isStreamGated !== true;
        const isRemix = /\b(remix|cover|flip|bootleg|edit|instrumental|mashup|mix|live|inspired by)\b/i.test(`${track.title || ''} ${trackArtist}`) || (track.remixOf && Object.keys(track.remixOf).length > 0);
        return isExact && isPlayable && !isRemix;
      })
      .sort((a, b) => {
        const aTitle = String(a?.title || '');
        const bTitle = String(b?.title || '');
        return (aTitle.length <= 30 ? 1 : 0) - (bTitle.length <= 30 ? 1 : 0);
      });

    if (!playableOfficial.length) {
      renderEmptyState(resultsEl, 'No official Audius preview available for this track', 'No official preview is available from Audius for this artist right now.', 'Try a broader mood or add more artists');
      return;
    }

    const rotatedOfficial = (() => {
      const offset = Math.floor((Date.now() / 18000) % playableOfficial.length);
      return [...playableOfficial.slice(offset), ...playableOfficial.slice(0, offset)].slice(0, 5);
    })();

    resultsEl.innerHTML = rotatedOfficial.map((track) => {
      const art = typeof track.artwork === 'string' ? track.artwork : (track.artwork && typeof track.artwork === 'object' ? track.artwork['480x480'] || track.artwork['1000x1000'] || track.artwork['150x150'] || '' : '');
      const safeTrackJson = escapeHtml(JSON.stringify(track));
      const actualArtistName = track.user?.name || track.artist || 'Audius';
      const actualArtist = escapeHtml(actualArtistName);
      const previewButton = hasPlayableAudiusPreview(track)
        ? `<button type="button" class="btn btn-gold" onclick="playAudiusPreview(${safeTrackJson})">Preview</button>`
        : '<span class="ai-track-link" style="opacity:0.7;">No official Audius preview available for this track</span>';
      return `
        <div class="audius-result">
          <div class="audius-result-art" style="background-image:url('${art || 'https://audius.co/favicon.ico'}')"></div>
          <div class="audius-result-body">
            <div class="audius-result-title">${escapeHtml(track.title || 'Audius track')}</div>
            <div class="audius-result-artist">${actualArtist}</div>
            <div class="audius-result-genre">${escapeHtml(track.genre || 'Audius')} · ${escapeHtml(formatPlaybackTime(Number(track.duration) || 0))}</div>
            <div class="audius-result-actions">
              ${previewButton}
              ${renderStreamingServiceLink(`${actualArtistName} ${track.title || ''}`)}
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (error) {
    console.error('searchAudiusForArtist:', error);
    resultsEl.innerHTML = '';
  }
}

function hasPlayableAudiusPreview(track) {
  if (!track) return false;
  return track.playable !== false && track.isStreamable !== false && track.isStreamGated !== true;
}

function formatPlaybackTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const safe = Math.floor(seconds);
  const minutes = Math.floor(safe / 60);
  const remaining = safe % 60;
  return `${minutes}:${String(remaining).padStart(2, '0')}`;
}

async function previewAudiusMatch(artistName, trackName, requestId = beginPreviewRequest()) {
  const artist = String(artistName || '').trim();
  const track = String(trackName || '').trim();
  const query = [artist, track].filter(Boolean).join(' ');
  if (!query) return false;

  try {
    const response = await fetch(apiUrl(`/api/audius/search?q=${encodeURIComponent(query)}&limit=10`));
    if (!isCurrentPreviewRequest(requestId)) return false;
    if (!response.ok) throw new Error(`Audius preview search failed (${response.status}).`);
    const payload = await response.json();
    if (!isCurrentPreviewRequest(requestId)) return false;
    const results = sortAudiusResults(Array.isArray(payload?.results) ? payload.results : [], query);
    const bestMatch = results.find((item) => {
      return item.playable !== false &&
        normalizeSearchText(item.artist) === normalizeSearchText(artist) &&
        normalizeSearchText(item.title) === normalizeSearchText(track);
    }) || results.find((item) => {
      const sameArtist = matchesPreviewArtist(item.artist, artist);
      const sameTitle = matchesPreviewTitle(item.title, track);
      return item.playable !== false && !isAlternatePreviewVersion(item.title) && sameArtist && sameTitle;
    });

    if (!bestMatch || bestMatch.playable === false) {
      return false;
    }

    return await playAudiusPreview(bestMatch, requestId, false);
  } catch (error) {
    console.error('previewAudiusMatch:', error);
    return false;
  }
}

async function playAudiusPreview(track, requestId = beginPreviewRequest(), showFailure = true) {
  if (!track || !track.id) {
    if (showFailure && isCurrentPreviewRequest(requestId)) showTooltip('Preview unavailable for this track right now.');
    return false;
  }

  if (track.playable === false || track.isStreamable === false || track.isStreamGated === true) {
    if (showFailure && isCurrentPreviewRequest(requestId)) showTooltip('This Audius track is not playable through the API.');
    return false;
  }

  if (!isCurrentPreviewRequest(requestId)) return false;
  savedPlaylistPlayback = null;
  clearInjectedAudio();

  try {
    const response = await fetch(apiUrl(`/api/audius/track/${encodeURIComponent(track.id)}`));
    if (!isCurrentPreviewRequest(requestId)) return false;
    if (!response.ok) {
      if (showFailure) showTooltip('This Audius preview is unavailable right now.');
      return false;
    }

    const payload = await response.json();
    if (!isCurrentPreviewRequest(requestId)) return false;
    const resolvedTrack = payload?.track || payload?.data || payload || {};
    if (resolvedTrack.playable === false || resolvedTrack.isStreamable === false || resolvedTrack.isStreamGated === true) {
      if (showFailure) showTooltip('No playable Audius stream is available for this track.');
      return false;
    }

    if (!isCurrentPreviewRequest(requestId)) return false;
    clearInjectedAudio();
    const streamPath = apiUrl(`/api/audius/stream/${encodeURIComponent(track.id)}`);
    const audio = document.createElement('audio');
    audio.src = streamPath;
    audio.preload = 'auto';
    audio.volume = 0.8;
    audio.setAttribute('playsinline', '');
    document.body.appendChild(audio);

    try {
      await audio.play();
      if (!isCurrentPreviewRequest(requestId)) {
        discardPreviewAudio(audio);
        return false;
      }
      setMiniPlayer(track, 'Audius', audio);
      return true;
    } catch (error) {
      console.error('playAudiusPreview:', error);
      if (isCurrentPreviewRequest(requestId)) {
        clearInjectedAudio();
        if (showFailure) showTooltip('The Audius preview could not start. Try again.');
      } else {
        discardPreviewAudio(audio);
      }
      return false;
    }
  } catch (error) {
    console.error('playAudiusPreview:', error);
    if (showFailure && isCurrentPreviewRequest(requestId)) showTooltip('The Audius preview could not start. Try again.');
    return false;
  }
}

// ============================================================
// SOUNDS LIKE THIS
// ============================================================

async function runSoundsLike(artistId) {
  const artist = ARTISTS.find(a => a.id === artistId);
  const query = document.getElementById('soundsLikeInput').value.trim();
  if (!query) return;

  const btn = document.getElementById('soundsLikeBtn');
  const resultsDiv = document.getElementById('soundsLikeResults');
  btn.disabled = true;
  resultsDiv.innerHTML = '<div class="loading-pulse" style="margin-top:1rem;">searching the pool...</div>';

  const catalogTracks = getCatalogTracks();
  const trackOptions = catalogTracks.map(track => `${track.trackId} | ${track.artist} | ${track.track}`).join('\n');

  const prompt = `You are a music curator with encyclopedic knowledge of R&B, soul, and related genres.

A user is browsing the artist "${artist.name}" and typed this sonic reference or feeling:
"${query}"

Select exactly 5 distinct tracks from the catalog below that match this sonic reference or emotional feeling. Do not invent or alter artist names, titles, or IDs. Return the trackId exactly as listed.

CATALOG TRACK OPTIONS:
${trackOptions}

Return EXACTLY this JSON format and nothing else:
{
  "tracks": [
    {
    "trackId": "artist-id::track-index",
      "reason": "One sentence explaining why this track matches, written in second person, present tense, in a poetic/evocative style."
    }
  ]
}`;

  try {
    let raw = await callCurator(prompt, 0.3, 'You are a catalog-grounded music curator. Use only supplied track IDs. Return valid JSON and no markdown.');
    let data;
    try {
      data = parseModelJson(raw);
      data.tracks = validateTrackList(data, catalogTracks, 5);
    } catch (validationError) {
      raw = await callCurator(`${prompt}\n\nYour previous response failed validation: ${validationError.message} Return a corrected response using exactly five distinct track IDs from the catalog.`, 0.1, 'Return valid JSON using only supplied catalog track IDs.');
      data = parseModelJson(raw);
      data.tracks = validateTrackList(data, catalogTracks, 5);
    }
    const verifiedTracks = await verifyTracksWithDeezer(data.tracks);
    if (!verifiedTracks.length) throw new Error('Deezer could not confirm the artist and title for these songs.');
    renderAiTracks(verifiedTracks, 'soundsLikeResults', true);
  } catch(e) {
    const error = document.createElement('div');
    error.className = 'error-msg';
    error.textContent = `Couldn't find verified matches: ${e.message}`;
    resultsDiv.replaceChildren(error);
  }

  btn.disabled = false;
}

