// ============================================================
// PLAYLIST GENERATOR — ARTIST POOL
// ============================================================

function clearArtistPool() {
  selectedArtistIds = [];
  poolSearchQuery = '';
  const search = document.getElementById('artistPoolSearch');
  if (search) search.value = '';
  renderArtistPool();
}

function initArtistPool() {
  poolSearchQuery = '';
  const search = document.getElementById('artistPoolSearch');
  if (search) search.value = '';
  const sugBox = document.getElementById('artistSuggestions');
  if (sugBox) sugBox.innerHTML = '';
  renderArtistPool();
}

function getDefaultArtistPoolIds() {
  const ownList = ARTISTS.filter(a => a.group === 'g1').map(a => a.id);
  return ownList.length ? ownList : ARTISTS.map(a => a.id);
}

function useYourListForPool() {
  selectedArtistIds = getDefaultArtistPoolIds();
  poolSearchQuery = '';
  const search = document.getElementById('artistPoolSearch');
  if (search) search.value = '';
  renderArtistPool();
}

function getActivePoolIds() {
  return selectedArtistIds === null ? ARTISTS.map(a => a.id) : [...selectedArtistIds];
}

function renderArtistPool() {
  const container = document.getElementById('artistPoolChips');
  if (!container) return;
  const results = document.getElementById('artistPoolResults');
  const q = poolSearchQuery.toLowerCase();
  const activeIds = getActivePoolIds();
  const selected = ARTISTS.filter(a => activeIds.includes(a.id));
  const candidates = ARTISTS.map(artist => ({ artist, score: q ? scoreArtistSearch(artist, q) : 1 }))
    .filter(result => !activeIds.includes(result.artist.id) && result.score > 0)
    .sort((a, b) => b.score - a.score || a.artist.name.localeCompare(b.artist.name))
    .map(result => result.artist);
  const renderChips = (target, artists, selectedState, emptyMessage) => {
    target.replaceChildren();
    if (!artists.length) {
      const empty = document.createElement('span');
      empty.className = 'artist-pool-help';
      empty.textContent = emptyMessage;
      target.appendChild(empty);
      return;
    }
    artists.forEach(artist => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `artist-chip${selectedState ? '' : ' candidate'}`;
      button.setAttribute('aria-pressed', String(selectedState));
      button.setAttribute('aria-label', `${selectedState ? 'Remove' : 'Add'} ${artist.name} ${selectedState ? 'from' : 'to'} playlist`);
      button.addEventListener('click', () => toggleArtistInPool(artist.id));
      const name = document.createElement('span');
      name.textContent = artist.name;
      const marker = document.createElement('span');
      marker.setAttribute('aria-hidden', 'true');
      marker.textContent = selectedState ? '×' : '+';
      button.append(name, marker);
      target.appendChild(button);
    });
  };
  renderChips(container, selected, true, 'No artists selected yet. Browse the library to add some.');
  if (results) renderChips(results, candidates, false, 'No matching artists to add.');
  updateArtistPoolCount();
}

function toggleArtistInPool(id) {
  if (selectedArtistIds === null) {
    selectedArtistIds = ARTISTS.map(a => a.id).filter(i => i !== id);
  } else {
    if (selectedArtistIds.includes(id)) {
      selectedArtistIds = selectedArtistIds.filter(i => i !== id);
    } else {
      selectedArtistIds.push(id);
      if (selectedArtistIds.length === ARTISTS.length) selectedArtistIds = null;
    }
  }
  renderArtistPool();
}

function resetArtistPool() {
  selectedArtistIds = null;
  poolSearchQuery = '';
  const search = document.getElementById('artistPoolSearch');
  if (search) search.value = '';
  renderArtistPool();
}

function filterArtistChips(q) {
  poolSearchQuery = q;
  renderArtistPool();
}

function updateArtistPoolCount() {
  const count = selectedArtistIds === null ? ARTISTS.length : selectedArtistIds.length;
  const el = document.getElementById('artist-pool-count');
  if (el) el.textContent = `${count} selected · ${ARTISTS.length} available`;
  updatePlaylistSetupSummary();
}

function updatePlaylistSetupSummary() {
  const summary = document.getElementById('playlistSetupSummary');
  if (!summary) return;
  const mood = document.getElementById('customMood')?.value.trim() || selectedMood || 'Choose a mood';
  const artists = getActivePoolIds().length;
  const customLength = parseInt(document.getElementById('customLengthInput')?.value, 10);
  const tracks = Number.isInteger(customLength) && customLength > 0 ? Math.min(customLength, 50) : selectedLength;
  summary.textContent = `${mood} · ${artists} ${artists === 1 ? 'artist' : 'artists'} · ${tracks} ${tracks === 1 ? 'track' : 'tracks'}`;
}

