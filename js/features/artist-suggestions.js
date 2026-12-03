function openArtistSuggestionModal() {
  if (!currentUser) { showTooltip('Sign in to suggest an artist'); return; }
  document.getElementById('suggestedArtistName').value = '';
  document.getElementById('artistSuggestionContext').value = '';
  document.getElementById('artistSuggestionStatus').textContent = '';
  document.getElementById('artistSuggestionModal').classList.add('open');
}

function closeArtistSuggestionModal() {
  document.getElementById('artistSuggestionModal').classList.remove('open');
}

async function submitArtistSuggestion() {
  const name = document.getElementById('suggestedArtistName').value.trim();
  const context = document.getElementById('artistSuggestionContext').value.trim();
  const status = document.getElementById('artistSuggestionStatus');
  const button = document.getElementById('submitArtistSuggestionBtn');
  if (!currentUser) { status.textContent = 'Sign in first.'; return; }
  if (!name || name.length > 120 || !context || context.length > 1000) { status.textContent = 'Add an artist name and a short reason.'; return; }
  if (findCatalogArtist(name)) { status.textContent = `${findCatalogArtist(name).name} is already in the catalog.`; return; }
  button.disabled = true;
  status.textContent = 'Sending for admin review…';
  const { error } = await _supabase.from('artist_suggestions').insert({ user_id: currentUser.id, artist_name: name, context, status: 'pending' });
  button.disabled = false;
  status.textContent = error ? `Couldn't send suggestion: ${error.message}` : 'Suggestion sent. It will not appear in the catalog unless an admin approves it.';
}

async function loadApprovedArtistCatalog() {
  const { data, error } = await _supabase.from('artist_catalog').select('id,name,group_id,genre,about,sound,moods,tracks').order('created_at', { ascending: true });
  if (error) { console.warn('Approved artist catalog unavailable:', error.message); return; }
  let changed = false;
  (data || []).forEach(row => {
    if (findCatalogArtist(row.name)) return;
    ARTISTS.push({ id: row.id, name: row.name, group: row.group_id, genre: row.genre, about: row.about, sound: row.sound, moods: row.moods || [], tracks: row.tracks || [], verified: true });
    changed = true;
  });
  if (changed) {
    renderAll();
    if (document.getElementById('artistPoolChips')) initArtistPool();
  }
}

async function openAdminConsole() {
  if (!isAdmin) return;
  document.getElementById('adminConsoleModal').classList.add('open');
  await renderAdminConsole();
}

function closeAdminConsole() {
  document.getElementById('adminConsoleModal').classList.remove('open');
}

