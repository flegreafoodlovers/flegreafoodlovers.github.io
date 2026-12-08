/* ==========================================================================
   FLEGREA FOOD LOVERS (FFL) — Quizzettone dei Campi Flegrei
   ========================================================================== */

import { db, isFirebaseConfigured } from './firebase-config.js';
import { escapeHtml } from './utils.js';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  query,
  orderBy,
  limit,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

const STORAGE_STATE_KEY = 'ffl_quiz_state';
const STORAGE_NICK_KEY = 'ffl_quiz_nickname';
const QUESTION_DURATION_MS = 15000;

const QUIZ_CHAPTERS = [
  {
    id: 1,
    title: 'Monte di Procida: Storia e Territorio',
    subtitle: 'Radici, panorami e identità del promontorio flegreo',
    questions: [
      {
        q: 'In quale anno Monte di Procida ottenne l’autonomia amministrativa, distaccandosi ufficialmente dal Comune di Procida?',
        options: ['1907', '1861', '1925'],
        curiosity: 'Il 27 gennaio 1907 il territorio montese divenne Comune autonomo: proprio a questa data è intitolata la piazza centrale del paese.',
      },
      {
        q: 'Come si chiama il piccolo isolotto tufaceo di fronte alla costa di Monte di Procida, collegato alla terraferma da un tunnel scavato nel tufo?',
        options: ['Isolotto di San Martino', 'Isolotto di Nisida', 'Isola di Vivara'],
        curiosity: 'In passato sede di una storica tonnara, l’isolotto di San Martino è uno degli scorci più suggestivi della costa flegrea.',
      },
      {
        q: 'A quale fenomeno storico del Novecento si deve il forte legame gastronomico tra Monte di Procida e la costa orientale degli Stati Uniti?',
        options: ["L'emigrazione dei montesi verso Philadelphia e New York", 'Un trattato commerciale borbonico del Settecento', 'La presenza di un porto franco americano a Torregaveta'],
        curiosity: 'Moltissimi montesi emigrarono in Pennsylvania e nel New Jersey, riportando poi in patria nuove contaminazioni culinarie.',
      },
      {
        q: 'Qual è la formazione rocciosa vulcanica che modella le falesie di Monte di Procida e rende il suolo flegreo così fertile?',
        options: ['Il tufo giallo napoletano', 'Il granito rosa', 'Il marmo travertino'],
        curiosity: 'Originato da antiche eruzioni flegree, il tufo giallo arricchisce il terreno di potassio e minerali preziosi per viti e ortaggi.',
      },
      {
        q: 'Qual è la terrazza panoramica più celebre di Monte di Procida da cui si abbracciano con lo sguardo Procida, Ischia e Capo Miseno?',
        options: ['Belvedere di Stupor Mundi (Via Panoramica)', 'Belvedere di Kyme', 'Belvedere di San Martino'],
        curiosity: 'Da questo affaccio spettacolare si domina l’intero canale di Procida, l’isolotto di San Martino e il Golfo di Pozzuoli.',
        jolly: true,
      },
    ],
  },
  {
    id: 2,
    title: 'La Cistecca Montese e lo Street Food',
    subtitle: 'Il panino simbolo di Monte di Procida e i sapori di strada',
    questions: [
      {
        q: 'Da quale celebre panino della tradizione statunitense nasce l’idea della Cistecca Montese?',
        options: ['La Philly Cheesesteak di Philadelphia', 'Il Pastrami on Rye di New York', 'Il Pulled Pork Sandwich del Texas'],
        curiosity: 'Importata dai montesi rientrati da Philadelphia negli anni Settanta, è stata reinventata con ingredienti campani diventando un mito locale.',
      },
      {
        q: 'Quale formaggio campano sostituisce il cheddar fuso americano nella ricetta autentica della Cistecca Montese?',
        options: ['Provola affumicata o scamorza', 'Gorgonzola dolce', 'Pecorino romano stagionato'],
        curiosity: 'Il segreto della cistecca è il contrasto tra la carne rovente e la provola affumicata che si scioglie avvolgendo il ripieno.',
      },
      {
        q: 'Quale taglio di carne caratterizza la preparazione tradizionale della Cistecca Montese rispetto alla versione americana?',
        options: ['Fettine sottili di manzo o vitello cotte alla piastra', 'Carne di maiale sfilacciata al forno', 'Salsiccia sbriciolata a punta di coltello'],
        curiosity: 'A differenza della carne tritata usata a Philadelphia, a Monte di Procida si usano fettine sottili cotte alla piastra senza burro.',
      },
      {
        q: 'Che forma e consistenza ha il panino tradizionale utilizzato per preparare la vera Cistecca Montese?',
        options: ['Ovoidale, morbido dentro e croccante fuori, tostato alla piastra', 'Una piadina sottile arrotolata', 'Una fetta di pane cafone bruschettata'],
        curiosity: 'La tostatura finale sulla piastra o alla brace sigilla il panino evitando che i succhi della carne lo ammorbidiscano troppo.',
      },
      {
        q: 'Quali contorni della cucina tradizionale flegrea accompagnano classicamente la cistecca "completa"?',
        options: ['Melanzane a funghetto, friarielli, funghi o peperoni', 'Patate lesse e fagiolini al vapore', 'Cavolo cappuccio fermentato e senape'],
        curiosity: 'Ogni paninoteca montese custodisce il proprio equilibrio di contorni orticoli locali per personalizzare la cistecca.',
        jolly: true,
      },
    ],
  },
  {
    id: 3,
    title: 'Cucina Marinara e Tesori della Terra',
    subtitle: 'Dal porto di Acquamorta ai presìdi Slow Food flegrei',
    questions: [
      {
        q: 'Quali ingredienti definiscono gli "Spaghetti alla Pescatora Povera", piatto simbolo della tradizione flegreo-procidana?',
        options: ['Alici fresche, peperoncini verdi dolci fritti e pecorino', 'Aragosta, caviale e zafferano', 'Salmone affumicato, panna e aneto'],
        curiosity: 'Un primo piatto geniale della cucina povera: la sapidità delle alici e del pecorino sposa la dolcezza dei peperoncini verdi.',
      },
      {
        q: 'Quale varietà di pomodoro tradizionale flegreo cresce su terreni sabbiosi e vulcanici senza irrigazione intensiva?',
        options: ['Il Pomodoro Cannellino', 'Il Pomodoro Pachino', 'Il Pomodoro San Marzano'],
        curiosity: 'Coltivato in asciutto tra le vigne dei Campi Flegrei, ha una forma allungata, buccia sottile e polpa dolcissima.',
      },
      {
        q: 'Quale sovrano borbonico istituì nel Settecento un rinomato allevamento reale di ostriche e mitili nelle acque del Lago Fusaro?',
        options: ['Ferdinando IV di Borbone', 'Carlo III di Borbone', 'Francesco II di Borbone'],
        curiosity: 'Ferdinando IV trasformò il Lago Fusaro in un polo d’eccellenza per l’ostricoltura e fece costruire la celebre Casina Vanvitelliana.',
      },
      {
        q: 'Quale pesce azzurro, simile a un piccolo tonno e molto pescato nel canale di Procida, è protagonista di ricette alla brace e sott’olio?',
        options: ['La palamita', 'Il pesce persico', 'Il salmerino'],
        curiosity: 'Pescata soprattutto in primavera e autunno nelle acque flegree, ha carni saporite e ricche di omega-3.',
      },
      {
        q: 'Come si chiamano in dialetto flegreo i piccoli pesci misti da frittura appena pescati sotto costa lungo Acquamorta e Miseno?',
        options: ['Fragaglia', 'Pesce spada', 'Mazzancolle'],
        curiosity: 'La fragaglia va infarinata leggermente e fritta in olio bollente per pochi istanti così da restare croccante e asciutta.',
        jolly: true,
      },
    ],
  },
  {
    id: 4,
    title: 'Ricette della Tradizione e Convivialità',
    subtitle: 'Primi delle feste, contorni tipici e sapori di casa',
    questions: [
      {
        q: 'Quali sono gli ingredienti imprescindibili del ripieno della tradizionale Pizza di Scarole, celebrata dall’evento "Scarolando"?',
        options: ['Scarola, olive nere di Gaeta, capperi, pinoli, uvetta e alici', 'Scarola, ricotta di bufala, prosciutto cotto e noce moscata', 'Friarielli, salsiccia sbriciolata e mozzarella fiordilatte'],
        curiosity: 'Il contrasto dolce-salato tra uvetta, pinoli, olive e alici è l’anima della vera pizza di scarole flegrea e napoletana.',
      },
      {
        q: 'Nella preparazione del Coniglio alla Procidana, quale formato di pasta viene tradizionalmente condito con il suo sugo?',
        options: ['I bucatini', 'Le farfalle', 'Le trofie'],
        curiosity: 'Il sugo ricco di pomodorini, aglio, vino bianco e rosmarino condisce prima i bucatini, mentre il coniglio viene servito come secondo.',
      },
      {
        q: 'Come viene preparata la celebre "Insalata di Limoni" della tradizione flegreo-procidana?',
        options: ["Fette di limone 'di pane' condite a crudo con olio EVO, aglio, menta e peperoncino", 'Limoni spremuti su lattuga iceberg e mais', 'Scorze di limone candite servite con rucola'],
        curiosity: 'Il limone "di pane" locale ha una parte bianca (albedo) molto spessa, tenera e dolce che si mangia intera.',
      },
      {
        q: 'Quale zuppa contadina flegrea unisce il legume simbolo dei Campi Flegrei, patate, croste di parmigiano e pasta mista ("ammischiata")?',
        options: ['Pasta e cicerchie dei Campi Flegrei', 'Ribollita toscana con cavolo nero', 'Minestrone alla milanese con pesto'],
        curiosity: 'La pasta mista regala consistenze diverse a ogni cucchiaiata, legando alla perfezione con la crema densa delle cicerchie.',
      },
      {
        q: 'Quali legumi freschi primaverili, coltivati in policoltura tra le viti flegree, si gustano crudi con pecorino e pane cafone il 1° maggio?',
        options: ['La Fava Baiana e il Pisello di Santa Croce', 'La soia verde edamame', 'Il fagiolo dall’occhio'],
        curiosity: 'La scampagnata di primavera con fave fresche, piselli e pecorino è un rito irrinunciabile nella campagna tra Monte di Procida e Bacoli.',
        jolly: true,
      },
    ],
  },
  {
    id: 5,
    title: 'I Vini Vulcanici Campi Flegrei DOC',
    subtitle: 'Vitigni eroici, piede franco e abbinamenti',
    questions: [
      {
        q: 'Quali sono i due vitigni autoctoni principali su cui si fonda la denominazione Campi Flegrei DOC?',
        options: ['Falanghina per i bianchi e Piedirosso per i rossi', 'Greco di Tufo per i bianchi e Aglianico per i rossi', 'Fiano per i bianchi e Primitivo per i rossi'],
        curiosity: 'Coltivati su terrazzamenti vulcanici a picco sul mare, rappresentano l’identità enologica dell’intero comprensorio flegreo.',
      },
      {
        q: 'Quale percentuale minima di uva Falanghina impone il disciplinare per poter etichettare un vino come "Campi Flegrei DOC Falanghina"?',
        options: ['Almeno il 90%', 'Almeno il 50%', 'Almeno il 75%'],
        curiosity: 'Il disciplinare prevede almeno il 90% di Falanghina, lasciando al massimo un 10% ad altre uve bianche autorizzate della zona.',
      },
      {
        q: 'Perché il vitigno rosso Piedirosso è chiamato in dialetto flegreo "Per’ ’e palummo"?',
        options: ['Perché il raspo maturo ha un colore rosso intenso simile alla zampa di un colombo', 'Perché i grappoli hanno la forma di un’ala', 'Perché matura solo quando arrivano i colombi migratori'],
        curiosity: 'Questo vitigno antichissimo, già noto ai Romani come Palumbina, regala rossi profumati di frutti rossi e note minerali.',
      },
      {
        q: 'Perché nei vigneti sabbiosi dei Campi Flegrei sopravvivono ancora rarissime viti ultracentenarie "a piede franco"?',
        options: ['Perché il suolo sabbioso-vulcanico ha impedito alla fillossera di sopravvivere', 'Perché la salsedine marina elimina tutti i funghi', 'Perché vengono potate ogni sei mesi'],
        curiosity: 'Mentre l’insetto della fillossera distrusse quasi tutti i vigneti europei nell’Ottocento, la sabbia vulcanica flegrea protesse le radici originarie.',
      },
      {
        q: 'Quale abbinamento gastronomico flegreo esalta al meglio la freschezza e la sapidità vulcanica della Falanghina dei Campi Flegrei DOC?',
        options: ['Frutti di mare, pesce all’acqua pazza e fritture di paranza', 'Selvaggina in salmì e formaggi erborinati stagionati', 'Cioccolato fondente al 90%'],
        curiosity: 'La spiccata mineralità data dai terreni vulcanici sgrassa il palato e accompagna alla perfezione ogni piatto di mare.',
        jolly: true,
      },
    ],
  },
  {
    id: 6,
    title: 'Pasticceria Flegrea e Spirito Flegrea Food Lovers',
    subtitle: 'Dolci della tradizione montese, eventi e cultura',
    questions: [
      {
        q: 'A differenza del rustico salato napoletano, come si presenta il tradizionale Casatiello Montese?',
        options: ['Un dolce alto lievitato con agrumi, cannella e liquore Strega, coperto di glassa bianca', 'Una crostata bassa con marmellata di amarene', 'Una sfogliatella riccia ripiena di cioccolato'],
        curiosity: 'A Monte di Procida il casatiello pasquale è un lievitato dolce profumatissimo, decorato con glassa lucida e confettini colorati.',
      },
      {
        q: 'Che cos’è il "criscito" utilizzato nella lunga lavorazione del Casatiello Dolce Montese?',
        options: ['Il lievito madre naturale rinfrescato più volte', 'Lo stampo di rame stagnato in cui si cuoce il dolce', 'Lo sciroppo di zucchero per bagnare l’impasto'],
        curiosity: 'La fermentazione lenta con criscito (fino a 24–48 ore) regala al casatiello montese una mollica soffice, filante e digeribile.',
      },
      {
        q: 'Nella pasticceria tradizionale montese, cosa si indica con il termine "naspro"?',
        options: ['La glassa bianca lucida a base di albume, zucchero a velo e limone stesa sul casatiello', 'La scorza d’arancia candita tritata nell’impasto', 'La granella di nocciole tostate in superficie'],
        curiosity: 'Il naspro va steso sul casatiello completamente freddo affinché resti bianco e brillante prima di applicare i confettini.',
      },
      {
        q: 'Da quali elementi è composta la celebre "Lingua di Bue" (o Lingua Procidana), dolce simbolo della pasticceria isolana e flegrea?',
        options: ['Due sfoglie croccanti zuccherate che racchiudono crema pasticcera al limone', 'Pasta frolla al cacao con ricotta e canditi', 'Pan di Spagna imbevuto nel rum con panna montata'],
        curiosity: 'Deve il nome alla sua forma allungata ed è uno dei dolci più amati a colazione tra Procida e Monte di Procida.',
      },
      {
        q: 'Qual è la missione principale dell’associazione Flegrea Food Lovers nata a Monte di Procida?',
        options: ['Valorizzare e tramandare i piatti, i vini e le tradizioni dei Campi Flegrei', 'Produrre elettrodomestici professionali da cucina', 'Organizzare gare automobilistiche sul lungomare'],
        curiosity: 'Tra sfide culinarie come Scarolando, eventi sulla pasticceria flegrea e degustazioni, unisce la comunità nel segno del gusto!',
        jolly: true,
      },
    ],
  },
];