async function suggestArtistsForMood() {
  const mood = document.getElementById('customMood')?.value.trim() || selectedMood;
  const sugBox = document.getElementById('artistSuggestions');
  if (!mood) {
    sugBox.innerHTML = `<div class="error-msg" style="font-size:0.6rem;margin-top:0.4rem;">Select or type a mood first (Step 1).</div>`;
    return;
  }
  if (!currentUser) { sugBox.innerHTML = '<div class="error-msg">Sign in to get recommendations.</div>'; return; }
  const btn = document.getElementById('suggestArtistsBtn');
  btn.disabled = true; btn.textContent = 'Thinking...';
  sugBox.innerHTML = '<div class="loading-pulse" style="font-size:0.6rem;margin-top:0.6rem;">Finding artists for this mood...</div>';

  const candidates = ARTISTS.filter(artist => artist.verified !== false);
  const pool = candidates.map(artist => `${artist.id} | ${artist.name} | ${artist.genre} | ${artist.moods.join(', ')}`).join('\n');
  const prompt = `Suggest exactly 6 different artists from this catalog for the mood "${mood}". Select only artists listed below. Do not invent IDs or include artists outside the catalog.

Return ONLY this JSON, no markdown:
{
  "suggestions": [
    { "artistId": "catalog-id", "reason": "One sentence why they fit this mood." }
  ]
}
CATALOG:\n${pool}`;

  try {
    let data;
    try {
      data = parseModelJson(await callCurator(prompt, 0.25, 'You are a music curator. Use only the provided catalog IDs. Return valid JSON.'));
      data.suggestions = validateArtistSuggestions(data, candidates);
    } catch (validationError) {
      data = parseModelJson(await callCurator(`${prompt}\n\nYour previous response failed validation: ${validationError.message} Return exactly six unique IDs from the catalog.`, 0.1));
      data.suggestions = validateArtistSuggestions(data, candidates);
    }
    renderArtistSuggestions(data.suggestions);
  } catch(e) {
    const error = document.createElement('div');
    error.className = 'error-msg';
    error.textContent = `Couldn't get catalog suggestions: ${e.message}`;
    sugBox.replaceChildren(error);
  }
  btn.disabled = false; btn.textContent = '✦ Suggest for mood';
}

function renderArtistSuggestions(suggestions) {
  const sugBox = document.getElementById('artistSuggestions');
  const activeIds = getActivePoolIds();
  if (!Array.isArray(suggestions) || !suggestions.length) {
    sugBox.innerHTML = `
      <div class="empty-state" style="margin-top:0.6rem;">
        <div class="empty-state-title">No artist matches found for this mood</div>
        <div class="empty-state-message">Try a broader mood or add more artists.</div>
      </div>
    `;
    return;
  }
  const heading = document.createElement('div');
  heading.className = 'modal-step-label';
  heading.textContent = 'Catalog artists suggested for this mood';
  sugBox.replaceChildren(heading);
  suggestions.forEach(({ artist, reason }) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:flex-start;gap:0.65rem;padding:0.5rem 0;border-bottom:1px solid var(--border);';
    const copy = document.createElement('div');
    copy.style.cssText = 'flex:1;min-width:0;';
    const name = document.createElement('div');
    name.style.cssText = 'font-size:0.68rem;font-weight:500;';
    name.textContent = artist.name;
    const explanation = document.createElement('div');
    explanation.style.cssText = 'font-size:0.62rem;color:var(--muted);margin-top:0.1rem;line-height:1.5;';
    explanation.textContent = reason;
    copy.append(name, explanation);
    const button = document.createElement('button');
    const isIn = activeIds.includes(artist.id);
    button.className = 'btn';
    button.style.cssText = 'font-size:0.58rem;padding:0.32rem 0.55rem;flex-shrink:0;';
    button.id = `sug-btn-${artist.id}`;
    button.setAttribute('aria-pressed', String(isIn));
    button.textContent = isIn ? '✓ In pool' : '+ Add';
    button.addEventListener('click', () => toggleSuggestion(artist.id));
    row.append(copy, button);
    sugBox.append(row);
  });
}

function toggleSuggestion(id) {
  toggleArtistInPool(id);
  const btn = document.getElementById('sug-btn-' + id);
  if (btn) {
    const isIn = getActivePoolIds().includes(id);
    btn.textContent = isIn ? '✓ In pool' : '+ Add';
    btn.setAttribute('aria-pressed', String(isIn));
  }
}

// ============================================================
// CHAT PLAYLIST SAVE
// ============================================================

