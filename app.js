(() => {
  'use strict';

  const DB_NAME = 'sound-pad-db';
  const DB_VERSION = 1;
  const STORE = 'pads';
  const PRESETS = ['#6C8CFF', '#7C5CFF', '#FF6B8A', '#FF9F43', '#F9D65C', '#43D17A', '#2EC4B6', '#E8ECF4'];

  const grid = document.getElementById('grid');
  const empty = document.getElementById('empty');
  const addBtn = document.getElementById('add-btn');
  const emptyAdd = document.getElementById('empty-add');
  const editor = document.getElementById('editor');
  const form = document.getElementById('editor-form');
  const editorTitle = document.getElementById('editor-title');
  const closeEditor = document.getElementById('close-editor');
  const cancelBtn = document.getElementById('cancel-btn');
  const saveBtn = document.getElementById('save-btn');
  const deleteBtn = document.getElementById('delete-btn');
  const nameInput = document.getElementById('name-input');
  const colorInput = document.getElementById('color-input');
  const presetsEl = document.getElementById('color-presets');
  const audioInput = document.getElementById('audio-input');
  const pickAudio = document.getElementById('pick-audio');
  const clearAudio = document.getElementById('clear-audio');
  const audioLabel = document.getElementById('audio-label');
  const audioName = document.getElementById('audio-name');
  const volumeInput = document.getElementById('volume-input');
  const volumeValue = document.getElementById('volume-value');
  const template = document.getElementById('pad-template');

  let pads = [];
  let editingId = null;
  let draftAudio = null; // { blob, name } | { removed: true } | null
  let activeAudio = null;
  let activePadId = null;

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_\-]/g, '\\$&');
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbGetAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(pad) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(pad);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbDelete(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function renderPresets() {
    presetsEl.innerHTML = '';
    for (const color of PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset';
      btn.style.background = color;
      btn.dataset.color = color;
      btn.setAttribute('aria-label', `Color ${color}`);
      btn.setAttribute('aria-pressed', String(color.toLowerCase() === colorInput.value.toLowerCase()));
      btn.addEventListener('click', () => {
        colorInput.value = color;
        syncPresets();
      });
      presetsEl.appendChild(btn);
    }
  }

  function syncPresets() {
    const current = colorInput.value.toLowerCase();
    presetsEl.querySelectorAll('.preset').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.color.toLowerCase() === current));
    });
  }

  function getPad(id) {
    return pads.find((p) => p.id === id);
  }

  function padHasAudio(pad) {
    return !!(pad && pad.audioBlob);
  }

  function getPadVolume(pad) {
    const v = Number(pad && pad.volume);
    if (!Number.isFinite(v)) return 1;
    return Math.min(1, Math.max(0, v));
  }

  function render() {
    grid.innerHTML = '';
    empty.classList.toggle('hidden', pads.length > 0);
    for (const pad of pads) {
      const frag = template.content.cloneNode(true);
      const wrap = frag.querySelector('.pad-wrap');
      const btn = frag.querySelector('.pad');
      const label = frag.querySelector('.pad-label');
      const status = frag.querySelector('.pad-status');
      const edit = frag.querySelector('.pad-edit');

      wrap.dataset.id = pad.id;
      btn.style.setProperty('--pad-color', pad.color || '#6C8CFF');
      label.textContent = pad.name || 'Sin nombre';
      status.textContent = padHasAudio(pad) ? 'Listo' : 'Sin audio';
      edit.setAttribute('aria-label', `Editar ${pad.name || 'botón'}`);

      btn.addEventListener('click', () => playPad(pad.id));
      edit.addEventListener('click', (e) => {
        e.stopPropagation();
        openEditor(pad.id);
      });

      grid.appendChild(frag);
    }
  }

  function stopActiveAudio() {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio = null;
    }
    if (activePadId) {
      const old = grid.querySelector('.pad-wrap[data-id="' + cssEscape(activePadId) + '"] .pad');
      if (old) old.classList.remove('playing');
      activePadId = null;
    }
  }

  function playPad(id) {
    const pad = getPad(id);
    if (!pad) return;
    const btn = grid.querySelector('.pad-wrap[data-id="' + cssEscape(id) + '"] .pad');
    const status = grid.querySelector('.pad-wrap[data-id="' + cssEscape(id) + '"] .pad-status');

    if (activePadId === id && activeAudio) {
      stopActiveAudio();
      if (status) status.textContent = padHasAudio(pad) ? 'Listo' : 'Sin audio';
      return;
    }

    stopActiveAudio();

    if (!padHasAudio(pad)) {
      if (status) {
        status.textContent = 'Añade un audio';
        setTimeout(() => { if (getPad(id)) status.textContent = 'Sin audio'; }, 1400);
      }
      return;
    }

    const url = URL.createObjectURL(pad.audioBlob);
    const audio = new Audio(url);
    audio.volume = getPadVolume(pad);
    activeAudio = audio;
    activePadId = id;
    if (btn) btn.classList.add('playing');
    if (status) status.textContent = 'Reproduciendo';

    const cleanup = () => {
      URL.revokeObjectURL(url);
      if (activeAudio === audio) {
        activeAudio = null;
        activePadId = null;
      }
      if (btn) btn.classList.remove('playing');
      if (status && getPad(id)) status.textContent = 'Listo';
    };

    audio.addEventListener('ended', cleanup);
    audio.addEventListener('error', () => {
      cleanup();
      if (status && getPad(id)) status.textContent = 'Error de audio';
    });

    audio.play().catch(() => {
      cleanup();
      if (status && getPad(id)) status.textContent = 'No se pudo reproducir';
    });
  }

  function updateVolumeUI(value) {
    const pct = Math.round(Math.min(1, Math.max(0, Number(value))) * 100);
    volumeInput.value = String(pct);
    volumeValue.textContent = `${pct}%`;
  }

  function openEditor(id) {
    editingId = id || null;
    draftAudio = null;
    const pad = id ? getPad(id) : null;

    editorTitle.textContent = pad ? 'Editar botón' : 'Nuevo botón';
    nameInput.value = pad ? pad.name : '';
    colorInput.value = pad && pad.color ? pad.color : '#6C8CFF';
    syncPresets();
    updateVolumeUI(pad ? getPadVolume(pad) : 1);

    deleteBtn.classList.toggle('hidden', !pad);
    updateAudioUI(pad);

    openEditorDialog();
    setTimeout(() => nameInput.focus({ preventScroll: true }), 50);
  }

  function updateAudioUI(pad) {
    const current = pad || (editingId ? getPad(editingId) : null);
    let name = '';
    let hasAudio = false;

    if (draftAudio && draftAudio.removed) {
      hasAudio = false;
    } else if (draftAudio && draftAudio.blob) {
      hasAudio = true;
      name = draftAudio.name || 'Audio seleccionado';
    } else if (current && current.audioBlob) {
      hasAudio = true;
      name = current.audioName || 'Audio guardado';
    }

    audioLabel.textContent = hasAudio ? 'Cambiar audio' : 'Subir audio';
    audioName.textContent = hasAudio ? name : 'Sin audio asignado.';
    clearAudio.classList.toggle('hidden', !hasAudio);
  }

  function openEditorDialog() {
    editor.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeEditorDialog() {
    editor.classList.add('hidden');
    document.body.style.overflow = '';
  }

  audioInput.addEventListener('change', () => {
    const file = audioInput.files && audioInput.files[0];
    if (!file) return;
    draftAudio = { blob: file, name: file.name };
    updateAudioUI();
    audioInput.value = '';
  });

  pickAudio.addEventListener('click', () => audioInput.click());
  clearAudio.addEventListener('click', () => {
    draftAudio = { removed: true };
    updateAudioUI();
  });

  colorInput.addEventListener('input', syncPresets);
  volumeInput.addEventListener('input', () => updateVolumeUI(Number(volumeInput.value) / 100));
  addBtn.addEventListener('click', () => openEditor(null));
  emptyAdd.addEventListener('click', () => openEditor(null));
  closeEditor.addEventListener('click', closeEditorDialog);
  cancelBtn.addEventListener('click', closeEditorDialog);
  editor.addEventListener('click', (e) => {
    if (e.target === editor) closeEditorDialog();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !editor.classList.contains('hidden')) closeEditorDialog();
  });

  deleteBtn.addEventListener('click', async () => {
    if (!editingId) return;
    const pad = getPad(editingId);
    const name = pad ? pad.name : 'este botón';
    if (!confirm(`¿Eliminar "${name}"?`)) return;
    if (activePadId === editingId) stopActiveAudio();
    await dbDelete(editingId);
    pads = pads.filter((p) => p.id !== editingId);
    closeEditorDialog();
    render();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    saveBtn.disabled = true;
    try {
      const existing = editingId ? getPad(editingId) : null;
      const pad = existing ? { ...existing } : { id: uid(), createdAt: Date.now() };
      pad.name = nameInput.value.trim() || 'Sonido';
      pad.color = colorInput.value || '#6C8CFF';
      pad.volume = Math.min(1, Math.max(0, Number(volumeInput.value) / 100));
      pad.updatedAt = Date.now();

      if (draftAudio && draftAudio.removed) {
        delete pad.audioBlob;
        delete pad.audioName;
        delete pad.audioType;
      } else if (draftAudio && draftAudio.blob) {
        pad.audioBlob = draftAudio.blob;
        pad.audioName = draftAudio.name;
        pad.audioType = draftAudio.blob.type || '';
      }

      await dbPut(pad);
      const idx = pads.findIndex((p) => p.id === pad.id);
      if (idx >= 0) pads[idx] = pad;
      else pads.push(pad);
      pads.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      closeEditorDialog();
      render();
    } finally {
      saveBtn.disabled = false;
    }
  });

  function setupStaticAssets() {
    if (typeof APP_ICONS === 'undefined') return;
    const icon = document.getElementById('app-icon');
    const apple = document.getElementById('app-apple-icon');
    const manifest = document.getElementById('app-manifest');
    if (icon) icon.href = APP_ICONS.icon192;
    if (apple) apple.href = APP_ICONS.icon192;
    if (manifest && window.location.protocol !== 'file:') {
      const manifestObj = {
        name: 'Sound Pad',
        short_name: 'Sound Pad',
        description: 'Botones personalizables con audio.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#111318',
        theme_color: '#111318',
        orientation: 'portrait',
        icons: [
          { src: APP_ICONS.icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: APP_ICONS.icon512, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      };
      manifest.href = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifestObj));
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (window.location.protocol === 'file:') return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service worker no registrado', err);
      });
    });
  }

  async function init() {
    renderPresets();
    setupStaticAssets();
    registerServiceWorker();
    try {
      pads = await dbGetAll();
      pads.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    } catch (err) {
      console.error('No se pudo cargar la base de datos', err);
      pads = [];
    }
    render();
  }

  init();
})();
