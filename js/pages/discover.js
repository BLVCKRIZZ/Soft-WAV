function renderDiscoverView(container) {
  const moods = getDailyMoodSuggestions(8);
  const moodTones = ['amber', 'violet', 'blue', 'rose', 'teal', 'coral', 'gold', 'indigo'];
  container.innerHTML = `
    <header class="page-header">
      <div class="page-eyebrow">Discover</div>
      <h1 class="page-title">What do you want to hear?</h1>
      <p class="page-copy">Start with a feeling, a place, or a passing thought. Find the sound that belongs to it.</p>
    </header>
    <section class="discover-composer" aria-label="Create a playlist from a mood">
      <div class="discover-prompt">
        <div class="discover-prompt-heading">
          <span>Set the tone</span>
          <span>Describe a moment</span>
        </div>
        <label class="sr-only" for="discoverMoodInput">Describe what you want to hear</label>
        <textarea id="discoverMoodInput" placeholder="It’s late, the city is quiet, and I need something tender but not too sad…"></textarea>
        <div class="discover-prompt-actions">
          <span class="discover-prompt-hint">A mood, a place, a feeling</span>
          <button class="btn btn-gold" onclick="openPlaylistFromPrompt()">Create playlist</button>
        </div>
      </div>
      <div class="discover-composer-art" aria-hidden="true">
        <div class="discover-composer-disc"></div>
        <div class="discover-composer-wave">
          <span></span><span></span><span></span><span></span><span></span>
          <span></span><span></span><span></span><span></span><span></span>
          <span></span><span></span><span></span>
        </div>
        <span class="discover-composer-caption">A new sound, your way</span>
      </div>
    </section>
    <section class="page-section discover-moods-section">
      <div class="page-section-heading">
        <div>
          <div class="page-section-label">Choose a direction</div>
          <h2 class="page-section-title">Today's mood picks</h2>
        </div>
        <span class="discover-mood-count">${String(moods.length).padStart(2, '0')} ways to begin</span>
      </div>
      <div class="home-mood-grid discover-mood-grid">
        ${moods.map((mood, index) => `
          <button
            class="home-mood-button discover-mood-card"
            type="button"
            data-tone="${moodTones[index % moodTones.length]}"
            data-mood-name="${escapeHtml(mood.name)}"
            aria-label="Create a playlist for ${escapeHtml(mood.name)}. ${escapeHtml(mood.description)}"
          >
            <span class="discover-mood-record" aria-hidden="true"><span></span></span>
            <span class="discover-mood-index">MOOD / 0${index + 1}</span>
            <span class="home-mood-copy">
              <span class="home-mood-title">${escapeHtml(mood.name)}</span>
              <span class="home-mood-description">${escapeHtml(mood.description)}</span>
            </span>
            <span class="discover-mood-action">Build this feeling <span aria-hidden="true">↗</span></span>
          </button>
        `).join('')}
      </div>
    </section>`;
  container.querySelectorAll('.home-mood-button[data-mood-name]').forEach((button) => {
    button.addEventListener('click', () => startPlaylistForMood(button.dataset.moodName));
  });
}

function openPlaylistFromPrompt() {
  const prompt = document.getElementById('discoverMoodInput')?.value.trim();
  if (!prompt) {
    document.getElementById('discoverMoodInput')?.focus();
    return;
  }
  openPlaylistModal();
  resetQuickPlaylistOptions();
  const customMood = document.getElementById('customMood');
  customMood.value = prompt;
  onCustomMoodInput();
  generatePlaylist();
}

function resetQuickPlaylistOptions() {
  selectedMoods = [];
  selectedMood = '';
  document.querySelectorAll('.mood-preset-btn').forEach((button) => {
    button.classList.remove('selected');
    button.setAttribute('aria-pressed', 'false');
  });
  selectedLength = 10;
  document.querySelectorAll('.length-btn').forEach((button) => {
    const selected = Number.parseInt(button.textContent, 10) === selectedLength;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.getElementById('customLengthInput').value = '';
  document.getElementById('playlistEnergy').value = 'balanced';
  document.getElementById('stayCloseToMood').checked = true;
  ['ctxReferenceArtists', 'ctxAvoidArtists', 'ctxPlace', 'ctxColor', 'ctxExperience'].forEach((id) => {
    document.getElementById(id).value = '';
  });
  updatePlaylistSetupSummary();
}

function startPlaylistForMood(mood, quick = true) {
  openPlaylistModal();
  if (quick) resetQuickPlaylistOptions();
  const preset = [...document.querySelectorAll('.mood-preset-btn')].find(button => button.textContent.trim() === mood);
  if (!preset) return;
  selectPreset(preset, mood);
  if (quick) generatePlaylist();
}

