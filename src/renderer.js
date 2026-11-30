
const $ = selector => document.querySelector(selector);

const accountList = $('#account-list');
const folderList = $('#folder-list');
const dialog = $('#add-dialog');
const loadingIndicator = $('#loading-indicator');
const welcome = $('#welcome');
const errorToast = $('#error-toast');

const SERVICE_META = {
  snapchat: {
    name: 'Snapchat',
    icon: '../assets/icons/snapchat.svg'
  },
  tiktok: {
    name: 'TikTok',
    icon: '../assets/icons/tiktok.svg'
  },
  instagram: {
    name: 'Instagram',
    icon: '../assets/icons/instagram.svg'
  },
  discord: {
    name: 'Discord',
    icon: '../assets/icons/discord.svg'
  }
};

const FOLDERS = {
  perso: 'Perso',
  work: 'Work'
};

let state = {
  profiles: [],
  activeProfileId: null,
  services: {}
};

let selectedFolder = 'perso';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function getActiveProfile() {
  return state.profiles.find(
    profile => profile.id === state.activeProfileId
  );
}

function getFolderProfiles(folder) {
  return state.profiles.filter(
    profile => (profile.folder || 'perso') === folder
  );
}

function hasActiveProfileInSelectedFolder() {
  const active = getActiveProfile();

  return Boolean(
    active && (active.folder || 'perso') === selectedFolder
  );
}

function updateWelcome() {
  welcome.style.display = hasActiveProfileInSelectedFolder()
    ? 'none'
    : 'flex';
}

function updateSelectedServiceIcon() {
  const service = $('#service-select').value;
  const meta = SERVICE_META[service];
  const icon = $('#selected-service-icon');

  if (!meta || !icon) return;

  icon.src = meta.icon;
  icon.alt = `${meta.name} logo`;
  icon.className = `service-preview-icon service-icon-${service}`;
}

function render() {
  const persoProfiles = getFolderProfiles('perso');
  const workProfiles = getFolderProfiles('work');

  $('#perso-count').textContent = persoProfiles.length;
  $('#work-count').textContent = workProfiles.length;

  folderList.querySelectorAll('[data-folder]').forEach(button => {
    const folder = button.dataset.folder;

    button.classList.toggle(
      'active',
      folder === selectedFolder
    );
  });

  const visibleProfiles = getFolderProfiles(selectedFolder);

  accountList.innerHTML = visibleProfiles.length
    ? visibleProfiles.map(profile => {
        const meta = SERVICE_META[profile.service];

        if (!meta) return '';

        return `
          <button
            class="account-item ${profile.id === state.activeProfileId ? 'active' : ''}"
            data-account="${escapeHtml(profile.id)}"
          >
            <span class="account-service-icon account-icon-${escapeHtml(profile.service)}">
              <img
                src="${meta.icon}"
                alt="${meta.name}"
                draggable="false"
              >
            </span>

            <span class="account-label">
              ${escapeHtml(profile.label)}
            </span>
          </button>
        `;
      }).join('')
    : `
      <div class="empty-folder">
        <span class="empty-folder-icon">▱</span>
        <span>No accounts yet</span>
        <small>Add an account to this space.</small>
      </div>
    `;

  updateWelcome();
}

async function refreshState() {
  state = await window.socialSwitch.listProfiles();

  state.profiles = state.profiles.map(profile => ({
    ...profile,
    folder: profile.folder === 'work' ? 'work' : 'perso'
  }));

  render();
  scheduleLayout();
}

// Change the selected folder.
folderList.addEventListener('click', async event => {
  const button = event.target.closest('[data-folder]');
  if (!button) return;

  selectedFolder = button.dataset.folder;

  render();

  try {
    await window.socialSwitch.setSocialViewVisible(
      hasActiveProfileInSelectedFolder()
    );
  } catch (error) {
    showError(error.message);
  }
});