function extractTracksFromChatHTML(html) {
  const urlRegex = /href="https:\/\/open\.spotify\.com\/search\/([^"]+)"/g;
  const tracks = [];
  const seen = new Set();
  let m;
  while ((m = urlRegex.exec(html)) !== null) {
    let decoded;
    try {
      decoded = decodeURIComponent(m[1]).replace(/\+/g, ' ').trim();
    } catch (error) {
      console.warn('A chat music link could not be decoded:', error);
      continue;
    }
    let artist = '', track = decoded;
    // Try artist-first (AI format: "Artist Track")
    for (const a of ARTISTS) {
      const dl = decoded.toLowerCase();
      const al = a.name.toLowerCase();
      if (dl.startsWith(al + ' ')) { artist = a.name; track = decoded.slice(a.name.length).trim(); break; }
    }
    // Try track-first (local format: "Track Artist")
    if (!artist) {
      for (const a of ARTISTS.filter(artist => artist.verified !== false)) {
        const dl = decoded.toLowerCase();
        const al = a.name.toLowerCase();
        if (dl.endsWith(' ' + al)) { artist = a.name; track = decoded.slice(0, decoded.length - a.name.length - 1).trim(); break; }
      }
    }
    if (!artist) {
      const urlStart = urlRegex.lastIndex - m[0].length;
      const previousBreak = html.lastIndexOf('<br', urlStart);
      const previousNewline = html.lastIndexOf('\n', urlStart);
      const lineStart = previousBreak > previousNewline
        ? html.indexOf('>', previousBreak) + 1
        : previousNewline + 1;
      const line = html.slice(lineStart, urlStart)
        .replace(/<[^>]*>/g, ' ')
        .replace(/^\s*\d+[\.\)]\s*/, '')
        .replace(/\b(?:Spotify|Apple Music)\s*:?\s*$/i, '')
        .replace(/["'“”]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const split = line.match(/^(.+?)\s+[—–-]\s+(.+?)\s*$/);
      if (split) {
        artist = split[1].trim();
        track = split[2].trim();
      }
    }
    const key = `${normalizeSearchText(artist || decoded)}::${normalizeSearchText(track)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tracks.push({ artist: artist || decoded, track: artist ? track : decoded, reason: '' });
  }
  return tracks;
}

function expandChatSaveBar(saveId) {
  const bar = document.getElementById('bar_' + saveId);
  if (!bar) return;
  bar.innerHTML = `<input class="chat-input" style="flex:1;min-width:0;padding:0.35rem 0.6rem;font-size:0.62rem;resize:none;height:auto;" id="cpl_${saveId}" placeholder="Name this playlist..." onkeydown="if(event.key==='Enter'){event.preventDefault();confirmChatSave('${saveId}')}">
    <button class="chat-send" style="font-size:0.58rem;padding:0.35rem 0.65rem;" onclick="confirmChatSave('${saveId}')">Save</button>
    <button class="btn" style="font-size:0.52rem;padding:0.28rem 0.5rem;" onclick="document.getElementById('bar_${saveId}').remove()">✕</button>`;
  document.getElementById('cpl_' + saveId)?.focus();
}

async function confirmChatSave(saveId) {
  const tracks = chatSaveableMessages[saveId];
  if (!tracks) return;
  const input = document.getElementById('cpl_' + saveId);
  const name = input?.value.trim() || 'Chat Playlist';
  if (name.length > 100) { showTooltip('Playlist names must be 100 characters or fewer.'); return; }
  try {
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) throw new Error('Sign in to save playlists.');
    const ratingKey = crypto.randomUUID();
    const { data, error } = await _supabase.from('playlists').insert({
      user_id: session.user.id, rating_key: ratingKey, name, mood: 'from chat', tracks
    }).select().single();
    if (error) throw error;
    savedPlaylists.unshift({ id: data.id, ratingKey: data.rating_key || ratingKey, title: data.name, mood: data.mood, tracks: data.tracks, savedAt: data.created_at });
    updateSavedCount();
    updateChatDownloadBtn();
    document.getElementById('bar_' + saveId)?.remove();
    showTooltip('Playlist saved ✓');
  } catch (error) {
    console.error('confirmChatSave:', error);
    showTooltip(`Couldn't save playlist: ${error.message || 'Please try again.'}`);
  }
}

// ============================================================
// PLAYLIST GENERATOR — MODAL OPEN / LENGTH
// ============================================================

let playlistModalReturnFocus = null;

function renderDailyMoodPresets() {
  const container = document.getElementById('moodPresets');
  const fragment = document.createDocumentFragment();
  getDailyMoodSuggestions().forEach((mood) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mood-preset-btn';
    button.textContent = mood.name;
    button.setAttribute('aria-pressed', String(selectedMoods.includes(mood.name)));
    button.classList.toggle('selected', selectedMoods.includes(mood.name));
    button.addEventListener('click', () => selectPreset(button, mood.name));
    fragment.appendChild(button);
  });
  container.replaceChildren(fragment);
}

function openPlaylistModal(preselectedIds) {
  const modal = document.getElementById('playlistModal');
  if (!modal.classList.contains('open')) playlistModalReturnFocus = document.activeElement;
  renderDailyMoodPresets();
  modal.classList.add('open');
  selectedArtistIds = Array.isArray(preselectedIds)
    ? preselectedIds.filter(id => ARTISTS.some(a => a.id === id))
    : getDefaultArtistPoolIds();
  pendingPlaylistFeedback = {};
  initArtistPool();
  modal.querySelector('.mood-preset-btn')?.focus();
}

function closePlaylistModal() {
  document.getElementById('playlistModal').classList.remove('open');
  if (playlistModalReturnFocus?.isConnected) playlistModalReturnFocus.focus();
  playlistModalReturnFocus = null;
}

