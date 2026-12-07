// ============================================================
// SAVED PLAYLISTS
// ============================================================

/** @type {{id:string,title:string,mood:string,tracks:SavedPlaylistTrack[],savedAt:string,recipe?:PlaylistRecipe,versions?:PlaylistVersion[]}[]} */
// ============================================================
// FAVORITES
// ============================================================
let savedPlaylists = [];
const GUEST_FAVORITES_STORAGE_KEY = 'softWavGuestFavorites';

function readGuestFavoriteIds() {
  try {
    const stored = JSON.parse(localStorage.getItem(GUEST_FAVORITES_STORAGE_KEY) || '[]');
    return new Set(Array.isArray(stored)
      ? stored.filter(id => typeof id === 'string' && ARTISTS.some(artist => artist.id === id))
      : []);
  } catch (error) {
    console.warn('Guest favorites could not be restored:', error);
    return new Set();
  }
}

function persistGuestFavoriteIds(ids) {
  try {
    localStorage.setItem(GUEST_FAVORITES_STORAGE_KEY, JSON.stringify([...ids]));
    return true;
  } catch (error) {
    console.error('Guest favorites could not be saved:', error);
    return false;
  }
}

function clearGuestFavoriteIds() {
  try {
    localStorage.removeItem(GUEST_FAVORITES_STORAGE_KEY);
  } catch (error) {
    console.warn('Guest favorites could not be cleared after account sync:', error);
  }
}

async function loadFavorites() {
  const guestFavorites = readGuestFavoriteIds();
  try {
    const { data: { session }, error: sessionError } = await _supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) { favoriteArtistIds = guestFavorites; return; }
    const { data, error } = await _supabase.from('favorites').select('artist_id');
    if (error) throw error;
    const accountFavorites = new Set((data || []).map(row => row.artist_id));
    const guestFavoritesToSync = [...guestFavorites].filter(id => !accountFavorites.has(id));
    favoriteArtistIds = new Set([...accountFavorites, ...guestFavorites]);
    if (guestFavoritesToSync.length) {
      const { error: syncError } = await _supabase.from('favorites').insert(
        guestFavoritesToSync.map(artist_id => ({ user_id: session.user.id, artist_id }))
      );
      if (syncError) {
        console.error('Guest favorites could not be synced to the account:', syncError);
        showTooltip('Some device favorites could not be synced.');
        return;
      }
    }
    if (guestFavorites.size) clearGuestFavoriteIds();
  } catch (error) {
    console.error('loadFavorites:', error);
    favoriteArtistIds = guestFavorites;
  }
}

