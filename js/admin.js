/* ==========================================================================
   FLEGREA FOOD LOVERS (FFL) — Logica Pannello Direttivo (Workspace)
   ========================================================================== */

import {
  auth,
  db,
  isFirebaseConfigured,
} from './firebase-config.js';
import {
  applySiteAssets,
  formatItalianDate,
  normalizeImageUrl,
  attachImageFallback,
  DEFAULT_PARKINGS,
  escapeHtml,
  safeUrl,
  isEventPast,
  isNoticeExpired,
} from './utils.js';

const PUBLIC_EVENTS_URL = new URL('./eventi.html', window.location.href).href;
const PUBLIC_GALLERY_URL = new URL('./galleria.html', window.location.href).href;
const PUBLIC_AVVISI_URL = new URL('./avvisi.html', window.location.href).href;

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';

import {
  collection,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  doc,
  query,
  where,
  orderBy,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

let cachedEvents = [];
let cachedNotices = [];
let cachedSubscribers = [];

let currentEventFilter = 'all';
let currentEventSearch = '';
let currentGalleryFilter = 'all';
let currentSubSearch = '';

document.addEventListener('DOMContentLoaded', () => {
  applySiteAssets();
  initNavigation();

  if (!isFirebaseConfigured()) {
    showFeedback(
      document.getElementById('loginFeedback'),
      'Firebase non ancora configurato: inserisci le chiavi del progetto in js/firebase-config.js.',
      'error'
    );
    return;
  }

  initAuthFlow();
  initDatabaseBackup();
  initAiAssistant();
  initEventForm();
  initEventsFilters();
  initGalleryFilters();
  initNoticeForm();
  initManualSubscriberForm();
  initSubscriberExports();
  initNewsletterSend();
});

/* ==========================================================================
   MODALE DI CONFERMA AZIONI IRREVERSIBILI
   ========================================================================== */
function askDestructiveConfirmation({
  title = 'Conferma azione irreversibile',
  message = 'Questa operazione non può essere annullata.',
  confirmLabel = 'Elimina definitivamente',
  requireKeyword = null,
} = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmModalTitle');
    const msgEl = document.getElementById('confirmModalMessage');
    const keywordWrap = document.getElementById('confirmKeywordWrap');
    const keywordLabel = document.getElementById('confirmKeywordLabel');
    const keywordInput = document.getElementById('confirmKeywordInput');
    const cancelBtn = document.getElementById('confirmModalCancelBtn');
    const okBtn = document.getElementById('confirmModalOkBtn');

    if (!modal || !okBtn || !cancelBtn) {
      resolve(window.confirm(`${title}\n\n${message}`));
      return;
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    okBtn.textContent = confirmLabel;
    keywordInput.value = '';

    if (requireKeyword) {
      keywordWrap.hidden = false;
      keywordLabel.innerHTML = `Digita <strong>${escapeHtml(requireKeyword)}</strong> per sbloccare il pulsante:`;
      keywordInput.placeholder = requireKeyword;
      okBtn.disabled = true;
    } else {
      keywordWrap.hidden = true;
      okBtn.disabled = false;
    }

    const onInput = () => {
      if (!requireKeyword) return;
      okBtn.disabled = keywordInput.value.trim().toUpperCase() !== requireKeyword.toUpperCase();
    };

    const cleanup = (result) => {
      modal.hidden = true;
      keywordInput.removeEventListener('input', onInput);
      cancelBtn.removeEventListener('click', onCancel);
      okBtn.removeEventListener('click', onConfirm);
      modal.removeEventListener('click', onBackdropClick);
      document.removeEventListener('keydown', onKeydown);
      resolve(result);
    };

    const onCancel = () => cleanup(false);
    const onConfirm = () => {
      if (okBtn.disabled) return;
      cleanup(true);
    };
    const onBackdropClick = (e) => {
      if (e.target === modal) cleanup(false);
    };
    const onKeydown = (e) => {
      if (e.key === 'Escape') cleanup(false);
      if (e.key === 'Enter' && !okBtn.disabled) {
        e.preventDefault();
        cleanup(true);
      }
    };

    keywordInput.addEventListener('input', onInput);
    cancelBtn.addEventListener('click', onCancel);
    okBtn.addEventListener('click', onConfirm);
    modal.addEventListener('click', onBackdropClick);
    document.addEventListener('keydown', onKeydown);

    modal.hidden = false;
    if (requireKeyword) {
      setTimeout(() => keywordInput.focus(), 40);
    } else {
      setTimeout(() => cancelBtn.focus(), 40);
    }
  });
}

/* ==========================================================================
   BACKUP COMPLETO DEL DATABASE (.JSON)
   ========================================================================== */
function initDatabaseBackup() {
  const backupBtn = document.getElementById('downloadBackupBtn');
  if (!backupBtn) return;

  backupBtn.addEventListener('click', async () => {
    const labelEl = backupBtn.querySelector('span') || backupBtn;
    const originalText = labelEl.textContent;
    backupBtn.disabled = true;
    labelEl.textContent = 'Esportazione in corso...';

    try {
      const [eventsSnap, noticesSnap, subscribersSnap] = await Promise.all([
        getDocs(collection(db, 'events')),
        getDocs(collection(db, 'notices')),
        getDocs(collection(db, 'subscribers')),
      ]);

      const serializeDoc = (docSnap) => {
        const raw = docSnap.data();
        const clean = {};
        for (const [k, v] of Object.entries(raw)) {
          if (v && typeof v.toDate === 'function') {
            clean[k] = v.toDate().toISOString();
          } else {
            clean[k] = v;
          }
        }
        return { id: docSnap.id, ...clean };
      };

      const backupPayload = {
        association: 'Flegrea Food Lovers (FFL)',
        exportedAt: new Date().toISOString(),
        exportedBy: auth.currentUser ? auth.currentUser.email : 'direttivo',
        counts: {
          events: eventsSnap.size,
          notices: noticesSnap.size,
          subscribers: subscribersSnap.size,
        },
        collections: {
          events: eventsSnap.docs.map(serializeDoc),
          notices: noticesSnap.docs.map(serializeDoc),
          subscribers: subscribersSnap.docs.map(serializeDoc),
        },
      };

      const today = new Date().toISOString().slice(0, 10);
      const jsonStr = JSON.stringify(backupPayload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-ffl-database-${today}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Errore durante la creazione del backup: ' + (err.message || 'riprova tra poco.'));
    } finally {
      backupBtn.disabled = false;
      labelEl.textContent = originalText;
    }
  });
}

/* 1. Navigazione Sidebar e Pulsanti Rapidi */
function switchToTab(tabId) {
  const navBtns = document.querySelectorAll('.admin-nav__btn[data-tab]');
  const contents = document.querySelectorAll('.tab-content');

  navBtns.forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  contents.forEach((c) => {
    c.hidden = c.id !== tabId;
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function initNavigation() {
  document.querySelectorAll('.admin-nav__btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchToTab(btn.dataset.tab));
  });

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-goto-tab]');
    if (!trigger) return;
    switchToTab(trigger.dataset.gotoTab);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const trigger = e.target.closest('.kpi-card[data-goto-tab]');
    if (!trigger) return;
    e.preventDefault();
    switchToTab(trigger.dataset.gotoTab);
  });
}

/* 2. Autenticazione Firebase */
function initAuthFlow() {
  const loginSection = document.getElementById('loginSection');
  const dashboardSection = document.getElementById('dashboardSection');
  const logoutBtn = document.getElementById('logoutBtn');
  const userLabel = document.getElementById('adminUserLabel');
  const loginForm = document.getElementById('loginForm');
  const loginFeedback = document.getElementById('loginFeedback');

  onAuthStateChanged(auth, (user) => {
    if (user) {
      loginSection.hidden = true;
      dashboardSection.hidden = false;
      logoutBtn.hidden = false;
      userLabel.textContent = `Connesso come: ${user.email}`;
      loadAllAdminData();
    } else {
      loginSection.hidden = false;
      dashboardSection.hidden = true;
      logoutBtn.hidden = true;
      userLabel.textContent = 'Regia Sito, Eventi e Comunicazioni';
    }
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    try {
      await signInWithEmailAndPassword(auth, email, password);
      loginForm.reset();
    } catch (err) {
      showFeedback(
        loginFeedback,
        'Credenziali non valide o account non autorizzato.',
        'error'
      );
    }
  });

  logoutBtn.addEventListener('click', async () => {
    const ok = await askDestructiveConfirmation({
      title: 'Disconnetti dall’Area Direttivo',
      message: 'Vuoi uscire dalla sessione corrente? Dovrai reinserire email e password al prossimo accesso.',
      confirmLabel: 'Esci ora',
    });
    if (ok) signOut(auth);
  });
}

async function loadAllAdminData() {
  await Promise.all([loadEvents(), loadNotices(), loadSubscribers(), loadAnalytics()]);
  renderOverview();
}

