/* ============================================================
   RunVision — aplicativo standalone em JavaScript puro.
   Sem frameworks e sem backend: o estado (perfil, plano,
   treinos concluídos e medidas) fica no localStorage.
   ============================================================ */
"use strict";

/* ---------- Constantes e estado ---------- */

const STORAGE_KEY = "runvision:v1";
const LOGO_SRC = "assets/logo-aguia.webp";

const GOAL_LABELS = {
  definir: "Emagrecer / definir",
  massa: "Ganhar massa muscular",
  forca: "Ficar mais forte",
  velocidade: "Ficar mais rápido",
  prova5: "Prova de 5 km",
  prova10: "Prova de 10 km",
  prova21: "Meia-maratona (21 km)",
  prova42: "Maratona (42 km)",
  saude: "Saúde e disposição"
};

const EQUIPMENT_LABELS = {
  academia: "Academia completa",
  halteres: "Halteres em casa",
  corporal: "Peso corporal",
  parque: "Parque/rua + casa"
};

const LEVEL_LABELS = {
  iniciante: "Começando agora",
  voltando: "Voltando depois de uma pausa",
  intermediario: "Já treino com regularidade",
  avancado: "Avançado"
};

const app = document.getElementById("app");

/* Estado global carregado do navegador. */
let state = loadState();
/* Respostas do formulário em andamento (não persistem até gerar o plano). */
let answers = {};
let currentStep = 0;

function defaultState() {
  return { athlete: null, plan: null, completed: {}, measurements: [] };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return Object.assign(defaultState(), parsed);
  } catch (error) {
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    /* Se o navegador bloquear o armazenamento, o app continua em memória. */
  }
}

/* ---------- Utilidades ---------- */

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function parseNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(String(value).replace(",", "."));
  return Number.isFinite(number) ? number : null;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function formatNumber(value, decimals) {
  if (value === null || value === undefined) return "—";
  return Number(value).toLocaleString("pt-BR", {
    minimumFractionDigits: decimals || 0,
    maximumFractionDigits: decimals || 0
  });
}

function todayKey(date) {
  const d = date || new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + month + "-" + day;
}

function dateFromKey(key) {
  const parts = key.split("-").map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function addDays(key, days) {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + days);
  return todayKey(date);
}

function diffDays(fromKey, toKey) {
  const ms = dateFromKey(toKey) - dateFromKey(fromKey);
  return Math.round(ms / 86400000);
}

function formatDate(key) {
  return dateFromKey(key).toLocaleDateString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric"
  });
}

const WEEKDAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const WEEKDAY_LONG = ["domingo", "segunda-feira", "terça-feira", "quarta-feira",
  "quinta-feira", "sexta-feira", "sábado"];

function weekdayShort(key) { return WEEKDAY_SHORT[dateFromKey(key).getDay()]; }
function weekdayLong(key) { return WEEKDAY_LONG[dateFromKey(key).getDay()]; }

/* Ritmo em segundos por km -> "6:40/km". */
function formatPace(secondsPerKm) {
  const total = Math.round(secondsPerKm);
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return minutes + ":" + seconds + "/km";
}

