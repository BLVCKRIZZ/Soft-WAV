function updateSidebarCounts() {
  const cntAll = document.getElementById('cnt-all');
  if (cntAll) cntAll.textContent = ARTISTS.length;
  ['g1','g2','g3','g4','g5'].forEach(g => {
    const el = document.getElementById(`cnt-${g}`);
    if (el) el.textContent = ARTISTS.filter(a => a.group === g).length;
  });
  updateSavedCount();
}

function renderGrid() {
  const container = document.getElementById('artistSections');
  if (!container) return;
  container.innerHTML = '';

  const groups = currentFilter === 'all'
    ? ['g1','g2','g3','g4','g5']
    : [currentFilter];

  groups.forEach(group => {
    const groupArtists = ARTISTS.filter(artist => artist.group === group);
    const artists = artistSearchQuery
      ? searchArtistCatalog(artistSearchQuery, groupArtists).map(result => result.artist)
      : groupArtists;
    if (!artists.length) return;

    const section = document.createElement('div');
    section.className = 'section';
    section.dataset.group = group;

    section.innerHTML = `
      <div class="section-header">
        <div class="section-title">${SECTION_LABELS[group]}</div>
        <div class="section-count">${artists.length} artists</div>
      </div>
      <div class="artist-grid" id="grid-${group}"></div>
    `;

    container.appendChild(section);

    const grid = section.querySelector(`#grid-${group}`);
    artists.forEach(artist => {
      const card = createArtistCard(artist);
      grid.appendChild(card);
    });
  });
  if (!container.children.length) container.innerHTML = '<div class="catalog-empty">No artists match that search. Try another name, mood, or sound.</div>';
}

function createArtistCard(artist) {
  const card = document.createElement('div');
  card.className = 'artist-card' + (selectMode ? ' selectable' : '') + (selectedArtistSet.has(artist.id) ? ' selected-card' : '');
  card.dataset.id = artist.id;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `Open ${artist.name} artist profile`);
  card.onclick = () => {
    if (selectMode) { toggleArtistSelect(artist.id, card); } else { openDetail(artist.id); }
  };
  card.onkeydown = (event) => {
    if (event.target !== card || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    card.click();
  };
  const moodLabels = artist.moods.slice(0, 2).map(escapeHtml).join(' · ');

  const isFav = favoriteArtistIds.has(artist.id);
  card.innerHTML = `
    <button class="fav-btn${isFav ? ' active' : ''}" data-id="${artist.id}" aria-label="${isFav ? 'Remove' : 'Add'} ${escapeHtml(artist.name)} ${isFav ? 'from' : 'to'} favorites" aria-pressed="${isFav}" title="Favourite" onclick="event.stopPropagation();toggleFavorite('${artist.id}',this)">♥</button>
    <div class="artist-name">${escapeHtml(artist.name)}</div>
    <div class="artist-tag">${escapeHtml(artist.genre.split('/')[0].trim())}${artist.verified === false ? ' · unverified' : ''}</div>
    <div class="artist-moods">${moodLabels}</div>
  `;

  return card;
}

function toggleSelectMode() {
  if (activeView !== 'artists') navigateView('artists');
  selectMode = !selectMode;
  if (!selectMode) selectedArtistSet.clear();
  const toggle = document.getElementById('selectModeToggle');
  if (toggle) toggle.classList.toggle('active', selectMode);
  renderGrid();
  updateSelectBar();
}

function toggleArtistSelect(id, card) {
  if (selectedArtistSet.has(id)) {
    selectedArtistSet.delete(id);
    card.classList.remove('selected-card');
  } else {
    selectedArtistSet.add(id);
    card.classList.add('selected-card');
  }
  updateSelectBar();
}

function updateSelectBar() {
  const bar = document.getElementById('selectBar');
  const countEl = document.getElementById('selectCount');
  if (!bar) return;
  const count = selectedArtistSet.size;
  if (countEl) countEl.textContent = count;
  bar.classList.toggle('visible', count > 0);
}

function clearSelection() {
  selectedArtistSet.clear();
  document.querySelectorAll('.artist-card.selected-card').forEach(c => c.classList.remove('selected-card'));
  updateSelectBar();
}

function selectionToPlaylist() {
  if (!selectedArtistSet.size) return;
  openPlaylistModal([...selectedArtistSet]);
}

function selectionToChat() {
  if (!selectedArtistSet.size) return;
  const names = [...selectedArtistSet].map(id => ARTISTS.find(a => a.id === id)?.name).filter(Boolean);
  toggleChat(true);
  document.getElementById('chatInput').value = `i want to hear from these artists specifically: ${names.join(', ')}. based on their sound and what they share, what should i put on first?`;
  sendChat();
}

function setFilter(filter, btn) {
  const enteringArtists = activeView !== 'artists';
  activeView = 'artists';
  currentFilter = filter;
  updateViewNavigation();
  if (enteringArtists && window.location.hash !== '#artists') history.pushState({ view: 'artists', filter }, '', '#artists');
  renderGrid();
  // On mobile, close sidebar after selection
  if (window.innerWidth <= 768) closeSidebar();
}