async function renderAdminConsole() {
  if (!isAdmin) return;
  const inner = document.getElementById('adminConsoleInner');
  inner.innerHTML = '<div class="loading-pulse">Loading ratings and artist suggestions…</div>';
  const [ratingResult, suggestionResult] = await Promise.all([
    _supabase.from('playlist_feedback').select('*').order('created_at', { ascending: false }).limit(200),
    _supabase.from('artist_suggestions').select('*').order('created_at', { ascending: false }).limit(200)
  ]);
  const error = ratingResult.error || suggestionResult.error;
  if (error) { inner.innerHTML = `<div class="error-msg">Couldn't load admin data: ${escapeHtml(error.message)}</div>`; return; }
  const ratings = ratingResult.data || [];
  const suggestions = suggestionResult.data || [];
  const average = ratings.length ? (ratings.reduce((sum, row) => sum + row.rating, 0) / ratings.length).toFixed(2) : '—';
  const ratingRows = ratings.map(row => `<div class="saved-playlist-card"><div class="artist-name">${escapeHtml(row.playlist_title)}</div><div class="playlist-meta">${escapeHtml(row.mood)} · ${row.rating}/5 · user ${escapeHtml(row.user_id.slice(0, 8))} · ${escapeHtml(new Date(row.created_at).toLocaleDateString())}</div><div class="detail-sound">${(row.tracks || []).map(track => `${escapeHtml(track.artist)} — ${escapeHtml(track.track)}`).join(' · ')}</div></div>`).join('') || '<div class="detail-sound">No playlist ratings yet.</div>';
  const suggestionRows = suggestions.map(row => {
    const controls = row.status === 'pending' ? `<button class="btn btn-gold" onclick="reviewArtistSuggestion('${row.id}',true)">Approve</button><button class="btn" onclick="reviewArtistSuggestion('${row.id}',false)">Decline</button>` : '';
    return `<div class="saved-playlist-card"><div class="artist-name">${escapeHtml(row.artist_name)}</div><div class="playlist-meta">${escapeHtml(row.status)} · user ${escapeHtml(row.user_id.slice(0, 8))} · ${escapeHtml(new Date(row.created_at).toLocaleDateString())}</div><div class="detail-sound">${escapeHtml(row.context)}</div>${row.admin_note ? `<div class="detail-sound">${escapeHtml(row.admin_note)}</div>` : ''}<div class="ai-track-links">${controls}</div></div>`;
  }).join('') || '<div class="detail-sound">No artist suggestions yet.</div>';
  inner.innerHTML = `<div class="manager-back-bar"><div><div class="playlist-eyebrow">Administration</div><div class="playlist-title" style="font-size:2rem;">Ratings &amp; Suggestions</div><div class="playlist-meta">${ratings.length} ratings · average ${average}/5 · ${suggestions.filter(row => row.status === 'pending').length} pending suggestions</div></div><button class="btn" onclick="closeAdminConsole()">Close</button></div><div class="section"><div class="section-header"><div class="section-title">Artist suggestions</div></div><div class="saved-playlists-grid">${suggestionRows}</div></div><div class="section"><div class="section-header"><div class="section-title">Playlist ratings</div></div><div class="saved-playlists-grid">${ratingRows}</div></div>`;
}

async function reviewArtistSuggestion(id, approve) {
  if (!isAdmin) return;
  const { data: suggestion, error: readError } = await _supabase.from('artist_suggestions').select('*').eq('id', id).single();
  if (readError || !suggestion || suggestion.status !== 'pending') { showTooltip(readError?.message || 'Suggestion is no longer pending'); return; }
  try {
    if (approve && !findCatalogArtist(suggestion.artist_name)) {
      const prompt = `Create a cautious editorial artist profile for Soft WAV from this suggestion. Never invent identifiers. If unsure about track names, return an empty tracks array. Return JSON only with genre, about, sound, moods, tracks.\nArtist: ${suggestion.artist_name}\nUser reason: ${suggestion.context}`;
      const profile = parseModelJson(await callCurator(prompt, 0.15, 'Generate a reviewable catalog profile. Return valid JSON only.'));
      if (!['genre', 'about', 'sound'].every(key => typeof profile[key] === 'string' && profile[key].trim()) || !Array.isArray(profile.moods) || !Array.isArray(profile.tracks)) throw new Error('The generated profile was incomplete.');
      const catalogArtist = {
        id: `${normalizeSearchText(suggestion.artist_name).replace(/\s+/g, '-')}-${suggestion.id.slice(0, 8)}`,
        name: suggestion.artist_name,
        group_id: 'g3',
        genre: profile.genre.slice(0, 300),
        about: profile.about.slice(0, 1200),
        sound: profile.sound.slice(0, 300),
        moods: profile.moods.filter(value => typeof value === 'string').slice(0, 12),
        tracks: profile.tracks.filter(value => typeof value === 'string').slice(0, 12),
        suggestion_id: suggestion.id,
        approved_by: currentUser.id
      };
      const { error: insertError } = await _supabase.from('artist_catalog').insert(catalogArtist);
      if (insertError) throw insertError;
      ARTISTS.push({ ...catalogArtist, group: catalogArtist.group_id, verified: true });
    }
    const { error } = await _supabase.from('artist_suggestions').update({ status: approve ? 'approved' : 'rejected', reviewed_by: currentUser.id, reviewed_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
    if (approve) renderAll();
    await renderAdminConsole();
  } catch (error) {
    showTooltip(`Review failed: ${error.message || 'Please try again.'}`);
  }
}