/* Stato runtime */
let quizState = loadQuizState();
let leaderboardCache = [];
let activeTimerId = null;
let activeCountdownId = null;
let currentChapterIdx = 0;
let currentQuestionIdx = 0;
let currentChapterScore = 0;
let questionStartTime = 0;
let questionAnswered = false;

function generateUUID() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'ffl-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
}

function loadQuizState() {
  const savedNick = localStorage.getItem(STORAGE_NICK_KEY) || '';
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        playerId: parsed.playerId || generateUUID(),
        nickname: parsed.nickname || savedNick,
        completedChapters: Array.isArray(parsed.completedChapters) ? parsed.completedChapters : [],
        chapterScores: parsed.chapterScores && typeof parsed.chapterScores === 'object' ? parsed.chapterScores : {},
        totalScore: Number(parsed.totalScore) || 0,
      };
    }
  } catch (err) {}
  return {
    playerId: generateUUID(),
    nickname: savedNick,
    completedChapters: [],
    chapterScores: {},
    totalScore: 0,
  };
}

function saveQuizState() {
  try {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(quizState));
    if (quizState.nickname) {
      localStorage.setItem(STORAGE_NICK_KEY, quizState.nickname);
    }
  } catch (err) {}
  updateTriggerBadge();
}

function stopAllTimers() {
  if (activeTimerId) {
    cancelAnimationFrame(activeTimerId);
    activeTimerId = null;
  }
  if (activeCountdownId) {
    clearInterval(activeCountdownId);
    activeCountdownId = null;
  }
}