document.getElementById('playlistModal').addEventListener('keydown', event => {
  const modal = document.getElementById('playlistModal');
  if (!modal.classList.contains('open')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closePlaylistModal();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [...modal.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), summary')]
    .filter(element => element.getClientRects().length > 0);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

function selectPreset(btn, mood) {
  document.getElementById('customMood').value = '';

  const selectedIndex = selectedMoods.indexOf(mood);
  if (selectedIndex >= 0) {
    selectedMoods.splice(selectedIndex, 1);
    btn.classList.remove('selected');
    btn.setAttribute('aria-pressed', 'false');
    syncSelectedMoodText();
    updatePlaylistSetupSummary();
    return;
  }

  if (selectedMoods.length >= 2) {
    const freedMood = selectedMoods.shift();
    const freedBtn = [...document.querySelectorAll('.mood-preset-btn')].find(button => button.textContent.trim() === freedMood);
    if (freedBtn) {
      freedBtn.classList.remove('selected');
      freedBtn.setAttribute('aria-pressed', 'false');
    }
  }

  selectedMoods.push(mood);
  document.querySelectorAll('.mood-preset-btn').forEach(b => {
    const isSelected = selectedMoods.includes(b.textContent.trim());
    b.classList.toggle('selected', isSelected);
    b.setAttribute('aria-pressed', String(isSelected));
  });

  syncSelectedMoodText();
  updatePlaylistSetupSummary();
}

function onCustomMoodInput() {
  if (document.getElementById('customMood').value.trim()) {
    selectedMoods = [];
    selectedMood = '';
    document.querySelectorAll('.mood-preset-btn').forEach(b => {
      b.classList.remove('selected');
      b.setAttribute('aria-pressed', 'false');
    });
  }
  updatePlaylistSetupSummary();
}

function selectLength(btn, len) {
  document.querySelectorAll('.length-btn').forEach(b => {
    b.classList.remove('selected');
    b.setAttribute('aria-pressed', 'false');
  });
  btn.classList.add('selected');
  btn.setAttribute('aria-pressed', 'true');
  selectedLength = len;
  const ci = document.getElementById('customLengthInput');
  if (ci) ci.value = '';
  updatePlaylistSetupSummary();
}

function onCustomLengthInput(input) {
  const val = parseInt(input.value, 10);
  if (!isNaN(val) && val >= 1) {
    selectedLength = Math.min(50, val);
    if (val > 50) input.value = '50';
    document.querySelectorAll('.length-btn').forEach(b => {
      b.classList.remove('selected');
      b.setAttribute('aria-pressed', 'false');
    });
  }
  updatePlaylistSetupSummary();
}

async function generatePlaylist() {
  const customMood = document.getElementById('customMood').value.trim();
  const mood = customMood || selectedMood;
  if (!mood) { alert('Please select or type a mood first.'); return; }
  if (!currentUser) {
    openSignIn('Sign in to generate a playlist.');
    return;
  }

  const checkedIds = getActivePoolIds();
  if (checkedIds.length === 0) { alert('Please select at least one artist first. Browse the catalog to choose from the library.'); return; }
  const energy = document.getElementById('playlistEnergy')?.value || 'balanced';
  const stayCloseToMood = Boolean(document.getElementById('stayCloseToMood')?.checked);

  const btn = document.getElementById('genPlaylistBtn');
  btn.disabled = true;
  btn.textContent = 'Generating...';

  const artistPool = ARTISTS.filter(a => checkedIds.includes(a.id));

  const artistContext = artistContextBlock(artistPool);
  const catalogTracks = getCatalogTracks(checkedIds);
  const moodContext = [
    ['Reference artists', document.getElementById('ctxReferenceArtists')?.value.trim()],
    ['Avoid artists', document.getElementById('ctxAvoidArtists')?.value.trim()],
    ['Setting', document.getElementById('ctxPlace')?.value.trim()],
    ['Color or texture', document.getElementById('ctxColor')?.value.trim()],
    ['Moment', document.getElementById('ctxExperience')?.value.trim()]
  ].filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n');
  const avoidArtists = document.getElementById('ctxAvoidArtists')?.value.trim() || '';
  const avoidTerms = avoidArtists.split(/[,;\n]+/).map(normalizeSearchText).filter(Boolean);
  const recentTrackKeys = new Set([
    ...getRecentlySuggestedTrackKeys(),
    ...(typeof getRecentChatTracks === 'function'
      ? getRecentChatTracks().map(track => playlistTrackKey(track))
      : [])
  ]);
  const previousPlaylistTrackKeys = new Set((lastGeneratedPlaylist?.tracks || [])
    .map(track => playlistTrackKey(track)));
  let providerData = null;
  let availableTracks = catalogTracks;
  try {
    providerData = await fetchUnifiedMusicCandidates(artistPool, `${mood} ${moodContext}`, selectedLength);
    const externalTracks = providerData.candidates.map(track => ({
      ...track,
      trackId: track.trackId,
      softWaveScore: Number(track.softWaveScore) || 0,
      reason: ''
    }));
    const merged = new Map(catalogTracks.map(track => [`${normalizeSearchText(track.artist)}::${normalizeSearchText(track.track)}`, track]));
    externalTracks.forEach(track => {
      const key = `${normalizeSearchText(track.artist)}::${normalizeSearchText(track.track)}`;
      const catalogTrack = merged.get(key);
      if (!catalogTrack) {
        merged.set(key, track);
        return;
      }
      merged.set(key, {
        ...catalogTrack,
        ...track,
        artist: catalogTrack.artist,
        track: catalogTrack.track,
        trackId: catalogTrack.trackId,
        artistId: catalogTrack.artistId,
        sources: track.sources || catalogTrack.sources || {},
        links: { ...(catalogTrack.links || {}), ...(track.links || {}) },
        identifiers: { ...(catalogTrack.identifiers || {}), ...(track.identifiers || {}) },
        genres: [...new Set([...(catalogTrack.genres || []), ...(track.genres || [])])],
        tags: [...new Set([...(catalogTrack.tags || []), ...(track.tags || [])])]
      });
    });
    availableTracks = [...merged.values()];
  } catch (error) {
    console.warn('Unified music data unavailable; using the local catalog.', error);
  }
  availableTracks = availableTracks.map(track => ({
    ...track,
    softWaveScore: (Number(track.softWaveScore) || localSoftWaveScore(track, mood, new Set(lastGeneratedPlaylist?.tracks.map(item => normalizeSearchText(item.artist)) || [])))
      - (recentTrackKeys.has(playlistTrackKey(track)) ? 75 : 0)
      - (previousPlaylistTrackKeys.has(playlistTrackKey(track)) ? 35 : 0)
      + Object.values(pendingPlaylistFeedback).reduce((score, preference) => {
        const sameArtist = normalizeSearchText(track.artist) === normalizeSearchText(preference.artist);
        const sameTrack = playlistTrackKey(track) === `${normalizeSearchText(preference.artist)}::${normalizeSearchText(preference.track)}`;
        return score + (preference.rating > 0
          ? (sameArtist ? 24 : 0) + (sameTrack ? 20 : 0)
          : (sameArtist ? -35 : 0) + (sameTrack ? -30 : 0));
      }, 0)
  })).filter(track => {
    const artistName = normalizeSearchText(track.artist);
    return !avoidTerms.some(term => artistName === term || artistName.includes(term));
  }).sort((a, b) => b.softWaveScore - a.softWaveScore);
  if (availableTracks.length < selectedLength) {
    alert(`This selection has only ${availableTracks.length} available tracks. Select more artists or choose a shorter playlist.`);
    btn.disabled = false;
    btn.textContent = 'Generate';
    return;
  }
  const candidates = availableTracks.slice(0, Math.min(availableTracks.length, Math.max(selectedLength * 4, 30)));
  const trackOptions = candidates.map(track => `${track.trackId} | ${track.artist} | ${track.track} | Soft Wave Score ${track.softWaveScore}${track.genres?.length ? ` | styles: ${track.genres.join(', ')}` : ''}${track.sources ? ` | knowledge: ${Object.keys(track.sources).join(', ')}` : ''}`).join('\n');
  const connectedArtists = [...new Set(candidates.map(track => track.artist).filter(name => !findCatalogArtist(name)))];

  const prompt = `You are an editorial music curator for a platform called Soft WAV, which focuses on R&B, soul, neo-soul, alternative R&B, and related genres.

Create a playlist with exactly ${selectedLength} tracks for this mood: "${mood}"
Desired energy: ${energy}. Stay close to the requested mood: ${stayCloseToMood ? 'yes, prioritize the mood as described' : 'no, allow a more exploratory interpretation'}.
${moodContext ? `\nADDITIONAL MOOD CONTEXT:\n${moodContext}\n` : ''}

AVAILABLE ARTIST CONTEXT:
${artistContext}

CONNECTED DISCOVERIES:
${connectedArtists.join(', ') || 'No external artists found for this request.'}

ONLY THESE CATALOG TRACKS MAY BE USED. Copy each trackId exactly. Do not invent, rename, or duplicate tracks:
${trackOptions}

Rules:
- Only use the exact track IDs from the catalog above
- Respect the requested reference artists, avoid artists, setting, texture, and personal context where provided
- Never include an artist listed under "Avoid artists"
- Choose for musical quality and mood fit, not chart position. Favor overlooked album cuts and discoveries over obvious hits, but do not exclude a familiar song when it is the strongest fit.
- Draw from the full range of provided artists and styles; avoid defaulting to the same small group or one narrow sound.
- Treat named artists and songs as tonal references, not required inclusions; let the mood lead to other artists and adjacent styles in the provided tracks.
- Prioritize higher Soft Wave Scores, while keeping the sequence emotionally coherent; vary artists and avoid adjacent tracks by the same artist where possible
- The playlist should have a poetic, evocative title (examples: "For 3am when the city's quiet", "Soft rain on a Saturday you forgot about", "The kind of love that doesn't ask questions")
- Each track should have a one-sentence reason written in second person, present tense, poetic and evocative

Return EXACTLY this JSON format and nothing else:
{
  "title": "Playlist title here",
  "tracks": [
    {
      "trackId": "artist-id::track-index",
      "reason": "One evocative sentence explaining why this track fits the mood, second person present tense."
    }
  ]
}`;

  try {
    let data;
    {
      const system = 'You are an editorial music curator. Return valid JSON and select only provided catalog track IDs.';
      try {
        let raw = await callCurator(prompt, 0.2, system);
        try {
          data = validatePlaylistResponse(parseModelJson(raw), candidates, selectedLength, avoidArtists);
        } catch (validationError) {
          try {
            raw = await callCurator(`${prompt}\n\nYour previous response failed validation: ${validationError.message} Return a corrected playlist with exactly ${selectedLength} distinct allowed track IDs.`, 0.1, system);
            data = validatePlaylistResponse(parseModelJson(raw), candidates, selectedLength, avoidArtists);
          } catch (retryError) {
            throw retryError;
          }
        }
      } catch (aiError) {
        console.warn('AI playlist selection unavailable; using ranked candidates.', aiError);
        data = {
          title: `${mood.charAt(0).toUpperCase() + mood.slice(1)} — a soft wave`,
          tracks: candidates.slice(0, selectedLength).map(track => ({
            ...track,
            reason: buildTrackReason(track, mood)
          }))
        };
      }
    }
    data.tracks = await completeVerifiedPlaylistTracks(data.tracks, availableTracks, selectedLength, mood);
    if (data.tracks.length < selectedLength) {
      const artistNames = [
        ...artistPool.map(artist => artist.name),
        ...availableTracks.map(track => track.artist),
        ...ARTISTS.filter(artist => artist.verified !== false).map(artist => artist.name)
      ];
      const additionalTracks = await searchDeezerPlaylistAlternatives(
        artistNames,
        data.tracks,
        selectedLength,
        mood,
        avoidTerms
      );
      data.tracks.push(...additionalTracks);
    }
    if (data.tracks.length !== selectedLength) {
      throw new Error(`Deezer could confirm only ${data.tracks.length} of ${selectedLength} songs after searching the selected artists and wider catalog. Try reducing the track count or removing artist exclusions.`);
    }
    data.providerStates = providerData?.providerStates || {};
    data.attribution = providerData?.attribution || [];
    data.providerKnowledge = providerData?.knowledge || {};
    closePlaylistModal();
    renderPlaylistOutput(data, mood);
  } catch(e) {
    alert(`Couldn't generate a valid playlist: ${e.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Generate';
  }
}

function renderPlaylistOutput(data, mood) {
  const modal = document.getElementById('playlistOutputModal');
  const inner = document.getElementById('playlistOutputInner');
  const providerUrls = {
    'MusicBrainz': 'https://musicbrainz.org',
    'Last.fm': 'https://www.last.fm/api',
    'Discogs': 'https://www.discogs.com/developers',
    'Deezer': 'https://www.deezer.com',
    'Audius': 'https://audius.co',
    'Credits.fm': 'https://credits.fm'
  };
  const attributionHtml = (data.attribution || []).map(name => providerUrls[name]
    ? `<a href="${providerUrls[name]}" target="_blank" rel="noopener noreferrer">${escapeHtml(name)}</a>`
    : escapeHtml(name)).join(' · ');
  const discogsReleases = (data.providerKnowledge.discogs?.releases || []).filter(release => safeMusicLink(release.url, ['www.discogs.com', 'discogs.com']));
  const discogsReleaseHtml = discogsReleases.map(release => `<a href="${escapeHtml(release.url)}" target="_blank" rel="noopener noreferrer">Data provided by Discogs: ${escapeHtml(release.title)}</a>`).join(' · ');
  const discogsNotice = data.providerStates.discogs === 'ok'
    ? `<div class="playlist-meta" style="margin-top:0.55rem;">This application uses Discogs' API but is not affiliated with, sponsored, or endorsed by Discogs. "Discogs" is a trademark of Zink Media, LLC.</div>`
    : '';

  const tracksHtml = data.tracks.map((t, i) => {
    const raw = t.artist + ' ' + t.track;
    const spotifyUrl = `https://open.spotify.com/search/${spotifyQ(raw)}`;
    const appleMusicUrl = `https://music.apple.com/search?term=${appleQ(raw)}`;
    const artistObj = findCatalogArtist(t.artist);
    const safeArtist = escapeHtml(t.artist);
    const safeTrack = escapeHtml(t.track);
    const deezerUrl = safeMusicLink(t.links?.deezer, ['www.deezer.com', 'deezer.com']);
    const audiusUrl = safeMusicLink(t.links?.audius, ['audius.co', 'www.audius.co']);
    const creditsUrl = safeMusicLink(t.links?.creditsfm, ['credits.fm', 'www.credits.fm']);
    const discogsSourceUrl = safeMusicLink(t.sources?.discogs?.url, ['www.discogs.com', 'discogs.com']);
    const discogsLabels = t.sources?.discogs?.labels || [];
    const sourceNames = Object.keys(t.sources || {}).join(', ');
    const credits = t.sources?.creditsfm;
    const songwriters = credits?.songwriters || [];
    const publishers = [...new Set(songwriters.flatMap(person => (person.publishers || []).map(publisher => publisher.name)).filter(Boolean))];
    const performers = (credits?.performers || []).map(person => `${person.name}${person.role ? ` (${person.role})` : ''}`);
    const creditDetails = [
      songwriters.length ? `Songwriters: ${songwriters.map(person => `${escapeHtml(person.name)}${person.role ? ` (${escapeHtml(person.role)})` : ''}`).join(', ')}` : '',
      publishers.length ? `Publishers: ${publishers.map(escapeHtml).join(', ')}` : '',
      performers.length ? `Contributors: ${performers.map(escapeHtml).join(', ')}` : '',
      credits?.isrc ? `ISRC ${escapeHtml(credits.isrc)}` : '',
      credits?.iswc ? `ISWC ${escapeHtml(credits.iswc)}` : ''
    ].filter(Boolean).join(' · ');
    const creditsHtml = creditDetails
      ? `<div class="detail-sound">${creditDetails}${creditsUrl ? ` · <a href="${escapeHtml(creditsUrl)}" target="_blank" rel="noopener noreferrer">Credits.fm</a>` : ''}</div>`
      : '';
    const deezerAlbum = t.sources?.deezer?.album;
    const artistLink = artistObj
      ? `<button type="button" style="cursor:pointer;color:var(--accent);text-decoration:underline;text-underline-offset:3px;background:none;border:0;font:inherit;" onclick="closePlaylistOutput();openDetail('${artistObj.id}')">${safeArtist}</button>`
      : `<span style="color:var(--accent)">${safeArtist}</span>`;
    const reasonHtml = t.reason ? `<div class="ai-track-reason">${escapeHtml(t.reason)}</div>` : '';

    return `<div class="ai-track-card fade-in" style="animation-delay:${i * 0.05}s">
      ${createTrackArtworkMarkup(t.artist, t.track, getTrackFeedbackKey({ artist: t.artist, track: t.track }))}
      <div class="ai-track-artist">${artistLink}</div>
      <div class="ai-track-name">${safeTrack}</div>
      ${deezerAlbum ? `<div class="detail-sound">Album: ${escapeHtml(deezerAlbum)}</div>` : ''}
      ${reasonHtml}
      ${creditsHtml}
      <div class="ai-track-links">
        <button type="button" class="ai-track-link" title="Audio preview" onclick="playChatTrackPreview(${escapeHtml(JSON.stringify(t.artist))}, ${escapeHtml(JSON.stringify(t.track))})">Preview</button>
        ${deezerUrl ? `<a href="${escapeHtml(deezerUrl)}" target="_blank" rel="noopener noreferrer" class="ai-track-link">Deezer</a>` : ''}
        ${audiusUrl ? `<a href="${escapeHtml(audiusUrl)}" target="_blank" rel="noopener noreferrer" class="ai-track-link">Audius</a>` : ''}
        ${discogsSourceUrl ? `<a href="${escapeHtml(discogsSourceUrl)}" target="_blank" rel="noopener noreferrer" class="ai-track-link">Data provided by Discogs</a>` : ''}
        ${discogsLabels.length ? `<span class="ai-track-link">Labels: ${escapeHtml(discogsLabels.join(', '))}</span>` : ''}
        ${creditsUrl && !songwriters.length ? `<a href="${escapeHtml(creditsUrl)}" target="_blank" rel="noopener noreferrer" class="ai-track-link">Credits.fm</a>` : ''}
        <a href="${spotifyUrl}" target="_blank" rel="noopener noreferrer" class="ai-track-link">Spotify</a>
        <a href="${appleMusicUrl}" target="_blank" rel="noopener noreferrer" class="ai-track-link">Apple Music</a>
        ${sourceNames ? `<span class="ai-track-link">Data: ${escapeHtml(sourceNames)}</span>` : ''}
        <span class="ai-track-link" title="Calculated from mood fit, relationships, source breadth, novelty, and feedback">Soft Wave ${Number(t.softWaveScore) || 0}</span>
        <button type="button" class="ai-track-link" title="This fits" onclick="recordTrackFeedback(${i},1)">+ Fits</button>
        <button type="button" class="ai-track-link" title="This does not fit" onclick="recordTrackFeedback(${i},-1)">− Not for me</button>
      </div>
    </div>`;
  }).join('');

  const copyText = data.tracks.map((t,i) => `${i+1}. ${t.artist} — ${t.track}`).join('\n');
  lastGeneratedPlaylist = {
    ratingKey: crypto.randomUUID(),
    rating: 0,
    title: data.title,
    mood,
    recipe: getCurrentPlaylistRecipe(mood),
    versions: [],
    tracks: data.tracks.map(track => {
      const item = { artist: track.artist, track: track.track, locked: false, feedback: 0 };
      if (track.reason) item.reason = track.reason;
      return item;
    })
  };
  recordRecentlySuggestedTracks(data.tracks);
  persistLastGeneratedPlaylist();
  updateChatDownloadBtn();

  inner.innerHTML = `
    <div class="playlist-output-header">
      <div class="playlist-eyebrow">Soft WAV · Generated Playlist</div>
      <div class="playlist-title">${escapeHtml(data.title)}</div>
      <div class="playlist-meta">${data.tracks.length} tracks · Mood: ${escapeHtml(mood)}</div>
      <div class="playlist-meta" style="margin-top:0.55rem;line-height:1.7;">Knowledge providers: ${escapeHtml(Object.entries(data.providerStates || {}).map(([name, state]) => `${name} (${state})`).join(' · ') || 'local catalog only')}${attributionHtml ? `<br>Attribution: ${attributionHtml}` : ''}${discogsReleaseHtml ? `<br>${discogsReleaseHtml}` : ''}</div>
      ${discogsNotice}
      <div id="playlistRating" class="playlist-rating" aria-label="Rate this playlist"></div>
    </div>
    <div class="playlist-output-actions">
      <button class="btn btn-gold" onclick="saveCurrentPlaylist()" id="savePlaylistBtn">Save</button>
      <button class="btn btn-outline-gold" onclick="openPlaylistInChat()">Discuss in Chat</button>
      <button class="btn" onclick="sharePlaylist()">Share</button>
      <button class="btn" id="copyGeneratedPlaylistBtn">Copy</button>
      <button class="btn" onclick="closePlaylistOutput()">Back</button>
    </div>
    <div class="playlist-tracks">${tracksHtml}</div>
    <div style="height:3rem;"></div>
  `;

  inner.querySelector('#copyGeneratedPlaylistBtn')?.addEventListener('click', () => copyPlaylist(copyText));
  hydrateTrackArtwork(inner);
  renderPlaylistRating(0);

  modal.classList.add('open');
}

function getCurrentPlaylistRecipe(mood) {
  const artistIds = getActivePoolIds().filter(id => ARTISTS.some(artist => artist.id === id));
  return {
    moodDescription: document.getElementById('customMood')?.value.trim() || mood,
    selectedMoods: [...selectedMoods],
    artistIds,
    selectedArtists: ARTISTS.filter(artist => artistIds.includes(artist.id)).map(artist => artist.name),
    trackCount: selectedLength,
    generationPreferences: {
      energy: document.getElementById('playlistEnergy')?.value || 'balanced',
      stayCloseToMood: Boolean(document.getElementById('stayCloseToMood')?.checked)
    },
    context: {
      referenceArtists: document.getElementById('ctxReferenceArtists')?.value.trim() || '',
      avoidArtists: document.getElementById('ctxAvoidArtists')?.value.trim() || '',
      place: document.getElementById('ctxPlace')?.value.trim() || '',
      color: document.getElementById('ctxColor')?.value.trim() || '',
      experience: document.getElementById('ctxExperience')?.value.trim() || ''
    },
    trackFeedback: structuredClone(pendingPlaylistFeedback)
  };
}

function renderPlaylistRating(selectedRating = 0, message = '') {
  const rating = document.getElementById('playlistRating');
  if (!rating) return;
  rating.innerHTML = `<span class="playlist-rating-label">Rate this playlist</span><div class="playlist-rating-stars" role="group" aria-label="Choose 1 to 5 stars">${[1, 2, 3, 4, 5].map(value => `<button type="button" class="rating-star ${value <= selectedRating ? 'selected' : ''}" aria-label="${value} out of 5 stars" aria-pressed="${value === selectedRating}" onclick="rateGeneratedPlaylist(${value})">${value <= selectedRating ? '★' : '☆'}</button>`).join('')}</div><span class="playlist-rating-message" role="status">${escapeHtml(message)}</span>`;
}

async function rateGeneratedPlaylist(rating) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return;
  if (!currentUser) {
    openSignIn('Sign in to rate playlists.');
    return;
  }
  if (!lastGeneratedPlaylist) return;
  renderPlaylistRating(rating, 'Saving…');
  const { error } = await _supabase.from('playlist_feedback').upsert({
    user_id: currentUser.id,
    playlist_key: lastGeneratedPlaylist.ratingKey,
    playlist_title: lastGeneratedPlaylist.title,
    mood: lastGeneratedPlaylist.mood,
    rating,
    tracks: lastGeneratedPlaylist.tracks.map(({ artist, track }) => ({ artist, track }))
  }, { onConflict: 'user_id,playlist_key' });
  if (error) {
    renderPlaylistRating(lastGeneratedPlaylist.rating || 0, `Couldn't save rating: ${error.message}`);
    return;
  }
  lastGeneratedPlaylist.rating = rating;
  persistLastGeneratedPlaylist();
  renderPlaylistRating(rating, 'Rating saved');
}

function recordTrackFeedback(trackIndex, value) {
  const track = lastGeneratedPlaylist?.tracks[trackIndex];
  if (!track) return;
  const key = `${normalizeSearchText(track.artist)}::${normalizeSearchText(track.track)}`;
  const feedback = loadTrackFeedback();
  feedback[key] = Math.max(-1, Math.min(1, (Number(feedback[key]) || 0) + value * 0.5));
  try { localStorage.setItem('tsw_track_feedback', JSON.stringify(feedback)); } catch {}
  const buttons = document.querySelectorAll('.playlist-tracks .ai-track-card')[trackIndex]?.querySelectorAll('button.ai-track-link');
  if (buttons) buttons.forEach(button => { button.disabled = true; button.textContent = 'Feedback saved'; });
}

function closePlaylistOutput() {
  document.getElementById('playlistOutputModal').classList.remove('open');
}

function copyPlaylist(text) {
  navigator.clipboard.writeText(text).then(() => {
    const tooltip = document.getElementById('copyTooltip');
    tooltip.classList.add('show');
    setTimeout(() => tooltip.classList.remove('show'), 2000);
  });
}

function sharePlaylist() {
  if (!lastGeneratedPlaylist) return;
  const { title, mood, tracks } = lastGeneratedPlaylist;
  const text = `${title}\n— mood: ${mood} —\n\n` +
    tracks.map((t, i) => {
      const raw = t.artist + ' ' + t.track;
      const q = encodeURIComponent(raw);
      return `${i + 1}. ${t.artist} — ${t.track}\n   Spotify: https://open.spotify.com/search/${q}\n   Apple Music: https://music.apple.com/search?term=${appleQ(raw)}`;
    }).join('\n') +
    '\n\nvia Soft WAV';
  if (navigator.share) {
    navigator.share({ title: `Soft WAV — ${title}`, text }).catch(() => {});
  } else {
    copyPlaylist(text);
  }
}

function updateChatDownloadBtn() {
  const btn = document.getElementById('chatDownloadBtn');
  if (btn) btn.style.display = savedPlaylists.length > 0 ? 'inline-block' : 'none';
}

function downloadPlaylist() {
  // Legacy: download the last generated playlist
  if (!lastGeneratedPlaylist) return;
  downloadPlaylistData(lastGeneratedPlaylist.title, lastGeneratedPlaylist.mood, lastGeneratedPlaylist.tracks);
}

function downloadPlaylistData(title, mood, tracks) {
  const lines = [
    title,
    '─'.repeat(Math.min(title.length, 40)),
    `Mood: ${mood}`,
    '',
    ...tracks.map((t, i) => {
      const raw = t.artist + ' ' + t.track;
      const q = encodeURIComponent(raw);
      return [
        `${i + 1}. ${t.artist} — ${t.track}`,
        `   Spotify: https://open.spotify.com/search/${q}`,
        `   Apple Music: https://music.apple.com/search?term=${appleQ(raw)}`
      ].join('\n');
    }),
    '',
    'via Soft WAV'
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, ' ').slice(0, 60) + '.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