function focusHeading() {
  const heading = app.querySelector("[data-focus]");
  if (heading) {
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}

function topbarHtml() {
  return `
    <header class="topbar">
      <img class="topbar-logo" src="${LOGO_SRC}" alt="">
      <div class="topbar-name">Run<span>Vision</span></div>
      <button type="button" class="btn btn-ghost btn-small" data-action="open-profile">Perfil</button>
      <button type="button" class="btn btn-ghost btn-small" data-action="new-plan">Novo plano</button>
    </header>`;
}

/* ============================================================
   Geração do plano híbrido (regras, sem IA externa)
   ============================================================ */

/* Exercícios por equipamento e foco. [nome, séries base, repetições] */
const EXERCISES = {
  academia: {
    superior: [
      ["Supino reto", 3, "8–12"], ["Puxada alta", 3, "8–12"],
      ["Desenvolvimento com halteres", 3, "10–12"], ["Remada baixa", 3, "10–12"],
      ["Rosca direta", 2, "12–15"], ["Tríceps na polia", 2, "12–15"]
    ],
    inferior: [
      ["Agachamento livre ou no smith", 3, "8–10"], ["Leg press", 3, "10–12"],
      ["Mesa flexora", 3, "10–12"], ["Cadeira extensora", 2, "12–15"],
      ["Panturrilha em pé", 3, "12–15"], ["Prancha", 3, "40 s"]
    ],
    corpoTodo: [
      ["Agachamento goblet", 3, "10–12"], ["Supino com halteres", 3, "8–12"],
      ["Puxada alta", 3, "8–12"], ["Levantamento terra romeno", 3, "10–12"],
      ["Desenvolvimento", 2, "10–12"], ["Prancha", 3, "40 s"]
    ]
  },
  halteres: {
    superior: [
      ["Supino com halteres no chão", 3, "8–12"], ["Remada unilateral", 3, "10–12"],
      ["Desenvolvimento com halteres", 3, "10–12"], ["Flexão de braços", 3, "10–15"],
      ["Rosca alternada", 2, "12–15"], ["Tríceps testa com halter", 2, "12–15"]
    ],
    inferior: [
      ["Agachamento goblet", 3, "10–12"], ["Afundo com halteres", 3, "10 por perna"],
      ["Levantamento terra romeno", 3, "10–12"], ["Elevação de quadril", 3, "12–15"],
      ["Panturrilha unilateral", 3, "12–15"], ["Prancha", 3, "40 s"]
    ],
    corpoTodo: [
      ["Agachamento goblet", 3, "10–12"], ["Supino com halteres no chão", 3, "8–12"],
      ["Remada unilateral", 3, "10–12"], ["Levantamento terra romeno", 3, "10–12"],
      ["Desenvolvimento com halteres", 2, "10–12"], ["Prancha", 3, "40 s"]
    ]
  },
  corporal: {
    superior: [
      ["Flexão de braços", 4, "8–15"], ["Remada invertida na mesa", 3, "10–15"],
      ["Flexão pike (ombros)", 3, "8–12"], ["Mergulho entre cadeiras", 3, "10–15"],
      ["Superman", 2, "12–15"], ["Prancha", 3, "40 s"]
    ],
    inferior: [
      ["Agachamento livre", 4, "15–20"], ["Afundo alternado", 3, "12 por perna"],
      ["Elevação de quadril unilateral", 3, "12 por perna"],
      ["Agachamento búlgaro", 3, "10 por perna"],
      ["Panturrilha em pé", 3, "15–20"], ["Ponte de glúteo", 3, "15"]
    ],
    corpoTodo: [
      ["Agachamento livre", 3, "15–20"], ["Flexão de braços", 3, "8–15"],
      ["Remada invertida na mesa", 3, "10–15"], ["Afundo alternado", 3, "10 por perna"],
      ["Elevação de quadril", 3, "15"], ["Prancha", 3, "40 s"]
    ]
  },
  parque: {
    superior: [
      ["Flexão de braços", 4, "8–15"], ["Barra fixa ou remada na barra baixa", 3, "6–12"],
      ["Flexão pike (ombros)", 3, "8–12"], ["Mergulho no banco", 3, "10–15"],
      ["Superman", 2, "12–15"], ["Prancha", 3, "40 s"]
    ],
    inferior: [
      ["Agachamento livre", 4, "15–20"], ["Subida no banco", 3, "10 por perna"],
      ["Afundo alternado", 3, "12 por perna"], ["Agachamento búlgaro no banco", 3, "10 por perna"],
      ["Panturrilha no degrau", 3, "15–20"], ["Elevação de quadril", 3, "15"]
    ],
    corpoTodo: [
      ["Agachamento livre", 3, "15–20"], ["Flexão de braços", 3, "8–15"],
      ["Barra fixa ou remada na barra baixa", 3, "6–12"], ["Afundo alternado", 3, "10 por perna"],
      ["Subida no banco", 2, "10 por perna"], ["Prancha", 3, "40 s"]
    ]
  }
};

/*
 * Estrutura semanal por dias disponíveis.
 * Índices: 0 = segunda ... 6 = domingo.
 * Regra importante: perna pesada nunca cai na véspera da corrida longa.
 */
function weeklyTemplate(daysPerWeek, goal) {
  const strengthFocus = goal === "massa" || goal === "forca";
  const templates = {
    2: { 2: "corpoTodo", 5: "longa" },
    3: strengthFocus
      ? { 0: "superior", 2: "inferior", 5: "longa" }
      : { 0: "corpoTodo", 3: "leve", 5: "longa" },
    4: { 0: "superior", 1: "leve", 3: "inferior", 5: "longa" },
    5: { 0: "superior", 1: "leve", 2: "inferior", 4: "superior", 5: "longa" },
    6: { 0: "superior", 1: "leve", 2: "inferior", 3: "recuperacao", 4: "superior", 5: "longa" }
  };
  return templates[daysPerWeek] || templates[4];
}

/* Estima ritmos a partir da maior distância sem parar (e tempo, se houver). */
function estimatePaces(a) {
  const distance = a.longestRunKm || 0;
  const minutes = a.longestRunMinutes || null;
  let basePace;
  let estimated = false;

  if (distance >= 1 && minutes) {
    basePace = (minutes * 60) / distance;
  } else {
    estimated = true;
    const byLevel = { iniciante: 450, voltando: 420, intermediario: 390, avancado: 345 };
    basePace = byLevel[a.level] || 420;
    if (a.physique === "sobrepeso") basePace += 30;
    if (a.physique === "atletico") basePace -= 20;
  }

  return {
    estimated,
    easy: basePace + 75,       /* corrida leve: conversável */
    long: basePace + 90,       /* corrida longa: ainda mais solta */
    quality: Math.max(basePace - 10, 210) /* tiros curtos controlados */
  };
}

/* Distância inicial da corrida longa, com progressão segura. */
function baseLongDistance(a) {
  const longest = a.longestRunKm || 0;
  let base;
  if (longest <= 0) base = 2;
  else if (longest <= 3) base = Math.max(2.5, longest * 1.1);
  else if (longest <= 5) base = 5;
  else if (longest <= 10) base = longest * 0.8;
  else base = longest * 0.75;

  if (a.goal === "massa" || a.goal === "forca") base = Math.min(base, 6);
  if (a.goal === "saude") base = Math.min(base, 8);
  if (a.pain) base = Math.min(base, 5);
  return round1(base);
}

function buildStrengthDay(a, focus, week) {
  const pool = (EXERCISES[a.equipment] || EXERCISES.corporal)[focus];
  const levelSets = { iniciante: -1, voltando: 0, intermediario: 0, avancado: 1 };
  const goalSets = (a.goal === "massa" || a.goal === "forca") ? 1 : 0;
  const weekSets = week === 4 ? -1 : (week === 3 ? 1 : 0); /* semana 4 = descarga */
  const maxExercises = a.minutesPerSession <= 30 ? 4 : (a.minutesPerSession >= 75 ? 6 : 5);

  const exercises = pool.slice(0, maxExercises).map(function (item) {
    let sets = item[1] + (levelSets[a.level] || 0) + goalSets + weekSets;
    sets = Math.max(2, Math.min(5, sets));
    let reps = item[2];
    if (a.goal === "forca" && focus !== "corpoTodo") reps = "5–8";
    return { name: item[0], sets: sets, reps: reps };
  });

  const titles = {
    superior: "Musculação — membros superiores",
    inferior: "Musculação — membros inferiores",
    corpoTodo: "Musculação — corpo todo"
  };

  return {
    type: "forca",
    title: titles[focus],
    durationMinutes: a.minutesPerSession,
    exercises: exercises,
    notes: week === 4
      ? "Semana de descarga: uma série a menos e cargas leves. Termine todas as séries com 3–4 repetições de reserva."
      : "Termine as séries com 2–3 repetições de reserva. Quando fechar o topo da faixa em todas as séries com boa técnica, suba a carga na próxima semana."
  };
}

function buildRunDay(a, kind, week, paces, longBase) {
  const progression = [1, 1.1, 1.2, 0.75][week - 1]; /* sobe e descarrega na 4ª */
  const lowImpact = Boolean(a.pain);

  if (kind === "longa") {
    const distance = round1(longBase * progression);
    return {
      type: "corrida",
      title: "Corrida longa leve",
      durationMinutes: Math.round(distance * paces.long / 60),
      run: { distanceKm: distance, paceSeconds: paces.long, kind: "longa" },
      exercises: [],
      notes: lowImpact
        ? "Ritmo bem leve, podendo alternar trote e caminhada. Se a dor aumentar durante ou depois, pare e procure um profissional de saúde."
        : "Ritmo conversável do início ao fim. Se precisar, alterne trote e caminhada sem culpa: o objetivo é completar leve."
    };
  }

  if (kind === "recuperacao") {
    const distance = round1(Math.max(2, longBase * 0.4 * progression));
    return {
      type: "corrida",
      title: "Corrida de recuperação + mobilidade",
      durationMinutes: Math.round(distance * paces.easy / 60) + 10,
      run: { distanceKm: distance, paceSeconds: paces.easy, kind: "recuperacao" },
      exercises: [
        { name: "Mobilidade de quadril e tornozelo", sets: 2, reps: "8 por lado" },
        { name: "Alongamento leve de panturrilha e posterior", sets: 2, reps: "30 s" }
      ],
      notes: "Bem leve, só para soltar as pernas. Sem forçar ritmo."
    };
  }

  /* Corrida leve; a partir da 2ª semana ganha acelerações curtas
     (exceto quando há dor/limitação ou objetivo de massa/força). */
  const distance = round1(Math.max(2, longBase * 0.6 * progression));
  const withStrides = week >= 2 && !lowImpact &&
    a.goal !== "massa" && a.goal !== "forca" && a.level !== "iniciante";
  const exercises = withStrides
    ? [{ name: "Acelerações curtas no final (forte, sem sprint máximo)", sets: week === 4 ? 3 : 5, reps: "20 s" }]
    : [];

  return {
    type: "corrida",
    title: withStrides ? "Corrida leve + acelerações" : "Corrida leve",
    durationMinutes: Math.round(distance * paces.easy / 60),
    run: { distanceKm: distance, paceSeconds: paces.easy, kind: "leve" },
    exercises: exercises,
    notes: withStrides
      ? "Corrida conversável e, no final, acelerações de 20 segundos a cerca de " +
        formatPace(paces.quality) + ", com 1 minuto de trote leve entre elas."
      : "Ritmo conversável: você deve conseguir falar frases completas correndo."
  };
}

function buildRestDay() {
  return {
    type: "descanso",
    title: "Descanso",
    durationMinutes: 0,
    exercises: [],
    notes: "Descanso também é treino: durma bem, hidrate-se e, se quiser, faça uma caminhada leve."
  };
}

/* Estimativas de energia, proteína e água (valores de referência). */
function estimateNutrition(a) {
  const heightCm = a.heightCm;
  const weight = a.weightKg;
  let bmr;
  if (a.sex === "feminino") bmr = 10 * weight + 6.25 * heightCm - 5 * a.age - 161;
  else if (a.sex === "masculino") bmr = 10 * weight + 6.25 * heightCm - 5 * a.age + 5;
  else bmr = 10 * weight + 6.25 * heightCm - 5 * a.age - 78;

  const activity = 1.35 + a.daysPerWeek * 0.06;
  let calories = bmr * activity;

  if (a.goal === "definir") calories -= 400;
  else if (a.goal === "massa") calories += 300;
  else if (a.goal === "forca") calories += 150;
  else if (a.goal === "saude" && a.physique === "sobrepeso") calories -= 250;

  const floor = a.sex === "feminino" ? 1400 : 1600;
  calories = Math.max(floor, Math.round(calories / 10) * 10);

  const proteinPerKg = (a.goal === "definir" || a.goal === "massa") ? 2 : 1.8;
  return {
    calories: calories,
    proteinGrams: Math.round(weight * proteinPerKg),
    waterLiters: round1(weight * 0.035)
  };
}

/* Monta o plano completo de 4 semanas (28 dias a partir de hoje). */
function generatePlan(a) {
  const paces = estimatePaces(a);
  const longBase = baseLongDistance(a);
  const template = weeklyTemplate(a.daysPerWeek, a.goal);
  const startKey = todayKey();
  const days = [];

  for (let offset = 0; offset < 28; offset++) {
    const dateKey = addDays(startKey, offset);
    const week = Math.floor(offset / 7) + 1;
    /* Converte domingo=0..sábado=6 para segunda=0..domingo=6. */
    const weekdayIndex = (dateFromKey(dateKey).getDay() + 6) % 7;
    const kind = template[weekdayIndex];

    let day;
    if (!kind) day = buildRestDay();
    else if (kind === "longa" || kind === "leve" || kind === "recuperacao") {
      day = buildRunDay(a, kind, week, paces, longBase);
    } else {
      day = buildStrengthDay(a, kind, week);
    }

    day.date = dateKey;
    day.week = week;
    days.push(day);
  }

  return {
    createdAt: new Date().toISOString(),
    startDate: startKey,
    paces: paces,
    nutrition: estimateNutrition(a),
    days: days
  };
}

/* ============================================================
   Tela de abertura
   ============================================================ */

function renderSplash() {
  app.innerHTML = `
    <section class="splash" aria-label="Abertura do RunVision">
      <div class="splash-logo-wrap">
        <img class="splash-logo" src="${LOGO_SRC}" alt="Logo do RunVision: cabeça de águia em laranja escuro">
      </div>
      <h1 class="splash-name" data-focus>Run<span>Vision</span></h1>
      <p class="splash-tagline">Corra. Levante. Evolua.</p>
      <button type="button" class="btn btn-primary btn-start" data-action="start">START</button>
    </section>`;
  focusHeading();
}

/* ============================================================
   Formulário interativo (uma pergunta por tela)
   ============================================================ */

const FORM_STEPS = [
  { id: "sex", type: "options", title: "Qual é o seu sexo?",
    hint: "Usamos isso só para estimar calorias e ritmos com mais precisão.",
    options: [
      ["feminino", "Feminino"], ["masculino", "Masculino"],
      ["outro", "Outro / prefiro não informar"]
    ] },
  { id: "age", type: "number", title: "Quantos anos você tem?",
    label: "Idade", unit: "anos", min: 12, max: 100, placeholder: "Ex.: 32" },
  { id: "heightCm", type: "height", title: "Qual é a sua altura?",
    label: "Altura", unit: "cm ou m", placeholder: "Ex.: 181 ou 1,81" },
  { id: "weightKg", type: "number", title: "Qual é o seu peso atual?",
    label: "Peso", unit: "kg", min: 35, max: 300, step: "0.1", placeholder: "Ex.: 82,5" },
  { id: "physique", type: "options", title: "Como é o seu físico hoje?",
    hint: "Sem julgamento: isso só calibra o ponto de partida do plano.",
    options: [
      ["magro", "Magro(a)", "Tenho dificuldade para ganhar peso"],
      ["atletico", "Atlético(a)", "Já tenho boa forma e condicionamento"],
      ["medio", "Na média", "Nem magro(a), nem acima do peso"],
      ["sobrepeso", "Acima do peso", "Quero reduzir gordura corporal"]
    ] },
  { id: "motivation", type: "motivation" },
  { id: "startingPoint", type: "startingPoint", title: "Qual é o seu ponto de partida?" },
  { id: "equipment", type: "options", title: "Que estrutura você tem para treinar?",
    options: [
      ["academia", "Academia completa", "Máquinas, barras e halteres"],
      ["halteres", "Halteres em casa", "Um par de halteres já resolve"],
      ["corporal", "Peso corporal", "Só o corpo, em qualquer lugar"],
      ["parque", "Parque/rua + casa", "Barras, bancos e espaço para correr"]
    ] },
  { id: "longestRun", type: "longestRun",
    title: "Qual foi a maior distância que você já correu sem parar?",
    hint: "Se nunca correu, deixe 0. O tempo é opcional, mas ajuda a calcular seus ritmos." },
  { id: "goal", type: "options", title: "Qual é o seu objetivo principal?",
    options: [
      ["definir", "Emagrecer / definir"],
      ["massa", "Ganhar massa muscular"],
      ["forca", "Ficar mais forte"],
      ["velocidade", "Ficar mais rápido"],
      ["prova5", "Completar uma prova de 5 km"],
      ["prova10", "Completar uma prova de 10 km"],
      ["prova21", "Completar uma meia-maratona (21 km)"],
      ["prova42", "Completar uma maratona (42 km)"],
      ["saude", "Saúde e disposição"]
    ] },
  { id: "secondaryGoals", type: "secondaryGoals" },
  { id: "missing", type: "missing",
    title: "O que falta para você atingir o corpo que deseja?",
    hint: "Marque tudo o que fizer sentido." },
  { id: "hybrid", type: "hybrid" }
];

const MISSING_OPTIONS = [
  ["constancia", "Constância nos treinos"],
  ["forca", "Mais força e massa muscular"],
  ["fôlego", "Mais fôlego para correr"],
  ["gordura", "Perder gordura, principalmente na barriga"],
  ["tempo", "Tempo na rotina"],
  ["orientacao", "Um plano claro para seguir"],
  ["sono", "Dormir melhor e ter mais energia"]
];

/* Metas secundárias exibidas conforme o objetivo principal. */
function secondaryGoalsFor(goal) {
  const map = {
    definir: ["Preservar e até ganhar massa muscular", "Correr mais longe sem cansar", "Mais disposição no dia a dia"],
    massa: ["Ficar mais forte nos exercícios básicos", "Manter o condicionamento correndo", "Postura e articulações mais resistentes"],
    forca: ["Mais massa muscular como consequência", "Fôlego para não travar entre as séries", "Corpo mais atlético no geral"],
    velocidade: ["Pernas mais fortes e explosivas", "Resistência para sustentar o ritmo", "Menos gordura corporal"],
    prova5: ["Completar os 5 km sem parar", "Pernas fortes para o final da prova", "Criar o hábito de treinar"],
    prova10: ["Sustentar o ritmo até o fim", "Força para proteger joelhos e quadril", "Recuperar mais rápido entre treinos"],
    prova21: ["Resistência para os quilômetros finais", "Força para manter a postura cansado(a)", "Confiança de quem treina com plano"],
    prova42: ["Base aeróbica sólida e progressiva", "Força para aguentar o volume semanal", "Disciplina de atleta de endurance"],
    saude: ["Mais energia e melhor sono", "Força para o dia a dia", "Condicionamento para correr sem sofrer"]
  };
  return map[goal] || map.saude;
}

function startForm() {
  answers = {
    level: "voltando", daysPerWeek: 4, minutesPerSession: 60, missing: []
  };
  currentStep = 0;
  renderStep();
}

function progressHtml() {
  const percent = Math.round(((currentStep + 1) / FORM_STEPS.length) * 100);
  return `
    <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"
         aria-valuenow="${percent}" aria-label="Progresso do formulário">
      <div class="progress-fill" style="width:${percent}%"></div>
    </div>
    <p class="progress-label">Passo ${currentStep + 1} de ${FORM_STEPS.length}</p>`;
}

function optionsHtml(step) {
  return `<div class="option-list" role="group" aria-label="${escapeHtml(step.title)}">` +
    step.options.map(function (option) {
      const selected = answers[step.id] === option[0] ? " selected" : "";
      const detail = option[2] ? `<small>${escapeHtml(option[2])}</small>` : "";
      return `<button type="button" class="option-card${selected}"
        data-option="${escapeHtml(option[0])}" aria-pressed="${answers[step.id] === option[0]}">
        ${escapeHtml(option[1])}${detail}</button>`;
    }).join("") + "</div>";
}

function segmentedHtml(field, values, label) {
  return `<div class="field"><span id="label-${field}"><strong>${label}</strong></span>
    <div class="segmented" role="group" aria-labelledby="label-${field}">` +
    values.map(function (item) {
      const selected = answers[field] === item[0] ? " selected" : "";
      return `<button type="button" class="${selected.trim()}" data-segment="${field}:${item[0]}"
        aria-pressed="${answers[field] === item[0]}">${item[1]}</button>`;
    }).join("") + "</div></div>";
}

function stepBodyHtml(step) {
  switch (step.type) {
    case "options":
      return optionsHtml(step);

    case "number":
    case "height": {
      const value = answers[step.id] != null ? answers[step.id] : "";
      return `<div class="field">
        <label for="field-${step.id}">${step.label} <span class="unit">(${step.unit})</span></label>
        <input id="field-${step.id}" name="${step.id}" type="number" inputmode="decimal"
          ${step.min ? `min="${step.min}"` : ""} ${step.max ? `max="${step.max}"` : ""}
          step="${step.step || "any"}" placeholder="${step.placeholder}" value="${value}">
      </div>`;
    }

    case "motivation":
      return `<div class="big-message">
        <svg class="pulse-line" viewBox="0 0 180 44" aria-hidden="true">
          <path d="M2 22 H55 L68 6 L84 38 L96 22 H178"></path>
        </svg>
        <h2 data-focus>Você não precisa ser perfeito. Precisa começar.</h2>
        <p>Força e corrida juntas constroem o corpo que você quer — um treino de cada vez.
           O RunVision monta o caminho; você só precisa dar o próximo passo.</p>
      </div>`;

    case "startingPoint":
      return `
        <div class="field"><span><strong>Seu nível hoje</strong></span>
          <div class="option-list" role="group" aria-label="Seu nível hoje" style="margin-top:10px">
            ${Object.keys(LEVEL_LABELS).map(function (level) {
              const selected = answers.level === level ? " selected" : "";
              return `<button type="button" class="option-card${selected}"
                data-level="${level}" aria-pressed="${answers.level === level}">
                ${LEVEL_LABELS[level]}</button>`;
            }).join("")}
          </div>
        </div>
        ${segmentedHtml("daysPerWeek", [[2, "2 dias"], [3, "3 dias"], [4, "4 dias"], [5, "5 dias"], [6, "6 dias"]],
          "Quantos dias por semana você pode treinar?")}
        ${segmentedHtml("minutesPerSession", [[30, "30 min"], [45, "45 min"], [60, "60 min"], [90, "75+ min"]],
          "Quanto tempo por treino?")}`;

    case "longestRun":
      return `<div class="field-row">
        <div class="field">
          <label for="field-distance">Distância <span class="unit">(km)</span></label>
          <input id="field-distance" type="number" inputmode="decimal" min="0" max="100" step="0.1"
            placeholder="Ex.: 5" value="${answers.longestRunKm != null ? answers.longestRunKm : ""}">
        </div>
        <div class="field">
          <label for="field-time">Tempo <span class="unit">(min, opcional)</span></label>
          <input id="field-time" type="number" inputmode="decimal" min="0" max="600" step="1"
            placeholder="Ex.: 32" value="${answers.longestRunMinutes != null ? answers.longestRunMinutes : ""}">
        </div>
      </div>`;

    case "secondaryGoals": {
      const goals = secondaryGoalsFor(answers.goal);
      return `<div class="big-message">
        <h2 data-focus>Além de ${escapeHtml((GOAL_LABELS[answers.goal] || "seu objetivo").toLowerCase())}, você também vai:</h2>
        <ul class="secondary-goals">
          ${goals.map(function (goal, index) {
            return `<li style="animation-delay:${index * 0.35}s">${escapeHtml(goal)}</li>`;
          }).join("")}
        </ul>
        <p>É o efeito do treino híbrido: um objetivo puxa o outro.</p>
      </div>`;
    }

    case "missing":
      return `<div class="option-list" role="group" aria-label="O que falta para atingir o corpo desejado">
        ${MISSING_OPTIONS.map(function (option) {
          const selected = answers.missing.includes(option[0]);
          return `<button type="button" class="option-card${selected ? " selected" : ""}"
            data-missing="${option[0]}" aria-pressed="${selected}">${escapeHtml(option[1])}</button>`;
        }).join("")}
        </div>
        <div class="field">
          <label for="field-pain">Tem alguma dor ou limitação? <span class="unit">(opcional)</span></label>
          <textarea id="field-pain" placeholder="Ex.: dor no joelho direito ao correr">${escapeHtml(answers.pain || "")}</textarea>
        </div>`;

    case "hybrid":
      return `<div class="big-message" style="text-align:left">
        <h2 data-focus style="text-align:center">Como funciona o treino híbrido</h2>
        <div class="hybrid-cards">
          <div class="hybrid-card"><strong>Musculação constrói</strong>
            <p>Força, massa muscular e articulações resistentes para aguentar a corrida.</p></div>
          <div class="hybrid-card"><strong>Corrida desenvolve</strong>
            <p>Fôlego, coração forte e gasto calórico para definir o corpo.</p></div>
          <div class="hybrid-card"><strong>O equilíbrio protege</strong>
            <p>Pernas pesadas nunca caem na véspera da corrida longa, e a 4ª semana é de descarga para você recuperar e evoluir.</p></div>
        </div>
        <p style="text-align:center">Seu plano de 4 semanas será montado agora, do seu jeito.</p>
      </div>`;

    default:
      return "";
  }
}

function renderStep() {
  const step = FORM_STEPS[currentStep];
  const isLast = currentStep === FORM_STEPS.length - 1;
  const showTitle = step.title && step.type !== "motivation" &&
    step.type !== "secondaryGoals" && step.type !== "hybrid";

  app.innerHTML = `
    ${progressHtml()}
    <section class="step">
      ${showTitle ? `<h1 data-focus>${escapeHtml(step.title)}</h1>` : ""}
      ${step.hint ? `<p class="hint">${escapeHtml(step.hint)}</p>` : ""}
      ${stepBodyHtml(step)}
      <p class="form-error" id="form-error" role="alert"></p>
      <div class="step-actions">
        ${currentStep > 0
          ? `<button type="button" class="btn btn-ghost" data-action="step-back">Voltar</button>` : ""}
        <button type="button" class="btn btn-primary" data-action="step-next">
          ${isLast ? "Gerar meu plano" : "Continuar"}
        </button>
      </div>
    </section>`;
  focusHeading();
}

/* Lê os campos da tela atual para `answers` e valida. Retorna erro ou "". */
function collectStep(step) {
  if (step.type === "options") {
    return answers[step.id] ? "" : "Escolha uma opção para continuar.";
  }
  if (step.type === "number") {
    const value = parseNumber(document.getElementById("field-" + step.id).value);
    if (value === null || value < step.min || value > step.max) {
      return `Informe um valor entre ${step.min} e ${step.max}.`;
    }
    answers[step.id] = value;
    return "";
  }
  if (step.type === "height") {
    let value = parseNumber(document.getElementById("field-heightCm").value);
    if (value === null) return "Informe sua altura, por exemplo 181 ou 1,81.";
    if (value < 3) value = value * 100; /* digitou em metros */
    if (value < 120 || value > 230) return "Confira a altura: use centímetros (ex.: 181) ou metros (ex.: 1,81).";
    answers.heightCm = Math.round(value);
    return "";
  }
  if (step.type === "longestRun") {
    const distance = parseNumber(document.getElementById("field-distance").value);
    const minutes = parseNumber(document.getElementById("field-time").value);
    if (distance === null || distance < 0 || distance > 100) {
      return "Informe a distância em km (0 se nunca correu).";
    }
    if (minutes !== null && (minutes <= 0 || minutes > 600)) {
      return "Confira o tempo em minutos ou deixe em branco.";
    }
    answers.longestRunKm = distance;
    answers.longestRunMinutes = minutes;
    return "";
  }
  if (step.type === "missing") {
    answers.pain = document.getElementById("field-pain").value.trim();
    return "";
  }
  return "";
}

function nextStep() {
  const step = FORM_STEPS[currentStep];
  const error = collectStep(step);
  if (error) {
    document.getElementById("form-error").textContent = error;
    return;
  }
  if (currentStep < FORM_STEPS.length - 1) {
    currentStep += 1;
    renderStep();
  } else {
    generateAndShowResult();
  }
}

/* Animação curta de geração e, em seguida, o resumo do plano. */
function generateAndShowResult() {
  app.innerHTML = `
    <section class="generating" aria-label="Gerando seu plano">
      <img src="${LOGO_SRC}" alt="">
      <h1 data-focus>Montando seu plano híbrido…</h1>
      <p id="generating-status">Analisando seu ponto de partida</p>
    </section>`;
  focusHeading();

  const messages = [
    "Analisando seu ponto de partida",
    "Equilibrando musculação e corrida",
    "Calculando ritmos e progressão",
    "Plano pronto"
  ];
  let index = 0;
  const timer = setInterval(function () {
    index += 1;
    const status = document.getElementById("generating-status");
    if (status && messages[index]) status.textContent = messages[index];
    if (index >= messages.length - 1) clearInterval(timer);
  }, 550);

  setTimeout(function () {
    clearInterval(timer);
    state.athlete = Object.assign({ name: (state.athlete && state.athlete.name) || "" }, answers);
    state.plan = generatePlan(answers);
    state.completed = {};
    /* Primeiro registro de medidas: só o peso informado no formulário. */
    if (!state.measurements.length) {
      state.measurements.push({
        id: "m" + Date.now(), date: todayKey(), weightKg: answers.weightKg,
        waistCm: null, chestCm: null, armCm: null, thighCm: null, hipCm: null
      });
    }
    saveState();
    renderResult();
  }, 2300);
}

function renderResult() {
  const plan = state.plan;
  const nutrition = plan.nutrition;
  const week1 = plan.days.slice(0, 7);

  app.innerHTML = `
    ${topbarHtml()}
    <section class="step">
      <h1 data-focus>Seu plano híbrido está pronto</h1>
      <p class="hint">Objetivo: <strong>${escapeHtml(GOAL_LABELS[answers.goal] || "")}</strong> ·
        ${answers.daysPerWeek} dias por semana · ${escapeHtml(EQUIPMENT_LABELS[answers.equipment] || "")}</p>

      <div class="summary-grid">
        <div class="summary-item"><div class="value">${formatNumber(nutrition.calories)}</div>
          <div class="label">kcal por dia (estimativa)</div></div>
        <div class="summary-item"><div class="value">${nutrition.proteinGrams} g</div>
          <div class="label">proteína por dia</div></div>
        <div class="summary-item"><div class="value">${formatNumber(nutrition.waterLiters, 1)} L</div>
          <div class="label">água por dia</div></div>
        <div class="summary-item"><div class="value">${formatPace(plan.paces.easy)}</div>
          <div class="label">ritmo da corrida leve</div></div>
      </div>

      <p class="hint">Corrida longa a ${formatPace(plan.paces.long)}.
        ${plan.paces.estimated
          ? "Como você não informou o tempo da sua maior corrida, os ritmos foram estimados com segurança a partir do seu nível — ajuste pelo esforço: corrida leve é aquela em que dá para conversar."
          : "Ritmos calculados a partir da distância e do tempo que você informou."}</p>

      ${answers.pain ? `<div class="notice">Você mencionou uma dor ou limitação, então o plano reduz o impacto das corridas.
        Isso não substitui avaliação profissional: se a dor persistir ou aumentar, procure um profissional de saúde.</div>` : ""}

      <h2 class="week-title">Prévia da semana 1</h2>
      <ul class="day-list">
        ${week1.map(function (day) { return dayCardHtml(day, false); }).join("")}
      </ul>

      <div class="step-actions" style="margin-top:22px">
        <button type="button" class="btn btn-primary" data-action="open-dashboard">Entrar no meu plano</button>
      </div>
    </section>`;
  focusHeading();
}

/* ============================================================
   Dashboard — somente o plano
   ============================================================ */

function dayMeta(day) {
  if (day.type === "corrida" && day.run) {
    return `${formatNumber(day.run.distanceKm, 1)} km · ${formatPace(day.run.paceSeconds)} · ~${day.durationMinutes} min`;
  }
  if (day.type === "forca") return `${day.exercises.length} exercícios · ~${day.durationMinutes} min`;
  return "Recuperação";
}

function isDone(day) {
  return Boolean(state.completed[day.date]);
}

function dayCardHtml(day, clickable) {
  const today = day.date === todayKey();
  const done = isDone(day);
  const inner = `
    <span class="day-badge">${weekdayShort(day.date)}<strong>${dateFromKey(day.date).getDate()}</strong></span>
    <span class="day-info">
      <span class="day-title">${escapeHtml(day.title)}${today ? " · hoje" : ""}</span><br>
      <span class="day-meta">${escapeHtml(dayMeta(day))}</span>
    </span>
    <span class="day-status${done ? " done" : ""}">${done ? "Feito ✓" : ""}</span>`;

  if (!clickable) {
    return `<li><div class="day-card${today ? " is-today" : ""}">${inner}</div></li>`;
  }
  return `<li class="day-item">
    <button type="button" class="day-card${today ? " is-today" : ""}"
      data-action="open-day" data-date="${day.date}"
      aria-label="${escapeHtml(weekdayLong(day.date))}: ${escapeHtml(day.title)}${done ? ", concluído" : ""}">
      ${inner}
    </button></li>`;
}

function exerciseListHtml(day) {
  if (!day.exercises.length) return "";
  return `<ul class="exercise-list">` + day.exercises.map(function (exercise) {
    return `<li><span>${escapeHtml(exercise.name)}</span>
      <span class="sets">${exercise.sets} × ${escapeHtml(exercise.reps)}</span></li>`;
  }).join("") + "</ul>";
}

function todayIndex() {
  if (!state.plan) return -1;
  return diffDays(state.plan.startDate, todayKey());
}

function renderDashboard() {
  if (!state.plan) { startForm(); return; }
  const index = todayIndex();
  const finished = index >= state.plan.days.length;
  const today = finished ? null : state.plan.days[Math.max(0, index)];
  const currentWeek = finished ? 4 : today.week;
  const weekDays = state.plan.days.filter(function (day) { return day.week === currentWeek; });

  let todayHtml;
  if (finished) {
    todayHtml = `<section class="today-card">
      <p class="eyebrow">Ciclo concluído</p>
      <h1 data-focus>Você fechou as 4 semanas</h1>
      <p class="meta">Hora de gerar um novo plano com seu nível atual e seguir evoluindo.</p>
      <button type="button" class="btn btn-primary" data-action="new-plan">Gerar novo plano</button>
    </section>`;
  } else {
    const done = isDone(today);
    todayHtml = `<section class="today-card">
      <p class="eyebrow">Hoje · ${escapeHtml(weekdayLong(today.date))} · semana ${today.week} de 4</p>
      <h1 data-focus>${escapeHtml(today.title)}</h1>
      <p class="meta">${escapeHtml(dayMeta(today))}</p>
      ${done ? `<div class="done-banner">Treino de hoje concluído. Bom trabalho!</div>` : ""}
      ${exerciseListHtml(today)}
      <p class="hint">${escapeHtml(today.notes)}</p>
      <button type="button" class="btn ${done ? "btn-ghost" : "btn-primary"}"
        data-action="toggle-done" data-date="${today.date}">
        ${done ? "Desmarcar conclusão" : (today.type === "descanso" ? "Marcar descanso feito" : "Concluir treino")}
      </button>
    </section>`;
  }

  app.innerHTML = `
    ${topbarHtml()}
    ${todayHtml}
    <h2 class="week-title">Semana ${currentWeek} do plano</h2>
    <ul class="day-list">
      ${weekDays.map(function (day) { return dayCardHtml(day, true); }).join("")}
    </ul>`;
  focusHeading();
}

function renderDayDetail(dateKey) {
  const day = state.plan.days.find(function (item) { return item.date === dateKey; });
  if (!day) { renderDashboard(); return; }
  const done = isDone(day);

  app.innerHTML = `
    ${topbarHtml()}
    <div class="back-row">
      <button type="button" class="btn btn-ghost btn-small" data-action="open-dashboard">← Voltar ao plano</button>
    </div>
    <section class="today-card">
      <p class="eyebrow">${escapeHtml(weekdayLong(day.date))} · ${formatDate(day.date)} · semana ${day.week} de 4</p>
      <h1 data-focus>${escapeHtml(day.title)}</h1>
      <p class="meta">${escapeHtml(dayMeta(day))}</p>
      ${done ? `<div class="done-banner">Treino concluído.</div>` : ""}
      ${exerciseListHtml(day)}
      <p class="hint">${escapeHtml(day.notes)}</p>
      <button type="button" class="btn ${done ? "btn-ghost" : "btn-primary"}"
        data-action="toggle-done" data-date="${day.date}" data-return="day">
        ${done ? "Desmarcar conclusão" : (day.type === "descanso" ? "Marcar descanso feito" : "Concluir treino")}
      </button>
    </section>`;
  focusHeading();
}

/* ============================================================
   Perfil e medidas mensais
   ============================================================ */

const MEASUREMENT_FIELDS = [
  ["weightKg", "Peso", "kg", 1],
  ["waistCm", "Cintura", "cm", 1],
  ["chestCm", "Peito", "cm", 0],
  ["armCm", "Braço", "cm", 1],
  ["thighCm", "Coxa", "cm", 0],
  ["hipCm", "Quadril", "cm", 0]
];

let editingMeasurementId = null; /* null = novo registro; "closed" = formulário fechado */

function sortedMeasurements() {
  return state.measurements.slice().sort(function (a, b) {
    return a.date < b.date ? 1 : -1; /* mais recente primeiro */
  });
}

function diffHtml(current, previous, unit, decimals) {
  if (current == null || previous == null) return "";
  const diff = round1(current - previous);
  if (diff === 0) return `<div class="m-diff">sem mudança</div>`;
  const sign = diff > 0 ? "+" : "−";
  const cssClass = diff < 0 ? "diff-down" : "diff-up";
  return `<div class="m-diff ${cssClass}">${sign}${formatNumber(Math.abs(diff), decimals)} ${unit}</div>`;
}

function weightChartHtml(measurements) {
  const points = measurements
    .filter(function (m) { return m.weightKg != null; })
    .slice().reverse(); /* ordem cronológica */
  if (points.length < 2) return "";

  const weights = points.map(function (m) { return m.weightKg; });
  const min = Math.min.apply(null, weights) - 1;
  const max = Math.max.apply(null, weights) + 1;
  const width = 480, height = 150, pad = 26;
  const x = function (i) { return pad + (i * (width - pad * 2)) / (points.length - 1); };
  const y = function (w) { return height - pad - ((w - min) / (max - min)) * (height - pad * 2); };
  const line = points.map(function (m, i) { return x(i) + "," + y(m.weightKg); }).join(" ");

  return `<section class="weight-chart" aria-label="Evolução do peso">
    <h2>Evolução do peso</h2>
    <svg viewBox="0 0 ${width} ${height}" role="img"
      aria-label="Peso de ${formatNumber(points[0].weightKg, 1)} kg para ${formatNumber(points[points.length - 1].weightKg, 1)} kg">
      <polyline points="${line}"></polyline>
      ${points.map(function (m, i) {
        return `<circle cx="${x(i)}" cy="${y(m.weightKg)}" r="4"></circle>
          <text x="${x(i)}" y="${y(m.weightKg) - 10}" text-anchor="middle">${formatNumber(m.weightKg, 1)}</text>`;
      }).join("")}
    </svg>
  </section>`;
}

function measurementFormHtml(measurement) {
  const m = measurement || { date: todayKey() };
  return `<form id="measurement-form" class="today-card" style="border-color:var(--border)">
    <h2 style="margin-top:0">${measurement ? "Editar registro" : "Registrar medidas do mês"}</h2>
    <div class="field">
      <label for="m-date">Data</label>
      <input id="m-date" type="date" required value="${m.date}">
    </div>
    <div class="field-row">
      ${MEASUREMENT_FIELDS.map(function (field) {
        const value = m[field[0]] != null ? m[field[0]] : "";
        return `<div class="field">
          <label for="m-${field[0]}">${field[1]} <span class="unit">(${field[2]})</span></label>
          <input id="m-${field[0]}" type="number" inputmode="decimal" min="0" step="0.1" value="${value}">
        </div>`;
      }).join("")}
    </div>
    <p class="hint">Pode deixar em branco o que ainda não mediu.</p>
    <p class="form-error" id="measurement-error" role="alert"></p>
    <div class="step-actions">
      <button type="button" class="btn btn-ghost" data-action="cancel-measurement">Cancelar</button>
      <button type="submit" class="btn btn-primary">Salvar registro</button>
    </div>
  </form>`;
}

function renderProfile() {
  const athlete = state.athlete || {};
  const measurements = sortedMeasurements();
  const last = measurements[0];
  const nextDate = last ? addDays(last.date, 30) : null;
  const editing = editingMeasurementId && editingMeasurementId !== "closed"
    ? state.measurements.find(function (m) { return m.id === editingMeasurementId; })
    : null;
  const showForm = editingMeasurementId !== "closed";

  const basics = [
    athlete.heightCm ? formatNumber(athlete.heightCm / 100, 2) + " m" : null,
    athlete.goal ? GOAL_LABELS[athlete.goal] : null,
    athlete.equipment ? EQUIPMENT_LABELS[athlete.equipment] : null
  ].filter(Boolean).join(" · ");

  app.innerHTML = `
    ${topbarHtml()}
    <div class="back-row">
      <button type="button" class="btn btn-ghost btn-small" data-action="open-dashboard">← Voltar ao plano</button>
    </div>
    <section class="profile-head">
      <h1 data-focus>${escapeHtml(athlete.name || "Seu perfil")}</h1>
      <p>${escapeHtml(basics || "Acompanhe seu peso e suas medidas uma vez por mês.")}</p>
      ${last && last.weightKg != null
        ? `<p>Peso atual: <strong>${formatNumber(last.weightKg, 1)} kg</strong></p>` : ""}
      ${nextDate ? `<p>Próxima medição: <strong>${formatDate(nextDate)}</strong></p>` : ""}
    </section>

    <div class="field">
      <label for="profile-name">Nome</label>
      <input id="profile-name" type="text" autocomplete="name"
        placeholder="Como quer ser chamado(a)?" value="${escapeHtml(athlete.name || "")}">
    </div>

    ${showForm ? measurementFormHtml(editing)
      : `<button type="button" class="btn btn-primary" data-action="new-measurement">
           Registrar medidas do mês</button>`}

    ${weightChartHtml(measurements)}

    ${measurements.length ? `<ul class="measurement-list">
      ${measurements.map(function (measurement, index) {
        const previous = measurements[index + 1] || null;
        return `<li class="measurement-card">
          <h3>${formatDate(measurement.date)}</h3>
          <div class="measurement-values">
            ${MEASUREMENT_FIELDS.map(function (field) {
              const value = measurement[field[0]];
              return `<div>
                <div class="m-label">${field[1]}</div>
                <div class="m-value">${value != null ? formatNumber(value, field[3]) + " " + field[2] : "—"}</div>
                ${previous ? diffHtml(value, previous[field[0]], field[2], field[3]) : ""}
              </div>`;
            }).join("")}
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-ghost btn-small"
              data-action="edit-measurement" data-id="${measurement.id}">Editar</button>
            <button type="button" class="btn btn-ghost btn-small btn-danger"
              data-action="delete-measurement" data-id="${measurement.id}">Excluir</button>
          </div>
        </li>`;
      }).join("")}
    </ul>` : `<div class="empty-state">Nenhum registro ainda.<br>
      Registre peso e medidas hoje e compare daqui a um mês.</div>`}`;

  const nameInput = document.getElementById("profile-name");
  nameInput.addEventListener("change", function () {
    if (!state.athlete) state.athlete = {};
    state.athlete.name = nameInput.value.trim();
    saveState();
    renderProfile();
  });

  const form = document.getElementById("measurement-form");
  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      saveMeasurement(editing);
    });
  }
  focusHeading();
}