async function loadAnalytics() {
  const monthEl = document.getElementById('kpiVisitorsMonth');
  const metaEl = document.getElementById('kpiVisitorsMeta');
  const pagesEl = document.getElementById('kpiVisitorsTopPages');
  if (!monthEl) return;

  try {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');

    const [totalsSnap, monthSnap, daySnap, pagesSnap] = await Promise.all([
      getDoc(doc(db, 'analytics', 'totals')),
      getDoc(doc(db, 'analytics', `month_${yyyy}-${mm}`)),
      getDoc(doc(db, 'analytics', `day_${yyyy}-${mm}-${dd}`)),
      getDoc(doc(db, 'analytics', 'pages')),
    ]);

    const totalCount = totalsSnap.exists() ? (totalsSnap.data().total || 0) : 0;
    const monthCount = monthSnap.exists() ? (monthSnap.data().count || 0) : 0;
    const dayCount = daySnap.exists() ? (daySnap.data().count || 0) : 0;

    monthEl.textContent = String(monthCount);
    if (metaEl) metaEl.textContent = `Oggi: ${dayCount} • Totale: ${totalCount}`;

    if (pagesEl && pagesSnap.exists()) {
      const entries = Object.entries(pagesSnap.data())
        .filter(([, v]) => typeof v === 'number')
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);
      if (entries.length) {
        pagesEl.textContent = `Top: ${entries.map(([k, v]) => `${k} (${v})`).join(', ')}`;
      }
    }
  } catch (err) {
    console.warn('Errore caricamento analytics:', err);
  }
}

/* 3. Aggiornamento Panoramica & Contatori Sidebar */
function renderOverview() {
  const now = Date.now();
  const upcoming = cachedEvents
    .filter((ev) => !isEventPast(ev, now))
    .sort((a, b) => new Date(a.dateStart).getTime() - new Date(b.dateStart).getTime());

  const galleryAlbums = cachedEvents.filter(
    (ev) => isEventPast(ev, now) && Array.isArray(ev.gallery) && ev.gallery.length > 0
  );
  const totalGalleryPhotos = galleryAlbums.reduce((sum, ev) => sum + ev.gallery.length, 0);

  const activeNotices = cachedNotices.filter((n) => !isNoticeExpired(n, now));
  const urgentNotice = activeNotices.find((n) => n.isUrgent) || null;

  const navEvents = document.getElementById('navCountEvents');
  const navGallery = document.getElementById('navCountGallery');
  const navNotices = document.getElementById('navCountNotices');
  const navSubs = document.getElementById('navCountSubscribers');
  if (navEvents) navEvents.textContent = String(cachedEvents.length);
  if (navGallery) navGallery.textContent = String(galleryAlbums.length);
  if (navNotices) navNotices.textContent = String(activeNotices.length);
  if (navSubs) navSubs.textContent = String(cachedSubscribers.length);

  const kpiUp = document.getElementById('kpiUpcomingEvents');
  const kpiNextName = document.getElementById('kpiNextEventName');
  const kpiGal = document.getElementById('kpiGalleryAlbums');
  const kpiGalPhotos = document.getElementById('kpiGalleryPhotos');
  const kpiNot = document.getElementById('kpiActiveNotices');
  const kpiUrgStatus = document.getElementById('kpiUrgentNoticeStatus');
  const kpiSub = document.getElementById('kpiSubscribers');

  if (kpiUp) kpiUp.textContent = String(upcoming.length);
  if (kpiNextName) {
    kpiNextName.textContent = upcoming.length
      ? `${upcoming[0].title} (${formatItalianDate(upcoming[0].dateStart)})`
      : 'Nessun evento futuro in calendario';
  }

  if (kpiGal) kpiGal.textContent = String(galleryAlbums.length);
  if (kpiGalPhotos) kpiGalPhotos.textContent = `${totalGalleryPhotos} foto pubblicate`;

  if (kpiNot) kpiNot.textContent = String(activeNotices.length);
  if (kpiUrgStatus) {
    kpiUrgStatus.textContent = urgentNotice
      ? `Urgente attivo: "${urgentNotice.title}"`
      : 'Nessun avviso urgente in barra';
  }

  if (kpiSub) kpiSub.textContent = String(cachedSubscribers.length);

  const urgentBox = document.getElementById('overviewUrgentBox');
  if (urgentBox) {
    if (urgentNotice) {
      urgentBox.innerHTML = `
        <strong>Attiva in cima a tutte le pagine: ${escapeHtml(urgentNotice.title)}</strong>
        <span>${escapeHtml(urgentNotice.message)}</span>
      `;
    } else {
      urgentBox.innerHTML = `
        <strong>Barra urgente attualmente nascosta</strong>
        <span>Nessun avviso ha l'opzione "Avviso urgente" attiva al momento.</span>
      `;
    }
  }

  const nextEventBox = document.getElementById('overviewNextEventBox');
  if (nextEventBox) {
    if (upcoming.length > 0) {
      const next = upcoming[0];
      nextEventBox.innerHTML = `
        <strong>${escapeHtml(next.title)}</strong>
        <span>${escapeHtml(formatItalianDate(next.dateStart))} • ${escapeHtml(next.location || 'Monte di Procida')}</span>
      `;
    } else {
      nextEventBox.innerHTML = `
        <strong>Nessun evento futuro programmato</strong>
        <span>Il countdown in homepage mostra "Nuove date in arrivo".</span>
      `;
    }
  }
}

/* 4. Gestione Eventi (Form + Elenco Filtrabile) */
function initEventForm() {
  const form = document.getElementById('eventForm');
  const feedback = document.getElementById('eventFeedback');
  const submitBtn = document.getElementById('eventSubmitBtn');
  const cancelBtn = document.getElementById('cancelEventEditBtn');
  const coverInput = document.getElementById('eventCoverUrl');
  const coverPreview = document.getElementById('coverPreviewImg');
  const parkingsContainer = document.getElementById('eventParkingsCheckboxes');

  if (parkingsContainer) {
    parkingsContainer.innerHTML = '';
    DEFAULT_PARKINGS.forEach((p) => {
      const label = document.createElement('label');
      label.className = 'parking-checkbox-item';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'eventParkings';
      checkbox.value = p.id;

      const textWrap = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = p.name;
      const small = document.createElement('small');
      small.textContent = p.type;
      textWrap.append(strong, small);

      label.append(checkbox, textWrap);
      parkingsContainer.appendChild(label);
    });
  }

  coverInput.addEventListener('input', () => {
    const rawUrl = coverInput.value.trim();
    const norm = normalizeImageUrl(rawUrl);
    if (norm) {
      attachImageFallback(coverPreview, rawUrl);
      coverPreview.src = norm;
      coverPreview.hidden = false;
    } else {
      coverPreview.hidden = true;
      coverPreview.removeAttribute('src');
    }
  });

  // Upload copertina dal dispositivo: usa lo stesso ponte Apps Script
  // già usato per le foto (uploadImageToDrive) e imposta l'URL nel campo.
  const coverUploadBtn = document.getElementById('eventCoverUploadBtn');
  const coverFileInput = document.getElementById('eventCoverFileInput');
  const coverStatus = document.getElementById('eventCoverUploadStatus');
  if (coverUploadBtn && coverFileInput) {
    coverUploadBtn.addEventListener('click', () => coverFileInput.click());
    coverFileInput.addEventListener('change', async () => {
      const file = coverFileInput.files && coverFileInput.files[0];
      if (!file) return;
      coverUploadBtn.disabled = true;
      if (coverStatus) coverStatus.textContent = 'Caricamento su Google Drive...';
      try {
        const url = await uploadImageToDrive(file, document.getElementById('eventTitle')?.value?.trim() || '');
        coverInput.value = url;
        coverInput.dispatchEvent(new Event('input'));
        if (coverStatus) coverStatus.textContent = 'Foto caricata su Google Drive.';
      } catch (err) {
        if (coverStatus) coverStatus.textContent = err.message || 'Errore durante il caricamento.';
      } finally {
        coverUploadBtn.disabled = false;
        coverFileInput.value = '';
      }
    });
  }

  cancelBtn.addEventListener('click', async () => {
    const ok = await askDestructiveConfirmation({
      title: 'Annullare le modifiche?',
      message: 'Le modifiche non salvate apportate a questo evento andranno perse.',
      confirmLabel: 'Scarta modifiche',
    });
    if (ok) resetEventForm();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;

    try {
      const editingId = document.getElementById('editingEventId').value.trim();
      const title = document.getElementById('eventTitle').value.trim();
      const category = document.getElementById('eventCategory').value;
      const location = document.getElementById('eventLocation').value.trim();
      const dateStart = document.getElementById('eventDateStart').value;
      const dateEnd = document.getElementById('eventDateEnd').value;
      const description = document.getElementById('eventDescription').value.trim();
      const story = document.getElementById('eventStory').value.trim();
      const phone = document.getElementById('eventPhone').value.trim();
      const participationInfo = document.getElementById('eventParticipation').value.trim();
      const parkings = Array.from(
        document.querySelectorAll('input[name="eventParkings"]:checked')
      ).map((cb) => cb.value);
      const customParking = document.getElementById('eventCustomParking').value.trim();
      const sourceUrl = document.getElementById('eventSourceUrl').value.trim();

      let mapsUrl = document.getElementById('eventMapsUrl').value.trim();
      if (!mapsUrl) {
        mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(location)}`;
      }

      let coverUrl = document.getElementById('eventCoverUrl').value.trim();
      if (coverUrl) {
        coverUrl = normalizeImageUrl(coverUrl);
      } else {
        coverUrl = 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80';
      }

      const eventData = {
        title,
        category,
        location,
        dateStart,
        dateEnd: dateEnd || '',
        mapsUrl,
        phone: phone || '',
        participationInfo: participationInfo || '',
        parkings,
        customParking,
        coverUrl,
        description,
        story: story || '',
        ...(sourceUrl ? { sourceUrl } : {}),
      };

      const isNewEvent = !editingId;
      const sendEmailChecked = document.getElementById('eventSendEmail')?.checked;
      if (editingId) {
        await updateDoc(doc(db, 'events', editingId), eventData);
        showFeedback(feedback, 'Modifiche all’evento salvate con successo!', 'success');
      } else {
        await addDoc(collection(db, 'events'), {
          ...eventData,
          gallery: [],
          createdAt: serverTimestamp(),
        });
        showFeedback(feedback, 'Evento pubblicato correttamente sul sito!', 'success');
      }

      resetEventForm();
      await loadEvents();
      renderOverview();

      // Email automatica solo per un NUOVO evento, se la casella è spuntata
      if (isNewEvent && sendEmailChecked) {
        try {
          const emailResult = await sendNewsletterEmail({
            subject: `Nuovo evento: ${title}`,
            message: `${title}\n${formatItalianDate(dateStart)} • ${location}\n\n${description}\n\nVedi dettagli e locandina sul sito: https://flegreafoodlovers.github.io/eventi.html`,
          });
          showFeedback(feedback, `Evento pubblicato! Email inviata a ${emailResult.sent || 0} iscritti.`, 'success');
        } catch (emailErr) {
          showFeedback(feedback, 'Evento pubblicato, ma email non inviata: ' + (emailErr.message || ''), 'error');
        }
      }
    } catch (err) {
      showFeedback(feedback, err.message || 'Errore durante il salvataggio.', 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function resetEventForm() {
  const form = document.getElementById('eventForm');
  form.reset();
  document.getElementById('editingEventId').value = '';
  document.getElementById('eventSourceUrl').value = '';
  document.getElementById('eventPhone').value = '';
  document.getElementById('eventParticipation').value = '';
  document.getElementById('eventStory').value = '';
  clearAiMissingHighlights(form);
  document.querySelectorAll('input[name="eventParkings"]').forEach((cb) => {
    cb.checked = false;
  });
  document.getElementById('eventCustomParking').value = '';
  document.getElementById('eventPanelTitle').textContent = 'Pubblica Nuovo Evento';
  document.getElementById('eventSubmitBtn').querySelector('span').textContent = 'Pubblica Evento sul Sito';
  document.getElementById('cancelEventEditBtn').hidden = true;
  const coverPreview = document.getElementById('coverPreviewImg');
  coverPreview.hidden = true;
  coverPreview.removeAttribute('src');
}

function initEventsFilters() {
  const filterBar = document.getElementById('adminEventsFilterBar');
  const searchInput = document.getElementById('adminEventsSearch');

  if (filterBar) {
    filterBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-pill');
      if (!btn) return;
      currentEventFilter = btn.dataset.filter || 'all';
      filterBar.querySelectorAll('.filter-pill').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      renderEventsList();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      currentEventSearch = searchInput.value.trim().toLowerCase();
      renderEventsList();
    });
  }
}