async function fetchLeaderboard(maxRows = 10) {
  if (!isFirebaseConfigured() || !db) return [];
  try {
    const q = query(collection(db, 'quiz_leaderboard'), orderBy('score', 'desc'), limit(maxRows));
    const snap = await getDocs(q);
    const rows = [];
    snap.forEach((docSnap) => rows.push({ id: docSnap.id, ...docSnap.data() }));
    leaderboardCache = rows;
    return rows;
  } catch (err) {
    return leaderboardCache;
  }
}

async function syncScoreToFirestore() {
  if (!isFirebaseConfigured() || !db || !quizState.nickname) return;
  try {
    await setDoc(
      doc(db, 'quiz_leaderboard', quizState.playerId),
      {
        nickname: quizState.nickname,
        score: quizState.totalScore,
        chaptersCompleted: quizState.completedChapters.length,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    // Graceful fallback: progressi comunque salvati in localStorage
  }
}

function updateTriggerBadge() {
  // Il pulsante flottante è stato rimosso: il quiz si avvia solo dalla
  // sezione in home (#quizHomeBtn). Aggiorna testo e progresso lì.
  const homeBtn = document.getElementById('quizHomeBtn');
  if (!homeBtn) return;
  const doneCount = quizState.completedChapters.length;
  const label = document.getElementById('quizHomeBtnLabel');
  const progress = document.getElementById('quizHomeProgress');
  if (doneCount >= QUIZ_CHAPTERS.length) {
    if (label) label.textContent = 'Rigioca a Flegrea Quiz';
    if (progress) progress.textContent = `Completato! ${quizState.totalScore} pt totali — rigioca da capo o migliora il punteggio.`;
  } else if (doneCount > 0) {
    if (label) label.textContent = `Riprendi Flegrea Quiz — Capitolo ${doneCount + 1}`;
    if (progress) progress.textContent = `${doneCount} di ${QUIZ_CHAPTERS.length} capitoli completati • ${quizState.totalScore} pt — il progresso è salvato.`;
  } else {
    if (label) label.textContent = 'Avvia Flegrea Quiz';
    if (progress) progress.textContent = 'Il tuo progresso viene salvato: puoi riprendere da dove eri rimasto.';
  }
}

function createTriggerAndModal() {
  // Niente più pulsante flottante in basso a sinistra: il quiz si apre
  // solo dal tasto "Avvia Flegrea Quiz" nella sezione in home (index.html).
  // Sulle altre pagine pubbliche non compare più nulla.
  if (document.getElementById('quizModal')) return;

  const modal = document.createElement('div');
  modal.id = 'quizModal';
  modal.className = 'quiz-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Il Quizzettone dei Campi Flegrei');
  modal.hidden = true;
  modal.innerHTML = `
    <div class="quiz-modal__backdrop" id="quizBackdrop"></div>
    <div class="quiz-modal__dialog">
      <button type="button" class="quiz-modal__close" id="quizCloseBtn" aria-label="Chiudi Quizzettone">&times;</button>
      <div id="quizScreen"></div>
    </div>
  `;
  document.body.appendChild(modal);

  modal.querySelector('#quizCloseBtn').addEventListener('click', closeQuizModal);
  modal.querySelector('#quizBackdrop').addEventListener('click', closeQuizModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuizModal();
  });

  // Tasto in home (e qualsiasi altro elemento con data-quiz-open)
  document.getElementById('quizHomeBtn')?.addEventListener('click', openQuizModal);
  document.querySelectorAll('[data-quiz-open]').forEach((el) => {
    el.addEventListener('click', openQuizModal);
  });
  updateTriggerBadge();
}

