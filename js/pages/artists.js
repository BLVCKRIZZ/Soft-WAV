function renderArtistsView(container) {
  container.innerHTML = `
    <header class="page-header">
      <div class="page-eyebrow">Artists</div>
      <h1 class="page-title">Artist catalog</h1>
      <label class="sr-only" for="artistCatalogSearch">Search artists</label>
      <input class="catalog-search" id="artistCatalogSearch" type="search" value="${escapeHtml(artistSearchQuery)}" placeholder="Search artists, sounds, or moods" oninput="setArtistSearch(this.value)">
    </header>
    <div id="artistSections"></div>`;
  renderGrid();
}

function setArtistSearch(query) {
  artistSearchQuery = query;
  renderGrid();
}