function saveMeasurement(existing) {
  const date = document.getElementById("m-date").value;
  const errorBox = document.getElementById("measurement-error");
  if (!date) {
    errorBox.textContent = "Informe a data do registro.";
    return;
  }
  const record = existing || { id: "m" + Date.now() };
  record.date = date;
  MEASUREMENT_FIELDS.forEach(function (field) {
    record[field[0]] = parseNumber(document.getElementById("m-" + field[0]).value);
  });
  if (!existing) state.measurements.push(record);
  editingMeasurementId = "closed";
  saveState();
  renderProfile();
}

/* ============================================================
   Eventos globais (delegação de cliques)
   ============================================================ */

app.addEventListener("click", function (event) {
  const optionButton = event.target.closest("[data-option]");
  if (optionButton) {
    answers[FORM_STEPS[currentStep].id] = optionButton.dataset.option;
    renderStep();
    return;
  }
  const levelButton = event.target.closest("[data-level]");
  if (levelButton) {
    answers.level = levelButton.dataset.level;
    renderStep();
    return;
  }
  const segmentButton = event.target.closest("[data-segment]");
  if (segmentButton) {
    const parts = segmentButton.dataset.segment.split(":");
    answers[parts[0]] = Number(parts[1]);
    renderStep();
    return;
  }
  const missingButton = event.target.closest("[data-missing]");
  if (missingButton) {
    const value = missingButton.dataset.missing;
    const index = answers.missing.indexOf(value);
    if (index >= 0) answers.missing.splice(index, 1);
    else answers.missing.push(value);
    /* Preserva o texto de dor já digitado ao redesenhar a tela. */
    const painField = document.getElementById("field-pain");
    if (painField) answers.pain = painField.value;
    renderStep();
    return;
  }

  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;

  if (action === "start") {
    if (state.plan) renderDashboard();
    else startForm();
  } else if (action === "step-next") {
    nextStep();
  } else if (action === "step-back") {
    const step = FORM_STEPS[currentStep];
    collectStep(step); /* guarda o que já foi digitado, sem validar */
    currentStep = Math.max(0, currentStep - 1);
    renderStep();
  } else if (action === "open-dashboard") {
    renderDashboard();
  } else if (action === "open-day") {
    renderDayDetail(button.dataset.date);
  } else if (action === "toggle-done") {
    const date = button.dataset.date;
    if (state.completed[date]) delete state.completed[date];
    else state.completed[date] = true;
    saveState();
    if (button.dataset.return === "day") renderDayDetail(date);
    else renderDashboard();
  } else if (action === "new-plan") {
    if (window.confirm("Criar um novo plano? O plano atual será substituído ao final do formulário.")) {
      startForm();
    }
  } else if (action === "open-profile") {
    editingMeasurementId = "closed";
    renderProfile();
  } else if (action === "new-measurement") {
    editingMeasurementId = null;
    renderProfile();
  } else if (action === "edit-measurement") {
    editingMeasurementId = button.dataset.id;
    renderProfile();
  } else if (action === "cancel-measurement") {
    editingMeasurementId = "closed";
    renderProfile();
  } else if (action === "delete-measurement") {
    if (window.confirm("Excluir este registro de medidas?")) {
      state.measurements = state.measurements.filter(function (m) {
        return m.id !== button.dataset.id;
      });
      editingMeasurementId = "closed";
      saveState();
      renderProfile();
    }
  }
});

/* Enter avança no formulário, exceto em áreas de texto. */
app.addEventListener("keydown", function (event) {
  if (event.key !== "Enter") return;
  const tag = event.target.tagName;
  if (tag === "TEXTAREA" || tag === "BUTTON") return;
  const next = app.querySelector('[data-action="step-next"]');
  if (next) {
    event.preventDefault();
    nextStep();
  }
});

/* ---------- Início ---------- */
renderSplash();