async function toggleFavorite(artistId, btn) {
  const isFav = favoriteArtistIds.has(artistId);
  let session;
  try {
    const { data, error } = await _supabase.auth.getSession();
    if (error) throw error;
    session = data.session;
  } catch (error) {
    console.error('toggleFavorite session check:', error);
    showTooltip('Could not check your account. Please try again.');
    return;
  }
  if (!session) {
    const updatedFavorites = new Set(favoriteArtistIds);
    if (isFav) updatedFavorites.delete(artistId);
    else updatedFavorites.add(artistId);
    if (!persistGuestFavoriteIds(updatedFavorites)) {
      showTooltip('Could not save this favorite on your device.');
      return;
    }
    favoriteArtistIds = updatedFavorites;
    if (btn) {
      btn.classList.toggle('active', !isFav);
      btn.setAttribute('aria-pressed', String(!isFav));
      btn.setAttribute('aria-label', `${!isFav ? 'Remove' : 'Add'} ${ARTISTS.find(artist => artist.id === artistId)?.name || 'artist'} ${!isFav ? 'from' : 'to'} favorites`);
    }
    refreshLibraryIfActive();
    showTooltip(isFav ? 'Removed from your library' : 'Saved on this device');
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const result = isFav
      ? await _supabase.from('favorites').delete().eq('artist_id', artistId)
      : await _supabase.from('favorites').insert({ user_id: session.user.id, artist_id: artistId });
    if (result.error) throw result.error;
    if (isFav) favoriteArtistIds.delete(artistId);
    else favoriteArtistIds.add(artistId);
    if (btn) {
      btn.classList.toggle('active', !isFav);
      btn.setAttribute('aria-pressed', String(!isFav));
      btn.setAttribute('aria-label', `${!isFav ? 'Remove' : 'Add'} ${ARTISTS.find(artist => artist.id === artistId)?.name || 'artist'} ${!isFav ? 'from' : 'to'} favorites`);
    }
    refreshLibraryIfActive();
  } catch (error) {
    console.error('toggleFavorite:', error);
    showTooltip(`Couldn't update favourite: ${error.message || 'Please try again.'}`);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function loadSavedPlaylists() {
  try {
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) { savedPlaylists = []; return; }
    const { data, error } = await _supabase
      .from('playlists')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const { data: ratingRows, error: ratingError } = await _supabase.from('playlist_feedback')
      .select('playlist_key,rating').eq('user_id', session.user.id);
    if (ratingError) console.warn('load playlist ratings:', ratingError.message);
    const ratingsByKey = new Map((ratingRows || []).map(row => [row.playlist_key, row.rating]));
    savedPlaylists = (data || []).map(row => ({
      id: row.id,
      ratingKey: row.rating_key || row.id,
      rating: ratingsByKey.get(row.rating_key || row.id) || 0,
      title: row.name,
      mood: row.mood,
      tracks: row.tracks,
      savedAt: row.created_at,
      recipe: row.recipe || {},
      versions: Array.isArray(row.versions) ? row.versions : []
    }));
  } catch(e) { console.error('loadSavedPlaylists:', e); savedPlaylists = []; }
  updateSavedCount();
  updateChatDownloadBtn();
  refreshLibraryIfActive();
}

function updateSavedCount() {
  const el = document.getElementById('cnt-saved');
  if (el) el.textContent = savedPlaylists.length || '';
}

async function saveCurrentPlaylist() {
  if (!lastGeneratedPlaylist) return;
  if (!currentUser) {
    openSignIn('Sign in to save this playlist. It will still be here when you return.');
    return;
  }
  const { title, mood, tracks } = lastGeneratedPlaylist;
  const exists = savedPlaylists.find(p => p.title === title && p.mood === mood);
  if (exists) {
    lastGeneratedPlaylist.ratingKey = exists.ratingKey || exists.id;
    showTooltip('Already saved');
    return;
  }
  const btn = document.getElementById('savePlaylistBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
  try {
    const { data: { session }, error: sessionError } = await _supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) {
      if (btn) { btn.disabled = false; btn.textContent = 'Save'; }
      openSignIn('Sign in to save this playlist. It will still be here when you return.');
      return;
    }
    const { data, error } = await _supabase.from('playlists').insert({
      user_id: session.user.id,
      rating_key: lastGeneratedPlaylist.ratingKey,
      name: title,
      mood,
      tracks,
      recipe: lastGeneratedPlaylist.recipe || getCurrentPlaylistRecipe(mood),
      versions: []
    }).select().single();
    if (error) throw error;
    lastGeneratedPlaylist.ratingKey = data.rating_key;
    savedPlaylists.unshift({
      id: data.id,
      ratingKey: data.rating_key,
      title: data.name,
      mood: data.mood,
      tracks: data.tracks,
      savedAt: data.created_at,
      recipe: data.recipe || lastGeneratedPlaylist.recipe || {},
      versions: Array.isArray(data.versions) ? data.versions : []
    });
    updateSavedCount();
    updateChatDownloadBtn();
    refreshLibraryIfActive();
    if (btn) btn.textContent = 'Saved ✓';
    showTooltip('Playlist saved ✓');
  } catch (error) {
    console.error('saveCurrentPlaylist:', error);
    if (btn) { btn.disabled = false; btn.textContent = 'Save'; }
    showTooltip(`Couldn't save playlist: ${error.message || 'Please try again.'}`);
  }
}

function openPlaylistManager(editId) {
  const modal = document.getElementById('playlistManagerModal');
  const inner = document.getElementById('playlistManagerInner');
  modal.classList.add('open');
  if (editId) {
    renderPlaylistEditor(editId);
  } else {
    renderPlaylistGrid();
  }
}

function closePlaylistManager() {
  document.getElementById('playlistManagerModal').classList.remove('open');
}

function renderPlaylistGrid() {
  const inner = document.getElementById('playlistManagerInner');
  if (!savedPlaylists.length) {
    inner.innerHTML = `
      <div class="manager-back-bar">
        <div>
          <div class="playlist-eyebrow">Soft WAV · My Playlists</div>
          <div class="playlist-title" style="font-size:2rem;">My Playlists</div>
        </div>
        <button class="btn" onclick="closePlaylistManager()">← Close</button>
      </div>
      <div style="font-family:'Cormorant Garamond',serif;font-size:1.1rem;color:var(--muted);font-style:italic;">
        No saved playlists yet — generate one and hit Save.
      </div>`;
    return;
  }
  const cardsHtml = savedPlaylists.map(pl => {
    const date = new Date(pl.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const ratingStars = [1, 2, 3, 4, 5].map(value => `<button type="button" class="rating-star ${value <= (pl.rating || 0) ? 'selected' : ''}" aria-label="Rate ${value} out of 5" aria-pressed="${value === pl.rating}" onclick="event.stopPropagation();rateSavedPlaylist('${pl.id}',${value})">${value <= (pl.rating || 0) ? '★' : '☆'}</button>`).join('');
    return `<div class="saved-playlist-card" onclick="openPlaylistManager('${pl.id}')">
      <div style="font-size:0.52rem;letter-spacing:0.15em;text-transform:uppercase;color:var(--muted);margin-bottom:0.4rem;">${date}</div>
      <div style="font-family:'Cormorant Garamond',serif;font-size:1.2rem;font-weight:400;margin-bottom:0.35rem;line-height:1.2;">${escapeHtml(pl.title)}</div>
      <div style="font-size:0.58rem;color:var(--muted);letter-spacing:0.08em;">${pl.tracks.length} tracks · ${escapeHtml(pl.mood)}</div>
      <div class="playlist-rating-stars" role="group" aria-label="Rate ${escapeHtml(pl.title)}">${ratingStars}</div>
      <div style="display:flex;gap:0.5rem;margin-top:0.85rem;">
        <button class="btn" style="font-size:0.55rem;padding:0.3rem 0.65rem;" onclick="event.stopPropagation();downloadSavedPlaylist('${escapeHtml(pl.id)}')">↓ Download</button>
        <button class="btn" style="font-size:0.55rem;padding:0.3rem 0.65rem;color:var(--red);border-color:rgba(220,220,220,0.3);" onclick="event.stopPropagation();deleteSavedPlaylist('${pl.id}')">Remove</button>
      </div>
    </div>`;
  }).join('');

  inner.innerHTML = `
    <div class="manager-back-bar">
      <div>
        <div class="playlist-eyebrow">Soft WAV · My Playlists</div>
        <div class="playlist-title" style="font-size:2rem;">My Playlists</div>
        <div class="playlist-meta">${savedPlaylists.length} saved</div>
      </div>
      <button class="btn" onclick="closePlaylistManager()">← Close</button>
    </div>
    <div class="saved-playlists-grid">${cardsHtml}</div>
    <div style="height:3rem;"></div>`;
}

async function rateSavedPlaylist(playlistId, rating) {
  const playlist = savedPlaylists.find(item => item.id === playlistId);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return;
  if (!currentUser) {
    openSignIn('Sign in to rate saved playlists.');
    return;
  }
  if (!playlist) return;
  const { error } = await _supabase.from('playlist_feedback').upsert({
    user_id: currentUser.id,
    playlist_key: playlist.ratingKey || playlist.id,
    playlist_title: playlist.title,
    mood: playlist.mood,
    rating,
    tracks: playlist.tracks.map(({ artist, track }) => ({ artist, track }))
  }, { onConflict: 'user_id,playlist_key' });
  if (error) { showTooltip(`Couldn't save rating: ${error.message}`); return; }
  playlist.rating = rating;
  renderPlaylistGrid();
  refreshLibraryIfActive();
}

function renderPlaylistEditor(id) {
  const pl = savedPlaylists.find(p => p.id === id);
  if (!pl) { renderPlaylistGrid(); return; }

  const tracksHtml = pl.tracks.map((t, i) => {
    const raw = t.artist + ' ' + t.track;
    const spotifyUrl = `https://open.spotify.com/search/${spotifyQ(raw)}`;
    const appleUrl = `https://music.apple.com/search?term=${appleQ(raw)}`;
    const artistArg = escapeHtml(JSON.stringify(t.artist));
    const trackArg = escapeHtml(JSON.stringify(t.track));
    return `<div class="editable-track" id="track-row-${id}-${i}">
      <button type="button" class="btn" onclick="toggleSavedTrackLock('${id}',${i})" aria-pressed="${Boolean(t.locked)}" title="${t.locked ? 'Unlock track' : 'Keep this track during refresh'}">${t.locked ? '🔒 Locked' : 'Lock'}</button>
      ${createTrackArtworkMarkup(t.artist, t.track, getTrackFeedbackKey({ artist: t.artist, track: t.track }))}
      <div style="flex:1;">
        <div style="font-size:0.58rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--accent);margin-bottom:0.2rem;">${escapeHtml(t.artist)}</div>
        <div style="font-family:'Cormorant Garamond',serif;font-size:1rem;font-weight:500;margin-bottom:0.3rem;">${escapeHtml(t.track)}</div>
        ${t.reason ? `<div style="font-family:'Cormorant Garamond',serif;font-size:0.85rem;font-style:italic;color:rgba(255,255,255,0.55);line-height:1.5;margin-bottom:0.35rem;">${escapeHtml(t.reason)}</div>` : ''}
        ${t.replacementReason ? `<div class="playlist-meta">${escapeHtml(t.replacementReason)}</div>` : ''}
        <div style="display:flex;gap:0.4rem;">
          <button type="button" class="ai-track-link" aria-label="Preview ${escapeHtml(t.track)} by ${escapeHtml(t.artist)}" onclick="playDeezerTrackPreview(${artistArg},${trackArg})">▶ Preview</button>
          <button type="button" class="ai-track-link" onclick="replaceSavedTrack('${id}',${i})">Replace</button>
          <button type="button" class="ai-track-link" onclick="updateSavedTrackFeedback('${id}',${i},1)">More like this</button>
          <button type="button" class="ai-track-link" onclick="updateSavedTrackFeedback('${id}',${i},-1)">Less like this</button>
          <button type="button" class="ai-track-link" onclick="removeTrackFromSaved('${id}',${i})">Remove</button>
          <a href="${spotifyUrl}" target="_blank" rel="noopener noreferrer" class="ai-track-link">↗ Spotify</a>
          <a href="${appleUrl}" target="_blank" rel="noopener noreferrer" class="ai-track-link">↗ Apple Music</a>
        </div>
      </div>
    </div>`;
  }).join('');
  const recipe = pl.recipe || {};
  const preferences = recipe.generationPreferences || {};
  const context = recipe.context || {};
  const versions = Array.isArray(pl.versions) ? pl.versions : [];
  const versionHtml = versions.map((version, index) => `<div class="playlist-version-row">
    <span>${escapeHtml(version.label || (index === 0 ? 'Original playlist' : `Version ${index + 1}`))}${version.title ? ` · ${escapeHtml(version.title)}` : ''} · ${escapeHtml(new Date(version.createdAt || pl.savedAt).toLocaleString())} · ${(version.tracks || []).length} tracks</span>
    <button class="btn" type="button" onclick="restoreSavedPlaylistVersion('${id}',${index})">Restore</button>
  </div>`).join('') || '<div class="playlist-meta">Edits will appear here so you can revisit an earlier version.</div>';
  const recipeSummary = [
    `Mood: ${escapeHtml(recipe.moodDescription || pl.mood || 'Not recorded')}`,
    `Presets: ${escapeHtml((recipe.selectedMoods || []).join(', ') || 'None')}`,
    `Artists: ${escapeHtml((recipe.selectedArtists || []).join(', ') || 'Not recorded')}`,
    `Track count: ${Number(recipe.trackCount) || pl.tracks.length}`,
    `Energy: ${escapeHtml(preferences.energy || 'Not recorded')}`,
    `Stay close to mood: ${preferences.stayCloseToMood === false ? 'No' : 'Yes'}`,
    `Reference artists: ${escapeHtml(context.referenceArtists || 'None')}`,
    `Avoid artists: ${escapeHtml(context.avoidArtists || 'None')}`,
    `Setting: ${escapeHtml(context.place || 'None')}`,
    `Color or texture: ${escapeHtml(context.color || 'None')}`,
    `Moment: ${escapeHtml(context.experience || 'None')}`
  ].map(value => `<div class="playlist-recipe-item">${value}</div>`).join('');

  const inner = document.getElementById('playlistManagerInner');
  inner.innerHTML = `
    <div class="manager-back-bar">
      <button class="btn" onclick="renderPlaylistGrid()">← All Playlists</button>
      <button class="btn" onclick="closePlaylistManager()">Close</button>
    </div>
    <div style="margin-bottom:0.35rem;">
      <div class="playlist-eyebrow">Soft WAV · Saved Playlist</div>
    </div>
    <input class="custom-mood-input" id="edit-title-${id}" value="${escapeHtml(pl.title)}" maxlength="100" style="font-family:'Cormorant Garamond',serif;font-size:1.8rem;font-weight:300;background:transparent;border:none;border-bottom:1px solid var(--border);border-radius:0;width:100%;color:var(--text);padding:0.25rem 0;margin-bottom:0.5rem;" onchange="updateSavedTitle('${id}',this.value)">
    <div class="playlist-meta" style="margin-bottom:1rem;">${pl.tracks.length} tracks · Mood: ${escapeHtml(pl.mood)} · Created ${escapeHtml(new Date(pl.savedAt).toLocaleDateString())}</div>
    <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:1.5rem;">
      <button class="btn btn-gold" onclick="playSavedPlaylist('${pl.id}')">▶ Play</button>
      <button class="btn" onclick="addFiveTracksToSaved('${pl.id}')">Add 5 more tracks</button>
      <button class="btn" onclick="copySavedPlaylist('${pl.id}')">Make a copy</button>
      <button class="btn" onclick="downloadSavedPlaylist('${escapeHtml(pl.id)}')">↓ Download</button>
      <button class="btn" onclick="refreshUnlockedTracks('${pl.id}')">Refresh unlocked tracks</button>
      <button class="btn" onclick="startFromSavedPlaylist('${pl.id}')">Start from this playlist</button>
      <button class="btn btn-outline-gold" onclick="discussSavedPlaylist('${pl.id}')">Discuss in Chat</button>
      ${versions.length > 1 ? `<button class="btn" onclick="undoSavedPlaylistEdit('${pl.id}')">Undo last edit</button>` : ''}
    </div>
    <div id="track-list-${id}">${tracksHtml}</div>
    <details class="playlist-recipe">
      <summary>Playlist recipe</summary>
      <div class="playlist-recipe-grid">${recipeSummary}</div>
    </details>
    <section class="playlist-history">
      <h3>Version history</h3>
      ${versionHtml}
    </section>
    <div style="height:3rem;"></div>`;
  hydrateTrackArtwork(inner);
}

function playlistTrackKey(track) {
  return `${normalizeSearchText(track?.artist)}::${normalizeSearchText(track?.track)}`;
}

function getPlaylistCandidates(playlist, excludedKeys = new Set()) {
  const recipe = playlist.recipe || {};
  const allowedIds = Array.isArray(recipe.artistIds) && recipe.artistIds.length
    ? recipe.artistIds.filter(id => ARTISTS.some(artist => artist.id === id))
    : ARTISTS.filter(artist => artist.verified !== false).map(artist => artist.id);
  const avoidArtists = String(recipe.context?.avoidArtists || '').split(/[,;\n]+/).map(normalizeSearchText).filter(Boolean);
  const preferences = Object.values(recipe.trackFeedback || {});
  const positivePreferences = preferences.filter(item => item?.rating > 0);
  const negativePreferences = preferences.filter(item => item?.rating < 0);
  const mood = `${playlist.mood || ''} ${recipe.generationPreferences?.energy || ''}`;
  return getCatalogTracks(allowedIds)
    .filter(track => !excludedKeys.has(playlistTrackKey(track)))
    .filter(track => !avoidArtists.some(name => normalizeSearchText(track.artist) === name || normalizeSearchText(track.artist).includes(name)))
    .map(track => {
      const artist = findCatalogArtist(track.artist) || {};
      const artistMoods = normalizeSearchText(`${artist.genre || ''} ${(artist.moods || []).join(' ')} ${artist.sound || ''}`);
      let score = localSoftWaveScore(track, mood);
      positivePreferences.forEach(preference => {
        if (normalizeSearchText(track.artist) === normalizeSearchText(preference.artist)) score += 24;
        const preferredArtist = findCatalogArtist(preference.artist) || {};
        const preferredMoods = normalizeSearchText(`${preferredArtist.genre || ''} ${(preferredArtist.moods || []).join(' ')} ${preferredArtist.sound || ''}`);
        if (preferredMoods && artistMoods.split(/\s+/).some(term => term.length > 3 && preferredMoods.includes(term))) score += 12;
      });
      negativePreferences.forEach(preference => {
        if (normalizeSearchText(track.artist) === normalizeSearchText(preference.artist)) score -= 35;
      });
      return { ...track, score };
    })
    .sort((left, right) => right.score - left.score || left.track.localeCompare(right.track));
}

function describePlaylistReplacement(track, playlist) {
  const artist = findCatalogArtist(track.artist) || {};
  const texture = (artist.moods || []).slice(0, 2).join(' and ');
  return texture
    ? `A ${texture} pick that stays close to “${playlist.mood}.”`
    : `A fresh ${playlist.mood} fit with a similar feel.`;
}

async function persistSavedPlaylistEdit(playlist, tracks, label, recipe = playlist.recipe || {}, title = playlist.title) {
  const now = new Date().toISOString();
  const versions = Array.isArray(playlist.versions) ? [...playlist.versions] : [];
  if (!versions.length) {
    versions.push({
      label: 'Original playlist',
      title: playlist.title,
      createdAt: playlist.savedAt || now,
      recipe: structuredClone(playlist.recipe || {}),
      tracks: structuredClone(playlist.tracks)
    });
  }
  versions.push({ label, title, createdAt: now, recipe: structuredClone(recipe), tracks: structuredClone(tracks) });
  const { error } = await _supabase.from('playlists').update({ name: title, tracks, recipe, versions }).eq('id', playlist.id);
  if (error) throw error;
  playlist.tracks = tracks;
  playlist.title = title;
  playlist.recipe = recipe;
  playlist.versions = versions;
  updateSavedCount();
  renderPlaylistEditor(playlist.id);
}

async function toggleSavedTrackLock(id, index) {
  const playlist = savedPlaylists.find(item => item.id === id);
  if (!playlist || !playlist.tracks[index]) return;
  const tracks = playlist.tracks.map((track, trackIndex) => trackIndex === index ? { ...track, locked: !track.locked } : track);
  try {
    await persistSavedPlaylistEdit(playlist, tracks, tracks[index].locked ? `Locked track ${index + 1}` : `Unlocked track ${index + 1}`);
  } catch (error) {
    console.error('toggleSavedTrackLock:', error);
    showTooltip(`Couldn't update track lock: ${error.message || 'Please try again.'}`);
  }
}

async function updateSavedTrackFeedback(id, index, rating) {
  const playlist = savedPlaylists.find(item => item.id === id);
  const target = playlist?.tracks[index];
  if (!playlist || !target || ![-1, 1].includes(rating)) return;
  const key = playlistTrackKey(target);
  const recipe = structuredClone(playlist.recipe || {});
  recipe.trackFeedback = recipe.trackFeedback || {};
  recipe.trackFeedback[key] = { rating, artist: target.artist, track: target.track };
  const tracks = playlist.tracks.map((track, trackIndex) => trackIndex === index ? { ...track, feedback: rating } : track);
  try {
    await persistSavedPlaylistEdit(playlist, tracks, `${rating > 0 ? 'More' : 'Less'} like ${target.track}`, recipe);
    showTooltip(rating > 0 ? 'We’ll use this as a stronger guide.' : 'We’ll avoid similar picks on your next refresh.');
  } catch (error) {
    console.error('updateSavedTrackFeedback:', error);
    showTooltip(`Couldn't save track preference: ${error.message || 'Please try again.'}`);
  }
}

async function replaceSavedTrack(id, index) {
  const playlist = savedPlaylists.find(item => item.id === id);
  if (!playlist || !playlist.tracks[index]) return;
  const excluded = new Set(playlist.tracks.map(playlistTrackKey));
  const replacement = getPlaylistCandidates(playlist, excluded)[0];
  if (!replacement) {
    showTooltip('No other matching tracks are available. Try broadening the playlist recipe.');
    return;
  }
  const tracks = [...playlist.tracks];
  tracks[index] = {
    artist: replacement.artist,
    track: replacement.track,
    reason: buildTrackReason(replacement, playlist.mood),
    replacementReason: describePlaylistReplacement(replacement, playlist),
    locked: false,
    feedback: 0
  };
  try {
    await persistSavedPlaylistEdit(playlist, tracks, `Replaced track ${index + 1}`);
  } catch (error) {
    console.error('replaceSavedTrack:', error);
    showTooltip(`Couldn't replace track: ${error.message || 'Please try again.'}`);
  }
}

async function refreshUnlockedTracks(id) {
  const playlist = savedPlaylists.find(item => item.id === id);
  if (!playlist) return;
  const unlockedCount = playlist.tracks.filter(track => !track.locked).length;
  if (!unlockedCount) {
    showTooltip('All tracks are locked. Unlock tracks before refreshing.');
    return;
  }
  if (!window.confirm(`Refresh ${unlockedCount} unlocked track${unlockedCount === 1 ? '' : 's'}? Locked tracks will stay in place.`)) return;

  const tracks = playlist.tracks.map(track => ({ ...track }));
  const reserved = new Set(tracks.map(playlistTrackKey));
  let changedCount = 0;
  for (let index = 0; index < tracks.length; index += 1) {
    if (tracks[index].locked) continue;
    const replacement = getPlaylistCandidates(playlist, reserved)[0];
    if (!replacement) {
      showTooltip(`Only ${changedCount} of ${unlockedCount} unlocked tracks could be refreshed. No changes were saved.`);
      return;
    }
    tracks[index] = {
      artist: replacement.artist,
      track: replacement.track,
      reason: buildTrackReason(replacement, playlist.mood),
      replacementReason: describePlaylistReplacement(replacement, playlist),
      locked: false,
      feedback: 0
    };
    reserved.add(playlistTrackKey(tracks[index]));
    changedCount += 1;
  }
  try {
    await persistSavedPlaylistEdit(playlist, tracks, `Refreshed ${unlockedCount} unlocked tracks`);
    showTooltip('Unlocked tracks refreshed. Use Undo to return to the previous version.');
  } catch (error) {
    console.error('refreshUnlockedTracks:', error);
    showTooltip(`Couldn't refresh tracks: ${error.message || 'Please try again.'}`);
  }
}

async function addFiveTracksToSaved(id) {
  const playlist = savedPlaylists.find(item => item.id === id);
  if (!playlist) return;
  const tracks = [...playlist.tracks];
  const reserved = new Set(tracks.map(playlistTrackKey));
  for (let count = 0; count < 5; count += 1) {
    const candidate = getPlaylistCandidates(playlist, reserved)[0];
    if (!candidate) {
      showTooltip(`Only ${count} additional matching track${count === 1 ? '' : 's'} are available. No tracks were added.`);
      return;
    }
    tracks.push({
      artist: candidate.artist,
      track: candidate.track,
      reason: buildTrackReason(candidate, playlist.mood),
      replacementReason: describePlaylistReplacement(candidate, playlist),
      locked: false,
      feedback: 0
    });
    reserved.add(playlistTrackKey(candidate));
  }
  try {
    await persistSavedPlaylistEdit(playlist, tracks, 'Added 5 tracks');
  } catch (error) {
    console.error('addFiveTracksToSaved:', error);
    showTooltip(`Couldn't add tracks: ${error.message || 'Please try again.'}`);
  }
}

async function restoreSavedPlaylistVersion(id, versionIndex) {
  const playlist = savedPlaylists.find(item => item.id === id);
  const version = playlist?.versions?.[versionIndex];
  if (!playlist || !Array.isArray(version?.tracks)) return;
  if (!window.confirm(`Restore “${version.label || `Version ${versionIndex + 1}`}”? Your current version will remain in history.`)) return;
  try {
    await persistSavedPlaylistEdit(playlist, structuredClone(version.tracks), `Restored ${version.label || `version ${versionIndex + 1}`}`, version.recipe || playlist.recipe || {}, version.title || playlist.title);
    showTooltip('Playlist version restored.');
  } catch (error) {
    console.error('restoreSavedPlaylistVersion:', error);
    showTooltip(`Couldn't restore version: ${error.message || 'Please try again.'}`);
  }
}

async function undoSavedPlaylistEdit(id) {
  const playlist = savedPlaylists.find(item => item.id === id);
  const previousVersion = playlist?.versions?.[playlist.versions.length - 2];
  if (!playlist || !Array.isArray(previousVersion?.tracks)) return;
  try {
    await persistSavedPlaylistEdit(playlist, structuredClone(previousVersion.tracks), `Undid ${playlist.versions[playlist.versions.length - 1]?.label || 'last edit'}`, previousVersion.recipe || playlist.recipe || {}, previousVersion.title || playlist.title);
    showTooltip('Last edit undone.');
  } catch (error) {
    console.error('undoSavedPlaylistEdit:', error);
    showTooltip(`Couldn't undo edit: ${error.message || 'Please try again.'}`);
  }
}

async function copySavedPlaylist(id) {
  const playlist = savedPlaylists.find(item => item.id === id);
  if (!playlist) return;
  try {
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) throw new Error('Sign in to make a playlist copy.');
    const ratingKey = crypto.randomUUID();
    const { data, error } = await _supabase.from('playlists').insert({
      user_id: session.user.id,
      rating_key: ratingKey,
      name: `Copy of ${playlist.title}`.slice(0, 100),
      mood: playlist.mood,
      tracks: structuredClone(playlist.tracks),
      recipe: structuredClone(playlist.recipe || {}),
      versions: []
    }).select().single();
    if (error) throw error;
    savedPlaylists.unshift({
      id: data.id,
      ratingKey: data.rating_key || ratingKey,
      title: data.name,
      mood: data.mood,
      tracks: data.tracks,
      savedAt: data.created_at,
      recipe: data.recipe || playlist.recipe || {},
      versions: []
    });
    updateSavedCount();
    renderPlaylistEditor(data.id);
    showTooltip('Playlist copy created.');
  } catch (error) {
    console.error('copySavedPlaylist:', error);
    showTooltip(`Couldn't make a copy: ${error.message || 'Please try again.'}`);
  }
}

function playSavedPlaylist(id) {
  const playlist = savedPlaylists.find(item => item.id === id);
  if (!playlist?.tracks?.length) {
    showTooltip('This playlist has no tracks to play.');
    return;
  }
  savedPlaylistPlayback = { tracks: playlist.tracks, index: 0 };
  playNextSavedPlaylistTrack();
}

async function playNextSavedPlaylistTrack() {
  const playback = savedPlaylistPlayback;
  const track = playback?.tracks?.[playback.index];
  if (!track) {
    savedPlaylistPlayback = null;
    return;
  }
  try {
    const query = `${track.artist} ${track.track}`;
    const response = await fetch(apiUrl(`/api/deezer/search?q=${encodeURIComponent(query)}&limit=5`));
    const payload = await response.json();
    const targetArtist = normalizeSearchText(track.artist);
    const targetTitle = normalizeSearchText(track.track);
    const match = (Array.isArray(payload?.results) ? payload.results : []).find(result =>
      result?.preview?.available && result?.preview?.url
      && normalizeSearchText(result?.artist?.name || '') === targetArtist
      && normalizeSearchText(result?.title || '') === targetTitle
    );
    if (!match) {
      playback.index += 1;
      if (playback.index >= playback.tracks.length) {
        savedPlaylistPlayback = null;
        showTooltip('No playable previews were available for this playlist.');
        return;
      }
      await playNextSavedPlaylistTrack();
      return;
    }
    await playDeezerPreview(match);
  } catch (error) {
    console.error('playNextSavedPlaylistTrack:', error);
    savedPlaylistPlayback = null;
    showTooltip('Playlist preview is temporarily unavailable.');
  }
}

function startFromSavedPlaylist(id) {
  const playlist = savedPlaylists.find(item => item.id === id);
  if (!playlist) return;
  const recipe = playlist.recipe || {};
  closePlaylistManager();
  openPlaylistModal(Array.isArray(recipe.artistIds) ? recipe.artistIds : undefined);
  selectedMoods = Array.isArray(recipe.selectedMoods) ? recipe.selectedMoods.slice(0, 2) : [];
  pendingPlaylistFeedback = structuredClone(recipe.trackFeedback || {});
  syncSelectedMoodText();
  document.querySelectorAll('.mood-preset-btn').forEach(button => {
    const selected = selectedMoods.includes(button.textContent.trim());
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.getElementById('customMood').value = selectedMoods.length ? '' : (recipe.moodDescription || playlist.mood || '');
  selectedLength = Math.min(50, Math.max(1, Number(recipe.trackCount) || playlist.tracks.length));
  document.querySelectorAll('.length-btn').forEach(button => {
    const selected = Number(button.getAttribute('onclick')?.match(/selectLength\(this,(\d+)\)/)?.[1]) === selectedLength;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  const customLength = document.getElementById('customLengthInput');
  if (customLength) customLength.value = [5, 10, 15, 20].includes(selectedLength) ? '' : String(selectedLength);
  const preferences = recipe.generationPreferences || {};
  const energy = document.getElementById('playlistEnergy');
  if (energy) energy.value = ['low', 'balanced', 'high'].includes(preferences.energy) ? preferences.energy : 'balanced';
  const stayClose = document.getElementById('stayCloseToMood');
  if (stayClose) stayClose.checked = preferences.stayCloseToMood !== false;
  const context = recipe.context || {};
  [
    ['ctxReferenceArtists', context.referenceArtists],
    ['ctxAvoidArtists', context.avoidArtists],
    ['ctxPlace', context.place],
    ['ctxColor', context.color],
    ['ctxExperience', context.experience]
  ].forEach(([field, value]) => {
    const input = document.getElementById(field);
    if (input) input.value = value || '';
  });
  updatePlaylistSetupSummary();
}

async function updateSavedTitle(id, value) {
  const pl = savedPlaylists.find(p => p.id === id);
  if (!pl) return;
  const title = String(value ?? '').trim().slice(0, 100);
  const input = document.getElementById(`edit-title-${id}`);
  if (!title) {
    if (input) input.value = pl.title;
    showTooltip('Playlist name cannot be empty.');
    return;
  }
  if (title === pl.title) return;
  if (input) input.disabled = true;
  try {
    await persistSavedPlaylistEdit(pl, pl.tracks, 'Renamed playlist', pl.recipe || {}, title);
    showTooltip('Playlist renamed ✓');
  } catch (error) {
    console.error('updateSavedTitle:', error);
    if (input) input.value = pl.title;
    showTooltip(`Couldn't rename playlist: ${error.message || 'Please try again.'}`);
  } finally {
    if (input) input.disabled = false;
  }
}

function downloadSavedPlaylist(id) {
  const playlist = savedPlaylists.find(item => item.id === id);
  if (!playlist) { showTooltip('Playlist could not be found. Refresh and try again.'); return; }
  downloadPlaylistData(playlist.title, playlist.mood, playlist.tracks);
}

async function removeTrackFromSaved(id, index) {
  const pl = savedPlaylists.find(p => p.id === id);
  if (!pl) return;
  if (!Number.isInteger(index) || index < 0 || index >= pl.tracks.length) return;
  const updatedTracks = pl.tracks.filter((_, trackIndex) => trackIndex !== index);
  try {
    await persistSavedPlaylistEdit(pl, updatedTracks, `Removed track ${index + 1}`);
  } catch (error) {
    console.error('removeTrackFromSaved:', error);
    showTooltip(`Couldn't remove track: ${error.message || 'Please try again.'}`);
  }
}

async function deleteSavedPlaylist(id) {
  try {
    const { error } = await _supabase.from('playlists').delete().eq('id', id);
    if (error) throw error;
    savedPlaylists = savedPlaylists.filter(p => p.id !== id);
    updateSavedCount();
    renderPlaylistGrid();
    refreshLibraryIfActive();
  } catch (error) {
    console.error('deleteSavedPlaylist:', error);
    showTooltip(`Couldn't remove playlist: ${error.message || 'Please try again.'}`);
  }
}

function discussSavedPlaylist(id) {
  const pl = savedPlaylists.find(p => p.id === id);
  if (!pl) return;
  closePlaylistManager();
  lastGeneratedPlaylist = pl;
  persistLastGeneratedPlaylist();
  toggleChat(true);
  const trackList = pl.tracks.map(t => `${t.artist} — ${t.track}`).join(', ');
  document.getElementById('chatInput').value = `i have a saved playlist called "${pl.title}" for the mood: "${pl.mood}". tracks: ${trackList}. what else fits this exact energy?`;
  sendChat();
}

function showTooltip(msg) {
  const tooltip = document.getElementById('copyTooltip');
  tooltip.textContent = msg;
  tooltip.classList.add('show');
  setTimeout(() => { tooltip.classList.remove('show'); tooltip.textContent = 'Copied to clipboard'; }, 2000);
}

// ============================================================
// SAVED PLAYLISTS — END
// ============================================================

function openPlaylistInChat() {
  if (!lastGeneratedPlaylist) return;
  closePlaylistOutput();
  toggleChat(true);
  const { title, mood, tracks } = lastGeneratedPlaylist;
  const trackList = tracks.map(t => `${t.artist} — ${t.track}`).join(', ');
  document.getElementById('chatInput').value = `i just made a playlist called "${title}" for the mood: "${mood}". tracks: ${trackList}. what else fits this — more artists or songs in this exact energy?`;
  sendChat();
}

