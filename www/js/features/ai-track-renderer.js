// ============================================================
// AI TRACK RENDERER
// ============================================================

// Apple Music search breaks on encoded parentheses — strip () before encoding
function appleQ(str) {
  return encodeURIComponent(str.replace(/[()[\]]/g, '').replace(/\s+/g, ' ').trim());
}
// Same sanitization for Spotify
function spotifyQ(str) {
  return encodeURIComponent(str.replace(/[()[\]]/g, '').replace(/\s+/g, ' ').trim());
}

function renderAiTracks(tracks, containerId, withArtistLink = false) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!tracks.length) {
    const title = 'No artist matches found for this mood';
    const message = 'Try a broader mood or add more artists.';
    const hint = 'Here are related tracks that fit the vibe';
    renderEmptyState(container, title, message, hint);
    return;
  }

  const intro = containerId === 'soundsLikeResults'
    ? '<div class="empty-state" style="margin-bottom:0.7rem;"><div class="empty-state-title">Here are related tracks</div><div class="empty-state-message">Here are related tracks that fit the vibe.</div></div>'
    : '';

  container.innerHTML = intro + `<div class="ai-results">` + tracks.map((t, i) => {
    const raw = t.artist + ' ' + t.track;
    const spotifyUrl = `https://open.spotify.com/search/${spotifyQ(raw)}`;
    const appleMusicUrl = `https://music.apple.com/search?term=${appleQ(raw)}`;
    const artistObj = findCatalogArtist(t.artist);
    const artistDisplay = (withArtistLink && artistObj)
      ? `<button type="button" style="cursor:pointer;text-decoration:underline;text-underline-offset:3px;background:none;border:0;color:inherit;font:inherit;" onclick="openDetail('${artistObj.id}')">${escapeHtml(t.artist)}</button>`
      : escapeHtml(t.artist);

    return `<div class="ai-track-card fade-in" style="animation-delay:${i*0.07}s">
      <div class="ai-track-artist">${artistDisplay}</div>
      <div class="ai-track-name">${escapeHtml(t.track)}</div>
      <div class="ai-track-reason">${escapeHtml(t.reason)}</div>
      <div class="ai-track-links">
        <button type="button" class="ai-track-link" title="Audius preview" onclick="previewAudiusMatch(${escapeHtml(JSON.stringify(t.artist))}, ${escapeHtml(JSON.stringify(t.track))})">▶ Preview</button>
        <a href="${spotifyUrl}" target="_blank" rel="noopener noreferrer" class="ai-track-link">↗ Spotify</a>
        <a href="${appleMusicUrl}" target="_blank" rel="noopener noreferrer" class="ai-track-link">↗ Apple Music</a>
      </div>
    </div>`;
  }).join('') + `</div>`;
}