// Switch between accounts.
accountList.addEventListener('click', async event => {
  const button = event.target.closest('[data-account]');
  if (!button) return;

  errorToast.classList.remove('visible');

  try {
    await window.socialSwitch.switchProfile(button.dataset.account);

    state.activeProfileId = button.dataset.account;

    render();
    scheduleLayout();
  } catch (error) {
    showError(error.message);
  }
});

// Update the preview when changing platform.
$('#service-select').addEventListener('change', updateSelectedServiceIcon);

// Open the add-account dialog.
$('#add-account').addEventListener('click', async () => {
  $('#account-name').value = '';

  $('#destination-folder-name').textContent =
    FOLDERS[selectedFolder];

  updateSelectedServiceIcon();

  try {
    await window.socialSwitch.setSocialViewVisible(false);

    dialog.showModal();
    $('#account-name').focus();
  } catch (error) {
    showError(error.message);
  }
});

// Close the dialog.
$('#cancel-add').addEventListener('click', () => {
  dialog.close();
});

$('#close-dialog').addEventListener('click', () => {
  dialog.close();
});

// Restore the correct browser view when the dialog closes.
dialog.addEventListener('close', () => {
  window.socialSwitch.setSocialViewVisible(
    hasActiveProfileInSelectedFolder()
  ).catch(error => showError(error.message));
});

// Create a new account in the selected folder.
$('#add-form').addEventListener('submit', async event => {
  event.preventDefault();

  const service = $('#service-select').value;
  const label = $('#account-name').value.trim();

  if (!label) {
    $('#account-name').focus();
    return;
  }

  const createButton = $('#create-account');

  createButton.disabled = true;
  createButton.textContent = 'Creating…';

  try {
    const profile = await window.socialSwitch.addProfile(
      service,
      label,
      selectedFolder
    );

    await refreshState();

    await window.socialSwitch.switchProfile(profile.id);

    state.activeProfileId = profile.id;

    render();
    scheduleLayout();

    // Keep the browser view hidden until the dialog closes.
    await window.socialSwitch.setSocialViewVisible(false);

    dialog.close();
  } catch (error) {
    showError(error.message);
  } finally {
    createButton.disabled = false;
    createButton.textContent = 'Create account';
  }
});

// Right-click an account to remove it.
accountList.addEventListener('contextmenu', async event => {
  const button = event.target.closest('[data-account]');
  if (!button) return;

  event.preventDefault();

  const profile = state.profiles.find(
    item => item.id === button.dataset.account
  );

  if (!profile) return;

  const confirmed = confirm(
    `Remove "${profile.label}"?\n\nThis also deletes its locally stored cookies and session data.`
  );

  if (!confirmed) return;

  try {
    await window.socialSwitch.removeProfile(profile.id);
    await refreshState();
  } catch (error) {
    showError(error.message);
  }
});

// Update the Electron browser view bounds.
function scheduleLayout() {
  requestAnimationFrame(() => {
    const slot = $('#webview-slot');
    if (!slot) return;

    const rect = slot.getBoundingClientRect();

    window.socialSwitch.setLayout({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height
    });
  });
}

// Display an error message.
function showError(message) {
  errorToast.textContent = message;
  errorToast.classList.add('visible');

  setTimeout(() => {
    errorToast.classList.remove('visible');
  }, 6500);
}

// Listen for application state updates.
window.socialSwitch.onState(nextState => {
  state = nextState;

  state.profiles = state.profiles.map(profile => ({
    ...profile,
    folder: profile.folder === 'work' ? 'work' : 'perso'
  }));

  render();
  scheduleLayout();
});

window.socialSwitch.onRequestLayout(scheduleLayout);

window.socialSwitch.onLoading(loading => {
  loadingIndicator.classList.toggle('visible', loading);
});

window.socialSwitch.onError(error => {
  showError(
    `Page could not load (${error.code}): ${error.description}`
  );
});

// Keep the browser view correctly positioned.
new ResizeObserver(scheduleLayout).observe($('#webview-slot'));

window.addEventListener('resize', scheduleLayout);

// Initial application load.
updateSelectedServiceIcon();

refreshState().catch(error => showError(error.message));