function openQuizModal() {
  const modal = document.getElementById('quizModal');
  if (!modal) return;
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  renderWelcomeScreen();
}

function closeQuizModal() {
  stopAllTimers();
  const modal = document.getElementById('quizModal');
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = '';
}

async function renderWelcomeScreen() {
  stopAllTimers();
  const screen = document.getElementById('quizScreen');
  if (!screen) return;

  const allDone = quizState.completedChapters.length >= QUIZ_CHAPTERS.length;
  const nextChapterNum = Math.min(QUIZ_CHAPTERS.length, quizState.completedChapters.length + 1);
  const rows = await fetchLeaderboard(allDone ? 10 : 3);

  const podiumHtml = rows.length
    ? rows
        .map((r, idx) => {
          const rank = idx + 1;
          const medalClass = rank <= 3 ? `quiz-medal--${rank}` : 'quiz-medal--other';
          const isMe = r.id === quizState.playerId;
          return `
            <li class="quiz-podium__item">
              <div class="quiz-podium__left">
                <span class="quiz-medal ${medalClass}">${rank}°</span>
                <span class="quiz-podium__name">${escapeHtml(r.nickname || 'Anonimo')}</span>
                ${isMe ? '<span class="quiz-tu-badge">Tu</span>' : ''}
              </div>
              <span class="quiz-podium__score">${Number(r.score) || 0} pt</span>
            </li>
          `;
        })
        .join('')
    : '<li class="quiz-podium__item"><span>Nessun punteggio ancora registrato. Sii il primo!</span></li>';

  screen.innerHTML = `
    <span class="quiz-eyebrow">Sfida Gastronomica Flegrea</span>
    <h2 class="quiz-title">Il Quizzettone dei Campi Flegrei</h2>

    <div class="quiz-pills">
      <span class="quiz-pill">15s a domanda</span>
      <span class="quiz-pill">Jolly x2</span>
      <span class="quiz-pill">6 Capitoli</span>
    </div>

    <div class="quiz-podium">
      <h3 class="quiz-podium__title">${allDone ? 'Classifica Top 10' : 'Podio Top 3'}</h3>
      <ul class="quiz-podium__list">${podiumHtml}</ul>
    </div>

    ${
      allDone
        ? `
      <div class="quiz-summary__score-box" style="margin-top: 0;">
        <div class="quiz-summary__stat" style="grid-column: 1 / -1;">
          <span class="quiz-summary__stat-label">Il tuo punteggio finale</span>
          <span class="quiz-summary__stat-val">${quizState.totalScore} pt</span>
        </div>
      </div>
      <div class="quiz-actions-col">
        <button type="button" class="btn btn--secondary btn--sm" id="quizResetBtn">Rigioca da capo</button>
      </div>
    `
        : `
      <div class="quiz-form-group">
        <label for="quizNicknameInput" class="quiz-label">Il tuo Nickname (per la classifica)</label>
        <input
          type="text"
          id="quizNicknameInput"
          class="quiz-input"
          maxlength="20"
          placeholder="Es. MarioMDP"
          value="${escapeHtml(quizState.nickname)}"
        >
      </div>
      <div class="quiz-actions-col">
        <button type="button" class="btn btn--primary" id="quizStartBtn">
          <span>${quizState.completedChapters.length > 0 ? `Riprendi dal Capitolo ${nextChapterNum}` : 'Inizia il Capitolo 1'}</span>
        </button>
      </div>
    `
    }
  `;

  if (allDone) {
    screen.querySelector('#quizResetBtn')?.addEventListener('click', () => {
      if (!confirm('Vuoi azzerare i tuoi progressi locali e ricominciare dal Capitolo 1?')) return;
      quizState.completedChapters = [];
      quizState.chapterScores = {};
      quizState.totalScore = 0;
      saveQuizState();
      renderWelcomeScreen();
    });
  } else {
    const startBtn = screen.querySelector('#quizStartBtn');
    const nickInput = screen.querySelector('#quizNicknameInput');
    startBtn?.addEventListener('click', () => {
      const nick = (nickInput?.value || '').trim().slice(0, 20);
      if (!nick) {
        nickInput?.focus();
        return;
      }
      quizState.nickname = nick;
      saveQuizState();
      startChapterCountdown(nextChapterNum - 1);
    });
  }
}

