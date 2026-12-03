function renderDiscoverView(container) {
  const moods = getDailyMoodSuggestions(8);
  container.innerHTML = `
    <header class="page-header">
      <div class="page-eyebrow">Discover</div>
      <h1 class="page-title">What do you want to hear?</h1>
    </header>
    <section class="page-section">
      <label class="sr-only" for="discoverMoodInput">Describe what you want to hear</label>
      <div class="discover-prompt">
        <textarea id="discoverMoodInput" placeholder="It’s late, the city is quiet, and I need something tender but not too sad…"></textarea>
        <div class="discover-prompt-actions"><button class="btn btn-gold" onclick="openPlaylistFromPrompt()">Create playlist</button></div>
      </div>
    </section>
    <section class="page-section">
      <div class="page-section-heading"><h2 class="page-section-title">Today's mood picks</h2></div>
      <div class="home-mood-grid">
        ${moods.map((mood, index) => `<button class="home-mood-button" type="button" data-mood-name="${escapeHtml(mood.name)}"><span>${escapeHtml(mood.name)}</span><span>0${index + 1}</span></button>`).join('')}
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