async function loadEvents() {
  const list = document.getElementById('adminEventsList');
  const feedback = document.getElementById('eventFeedback');

  try {
    const q = query(collection(db, 'events'), orderBy('dateStart', 'desc'));
    const snap = await getDocs(q);

    cachedEvents = [];
    snap.forEach((docSnap) => {
      cachedEvents.push({ id: docSnap.id, ...docSnap.data() });
    });

    renderEventsList();
    renderGalleryAlbumsList();
  } catch (err) {
    if (list) list.textContent = 'Impossibile caricare gli eventi al momento.';
    showFeedback(feedback, 'Errore caricamento eventi: ' + (err.message || ''), 'error');
  }
}

function renderEventsList() {
  const list = document.getElementById('adminEventsList');
  const feedback = document.getElementById('eventFeedback');
  if (!list) return;
  list.innerHTML = '';

  const now = Date.now();
  const filtered = cachedEvents.filter((ev) => {
    const past = isEventPast(ev, now);
    if (currentEventFilter === 'upcoming' && past) return false;
    if (currentEventFilter === 'past' && !past) return false;
    if (currentEventSearch) {
      const hay = `${ev.title || ''} ${ev.location || ''}`.toLowerCase();
      if (!hay.includes(currentEventSearch)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    list.textContent = 'Nessun evento trovato per i filtri selezionati.';
    return;
  }

  filtered.forEach((ev) => {
    const id = ev.id;
    const isPast = isEventPast(ev, now);
    const galleryCount = Array.isArray(ev.gallery) ? ev.gallery.length : 0;

    const card = document.createElement('div');
    card.className = 'admin-item-card';

    const head = document.createElement('div');
    head.className = 'admin-item-card__head';

    const title = document.createElement('span');
    title.className = 'admin-item-card__title';
    title.textContent = ev.title;

    const badge = document.createElement('span');
    badge.className = isPast ? 'event-badge event-badge--past' : 'event-badge';
    badge.textContent = isPast ? `Concluso (${galleryCount} foto)` : 'In programma';

    head.append(title, badge);

    const meta = document.createElement('p');
    meta.className = 'admin-item-card__meta';
    meta.textContent = `${formatItalianDate(ev.dateStart)} • ${ev.location}`;

    const actions = document.createElement('div');
    actions.className = 'admin-item-card__actions';

    // 1. Modifica evento
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn--secondary btn--sm';
    editBtn.textContent = 'Modifica';
    editBtn.addEventListener('click', () => {
      document.getElementById('editingEventId').value = id;
      document.getElementById('eventTitle').value = ev.title || '';
      document.getElementById('eventCategory').value = ev.category || 'Degustazione';
      document.getElementById('eventLocation').value = ev.location || '';
      document.getElementById('eventDateStart').value = ev.dateStart || '';
      document.getElementById('eventDateEnd').value = ev.dateEnd || '';
      document.getElementById('eventMapsUrl').value = ev.mapsUrl || '';
      document.getElementById('eventPhone').value = ev.phone || '';
      document.getElementById('eventParticipation').value = ev.participationInfo || '';
      const selectedParkings = Array.isArray(ev.parkings) ? ev.parkings : [];
      document.querySelectorAll('input[name="eventParkings"]').forEach((cb) => {
        cb.checked = selectedParkings.includes(cb.value);
      });
      document.getElementById('eventCustomParking').value = ev.customParking || '';
      document.getElementById('eventCoverUrl').value = ev.coverUrl || '';
      document.getElementById('eventDescription').value = ev.description || '';
      document.getElementById('eventStory').value = ev.story || '';

      const coverPreview = document.getElementById('coverPreviewImg');
      const safeCover = safeUrl(ev.coverUrl);
      if (safeCover) {
        attachImageFallback(coverPreview, safeCover);
        coverPreview.src = normalizeImageUrl(safeCover);
        coverPreview.hidden = false;
      } else {
        coverPreview.hidden = true;
        coverPreview.removeAttribute('src');
      }

      document.getElementById('eventPanelTitle').textContent = 'Modifica Evento';
      document.getElementById('eventSubmitBtn').querySelector('span').textContent = 'Salva Modifiche';
      document.getElementById('cancelEventEditBtn').hidden = false;

      document.getElementById('eventForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // 2. Vai alla gestione album nella scheda Galleria Foto
    const galleryShortcutBtn = document.createElement('button');
    galleryShortcutBtn.type = 'button';
    galleryShortcutBtn.className = 'btn btn--secondary btn--sm';
    galleryShortcutBtn.textContent = galleryCount > 0 ? `Album Foto (${galleryCount})` : 'Aggiungi Foto';
    galleryShortcutBtn.addEventListener('click', () => {
      switchToTab('galleryTab');
      setTimeout(() => {
        const targetCard = document.getElementById(`admin-album-${id}`);
        if (targetCard) {
          targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    });

    // 3. Condividi su WhatsApp
    const waBtn = document.createElement('a');
    let waText = `🍷 *FLEGREA FOOD LOVERS — EVENTO*\n\n*${ev.title}*\n📅 ${formatItalianDate(ev.dateStart)}\n📍 Luogo: ${ev.location}\n🗺️ Mappa: ${ev.mapsUrl || ''}`;
    if (ev.participationInfo && !isPast) {
      waText += `\n🎟️ ${ev.participationInfo}`;
    }
    if (ev.phone && !isPast) {
      waText += `\n📞 Info e prenotazioni: ${ev.phone}`;
    }
    const summaryText = isPast && ev.story ? ev.story : ev.description;
    const targetShareUrl = isPast && galleryCount > 0 ? `${PUBLIC_GALLERY_URL}#album-${id}` : PUBLIC_EVENTS_URL;
    const shareCtaLabel = isPast && galleryCount > 0 ? '📸 Guarda le foto nella Galleria' : '👉 Scopri tutti i dettagli su';
    waText += `\n\n${summaryText}\n\n${shareCtaLabel}: ${targetShareUrl}`;
    waBtn.href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
    waBtn.target = '_blank';
    waBtn.rel = 'noopener noreferrer';
    waBtn.className = 'btn btn--whatsapp btn--sm';
    waBtn.textContent = 'Condividi su WhatsApp';

    // 4. Elimina Evento (con conferma protetta)
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn--danger btn--sm';
    delBtn.textContent = 'Elimina';
    delBtn.addEventListener('click', async () => {
      const photosNote = galleryCount > 0
        ? ` Verrà rimosso anche il relativo album con ${galleryCount} foto dalla Galleria.`
        : '';
      const confirmed = await askDestructiveConfirmation({
        title: `Eliminare "${ev.title}"?`,
        message: `Stai per cancellare definitivamente questo evento dal sito e dal database.${photosNote}`,
        confirmLabel: 'Elimina evento',
        requireKeyword: 'ELIMINA',
      });
      if (!confirmed) return;

      delBtn.disabled = true;
      try {
        await deleteDoc(doc(db, 'events', id));
        await loadEvents();
        renderOverview();
      } catch (err) {
        showFeedback(feedback, 'Errore durante l’eliminazione dell’evento: ' + (err.message || ''), 'error');
        delBtn.disabled = false;
      }
    });

    actions.append(editBtn, galleryShortcutBtn, waBtn, delBtn);
    card.append(head, meta, actions);
    list.appendChild(card);
  });
}

/* 5. Vista Dedicata: Galleria Fotografica */
function initGalleryFilters() {
  const filterBar = document.getElementById('adminGalleryFilterBar');
  if (!filterBar) return;

  filterBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-pill');
    if (!btn) return;
    currentGalleryFilter = btn.dataset.gfilter || 'all';
    filterBar.querySelectorAll('.filter-pill').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    renderGalleryAlbumsList();
  });
}

function renderGalleryAlbumsList() {
  ensureDriveEndpointField();
  const list = document.getElementById('adminGalleryList');
  if (!list) return;
  list.innerHTML = '';

  const now = Date.now();
  const filtered = cachedEvents.filter((ev) => {
    const count = Array.isArray(ev.gallery) ? ev.gallery.length : 0;
    if (currentGalleryFilter === 'with-photos' && count === 0) return false;
    if (currentGalleryFilter === 'empty' && count > 0) return false;
    return true;
  });

  if (filtered.length === 0) {
    list.textContent = 'Nessun album trovato per questo filtro.';
    return;
  }

  filtered.forEach((ev) => {
    const id = ev.id;
    const isPast = isEventPast(ev, now);
    const photos = Array.isArray(ev.gallery) ? ev.gallery : [];

    const card = document.createElement('div');
    card.className = 'admin-item-card';
    card.id = `admin-album-${id}`;

    const head = document.createElement('div');
    head.className = 'admin-item-card__head';

    const title = document.createElement('span');
    title.className = 'admin-item-card__title';
    title.textContent = ev.title;

    const badge = document.createElement('span');
    badge.className = photos.length > 0 && isPast ? 'event-badge' : 'event-badge event-badge--past';
    badge.textContent =
      photos.length > 0
        ? isPast
          ? `Pubblicato in Galleria (${photos.length} foto)`
          : `Pronto (${photos.length} foto — visibile a evento concluso)`
        : 'Nessuna foto caricata';

    head.append(title, badge);

    const meta = document.createElement('p');
    meta.className = 'admin-item-card__meta';
    meta.textContent = `${formatItalianDate(ev.dateStart)} • ${ev.location}`;

    const body = document.createElement('div');
    body.className = 'gallery-adder';

    if (photos.length > 0) {
      const grid = document.createElement('div');
      grid.className = 'admin-gallery-grid';

      photos.forEach((photoUrl) => {
        const item = document.createElement('div');
        item.className = 'admin-gallery-item';

        const thumb = document.createElement('img');
        attachImageFallback(thumb, photoUrl);
        thumb.src = normalizeImageUrl(photoUrl);
        thumb.alt = 'Foto album';
        thumb.loading = 'lazy';
        thumb.className = 'admin-gallery-thumb';

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'btn btn--danger btn--xs';
        removeBtn.textContent = 'Rimuovi';
        removeBtn.addEventListener('click', async () => {
          const confirmed = await askDestructiveConfirmation({
            title: 'Rimuovere foto dall’album?',
            message: `La foto verrà scollegata dall'album "${ev.title}" (il file originale su Google Drive non viene toccato).`,
            confirmLabel: 'Rimuovi foto',
          });
          if (!confirmed) return;

          removeBtn.disabled = true;
          try {
            await updateDoc(doc(db, 'events', id), {
              gallery: arrayRemove(photoUrl),
            });
            await loadEvents();
            renderOverview();
          } catch (err) {
            alert('Errore rimozione: ' + err.message);
            removeBtn.disabled = false;
          }
        });

        item.append(thumb, removeBtn);
        grid.appendChild(item);
      });

      body.appendChild(grid);
    }

    const textarea = document.createElement('textarea');
    textarea.rows = 2;
    textarea.className = 'form-textarea';
    textarea.placeholder = 'Incolla uno o più link di Google Drive (uno per riga) da aggiungere a questo album...';

    const actionsRow = document.createElement('div');
    actionsRow.className = 'form-actions-row';

    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'btn btn--primary btn--sm';
    uploadBtn.textContent = 'Aggiungi foto all’album';

    const statusMsg = document.createElement('span');
    statusMsg.className = 'form-hint';

    // Upload multiplo dal dispositivo: apre la libreria foto / archivio
    // file del telefono o del computer, carica ogni foto su Google Drive
    // tramite Apps Script e la collega all'album. La textarea resta
    // come fallback per i link Drive già esistenti.
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*,image/heic,image/heif';
    fileInput.multiple = true;
    // NON usare hidden / display:none: su iOS Safari il change event
    // di un input nascosto può non scattare dopo la selezione.
    // Lo rendiamo invisibile ma presente nel layout.
    fileInput.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none;';

    const deviceUploadBtn = document.createElement('button');
    deviceUploadBtn.type = 'button';
    deviceUploadBtn.className = 'btn btn--secondary btn--sm';
    deviceUploadBtn.textContent = 'Carica foto dal dispositivo';

    deviceUploadBtn.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', async () => {
      // Feedback immediato, prima di qualsiasi lavoro pesante:
      // se qui non compare nulla, il change event non è scattato.
      const picked = Array.from(fileInput.files || []);
      statusMsg.textContent = picked.length > 0
        ? `Selezionate ${picked.length} foto, avvio caricamento...`
        : 'Nessuna foto selezionata.';
      if (picked.length === 0) return;
      // Lascia il tempo al browser di mostrare il messaggio
      await new Promise((r) => setTimeout(r, 50));
      const files = picked.filter((f) => !f.type || f.type.startsWith('image/') || /heic|heif/i.test(f.name || ''));
      if (files.length === 0) {
        statusMsg.textContent = `Selezionate ${picked.length} foto ma nessuna riconosciuta come immagine (tipo: ${picked.map((f) => f.type || 'sconosciuto').join(', ')}).`;
        fileInput.value = '';
        return;
      }
      // Controllo endpoint PRIMA di comprimere / caricare
      const endpointOk = getDriveEndpointUrl();
      if (!endpointOk) {
        statusMsg.textContent = 'Endpoint Drive non configurato: in Galleria Foto, campo "Endpoint Drive (upload foto)", incolla l’URL /exec dello script Code.gs.';
        fileInput.value = '';
        return;
      }
      deviceUploadBtn.disabled = true;
      uploadBtn.disabled = true;
      try {
        const { uploaded, failed } = await uploadMultipleImagesToDrive(files, (i, total, name) => {
          statusMsg.textContent = `Caricamento su Drive ${i}/${total}: ${name}...`;
        }, ev.title);
        if (uploaded.length > 0) {
          await updateDoc(doc(db, 'events', id), {
            gallery: arrayUnion(...uploaded),
          });
          await loadEvents();
          renderOverview();
        }
        statusMsg.textContent =
          uploaded.length > 0
            ? `Caricate ${uploaded.length}/${files.length} foto su Google Drive.` +
              (failed.length > 0 ? ` ${failed.length} non riuscite: ${failed.join('; ')}` : '')
            : `Nessuna foto caricata. ${failed[0] || 'Verifica l’URL nel campo “Endpoint Drive (upload foto)” in alto nella Galleria.'}`;
        if (failed.length > 0) console.warn('Upload foto non riusciti:', failed);
      } catch (err) {
        statusMsg.textContent = err.message || 'Errore durante il caricamento.';
      } finally {
        deviceUploadBtn.disabled = false;
        uploadBtn.disabled = false;
        fileInput.value = '';
      }
    });

    uploadBtn.addEventListener('click', async () => {
      uploadBtn.disabled = true;
      statusMsg.textContent = 'Salvataggio in corso...';

      try {
        const newUrls = textarea.value
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.length > 0)
          .map((url) => normalizeImageUrl(url));

        if (newUrls.length === 0) {
          statusMsg.textContent = 'Incolla almeno un link valido prima di salvare.';
          uploadBtn.disabled = false;
          return;
        }

        await updateDoc(doc(db, 'events', id), {
          gallery: arrayUnion(...newUrls),
        });

        textarea.value = '';
        await loadEvents();
        renderOverview();
      } catch (err) {
        statusMsg.textContent = err.message || 'Errore durante il salvataggio.';
        uploadBtn.disabled = false;
      }
    });

    actionsRow.append(uploadBtn, deviceUploadBtn, fileInput);

    const deviceHint = document.createElement('p');
    deviceHint.className = 'form-hint';
    deviceHint.textContent = 'Dal dispositivo puoi selezionare più foto insieme: vengono compresse e caricate automaticamente sul tuo Google Drive, nella cartella con il nome di questo evento, poi collegate a questo album.';

    if (isPast && photos.length > 0) {
      const openPublicBtn = document.createElement('a');
      openPublicBtn.href = `galleria.html#album-${id}`;
      openPublicBtn.target = '_blank';
      openPublicBtn.rel = 'noopener noreferrer';
      openPublicBtn.className = 'btn btn--secondary btn--sm';
      openPublicBtn.textContent = 'Apri album sul sito';
      actionsRow.appendChild(openPublicBtn);
    }

    actionsRow.appendChild(statusMsg);
    body.append(textarea, actionsRow, deviceHint);
    card.append(head, meta, body);
    list.appendChild(card);
  });
}

/* 6. Gestione Avvisi */
function initNoticeForm() {
  const form = document.getElementById('noticeForm');
  const feedback = document.getElementById('noticeFeedback');
  const submitBtn = document.getElementById('noticeSubmitBtn');
  const cancelBtn = document.getElementById('cancelNoticeEditBtn');

  cancelBtn.addEventListener('click', async () => {
    const ok = await askDestructiveConfirmation({
      title: 'Annullare le modifiche?',
      message: 'Le modifiche non salvate apportate a questo avviso andranno perse.',
      confirmLabel: 'Scarta modifiche',
    });
    if (ok) resetNoticeForm();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;

    try {
      const editingNoticeId = document.getElementById('editingNoticeId').value.trim();
      const title = document.getElementById('noticeTitle').value.trim();
      const message = document.getElementById('noticeMessage').value.trim();
      const expiresAt = document.getElementById('noticeExpiresAt').value;
      const isUrgent = document.getElementById('noticeIsUrgent').checked;
      const sourceUrl = document.getElementById('noticeSourceUrl').value.trim();

      const noticeData = {
        title,
        message,
        expiresAt: expiresAt || '',
        isUrgent,
        ...(sourceUrl ? { sourceUrl } : {}),
      };

      const isNewNotice = !editingNoticeId;
      const sendNoticeEmailChecked = document.getElementById('noticeSendEmail')?.checked;
      if (editingNoticeId) {
        await updateDoc(doc(db, 'notices', editingNoticeId), noticeData);
        showFeedback(feedback, 'Avviso aggiornato con successo!', 'success');
      } else {
        await addDoc(collection(db, 'notices'), {
          ...noticeData,
          createdAt: serverTimestamp(),
        });
        showFeedback(
          feedback,
          'Avviso pubblicato! Puoi condividerlo subito su WhatsApp dall’elenco qui accanto.',
          'success'
        );
      }

      resetNoticeForm();
      await loadNotices();
      renderOverview();

      // Email automatica solo per un NUOVO avviso, se la casella è spuntata
      if (isNewNotice && sendNoticeEmailChecked) {
        try {
          const emailResult = await sendNewsletterEmail({
            subject: `Avviso Flegrea Food Lovers: ${title}`,
            message: `${title}\n\n${message}\n\nLeggi l'avviso sul sito: https://flegreafoodlovers.github.io/avvisi.html`,
          });
          showFeedback(feedback, `Avviso pubblicato! Email inviata a ${emailResult.sent || 0} iscritti.`, 'success');
        } catch (emailErr) {
          showFeedback(feedback, 'Avviso pubblicato, ma email non inviata: ' + (emailErr.message || ''), 'error');
        }
      }
    } catch (err) {
      showFeedback(feedback, 'Errore durante il salvataggio dell’avviso: ' + err.message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function resetNoticeForm() {
  const form = document.getElementById('noticeForm');
  form.reset();
  document.getElementById('editingNoticeId').value = '';
  document.getElementById('noticeSourceUrl').value = '';
  document.getElementById('noticeExpiresAt').value = '';
  clearAiMissingHighlights(form);
  document.getElementById('noticePanelTitle').textContent = 'Nuovo Avviso o Comunicato';
  document.getElementById('noticeSubmitBtn').querySelector('span').textContent = 'Pubblica Avviso';
  document.getElementById('cancelNoticeEditBtn').hidden = true;
}

async function loadNotices() {
  const list = document.getElementById('adminNoticesList');
  const feedback = document.getElementById('noticeFeedback');
  list.innerHTML = '';

  try {
    const q = query(collection(db, 'notices'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);

    cachedNotices = [];
    snap.forEach((docSnap) => {
      cachedNotices.push({ id: docSnap.id, ...docSnap.data() });
    });

    if (cachedNotices.length === 0) {
      list.textContent = 'Nessun avviso pubblicato.';
      return;
    }

    const now = Date.now();

    cachedNotices.forEach((n) => {
      const id = n.id;
      const expired = isNoticeExpired(n, now);

      const card = document.createElement('div');
      card.className = 'admin-item-card';

      const head = document.createElement('div');
      head.className = 'admin-item-card__head';

      const title = document.createElement('span');
      title.className = 'admin-item-card__title';
      title.textContent = n.title;

      const badgesWrap = document.createElement('div');
      badgesWrap.style.display = 'flex';
      badgesWrap.style.flexWrap = 'wrap';
      badgesWrap.style.gap = '0.4rem';

      if (expired) {
        const expBadge = document.createElement('span');
        expBadge.className = 'event-badge event-badge--past';
        expBadge.textContent = `Scaduto (${n.expiresAt})`;
        badgesWrap.appendChild(expBadge);
      } else if (n.expiresAt) {
        const activeExpBadge = document.createElement('span');
        activeExpBadge.className = 'event-badge';
        activeExpBadge.textContent = `Scade il ${n.expiresAt}`;
        badgesWrap.appendChild(activeExpBadge);
      }

      if (n.isUrgent && !expired) {
        const badge = document.createElement('span');
        badge.className = 'event-badge';
        badge.textContent = 'Barra urgente in alto';
        badgesWrap.appendChild(badge);
      }

      head.append(title, badgesWrap);

      const body = document.createElement('p');
      body.style.fontSize = 'var(--text-sm)';
      body.textContent = n.message;

      const actions = document.createElement('div');
      actions.className = 'admin-item-card__actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn--secondary btn--sm';
      editBtn.textContent = 'Modifica';
      editBtn.addEventListener('click', () => {
        document.getElementById('editingNoticeId').value = id;
        document.getElementById('noticeTitle').value = n.title || '';
        document.getElementById('noticeMessage').value = n.message || '';
        document.getElementById('noticeExpiresAt').value = n.expiresAt || '';
        document.getElementById('noticeIsUrgent').checked = Boolean(n.isUrgent);

        document.getElementById('noticePanelTitle').textContent = 'Modifica Avviso';
        document.getElementById('noticeSubmitBtn').querySelector('span').textContent = 'Salva Modifiche';
        document.getElementById('cancelNoticeEditBtn').hidden = false;

        document.getElementById('noticeForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      const urgentToggleBtn = document.createElement('button');
      urgentToggleBtn.type = 'button';
      urgentToggleBtn.className = 'btn btn--secondary btn--sm';
      urgentToggleBtn.textContent = n.isUrgent ? 'Rimuovi da barra urgente' : 'Mostra in barra urgente';
      urgentToggleBtn.addEventListener('click', async () => {
        urgentToggleBtn.disabled = true;
        try {
          await updateDoc(doc(db, 'notices', id), {
            isUrgent: !n.isUrgent,
          });
          await loadNotices();
          renderOverview();
        } catch (err) {
          alert('Errore aggiornamento avviso: ' + err.message);
          urgentToggleBtn.disabled = false;
        }
      });

      const waShare = document.createElement('a');
      const waText = `🍷 *FLEGREA FOOD LOVERS — AVVISO*\n\n*${n.title}*\n${n.message}\n\nLeggi tutti gli avvisi e le FAQ su: ${PUBLIC_AVVISI_URL}`;
      waShare.href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
      waShare.target = '_blank';
      waShare.rel = 'noopener noreferrer';
      waShare.className = 'btn btn--whatsapp btn--sm';
      waShare.textContent = 'Invia su WhatsApp';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--danger btn--sm';
      delBtn.textContent = 'Elimina';
      delBtn.addEventListener('click', async () => {
        const confirmed = await askDestructiveConfirmation({
          title: `Eliminare l'avviso "${n.title}"?`,
          message: 'L’avviso verrà rimosso definitivamente dal sito e non potrà essere recuperato.',
          confirmLabel: 'Elimina avviso',
        });
        if (!confirmed) return;

        delBtn.disabled = true;
        try {
          await deleteDoc(doc(db, 'notices', id));
          await loadNotices();
          renderOverview();
        } catch (err) {
          showFeedback(feedback, 'Errore durante l’eliminazione dell’avviso: ' + (err.message || ''), 'error');
          delBtn.disabled = false;
        }
      });

      actions.append(editBtn, urgentToggleBtn, waShare, delBtn);
      card.append(head, body, actions);
      list.appendChild(card);
    });
  } catch (err) {
    list.textContent = 'Impossibile caricare gli avvisi al momento.';
    showFeedback(feedback, 'Errore caricamento avvisi: ' + (err.message || ''), 'error');
  }
}

/* 7. Gestione Iscritti Email */
function initManualSubscriberForm() {
  const form = document.getElementById('manualSubscriberForm');
  const feedback = document.getElementById('manualSubscriberFeedback');
  const submitBtn = document.getElementById('manualSubBtn');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;

    const email = document.getElementById('manualSubEmail').value.trim().toLowerCase();
    const name = document.getElementById('manualSubName').value.trim();

    if (!email || !email.includes('@')) {
      showFeedback(feedback, 'Inserisci un indirizzo email valido.', 'error');
      submitBtn.disabled = false;
      return;
    }

    try {
      await setDoc(doc(db, 'subscribers', email), {
        email,
        name: name || '',
        consent: true,
        consentAt: serverTimestamp(),
        subscribedAt: serverTimestamp(),
        consentTextVersion: 'v1',
        source: 'manuale_direttivo',
      });

      form.reset();
      showFeedback(feedback, `Iscritto ${email} aggiunto con successo alla lista!`, 'success');
      await loadSubscribers();
      renderOverview();
    } catch (err) {
      showFeedback(feedback, 'Errore durante il salvataggio: ' + err.message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

async function loadSubscribers() {
  const list = document.getElementById('subscribersList');
  const countLabel = document.getElementById('subscribersCountLabel');
  const feedback = document.getElementById('subscribersFeedback');
  cachedSubscribers = [];

  try {
    const q = query(collection(db, 'subscribers'), orderBy('subscribedAt', 'desc'));
    const snap = await getDocs(q);

    snap.forEach((docSnap) => {
      cachedSubscribers.push({ id: docSnap.id, ...docSnap.data() });
    });

    if (countLabel) countLabel.textContent = `Totale iscritti: ${cachedSubscribers.length}`;
    renderSubscribersList();
  } catch (err) {
    if (list) list.textContent = 'Impossibile caricare gli iscritti al momento.';
    showFeedback(feedback, 'Errore caricamento iscritti: ' + (err.message || ''), 'error');
  }
}

function renderSubscribersList() {
  const list = document.getElementById('subscribersList');
  const feedback = document.getElementById('subscribersFeedback');
  if (!list) return;
  list.innerHTML = '';

  const filtered = cachedSubscribers.filter((sub) => {
    if (!currentSubSearch) return true;
    const hay = `${sub.email || ''} ${sub.name || ''}`.toLowerCase();
    return hay.includes(currentSubSearch);
  });

  if (filtered.length === 0) {
    list.textContent = currentSubSearch
      ? 'Nessun iscritto corrisponde alla ricerca.'
      : 'Nessun iscritto registrato al momento.';
    return;
  }

  filtered.forEach((sub) => {
    const row = document.createElement('div');
    row.className = 'subscriber-row';

    const info = document.createElement('div');
    const emailEl = document.createElement('strong');
    emailEl.textContent = sub.email;
    info.appendChild(emailEl);

    if (sub.name) {
      const nameSpan = document.createElement('span');
      nameSpan.style.color = 'var(--color-text-muted)';
      nameSpan.textContent = ` — ${sub.name}`;
      info.appendChild(nameSpan);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn--danger btn--sm';
    delBtn.textContent = 'Rimuovi';
    delBtn.addEventListener('click', async () => {
      const confirmed = await askDestructiveConfirmation({
        title: 'Rimuovere iscritto dalla newsletter?',
        message: `Stai per cancellare definitivamente il contatto ${sub.email} dall'elenco degli iscritti.`,
        confirmLabel: 'Rimuovi contatto',
        requireKeyword: 'ELIMINA',
      });
      if (!confirmed) return;

      delBtn.disabled = true;
      try {
        await deleteDoc(doc(db, 'subscribers', sub.id));
        await loadSubscribers();
        renderOverview();
      } catch (err) {
        showFeedback(feedback, 'Errore durante la rimozione dell’iscritto: ' + (err.message || ''), 'error');
        delBtn.disabled = false;
      }
    });

    row.append(info, delBtn);
    list.appendChild(row);
  });
}

function initSubscriberExports() {
  const copyBtn = document.getElementById('copyEmailsBtn');
  const csvBtn = document.getElementById('exportCsvBtn');
  const searchInput = document.getElementById('subscribersSearch');
  const feedback = document.getElementById('subscribersFeedback');

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      currentSubSearch = searchInput.value.trim().toLowerCase();
      renderSubscribersList();
    });
  }

  copyBtn.addEventListener('click', async () => {
    if (!cachedSubscribers.length) return;
    const emails = cachedSubscribers.map((s) => s.email).join(', ');
    await navigator.clipboard.writeText(emails);
    showFeedback(feedback, 'Indirizzi email copiati negli appunti! Puoi incollarli in Brevo o in CCN.', 'success');
  });

  csvBtn.addEventListener('click', () => {
    if (!cachedSubscribers.length) return;
    const escapeCsv = (val) => {
      let str = String(val ?? '');
      if (/^[=+\-@]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = ['Email,Nome', ...cachedSubscribers.map((s) => `${escapeCsv(s.email)},${escapeCsv(s.name || '')}`)];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'iscritti-flegrea-food-lovers.csv';
    a.click();
    URL.revokeObjectURL(url);
  });
}

/* ==========================================================================
   NEWSLETTER EMAIL — invio agli iscritti via Gmail / Apps Script
   Il sito manda allo script /exec (stesso di Drive e AI) oggetto, testo
   e lista iscritti; lo script manda 1 email per iscritto con GmailApp.
   ========================================================================== */
async function sendNewsletterEmail({ subject, message }) {
  const endpointUrl = getAiEndpointUrl();
  if (!endpointUrl) {
    throw new Error('Endpoint Apps Script non configurato nel codice.');
  }
  if (!auth.currentUser) {
    throw new Error('Sessione scaduta: effettua nuovamente il login.');
  }
  if (!subject || !subject.trim() || !message || !message.trim()) {
    throw new Error('Scrivi oggetto e messaggio dell\'email.');
  }
  const recipients = Array.from(
    new Map(
      (cachedSubscribers || [])
        .map((s) => ({ email: String(s.email || '').trim().toLowerCase(), name: String(s.name || '').trim() }))
        .filter((r) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))
        .map((r) => [r.email, r])
    ).values()
  );
  if (recipients.length === 0) {
    throw new Error('Nessun iscritto con email valida.');
  }
  const idToken = await auth.currentUser.getIdToken(true);
  const response = await fetch(endpointUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'sendNewsletter',
      idToken,
      subject: subject.trim(),
      message: message.trim(),
      recipients,
    }),
  });
  if (!response.ok) {
    throw new Error(`Errore HTTP ${response.status} dallo script Apps Script.`);
  }
  const result = await response.json();
  if (!result || !result.ok) {
    throw new Error(result?.error || 'Risposta non valida dallo script Apps Script.');
  }
  return result;
}

function initNewsletterSend() {
  const btn = document.getElementById('sendNewsletterBtn');
  const subjectInput = document.getElementById('newsletterSubject');
  const messageInput = document.getElementById('newsletterMessage');
  const feedback = document.getElementById('newsletterSendFeedback');
  if (!btn || !subjectInput || !messageInput) return;

  btn.addEventListener('click', async () => {
    const subject = subjectInput.value.trim();
    const message = messageInput.value.trim();
    if (!subject || !message) {
      showFeedback(feedback, 'Scrivi oggetto e messaggio prima di inviare.', 'error');
      return;
    }
    const count = (cachedSubscribers || []).length;
    const confirmed = await askDestructiveConfirmation({
      title: 'Inviare email agli iscritti?',
      message: `Verrà inviata 1 email a ${count} iscritti con oggetto "${subject}".`,
      confirmLabel: 'Invia email',
    });
    if (!confirmed) return;

    btn.disabled = true;
    showFeedback(feedback, 'Invio email in corso...', 'success');
    try {
      const result = await sendNewsletterEmail({ subject, message });
      showFeedback(
        feedback,
        `Email inviata a ${result.sent || 0} iscritti.` + (result.failed ? ` ${result.failed} non riuscite.` : ''),
        'success'
      );
      messageInput.value = '';
    } catch (err) {
      showFeedback(feedback, 'Email non inviata: ' + (err.message || ''), 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

function compressImageForDrive(file, maxDim = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossibile leggere il file immagine.'));
    reader.onload = () => {
      const img = new Image();
      const loadTimer = setTimeout(() => {
        reject(new Error('Immagine non leggibile in tempo (forse HEIC / foto solo su iCloud non ancora scaricata). Prova a scaricare la foto sul dispositivo e riprova.'));
      }, 15000);
      img.onerror = () => {
        clearTimeout(loadTimer);
        reject(new Error('File immagine non valido.'));
      };
      img.onload = () => {
        clearTimeout(loadTimer);
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        const cleanName = (file.name || 'foto.jpg').replace(/\.[^.]+$/, '') + '.jpg';
        resolve({ base64, mimeType: 'image/jpeg', fileName: cleanName });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function uploadImageToDrive(file, folderName) {
  const endpointUrl = getDriveEndpointUrl();
  if (!endpointUrl) {
    throw new Error('Configura prima l’URL Drive: in Galleria Foto, campo "Endpoint Drive (upload foto)", incolla l’URL /exec dello script Code.gs.');
  }
  if (!auth.currentUser) {
    throw new Error('Sessione scaduta: effettua nuovamente il login.');
  }

  const idToken = await auth.currentUser.getIdToken(true);
  let base64;
  let mimeType;
  let fileName;
  try {
    ({ base64, mimeType, fileName } = await compressImageForDrive(file));
  } catch (compressErr) {
    // Fallback per HEIC / formati che il canvas non riesce a leggere:
    // invia il file originale così com'è, Drive lo gestirà.
    console.warn('Compressione non riuscita, invio originale:', compressErr);
    const readResult = await readFileAsBase64(file);
    base64 = readResult.base64;
    mimeType = readResult.mimeType || file.type || 'image/jpeg';
    fileName = file.name || 'foto.jpg';
  }

  const response = await fetch(endpointUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'uploadImage',
      idToken,
      imageBase64: base64,
      imageMimeType: mimeType,
      fileName,
      // Cartella Drive dell'evento: lo script crea la sottocartella
      // con questo nome dentro la cartella principale, se non esiste.
      folderName: (folderName || '').trim(),
      eventName: (folderName || '').trim(),
    }),
  });

  if (!response.ok) {
    throw new Error(`Errore HTTP ${response.status} durante il caricamento su Drive.`);
  }
  const result = await response.json();
  if (!result || !result.ok || !result.url) {
    throw new Error(result?.error || 'Risposta non valida dallo script Google Drive.');
  }
  return result.url;
}

/* Carica più foto in sequenza su Drive, con progresso.
   Restituisce { uploaded: string[], failed: string[] }.
   Sequenziale, non in parallelo: Apps Script ha limiti di quota
   e un upload alla volta è più affidabile su mobile. */
async function uploadMultipleImagesToDrive(files, onProgress, folderName) {
  const uploaded = [];
  const failed = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (typeof onProgress === 'function') {
      onProgress(i + 1, files.length, file.name);
    }
    try {
      const url = await uploadImageToDrive(file, folderName);
      uploaded.push(normalizeImageUrl(url));
    } catch (err) {
      failed.push(`${file.name}: ${err.message || 'Errore caricamento.'}`);
    }
  }
  return { uploaded, failed };
}

function showFeedback(el, message, type) {
  if (!el) return;
  el.textContent = message;
  el.className = `form-feedback is-${type}`;
}

/* ==========================================================================
   FFL AI ASSISTANT — Importazione da Facebook / Locandina con Gemini Vision
   ========================================================================== */

const AI_ENDPOINT_STORAGE_KEY = 'ffl_ai_endpoint_url';

// Endpoint AI fisso nel codice: stesso script /exec di Drive,
// vale per tutti i dispositivi, non va più incollato su ogni browser.
const AI_ENDPOINT_URL = 'https://script.google.com/macros/s/AKfycbxdFsQXabOoj8jFZG05Xlny94vnfgBG3pu4ZPxDk_U_uzDjhYmgPCMP8GvE-7K0p-qJiw/exec';

function getAiEndpointUrl() {
  return (
    AI_ENDPOINT_URL ||
    localStorage.getItem(AI_ENDPOINT_STORAGE_KEY) ||
    document.getElementById('aiEndpointUrl')?.value?.trim() ||
    ''
  );
}

// Endpoint Drive fisso nel codice: vale per tutti i dispositivi,
// non va più incollato su ogni browser. Cartella Drive: quella
// impostata nello script (DRIVE_FOLDER_ID).
const DRIVE_ENDPOINT_URL = 'https://script.google.com/macros/s/AKfycbxdFsQXabOoj8jFZG05Xlny94vnfgBG3pu4ZPxDk_U_uzDjhYmgPCMP8GvE-7K0p-qJiw/exec';
const DRIVE_ENDPOINT_STORAGE_KEY = 'ffl_drive_endpoint_url';

function getDriveEndpointUrl() {
  return (
    DRIVE_ENDPOINT_URL ||
    localStorage.getItem(DRIVE_ENDPOINT_STORAGE_KEY) ||
    document.getElementById('driveEndpointUrl')?.value?.trim() ||
    localStorage.getItem(AI_ENDPOINT_STORAGE_KEY) ||
    document.getElementById('aiEndpointUrl')?.value?.trim() ||
    document.getElementById('aiProxyUrl')?.value?.trim() ||
    ''
  );
}

function ensureDriveEndpointField() {
  if (document.getElementById('driveEndpointUrl')) return;
  const filterBar = document.getElementById('adminGalleryFilterBar');
  if (!filterBar || !filterBar.parentNode) return;
  const wrap = document.createElement('div');
  wrap.className = 'form-field';
  const label = document.createElement('label');
  label.className = 'form-label';
  label.textContent = 'Endpoint Drive (upload foto)';
  label.htmlFor = 'driveEndpointUrl';
  const input = document.createElement('input');
  input.type = 'url';
  input.id = 'driveEndpointUrl';
  input.className = 'form-input';
  input.placeholder = 'URL /exec dello script Drive (Code.gs)';
  input.autocomplete = 'off';
  input.value = getDriveEndpointUrl();
  input.readOnly = true;
  input.title = 'Indirizzo impostato nel codice, non modificabile da qui.';
  const hint = document.createElement('p');
  hint.className = 'form-hint';
  hint.textContent = 'Indirizzo impostato nel codice, vale per tutti i dispositivi. Non modificabile da qui.';
  wrap.append(label, input, hint);
  filterBar.parentNode.insertBefore(wrap, filterBar);
}
const AI_MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function initAiAssistant() {
  const endpointInput = document.getElementById('aiEndpointUrl');
  const fbUrlInput = document.getElementById('aiFbUrl');
  const fbTextInput = document.getElementById('aiFbText');
  const posterFileInput = document.getElementById('aiPosterFile');
  const posterPreviewWrap = document.getElementById('aiPosterPreviewWrap');
  const posterPreviewImg = document.getElementById('aiPosterPreviewImg');
  const posterRemoveBtn = document.getElementById('aiPosterRemoveBtn');
  const posterUrlInput = document.getElementById('aiPosterUrl');
  const analyzeBtn = document.getElementById('aiAnalyzeBtn');
  const feedback = document.getElementById('aiFeedback');
  const resultPanel = document.getElementById('aiResultPanel');

  if (!endpointInput || !analyzeBtn) return;

  const savedEndpoint = getAiEndpointUrl();
  if (savedEndpoint) {
    endpointInput.value = savedEndpoint;
  }
  // Campo bloccato: l'endpoint è fissato nel codice, l'admin non può
  // modificarlo dall'interfaccia (anche se lo cambiasse, il codice
  // userebbe comunque quello fisso).
  endpointInput.readOnly = true;
  endpointInput.title = 'Indirizzo impostato nel codice, non modificabile da qui.';

  posterFileInput.addEventListener('change', () => {
    const file = posterFileInput.files && posterFileInput.files[0];
    if (!file) {
      posterPreviewWrap.hidden = true;
      posterPreviewImg.removeAttribute('src');
      return;
    }

    if (file.size > AI_MAX_IMAGE_BYTES) {
      showFeedback(feedback, 'La locandina supera il limite di 4 MB. Comprimila o scegli un altro file.', 'error');
      posterFileInput.value = '';
      posterPreviewWrap.hidden = true;
      posterPreviewImg.removeAttribute('src');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    posterPreviewImg.src = previewUrl;
    posterPreviewWrap.hidden = false;
    feedback.className = 'form-feedback';
    feedback.textContent = '';
  });

  posterRemoveBtn.addEventListener('click', () => {
    posterFileInput.value = '';
    posterPreviewWrap.hidden = true;
    posterPreviewImg.removeAttribute('src');
  });

  analyzeBtn.addEventListener('click', async () => {
    const endpointUrl = getAiEndpointUrl();
    const postUrl = fbUrlInput.value.trim();
    const rawText = fbTextInput.value.trim();
    const posterUrl = posterUrlInput.value.trim();
    const file = posterFileInput.files && posterFileInput.files[0];

    if (!endpointUrl) {
      showFeedback(feedback, 'Inserisci l’URL Endpoint Google Apps Script prima di analizzare.', 'error');
      endpointInput.focus();
      return;
    }

    if (!postUrl && !rawText && !file && !posterUrl) {
      showFeedback(feedback, 'Inserisci almeno un link Facebook, un testo o una foto locandina.', 'error');
      return;
    }

    if (!auth.currentUser) {
      showFeedback(feedback, 'Sessione scaduta: effettua nuovamente il login.', 'error');
      return;
    }

    localStorage.setItem(AI_ENDPOINT_STORAGE_KEY, endpointUrl);
    analyzeBtn.disabled = true;
    analyzeBtn.querySelector('span').textContent = 'Analisi AI in corso...';
    resultPanel.hidden = true;
    resultPanel.innerHTML = '';
    showFeedback(feedback, 'Recupero contenuti e analisi con AI in corso...', 'success');

    try {
      const idToken = await auth.currentUser.getIdToken(true);

      let imageBase64 = null;
      let imageMimeType = null;
      if (file) {
        if (file.size > AI_MAX_IMAGE_BYTES) {
          throw new Error('La locandina supera il limite di 4 MB.');
        }
        const readResult = await readFileAsBase64(file);
        imageBase64 = readResult.base64;
        imageMimeType = readResult.mimeType;
      }

      const payload = {
        idToken,
        postUrl: postUrl || null,
        rawText: rawText || null,
        posterUrl: posterUrl || null,
        imageBase64,
        imageMimeType,
      };

      const response = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Errore HTTP ${response.status} dal proxy Apps Script.`);
      }

      const result = await response.json();
      if (!result || result.ok === false) {
        throw new Error(result?.error || 'Risposta non valida dal proxy AI.');
      }

      const sourceUrl = result.sourceUrl || postUrl || '';
      const isDuplicate = sourceUrl ? await checkDuplicateSourceUrl(sourceUrl) : false;

      renderAiResultPanel(resultPanel, result, isDuplicate);
      prefillFormFromAi(result, sourceUrl, posterUrl);

      showFeedback(
        feedback,
        'Analisi completata! Il modulo è stato precompilato automaticamente.',
        'success'
      );
    } catch (err) {
      showFeedback(feedback, err.message || 'Errore durante l’analisi AI.', 'error');
    } finally {
      analyzeBtn.disabled = false;
      analyzeBtn.querySelector('span').textContent = 'Analizza con AI';
    }
  });
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIndex = dataUrl.indexOf(',');
      const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
      resolve({
        base64,
        mimeType: file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('Impossibile leggere il file immagine selezionato.'));
    reader.readAsDataURL(file);
  });
}

async function checkDuplicateSourceUrl(sourceUrl) {
  try {
    const [eventsSnap, noticesSnap] = await Promise.all([
      getDocs(query(collection(db, 'events'), where('sourceUrl', '==', sourceUrl))),
      getDocs(query(collection(db, 'notices'), where('sourceUrl', '==', sourceUrl))),
    ]);
    return !eventsSnap.empty || !noticesSnap.empty;
  } catch (err) {
    console.warn('Controllo anti-duplicati non riuscito:', err);
    return false;
  }
}

function renderAiResultPanel(container, result, isDuplicate) {
  const fetchStatus = result.fetchStatus || 'manual_only';
  const confidencePct = typeof result.confidence === 'number'
    ? Math.round(result.confidence <= 1 ? result.confidence * 100 : result.confidence)
    : null;
  const warnings = Array.isArray(result.warnings) ? result.warnings : [];
  const missingFields = Array.isArray(result.missingFields) ? result.missingFields : [];

  const statusLabels = {
    full: 'Recupero completo',
    partial: 'Recupero parziale',
    blocked: 'Bloccato da Facebook',
    insufficient: 'Dati insufficienti',
    manual_only: 'Solo testo/locandina manuale',
  };

  const safeStatus = escapeHtml(fetchStatus);
  const safeStatusLabel = escapeHtml(statusLabels[fetchStatus] || fetchStatus);

  let html = `
    <div class="ai-result-header">
      <div class="ai-status-group">
        <span class="ai-status-badge ai-status-badge--${safeStatus}">
          ${safeStatusLabel}
        </span>
        ${confidencePct !== null ? `<span class="ai-confidence">Affidabilità AI: ${escapeHtml(confidencePct)}%</span>` : ''}
      </div>
    </div>
  `;

  if (isDuplicate) {
    html += `
      <div class="ai-duplicate-alert" role="alert">
        Attenzione: questo post Facebook risulta già importato nel sito. Verifica prima di pubblicare nuovamente.
      </div>
    `;
  }

  if (warnings.length) {
    html += `
      <div class="ai-warnings-box">
        <strong>Avvisi:</strong>
        <ul class="ai-warnings-list">
          ${warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  if (missingFields.length) {
    html += `
      <div class="ai-missing-box">
        <strong>Campi mancanti (non inventati dall'AI, da verificare):</strong>
        <ul class="ai-missing-list">
          ${missingFields.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  container.innerHTML = html;
  container.hidden = false;
}

function prefillFormFromAi(result, sourceUrl, fallbackPosterUrl) {
  const data = result.data || result;
  const missingFields = Array.isArray(result.missingFields) ? result.missingFields : [];
  const type = data.type || 'event';

  if (type === 'notice' || type === 'news') {
    switchToTab('noticesTab');

    const noticeForm = document.getElementById('noticeForm');
    clearAiMissingHighlights(noticeForm);

    document.getElementById('noticeTitle').value = data.title || '';
    document.getElementById('noticeMessage').value = data.message || data.description || '';
    document.getElementById('noticeIsUrgent').checked = Boolean(data.isUrgent);
    document.getElementById('noticeSourceUrl').value = sourceUrl || '';

    markAiMissingFields(noticeForm, missingFields, {
      title: 'noticeTitle',
      message: 'noticeMessage',
    });
    return;
  }

  switchToTab('eventsTab');

  const eventForm = document.getElementById('eventForm');
  clearAiMissingHighlights(eventForm);

  document.getElementById('eventTitle').value = data.title || '';
  if (data.category) {
    const catSelect = document.getElementById('eventCategory');
    const matchingOption = Array.from(catSelect.options).find(
      (opt) => opt.value.toLowerCase() === String(data.category).toLowerCase()
    );
    if (matchingOption) catSelect.value = matchingOption.value;
  }
  document.getElementById('eventDateStart').value = data.dateStart ? String(data.dateStart).slice(0, 16) : '';
  document.getElementById('eventDateEnd').value = data.dateEnd ? String(data.dateEnd).slice(0, 16) : '';
  document.getElementById('eventLocation').value = data.location || '';
  document.getElementById('eventDescription').value = data.description || '';
  document.getElementById('eventParticipation').value = data.participationInfo || '';
  document.getElementById('eventPhone').value = data.phone || '';
  document.getElementById('eventSourceUrl').value = sourceUrl || '';

  const coverUrl = data.coverUrl || fallbackPosterUrl || '';
  const coverInput = document.getElementById('eventCoverUrl');
  coverInput.value = coverUrl;
  coverInput.dispatchEvent(new Event('input'));

  markAiMissingFields(eventForm, missingFields, {
    title: 'eventTitle',
    category: 'eventCategory',
    dateStart: 'eventDateStart',
    dateEnd: 'eventDateEnd',
    location: 'eventLocation',
    description: 'eventDescription',
    participationInfo: 'eventParticipation',
    phone: 'eventPhone',
    coverUrl: 'eventCoverUrl',
  });
}

function markAiMissingFields(form, missingFields, fieldMap) {
  if (!form || !Array.isArray(missingFields)) return;
  missingFields.forEach((fieldName) => {
    const inputId = fieldMap[fieldName];
    if (!inputId) return;
    const input = document.getElementById(inputId);
    if (!input) return;

    input.classList.add('is-ai-missing');
    const label = form.querySelector(`label[for="${inputId}"]`);
    if (label && !label.querySelector('.ai-missing-tag')) {
      const tag = document.createElement('span');
      tag.className = 'ai-missing-tag';
      tag.textContent = 'Da verificare';
      label.appendChild(tag);
    }
  });
}

function clearAiMissingHighlights(form) {
  if (!form) return;
  form.querySelectorAll('.is-ai-missing').forEach((el) => el.classList.remove('is-ai-missing'));
  form.querySelectorAll('.ai-missing-tag').forEach((el) => el.remove());
}