function startChapterCountdown(chapterIdx) {
  stopAllTimers();
  currentChapterIdx = chapterIdx;
  currentQuestionIdx = 0;
  currentChapterScore = 0;

  const chapter = QUIZ_CHAPTERS[chapterIdx];
  const screen = document.getElementById('quizScreen');
  if (!chapter || !screen) return;

  let sec = 3;
  screen.innerHTML = `
    <div class="quiz-countdown">
      <div class="quiz-countdown__chapter">Capitolo ${chapter.id} di ${QUIZ_CHAPTERS.length}</div>
      <h2 class="quiz-countdown__title">${escapeHtml(chapter.title)}</h2>
      <div class="quiz-countdown__num" id="quizCdNum">${sec}</div>
      <p class="quiz-countdown__sub">${escapeHtml(chapter.subtitle)}</p>
    </div>
  `;

  activeCountdownId = setInterval(() => {
    sec -= 1;
    const numEl = document.getElementById('quizCdNum');
    if (sec <= 0) {
      clearInterval(activeCountdownId);
      activeCountdownId = null;
      renderQuestionScreen();
    } else if (numEl) {
      numEl.textContent = String(sec);
    }
  }, 1000);
}

function renderQuestionScreen() {
  stopAllTimers();
  const chapter = QUIZ_CHAPTERS[currentChapterIdx];
  const qObj = chapter?.questions[currentQuestionIdx];
  const screen = document.getElementById('quizScreen');
  if (!qObj || !screen) return;

  questionAnswered = false;
  const isJolly = Boolean(qObj.jolly);

  // Mescola le 3 opzioni mantenendo traccia di quella corretta (indice 0 nel dataset)
  const indexedOptions = qObj.options.map((text, idx) => ({ text, isCorrect: idx === 0 }));
  for (let i = indexedOptions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indexedOptions[i], indexedOptions[j]] = [indexedOptions[j], indexedOptions[i]];
  }

  screen.innerHTML = `
    <div class="quiz-hud">
      <span>Capitolo ${chapter.id}/6 &bull; Domanda ${currentQuestionIdx + 1}/5</span>
      <span>Punti: ${quizState.totalScore + currentChapterScore}</span>
    </div>

    <div class="quiz-timer-track">
      <div class="quiz-timer-bar" id="quizTimerBar"></div>
    </div>

    <div class="quiz-question-card ${isJolly ? 'quiz-question-card--jolly' : ''}" id="quizQuestionCard">
      ${isJolly ? '<span class="quiz-jolly-badge">&#9733; DOMANDA JOLLY &bull; PUNTI x2</span>' : ''}
      <p class="quiz-question-text">${escapeHtml(qObj.q)}</p>
    </div>

    <div class="quiz-options" id="quizOptions">
      ${indexedOptions
        .map(
          (opt, idx) => `
        <button type="button" class="quiz-option-btn" data-opt-idx="${idx}" data-correct="${opt.isCorrect}">
          ${escapeHtml(opt.text)}
        </button>
      `
        )
        .join('')}
    </div>

    <div id="quizFeedbackArea" hidden></div>
  `;

  const optionBtns = Array.from(screen.querySelectorAll('.quiz-option-btn'));
  optionBtns.forEach((btn) => {
    btn.addEventListener('click', () => handleAnswer(btn, optionBtns, qObj));
  });

  questionStartTime = performance.now();
  const timerBar = document.getElementById('quizTimerBar');
  const tickTimer = (now) => {
    if (questionAnswered) return;
    const elapsed = now - questionStartTime;
    const remaining = Math.max(0, QUESTION_DURATION_MS - elapsed);
    const ratio = remaining / QUESTION_DURATION_MS;
    if (timerBar) {
      timerBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      timerBar.classList.toggle('is-warning', remaining <= 6000 && remaining > 3000);
      timerBar.classList.toggle('is-danger', remaining <= 3000);
    }
    if (remaining <= 0) {
      handleAnswer(null, optionBtns, qObj);
      return;
    }
    activeTimerId = requestAnimationFrame(tickTimer);
  };
  activeTimerId = requestAnimationFrame(tickTimer);
}

function triggerJollyConfetti(cardEl) {
  if (!cardEl || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const confetti = document.createElement('div');
  confetti.className = 'quiz-confetti';
  const colors = ['#472235', '#D96B14', '#D49A2A', '#FAF6F0'];
  for (let i = 0; i < 16; i++) {
    const span = document.createElement('span');
    const angle = (i / 16) * Math.PI * 2;
    const dist = 60 + Math.random() * 55;
    span.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
    span.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist)}px`);
    span.style.backgroundColor = colors[i % colors.length];
    confetti.appendChild(span);
  }
  cardEl.appendChild(confetti);
}

function handleAnswer(selectedBtn, optionBtns, qObj) {
  if (questionAnswered) return;
  questionAnswered = true;
  stopAllTimers();

  const remainingMs = Math.max(0, QUESTION_DURATION_MS - (performance.now() - questionStartTime));
  const isCorrect = selectedBtn ? selectedBtn.dataset.correct === 'true' : false;
  const multiplier = qObj.jolly ? 2 : 1;

  let earned = 0;
  if (isCorrect) {
    const speedBonus = Math.round((remainingMs / QUESTION_DURATION_MS) * 50);
    earned = (100 + speedBonus) * multiplier;
    currentChapterScore += earned;
  }

  optionBtns.forEach((btn) => {
    btn.disabled = true;
    if (btn.dataset.correct === 'true') {
      btn.classList.add('is-correct');
    } else if (btn === selectedBtn && !isCorrect) {
      btn.classList.add('is-wrong');
    }
  });

  if (isCorrect && qObj.jolly) {
    triggerJollyConfetti(document.getElementById('quizQuestionCard'));
  }

  const feedbackArea = document.getElementById('quizFeedbackArea');
  if (feedbackArea) {
    const isLastQuestion = currentQuestionIdx >= 4;
    feedbackArea.hidden = false;
    feedbackArea.innerHTML = `
      ${earned > 0 ? `<span class="quiz-points-pop">+${earned} punti!</span>` : ''}
      <div class="quiz-curiosity">${escapeHtml(qObj.curiosity)}</div>
      <button type="button" class="btn btn--primary" id="quizNextBtn" style="width: 100%;">
        <span>${isLastQuestion ? 'Vedi risultato capitolo &rarr;' : 'Prossima domanda &rarr;'}</span>
      </button>
    `;
    feedbackArea.querySelector('#quizNextBtn')?.addEventListener('click', () => {
      if (isLastQuestion) {
        finishChapter();
      } else {
        currentQuestionIdx += 1;
        renderQuestionScreen();
      }
    });
  }
}

async function finishChapter() {
  const chapter = QUIZ_CHAPTERS[currentChapterIdx];
  if (!chapter) return;

  if (!quizState.completedChapters.includes(chapter.id)) {
    quizState.completedChapters.push(chapter.id);
  }
  quizState.chapterScores[chapter.id] = Math.max(
    Number(quizState.chapterScores[chapter.id]) || 0,
    currentChapterScore
  );
  quizState.totalScore = Object.values(quizState.chapterScores).reduce((sum, v) => sum + (Number(v) || 0), 0);
  saveQuizState();

  await syncScoreToFirestore();
  const rows = await fetchLeaderboard(50);
  const rankIdx = rows.findIndex((r) => r.id === quizState.playerId);
  const rankText = rankIdx !== -1 ? `${rankIdx + 1}° posto` : 'In aggiornamento';

  const isFinalChapter = chapter.id >= QUIZ_CHAPTERS.length;
  const screen = document.getElementById('quizScreen');
  if (!screen) return;

  screen.innerHTML = `
    <div class="quiz-summary">
      <span class="quiz-eyebrow">Capitolo ${chapter.id} Completato</span>
      <h2 class="quiz-title">${escapeHtml(chapter.title)}</h2>

      <div class="quiz-summary__score-box">
        <div class="quiz-summary__stat">
          <span class="quiz-summary__stat-label">Punti capitolo</span>
          <span class="quiz-summary__stat-val">+${currentChapterScore}</span>
        </div>
        <div class="quiz-summary__stat">
          <span class="quiz-summary__stat-label">Totale cumulativo</span>
          <span class="quiz-summary__stat-val">${quizState.totalScore}</span>
        </div>
      </div>

      <p style="font-size: 0.9rem; color: var(--color-text-muted); margin-bottom: 1rem;">
        Posizione in classifica: <strong>${escapeHtml(rankText)}</strong>
      </p>

      <div class="quiz-actions-col">
        <button type="button" class="btn btn--primary" id="quizContinueBtn">
          <span>${isFinalChapter ? 'Vedi Classifica Finale' : `Continua al Capitolo ${chapter.id + 1} &rarr;`}</span>
        </button>
        <button type="button" class="btn btn--secondary btn--sm" id="quizSaveExitBtn">
          <span>Salva e fermati qui</span>
        </button>
      </div>
    </div>
  `;

  screen.querySelector('#quizContinueBtn')?.addEventListener('click', () => {
    if (isFinalChapter) {
      renderWelcomeScreen();
    } else {
      startChapterCountdown(currentChapterIdx + 1);
    }
  });

  screen.querySelector('#quizSaveExitBtn')?.addEventListener('click', closeQuizModal);
}

document.addEventListener('DOMContentLoaded', () => {
  createTriggerAndModal();
});
