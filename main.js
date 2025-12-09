// Etat global
// Etat global
// Plugin Chart.js : trace une ligne verticale à la fin du graphique annuel
const endOfYearLinePlugin = {
  id: "endOfYearLine",
  afterDraw(chart, args, options) {
        // On l'applique sur la courbe annuelle ET sur le graphique du mois
    if (!chart.canvas) return;
    if (chart.canvas.id !== "yearChartCanvas" && chart.canvas.id !== "monthChartCanvas") return;



    const { ctx, chartArea } = chart;
    if (!chartArea) return;

    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.9)"; // gris doux
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(chartArea.right, chartArea.top);
    ctx.lineTo(chartArea.right, chartArea.bottom);
    ctx.stroke();

    ctx.restore();
  }
};

// On enregistre le plugin globalement
if (typeof Chart !== "undefined" && Chart.register) {
  Chart.register(endOfYearLinePlugin);
}

const defaultCurrencyRates = {
  EUR: 1,
  XAF: 0.00153,
  XOF: 0.00152,
  USD: 0.93,
  CHF: 1.02,
  GBP: 1.16,
  CAD: 0.68,
  JPY: 0.006,
  CNY: 0.13,
  NGN: 0.0009,
  MAD: 0.091,
  DZD: 0.0069,
  TND: 0.30,
  AED: 0.25
};

let state = {
  members: [],
  operations: [],
  readOnly: false,
  baseCurrency: "EUR",
  currencyRates: Object.assign({}, defaultCurrencyRates),

  // Réglages
  theme: "default",          // "default" | "light" | "dark"
  language: "fr",            // "fr" | "en" (pour l’instant juste stocké)
  roundingMode: "detailed",  // "detailed" | "rounded"
  pinCode: null,             // code PIN à 4 chiffres
  reminders: []              // liste des rappels { id, date, label }
};

function ensureFixedStructures() {
  if (!state.fixedSalaries || typeof state.fixedSalaries !== "object") {
    state.fixedSalaries = {};
  }
  if (!state.fixedExpenses || typeof state.fixedExpenses !== "object") {
    state.fixedExpenses = {};
  }

  // Sécurité des nouvelles propriétés
  if (!state.roundingMode) state.roundingMode = "detailed";
  if (!state.language) state.language = "fr";
  if (!state.theme) state.theme = "default";
  if (!Array.isArray(state.reminders)) state.reminders = [];
}

let monthChart = null;
let yearChart = null;
let currentEditId = null;
let currentEditKind = null;
let currentMemberEditIndex = null;

// Utils

function saveState() {
  localStorage.setItem("budget_foyer_state_v2", JSON.stringify(state));
}

// ------------------------------------------------------
// Sauvegarde locale : télécharger un fichier de sauvegarde
// ------------------------------------------------------
function downloadBackupFile() {
  try {
    // On s'assure que l'état courant est bien enregistré dans localStorage
    saveState();

    const now = new Date();
    const datePart = now.toISOString().slice(0, 10); // ex : 2025-12-03

    // Contenu du fichier : tout l'état de l'application
    const dataStr = JSON.stringify(state, null, 2);

    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `budget_foyer_sauvegarde_${datePart}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    URL.revokeObjectURL(url);

    // 👉 Message clair pour toi
    alert(
      "Sauvegarde créée avec succès.\n\n" +
      "Le fichier a été enregistré dans le dossier de téléchargements de votre navigateur " +
      "(souvent le dossier « Téléchargements » de Windows)."
    );
  } catch (e) {
    console.error("Erreur de sauvegarde :", e);
    alert(
      "Impossible de créer la sauvegarde.\n\n" +
        "Vérifiez que votre navigateur autorise le téléchargement de fichiers."
    );
  }
}

// ------------------------------------------------------
// Importer une sauvegarde depuis un fichier .json
// ------------------------------------------------------
function importBackupObject(parsedFromFile) {
  // Certains formats futurs pourraient être { state: {...} }
  const parsed =
    parsedFromFile && typeof parsedFromFile === "object" && parsedFromFile.state
      ? parsedFromFile.state
      : parsedFromFile;

  if (!parsed || typeof parsed !== "object") {
    alert("Fichier de sauvegarde invalide.");
    return;
  }

  const ok = window.confirm(
    "Remplacer les données actuelles par celles de la sauvegarde ?\n\n" +
    "Cette opération écrasera les données en cours."
  );
  if (!ok) return;

  // 👉 On reprend la même logique que dans loadState()
  state = Object.assign(state, parsed);
  ensureFixedStructures();

  // Fusion des taux de devises
  if (parsed.currencyRates && typeof parsed.currencyRates === "object") {
    state.currencyRates = Object.assign({}, defaultCurrencyRates, parsed.currencyRates);
  } else {
    state.currencyRates = Object.assign({}, defaultCurrencyRates, state.currencyRates || {});
  }

  // Migration v1 -> v2 : ancienne propriété "members" globale
  if (!state.membersByPeriod || typeof state.membersByPeriod !== "object") {
    state.membersByPeriod = {};
  }

  if (Array.isArray(parsed.members) && parsed.members.length && Object.keys(state.membersByPeriod).length === 0) {
    const { period } = getCurrentPeriod();
    state.membersByPeriod[period] = [...parsed.members];
  }

  // On enregistre et on rafraîchit tout
  saveState();
  refreshAll();

  alert("Sauvegarde importée avec succès.");
}

function handleBackupFileImport(file) {
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const text = e.target.result;
      const parsed = JSON.parse(text);
      importBackupObject(parsed);
    } catch (err) {
      console.error("Erreur lecture sauvegarde :", err);
      alert(
        "Erreur lors de la lecture du fichier de sauvegarde.\n\n" +
        "Vérifiez que vous avez bien sélectionné un fichier .json exporté depuis l’application."
      );
    }
  };
  reader.readAsText(file, "utf-8");
}




// ------------------------------------------------------
// Sauvegarde locale : télécharger un fichier de sauvegarde
// ------------------------------------------------------
function downloadBackupFile() {
  try {
    // On s'assure que l'état courant est bien enregistré
    saveState();

    const now = new Date();
    const datePart = now.toISOString().slice(0, 10); // ex : 2025-12-03

    // Contenu du fichier : tout l'état de l'application
    const dataStr = JSON.stringify(state, null, 2);

    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `budget_foyer_sauvegarde_${datePart}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    URL.revokeObjectURL(url);
  } catch (e) {
    console.error("Erreur de sauvegarde :", e);
    alert(
      "Impossible de créer la sauvegarde.\n\n" +
        "Vérifiez que votre navigateur autorise le téléchargement de fichiers."
    );
  }
}

function loadState() {
  const raw = localStorage.getItem("budget_foyer_state_v2");
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
  state = Object.assign(state, parsed);
  ensureFixedStructures();

            // Fusion des taux de devises
      if (parsed.currencyRates && typeof parsed.currencyRates === "object") {
        state.currencyRates = Object.assign({}, defaultCurrencyRates, parsed.currencyRates);
      } else {
        state.currencyRates = Object.assign({}, defaultCurrencyRates, state.currencyRates || {});
      }

      // Migration v1 -> v2 : ancienne propriété "members" globale
      if (!state.membersByPeriod || typeof state.membersByPeriod !== "object") {
        state.membersByPeriod = {};
      }

      if (Array.isArray(parsed.members) && parsed.members.length && Object.keys(state.membersByPeriod).length === 0) {
        // On met l'ancienne liste globale sur le mois courant
        const { period } = getCurrentPeriod();
        state.membersByPeriod[period] = [...parsed.members];
      }
    }
  } catch (e) {
    console.error("Erreur de chargement du state", e);
  }
}

function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getCurrentPeriod() {
  const picker = document.getElementById("periodPicker");
  let val = picker.value;
  if (!val) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    val = `${y}-${m}`;
    picker.value = val;
  }
  const [year, month] = val.split("-");
  return { period: val, year: parseInt(year, 10), month: parseInt(month, 10) };
}

function getAppLanguage() {
  try {
    return localStorage.getItem("appLanguage") || "fr";
  } catch (e) {
    return "fr";
  }
}

function formatPeriodLabel(period) {
  if (!period) return "";
  const [yearStr, monthStr] = period.split("-");
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  if (!year || !month) return period;

  const d = new Date(year, month - 1, 1);

  // Choix de la locale selon la langue de l’appli
  const lang = getAppLanguage();
  let locale = "fr-FR";
  if (lang === "en") locale = "en-US";
  else if (lang === "es") locale = "es-ES";
  else if (lang === "de") locale = "de-DE";

  return d.toLocaleDateString(locale, {
    month: "long",
    year: "numeric"
  });
}


// Récupère / crée la liste des membres pour un mois donné
// 👉 Retourne la liste des membres pour un mois donné,
// en la reconstruisant si besoin à partir des opérations déjà enregistrées.
function getMembersForPeriod(period) {
  if (!period) return [];

  if (!state.membersByPeriod || typeof state.membersByPeriod !== "object") {
    state.membersByPeriod = {};
  }

  // Si on n'a encore rien pour ce mois, on reconstruit à partir des opérations
  if (!Array.isArray(state.membersByPeriod[period]) || !state.membersByPeriod[period].length) {
    const set = new Set();

    if (Array.isArray(state.operations)) {
      state.operations
        .filter(op => !op.deleted && op.period === period && op.member)
        .forEach(op => {
          set.add(op.member);
        });
    }

    state.membersByPeriod[period] = Array.from(set);
  }

  return state.membersByPeriod[period];
}

// 👉 S’assure qu’un membre existe bien dans la liste du mois
function ensureMemberForPeriod(member, period) {
  if (!member || !period) return;

  if (!state.membersByPeriod || typeof state.membersByPeriod !== "object") {
    state.membersByPeriod = {};
  }
  if (!Array.isArray(state.membersByPeriod[period])) {
    state.membersByPeriod[period] = [];
  }
  if (!state.membersByPeriod[period].includes(member)) {
    state.membersByPeriod[period].push(member);
  }
}


function formatBase(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) return "0";

  const rounded = state.roundingMode === "rounded";

  const options = rounded
    ? { minimumFractionDigits: 0, maximumFractionDigits: 0 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 };

  return Number(amount).toLocaleString("fr-FR", options);
}

function getCurrencySymbol(code) {
  const c = code || state.baseCurrency || "EUR";
  switch (c) {
    case "EUR":
      return "€";
    case "USD":
      return "$";
    case "GBP":
      return "£";
    case "CHF":
      return "CHF";
    case "XAF":
    case "XOF":
      return "FCFA";
    default:
      return c; // à défaut on affiche le code (ex : CAD)
  }
}

function formatBaseWithSymbol(amount) {
  const baseText = formatBase(amount);
  const symbol = getCurrencySymbol(state.baseCurrency);
  return symbol ? `${baseText} ${symbol}` : baseText;
}

function formatDateTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  const date = d.toLocaleDateString("fr-FR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const time = d.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit"
  });
  return `${date} ${time}`;
}

function convertToBase(amount, currency) {
  if (!amount || isNaN(amount)) return 0;
  const r = state.currencyRates[currency] || 1;
  return amount * r;
}


function convertBetweenCurrencies(amount, fromCurrency, toCurrency) {
  if (!amount || isNaN(amount)) return 0;
  const fromRate = state.currencyRates[fromCurrency] || 1;
  const toRate = state.currencyRates[toCurrency] || 1;
  const baseAmount = amount * fromRate;
  return baseAmount / toRate;
}

function getCurrencySymbol(code) {
  switch (code) {
    case "EUR": return "€";
    case "USD": return "$";
    case "CHF": return "CHF";
    case "GBP": return "£";
    case "CAD": return "$";
    case "JPY": return "¥";
    case "CNY": return "¥";
    case "XAF":
    case "XOF": return "FCFA";
    default: return code || "";
  }
}

function updateCalculatorResult() {
  const amountInput = document.getElementById("calcAmount");
  const fromSelect = document.getElementById("calcFrom");
  const toSelect = document.getElementById("calcTo");
  const resultEl = document.getElementById("calcResult");
  if (!amountInput || !fromSelect || !toSelect || !resultEl) return;

  const raw = parseFloat(String(amountInput.value).replace(",", "."));
  if (isNaN(raw)) {
    resultEl.textContent = "Veuillez saisir un montant valide.";
    return;
  }
  const from = fromSelect.value || state.baseCurrency || "EUR";
  const to = toSelect.value || state.baseCurrency || "EUR";
  const converted = convertBetweenCurrencies(raw, from, to);
  resultEl.textContent = `${formatBase(raw)} ${from} = ${formatBase(converted)} ${to}`;
}

function initCalculator() {
  const amountInput = document.getElementById("calcAmount");
  const fromSelect = document.getElementById("calcFrom");
  const toSelect = document.getElementById("calcTo");
  const swapBtn = document.getElementById("calcSwapBtn");
  const computeBtn = document.getElementById("calcComputeBtn");

  if (!fromSelect || !toSelect) return;

  // S'assurer que toutes les devises connues sont proposées dans la calculatrice
  try {
    const currencyLabels = {
      EUR: "EUR - Euro",
      XAF: "XAF - Franc CFA (Afrique centrale)",
      XOF: "XOF - Franc CFA (Afrique de l’Ouest)",
      USD: "USD - Dollar américain",
      CHF: "CHF - Franc suisse",
      GBP: "GBP - Livre sterling",
      CAD: "CAD - Dollar canadien",
      JPY: "JPY - Yen japonais",
      CNY: "CNY - Yuan chinois",
      NGN: "NGN - Naira nigérian",
      MAD: "MAD - Dirham marocain",
      DZD: "DZD - Dinar algérien",
      TND: "TND - Dinar tunisien",
      AED: "AED - Dirham des Émirats arabes unis"
    };
    const codes = Object.keys(state.currencyRates || {});
    [fromSelect, toSelect].forEach(select => {
      codes.forEach(code => {
        if (!select.querySelector(`option[value="${code}"]`)) {
          const opt = document.createElement("option");
          opt.value = code;
          opt.textContent = currencyLabels[code] || code;
          select.appendChild(opt);
        }
      });
    });
  } catch (e) {}

  try {
    if (state.baseCurrency && fromSelect.querySelector(`option[value="${state.baseCurrency}"]`)) {
      fromSelect.value = state.baseCurrency;
    }
  } catch (e) {}

  if (computeBtn) {
    computeBtn.addEventListener("click", () => {
      updateCalculatorResult();
    });
  }
  if (swapBtn && fromSelect && toSelect) {
    swapBtn.addEventListener("click", () => {
      const tmp = fromSelect.value;
      fromSelect.value = toSelect.value;
      toSelect.value = tmp;
      updateCalculatorResult();
    });
  }
  if (amountInput) {
    amountInput.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        updateCalculatorResult();
      }
    });
  }
}


// Lecture seule
function isReadOnly() {
  if (state.readOnly) {
    const lang = getAppLanguage();
    const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.fr;
    const msg =
      (dict && dict.read_only_alert) ||
      (I18N_DICTIONARY.fr && I18N_DICTIONARY.fr.read_only_alert) ||
      "Mode lecture activé : vous ne pouvez pas modifier les données.";
    alert(msg);
    return true;
  }
  return false;
}


// Membres

function refreshMemberSelects() {
  const lang = getAppLanguage();
  const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.fr;
  const frDict = I18N_DICTIONARY.fr;

  // 🔹 On part des membres du mois sélectionné
  const { period } = getCurrentPeriod();
  const membersForPeriod = getMembersForPeriod(period); // ["Fidèle", "Delphine", …]
  const members = Array.isArray(membersForPeriod)
    ? membersForPeriod.slice().sort()
    : [];

  const homeMembersList          = document.getElementById("homeMembersList");
  const topMemberFilter          = document.getElementById("topMemberFilter");
  const yearSummaryMemberFilter  = document.getElementById("yearSummaryMemberFilter");
  const chartMemberFilter        = document.getElementById("chartMemberFilter");
  const historyMemberFilter      = document.getElementById("historyMemberFilter");
  const journalMemberFilter      = document.getElementById("journalMemberFilter");
  const incomeMemberSelect       = document.getElementById("incomeMember");
  const opMemberSelect           = document.getElementById("opMember");

  function getAllMembersLabel() {
    return (
      (dict && (dict.filter_all_members || dict.home_yearly_filter_all)) ||
      (frDict && (frDict.filter_all_members || frDict.home_yearly_filter_all)) ||
      "Tous les membres"
    );
  }

  function fillSelect(select, options = {}) {
    if (!select) return;
    const { includeAll = true } = options;

    const previous = select.value;
    select.innerHTML = "";

    if (includeAll) {
      const optAll = document.createElement("option");
      optAll.value = "__all__";
      optAll.textContent = getAllMembersLabel();
      select.appendChild(optAll);
    } else {
      // option vide pour obliger à choisir un membre
      const optEmpty = document.createElement("option");
      optEmpty.value = "";
      optEmpty.textContent = "";
      select.appendChild(optEmpty);
    }

    members.forEach(name => {
      const opt = document.createElement("option");
      opt.value = name;      // ⚠️ on stocke directement le nom
      opt.textContent = name;
      select.appendChild(opt);
    });

    // On essaie de conserver la valeur précédente si elle existe encore
    if (previous && Array.from(select.options).some(o => o.value === previous)) {
      select.value = previous;
    }
  }

  // 🔹 Filtres (avec "Tous les membres")
  fillSelect(topMemberFilter,         { includeAll: true });
  fillSelect(yearSummaryMemberFilter, { includeAll: true });
  fillSelect(chartMemberFilter,       { includeAll: true });
  fillSelect(historyMemberFilter,     { includeAll: true });
  fillSelect(journalMemberFilter,     { includeAll: true });

  // 🔹 Saisie (Revenu / Dépense) – pas de "__all__", juste une ligne vide + noms
  fillSelect(incomeMemberSelect, { includeAll: false });
  fillSelect(opMemberSelect,     { includeAll: false });

  // 🔹 Liste de membres sur l’accueil, si elle existe
  if (homeMembersList) {
    homeMembersList.innerHTML = "";
    if (!members.length) {
      const li = document.createElement("li");
      li.textContent = "Aucun membre pour l’instant.";
      homeMembersList.appendChild(li);
    } else {
      members.forEach(name => {
        const li = document.createElement("li");
        li.textContent = name;
        homeMembersList.appendChild(li);
      });
    }
  }
}



function renderMembers() {
  const list = document.getElementById("membersList");
  if (!list) return;

  const { period } = getCurrentPeriod();
  const members = getMembersForPeriod(period);

  list.innerHTML = "";

  members.forEach((name, index) => {
    const li = document.createElement("li");
    li.className = "member-row";

    const span = document.createElement("span");
    span.textContent = name;

    const actions = document.createElement("div");
    actions.className = "member-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn secondary small-btn";
    editBtn.textContent = t("common_edit");
    editBtn.addEventListener("click", () => {
      startEditMember(index);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn secondary small-btn";
     delBtn.textContent = t("common_delete");
    delBtn.addEventListener("click", () => {
      deleteMember(index);
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    li.appendChild(span);
    li.appendChild(actions);
    list.appendChild(li);
  });

  refreshMemberSelects();

  // Suggestions de noms : on propose tous les noms vus dans tous les mois
  const dl = document.getElementById("memberNameSuggestions");
  if (dl) {
    dl.innerHTML = "";
    const allNames = new Set();
    if (state.membersByPeriod && typeof state.membersByPeriod === "object") {
      Object.values(state.membersByPeriod).forEach(arr => {
        if (Array.isArray(arr)) {
          arr.forEach(n => allNames.add(n));
        }
      });
    }
    Array.from(allNames).sort().forEach(name => {
      const opt = document.createElement("option");
      opt.value = name;
      dl.appendChild(opt);
    });
  }
}

function startEditMember(index) {
  const { period } = getCurrentPeriod();
  const members = getMembersForPeriod(period);

  currentMemberEditIndex = index;
  const input = document.getElementById("memberName");
  const btn = document.getElementById("addMemberBtn");

  if (input) input.value = members[index] || "";
  if (btn) btn.textContent = "Mettre à jour ce membre";

  const bloc = document.getElementById("bloc-periode-membres");
  if (bloc) bloc.scrollIntoView({ behavior: "smooth", block: "start" });
}

function deleteMember(index) {
  if (isReadOnly()) return;

  const { period } = getCurrentPeriod();
  const members = getMembersForPeriod(period);
  const name = members[index];

  // On interdit la suppression SI ce membre a des opérations sur CE mois
  const hasOps = state.operations.some(
    op => !op.deleted && op.period === period && op.member === name
  );
  if (hasOps) {
    alert("Impossible de supprimer ce membre : il possède des opérations pour ce mois dans l’historique.");
    return;
  }

  if (!confirm(`Supprimer le membre « ${name} » pour ce mois ?`)) return;
  members.splice(index, 1);
  saveState();
  renderMembers();
  refreshAll();
}


// Devises

function renderCurrencyRates() {
  const tbody = document.getElementById("ratesBody");
  tbody.innerHTML = "";
  Object.entries(state.currencyRates).forEach(([code, rate]) => {
    const tr = document.createElement("tr");
    const tdCode = document.createElement("td");
    tdCode.textContent = code;
    const tdRate = document.createElement("td");
    const input = document.createElement("input");
    input.type = "number";
    input.step = "0.0001";
    input.value = rate;
    input.addEventListener("change", () => {
      const v = parseFloat(input.value.replace(",", "."));
      if (!isNaN(v) && v > 0) {
        state.currencyRates[code] = v;
        saveState();
        refreshAll();
      }
    });
    tdRate.appendChild(input);
    tr.appendChild(tdCode);
    tr.appendChild(tdRate);
    tbody.appendChild(tr);
  });
}

// Opérations

function addOperationFromForm(kind) {
  if (isReadOnly()) return;
  const { period } = getCurrentPeriod();
  const nowISO = new Date().toISOString();

  // Petite fonction interne pour afficher le récap avant d'enregistrer
  function confirmerOperation(options) {
    const {
      modeLabel,   // "Revenu" ou "Opération"
      typeLabel,   // "Revenu", "Dépense", "Épargne"
      member,
      category,
      amount,
      currency,
      periodValue
    } = options;

    const periodLabel = formatPeriodLabel(periodValue || period);
    const symbol = getCurrencySymbol(currency);
    const montantTexte = `${formatBase(amount)} ${symbol}`;

    const message =
      `Confirmer l’enregistrement de cette ${modeLabel.toLowerCase()} ?\n\n` +
      `Type : ${typeLabel}\n` +
      `Membre : ${member}\n` +
      `Catégorie : ${category}\n` +
      `Montant : ${montantTexte}\n` +
      `Mois : ${periodLabel}`;

    return confirm(message);
  }

  // === CAS 1 : MODIFICATION D'UNE OPÉRATION EXISTANTE ===
  if (currentEditId) {
    const op = state.operations.find(o => o.id === currentEditId);
    if (!op) {
      currentEditId = null;
      currentEditKind = null;
      return;
    }

    if (kind === "income" && currentEditKind === "income") {
      const member = document.getElementById("incomeMember").value;
      const category = document.getElementById("incomeCategory").value;
      const label = (document.getElementById("incomeLabel").value || "").trim() || category;
      const currency = document.getElementById("incomeCurrency").value;
      const amount = parseFloat((document.getElementById("incomeAmount").value || "").toString().replace(",", "."));

      if (!member) return alert("Choisissez un membre.");
      if (isNaN(amount) || amount <= 0) return alert("Montant invalide.");

      // Récap & confirmation
      const ok = confirmerOperation({
        modeLabel: "Revenu",
        typeLabel: "Revenu",
        member,
        category,
        amount,
        currency,
        periodValue: op.period || period
      });
      if (!ok) return;

      op.member = member;
      op.category = category;
      op.label = label;
      op.currency = currency;
      op.amount = amount;
    } else if (kind === "op" && currentEditKind === "op") {
      const member = document.getElementById("opMember").value;
      const category = document.getElementById("opCategory").value;
      const label = (document.getElementById("opLabel").value || "").trim() || category;
      const type = document.getElementById("opType").value;
      const currency = document.getElementById("opCurrency").value;
      const amount = parseFloat((document.getElementById("opAmount").value || "").toString().replace(",", "."));

      if (!member) return alert("Choisissez un membre.");
      if (isNaN(amount) || amount <= 0) return alert("Montant invalide.");

      const typeLabel = type === "saving" ? "Épargne" : "Dépense";

      const ok = confirmerOperation({
        modeLabel: "Opération",
        typeLabel,
        member,
        category,
        amount,
        currency,
        periodValue: op.period || period
      });
      if (!ok) return;

      op.member = member;
      op.category = category;
      op.label = label;
      op.type = type;
      op.currency = currency;
      op.amount = amount;
    }

    currentEditId = null;
    currentEditKind = null;
    document.getElementById("incomeAmount").value = "";
    document.getElementById("incomeLabel").value = "";
    document.getElementById("opAmount").value = "";
    document.getElementById("opLabel").value = "";
        const incomeBtn = document.getElementById("addIncomeBtn");
    if (incomeBtn) {
      incomeBtn.textContent = t("entry_add_income_btn");
      incomeBtn.setAttribute("data-i18n", "entry_add_income_btn");
    }

    const opBtn = document.getElementById("addOpBtn");
    if (opBtn) {
      opBtn.textContent = t("entry_add_op_btn");
      opBtn.setAttribute("data-i18n", "entry_add_op_btn");
    }

    saveState();
    refreshAll();
    alert("L’opération a été mise à jour avec succès.");
    return;
  }

  // === CAS 2 : NOUVELLE OPÉRATION ===
if (kind === "income") {
  const member = document.getElementById("incomeMember").value;
  const category = document.getElementById("incomeCategory").value;
  const label = (document.getElementById("incomeLabel").value || "").trim() || category;
  const currency = document.getElementById("incomeCurrency").value;
  const amount = parseFloat((document.getElementById("incomeAmount").value || "").toString().replace(",", "."));

  if (!member) return alert("Choisissez un membre.");
  if (isNaN(amount) || amount <= 0) return alert("Montant invalide.");

  // 👉 IMPORTANT : on enregistre ce membre pour la période courante
  ensureMemberForPeriod(member, period);

  const ok = confirmerOperation({
    modeLabel: "Revenu",
    typeLabel: "Revenu",
    member,
    category,
    amount,
    currency,
    periodValue: period
  });
  if (!ok) return;

  state.operations.push({
    id: uuid(),
    member,
    type: "income",
    category,
    label,
    currency,
    amount,
    period,
    dateTimeISO: nowISO,
    deleted: false,
    deletedAt: null
  });
  document.getElementById("incomeAmount").value = "";
  document.getElementById("incomeLabel").value = "";
  alert("Revenu enregistré avec succès.");
} else {
  const member = document.getElementById("opMember").value;
  const category = document.getElementById("opCategory").value;
  const label = (document.getElementById("opLabel").value || "").trim() || category;
  const type = document.getElementById("opType").value;
  const currency = document.getElementById("opCurrency").value;
  const amount = parseFloat((document.getElementById("opAmount").value || "").toString().replace(",", "."));

  if (!member) return alert("Choisissez un membre.");
  if (isNaN(amount) || amount <= 0) return alert("Montant invalide.");

  const typeLabel = type === "saving" ? "Épargne" : "Dépense";

  // 👉 IMPORTANT : on enregistre ce membre pour la période courante
  ensureMemberForPeriod(member, period);

  const ok = confirmerOperation({
    modeLabel: "Opération",
    typeLabel,
    member,
    category,
    amount,
    currency,
    periodValue: period
  });
  if (!ok) return;

  state.operations.push({
    id: uuid(),
    member,
    type,
    category,
    label,
    currency,
    amount,
    period,
    dateTimeISO: nowISO,
    deleted: false,
    deletedAt: null
  });
  document.getElementById("opAmount").value = "";
  document.getElementById("opLabel").value = "";
  alert("Opération enregistrée avec succès.");
}

saveState();
refreshAll();
}





function handleIncomeMemberChange() {
  ensureFixedStructures();

  const memberSelect = document.getElementById("incomeMember");
  if (!memberSelect) return;

  const member = memberSelect.value;

  const catSel      = document.getElementById("incomeCategory");
  const labelInput  = document.getElementById("incomeLabel");
  const currencySel = document.getElementById("incomeCurrency");
  const amountInput = document.getElementById("incomeAmount");

  const model = member ? state.fixedSalaries[member] : null;

  // Met à jour le bouton Activer / Désactiver
  updateFixedSalaryUI();

  if (model && model.active) {
    // 🔹 Il existe un salaire fixe actif → on pré-remplit
    if (catSel && model.category)   catSel.value = model.category;
    if (labelInput)                 labelInput.value = model.label || "";
    if (currencySel && model.currency) currencySel.value = model.currency;
    if (amountInput && typeof model.amount === "number") {
      amountInput.value = String(model.amount);
    }
  } else {
    // 🔹 Aucun salaire fixe actif → on nettoie pour éviter de garder l'ancien montant
    if (labelInput)  labelInput.value = "";
    if (amountInput) amountInput.value = "";
    // On peut garder la catégorie et la devise telles quelles
  }
}


function onToggleFixedSalary() {
  if (isReadOnly()) return;
  ensureFixedStructures();

  const memberSelect = document.getElementById("incomeMember");
  if (!memberSelect) return;

  const member = memberSelect.value;
  if (!member) {
    alert("Sélectionnez d’abord un membre.");
    return;
  }

  const existing = state.fixedSalaries[member];

  // 🔻 CAS 1 : il y a déjà un salaire fixe actif → on DÉSACTIVE sans demander de montant
  if (existing && existing.active) {
    existing.active = false;
    saveState();
    updateFixedSalaryUI();
    return;
  }

  // 🔺 CAS 2 : on active un nouveau salaire fixe → il faut un montant valide
  const rawAmount = (document.getElementById("incomeAmount").value || "").toString().replace(",", ".");
  const amount = parseFloat(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Saisissez un montant valide avant d’activer le salaire fixe.");
    return;
  }

  const category = document.getElementById("incomeCategory").value;
  const labelRaw = (document.getElementById("incomeLabel").value || "");
  const label = labelRaw.trim() || category;
  const currency = document.getElementById("incomeCurrency").value;

  state.fixedSalaries[member] = {
    active: true,
    category,
    label,
    currency,
    amount
  };

  saveState();
  updateFixedSalaryUI();
}


// ===== Gestion des salaires fixes (par membre) et dépenses fixes (par membre + catégorie) =====

function updateFixedSalaryUI() {
  ensureFixedStructures();
  const btn = document.getElementById("toggleFixedSalaryBtn");
  if (!btn) return;
  const memberSelect = document.getElementById("incomeMember");
  const member = memberSelect ? memberSelect.value : "";
  const model = member ? state.fixedSalaries[member] : null;
  const active = !!(model && model.active);
  btn.textContent = active ? "Désactiver" : "Activer";
  btn.classList.toggle("btn-fixed-active", active);
}

function updateFixedExpenseUI() {
  ensureFixedStructures();
  const btn = document.getElementById("toggleFixedExpenseBtn");
  if (!btn) return;
  const memberSelect = document.getElementById("opMember");
  const catSelect = document.getElementById("opCategory");
  const member = memberSelect ? memberSelect.value : "";
  const category = catSelect ? catSelect.value : "";
  let active = false;
  if (member && category) {
    const key = member + "|||" + category;
    const model = state.fixedExpenses[key];
    active = !!(model && model.active);
  }
  btn.textContent = active ? "Désactiver" : "Activer";
  btn.classList.toggle("btn-fixed-active", active);
}

// --- Pré-remplissage des salaires fixes (par membre) ---
function handleIncomeMemberChange() {
  ensureFixedStructures();

  const memberSelect = document.getElementById("incomeMember");
  if (!memberSelect) return;

  const member = memberSelect.value;

  const catSel      = document.getElementById("incomeCategory");
  const labelInput  = document.getElementById("incomeLabel");
  const currencySel = document.getElementById("incomeCurrency");
  const amountInput = document.getElementById("incomeAmount");

  const model = member ? state.fixedSalaries[member] : null;

  updateFixedSalaryUI();

  if (model && model.active) {
    if (catSel && model.category)   catSel.value = model.category;
    if (labelInput)                 labelInput.value = model.label || "";
    if (currencySel && model.currency) currencySel.value = model.currency;
    if (amountInput && typeof model.amount === "number") {
      amountInput.value = String(model.amount);
    }
  } else {
    if (labelInput)  labelInput.value = "";
    if (amountInput) amountInput.value = "";
  }
}

// --- Pré-remplissage des dépenses fixes (par membre + catégorie) ---
function handleOpMemberOrCategoryChange() {
  ensureFixedStructures();

  const memberSelect = document.getElementById("opMember");
  const catSelect    = document.getElementById("opCategory");
  if (!memberSelect || !catSelect) return;

  const member   = memberSelect.value;
  const category = catSelect.value;

  const labelInput  = document.getElementById("opLabel");
  const typeSel     = document.getElementById("opType");
  const currencySel = document.getElementById("opCurrency");
  const amountInput = document.getElementById("opAmount");

  let model = null;
  if (member && category) {
    const key = member + "|||" + category;
    model = state.fixedExpenses[key] || null;
  }

  updateFixedExpenseUI();

  if (model && model.active) {
    if (labelInput)  labelInput.value = model.label || "";
    if (typeSel && model.type) typeSel.value = model.type;
    if (currencySel && model.currency) currencySel.value = model.currency;
    if (amountInput && typeof model.amount === "number") {
      amountInput.value = String(model.amount);
    }
  } else {
    if (labelInput)  labelInput.value = "";
    if (amountInput) amountInput.value = "";
  }
}

// --- Bouton Activer/Désactiver salaire fixe ---
function onToggleFixedSalary() {
  if (isReadOnly()) return;
  ensureFixedStructures();

  const memberSelect = document.getElementById("incomeMember");
  if (!memberSelect) return;

  const member = memberSelect.value;
  if (!member) {
    alert("Sélectionnez d’abord un membre.");
    return;
  }

  const existing = state.fixedSalaries[member];

  // Si déjà actif → on désactive sans demander de montant
  if (existing && existing.active) {
    existing.active = false;
    saveState();
    updateFixedSalaryUI();
    return;
  }

  // Sinon, on active → il faut un montant valide
  const rawAmount = (document.getElementById("incomeAmount").value || "")
    .toString()
    .replace(/\s/g, "")
    .replace(",", ".");
  const amount = Number(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Saisissez un montant valide avant d’activer le salaire fixe.");
    return;
  }

  const category = document.getElementById("incomeCategory").value;
  const labelRaw = (document.getElementById("incomeLabel").value || "");
  const label = labelRaw.trim() || category;
  const currency = document.getElementById("incomeCurrency").value;

  state.fixedSalaries[member] = {
    active: true,
    category,
    label,
    currency,
    amount
  };

  saveState();
  updateFixedSalaryUI();
}

// --- Bouton Activer/Désactiver dépense fixe (membre + catégorie) ---
function onToggleFixedExpense() {
  if (isReadOnly()) return;
  ensureFixedStructures();

  const memberSelect = document.getElementById("opMember");
  const catSelect    = document.getElementById("opCategory");
  if (!memberSelect || !catSelect) return;

  const member   = memberSelect.value;
  const category = catSelect.value;

  if (!member) {
    alert("Sélectionnez d’abord un membre.");
    return;
  }
  if (!category) {
    alert("Sélectionnez d’abord une catégorie.");
    return;
  }

  const key = member + "|||" + category;
  const existing = state.fixedExpenses[key];

  // Si déjà actif → on désactive sans exiger de montant
  if (existing && existing.active) {
    existing.active = false;
    saveState();
    updateFixedExpenseUI();
    return;
  }

  // Sinon on active → il faut un montant valide
  const rawAmount = (document.getElementById("opAmount").value || "")
    .toString()
    .replace(/\s/g, "")
    .replace(",", ".");
  const amount = Number(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Saisissez un montant valide avant d’activer la dépense fixe.");
    return;
  }

  const labelRaw = (document.getElementById("opLabel").value || "");
  const label = labelRaw.trim() || category;
  const type = document.getElementById("opType").value;
  const currency = document.getElementById("opCurrency").value;

  state.fixedExpenses[key] = {
    active: true,
    member,
    category,
    label,
    type,
    currency,
    amount
  };

  saveState();
  updateFixedExpenseUI();
}

function deleteOperation(id) {
  if (isReadOnly()) return;
  const op = state.operations.find(o => o.id === id && !o.deleted);
  if (!op) return;
  if (!confirm("Supprimer cette opération ? Elle sera conservée dans le journal des suppressions.")) return;
  op.deleted = true;
  op.deletedAt = new Date().toISOString();
  saveState();
  refreshAll();
}

function restoreOperation(id) {
  if (isReadOnly()) return;
  const op = state.operations.find(o => o.id === id && o.deleted);
  if (!op) return;
  op.deleted = false;
  op.deletedAt = null;
  saveState();
  refreshAll();
}

function bulkDeleteOperations(ids) {
  if (isReadOnly()) return;

  const uniqueIds = Array.from(new Set(ids));
  if (!uniqueIds.length) {
    alert("Sélectionnez au moins une opération.");
    return;
  }

  if (!confirm(
    `Supprimer ${uniqueIds.length} opération(s) ? Elles seront conservées dans le journal des suppressions.`
  )) {
    return;
  }

  const nowISO = new Date().toISOString();
  let changed = false;

  state.operations.forEach(op => {
    if (uniqueIds.includes(op.id) && !op.deleted) {
      op.deleted = true;
      op.deletedAt = nowISO;
      changed = true;
    }
  });

  if (changed) {
    saveState();
    refreshAll();
  }
}

function bulkRestoreOperations(ids) {
  if (isReadOnly()) return;

  const uniqueIds = Array.from(new Set(ids));
  if (!uniqueIds.length) {
    alert("Sélectionnez au moins une opération à restaurer.");
    return;
  }

  if (!confirm(
    `Restaurer ${uniqueIds.length} opération(s) ? Elles réapparaîtront dans l’historique.`
  )) {
    return;
  }

  let changed = false;

  state.operations.forEach(op => {
    if (uniqueIds.includes(op.id) && op.deleted) {
      op.deleted = false;
      op.deletedAt = null;
      changed = true;
    }
  });

  if (changed) {
    saveState();
    refreshAll();
  }
}

function startEditOperation(id) {
  if (isReadOnly()) return;
  const op = state.operations.find(o => o.id === id && !o.deleted);
  if (!op) return;
  currentEditId = id;
  if (op.type === "income") {
    currentEditKind = "income";
    document.getElementById("incomeMember").value = op.member;
    document.getElementById("incomeCategory").value = op.category;
    document.getElementById("incomeLabel").value = op.label || "";
    document.getElementById("incomeCurrency").value = op.currency;
    document.getElementById("incomeAmount").value = op.amount;
    const incomeBtn = document.getElementById("addIncomeBtn");
    if (incomeBtn) {
      incomeBtn.textContent = t("entry_update_income_btn");
      incomeBtn.setAttribute("data-i18n", "entry_update_income_btn");
    }
  } else {
    currentEditKind = "op";
    document.getElementById("opMember").value = op.member;
    document.getElementById("opCategory").value = op.category;
    document.getElementById("opLabel").value = op.label || "";
    document.getElementById("opType").value = op.type === "saving" ? "saving" : "expense";
    document.getElementById("opCurrency").value = op.currency;
    document.getElementById("opAmount").value = op.amount;
   const opBtn = document.getElementById("addOpBtn");
    if (opBtn) {
      opBtn.textContent = t("entry_update_op_btn");
      opBtn.setAttribute("data-i18n", "entry_update_op_btn");
    }
  }

  // 👉 On bascule sur la page Saisie
  showPage("saisie");

  // 👉 Et on scroll jusqu'au bloc de saisie
  const bloc = document.getElementById("bloc-saisie");
  if (bloc) {
    bloc.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// Calculs
function getLastOperationForPeriod(period, type) {
  const candidates = state.operations
    .filter(op => !op.deleted && op.period === period && op.type === type);

  if (!candidates.length) return null;

  candidates.sort((a, b) => {
    const da = a.dateTimeISO || a.createdAt || "";
    const db = b.dateTimeISO || b.createdAt || "";
    return db.localeCompare(da); // la plus récente en premier
  });

  return candidates[0];
}

function getIncomeCategories(period, memberFilter = "__all__") {
  const cats = new Set();

  state.operations
    .filter(op => !op.deleted && op.period === period && op.type === "income")
    .forEach(op => {
      if (memberFilter !== "__all__" && op.member !== memberFilter) return;
      const c = (op.category || "Revenu").trim();
      if (c) cats.add(c);
    });

  return Array.from(cats);
}

function computeTotals(period, memberFilter = "__all__") {
  const res = {
    totalIncome: 0,
    totalExpense: 0,
    totalSaving: 0,
    remainder: 0,
    afterSaving: 0,
    perMember: {}
  };

  const members = getMembersForPeriod(period);

  // Initialise perMember avec les membres du mois
  members.forEach(m => {
    res.perMember[m] = { income: 0, expense: 0, saving: 0 };
  });

  state.operations
    .filter(op => !op.deleted && op.period === period)
    .forEach(op => {
      if (memberFilter !== "__all__" && op.member !== memberFilter) return;
      const val = convertToBase(op.amount, op.currency);

      if (!res.perMember[op.member]) {
        res.perMember[op.member] = { income: 0, expense: 0, saving: 0 };
      }

      if (op.type === "income") {
        res.totalIncome += val;
        res.perMember[op.member].income += val;
      } else if (op.type === "expense") {
        res.totalExpense += val;
        res.perMember[op.member].expense += val;
      } else if (op.type === "saving") {
        res.totalSaving += val;
        res.perMember[op.member].saving += val;
      }
    });

  res.remainder = res.totalIncome - res.totalExpense;
  res.afterSaving = res.remainder - res.totalSaving;
  return res;
}


function computeYearByMonth(year, memberFilter = "__all__") {
  const arr = [];
  for (let m = 1; m <= 12; m++) {
    const p = `${year}-${String(m).padStart(2,"0")}`;
    const t = computeTotals(p, memberFilter);
    arr.push({
      period: p,
      income: t.totalIncome,
      expense: t.totalExpense,
      saving: t.totalSaving,
      remainder: t.remainder,
      afterSaving: t.afterSaving
    });
  }
  return arr;
}

function computeYearTotals(year, memberFilter = "__all__") {
  const months = computeYearByMonth(year, memberFilter);
  return months.reduce((acc, m) => {
    acc.income += m.income;
    acc.expense += m.expense;
    acc.saving += m.saving;
    acc.remainder += m.remainder;
    acc.afterSaving += m.afterSaving;
    return acc;
  }, { income:0, expense:0, saving:0, remainder:0, afterSaving:0 });
}

// Vue d'ensemble

function renderSummary() {
  const { period, year } = getCurrentPeriod();
  const memberFilter = document.getElementById("summaryMemberFilter").value || "__all__";
  const totals = computeTotals(period, memberFilter);
  const yearTotals = computeYearTotals(year, memberFilter);

  // Libellé du mois pour les 4 KPI (ex : "novembre 2025")
  const periodLabel = formatPeriodLabel(period);

  const expPeriodEl = document.getElementById("kpiExpensePeriod");
  const incPeriodEl = document.getElementById("kpiIncomePeriod");
  const balPeriodEl = document.getElementById("kpiBalancePeriod");
  const savPeriodEl = document.getElementById("kpiSavingPeriod");

  if (expPeriodEl) expPeriodEl.textContent = periodLabel;
  if (incPeriodEl) incPeriodEl.textContent = periodLabel;
  if (balPeriodEl) balPeriodEl.textContent = periodLabel;
  if (savPeriodEl) savPeriodEl.textContent = periodLabel;

  // Sous-texte : dernière dépense du mois
  const expenseSubtitleEl = document.getElementById("kpiExpenseSubtitle");
  if (expenseSubtitleEl) {
    const lastExpense = getLastOperationForPeriod(period, "expense");
    if (lastExpense) {
      const amountBase = formatBase(
        convertToBase(lastExpense.amount, lastExpense.currency)
      );

      const rawLabel = (lastExpense.label || "").trim();
      const labelOrCat = rawLabel || lastExpense.category || "Dépense";

      expenseSubtitleEl.textContent =
        `Dernière dépense — ${labelOrCat} : ${amountBase} ${state.baseCurrency}`;
    } else {
      expenseSubtitleEl.textContent =
        "Dernière dépense : aucune pour l’instant.";
    }
  }

  // Sous-texte Revenus : en fonction des catégories présentes
  const incomeSubtitleEl = document.getElementById("kpiIncomeSubtitle");
  if (incomeSubtitleEl) {
    const incomeCats = getIncomeCategories(period, memberFilter);

    if (!incomeCats.length) {
      incomeSubtitleEl.textContent = "Aucun revenu saisi pour ce mois.";
    } else {
      const labels = incomeCats.map(c => c.toLowerCase());
      let listText;
      if (labels.length === 1) {
        listText = labels[0];
      } else if (labels.length === 2) {
        listText = `${labels[0]} et ${labels[1]}`;
      } else {
        listText = `${labels.slice(0, -1).join(", ")} et ${labels[labels.length - 1]}`;
      }
      const prefix = labels.length === 1 ? "Revenu inclus : " : "Revenus inclus : ";
      incomeSubtitleEl.textContent = prefix + listText + ".";
    }
  }

  // Sous-texte Épargne : objectif atteint ou non
  const savingSubtitleEl = document.getElementById("kpiSavingSubtitle");
  if (savingSubtitleEl) {
    if ((totals.totalSaving || 0) > 0) {
      savingSubtitleEl.textContent = "Objectif d’épargne mensuelle.";
    } else {
      savingSubtitleEl.textContent =
        "Objectif d’épargne mensuelle non atteint (aucune épargne saisie).";
    }
  }

  // Valeurs numériques brutes
  document.getElementById("monthIncome").textContent = formatBase(totals.totalIncome);
  document.getElementById("monthExpense").textContent = formatBase(totals.totalExpense);
  document.getElementById("monthSaving").textContent = formatBase(totals.totalSaving);
  document.getElementById("monthRemainder").textContent = formatBase(totals.remainder);
  document.getElementById("monthAfterSaving").textContent = formatBase(totals.afterSaving);
  document.getElementById("yearSavingCum").textContent = formatBase(yearTotals.saving);

  // Alimentation des 4 grandes cartes KPI du haut
  const symbol = getCurrencySymbol(state.baseCurrency || "EUR");

  const kpiIncome = document.getElementById("kpiMonthIncome");
  if (kpiIncome) kpiIncome.textContent =
    `${formatBase(totals.totalIncome)} ${symbol}`;

  const kpiExpense = document.getElementById("kpiMonthExpense");
  if (kpiExpense) kpiExpense.textContent =
    `${formatBase(totals.totalExpense)} ${symbol}`;

  const kpiSaving = document.getElementById("kpiMonthSaving");
  if (kpiSaving) kpiSaving.textContent =
    `${formatBase(totals.totalSaving)} ${symbol}`;

    const kpiRemainder = document.getElementById("kpiMonthRemainder");
  if (kpiRemainder) {
    // ⚠️ Solde disponible = après épargne
    kpiRemainder.textContent =
      `${formatBase(totals.afterSaving)} ${symbol}`;
  }

    // Ratios mensuels
  const inc = totals.totalIncome || 0;
  const exp = totals.totalExpense || 0;
  const sav = totals.totalSaving || 0;

  // 💡 Charge réelle = Dépenses + Épargne
  const totalCharge = exp + sav;

  // Dépenses + épargne / revenus
  const rEI = inc > 0 ? (totalCharge / inc) * 100 : 0;

  // Épargne / revenus
  const rSI = inc > 0 ? (sav / inc) * 100 : 0;

  // Épargne / (dépenses + épargne) → part d’épargne dans tout ce qui sort
  const rSE = totalCharge > 0 ? (sav / totalCharge) * 100 : 0;

  // Reste après épargne / revenus
  const rRI = inc > 0 ? (totals.afterSaving / inc) * 100 : 0;

  document.getElementById("ratioExpInc").textContent = inc > 0 ? rEI.toFixed(1) + " %" : "–";
  document.getElementById("ratioSavInc").textContent = inc > 0 ? rSI.toFixed(1) + " %" : "–";
  document.getElementById("ratioSavExp").textContent = totalCharge > 0 ? rSE.toFixed(1) + " %" : "–";
  document.getElementById("ratioRemInc").textContent = inc > 0 ? rRI.toFixed(1) + " %" : "–";


  // Mise en évidence du ratio Dépenses / Revenus (couleurs + clignotement)
  const ratioExpEl = document.getElementById("ratioExpInc");
  if (ratioExpEl) {
    ratioExpEl.classList.remove("ratio-ok", "ratio-warning", "ratio-danger", "ratio-blink");

    // ⚠️ Aucun revenu => aucune couleur, aucun clignotement
    if (inc <= 0) {
      // rien à faire de plus
    } else if (rEI < 50) {
      ratioExpEl.classList.add("ratio-ok");
    } else if (rEI < 90) {
      ratioExpEl.classList.add("ratio-warning");
    } else {
      // 90 % et plus → rouge + clignotement
      ratioExpEl.classList.add("ratio-danger", "ratio-blink");
    }
  }

  // Texte de comparaison avec le mois précédent
  const comparisonText = buildMonthlyComparisonAnalysis(period, memberFilter);

  // Texte d’analyse globale du mois (alerte budget)
  generateMonthlyAdvice(
    period,
    totals.totalIncome,
    totals.totalExpense,
    totals.totalSaving,
    comparisonText
  );

  // Détail par membre
  const tbody = document.getElementById("summaryDetailsBody");
  if (tbody) {
    tbody.innerHTML = "";
    Object.entries(totals.perMember).forEach(([member, mvals]) => {
      if (memberFilter !== "__all__" && member !== memberFilter) return;
      const tr = document.createElement("tr");
      const remM = mvals.income - mvals.expense;
      const afterM = remM - mvals.saving;
      [member, mvals.income, mvals.expense, mvals.saving, remM, afterM].forEach((v, idx) => {
        const td = document.createElement("td");
        td.textContent = idx === 0 ? v : formatBase(v);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  // Plus gros dépensier
  let topName = "–";
  let topVal = 0;
  Object.entries(totals.perMember).forEach(([member, mvals]) => {
    if (mvals.expense > topVal) {
      topVal = mvals.expense;
      topName = member;
    }
  });
  document.getElementById("topSpender").textContent =
    topVal > 0 ? `${topName} (${formatBase(topVal)})` : "–";
}



function buildMonthlyComparisonAnalysis(period, memberFilter) {
  try {
    if (!period) return "";
    const parts = period.split("-");
    if (parts.length !== 2) return "";
    let year = parseInt(parts[0], 10);
    let month = parseInt(parts[1], 10);
    if (isNaN(year) || isNaN(month)) return "";

    // Mois précédent
    if (month === 1) {
      month = 12;
      year -= 1;
    } else {
      month -= 1;
    }
    const prevPeriod = `${year}-${String(month).padStart(2, "0")}`;
    const prevLabel  = formatPeriodLabel(prevPeriod) || "le mois précédent";

    const isAll = !memberFilter || memberFilter === "__all__";

    const currentOps = (state.operations || []).filter(op =>
      !op.deleted &&
      op.period === period &&
      op.type === "expense" &&
      (isAll || op.member === memberFilter)
    );

    const prevOps = (state.operations || []).filter(op =>
      !op.deleted &&
      op.period === prevPeriod &&
      op.type === "expense" &&
      (isAll || op.member === memberFilter)
    );

    const toBaseSum = ops =>
      ops.reduce((sum, op) => sum + convertToBase(op.amount, op.currency), 0);

    const totalCurrent = toBaseSum(currentOps);
    const totalPrev    = toBaseSum(prevOps);

    if (totalPrev === 0 && totalCurrent === 0) {
      return "Aucune dépense enregistrée pour ces deux mois, comparaison impossible.";
    }
    if (totalPrev === 0 && totalCurrent > 0) {
      // Cas particulier : tout est vraiment « nouveau »
      return `Premières dépenses enregistrées ce mois-ci. ` +
             `Vous avez dépensé ${formatBaseWithSymbol(totalCurrent)} en ${formatPeriodLabel(period)} ` +
             `alors qu’aucune dépense n’était enregistrée en ${prevLabel}.`;
    }

    const diffAmount      = totalCurrent - totalPrev;
    const absDiffGlobal   = Math.abs(diffAmount);
    const diffRate        = diffAmount / totalPrev;
    const absRate         = Math.abs(diffRate);
    const seuilStable     = 0.03;

    let globalPart = "";
    if (absRate < seuilStable) {
      globalPart =
        `Vos dépenses sont globalement stables par rapport à ${prevLabel} ` +
        "(variation inférieure à 3 %).";
    } else if (diffAmount > 0) {
      globalPart =
        `Vos dépenses ont augmenté de ${formatBaseWithSymbol(diffAmount)} ` +
        `(${(diffRate * 100).toFixed(1)} %) par rapport à ${prevLabel}.`;
    } else {
      globalPart =
        `Vos dépenses ont diminué de ${formatBaseWithSymbol(absDiffGlobal)} ` +
        `(${(diffRate * 100).toFixed(1)} %) par rapport à ${prevLabel}.`;
    }

    // --- Analyse par poste pour trouver la cause principale ---

    const mapCurrent = {};
    const mapPrev    = {};

    const register = (map, op) => {
      const label = (op.label || "").trim();
      const cat   = (op.category || "Dépense").trim();
      const keyLabel = label || cat;
      const key  = `${op.member || "?"} | ${keyLabel}`;
      const val  = convertToBase(op.amount, op.currency);
      map[key] = (map[key] || 0) + val;
    };

    currentOps.forEach(op => register(mapCurrent, op));
    prevOps.forEach(op => register(mapPrev, op));

    const allKeys = new Set([
      ...Object.keys(mapCurrent),
      ...Object.keys(mapPrev)
    ]);

    let mainKey  = null;
    let mainDiff = 0;

    allKeys.forEach(key => {
      const cur = mapCurrent[key] || 0;
      const prev = mapPrev[key] || 0;
      const d = cur - prev;

      if (diffAmount > 0 && d <= 0) return;  // on cherche une hausse
      if (diffAmount < 0 && d >= 0) return;  // ou une baisse

      if (Math.abs(d) > Math.abs(mainDiff)) {
        mainDiff = d;
        mainKey  = key;
      }
    });

    if (!mainKey || Math.abs(mainDiff) < 5) {
      return globalPart;
    }

    const [memberName, labelOrCat] = mainKey.split(" | ");
    const absMain  = Math.abs(mainDiff);

    let causePart = "";
   if (diffAmount > 0) {
  // Le poste qui augmente le plus
  causePart =
    `Principalement lié à ${labelOrCat}` +
    (isAll ? ` — ${memberName}` : "") +
    ` : +${formatBaseWithSymbol(absMain)} par rapport à ${prevLabel}.`;
} else if (diffAmount < 0) {
  // Le poste qui diminue le plus
  causePart =
    `Principalement lié à ${labelOrCat}` +
    (isAll ? ` — ${memberName}` : "") +
    ` : -${formatBaseWithSymbol(absMain)} par rapport à ${prevLabel}.`;
}


    return globalPart + (causePart ? " " + causePart : "");
  } catch (e) {
    console.error("Erreur analyse comparée du mois :", e);
    return "";
  }
}


function generateMonthlyAdvice(period, income, expense, saving, comparisonText) {
  const mainAdvice = document.getElementById("summaryAdvice");
  const homeAdvice = document.getElementById("summaryAdviceHome");
  const targets = [mainAdvice, homeAdvice].filter(Boolean);
  if (!targets.length) return;

  const inc = Number(income) || 0;
  const exp = Number(expense) || 0;
  const sav = Number(saving) || 0;

  // 🔹 On considère maintenant que le "budget utilisé"
  //    = dépenses + épargne (comme sur la page Saisie)
  const used = exp + sav;

  let icon = "";
  let cssClass = "";
  let alertText = "";

  if (inc <= 0) {
    icon = "ℹ️";
    alertText = "Aucun revenu saisi ce mois-ci.";
    cssClass = "";
  } else {
    const expenseRatio = (exp / inc) * 100;      // part des dépenses seules
    const savingRatio  = (sav / inc) * 100;      // part de l’épargne
    const usedRatio    = (used / inc) * 100;     // dépenses + épargne

    // 🟢 / 🟠 / 🔴 basés maintenant sur usedRatio
    if (usedRatio < 50) {
      icon = "🟢";
      cssClass = "budget-ok";
      alertText =
        `Dépenses + épargne à ${usedRatio.toFixed(1)} % des revenus ` +
        `(dépenses ${expenseRatio.toFixed(1)} %, épargne ${savingRatio.toFixed(1)} %). ` +
        `Situation confortable.`;
    } else if (usedRatio < 80) {
      icon = "🟠";
      cssClass = "budget-warning";
      alertText =
        `Dépenses + épargne à ${usedRatio.toFixed(1)} % des revenus ` +
        `(dépenses ${expenseRatio.toFixed(1)} %, épargne ${savingRatio.toFixed(1)} %). ` +
        `Fin de mois à surveiller.`;
    } else if (usedRatio < 100) {
      icon = "🟠";
      cssClass = "budget-warning";
      alertText =
        `Dépenses + épargne proches des revenus ` +
        `(${usedRatio.toFixed(1)} % : dépenses ${expenseRatio.toFixed(1)} %, ` +
        `épargne ${savingRatio.toFixed(1)} %). Budget sous tension.`;
    } else {
      icon = "🔴";
      cssClass = "budget-danger";
      alertText =
        `Dépenses + épargne supérieures aux revenus ` +
        `(${usedRatio.toFixed(1)} % : dépenses ${expenseRatio.toFixed(1)} %, ` +
        `épargne ${savingRatio.toFixed(1)} %). Budget dans le rouge.`;
    }
  }

  const compText = (comparisonText && comparisonText.trim())
    ? comparisonText.trim()
    : "";
  const compIcon = compText ? "📊" : "";

  targets.forEach(el => {
    el.innerHTML = `
      <div class="analysis-content">
        <div class="analysis-half analysis-top ${cssClass}">
          <span class="analysis-icon">${icon}</span>
          <span class="analysis-text">${alertText}</span>
        </div>
        ${compText ? `
        <div class="analysis-separator"></div>
        <div class="analysis-half analysis-bottom">
          <span class="analysis-icon">${compIcon}</span>
          <span class="analysis-text">${compText}</span>
        </div>` : ""}
      </div>
    `;
  });
}


function updateSaisieBudgetBanner() {
  const banner = document.getElementById("saisieBudgetBanner");
  const textEl = document.getElementById("saisieBudgetText");
  if (!banner || !textEl) return;

  const { period } = getCurrentPeriod();
  const memberSelect = document.getElementById("topMemberFilter");
  const memberFilter = memberSelect ? (memberSelect.value || "__all__") : "__all__";

  const ops = state.operations
    .filter(op => !op.deleted && op.period === period)
    .filter(op => memberFilter === "__all__" || op.member === memberFilter);

  let income = 0;
  let expense = 0;

  ops.forEach(op => {
    const baseAmount = convertToBase(op.amount, op.currency);
    if (op.type === "income") {
      income += baseAmount;
    } else if (op.type === "expense" || op.type === "saving") {
      expense += baseAmount;
    }
  });

  // Réinitialiser
  banner.style.display = "none";
  banner.classList.remove("budget-warning", "budget-danger");

  if (!income || income <= 0) {
    // Pas de revenu → pas d’alerte
    return;
  }

  const ratio = (expense / income) * 100;
  const cibleTexte = (memberFilter === "__all__") ? "le foyer" : memberFilter;

  // Moins de 50 % → pas d’alerte sur Saisie
  if (ratio < 50) {
    return;
  }

  let message;
  if (ratio < 90) {
    banner.classList.add("budget-warning");
    message = `⚠ Vous avez déjà utilisé ${ratio.toFixed(1)} % de votre budget du mois pour ${cibleTexte}.`;
  } else {
    banner.classList.add("budget-danger");
    message = `🚨 Vous avez consommé ${ratio.toFixed(1)} % de votre budget du mois pour ${cibleTexte}.`;
  }

  textEl.textContent = message;
  banner.style.display = "block";
}

function renderRecentOperations() {
  const { period } = getCurrentPeriod();
  const memberFilterEl = document.getElementById("summaryMemberFilter");
  const memberFilter = memberFilterEl ? (memberFilterEl.value || "__all__") : "__all__";

  // On prépare les différents tableaux à remplir :
  const bodies = [];
  const mainBody = document.getElementById("recentOpsBody");
  const saisieBody = document.getElementById("recentOpsSaisieBody");

  if (mainBody) bodies.push(mainBody);
  if (saisieBody) bodies.push(saisieBody);
  if (!bodies.length) return;

  const ops = state.operations
    .filter(op => !op.deleted && op.period === period)
    .filter(op => memberFilter === "__all__" || op.member === memberFilter)
    .sort((a, b) => {
      // on veut les plus récentes en premier
      const ta = opDateKey(a);
      const tb = opDateKey(b);
      return tb.localeCompare(ta);
    });

  const recent = ops.slice(0, 10);

  bodies.forEach(tbody => {
    const hasActions = tbody.dataset.withActions === "1";
    tbody.innerHTML = "";

    if (!recent.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      // 1 (sélection) + 4 colonnes + éventuellement Actions
      td.colSpan = hasActions ? 7 : 6;
      // 🔹 texte multilingue
      td.textContent = t("entry_recent_empty");
      td.className = "empty-row";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    recent.forEach(op => {
      const tr = document.createElement("tr");

      // Colonne de sélection
      const tdSel = document.createElement("td");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "recent-select";
      cb.dataset.id = op.id;
      tdSel.appendChild(cb);

      // Date & heure
      const tdD = document.createElement("td");
      tdD.textContent = formatDateTime(op.dateTimeISO || op.createdAt || "");

      // Membre
      const tdM = document.createElement("td");
      tdM.textContent = op.member || "";

      // Type (Revenu / Dépense / Épargne) -> multilingue
      const tdT = document.createElement("td");
      let typeKey = "history_type_expense";
      if (op.type === "income") typeKey = "history_type_income";
      else if (op.type === "saving") typeKey = "history_type_saving";
      tdT.textContent = t(typeKey);

      // Catégorie -> même traduction que partout (Courses, Salary, etc.)
      const tdC = document.createElement("td");
      tdC.textContent = translateCategoryLabel(op.category || "");

      // Montant (base)
      const tdA = document.createElement("td");
      tdA.textContent = formatBaseWithSymbol(convertToBase(op.amount, op.currency));

      const cells = [tdSel, tdD, tdM, tdT, tdC, tdA];

      // Boutons d’action (Modifier / Supprimer) -> multilingues
      if (hasActions) {
        const tdAct = document.createElement("td");

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn secondary small-btn";
        editBtn.textContent = t("common_edit");
        editBtn.style.marginRight = "4px";
        editBtn.addEventListener("click", () => startEditOperation(op.id));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn secondary small-btn";
        delBtn.textContent = t("common_delete");
        delBtn.addEventListener("click", () => deleteOperation(op.id));

        tdAct.appendChild(editBtn);
        tdAct.appendChild(delBtn);
        cells.push(tdAct);
      }

      cells.forEach(td => tr.appendChild(td));
      tbody.appendChild(tr);
    });
  });
}


function initSaisieGroupsCollapsible() {
  const groups = document.querySelectorAll("#bloc-saisie .saisie-group");
  groups.forEach(group => {
    const title = group.querySelector("h3");
    if (!title) return;

    // Ajout du petit chevron ▾
    let icon = document.createElement("span");
    icon.className = "toggle-icon";
    icon.textContent = "▾";
    title.appendChild(icon);

    title.addEventListener("click", () => {
      const isCollapsed = group.classList.toggle("collapsed");
      icon.textContent = isCollapsed ? "▸" : "▾";
    });
  });
}

function opDateKey(op) {
  if (op.dateTimeISO) return op.dateTimeISO;
  if (op.createdAt) return op.createdAt;
  return "";
}

// =============================
// Catégories réellement utilisées
// =============================

// Catégories présentes dans l'historique détaillé (opérations NON supprimées)
function getUsedCategoriesForHistory() {
  const set = new Set();
  (state.operations || []).forEach(op => {
    if (op.deleted) return; // on ignore celles déjà supprimées
    const cat = (op.category || "").trim();
    if (cat) set.add(cat);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
}

// Catégories présentes dans le journal des suppressions (opérations supprimées)
function getUsedCategoriesForJournal() {
  const set = new Set();
  (state.operations || []).forEach(op => {
    if (!op.deleted) return; // ici on NE prend QUE les supprimées
    const cat = (op.category || "").trim();
    if (cat) set.add(cat);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
}

// Remplir les <select> de filtre de catégories dans Historique + Journal
function refreshCategoryFilters() {
  // ---- Historique ----
  const histSel = document.getElementById("historyCategoryFilter");
  if (histSel) {
    const previous = histSel.value;
    const cats = getUsedCategoriesForHistory();

    histSel.innerHTML = "";

    // Option "toutes"
    const optAll = document.createElement("option");
    optAll.value = "__all__";
    optAll.textContent = "Toutes les catégories";
    histSel.appendChild(optAll);

    // Puis uniquement les catégories qui ont des données
    cats.forEach(cat => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      histSel.appendChild(opt);
    });

    if (previous && Array.from(histSel.options).some(o => o.value === previous)) {
      histSel.value = previous;
    }
  }

  // ---- Journal des suppressions ----
  const journalSel = document.getElementById("journalCategoryFilter");
  if (journalSel) {
    const previous = journalSel.value;
    const cats = getUsedCategoriesForJournal();

    journalSel.innerHTML = "";

    const optAll = document.createElement("option");
    optAll.value = "__all__";
    optAll.textContent = "Toutes les catégories";
    journalSel.appendChild(optAll);

    cats.forEach(cat => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      journalSel.appendChild(opt);
    });

    if (previous && Array.from(journalSel.options).some(o => o.value === previous)) {
      journalSel.value = previous;
    }
  }
}

// Catégories utilisées dans l'historique détaillé
// period est optionnel : si absent → toutes périodes confondues
function getUsedCategoriesForHistory(period) {
  const set = new Set();
  (state.operations || []).forEach(op => {
    if (op.deleted) return;
    if (period && op.period !== period) return; // si period est défini, on filtre
    const cat = (op.category || "").trim();
    if (cat) set.add(cat);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
}

// Catégories utilisées dans le journal des suppressions
function getUsedCategoriesForJournal(period) {
  const set = new Set();
  (state.operations || []).forEach(op => {
    if (!op.deleted) return;
    if (period && op.period !== period) return;
    const cat = (op.category || "").trim();
    if (cat) set.add(cat);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
}


// Recharge les listes déroulantes "Type / Catégorie" pour HISTORIQUE + JOURNAL
function refreshHistoryCategoryFilter() {
  const historyMonthEl = document.getElementById("historyDateFilter");
  const { period: currentPeriod } = getCurrentPeriod();
  const periodToUse =
    historyMonthEl && historyMonthEl.value ? historyMonthEl.value : currentPeriod;

  const sel = document.getElementById("historyCategoryFilter");
  if (!sel) return;

  const previous = sel.value;
  const cats = getUsedCategoriesForHistory(periodToUse);

  sel.innerHTML = "";

  const optAll = document.createElement("option");
  optAll.value = "__all__";
  optAll.textContent = t("history_filter_all_categories");
  sel.appendChild(optAll);

  cats.forEach(cat => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = translateCategoryLabel(cat);
    sel.appendChild(opt);
  });

  if (previous && Array.from(sel.options).some(o => o.value === previous)) {
    sel.value = previous;
  }
}

function refreshJournalCategoryFilter() {
  const journalMonthEl = document.getElementById("journalDateFilter");
  const { period: currentPeriod } = getCurrentPeriod();
  const periodToUse =
    journalMonthEl && journalMonthEl.value ? journalMonthEl.value : currentPeriod;

  const sel = document.getElementById("journalCategoryFilter");
  if (!sel) return;

  const previous = sel.value;
  const cats = getUsedCategoriesForJournal(periodToUse);

  sel.innerHTML = "";

  const optAll = document.createElement("option");
  optAll.value = "__all__";
  optAll.textContent = t("history_filter_all_categories");
  sel.appendChild(optAll);

  cats.forEach(cat => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = translateCategoryLabel(cat);
    sel.appendChild(opt);
  });

  if (previous && Array.from(sel.options).some(o => o.value === previous)) {
    sel.value = previous;
  }
}

// Historique

function renderHistory() {
  const historyMonthEl = document.getElementById("historyDateFilter");
  const selectedMonth = historyMonthEl ? historyMonthEl.value : "";
  const { period: currentPeriod } = getCurrentPeriod();

  // Si un mois est choisi dans le filtre, on l'utilise (ex : "2025-10")
  // Sinon, on reste sur la période du haut (ex : "2025-11")
  const periodToUse = selectedMonth || currentPeriod;

  const memberFilter =
    document.getElementById("historyMemberFilter").value || "__all__";
  const catFilter =
    document.getElementById("historyCategoryFilter").value || "__all__";

  const tbody = document.getElementById("historyBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  const ops = state.operations
    .filter(op => !op.deleted && op.period === periodToUse)
    .sort((a, b) => {
      const da = opDateKey(a);
      const db = opDateKey(b);
      return da.localeCompare(db);
    });

  if (!ops.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    // 1 (sélection) + 6 colonnes + Actions
    td.colSpan = 8;
       td.textContent = t("history_empty_month") || "Aucune opération pour ce mois.";
    td.className = "empty-row";
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  ops.forEach(op => {
    if (memberFilter !== "__all__" && op.member !== memberFilter) return;

    // Filtre catégorie
    if (catFilter && catFilter !== "__all__") {
      const cat = (op.category || "").trim();
      if (cat !== catFilter) return;
    }

    const tr = document.createElement("tr");

    // Colonne de sélection
    const tdSel = document.createElement("td");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.className = "history-select";
    cb.dataset.id = op.id;
    tdSel.appendChild(cb);

    const tdD = document.createElement("td");
    tdD.textContent = formatDateTime(op.dateTimeISO);

    const tdM = document.createElement("td");
    tdM.textContent = op.member;

        const tdT = document.createElement("td");
    let typeKey = "history_type_expense";
    if (op.type === "income") typeKey = "history_type_income";
    else if (op.type === "saving") typeKey = "history_type_saving";
    tdT.textContent = t(typeKey);

       const tdC = document.createElement("td");
    tdC.textContent = translateCategoryLabel(op.category || "");

       const tdL = document.createElement("td");
    tdL.textContent = translateOperationLabel(op.label || "", op.category || "");

    const tdA = document.createElement("td");
    tdA.textContent = formatBaseWithSymbol(
      convertToBase(op.amount, op.currency)
    );

    const tdAct = document.createElement("td");
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn secondary small-btn";
    editBtn.textContent = t("common_edit");
    editBtn.style.marginRight = "4px";
    editBtn.addEventListener("click", () => startEditOperation(op.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn secondary small-btn";
     delBtn.textContent = t("common_delete");
    delBtn.addEventListener("click", () => deleteOperation(op.id));

    tdAct.appendChild(editBtn);
    tdAct.appendChild(delBtn);

    tr.appendChild(tdSel);
    tr.appendChild(tdD);
    tr.appendChild(tdM);
    tr.appendChild(tdT);
    tr.appendChild(tdC);
    tr.appendChild(tdL);
    tr.appendChild(tdA);
    tr.appendChild(tdAct);

    tbody.appendChild(tr);
  });
}

function renderJournal() {
  const dateFilterEl = document.getElementById("journalDateFilter");
  const selectedMonth = dateFilterEl ? dateFilterEl.value : "";
  const { period: currentPeriod } = getCurrentPeriod();

  // Si un mois est choisi dans le filtre du journal, on l’utilise,
  // sinon on se cale sur la période courante.
  const periodToUse = selectedMonth || currentPeriod;

  const memberFilter =
    document.getElementById("journalMemberFilter").value || "__all__";
  const catFilter =
    document.getElementById("journalCategoryFilter").value || "__all__";

  const tbody = document.getElementById("journalBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  // On ne regarde PLUS le mois en haut,
  // mais le mois choisi pour le journal (periodToUse)
  const ops = state.operations
    .filter(op => op.deleted && op.period === periodToUse)
    .sort((a, b) => {
      const da = opDateKey(a);
      const db = opDateKey(b);
      return da.localeCompare(db);
    });

  if (!ops.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    // 1 (sélection) + 6 colonnes + Action
    td.colSpan = 8;
    t("journal_empty_month") || "Aucune opération supprimée pour ce mois.";
    td.className = "empty-row";
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  ops.forEach(op => {
    // Filtre membre
    if (memberFilter !== "__all__" && op.member !== memberFilter) return;

    // Filtre catégorie
    if (catFilter && catFilter !== "__all__") {
      const cat = (op.category || "").trim();
      if (cat !== catFilter) return;
    }

    const tr = document.createElement("tr");

    // Colonne de sélection
    const tdSel = document.createElement("td");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.className = "journal-select";
    cb.dataset.id = op.id;
    tdSel.appendChild(cb);

    const tdDel = document.createElement("td");
    tdDel.textContent = formatDateTime(op.deletedAt || "");

    const tdM = document.createElement("td");
    tdM.textContent = op.member;

        const tdT = document.createElement("td");
    let typeKey = "history_type_expense";
    if (op.type === "income") typeKey = "history_type_income";
    else if (op.type === "saving") typeKey = "history_type_saving";
    tdT.textContent = t(typeKey);

    const tdC = document.createElement("td");
    tdC.textContent = translateCategoryLabel(op.category || "");

       const tdL = document.createElement("td");
    tdL.textContent = translateOperationLabel(op.label || "", op.category || "");

    const tdA = document.createElement("td");
    tdA.textContent = formatBaseWithSymbol(
      convertToBase(op.amount, op.currency)
    );

    const tdAct = document.createElement("td");
    const resBtn = document.createElement("button");
    resBtn.type = "button";
    resBtn.className = "btn secondary small-btn";
        resBtn.textContent = t("common_restore");
    resBtn.addEventListener("click", () => restoreOperation(op.id));
    tdAct.appendChild(resBtn);

    tr.appendChild(tdSel);
    tr.appendChild(tdDel);
    tr.appendChild(tdM);
    tr.appendChild(tdT);
    tr.appendChild(tdC);
    tr.appendChild(tdL);
    tr.appendChild(tdA);
    tr.appendChild(tdAct);

    tbody.appendChild(tr);
  });
}

// Courbes
function renderMonthChart() {
  const { period } = getCurrentPeriod();
  const memberFilter =
    document.getElementById("chartMemberFilter").value || "__all__";
  const t = computeTotals(period, memberFilter);

  // 🔹 Textes dans la bonne langue
  const dic =
    (typeof state !== "undefined" &&
      I18N_DICTIONARY[state.language || "fr"]) ||
    I18N_DICTIONARY.fr;

  const labels = [
    dic.analysis_legend_income || "Revenu",
    dic.analysis_legend_expense || "Dépenses",
    dic.analysis_legend_saving || "Épargne",
    dic.analysis_legend_remainder || "Reste"
  ];
  const data = [t.totalIncome, t.totalExpense, t.totalSaving, t.remainder];

  const canvas = document.getElementById("monthChartCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  if (monthChart) monthChart.destroy();

  // 🎨 Couleurs d'axes selon le thème (clair / sombre)
  const isDarkTheme = document.body.classList.contains("theme-dark");
const axisColor = isDarkTheme ? "#e5e7eb" : "#111827";
const gridColor = isDarkTheme
  ? "rgba(148,163,184,0.45)"
  : "rgba(148,163,184,0.35)";

  monthChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: dic.analysis_month_chart_dataset || "Montant",
          data,
          backgroundColor: [
            "#22c55e", // income
            "#2563eb", // expense
            "#facc15", // saving
            "#6b7280"  // remainder
          ]
        }
      ]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: axisColor
          },
          border: {
            color: axisColor,
            width: 1
          }
        },
        y: {
          beginAtZero: true,
          grid: {
            color: gridColor
          },
          ticks: {
            color: axisColor,
            // Même logique : 1000 => "1 k"
            callback: function (value) {
              const v = Number(value) || 0;
              if (Math.abs(v) >= 1000) {
                const k = v / 1000;
                return (
                  (Math.round(k * 10) / 10).toString().replace(".", ",") + " k"
                );
              }
              return value;
            }
          },
          border: {
            color: axisColor,
            width: 1
          }
        }
      }
    }
  });
}


function renderYearChart() {
  // 1) Période & filtre membre
  const { year } = getCurrentPeriod();
  const memberFilter =
    document.getElementById("yearSummaryMemberFilter").value || "__all__";

  const series = computeYearByMonth(year, memberFilter);

  // Si aucune donnée -> on nettoie le graphique et on sort
  if (!series || !series.length) {
    if (yearChart) {
      yearChart.destroy();
      yearChart = null;
    }
    return;
  }

  // 2) Libellés de mois (X) au lieu de 01, 02, ...
  const monthLabels = [
    "janv.", "févr.", "mars", "avr.", "mai", "juin",
    "juil.", "août", "sept.", "oct.", "nov.", "déc."
  ];

  const labels = series.map(m => {
    const monthStr = m.period.slice(5, 7); // "01".."12"
    const monthIdx = parseInt(monthStr, 10) - 1;
    return monthLabels[monthIdx] || m.period;
  });

  // 3) Séries de données
  const income    = series.map(m => m.income);
  const expense   = series.map(m => m.expense);
  const saving    = series.map(m => m.saving);
  const remainder = series.map(m => m.remainder);

  const canvas = document.getElementById("yearChartCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  if (yearChart) yearChart.destroy();

  // Palette alignée avec les KPI (mêmes familles de couleurs)
  const palette = {
    income:  {
      border: "#22c55e",
      background: "rgba(34,197,94,0.18)"          // vert (Revenus)
    },
    expense: {
      border: "#2563eb",
      background: "rgba(37,99,235,0.18)"         // bleu (Dépenses)
    },
    saving:  {
      border: "#fb923c",
      background: "rgba(251,146,60,0.20)"        // orange (Épargne du mois)
    },
    rest:    {
      border: "#fde047",
      background: "rgba(253,224,71,0.22)"        // jaune (Reste)
    }
  };

  // 🎨 Couleurs d'axes selon le thème (clair / sombre)
  const isDarkTheme = document.body.classList.contains("theme-dark");
  const axisColor = isDarkTheme ? "#e5e7eb" : "#111827";
  const gridColor = isDarkTheme
    ? "rgba(148,163,184,0.45)"
    : "rgba(148,163,184,0.35)";

  yearChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Revenus",
          data: income,
          borderColor: palette.income.border,
          backgroundColor: palette.income.background,
          tension: 0.35,
          fill: true,
          borderWidth: 1.5,
          pointRadius: 2,
          pointHoverRadius: 3
        },
        {
          label: "Dépenses",
          data: expense,
          borderColor: palette.expense.border,
          backgroundColor: palette.expense.background,
          tension: 0.35,
          fill: true,
          borderWidth: 1.5,
          pointRadius: 2,
          pointHoverRadius: 3
        },
        {
          label: "Épargne",
          data: saving,
          borderColor: palette.saving.border,
          backgroundColor: palette.saving.background,
          tension: 0.35,
          fill: true,
          borderWidth: 1.5,
          pointRadius: 2,
          pointHoverRadius: 3
        },
        {
          label: "Reste",
          data: remainder,
          borderColor: palette.rest.border,
          backgroundColor: palette.rest.background,
          tension: 0.35,
          fill: true,
          borderWidth: 1.5,
          pointRadius: 2,
          pointHoverRadius: 3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false
      },
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: function (context) {
              const value = context.parsed.y || 0;
              return context.dataset.label + " : " + formatBase(value);
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            display: false
          },
          ticks: {
            maxRotation: 0,
            minRotation: 0,
            color: axisColor,
            font: { size: 11 }
          },
          border: {
            color: axisColor,
            width: 1
          }
        },
        y: {
          beginAtZero: true,
          grid: {
            color: gridColor
          },
          ticks: {
            color: axisColor,
            font: { size: 11 },
            // Format "10 k", "25 k", etc.
            callback: function (value) {
              if (Math.abs(value) >= 1000) {
                const k = value / 1000;
                return (
                  (Math.round(k * 10) / 10)
                    .toString()
                    .replace(".", ",") + " k"
                );
              }
              return value;
            }
          },
          border: {
            color: axisColor,
            width: 1
          }
        }
      }
    }
  });
}


function generateYearAdvice(year, totals) {
  const el = document.getElementById("yearAdvice");
  if (!el) return;

  const inc = totals.income || 0;
  const exp = totals.expense || 0;
  const sav = totals.saving || 0;

  // Langue actuelle (avec secours en fr)
  const lang =
    (typeof state !== "undefined" && state.language) ||
    (typeof getAppLanguage === "function" ? getAppLanguage() : "fr") ||
    "fr";

  const L = (fr, en, es, de) => {
    switch (lang) {
      case "en":
        return en;
      case "es":
        return es;
      case "de":
        return de;
      default:
        return fr;
    }
  };

  if (!inc && !exp && !sav) {
    el.textContent = L(
      `Aucune donnée enregistrée pour l’année ${year} pour l’instant.`,
      `No data recorded yet for year ${year}.`,
      `No hay datos registrados por ahora para el año ${year}.`,
      `Für das Jahr ${year} sind derzeit keine Daten erfasst.`
    );
    return;
  }

  if (inc <= 0) {
    el.textContent = L(
      `Des dépenses ou de l’épargne existent pour ${year}, mais aucun revenu n’a été saisi. Vérifiez vos données.`,
      `Some expenses or savings exist for ${year}, but no income has been recorded. Please check your data.`,
      `Hay gastos o ahorros registrados para ${year}, pero ningún ingreso. Verifica tus datos.`,
      `Es gibt Ausgaben oder Ersparnisse für ${year}, aber keine Einnahmen. Bitte Daten prüfen.`
    );
    return;
  }

  const expenseRatio = (exp / inc) * 100;
  const savingRatio = (sav / inc) * 100;

  const prevYear = year - 1;
  const prevTotals = computeYearTotals(prevYear);
  const prevInc = prevTotals.income || 0;
  const prevExpRatio =
    prevInc > 0 ? (prevTotals.expense / prevInc) * 100 : null;
  const prevSavRatio =
    prevInc > 0 ? (prevTotals.saving / prevInc) * 100 : null;

  const parts = [];

  // 🔹 Analyse principale de l’année
  if (expenseRatio < 50 && savingRatio >= 10) {
    parts.push(
      L(
        `En ${year}, vos dépenses représentent ${expenseRatio.toFixed(
          1
        )} % de vos revenus et votre épargne ${savingRatio.toFixed(
          1
        )} %. La gestion annuelle est très saine.`,
        `In ${year}, your expenses represent ${expenseRatio.toFixed(
          1
        )} % of your income and your saving ${savingRatio.toFixed(
          1
        )} %. Your yearly management is very healthy.`,
        `En ${year}, tus gastos representan el ${expenseRatio.toFixed(
          1
        )} % de tus ingresos y tu ahorro el ${savingRatio.toFixed(
          1
        )} %. La gestión anual es muy sana.`,
        `Im Jahr ${year} betragen Ihre Ausgaben ${expenseRatio.toFixed(
          1
        )} % Ihres Einkommens und Ihre Ersparnis ${savingRatio.toFixed(
          1
        )} %. Die Jahresführung ist sehr solide.`
      )
    );
  } else if (expenseRatio <= 80) {
    parts.push(
      L(
        `En ${year}, vos dépenses représentent ${expenseRatio.toFixed(
          1
        )} % de vos revenus et votre épargne ${savingRatio.toFixed(
          1
        )} %. Le budget reste globalement équilibré, avec une marge d’amélioration possible.`,
        `In ${year}, your expenses are ${expenseRatio.toFixed(
          1
        )} % of your income and your saving ${savingRatio.toFixed(
          1
        )} %. The budget is overall balanced, with room for improvement.`,
        `En ${year}, tus gastos son el ${expenseRatio.toFixed(
          1
        )} % de tus ingresos y tu ahorro el ${savingRatio.toFixed(
          1
        )} %. El presupuesto está globalmente equilibrado, con margen de mejora.`,
        `Im Jahr ${year} liegen Ihre Ausgaben bei ${expenseRatio.toFixed(
          1
        )} % Ihres Einkommens und Ihre Ersparnis bei ${savingRatio.toFixed(
          1
        )} %. Das Budget ist insgesamt ausgewogen, mit Verbesserungsspielraum.`
      )
    );
  } else {
    parts.push(
      L(
        `En ${year}, vos dépenses représentent ${expenseRatio.toFixed(
          1
        )} % de vos revenus et votre épargne ${savingRatio.toFixed(
          1
        )} %. La pression des charges est forte : un tri par postes peut aider à regagner de la marge.`,
        `In ${year}, your expenses account for ${expenseRatio.toFixed(
          1
        )} % of your income and your saving ${savingRatio.toFixed(
          1
        )} %. The pressure of expenses is high: reviewing each category can help recover margin.`,
        `En ${year}, tus gastos representan el ${expenseRatio.toFixed(
          1
        )} % de tus ingresos y tu ahorro el ${savingRatio.toFixed(
          1
        )} %. La presión de los gastos es fuerte: revisar las partidas puede ayudarte a recuperar margen.`,
        `Im Jahr ${year} machen Ihre Ausgaben ${expenseRatio.toFixed(
          1
        )} % Ihres Einkommens aus und Ihre Ersparnis ${savingRatio.toFixed(
          1
        )} %. Die Ausgabenbelastung ist hoch: eine Überprüfung der Posten kann helfen, wieder Spielraum zu gewinnen.`
      )
    );
  }

  // 🔹 Comparaison avec l’année précédente – dépenses
  if (prevInc > 0 && prevExpRatio != null) {
    const diffExp = expenseRatio - prevExpRatio;
    if (diffExp < -2) {
      parts.push(
        L(
          `Par rapport à ${prevYear}, le poids des dépenses dans vos revenus a diminué de ${Math.abs(
            diffExp
          ).toFixed(1)} points. Vous progressez dans la maîtrise de vos charges annuelles.`,
          `Compared with ${prevYear}, the share of expenses in your income has decreased by ${Math.abs(
            diffExp
          ).toFixed(1)} points. You are improving the control of yearly expenses.`,
          `En comparación con ${prevYear}, el peso de los gastos en tus ingresos ha bajado ${Math.abs(
            diffExp
          ).toFixed(1)} puntos. Vas progresando en el control de tus gastos anuales.`,
          `Im Vergleich zu ${prevYear} ist der Anteil der Ausgaben an Ihrem Einkommen um ${Math.abs(
            diffExp
          ).toFixed(1)} Punkte gesunken. Sie verbessern die Kontrolle Ihrer jährlichen Ausgaben.`
        )
      );
    } else if (diffExp > 2) {
      parts.push(
        L(
          `Par rapport à ${prevYear}, le poids des dépenses a augmenté de ${diffExp.toFixed(
            1
          )} points. Un examen détaillé des principaux postes (logement, énergie, crédits, loisirs…) peut aider à ajuster.`,
          `Compared with ${prevYear}, the share of expenses has increased by ${diffExp.toFixed(
            1
          )} points. A detailed review of major items (housing, energy, loans, leisure…) may help you adjust.`,
          `En comparación con ${prevYear}, el peso de los gastos ha aumentado ${diffExp.toFixed(
            1
          )} puntos. Revisar en detalle los grandes bloques (vivienda, energía, créditos, ocio…) puede ayudarte a ajustar.`,
          `Im Vergleich zu ${prevYear} ist der Anteil der Ausgaben um ${diffExp.toFixed(
            1
          )} Punkte gestiegen. Eine detaillierte Prüfung der Hauptposten (Wohnen, Energie, Kredite, Freizeit …) kann hilfreich sein.`
        )
      );
    } else {
      parts.push(
        L(
          `Comparé à ${prevYear}, le poids global de vos dépenses reste stable.`,
          `Compared with ${prevYear}, the overall weight of your expenses remains stable.`,
          `En comparación con ${prevYear}, el peso global de tus gastos se mantiene estable.`,
          `Im Vergleich zu ${prevYear} bleibt das Gewicht Ihrer Ausgaben insgesamt stabil.`
        )
      );
    }
  }

  // 🔹 Comparaison avec l’année précédente – épargne
  if (prevInc > 0 && prevSavRatio != null && savingRatio > 0) {
    const diffSav = savingRatio - prevSavRatio;
    if (diffSav > 1.5) {
      parts.push(
        L(
          `Votre effort d’épargne annuel est en hausse par rapport à ${prevYear} (+${diffSav.toFixed(
            1
          )} points). Votre coussin de sécurité se renforce.`,
          `Your yearly saving effort is higher than in ${prevYear} (+${diffSav.toFixed(
            1
          )} points). Your safety cushion is getting stronger.`,
          `Tu esfuerzo de ahorro anual aumenta respecto a ${prevYear} (+${diffSav.toFixed(
            1
          )} puntos). Tu colchón de seguridad se refuerza.`,
          `Ihre jährliche Sparanstrengung ist gegenüber ${prevYear} gestiegen (+${diffSav.toFixed(
            1
          )} Punkte). Ihr Sicherheitspolster wird stärker.`
        )
      );
    } else if (diffSav < -1.5) {
      parts.push(
        L(
          `Votre taux d’épargne annuel est en baisse par rapport à ${prevYear} (${diffSav.toFixed(
            1
          )} points). Si la situation le permet, essayez de préserver au moins une petite épargne régulière.`,
          `Your yearly saving rate is lower than in ${prevYear} (${diffSav.toFixed(
            1
          )} points). If possible, try to keep at least a small regular saving.`,
          `Tu tasa de ahorro anual baja respecto a ${prevYear} (${diffSav.toFixed(
            1
          )} puntos). Si tu situación lo permite, intenta mantener al menos un pequeño ahorro regular.`,
          `Ihre jährliche Sparquote ist im Vergleich zu ${prevYear} gesunken (${diffSav.toFixed(
            1
          )} Punkte). Wenn es Ihre Situation erlaubt, versuchen Sie, zumindest ein kleines regelmäßiges Sparen beizubehalten.`
        )
      );
    }
  }

  el.textContent = parts.join(" ");
}

// Export CSV

function exportHistoryCSV(mode) {
  const { period, year } = getCurrentPeriod();
  const rows = [["Date","Membre","Type","Catégorie","Libellé","Montant base"]];

  state.operations
    .filter(op => !op.deleted)
    .forEach(op => {
      if (mode === "month" && op.period !== period) return;
      if (mode === "year" && !op.period.startsWith(String(year) + "-")) return;
      rows.push([
        formatDateTime(op.dateTimeISO),
        op.member,
        op.type === "income" ? "Revenu" : op.type === "expense" ? "Dépense" : "Épargne",
        op.category,
        op.label || "",
        formatBase(convertToBase(op.amount, op.currency))
      ]);
    });

  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(";")).join("\n");
  const csvWithBom = "\uFEFF" + csv;
  const blob = new Blob([csvWithBom], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0,10);
  if (mode === "month") {
    a.download = `historique_mois_${period}_${stamp}.csv`;
  } else {
    a.download = `historique_annee_${year}_${stamp}.csv`;
  }
  a.href = url;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Impression ciblée

function printSection(bodyId) {
  const body = document.getElementById(bodyId);
  const card = body ? body.closest(".card") : null;
  if (!card) {
    window.print();
    return;
  }
  const all = document.querySelectorAll(".card, .app-header, .app-footer");
  all.forEach(el => {
    if (el === card) {
      el.classList.add("print-focus");
      el.classList.remove("no-print");
    } else {
      el.classList.add("no-print");
      el.classList.remove("print-focus");
    }
  });
  window.print();
  all.forEach(el => {
    el.classList.remove("no-print");
    el.classList.remove("print-focus");
  });
}

// Blocs repliables

function initCollapsibles() {
  document.querySelectorAll(".card").forEach(card => {
    const header = card.querySelector(".card-header");
    const body   = card.querySelector(".card-body");
    if (!header || !body) return;

        // 👉 On NE met pas de +/- ni de croix sur :
    // "Calculatrice de conversion" et "Historique des saisies"
    const titleEl   = header.querySelector(".card-title, h2, h3, span");
    const titleText = titleEl ? titleEl.textContent.trim() : "";

    if (
      titleText.includes("Calculatrice de conversion") ||
      titleText.includes("Historique des saisies")
    ) {
      // On laisse ces deux cartes fixes, sans bouton de repli
      return;
    }

    let actions = header.querySelector(".card-header-actions");
    if (!actions) {
      actions = document.createElement("div");
      actions.className = "card-header-actions";
      header.appendChild(actions);
    }

    // Bouton pour replier / déplier le contenu (– / +)
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn secondary small-btn toggle-card-btn";
    btn.textContent = "–";
    btn.title = "Réduire / développer le bloc";

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const collapsed = card.classList.toggle("card-collapsed");
      body.style.display = collapsed ? "none" : "";
      btn.textContent = collapsed ? "+" : "–";
    });

    actions.appendChild(btn);

  });
}

// Outils rapides de l'accueil : ouvre la page Outils
function initHomeShortcuts() {
  const btnCalc = document.getElementById("homeOpenConversion");
  const btnHist = document.getElementById("homeOpenHistory");

  if (btnCalc) {
    btnCalc.addEventListener("click", () => {
      showPage("outils");
      // On ouvre le groupe "Paramètres & calculatrice"
      if (typeof setOutilsGroup === "function") {
        setOutilsGroup("params");
      }
      const calcCard = document.querySelector("[data-block='calc']");
      if (calcCard) {
        calcCard.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  if (btnHist) {
    btnHist.addEventListener("click", () => {
      showPage("outils");
      // On ouvre le groupe "Historique & suppressions"
      if (typeof setOutilsGroup === "function") {
        setOutilsGroup("history");
      }
      const histCard = document.querySelector("[data-block='historique']");
      if (histCard) {
        histCard.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }
}

// Init

// Init

function initControls() {
  const picker = document.getElementById("periodPicker");
  if (picker) {
    // Cliquer n'importe où sur la ligne ouvre le sélecteur de mois
    const row = document.querySelector("#bloc-periode .form-row");
    if (row) {
      row.addEventListener("click", (e) => {
        // Si on clique déjà dans l'input, on laisse le comportement normal
        if (e.target === picker) return;
        try {
          if (typeof picker.showPicker === "function") {
            picker.showPicker();
          } else {
            picker.focus();
            picker.click();
          }
        } catch (err) {
          picker.focus();
        }
      });
    }
	
  // Pliage / dépliage de la liste des taux de change
  const toggleRatesBtn = document.getElementById("toggleRatesBtn");
  const ratesWrapper = document.querySelector(".rates-table-wrapper");
  const ratesHelp = document.querySelector(".rates-help");

  if (toggleRatesBtn && ratesWrapper) {
    let ratesVisible = false;

    const updateRatesVisibility = () => {
      if (ratesVisible) {
        ratesWrapper.style.display = "";
        if (ratesHelp) ratesHelp.style.display = "";
        toggleRatesBtn.textContent = "Masquer la liste des taux";
      } else {
        ratesWrapper.style.display = "none";
        if (ratesHelp) ratesHelp.style.display = "none";
        toggleRatesBtn.textContent = "Afficher la liste des taux";
      }
    };

  const roundingRadios = document.querySelectorAll("input[name='roundingMode']");
  if (roundingRadios && roundingRadios.length) {
    roundingRadios.forEach(r => {
      if (r.value === (state.roundingMode || "detailed")) {
        r.checked = true;
      }
      r.addEventListener("change", () => {
        if (r.checked) {
          state.roundingMode = r.value;
          saveState();
          refreshAll();
        }
      });
    });
  }

  // === Réglages : code PIN ===
  const pinInput = document.getElementById("pinCodeInput");
  const savePinBtn = document.getElementById("savePinBtn");
  const clearPinBtn = document.getElementById("clearPinBtn");
  const pinStatusText = document.getElementById("pinStatusText");

  const refreshPinStatus = () => {
    if (!pinStatusText) return;
    if (state.pinCode) {
      pinStatusText.textContent = "Un code PIN est enregistré.";
    } else {
      pinStatusText.textContent = "Aucun code PIN n’est défini pour le moment.";
    }
  };
  refreshPinStatus();

  if (savePinBtn && pinInput) {
    savePinBtn.addEventListener("click", () => {
      const value = (pinInput.value || "").trim();
      if (!/^[0-9]{4}$/.test(value)) {
        alert("Merci de saisir un code PIN de 4 chiffres.");
        return;
      }
      state.pinCode = value;
      saveState();
      refreshPinStatus();
      pinInput.value = "";
      alert("Code PIN enregistré.");
    });
  }

  if (clearPinBtn) {
    clearPinBtn.addEventListener("click", () => {
      state.pinCode = null;
      saveState();
      refreshPinStatus();
      alert("Code PIN supprimé.");
    });
  }

  // === Réglages : rappels ===
  const reminderDate = document.getElementById("reminderDate");
  const reminderLabel = document.getElementById("reminderLabel");
  const addReminderBtn = document.getElementById("addReminderBtn");

  if (addReminderBtn && reminderDate && reminderLabel) {
    addReminderBtn.addEventListener("click", () => {
      const date = reminderDate.value;
      const label = (reminderLabel.value || "").trim();
      if (!date || !label) {
        alert("Merci de saisir une date et un libellé pour le rappel.");
        return;
      }

      if (!Array.isArray(state.reminders)) {
        state.reminders = [];
      }

      const id =
        (typeof crypto !== "undefined" && crypto.randomUUID)
          ? crypto.randomUUID()
          : String(Date.now());

      state.reminders.push({ id, date, label });
      saveState();
      reminderLabel.value = "";
      renderReminders();
    });
  }

  // === Réglages : recalcul des soldes ===
  const recalcBtn = document.getElementById("recalcTotalsBtn");
  const recalcStatusText = document.getElementById("recalcStatusText");
  if (recalcBtn) {
    recalcBtn.addEventListener("click", () => {
      refreshAll();
      if (recalcStatusText) {
        recalcStatusText.textContent =
          "Recalcul effectué à partir de toutes les opérations enregistrées.";
      }
      setTimeout(() => {
        if (recalcStatusText) {
          recalcStatusText.textContent =
            "Utilisez ce bouton si un montant semble incorrect : les totaux seront recalculés à partir de toutes les opérations.";
        }
      }, 3000);
    });
  }

    // Au chargement : liste repliée
    updateRatesVisibility();

    toggleRatesBtn.addEventListener("click", () => {
      ratesVisible = !ratesVisible;
      updateRatesVisibility();
    });
  }

    picker.addEventListener("change", () => {
      // On stoppe toute édition en cours quand on change de mois
      currentEditId = null;
      currentEditKind = null;
      currentMemberEditIndex = null;

      const input = document.getElementById("memberName");
      if (input) input.value = "";

      const addBtn = document.getElementById("addMemberBtn");
      if (addBtn) addBtn.textContent = "Ajouter / mettre à jour";

      refreshAll();
    });
  }

    // Filtres de mois -> mois courant au format YYYY-MM
  const { period } = getCurrentPeriod(); // ex : "2025-12"
  const histDate = document.getElementById("historyDateFilter");
  if (histDate && !histDate.value) histDate.value = period;
  const journalDate = document.getElementById("journalDateFilter");
  if (journalDate && !journalDate.value) journalDate.value = period;

  const readOnlyBtn = document.getElementById("readOnlyBtn");
if (readOnlyBtn) {
  const updateLabel = () => {
    const lang = getAppLanguage();
    const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.fr;
    const key = state.readOnly ? "btn_readonly_on" : "btn_readonly_off";
    const txt =
      (dict && dict[key]) ||
      (I18N_DICTIONARY.fr && I18N_DICTIONARY.fr[key]) ||
      "Mode lecture";

    readOnlyBtn.textContent = txt;
    readOnlyBtn.classList.toggle("readonly-on", state.readOnly);
    document.body.classList.toggle("readonly-mode", state.readOnly);
  };

  updateLabel();

  readOnlyBtn.addEventListener("click", () => {
    state.readOnly = !state.readOnly;
    saveState();
    updateLabel();
  });
}


  // (plus de gestion de bouton de thème ici)
  
  // ===== Thème automatique basé sur l'appareil (sans bouton) =====
  function applyThemeFromSystem() {
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;

    // Si l'appareil est en sombre → on reste en thème sombre (par défaut)
    if (prefersDark) {
      document.body.classList.remove("theme-light");
    } else {
      // Si l'appareil est en clair → on active le thème clair
      document.body.classList.add("theme-light");
    }
  }

  function initAutoTheme() {
    // 1) Thème au chargement
    applyThemeFromSystem();

    // 2) On écoute les changements du thème système (Windows / téléphone)
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyThemeFromSystem();

    if (mq.addEventListener) {
      mq.addEventListener("change", listener);
    } else if (mq.addListener) {
      // anciens navigateurs
      mq.addListener(listener);
    }
  }

  const baseCurrencySel = document.getElementById("baseCurrency");

  baseCurrencySel.value = state.baseCurrency;
  baseCurrencySel.addEventListener("change", () => {
    const oldBase = state.baseCurrency;
    const newBase = baseCurrencySel.value;
    if (oldBase === newBase) return;
    const factor = state.currencyRates[newBase];
    if (factor && factor > 0) {
      Object.keys(state.currencyRates).forEach(code => {
        state.currencyRates[code] = state.currencyRates[code] / factor;
      });
      state.currencyRates[newBase] = 1;
    }
    state.baseCurrency = newBase;
    saveState();
    renderCurrencyRates();
    refreshAll();
  });
  // Compléter les listes déroulantes de devises des formulaires Revenu / Dépense
  try {
    const incomeCurrencySel = document.getElementById("incomeCurrency");
    const opCurrencySel = document.getElementById("opCurrency");
    const formCurrencySelects = [incomeCurrencySel, opCurrencySel].filter(Boolean);

    if (formCurrencySelects.length) {
      const codes = Object.keys(state.currencyRates || {});
      formCurrencySelects.forEach(sel => {
        codes.forEach(code => {
          // Si la devise n'est pas encore présente dans la liste, on l'ajoute
          if (!sel.querySelector(`option[value="${code}"]`)) {
            const opt = document.createElement("option");
            opt.value = code;
            opt.textContent = code; // on affiche juste le code (EUR, XAF, USD, ...)
            sel.appendChild(opt);
          }
        });
      });
    }
  } catch (e) {
    console.error("Erreur init devises formulaires", e);
  }

  const addMemberBtn = document.getElementById("addMemberBtn");
  addMemberBtn.addEventListener("click", () => {
    if (isReadOnly()) return;
    const input = document.getElementById("memberName");
    const name = (input.value || "").trim();
    if (!name) return;

    const { period } = getCurrentPeriod();
    const members = getMembersForPeriod(period);

    // Édition d'un membre du mois courant
    if (currentMemberEditIndex !== null) {
      const oldName = members[currentMemberEditIndex];

      if (members.some((m, idx) => idx !== currentMemberEditIndex && m === name)) {
        alert("Un autre membre porte déjà ce nom pour ce mois.");
        return;
      }

      members[currentMemberEditIndex] = name;

      // On ne renomme QUE les opérations de ce mois
      state.operations.forEach(op => {
        if (!op.deleted && op.period === period && op.member === oldName) {
          op.member = name;
        }
      });

      currentMemberEditIndex = null;
      addMemberBtn.textContent = "Ajouter / mettre à jour";
      input.value = "";
      saveState();
      renderMembers();
      refreshAll();
      return;
    }

    // Ajout d'un nouveau membre pour ce mois
    if (members.includes(name)) {
      alert("Ce membre existe déjà pour ce mois.");
      return;
    }
    members.push(name);
    input.value = "";
    saveState();
    renderMembers();
    refreshAll();
  });

    const toggleFixedSalaryBtn = document.getElementById("toggleFixedSalaryBtn");
  if (toggleFixedSalaryBtn) {
    toggleFixedSalaryBtn.addEventListener("click", onToggleFixedSalary);
  }

  const toggleFixedExpenseBtn = document.getElementById("toggleFixedExpenseBtn");
  if (toggleFixedExpenseBtn) {
    toggleFixedExpenseBtn.addEventListener("click", onToggleFixedExpense);
  }

  const incomeMemberSelect = document.getElementById("incomeMember");
  if (incomeMemberSelect) {
    incomeMemberSelect.addEventListener("change", handleIncomeMemberChange);
  }

  const opMemberSelect = document.getElementById("opMember");
if (opMemberSelect) {
  opMemberSelect.addEventListener("change", handleOpMemberOrCategoryChange);
}

const opCategorySelect = document.getElementById("opCategory");
if (opCategorySelect) {
  opCategorySelect.addEventListener("change", handleOpMemberOrCategoryChange);
}

  updateFixedSalaryUI();
  updateFixedExpenseUI();

   document.getElementById("addIncomeBtn").addEventListener("click", () => addOperationFromForm("income"));
  document.getElementById("addOpBtn").addEventListener("click", () => addOperationFromForm("op"));

  document.getElementById("summaryMemberFilter").addEventListener("change", () => {
    renderSummary();
    renderMonthChart();
    renderYearChart();
  });

  document.getElementById("historyMemberFilter").addEventListener("change", renderHistory);
  document.getElementById("historyCategoryFilter").addEventListener("change", renderHistory);
    document.getElementById("historyDateFilter").addEventListener("change", () => {
    refreshHistoryCategoryFilter();
    renderHistory();
  });

  document.getElementById("journalMemberFilter").addEventListener("change", renderJournal);
  document.getElementById("journalCategoryFilter").addEventListener("change", renderJournal);
    document.getElementById("journalDateFilter").addEventListener("change", () => {
    refreshJournalCategoryFilter();
    renderJournal();
  });

  document.getElementById("chartMemberFilter").addEventListener("change", () => {
    renderMonthChart();
    renderYearChart();
  });
  document.getElementById("yearSummaryMemberFilter").addEventListener("change", () => {
    renderYearChart();
  });

  document.getElementById("exportHistoryMonthBtn").addEventListener("click", () => exportHistoryCSV("month"));
  document.getElementById("exportHistoryYearBtn").addEventListener("click", () => exportHistoryCSV("year"));
  document.getElementById("printHistoryBtn").addEventListener("click", () => printSection("bloc-historique"));

  // ===== Sélection multiple : Historique détaillé =====
  const selectAllHistory = document.getElementById("selectAllHistory");
  const deleteSelectedHistoryBtn = document.getElementById("deleteSelectedHistoryBtn");

  if (selectAllHistory) {
    selectAllHistory.addEventListener("change", () => {
      document
        .querySelectorAll("#historyBody input.history-select")
        .forEach(cb => {
          cb.checked = selectAllHistory.checked;
        });
    });
  }

  if (deleteSelectedHistoryBtn) {
    deleteSelectedHistoryBtn.addEventListener("click", () => {
      const ids = Array.from(
        document.querySelectorAll("#historyBody input.history-select:checked")
      ).map(cb => cb.dataset.id);
      bulkDeleteOperations(ids);
    });
  }

  // ===== Sélection multiple : Journal des suppressions =====
  const selectAllJournal = document.getElementById("selectAllJournal");
  const restoreSelectedJournalBtn = document.getElementById("restoreSelectedJournalBtn");

  if (selectAllJournal) {
    selectAllJournal.addEventListener("change", () => {
      document
        .querySelectorAll("#journalBody input.journal-select")
        .forEach(cb => {
          cb.checked = selectAllJournal.checked;
        });
    });
  }

  if (restoreSelectedJournalBtn) {
    restoreSelectedJournalBtn.addEventListener("click", () => {
      const ids = Array.from(
        document.querySelectorAll("#journalBody input.journal-select:checked")
      ).map(cb => cb.dataset.id);
      bulkRestoreOperations(ids);
    });
  }

  // ===== Sélection multiple : Dernières opérations du mois =====
  const selectAllRecent = document.getElementById("selectAllRecentOps");
  const deleteSelectedRecentBtn = document.getElementById("deleteSelectedRecentBtn");

  if (selectAllRecent) {
    selectAllRecent.addEventListener("change", () => {
      document
        .querySelectorAll("input.recent-select")
        .forEach(cb => {
          cb.checked = selectAllRecent.checked;
        });
    });
  }

  if (deleteSelectedRecentBtn) {
    deleteSelectedRecentBtn.addEventListener("click", () => {
      const ids = Array.from(
        document.querySelectorAll("input.recent-select:checked")
      ).map(cb => cb.dataset.id);
      bulkDeleteOperations(ids);
    });
  }

  const printSummaryBtn = document.getElementById("printSummaryBtn");
  if (printSummaryBtn) {
    printSummaryBtn.addEventListener("click", e => {
      e.stopPropagation();
      printSection("bloc-vue");
    });
  }
  const printChartsBtn = document.getElementById("printChartsBtn");
  if (printChartsBtn) {
    printChartsBtn.addEventListener("click", e => {
      e.stopPropagation();
      printSection("bloc-courbe-annee");
    });
  }
}

// =============================
// Navigation par pages (menu de gauche)
// =============================
const PAGE_TITLES = {
  accueil: "Accueil",
  saisie: "Saisie des opérations",
  analyse: "Analyse",
  historique: "Historique & journal",
  parametres: "Paramètres & outils",
  outils: "Outils & historique"
};

const PAGE_LAYOUTS = {
  // ACCUEIL : KPI + courbe annuelle + carte Analyse du mois
  accueil: ["courbe-annee", "home-analyse"],

  // SAISIE : bloc de saisie + dernières opérations
  saisie: ["saisie", "recent-saisie"],

  // ANALYSE : KPI + 2 lignes de 2 cartes (4 blocs)
  analyse: ["courbe-annee", "home-analyse", "courbe-mois", "year-ratios"],

  // HISTORIQUE : historique détaillé + journal
  historique: ["historique", "journal"],

  // PARAMÈTRES : devises + calculatrice (si tu utilises cette page)
  parametres: ["devises", "calc"],

  // 🧰 Outils / Historique : menu interne + tous les blocs utiles
  outils: ["outils-menu", "devises", "calc", "periode-membres", "historique", "journal"]
};

function setOutilsGroup(groupKey) {
  const cards = document.querySelectorAll("article[data-outils-group]");
  cards.forEach(card => {
    const g = card.getAttribute("data-outils-group");
    if (g === groupKey) {
      card.classList.remove("outils-hidden");
    } else {
      card.classList.add("outils-hidden");
    }
  });

  const tabs = document.querySelectorAll(".outils-tab");
  tabs.forEach(tab => {
    const target = tab.getAttribute("data-outils-target");
    tab.classList.toggle("active", target === groupKey);
  });
}

function initOutilsSubnav() {
  const tabs = document.querySelectorAll(".outils-tab");
  if (!tabs.length) return;

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const target = tab.getAttribute("data-outils-target") || "params";
      setOutilsGroup(target);
    });
  });
}

function setPageTitle(text) {
  const el = document.getElementById("pageTitle");
  if (el) {
    el.textContent = text;
  }
}

/**
 * Affiche uniquement les blocs correspondant à la page demandée.
 * Les blocs sont identifiés par l’attribut data-block dans le HTML.
 */
function showPage(pageKey) {
  const allowed = PAGE_LAYOUTS[pageKey];
  if (!allowed) return;

  // 🔹 Titre dynamique de la page (multilingue)
  if (typeof setPageTitle === "function") {
    const lang = getAppLanguage();
    const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.fr;
    const frDict = I18N_DICTIONARY.fr;

    let key;
    switch (pageKey) {
      case "accueil":
        key = "page_home";
        break;
      case "saisie":
        key = "page_entry";
        break;
      case "analyse":
        key = "page_analysis";
        break;
      case "outils":
        key = "page_tools";
        break;
      case "historique":
        key = "page_history";
        break;
      default:
        key = "page_home";
        break;
    }

    const title =
      (dict && dict[key]) ||
      (frDict && frDict[key]) ||
      "Accueil";

    setPageTitle(title);
  }

  // Marquer la page active sur le <body>
  document.body.setAttribute("data-page", pageKey);

  // Afficher / masquer les blocs en fonction de PAGE_LAYOUTS
  document.querySelectorAll("article[data-block]").forEach(el => {
    const block = el.getAttribute("data-block");
    if (allowed.includes(block)) {
      el.classList.remove("page-hidden");
    } else {
      el.classList.add("page-hidden");
    }
  });

  // Le bandeau Période / Membre reste visible
  const dashboardHeader = document.querySelector(".dashboard-header");
  if (dashboardHeader) {
    dashboardHeader.classList.remove("page-hidden");
  }

  // Page Outils : sélectionner le bon sous-groupe
  if (pageKey === "outils" && typeof setOutilsGroup === "function") {
    setOutilsGroup("params");
  }
}


// =============================
// Filtres de l'en-tête (Mois + Membre)
// =============================
function initTopFilters() {
  const topPeriod = document.getElementById("topPeriodPicker");
  const basePeriod = document.getElementById("periodPicker");

  // Synchronisation des mois
  if (topPeriod && basePeriod) {
    // Valeur de départ identique
    topPeriod.value = basePeriod.value;

    // Quand le mois "normal" change (carte Période)
    basePeriod.addEventListener("change", () => {
      topPeriod.value = basePeriod.value;
    });

    // Quand on change le mois depuis la barre du haut
    topPeriod.addEventListener("change", () => {
      basePeriod.value = topPeriod.value;
      // on déclenche la logique existante (reset édition + refreshAll)
      basePeriod.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  // Synchronisation des membres
  const topMember = document.getElementById("topMemberFilter");
  const summaryMember = document.getElementById("summaryMemberFilter");
  const chartMember = document.getElementById("chartMemberFilter");
  const yearMember = document.getElementById("yearSummaryMemberFilter");

  if (topMember && summaryMember) {
    // Valeur de départ = filtre de synthèse
    topMember.value = summaryMember.value || "__all__";

    // Quand on change le filtre dans la synthèse → on recopie dans la barre du haut
    summaryMember.addEventListener("change", () => {
      topMember.value = summaryMember.value;
    });

    // Quand on change depuis la barre du haut → on applique partout
    topMember.addEventListener("change", () => {
      const value = topMember.value;
      if (summaryMember) summaryMember.value = value;
      if (chartMember) chartMember.value = value;
      if (yearMember) yearMember.value = value;

      renderSummary();
      renderMonthChart();
      renderYearChart();
    });
  }
}

// =============================
// Fenêtre modale "Ajouter un membre"
// =============================
function initMemberModal() {
  const modal     = document.getElementById("memberModal");
  const input     = document.getElementById("memberModalName");
  const btnCancel = document.getElementById("memberModalCancel");
  const btnSave   = document.getElementById("memberModalSave");
  const btnClose  = document.getElementById("memberModalClose");
  const btnOpen   = document.getElementById("topAddMemberBtn");

  // Formulaire "Membres du foyer" déjà existant
  const hiddenInput = document.getElementById("memberName");
  const addBtn      = document.getElementById("addMemberBtn");

  if (!modal || !input || !btnOpen) {
    return;
  }

  // Sécurité : on force bien le mode "overlay plein écran"
  modal.style.position       = "fixed";
  modal.style.inset          = "0";
  modal.style.zIndex         = "1100";
  modal.style.display        = "none";
  modal.style.alignItems     = "center";
  modal.style.justifyContent = "center";

  const openModal = () => {
    modal.style.display = "flex";
    modal.classList.add("member-modal-visible");
    document.body.style.overflow = "hidden";  // pas de scroll derrière
    input.value = "";
    setTimeout(() => input.focus(), 0);
  };

  const closeModal = () => {
    modal.style.display = "none";
    modal.classList.remove("member-modal-visible");
    document.body.style.overflow = "";
  };

  // Ouvrir avec "+ Ajouter un membre"
  btnOpen.addEventListener("click", (e) => {
    e.preventDefault();
    openModal();
  });

  // Annuler : on vide juste le champ, on reste sur la modale
  if (btnCancel) {
    btnCancel.addEventListener("click", (e) => {
      e.preventDefault();
      input.value = "";
    });
  }

  // Quitter : on ferme la fenêtre
  if (btnClose) {
    btnClose.addEventListener("click", (e) => {
      e.preventDefault();
      closeModal();
    });
  }

  // Enregistrer : validation sans fermer la fenêtre
  if (btnSave) {
    btnSave.addEventListener("click", (e) => {
      e.preventDefault();

      const name = (input.value || "").trim();
      if (!name) {
        alert("Merci de saisir un nom de membre.");
        return;
      }

      const { period } = getCurrentPeriod();
      const members = getMembersForPeriod(period);

      if (!Array.isArray(members)) {
        alert("Impossible d’enregistrer le membre (données introuvables).");
        return;
      }

      // Si le membre existe déjà pour ce mois, on signale simplement le doublon
      if (members.includes(name)) {
        alert("Ce membre existe déjà pour ce mois.");
        return;
      }

      // Ajout du nouveau membre pour le mois courant
      members.push(name);
      saveState();
      renderMembers();
      refreshAll();

      // On sélectionne ce nouveau membre dans les listes principales si possible
      const toSelectIds = ["topMemberFilter", "incomeMember", "opMember"];
      toSelectIds.forEach(id => {
        const sel = document.getElementById(id);
        if (sel) {
          const hasOption = Array.from(sel.options).some(opt => opt.value === name);
          if (hasOption) {
            sel.value = name;
          }
        }
      });

      alert("Nouveau membre enregistré pour ce mois.");
    });
  }

// Raccourcis clavier dans le champ
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      btnSave && btnSave.click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeModal();
    }
  });
}

function initSidebarMenu() {
  const toggle = document.getElementById("sidebarToggle");
  const sidebar = document.getElementById("sidebar");
  const closeBtn = document.getElementById("sidebarClose");
  const backdrop = document.getElementById("sidebarBackdrop");
  
  if (!toggle || !sidebar || !backdrop) {
    return;
  }

  const openSidebar = () => {
    sidebar.classList.add("open");
    backdrop.classList.remove("hidden");
  };

  const closeSidebarLocal = () => {
    sidebar.classList.remove("open");
    backdrop.classList.add("hidden");
  };

  // Ouverture / fermeture du menu
  toggle.addEventListener("click", openSidebar);
  if (closeBtn) {
    closeBtn.addEventListener("click", closeSidebarLocal);
  }
  backdrop.addEventListener("click", closeSidebarLocal);

  // Helper : changer de page + remonter en haut
  const goToPage = (pageKey) => {
    showPage(pageKey);
    closeSidebarLocal();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

   // --- Liens de navigation principaux (4 boutons) ---

  const accueilBtn = document.getElementById("menuAccueil");
  if (accueilBtn) {
    accueilBtn.addEventListener("click", () => {
      goToPage("accueil");
    });
  }

  const saisieBtn = document.getElementById("menuSaisie");
  if (saisieBtn) {
    saisieBtn.addEventListener("click", () => {
      goToPage("saisie");
    });
  }

  const analyseBtn = document.getElementById("menuAnalyse");
  if (analyseBtn) {
    analyseBtn.addEventListener("click", () => {
      goToPage("analyse");
    });
  }

  const outilsBtn = document.getElementById("menuOutils");
if (outilsBtn) {
  outilsBtn.addEventListener("click", () => {
    goToPage("outils");
  });
}

// bouton "Réglages" dans le menu (si tu l'as dans la sidebar)
const btnReglages = document.getElementById("menuReglages");
if (btnReglages) {
  btnReglages.addEventListener("click", () => {
    goToPage("reglages");
  });
}


  // --- Barre de navigation en bas (mobile) ---

  const bottomAccueil = document.getElementById("bottomAccueil");
  if (bottomAccueil) {
    bottomAccueil.addEventListener("click", () => {
      goToPage("accueil");
    });
  }

  const bottomSaisie = document.getElementById("bottomSaisie");
  if (bottomSaisie) {
    bottomSaisie.addEventListener("click", () => {
      goToPage("saisie");
    });
  }

  const bottomAnalyse = document.getElementById("bottomAnalyse");
  if (bottomAnalyse) {
    bottomAnalyse.addEventListener("click", () => {
      goToPage("analyse");
    });
  }

  const bottomOutils = document.getElementById("bottomOutils");
  if (bottomOutils) {
    bottomOutils.addEventListener("click", () => {
      goToPage("outils");
    });
  }

  // --- Liens utilitaires : Aide / À propos / Export / Imprimer ---

  const aideBtn = document.getElementById("menuAide");
  if (aideBtn) {
    aideBtn.addEventListener("click", () => {
      closeSidebarLocal();
      alert(
        "Aide & contact :\n\nDans une prochaine version, cette section proposera un guide d’utilisation, les coordonnées du créateur de l’application et un lien pour envoyer un message."
      );
    });
  }

  const aproposBtn = document.getElementById("menuAPropos");
  if (aproposBtn) {
    aproposBtn.addEventListener("click", () => {
      closeSidebarLocal();
      alert("La section « À propos » sera ajoutée dans une prochaine version.");
    });
  }

   // ----- Sauvegarder (téléchargement d'un fichier .json) -----
  const saveMenuBtn = document.getElementById("menuSauvegarder");
  if (saveMenuBtn) {
    saveMenuBtn.addEventListener("click", () => {
      closeSidebarLocal();
      const ok = window.confirm(
        "Créer une sauvegarde de l’application sur votre ordinateur ?\n\n" +
        "Un fichier « budget_foyer_sauvegarde_YYYY-MM-DD.json » sera téléchargé."
      );
      if (ok) {
        downloadBackupFile();
      }
    });
  }

  // ----- Importer une sauvegarde -----
  const importMenuBtn = document.getElementById("menuImporterBackup");
  const backupInput = document.getElementById("backupFileInput");

  if (importMenuBtn && backupInput) {
    importMenuBtn.addEventListener("click", () => {
      closeSidebarLocal();
      backupInput.value = "";
      backupInput.click();
    });

    backupInput.addEventListener("change", () => {
      const file = backupInput.files[0];
      if (!file) return;
      handleBackupFileImport(file);
    });
  }

  
  const exportBtn = document.getElementById("menuExportExcel");
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      closeSidebarLocal();
      const exportMonthBtn = document.getElementById("exportHistoryMonthBtn");
      const exportYearBtn = document.getElementById("exportHistoryYearBtn");
      if (!exportMonthBtn && !exportYearBtn) {
        alert("L’export Excel (CSV) est disponible depuis la section Historique détaillé.");
        return;
      }
      const isMonth = window.confirm(
        "Que voulez-vous exporter ?\n\nOK = historique du MOIS sélectionné\nAnnuler = historique de l’ANNÉE complète"
      );
      if (isMonth && exportMonthBtn) {
        exportMonthBtn.click();
      } else if (!isMonth && exportYearBtn) {
        exportYearBtn.click();
      } else if (exportMonthBtn || exportYearBtn) {
        (exportMonthBtn || exportYearBtn).click();
      }
    });
  }

  const imprimerBtn = document.getElementById("menuImprimer");
  if (imprimerBtn) {
    imprimerBtn.addEventListener("click", () => {
      closeSidebarLocal();
      const printSummaryBtn = document.getElementById("printSummaryBtn");
      const printHistoryBtn = document.getElementById("printHistoryBtn");
      if (!printSummaryBtn && !printHistoryBtn) {
        window.print();
        return;
      }
      const vueFirst = window.confirm(
        "Que voulez-vous imprimer ?\n\nOK = Vue d’ensemble du foyer\nAnnuler = Historique détaillé"
      );
      if (vueFirst && printSummaryBtn) {
        printSummaryBtn.click();
      } else if (!vueFirst && printHistoryBtn) {
        printHistoryBtn.click();
      } else if (printSummaryBtn || printHistoryBtn) {
        (printSummaryBtn || printHistoryBtn).click();
      }
    });
  }
}

function renderReminders() {
  const tbody = document.getElementById("remindersBody");
  if (!tbody) return;

  tbody.innerHTML = "";

  if (!Array.isArray(state.reminders) || state.reminders.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 2;
    td.textContent = "Aucun rappel enregistré pour le moment.";
    td.className = "small-text muted";
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  const sorted = [...state.reminders].sort((a, b) => {
    const da = a.date || "";
    const db = b.date || "";
    return da.localeCompare(db);
  });

  sorted.forEach(rem => {
    const tr = document.createElement("tr");
    const tdDate = document.createElement("td");
    const tdLabel = document.createElement("td");

    tdDate.textContent = rem.date || "";
    tdLabel.textContent = rem.label || "";

    tr.appendChild(tdDate);
    tr.appendChild(tdLabel);
    tbody.appendChild(tr);
  });
}

function refreshAll() {
  renderMembers();
  renderCurrencyRates();
  refreshHistoryCategoryFilter();   // <---
  refreshJournalCategoryFilter();   // <---
  renderSummary();
  renderRecentOperations();
  renderHistory();
  renderJournal();
  renderMonthChart();
  renderYearChart();
  updateSaisieBudgetBanner();
  renderReminders();
}

// Start

window.addEventListener("DOMContentLoaded", () => {
  // 👉 0) Détecter si on est sur téléphone ou sur ordinateur
  const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );

  if (isMobileDevice) {
    document.body.classList.add("device-mobile");
  } else {
    document.body.classList.add("device-desktop");
  }

  // 1) Charger les données et préparer tout le moteur
  loadState();
  renderMembers();
  renderCurrencyRates();
  initControls();
  initSidebarMenu();
  initCalculator();
  initCollapsibles();
  initOutilsSubnav();  // ✅ important
  refreshAll();
  initSettingsMenu();

  // 2) Synchroniser les filtres du haut (mois + membre)
  initTopFilters();

  // 2 bis) Fenêtre modale d'ajout de membre
  initMemberModal();

  // 3) Brancher les raccourcis de l'écran d'accueil
  initHomeShortcuts();

  // 4) Tutoriel sur le bouton "Tutoriel ❓"
  initTutorial();

  // 5) S'assurer que l'écran d'accueil est affiché au démarrage
  showPage("accueil");

  // 6) Dernière sécurité : si le mois de suivi existe,
  //    on le copie dans le champ du haut.
  const basePeriod = document.getElementById("periodPicker");
  const topPeriod = document.getElementById("topPeriodPicker");
  if (basePeriod && topPeriod && basePeriod.value) {
    topPeriod.value = basePeriod.value;
  }
  
    initSaisieGroupsCollapsible();

});

// =========================
// Tutoriel interactif
// =========================
function initTutorial() {
  const overlay = document.getElementById("tourOverlay");
  if (!overlay) return;

  const textEl = document.getElementById("tourText");
  const stepIndicator = overlay.querySelector(".tour-step-indicator");
  const btnNext = document.getElementById("tourNextBtn");
  const btnPrev = document.getElementById("tourPrevBtn");
  const btnSkip = document.getElementById("tourSkipBtn");
  const btnTutorial = document.getElementById("tutorialBtn");

  let currentStepIndex = 0;
  let steps = [];

  // Définit les étapes du tutoriel
 function isStepVisible(selector) {
    const el = document.querySelector(selector);
    if (!el) return false;

    let node = el;
    while (node) {
      if (node.classList && (node.classList.contains("section-hidden") || node.classList.contains("hidden"))) {
        return false;
      }
      node = node.parentElement;
    }
    return true;
  }

  // Définit les étapes possibles du tutoriel,
  // puis ne garde que celles dont le bloc est visible à l'écran.
   // Vérifie si le bloc est présent ET visible (pas section-hidden / hidden)
  function isStepVisible(selector) {
    const el = document.querySelector(selector);
    if (!el) return false;

    let node = el;
    while (node) {
      if (node.classList && (node.classList.contains("section-hidden") || node.classList.contains("hidden"))) {
        return false;
      }
      node = node.parentElement;
    }
    return true;
  }

  // Construit la liste des étapes du tutoriel
  // dans l'ordre visuel : de gauche à droite, de haut en bas.
  function buildSteps() {
    const allSteps = [
      {
        selector: "[data-block='devises']",
        text: "Réglez ici la devise de base (EUR, XAF, etc.) et les taux de conversion utilisés pour tous les calculs et les courbes."
      },
      {
        selector: "[data-block='calc']",
        text: "La calculatrice de conversion permet de convertir rapidement un montant d’une devise à une autre en utilisant vos taux."
      },
      {
        selector: "[data-block='periode-membres']",
        text: "Ajoutez les membres de votre foyer. Les noms enregistrés seront proposés automatiquement lors des saisies."
      },
      {
        selector: "[data-block='periode']",
        text: "Choisissez le mois de suivi. Toutes les opérations saisies et les analyses se basent sur la période sélectionnée."
      },
      {
        selector: "[data-block='saisie']",
        text: "Saisissez vos revenus, vos dépenses et votre épargne. Chaque opération est horodatée automatiquement pour le mois choisi."
      },
      {
        selector: "[data-block='vue']",
        text: "La partie supérieure de cette vue résume le mois : revenus, dépenses, épargne, reste et ratios principaux."
      },
      {
        selector: "[data-block='vue']",
        text: "En bas de la vue d’ensemble, vous retrouvez la liste des dernières opérations du mois, avec la possibilité de modifier ou de supprimer rapidement."
      },
      {
        selector: "[data-block='historique']",
        text: "L’historique détaillé liste toutes les opérations avec des filtres par membre, type, catégorie et date."
      },
      {
        selector: "[data-block='journal']",
        text: "Le journal des suppressions conserve les opérations effacées pour pouvoir les restaurer en cas d’erreur."
      },
      {
        selector: "[data-block='courbe-mois']",
        text: "La courbe du mois compare revenus, dépenses, épargne et reste pour le mois sélectionné."
      },
      {
        selector: "[data-block='courbe-annee']",
        text: "La courbe annuelle et le cumul montrent l’évolution de votre foyer mois par mois sur l’ensemble de l’année."
      }
    ];

    // On garde uniquement les blocs actuellement visibles à l'écran
    const visible = allSteps.filter(step => isStepVisible(step.selector));
    const total = visible.length;

    steps = visible.map((step, index) => ({
      selector: step.selector,
      title: `Étape ${index + 1} / ${total}`,
      text: step.text
    }));
  }

  function highlightStep(index) {
    clearHighlight();

    if (index < 0 || index >= steps.length) {
      closeTour();
      return;
    }

    const step = steps[index];
    const target = document.querySelector(step.selector);
    if (!target) {
      closeTour();
      return;
    }

    // Met à jour le texte
    if (stepIndicator) stepIndicator.textContent = step.title;
    if (textEl) textEl.textContent = step.text;

    // Affiche l’overlay
    overlay.classList.remove("hidden");
    document.body.classList.add("tour-active");

    // Ajoute la surbrillance
    target.classList.add("tour-highlight");
    // Essaie de positionner la bulle près du bloc (en bas à droite par défaut)
    const rect = target.getBoundingClientRect();
    const tooltip = overlay.querySelector(".tour-tooltip");
    if (tooltip) {
      let top = rect.bottom + 12;
      let left = rect.left + 12;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (top + tooltip.offsetHeight > vh - 16) {
        top = rect.top - tooltip.offsetHeight - 12;
      }
      if (top < 16) top = 16;

      if (left + tooltip.offsetWidth > vw - 16) {
        left = vw - tooltip.offsetWidth - 16;
      }
      if (left < 16) left = 16;

      tooltip.style.top = top + "px";
      tooltip.style.left = left + "px";
    }

    // Assure la visibilité du bloc
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function clearHighlight() {
    document.body.classList.remove("tour-active");
    const existing = document.querySelectorAll(".tour-highlight");
    existing.forEach(el => el.classList.remove("tour-highlight"));
  }

  function closeTour() {
    clearHighlight();
    overlay.classList.add("hidden");
    // Mémorise que le tutoriel a été vu
    try {
      localStorage.setItem("budgetFoyerTourSeen", "1");
    } catch (e) {
      // ignore
    }
  }

  function startTour() {
    buildSteps();
    if (!steps.length) {
      return;
    }
    currentStepIndex = 0;
    highlightStep(currentStepIndex);
  }

  // Navigation boutons
  if (btnNext) {
    btnNext.addEventListener("click", () => {
      currentStepIndex += 1;
      if (currentStepIndex >= steps.length) {
        closeTour();
      } else {
        highlightStep(currentStepIndex);
      }
    });
  }
  if (btnPrev) {
    btnPrev.addEventListener("click", () => {
      currentStepIndex -= 1;
      if (currentStepIndex < 0) currentStepIndex = 0;
      highlightStep(currentStepIndex);
    });
  }
  if (btnSkip) {
    btnSkip.addEventListener("click", () => {
      closeTour();
    });
  }

  // Bouton dans l’en-tête pour relancer le tutoriel
  if (btnTutorial) {
    btnTutorial.addEventListener("click", () => {
      startTour();
    });
  }

  // Lancement automatique au premier chargement si jamais vu
  let alreadySeen = false;
  try {
    alreadySeen = localStorage.getItem("budgetFoyerTourSeen") === "1";
  } catch (e) {
    alreadySeen = false;
  }
  if (!alreadySeen) {
    // léger délai pour laisser la page se mettre en place
    setTimeout(() => {
      startTour();
    }, 800);
  }
}

function initSettingsMenu() {
  // clic sur les lignes du menu Réglages
  document.querySelectorAll(".settings-item").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetPage = btn.dataset.settingsTarget; // ex : "reglages_pin"
      if (targetPage && typeof showPage === "function") {
        showPage(targetPage);
      }
    });
  });

  // boutons "Retour aux réglages" (qu’on ajoutera après)
  document.querySelectorAll("[data-back-to]").forEach(btn => {
    btn.addEventListener("click", () => {
      const backPage = btn.dataset.backTo; // "reglages"
      if (backPage && typeof showPage === "function") {
        showPage(backPage);
      }
    });
  });
}

// === Sous-menu "Apparence & affichage" dans le panneau Réglages ===
document.addEventListener("DOMContentLoaded", () => {
  const toggleBtn = document.getElementById("settingsAppearanceToggle");
  const submenu   = document.getElementById("settingsAppearanceSubmenu");

  if (!toggleBtn || !submenu) return;

  // Initialise les valeurs (langue, thème, icône)
  initAppearanceSettings(submenu);

  const arrow = toggleBtn.querySelector(".settings-arrow");

  const openSubmenu = () => {
    submenu.classList.remove("hidden");
    if (arrow) arrow.textContent = "▴";
  };

  const closeSubmenu = () => {
    submenu.classList.add("hidden");
    if (arrow) arrow.textContent = "▾";
  };

  // Clic sur "Apparence & affichage" → ouvre/ferme le panneau
  toggleBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (submenu.classList.contains("hidden")) {
      openSubmenu();
    } else {
      closeSubmenu();
    }
  });

  // Clic en dehors → on ferme le sous-menu
  document.addEventListener("click", (e) => {
    if (!toggleBtn.contains(e.target) && !submenu.contains(e.target)) {
      closeSubmenu();
    }
  });
});

// Rendre le champ "Mois de suivi" cliquable sur toute la ligne
document.addEventListener("DOMContentLoaded", () => {
  const periodPicker = document.getElementById("periodPicker");
  if (!periodPicker) return;

  // Certains navigateurs supportent showPicker() pour ouvrir le sélecteur
  const canShowPicker = typeof periodPicker.showPicker === "function";

  // On récupère la ligne complète (label + input)
  const row = periodPicker.closest(".form-row") || periodPicker;
  row.style.cursor = "pointer";

  row.addEventListener("click", (e) => {
    // Si on a cliqué directement dans le champ, le navigateur gère déjà
    if (e.target === periodPicker) return;

    // Si showPicker existe, on l'appelle pour ouvrir le sélecteur
    if (canShowPicker) {
      periodPicker.showPicker();
    } else {
      // Sinon, on donne simplement le focus, ce qui aide déjà
      periodPicker.focus();
    }
  });
});

// === Gestion du sous-menu Réglages + fenêtre de détail ===
document.addEventListener("DOMContentLoaded", () => {
  // Sous-menu dans la barre latérale
  const toggleSettingsSubmenuBtn = document.getElementById("toggleSettingsSubmenu");
const settingsSubmenu = document.getElementById("settingsSubmenu");

if (toggleSettingsSubmenuBtn && settingsSubmenu) {
  const settingsItem = toggleSettingsSubmenuBtn.closest(".sidebar-item");

  // Clic sur "Réglages" → ouvre / ferme le panneau
  toggleSettingsSubmenuBtn.addEventListener("click", (e) => {
    e.preventDefault();
    const isHidden = settingsSubmenu.classList.contains("hidden");
    if (isHidden) {
      settingsSubmenu.classList.remove("hidden");
    } else {
      settingsSubmenu.classList.add("hidden");
    }
  });

  // Clic en dehors → on ferme
  document.addEventListener("click", (e) => {
    if (!settingsItem.contains(e.target)) {
      settingsSubmenu.classList.add("hidden");
    }
  });
}


  // Fenêtre noire de détail
  const settingsDetailOverlay   = document.getElementById("settingsDetailOverlay");
  const settingsDetailClose     = document.getElementById("settingsDetailClose");
  const settingsDetailContainer = document.getElementById("settingsDetailContainer");
  const settingsDetailTitle     = document.getElementById("settingsDetailTitle");

  // Petit dictionnaire pour les titres
  const SETTINGS_TITLES = {
    "settings-security":   "Code PIN",
    "settings-appearance": "Apparence & affichage",
    "settings-storage":    "Données & recalcul",
    "settings-reminders":  "Rappels"
  };

  // 👉 Fonction centrale : ouvrir un réglage dans la fenêtre noire
  function openSettingsDetail(blockName) {
    if (!settingsDetailOverlay || !settingsDetailContainer) return;

    // Cas particulier : sécurité → on ouvre directement la modale PIN
    if (blockName === "settings-security") {
      const pinBtn = document.getElementById("pinSetupBtn");
      if (pinBtn) {
        pinBtn.click(); // ouvre ta modale PIN existante
      }
      return;
    }

    const sourceBlock = document.querySelector(`[data-block="${blockName}"]`);
    if (!sourceBlock) {
      console.warn("Bloc de réglages introuvable :", blockName);
      return;
    }

    // On clone le bloc pour ne pas casser la page principale
    const clone = sourceBlock.cloneNode(true);

    // On vide le contenu actuel de la fenêtre et on met le clone
    settingsDetailContainer.innerHTML = "";
    settingsDetailContainer.appendChild(clone);

    // Mettre à jour le titre
    if (settingsDetailTitle) {
      settingsDetailTitle.textContent =
        SETTINGS_TITLES[blockName] || "Réglage";
    }

    // ⚙️ Cas spécial : Apparence & affichage → recâbler les événements
    if (blockName === "settings-appearance") {
      const languageSelect = settingsDetailContainer.querySelector("#languageSelect");
      const themeSelect    = settingsDetailContainer.querySelector("#themeSelect");
      const iconSelect     = settingsDetailContainer.querySelector("#iconSelect");

      const storedLang  = localStorage.getItem("appLanguage") || "fr";
      const storedTheme = localStorage.getItem("appTheme") || "default";
      const storedIcon  = localStorage.getItem("appIcon") || "default";

      if (languageSelect) {
        languageSelect.value = storedLang;
        languageSelect.addEventListener("change", () => {
          applyLanguage(languageSelect.value);
        });
      }

      if (themeSelect) {
        themeSelect.value = storedTheme;
        themeSelect.addEventListener("change", () => {
          applyTheme(themeSelect.value);
        });
      }

      if (iconSelect) {
        iconSelect.value = storedIcon;
        iconSelect.addEventListener("change", () => {
          applyAppIcon(iconSelect.value);
        });
      }
    }

    // Afficher la fenêtre noire
    settingsDetailOverlay.classList.remove("hidden");
  }

  // Raccourcis dans le sous-menu "Données & recalcul" (barre latérale)
  const inlineRecalcBtn = document.getElementById("settingsRecalcInlineBtn");
  const inlineDebitBtn  = document.getElementById("settingsDebitParamsInlineBtn");

  // Bouton "Recalculer les soldes" dans le petit panneau
  if (inlineRecalcBtn) {
    inlineRecalcBtn.addEventListener("click", (e) => {
      e.preventDefault();
      const recalcBtn = document.getElementById("recalcTotalsBtn");
      if (recalcBtn) {
        recalcBtn.click(); // on réutilise la logique existante
      }
    });
  }

  // Bouton "Paramètres de débit" (pour l'instant juste ouverture de la carte Données)
  if (inlineDebitBtn) {
    inlineDebitBtn.addEventListener("click", (e) => {
      e.preventDefault();
      // On ouvre la carte "Données & recalcul" dans la fenêtre noire
      openSettingsDetail("settings-storage");
    });
  }

  // Bouton de fermeture (croix)
  if (settingsDetailClose && settingsDetailOverlay) {
    settingsDetailClose.addEventListener("click", () => {
      settingsDetailOverlay.classList.add("hidden");
    });
  }

  // Clic sur l’arrière-plan pour fermer
  if (settingsDetailOverlay) {
    settingsDetailOverlay.addEventListener("click", (e) => {
      if (e.target === settingsDetailOverlay) {
        settingsDetailOverlay.classList.add("hidden");
      }
    });
  }

  // Cliques depuis le SOUS-MENU de gauche (Réglages > Code PIN / Apparence / …)
  const settingsSubmenuButtons = document.querySelectorAll(
    "#settingsSubmenu [data-target-block]"
  );
  settingsSubmenuButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const blockName = btn.getAttribute("data-target-block");
      openSettingsDetail(blockName);
    });
  });

  // Cliques depuis le PETIT PANNEAU FLOTTANT (settings-menu)
  const settingsMenu = document.getElementById("settingsMenu");
  const settingsMenuClose = document.getElementById("settingsMenuClose");

  const settingsMenuItems = document.querySelectorAll(
    ".settings-menu-item[data-target-block]"
  );
  settingsMenuItems.forEach((btn) => {
    btn.addEventListener("click", () => {
      const blockName = btn.getAttribute("data-target-block");
      openSettingsDetail(blockName);
    });
  });

  if (settingsMenuClose && settingsMenu) {
    settingsMenuClose.addEventListener("click", () => {
      settingsMenu.classList.add("hidden");
    });
  }
});

// Gestion de la fenêtre modale "Ajouter un nouveau membre"
document.addEventListener("DOMContentLoaded", () => {
  // Logique remplacée par initMemberModal
  return;

  const modal      = document.getElementById("memberModal");
  const btnOpen    = document.getElementById("topAddMemberBtn");
  const btnCancel  = document.getElementById("memberModalCancel");
  const btnSave    = document.getElementById("memberModalSave");
  const input      = document.getElementById("memberModalName");

  // Ces deux-là existent déjà dans ton bloc "Membres du foyer"
  const hiddenInput = document.getElementById("memberName");
  const addBtn      = document.getElementById("addMemberBtn");

  if (!modal || !btnOpen) {
    return; // si on ne trouve pas la modale ou le bouton, on ne fait rien
  }

  function openModal() {
    modal.style.display = "flex";   // on affiche la modale
    if (input) {
      input.value = "";
      input.focus();
    }
  }

  function closeModal() {
    modal.style.display = "none";   // on cache la modale
  }

  // Ouverture : clic sur "+ Ajouter un membre" dans le bandeau du haut
  btnOpen.addEventListener("click", (e) => {
    e.preventDefault();
    openModal();
  });

  // Fermeture : bouton "Annuler"
  if (btnCancel) {
    btnCancel.addEventListener("click", () => {
      closeModal();
    });
  }

  // Fermeture si on clique sur le fond sombre
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      closeModal();
    }
  });

  // Bouton "Enregistrer le membre" dans la modale
  if (btnSave) {
    btnSave.addEventListener("click", () => {
      if (!input) return;
      const name = (input.value || "").trim();
      if (!name) {
        alert("Merci de saisir un nom de membre.");
        return;
      }

      // On réutilise ton système existant :
      // on met le nom dans le champ caché + on clique sur "Ajouter / mettre à jour"
      if (hiddenInput && addBtn) {
        hiddenInput.value = name;
        addBtn.click();
      }

      closeModal();
    });
  }

  // Raccourcis clavier dans le champ texte
  if (input) {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (btnSave) btnSave.click();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
      }
    });
  }

  // Sécurité : on s'assure que la modale est bien cachée au chargement
  modal.style.display = "none";
});

// === LOGIQUE MENU RÉGLAGES ===
document.addEventListener("DOMContentLoaded", () => {
  const menuReglagesBtn      = document.getElementById("menuReglages");
  const settingsMenu         = document.getElementById("settingsMenu");
  const settingsMenuClose    = document.getElementById("settingsMenuClose");

  const settingsDetailOverlay   = document.getElementById("settingsDetailOverlay");
  const settingsDetailClose     = document.getElementById("settingsDetailClose");
  const settingsDetailTitle     = document.getElementById("settingsDetailTitle");
  const settingsDetailContainer = document.getElementById("settingsDetailContainer");

  // pour savoir où remettre la carte après fermeture
  let currentSettingsCard   = null;
  let currentSettingsParent = null;

  if (!menuReglagesBtn || !settingsMenu) return;

  // Ouvrir le petit menu Réglages (sous-menu)
  menuReglagesBtn.addEventListener("click", () => {
    settingsMenu.classList.remove("hidden");
  });

  // Fermer le petit menu (croix)
  if (settingsMenuClose) {
    settingsMenuClose.addEventListener("click", () => {
      settingsMenu.classList.add("hidden");
    });
  }

  // Fermer le petit menu si on clique dans la zone grisée autour
  settingsMenu.addEventListener("click", (event) => {
    if (event.target === settingsMenu) {
      settingsMenu.classList.add("hidden");
    }
  });

  // Titre pour chaque carte
  const titles = {
    "settings-security":  "Code PIN",
    "settings-appearance": "Apparence & affichage",
    "settings-storage":   "Données & recalcul",
    "settings-reminders": "Rappels"
  };

  // Quand on clique sur "Code PIN", "Apparence", etc.
  settingsMenu.querySelectorAll(".settings-menu-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetBlock = btn.getAttribute("data-target-block");
      settingsMenu.classList.add("hidden");

      if (!targetBlock || !settingsDetailOverlay || !settingsDetailContainer) return;

      const card = document.querySelector(`[data-block="${targetBlock}"]`);
      if (!card) return;

      // On mémorise où était la carte
      currentSettingsCard   = card;
      currentSettingsParent = card.parentElement;

      // On met à jour le titre de la fenêtre
      if (settingsDetailTitle && titles[targetBlock]) {
        settingsDetailTitle.textContent = titles[targetBlock];
      } else if (settingsDetailTitle) {
        settingsDetailTitle.textContent = "Réglage";
      }

      // On vide le contenu et on déplace la carte à l'intérieur
      settingsDetailContainer.innerHTML = "";
      settingsDetailContainer.appendChild(card);

      // On affiche la fenêtre
      settingsDetailOverlay.classList.remove("hidden");
    });
  });

  // Fonction de fermeture de la fenêtre de détail
  const closeDetail = () => {
    if (settingsDetailOverlay) {
      settingsDetailOverlay.classList.add("hidden");
    }
    if (currentSettingsCard && currentSettingsParent) {
      currentSettingsParent.appendChild(currentSettingsCard);
    }
    currentSettingsCard   = null;
    currentSettingsParent = null;
  };

  if (settingsDetailClose) {
    settingsDetailClose.addEventListener("click", closeDetail);
  }

  if (settingsDetailOverlay) {
    // Fermer si on clique dans la zone grisée autour
    settingsDetailOverlay.addEventListener("click", (event) => {
      if (event.target === settingsDetailOverlay) {
        closeDetail();
      }
    });
  }
});

// ====== RÉGLAGES – Sous-menu animé ======
const settingsOverlay = document.getElementById("settingsMenu");
const settingsPanel   = settingsOverlay ? settingsOverlay.querySelector(".settings-menu-panel") : null;

// Bouton qui ouvre les réglages dans la sidebar
const settingsToggleBtn = document.querySelector("[data-open-settings]");

// Boutons qui ferment (croix + clic sur le fond)
const settingsCloseBtns = document.querySelectorAll("[data-close-settings]");

function openSettingsMenu() {
  if (!settingsOverlay || !settingsPanel) return;

  // On affiche l'overlay
  settingsOverlay.classList.remove("hidden");

  // On laisse le navigateur prendre en compte le display, puis on anime
  requestAnimationFrame(() => {
    settingsPanel.classList.add("open");
  });
}

function closeSettingsMenu() {
  if (!settingsOverlay || !settingsPanel) return;

  // On lance l’animation inverse
  settingsPanel.classList.remove("open");

  // Quand la transition est finie, on cache l'overlay
  const onTransitionEnd = (event) => {
    if (event.propertyName === "opacity") {
      settingsOverlay.classList.add("hidden");
      settingsPanel.removeEventListener("transitionend", onTransitionEnd);
    }
  };

  settingsPanel.addEventListener("transitionend", onTransitionEnd);
}

// Clic sur “Réglages” dans le menu
if (settingsToggleBtn) {
  settingsToggleBtn.addEventListener("click", (e) => {
    e.preventDefault();
    openSettingsMenu();
  });
}

// Clic sur la croix ou sur le fond noir
settingsCloseBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    closeSettingsMenu();
  });
});

// Fermeture avec la touche Échap
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && settingsOverlay && !settingsOverlay.classList.contains("hidden")) {
    closeSettingsMenu();
  }
});

// Sous-menu Réglages
const toggleSettingsBtn = document.getElementById("toggleSettingsSubmenu");
const settingsSubmenu = document.getElementById("settingsSubmenu");

if (toggleSettingsBtn && settingsSubmenu) {
  toggleSettingsBtn.addEventListener("click", () => {
    settingsSubmenu.classList.toggle("visible");
  });
}

// =========================
//  GESTION DU CODE PIN
// =========================
document.addEventListener("DOMContentLoaded", () => {
  // Bouton du sous-menu Réglages -> Code PIN
  const settingsPinMenuItem = document.getElementById("settingsPinMenuItem");

  // Modales
  const pinSetupModal = document.getElementById("pinSetupModal");
  const pinLockModal = document.getElementById("pinLockModal");
  const pinRecoveryModal = document.getElementById("pinRecoveryModal");

  // Éléments du setup PIN
  const pinSetupStatus = document.getElementById("pinSetupStatus");
  const pinSetup1 = document.getElementById("pinSetup1");
  const pinSetup2 = document.getElementById("pinSetup2");
  const pinRecoverySetup = document.getElementById("pinRecoverySetup");
  const pinSetupCancelBtn = document.getElementById("pinSetupCancelBtn");
  const pinSetupSaveBtn = document.getElementById("pinSetupSaveBtn");
  const pinRemoveBtn = document.getElementById("pinRemoveBtn");

  // Éléments de l'écran de verrouillage
  const pinLockInput = document.getElementById("pinLockInput");
  const pinLockError = document.getElementById("pinLockError");
  const pinLockForgotBtn = document.getElementById("pinLockForgotBtn");
  const pinLockConfirmBtn = document.getElementById("pinLockConfirmBtn");

  // Éléments de récupération
  const pinRecoveryInput = document.getElementById("pinRecoveryInput");
  const pinRecoveryError = document.getElementById("pinRecoveryError");
  const pinRecoveryCancelBtn = document.getElementById("pinRecoveryCancelBtn");
  const pinRecoveryValidateBtn = document.getElementById("pinRecoveryValidateBtn");

  // --- Petites fonctions utilitaires ---

  function openModal(modal) {
    if (!modal) return;
    modal.classList.remove("hidden");
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.add("hidden");
  }

  function openPinSetup() {
  const hasPin = !!localStorage.getItem("app_pin");
  const storedRecovery = localStorage.getItem("app_recovery") || "";

  // 1️⃣ On ferme toutes les autres surcouches possibles avant
  if (pinLockModal) {
    pinLockModal.classList.add("hidden");
  }

  const settingsOverlayEl = document.getElementById("settingsMenu");
  if (settingsOverlayEl) {
    settingsOverlayEl.classList.add("hidden");
  }

  const settingsDetailOverlayEl = document.getElementById("settingsDetailOverlay");
  if (settingsDetailOverlayEl) {
    settingsDetailOverlayEl.classList.add("hidden");
  }

  // 2️⃣ On met à jour le texte d’état
  if (pinSetupStatus) {
    pinSetupStatus.textContent = hasPin
      ? "Un code PIN est déjà défini pour cette application."
      : "Aucun code PIN n’est encore défini.";
  }

  if (pinRecoverySetup) {
    pinRecoverySetup.value = storedRecovery;
  }

  // Afficher / cacher le bouton "Désactiver le PIN"
  if (pinRemoveBtn) {
    pinRemoveBtn.style.display = hasPin ? "inline-flex" : "none";
  }

  if (pinSetup1) pinSetup1.value = "";
  if (pinSetup2) pinSetup2.value = "";

  // 3️⃣ On ouvre enfin la modale de configuration PIN
  openModal(pinSetupModal);
}

  function showLockScreenIfNeeded() {
    const storedPin = localStorage.getItem("app_pin");
    if (!storedPin) return; // pas de PIN -> pas de verrouillage

    if (pinLockInput) pinLockInput.value = "";
    if (pinLockError) pinLockError.style.display = "none";

    openModal(pinLockModal);
  }

  // --- Ouvrir la config PIN depuis le sous-menu Réglages ---
  if (settingsPinMenuItem) {
    settingsPinMenuItem.addEventListener("click", () => {
      openPinSetup();
    });
  }

  // --- Boutons de la fenêtre de configuration PIN ---

  if (pinSetupCancelBtn) {
    pinSetupCancelBtn.addEventListener("click", () => {
      closeModal(pinSetupModal);
    });
  }

  if (pinSetupSaveBtn) {
    pinSetupSaveBtn.addEventListener("click", () => {
      const v1 = (pinSetup1 && pinSetup1.value) || "";
      const v2 = (pinSetup2 && pinSetup2.value) || "";
      const rec = (pinRecoverySetup && pinRecoverySetup.value.trim()) || "";

      if (v1.length !== 4 || v2.length !== 4 || !/^\d{4}$/.test(v1) || !/^\d{4}$/.test(v2)) {
        alert("Le code PIN doit contenir exactement 4 chiffres.");
        return;
      }

      if (v1 !== v2) {
        alert("Les deux codes PIN ne correspondent pas.");
        return;
      }

      if (!rec) {
        alert("Vous devez définir un code de récupération (un mot ou une phrase).");
        return;
      }

      localStorage.setItem("app_pin", v1);
      localStorage.setItem("app_recovery", rec);

      alert("Code PIN enregistré avec succès.");
      closeModal(pinSetupModal);
    });
  }

  if (pinRemoveBtn) {
    pinRemoveBtn.addEventListener("click", () => {
      if (!confirm("Confirmez-vous la désactivation complète du Code PIN ?")) {
        return;
      }
      localStorage.removeItem("app_pin");
      localStorage.removeItem("app_recovery");
      alert("Le Code PIN a été désactivé.");
      closeModal(pinSetupModal);
    });
  }

  // --- Écran de verrouillage au démarrage ---

  if (pinLockConfirmBtn) {
    pinLockConfirmBtn.addEventListener("click", () => {
      const storedPin = localStorage.getItem("app_pin");
      if (!storedPin) {
        // Plus de PIN -> on ferme l'écran si ouvert
        closeModal(pinLockModal);
        return;
      }

      const entered = (pinLockInput && pinLockInput.value) || "";
      if (entered === storedPin) {
        closeModal(pinLockModal);
      } else {
        if (pinLockError) pinLockError.style.display = "block";
      }
    });
  }

  if (pinLockForgotBtn) {
    pinLockForgotBtn.addEventListener("click", () => {
      closeModal(pinLockModal);
      if (pinRecoveryError) pinRecoveryError.style.display = "none";
      if (pinRecoveryInput) pinRecoveryInput.value = "";
      openModal(pinRecoveryModal);
    });
  }

  // --- Récupération du PIN ---

  if (pinRecoveryCancelBtn) {
    pinRecoveryCancelBtn.addEventListener("click", () => {
      closeModal(pinRecoveryModal);
      // Si un PIN existe, on revient à l'écran de verrouillage
      if (localStorage.getItem("app_pin")) {
        showLockScreenIfNeeded();
      }
    });
  }

  if (pinRecoveryValidateBtn) {
    pinRecoveryValidateBtn.addEventListener("click", () => {
      const expected = localStorage.getItem("app_recovery") || "";
      const entered = (pinRecoveryInput && pinRecoveryInput.value.trim()) || "";

      if (!expected) {
        alert("Aucun code de récupération n’est défini. Vous devrez peut-être réinitialiser l’application.");
        return;
      }

      if (entered !== expected) {
        if (pinRecoveryError) pinRecoveryError.style.display = "block";
        return;
      }

      // OK -> on autorise la définition d’un nouveau PIN
      closeModal(pinRecoveryModal);
      openPinSetup();
    });
  }

  // --- Affichage du verrouillage au chargement de l’app ---
  showLockScreenIfNeeded();
});

// =======================
// 🌍 TRADUCTIONS / THÈME / ICÔNE
// =======================

// 1. Dictionnaire de base (tu pourras l'étendre)
// On met FR complet, et les autres rebasculent sur l’anglais si une clé manque.
const translations = {
  fr: {
	  app_title: "Gestion du budget du foyer",
    menu_home: "Accueil",
    menu_entry: "Saisie",
    menu_analysis: "Analyse",
    menu_tools: "Outils / Historique",
    menu_save: "Enregistrer",
    menu_open: "Ouvrir",
    menu_export: "Export Excel",
    menu_print: "Imprimer",
    menu_settings: "Réglages",
    menu_help: "Aide / Tutoriel",
    menu_about: "À propos",

        page_home: "Accueil",
    page_entry: "Saisie des opérations",
    page_analysis: "Analyse",
    page_tools: "Outils & historique",
    page_history: "Historique détaillé",

    settings_appearance_title: "🎨 Apparence & affichage",
    label_language: "Langue de l’interface :",
    label_theme: "Thème de l’application :",
    label_icon: "Icône de l’application :",
    theme_default: "Thème par défaut",
    theme_light: "Thème clair (fond blanc)",
    theme_dark: "Thème sombre (fond gris foncé)",
        icon_default: "Icône par défaut",

    // Filtres contexte
    filter_period_label: "Période",
    filter_member_label: "Membre",
    filter_all_members: "Tous les membres",
    filter_add_member: "+ Ajouter un membre",

    // KPI – Accueil
    kpi_expense_title: "Dépenses",
    kpi_income_title: "Revenus",
    kpi_balance_title: "Solde disponible",
    kpi_saving_title: "Épargne du mois",
    kpi_period_month: "Mois",
    kpi_expense_subtitle: "Dernière dépense : aucune pour l’instant.",
    kpi_income_subtitle: "Aucun revenu saisi pour ce mois.",
    kpi_balance_subtitle: "Solde après dépenses et épargne.",
    kpi_saving_subtitle: "Objectif d’épargne mensuelle."
  },


  en: {
	  app_title: "Household budget manager",
    menu_home: "Home",
    menu_entry: "Entry",
    menu_analysis: "Analytics",
    menu_tools: "Tools / History",
    menu_save: "Save",
    menu_open: "Open",
    menu_export: "Export Excel",
    menu_print: "Print",
    menu_settings: "Settings",
    menu_help: "Help / Tutorial",
    menu_about: "About",

        page_home: "Home",
    page_entry: "Entry",
    page_analysis: "Analytics",
    page_tools: "Tools & history",
    page_history: "Detailed history",

    settings_appearance_title: "🎨 Appearance & display",
    label_language: "App language:",
    label_theme: "App theme:",
    label_icon: "App icon:",
    theme_default: "Default theme",
    theme_light: "Light theme (white)",
    theme_dark: "Dark theme (dark grey)",
        icon_default: "Default icon",

    // Context filters
    filter_period_label: "Period",
    filter_member_label: "Member",
    filter_all_members: "All members",
    filter_add_member: "+ Add a member",

    // KPI – Home
    kpi_expense_title: "Expenses",
    kpi_income_title: "Income",
    kpi_balance_title: "Available balance",
    kpi_saving_title: "Monthly savings",
    kpi_period_month: "Month",
    kpi_expense_subtitle: "Last expense: none yet.",
    kpi_income_subtitle: "No income recorded for this month.",
    kpi_balance_subtitle: "Balance after expenses and savings.",
    kpi_saving_subtitle: "Monthly savings goal."
  },

  es: {
	  app_title: "Gestor del presupuesto del hogar",
    menu_home: "Inicio",
    menu_entry: "Registro",
    menu_analysis: "Análisis",
    menu_tools: "Herramientas / Historial",
    menu_save: "Guardar",
    menu_open: "Abrir",
    menu_export: "Exportar Excel",
    menu_print: "Imprimir",
    menu_settings: "Ajustes",
    menu_help: "Ayuda / Tutorial",
    menu_about: "Acerca de",

        page_home: "Inicio",
    page_entry: "Registro",
    page_analysis: "Análisis",
    page_tools: "Herramientas e historial",
    page_history: "Historial detallado",

    settings_appearance_title: "🎨 Apariencia y pantalla",
    label_language: "Idioma de la interfaz:",
    label_theme: "Tema de la aplicación:",
    label_icon: "Icono de la aplicación:",
    theme_default: "Tema por defecto",
    theme_light: "Tema claro (blanco)",
    theme_dark: "Tema oscuro (gris)",
    icon_default: "Icono por defecto"
  },

  de: {
	  app_title: "Haushaltsbudget-Verwaltung",
    menu_home: "Startseite",
    menu_entry: "Eingabe",
    menu_analysis: "Analyse",
    menu_tools: "Werkzeuge / Historie",
    menu_save: "Speichern",
    menu_open: "Öffnen",
    menu_export: "Excel exportieren",
    menu_print: "Drucken",
    menu_settings: "Einstellungen",
    menu_help: "Hilfe / Tutorial",
    menu_about: "Über",

        page_home: "Startseite",
    page_entry: "Erfassung",
    page_analysis: "Analyse",
    page_tools: "Tools & Verlauf",
    page_history: "Detaillierter Verlauf",

    settings_appearance_title: "🎨 Erscheinungsbild & Anzeige",
    label_language: "Sprache der Oberfläche:",
    label_theme: "App-Design:",
    label_icon: "App-Symbol:",
    theme_default: "Standard-Design",
    theme_light: "Helles Design (weiß)",
    theme_dark: "Dunkles Design (dunkelgrau)",
    icon_default: "Standardsymbol"
  }
};

// Si tu veux une autre langue (italien, arabe, etc.) :
// 1) tu ajoutes une entrée "it", "ar", etc. ici
// 2) si une clé manque, le système prendra la version FR puis EN.

function getTranslation(lang, key) {
  const langPack = translations[lang] || translations["en"] || translations["fr"];
  if (langPack && langPack[key]) return langPack[key];

  const fallbackFr = translations["fr"] && translations["fr"][key];
  if (fallbackFr) return fallbackFr;

  const fallbackEn = translations["en"] && translations["en"][key];
  if (fallbackEn) return fallbackEn;

  return null;
}

function applyLanguage(langCode) {
  const elems = document.querySelectorAll("[data-i18n]");
  elems.forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const txt = getTranslation(langCode, key);
    if (txt) {
      el.textContent = txt;
    }
  });

  try {
    localStorage.setItem("appLanguage", langCode);
  } catch (e) {
    console.warn("Impossible d’enregistrer la langue dans localStorage", e);
  }

  // Mettre à jour le select si présent
  const languageSelect = document.getElementById("languageSelect");
  if (languageSelect) {
    languageSelect.value = langCode;
  }
}

// 2. Thèmes
function applyTheme(themeKey) {
  // On ne touche PAS au thème par défaut (sans classe spéciale)
  document.body.classList.remove("theme-light", "theme-dark");

  if (themeKey === "light") {
    document.body.classList.add("theme-light");
  } else if (themeKey === "dark") {
    document.body.classList.add("theme-dark");
  }

  try {
    localStorage.setItem("appTheme", themeKey);
  } catch (e) {
    console.warn("Impossible d’enregistrer le thème dans localStorage", e);
  }

  const themeSelect = document.getElementById("themeSelect");
  if (themeSelect) {
    themeSelect.value = themeKey;
  }
}

// 3. Icône d’application (favicon)
function applyAppIcon(iconKey) {
  let href = "icons/app-default.png"; // valeur par défaut

  if (iconKey === "blue") href = "icons/app-blue.png";
  else if (iconKey === "green") href = "icons/app-green.png";
  else if (iconKey === "dark") href = "icons/app-dark.png";
  else if (iconKey === "minimal") href = "icons/app-minimal.png";

  let link = document.querySelector("link#appFavicon");
  if (!link) {
    link = document.createElement("link");
    link.id = "appFavicon";
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.href = href;

  try {
    localStorage.setItem("appIcon", iconKey);
  } catch (e) {
    console.warn("Impossible d’enregistrer l’icône dans localStorage", e);
  }

  const iconSelect = document.getElementById("iconSelect");
  if (iconSelect) {
    iconSelect.value = iconKey;
  }
}

// === Apparence : langues / thèmes / icônes ===
function initAppearanceSettings(rootElement) {
  // Si on ne précise pas de conteneur, on utilise tout le document
  const container = rootElement || document;

  const storedLang  = localStorage.getItem("appLanguage") || "fr";
  const storedTheme = localStorage.getItem("appTheme")   || "default";
  const storedIcon  = localStorage.getItem("appIcon")    || "default";

  // On applique immédiatement les valeurs mémorisées
  applyLanguage(storedLang);
  applyTheme(storedTheme);
  applyAppIcon(storedIcon);

  // 🔤 Sélecteur de langue
  const languageSelect = container.querySelector("#languageSelect");
  if (languageSelect) {
    languageSelect.value = storedLang;
    languageSelect.addEventListener("change", () => {
      applyLanguage(languageSelect.value);
    });
  }

  // 🎨 Sélecteur de thème
  const themeSelect = container.querySelector("#themeSelect");
  if (themeSelect) {
    themeSelect.value = storedTheme;
    themeSelect.addEventListener("change", () => {
      applyTheme(themeSelect.value);
    });
  }

  // 🟦 Sélecteur d'icône
  const iconSelect = container.querySelector("#iconSelect");
  if (iconSelect) {
    iconSelect.value = storedIcon;
    iconSelect.addEventListener("change", () => {
      applyAppIcon(iconSelect.value);
    });
  }
}

// Au chargement de la page, on initialise une fois pour la page principale
document.addEventListener("DOMContentLoaded", () => {
  initAppearanceSettings();
});

// Lancer l’init quand la page est prête
document.addEventListener("DOMContentLoaded", () => {
  initAppearanceSettings();
});

// Langue courante de l'application (fr par défaut)
function getAppLanguage() {
  return localStorage.getItem("appLanguage") || "fr";
}

// =========================
//  TRADUCTIONS (i18n)
// =========================

// Dictionnaire des traductions
const I18N_DICTIONARY = {
  fr: {
    app_title: "Gestion du budget du foyer",

    sidebar_title: "Menu",

    menu_home: "Accueil",
    menu_entry: "Saisie",
    menu_analysis: "Analyse",
    menu_tools: "Outils / Historique",
    menu_save: "Enregistrer",
    menu_open: "Ouvrir",
    menu_export_excel: "Export Excel",
    menu_print: "Imprimer",
    menu_settings: "Réglages",
    menu_pin: "Code PIN",
    menu_appearance: "Apparence & affichage",
    menu_storage: "Données & recalcul",
    menu_reminders: "Rappels",
    menu_help: "Aide / Tutoriel",
    menu_about: "À propos",

    btn_readonly_off: "Mode lecture : désactivé",
    btn_readonly_on: "Mode lecture : activé",
    btn_tutorial: "Tutoriel ❓",

    read_only_alert: "Mode lecture activé : vous ne pouvez pas modifier les données.",

    footer_local_storage: "Données stockées localement dans votre navigateur – aucune information n’est envoyée en ligne.",

    header_subtitle: "Suivi mensuel & annuel des revenus, dépenses et épargne de votre foyer.",

    settings_appearance_title: "🎨 Apparence & affichage",
    label_language: "Langue de l’interface :",
    label_theme: "Thème de l’application :",
    label_icon: "Icône de l’application :",

    theme_default: "Thème par défaut",
    theme_light: "Thème clair (fond blanc)",
    theme_dark: "Thème sombre (fond foncé)",

        // Filtres haut – contexte
    filter_period_label: "Période",
    filter_member_label: "Membre",
    filter_all_members: "Tous les membres",
    filter_add_member: "+ Ajouter un membre",

    // Filtres haut – contexte
    filter_period_label: "Période",
    filter_member_label: "Membre",
    filter_all_members: "Tous les membres",
    filter_add_member: "+ Ajouter un membre",

    // Variante pour le filtre du graphique annuel
    home_yearly_filter_all: "Tous les membres",
	
	home_monthly_analysis_title: "Analyse du mois",

    // KPI – Accueil
    kpi_expense_title: "Dépenses",
    kpi_income_title: "Revenus",
    kpi_balance_title: "Solde disponible",
    kpi_saving_title: "Épargne du mois",
    kpi_period_month: "Mois",
    kpi_expense_subtitle: "Dernière dépense : aucune pour l’instant.",
    kpi_income_subtitle: "Aucun revenu saisi pour ce mois.",
    kpi_balance_subtitle: "Solde après dépenses et épargne.",
    kpi_saving_subtitle: "Objectif d’épargne mensuelle non atteint (aucune épargne saisie).",
	
	    // Analyse – page Analytics
    analysis_year_cumul_title: "Cumul annuel (année du mois sélectionné)",

    analysis_month_chart_title: "📊 Graphique du mois",
    analysis_show_for_label: "Afficher pour :",
    analysis_legend_income: "Revenu",
    analysis_legend_expense: "Dépenses",
    analysis_legend_saving: "Épargne",
    analysis_legend_remainder: "Reste",
    analysis_month_chart_dataset: "Montant",

    analysis_year_ratios_card_title: "📊 Ratios annuels",
    analysis_year_ratios_title: "Ratios annuels",
    analysis_ratio_exp_inc: "Dépenses / Revenu :",
    analysis_ratio_sav_inc: "Épargne / Revenu :",
    analysis_ratio_sav_exp: "Épargne / Dépenses :",
    analysis_ratio_rem_inc: "Reste / Revenu :",
    analysis_year_analysis_title: "Analyse annuelle",
    analysis_year_no_data:
      "L’analyse annuelle apparaîtra ici après vos premières saisies sur plusieurs mois.",
	
	    // Saisie des opérations
    entry_title: "✏️ Saisie des opérations",
    entry_income_section: "Revenu",
    entry_expense_section: "Dépense / Épargne",
    entry_member_label: "Membre :",
    entry_currency_label: "Devise :",
    entry_category_label: "Catégorie :",
    entry_label_label: "Libellé :",
    entry_amount_label: "Montant :",
    entry_income_placeholder: "Ex : salaire net",
    entry_expense_placeholder: "Ex : virement Livret A",
    entry_fixed_salary_text: "Salaire fixe pour ce membre :",
    entry_fixed_salary_toggle: "Activer",
    entry_add_income_btn: "Ajouter le revenu",
    entry_type_label: "Type :",
    entry_type_expense: "Dépense",
    entry_type_saving: "Épargne",
    entry_fixed_expense_text: "Dépense fixe pour cette catégorie :",
    entry_fixed_expense_toggle: "Activer",
    entry_add_op_btn: "Ajouter l’opération",
    entry_datetime_hint: "La date & l’heure de chaque opération sont enregistrées automatiquement pour le mois sélectionné.",
    entry_update_op_btn: "Mettre à jour l’opération",
    entry_update_income_btn: "Mettre à jour ce revenu",
	 
    entry_recent_title: "📋 Dernières opérations du mois",
    entry_recent_subtitle: "Affiche les 5 dernières opérations du mois sélectionné.",
    entry_recent_delete_selected: "Supprimer la sélection",
    entry_recent_th_date: "Date",
    entry_recent_th_member: "Membre",
    entry_recent_th_type: "Type",
    entry_recent_th_category: "Catégorie",
    entry_recent_th_amount: "Montant (base)",
    entry_recent_th_actions: "Actions",
    entry_recent_empty: "Aucune opération pour l’instant.",

    // Catégories revenus
    cat_income_salary: "Salaire",
    cat_income_bonus: "Prime",
    cat_income_allowance: "Allocation",
    cat_income_other: "Autre revenu",

    // Catégories dépenses / épargne
    cat_expense_courses: "Courses",
    cat_expense_hygiene: "Hygiène / Cosmétique",
    cat_expense_clothes: "Vêtements / Chaussures",
    cat_expense_rent: "Loyer",
    cat_expense_mortgage: "Crédit immobilier",
    cat_expense_hoa: "Charges de copropriété",
    cat_expense_water: "Eau",
    cat_expense_electricity: "Électricité",
    cat_expense_gas: "Gaz / Chauffage",
    cat_expense_home_maintenance: "Travaux / Entretien maison",
    cat_expense_car_loan: "Crédit véhicule",
    cat_expense_fuel: "Carburant",
    cat_expense_tolls: "Péages / Parking",
    cat_expense_public_transport: "Transport en commun",
    cat_expense_car_maintenance: "Entretien véhicule",
    cat_expense_home_insurance: "Assurance habitation",
    cat_expense_car_insurance: "Assurance auto / moto",
    cat_expense_health_insurance: "Assurance santé / prévoyance",
    cat_expense_taxes: "Impôts / Taxes",
    cat_expense_bank_fees: "Frais bancaires",
    cat_expense_mobile: "Téléphone mobile",
    cat_expense_internet: "Internet / Box",
    cat_expense_subscriptions: "Abonnements (Netflix, etc.)",
    cat_expense_health: "Santé / Médecin / Pharmacie",
    cat_expense_daycare: "Crèche / Garde d’enfants",
    cat_expense_school: "Scolarité / Cantine",
    cat_expense_kids_leisure: "Loisirs enfants",
    cat_expense_leisure: "Loisirs / Sorties",
    cat_expense_restaurants: "Restaurants / Fast-food",
    cat_expense_holidays: "Vacances / Voyages",
    cat_expense_gifts: "Cadeaux",
    cat_expense_donations: "Dons / Aide familiale",
    cat_expense_saving_livretA: "Épargne - Livret A",
    cat_expense_saving_life_insurance: "Épargne - Assurance vie",
    cat_expense_saving_other: "Épargne - Autre",
    cat_expense_other: "Autre dépense",

	    page_home: "Accueil",
    page_entry: "Saisie des opérations",
    page_analysis: "Analyse",
    page_tools: "Outils & historique",
    page_history: "Historique détaillé",


    // Bloc analyse du mois (Accueil)
    home_monthly_analysis_title: "Analyse du mois",

    // Accueil – blocs du bas + courbes
    home_yearly_title: "📉 Courbes annuelles & cumul",
    home_yearly_filter_label: "Afficher pour :",
    home_yearly_filter_all: "Tous les membres",

    home_conv_title: "Calculatrice de conversion",
    home_conv_text: "Convertissez rapidement vos montants entre vos principales devises.",
    home_conv_btn: "Ouvrir la calculatrice",

    home_history_title: "Historique des saisies",
    home_history_text: "Accédez à la liste complète des opérations saisies pour le foyer.",
    home_history_btn: "Voir l'historique",

    // Outils & historique
    tools_title: "🧰 Outils & historique",
    tools_tab_params: "Paramètres & calculatrice",
    tools_tab_history: "Historique & suppressions",
    tools_tab_members: "Membres du foyer",
    tools_help: "Choisissez un module d’outils pour le foyer.",

    // Bloc membres du foyer
    members_title_main: "👥 Membres du foyer",
    members_subtitle: "Membres du foyer",
    members_name_label: "Nom du membre :",
    members_name_placeholder: "Ex : Fidèle, Delphine...",
    members_add_update_btn: "Ajouter / mettre à jour",

    // Historique & journal
    history_filter_all_categories: "Toutes les catégories",
    history_empty_month: "Aucune opération pour ce mois.",
    journal_empty_month: "Aucune opération supprimée pour ce mois.",
    history_type_income: "Revenu",
    history_type_expense: "Dépense",
    history_type_saving: "Épargne",
    common_edit: "Modifier",
    common_delete: "Supprimer",
    common_restore: "Restaurer",

    // Tools & history – Historique détaillé & Journal des suppressions
    history_header_title: "📒 Historique détaillé",
    history_member_label: "Membre :",
    history_category_label: "Type :",
    history_month_label: "Mois :",
    history_th_date: "Date & heure",
    history_th_member: "Membre",
    history_th_type: "Type",
    history_th_category: "Catégorie",
    history_th_label: "Libellé",
    history_th_amount: "Montant (base)",
    history_th_actions: "Actions",
    history_empty_month: "Aucune opération pour ce mois.",
    history_select_button: "Sélection",
    history_export_month_btn: "Export mois (CSV)",
    history_export_year_btn: "Export année (CSV)",
    history_print_btn: "Imprimer",

    journal_header_title: "🗂️ Journal des suppressions",
    journal_member_label: "Membre :",
    journal_category_label: "Type :",
    journal_month_label: "Mois :",
    journal_th_deleted_at: "Supprimé le",
    journal_th_member: "Membre",
    journal_th_type: "Type",
    journal_th_category: "Catégorie",
    journal_th_label: "Libellé",
    journal_th_amount: "Montant (base)",
    journal_th_actions: "Action",
    journal_empty_month: "Aucune opération supprimée pour ce mois.",
    journal_select_button: "Sélection",

    history_type_income: "Revenu",
    history_type_expense: "Dépense",
    history_type_saving: "Épargne",
    common_edit: "Modifier",
    common_delete: "Supprimer",
    common_restore: "Restaurer",

    // Paramètres de devises
    currency_settings_title: "💱 Paramètres de devises",
    currency_settings_base_label: "Devise de base :",
    currency_settings_totals_hint:
      "Les totaux et courbes sont toujours calculés dans la devise de base. Ajustez les taux de change ci-dessous si nécessaire.",
    currency_settings_show_rates: "Afficher la liste des taux",
    currency_settings_table_currency: "Devise",
    currency_settings_table_rate: "Taux (1 unité de cette devise en devise de base)",
    currency_settings_example:
      "Exemple : si la devise de base est EUR et que 1 XAF = 0,00153 €, entrez 0.00153 pour XAF.",

    // Calculatrice de conversion
    converter_title: "🧮 Calculatrice de conversion",
    converter_amount_label: "Montant :",
    converter_from_label: "De :",
    converter_to_label: "Vers :",
    converter_swap_btn: "Inverser",
    converter_compute_btn: "Convertir",
    converter_help:
      "Saisissez un montant, choisissez les devises, puis cliquez sur « Convertir ».",

    icon_default: "Icône par défaut"
  },

  en: {
    app_title: "Household budget manager",

    sidebar_title: "Menu",

    menu_home: "Home",
    menu_entry: "Entry",
    menu_analysis: "Analytics",
    menu_tools: "Tools / History",
    menu_save: "Save",
    menu_open: "Open",
    menu_export_excel: "Export to Excel",
    menu_print: "Print",
    menu_settings: "Settings",
    menu_pin: "PIN code",
    menu_appearance: "Appearance & display",
    menu_storage: "Data & recalculation",
    menu_reminders: "Reminders",
    menu_help: "Help / Tutorial",
    menu_about: "About",

    btn_readonly_off: "Read-only mode: off",
    btn_readonly_on: "Read-only mode: on",
    btn_tutorial: "Tutorial ❓",

    read_only_alert: "Read-only mode is enabled: you cannot modify data.",

    footer_local_storage: "Data is stored locally in your browser – no information is sent online.",

    header_subtitle: "Monthly & yearly tracking of your household income, expenses and savings.",

    settings_appearance_title: "🎨 Appearance & display",
    label_language: "Interface language:",
    label_theme: "Application theme:",
    label_icon: "Application icon:",

    theme_default: "Default theme",
    theme_light: "Light theme (white background)",
    theme_dark: "Dark theme (dark background)",

       // Context filters
    filter_period_label: "Period",
    filter_member_label: "Member",
    filter_all_members: "All members",
    filter_add_member: "+ Add a member",

    // Context filters
    filter_period_label: "Period",
    filter_member_label: "Member",
    filter_all_members: "All members",
    filter_add_member: "+ Add a member",

    home_yearly_filter_all: "All members",
	
	home_monthly_analysis_title: "Monthly analysis",

    // KPI – Home
    kpi_expense_title: "Expenses",
    kpi_income_title: "Income",
    kpi_balance_title: "Available balance",
    kpi_saving_title: "Monthly saving",
    kpi_period_month: "Month",
    kpi_expense_subtitle: "Last expense: none yet.",
    kpi_income_subtitle: "No income recorded for this month.",
    kpi_balance_subtitle: "Balance after expenses and saving.",
    kpi_saving_subtitle: "Monthly saving goal not reached (no saving recorded).",
	
	    // Analytics – page
    analysis_year_cumul_title: "Yearly total (year of selected month)",

    analysis_month_chart_title: "📊 Monthly chart",
    analysis_show_for_label: "Show for:",
    analysis_legend_income: "Income",
    analysis_legend_expense: "Expenses",
    analysis_legend_saving: "Saving",
    analysis_legend_remainder: "Remainder",
    analysis_month_chart_dataset: "Amount",

    analysis_year_ratios_card_title: "📊 Yearly ratios",
    analysis_year_ratios_title: "Yearly ratios",
    analysis_ratio_exp_inc: "Expenses / Income:",
    analysis_ratio_sav_inc: "Saving / Income:",
    analysis_ratio_sav_exp: "Saving / Expenses:",
    analysis_ratio_rem_inc: "Remainder / Income:",
    analysis_year_analysis_title: "Yearly analysis",
    analysis_year_no_data:
      "Yearly analysis will appear here after you have data for several months.",
	
	       // Entry page
    entry_title: "✏️ Entry of operations",
    entry_income_section: "Income",
    entry_expense_section: "Expense / Saving",
    entry_member_label: "Member:",
    entry_currency_label: "Currency:",
    entry_category_label: "Category:",
    entry_label_label: "Label:",
    entry_amount_label: "Amount:",
    entry_income_placeholder: "Ex: net salary",
    entry_expense_placeholder: "Ex: transfer to savings account",
    entry_fixed_salary_text: "Fixed salary for this member:",
    entry_fixed_salary_toggle: "Activate",
    entry_add_income_btn: "Add income",
    entry_type_label: "Type:",
    entry_type_expense: "Expense",
    entry_type_saving: "Saving",
    entry_fixed_expense_text: "Fixed expense for this category:",
    entry_fixed_expense_toggle: "Activate",
    entry_add_op_btn: "Add operation",
    entry_datetime_hint: "Each operation date & time is automatically saved for the selected month.",
    entry_datetime_hint: "The date and time of each operation are stored automatically for the selected month.",
	
	 entry_update_op_btn: "Update this operation",
	 entry_update_income_btn: "Update this income",

    entry_recent_title: "📋 Latest operations of the month",
    entry_recent_subtitle: "Shows the last 5 operations for the selected month.",
    entry_recent_delete_selected: "Delete selection",
    entry_recent_th_date: "Date",
    entry_recent_th_member: "Member",
    entry_recent_th_type: "Type",
    entry_recent_th_category: "Category",
    entry_recent_th_amount: "Amount (base)",
    entry_recent_th_actions: "Actions",
    entry_recent_empty: "No operation yet.",

    home_monthly_analysis_title: "Monthly analysis",
	
	    // Income categories
    cat_income_salary: "Salary",
    cat_income_bonus: "Bonus",
    cat_income_allowance: "Allowance",
    cat_income_other: "Other income",

    // Expense / saving categories
    cat_expense_courses: "Groceries",
    cat_expense_hygiene: "Hygiene / Cosmetics",
    cat_expense_clothes: "Clothes / Shoes",
    cat_expense_rent: "Rent",
    cat_expense_mortgage: "Mortgage",
    cat_expense_hoa: "Co-ownership charges",
    cat_expense_water: "Water",
    cat_expense_electricity: "Electricity",
    cat_expense_gas: "Gas / Heating",
    cat_expense_home_maintenance: "Home repairs / Maintenance",
    cat_expense_car_loan: "Car loan",
    cat_expense_fuel: "Fuel",
    cat_expense_tolls: "Tolls / Parking",
    cat_expense_public_transport: "Public transport",
    cat_expense_car_maintenance: "Car maintenance",
    cat_expense_home_insurance: "Home insurance",
    cat_expense_car_insurance: "Car / motorbike insurance",
    cat_expense_health_insurance: "Health / provident insurance",
    cat_expense_taxes: "Taxes",
    cat_expense_bank_fees: "Bank fees",
    cat_expense_mobile: "Mobile phone",
    cat_expense_internet: "Internet / Box",
    cat_expense_subscriptions: "Subscriptions (Netflix, etc.)",
    cat_expense_health: "Health / Doctor / Pharmacy",
    cat_expense_daycare: "Daycare / Childcare",
    cat_expense_school: "School / Canteen",
    cat_expense_kids_leisure: "Kids leisure",
    cat_expense_leisure: "Leisure / Outings",
    cat_expense_restaurants: "Restaurants / Fast-food",
    cat_expense_holidays: "Holidays / Trips",
    cat_expense_gifts: "Gifts",
    cat_expense_donations: "Donations / Family support",
    cat_expense_saving_livretA: "Saving - Livret A",
    cat_expense_saving_life_insurance: "Saving - Life insurance",
    cat_expense_saving_other: "Saving - Other",
    cat_expense_other: "Other expense",

	    page_home: "Home",
    page_entry: "Entry",
    page_analysis: "Analytics",
    page_tools: "Tools & history",
    page_history: "Detailed history",

    // Home – charts & tools
    home_yearly_title: "📉 Yearly curves & totals",
    home_yearly_filter_label: "Show for:",
    home_yearly_filter_all: "All members",

    home_conv_title: "Conversion calculator",
    home_conv_text: "Quickly convert your amounts between your main currencies.",
    home_conv_btn: "Open the calculator",

    home_history_title: "Entry history",
    home_history_text: "Access the full list of recorded operations for the household.",
    home_history_btn: "Open history",

    // Tools & history
    tools_title: "🧰 Tools & history",
    tools_tab_params: "Settings & converter",
    tools_tab_history: "History & deletions",
    tools_tab_members: "Household members",
    tools_help: "Choose a tools module for the household.",

    // Household members block
    members_title_main: "👥 Household members",
    members_subtitle: "Household members",
    members_name_label: "Member name:",
    members_name_placeholder: "E.g.: Fidèle, Delphine...",
    members_add_update_btn: "Add / update",

    // History & deletions
    history_filter_all_categories: "All categories",
    history_empty_month: "No operation for this month.",
    journal_empty_month: "No deleted operation for this month.",
    history_type_income: "Income",
    history_type_expense: "Expense",
    history_type_saving: "Saving",
    common_edit: "Edit",
    common_delete: "Delete",
    common_restore: "Restore",

    // Tools & history – Detailed history & deletion log
    history_header_title: "📒 Detailed history",
    history_member_label: "Member:",
    history_category_label: "Type:",
    history_month_label: "Month:",
    history_th_date: "Date & time",
    history_th_member: "Member",
    history_th_type: "Type",
    history_th_category: "Category",
    history_th_label: "Label",
    history_th_amount: "Amount (base)",
    history_th_actions: "Actions",
    history_empty_month: "No operation for this month.",
    history_select_button: "Selection",
    history_export_month_btn: "Export month (CSV)",
    history_export_year_btn: "Export year (CSV)",
    history_print_btn: "Print",

    journal_header_title: "🗂️ Deletion log",
    journal_member_label: "Member:",
    journal_category_label: "Type:",
    journal_month_label: "Month:",
    journal_th_deleted_at: "Deleted on",
    journal_th_member: "Member",
    journal_th_type: "Type",
    journal_th_category: "Category",
    journal_th_label: "Label",
    journal_th_amount: "Amount (base)",
    journal_th_actions: "Action",
    journal_empty_month: "No deleted operation for this month.",
    journal_select_button: "Selection",

    history_type_income: "Income",
    history_type_expense: "Expense",
    history_type_saving: "Saving",
    common_edit: "Edit",
    common_delete: "Delete",
    common_restore: "Restore",

    // Currency settings
    currency_settings_title: "💱 Currency settings",
    currency_settings_base_label: "Base currency:",
    currency_settings_totals_hint:
      "Totals and charts are always calculated in the base currency. Adjust the exchange rates below if needed.",
    currency_settings_show_rates: "Show rates list",
    currency_settings_table_currency: "Currency",
    currency_settings_table_rate: "Rate (1 unit of this currency in base currency)",
    currency_settings_example:
      "Example: if the base currency is EUR and 1 XAF = 0.00153 €, enter 0.00153 for XAF.",

    // Conversion calculator
    converter_title: "🧮 Conversion calculator",
    converter_amount_label: "Amount:",
    converter_from_label: "From:",
    converter_to_label: "To:",
    converter_swap_btn: "Swap",
    converter_compute_btn: "Convert",
    converter_help:
      "Enter an amount, choose the currencies, then click “Convert”.",

    icon_default: "Default icon"
  },

  es: {
    app_title: "Gestión del presupuesto del hogar",

    sidebar_title: "Menú",

    menu_home: "Inicio",
    menu_entry: "Registro",
    menu_analysis: "Análisis",
    menu_tools: "Herramientas / Historial",
    menu_save: "Guardar",
    menu_open: "Abrir",
    menu_export_excel: "Exportar a Excel",
    menu_print: "Imprimir",
    menu_settings: "Ajustes",
    menu_pin: "Código PIN",
    menu_appearance: "Apariencia y visualización",
    menu_storage: "Datos y recálculo",
    menu_reminders: "Recordatorios",
    menu_help: "Ayuda / Tutorial",
    menu_about: "Acerca de",

    btn_readonly_off: "Modo lectura: desactivado",
    btn_readonly_on: "Modo lectura: activado",
    btn_tutorial: "Tutorial ❓",

    read_only_alert: "El modo lectura está activado: no puede modificar los datos.",

    footer_local_storage: "Los datos se almacenan localmente en su navegador; no se envía ninguna información en línea.",

    header_subtitle: "Seguimiento mensual y anual de los ingresos, gastos y ahorros de tu hogar.",

    settings_appearance_title: "🎨 Apariencia y visualización",
    label_language: "Idioma de la interfaz:",
    label_theme: "Tema de la aplicación:",
    label_icon: "Icono de la aplicación:",

    theme_default: "Tema por defecto",
    theme_light: "Tema claro (fondo blanco)",
    theme_dark: "Tema oscuro (fondo oscuro)",

        // Filtros de contexto
    filter_period_label: "Período",
    filter_member_label: "Miembro",
    filter_all_members: "Todos los miembros",
    filter_add_member: "+ Añadir un miembro",

    // Filtros de contexto
    filter_period_label: "Periodo",
    filter_member_label: "Miembro",
    filter_all_members: "Todos los miembros",
    filter_add_member: "+ Añadir un miembro",

    home_yearly_filter_all: "Todos los miembros",
	
	home_monthly_analysis_title: "Análisis del mes",

    // KPI – Inicio
    kpi_expense_title: "Gastos",
    kpi_income_title: "Ingresos",
    kpi_balance_title: "Saldo disponible",
    kpi_saving_title: "Ahorro del mes",
    kpi_period_month: "Mes",
    kpi_expense_subtitle: "Último gasto: ninguno por ahora.",
    kpi_income_subtitle: "Ningún ingreso registrado para este mes.",
    kpi_balance_subtitle: "Saldo después de gastos y ahorro.",
    kpi_saving_subtitle: "Objetivo de ahorro mensual no alcanzado (ningún ahorro registrado).",
	
	    page_home: "Inicio",
    page_entry: "Registro",
    page_analysis: "Análisis",
    page_tools: "Herramientas e historial",
    page_history: "Historial detallado",

    home_monthly_analysis_title: "Análisis del mes",

    // Inicio – gráficas y herramientas
    home_yearly_title: "📉 Curvas anuales y acumulado",
    home_yearly_filter_label: "Mostrar para:",
    home_yearly_filter_all: "Todos los miembros",
   
    home_conv_title: "Calculadora de conversión",
    home_conv_text: "Convierta rápidamente sus importes entre sus divisas principales.",
    home_conv_btn: "Abrir la calculadora",

    home_history_title: "Historial de entradas",
    home_history_text: "Acceda a la lista completa de operaciones registradas para el hogar.",
    home_history_btn: "Ver historial",

    // Página de registro
    entry_title: "✏️ Registro de operaciones",
    entry_income_section: "Ingreso",
    entry_expense_section: "Gasto / Ahorro",
    entry_member_label: "Miembro:",
    entry_currency_label: "Divisa:",
    entry_category_label: "Categoría:",
    entry_label_label: "Concepto:",
    entry_amount_label: "Importe:",
    entry_income_placeholder: "Ej.: salario neto",
    entry_expense_placeholder: "Ej.: transferencia a libreta de ahorro",
    entry_fixed_salary_text: "Salario fijo para este miembro:",
    entry_fixed_salary_toggle: "Activar",
    entry_add_income_btn: "Añadir ingreso",
    entry_type_label: "Tipo:",
    entry_type_expense: "Gasto",
    entry_type_saving: "Ahorro",
    entry_fixed_expense_text: "Gasto fijo para esta categoría:",
    entry_fixed_expense_toggle: "Activar",
    entry_add_op_btn: "Añadir operación",
    entry_datetime_hint: "La fecha y hora de cada operación se guardan automáticamente para el mes seleccionado.",
    entry_update_op_btn: "Actualizar esta operación",
	entry_update_income_btn: "Actualizar este ingreso",

    entry_recent_title: "📋 Últimas operaciones del mes",
    entry_recent_subtitle: "Muestra las 5 últimas operaciones del mes seleccionado.",
    entry_recent_delete_selected: "Eliminar la selección",
    entry_recent_th_date: "Fecha",
    entry_recent_th_member: "Miembro",
    entry_recent_th_type: "Tipo",
    entry_recent_th_category: "Categoría",
    entry_recent_th_amount: "Importe (base)",
    entry_recent_th_actions: "Acciones",
    entry_recent_empty: "Ninguna operación por el momento.",

    // Categorías de ingresos
    cat_income_salary: "Salario",
    cat_income_bonus: "Prima",
    cat_income_allowance: "Subsidio",
    cat_income_other: "Otros ingresos",

    // Categorías de gastos / ahorro
    cat_expense_courses: "Supermercado",
    cat_expense_hygiene: "Higiene / Cosmética",
    cat_expense_clothes: "Ropa / Calzado",
    cat_expense_rent: "Alquiler",
    cat_expense_mortgage: "Hipoteca",
    cat_expense_hoa: "Gastos de comunidad",
    cat_expense_water: "Agua",
    cat_expense_electricity: "Electricidad",
    cat_expense_gas: "Gas / Calefacción",
    cat_expense_home_maintenance: "Obras / Mantenimiento hogar",
    cat_expense_car_loan: "Crédito vehículo",
    cat_expense_fuel: "Combustible",
    cat_expense_tolls: "Peajes / Aparcamiento",
    cat_expense_public_transport: "Transporte público",
    cat_expense_car_maintenance: "Mantenimiento vehículo",
    cat_expense_home_insurance: "Seguro de hogar",
    cat_expense_car_insurance: "Seguro auto / moto",
    cat_expense_health_insurance: "Seguro de salud / previsión",
    cat_expense_taxes: "Impuestos",
    cat_expense_bank_fees: "Gastos bancarios",
    cat_expense_mobile: "Teléfono móvil",
    cat_expense_internet: "Internet / Fibra",
    cat_expense_subscriptions: "Suscripciones (Netflix, etc.)",
    cat_expense_health: "Salud / Médico / Farmacia",
    cat_expense_daycare: "Guardería / Cuidado de niños",
    cat_expense_school: "Colegio / Comedor",
    cat_expense_kids_leisure: "Ocio infantil",
    cat_expense_leisure: "Ocio / Salidas",
    cat_expense_restaurants: "Restaurantes / Comida rápida",
    cat_expense_holidays: "Vacaciones / Viajes",
    cat_expense_gifts: "Regalos",
    cat_expense_donations: "Donaciones / Ayuda familiar",
    cat_expense_saving_livretA: "Ahorro - Libreta A",
    cat_expense_saving_life_insurance: "Ahorro - Seguro de vida",
    cat_expense_saving_other: "Ahorro - Otro",
    cat_expense_other: "Otro gasto",

    // Analytics – página
    analysis_year_cumul_title: "Acumulado anual (año del mes seleccionado)",

    analysis_month_chart_title: "📊 Gráfico del mes",
    analysis_show_for_label: "Mostrar para:",
    analysis_legend_income: "Ingresos",
    analysis_legend_expense: "Gastos",
    analysis_legend_saving: "Ahorro",
    analysis_legend_remainder: "Resto",
    analysis_month_chart_dataset: "Importe",

    analysis_year_ratios_card_title: "📊 Ratios anuales",
    analysis_year_ratios_title: "Ratios anuales",
    analysis_ratio_exp_inc: "Gastos / Ingresos:",
    analysis_ratio_sav_inc: "Ahorro / Ingresos:",
    analysis_ratio_sav_exp: "Ahorro / Gastos:",
    analysis_ratio_rem_inc: "Resto / Ingresos:",
    analysis_year_analysis_title: "Análisis anual",
    analysis_year_no_data:
      "El análisis anual aparecerá aquí cuando tenga datos de varios meses.",

    // Herramientas e historial
    tools_title: "🧰 Herramientas e historial",
    tools_tab_params: "Parámetros y calculadora",
    tools_tab_history: "Historial y eliminaciones",
    tools_tab_members: "Miembros del hogar",
    tools_help: "Elige un módulo de herramientas para el hogar.",

    // Bloque de miembros del hogar
    members_title_main: "👥 Miembros del hogar",
    members_subtitle: "Miembros del hogar",
    members_name_label: "Nombre del miembro:",
    members_name_placeholder: "Ej.: Fidèle, Delphine...",
    members_add_update_btn: "Añadir / actualizar",

    // Historial y eliminaciones
    history_filter_all_categories: "Todas las categorías",
    history_empty_month: "Ninguna operación para este mes.",
    journal_empty_month: "Ninguna operación eliminada para este mes.",
    history_type_income: "Ingreso",
    history_type_expense: "Gasto",
    history_type_saving: "Ahorro",
    common_edit: "Modificar",
    common_delete: "Eliminar",
    common_restore: "Restaurar",

    // Tools & history – Historial detallado & registro de eliminaciones
    history_header_title: "📒 Historial detallado",
    history_member_label: "Miembro:",
    history_category_label: "Tipo:",
    history_month_label: "Mes:",
    history_th_date: "Fecha y hora",
    history_th_member: "Miembro",
    history_th_type: "Tipo",
    history_th_category: "Categoría",
    history_th_label: "Concepto",
    history_th_amount: "Importe (base)",
    history_th_actions: "Acciones",
    history_empty_month: "Ninguna operación para este mes.",
    history_select_button: "Selección",
    history_export_month_btn: "Exportar mes (CSV)",
    history_export_year_btn: "Exportar año (CSV)",
    history_print_btn: "Imprimir",

    journal_header_title: "🗂️ Registro de eliminaciones",
    journal_member_label: "Miembro:",
    journal_category_label: "Tipo:",
    journal_month_label: "Mes:",
    journal_th_deleted_at: "Eliminado el",
    journal_th_member: "Miembro",
    journal_th_type: "Tipo",
    journal_th_category: "Categoría",
    journal_th_label: "Concepto",
    journal_th_amount: "Importe (base)",
    journal_th_actions: "Acción",
    journal_empty_month: "Ninguna operación eliminada para este mes.",
    journal_select_button: "Selección",

    history_type_income: "Ingreso",
    history_type_expense: "Gasto",
    history_type_saving: "Ahorro",
    common_edit: "Modificar",
    common_delete: "Eliminar",
    common_restore: "Restaurar",

    // Parámetros de divisas
    currency_settings_title: "💱 Parámetros de divisas",
    currency_settings_base_label: "Moneda base:",
    currency_settings_totals_hint:
      "Los totales y las gráficas siempre se calculan en la moneda base. Ajusta los tipos de cambio abajo si es necesario.",
    currency_settings_show_rates: "Mostrar lista de tipos",
    currency_settings_table_currency: "Moneda",
    currency_settings_table_rate: "Tipo (1 unidad de esta moneda en la moneda base)",
    currency_settings_example:
      "Ejemplo: si la moneda base es EUR y 1 XAF = 0,00153 €, introduce 0.00153 para XAF.",

    // Calculadora de conversión
    converter_title: "🧮 Calculadora de conversión",
    converter_amount_label: "Importe:",
    converter_from_label: "De:",
    converter_to_label: "A:",
    converter_swap_btn: "Invertir",
    converter_compute_btn: "Convertir",
    converter_help:
      "Introduce un importe, elige las monedas y haz clic en “Convertir”.",

    icon_default: "Icono por defecto"
  },

  de: {
    app_title: "Haushaltsbudget verwalten",

    sidebar_title: "Menü",

    menu_home: "Startseite",
    menu_entry: "Eingabe",
    menu_analysis: "Analyse",
    menu_tools: "Werkzeuge / Historie",
    menu_save: "Speichern",
    menu_open: "Öffnen",
    menu_export_excel: "Export nach Excel",
    menu_print: "Drucken",
    menu_settings: "Einstellungen",
    menu_pin: "PIN-Code",
    menu_appearance: "Darstellung & Anzeige",
    menu_storage: "Daten & Neuberechnung",
    menu_reminders: "Erinnerungen",
    menu_help: "Hilfe / Tutorial",
    menu_about: "Info",

    btn_readonly_off: "Lesemodus: deaktiviert",
    btn_readonly_on: "Lesemodus: aktiviert",
    btn_tutorial: "Tutorial ❓",

    read_only_alert: "Der Lesemodus ist aktiviert: Sie können die Daten nicht ändern.",

    footer_local_storage: "Daten werden lokal in Ihrem Browser gespeichert – es werden keine Informationen online gesendet.",

    header_subtitle: "Monatliche und jährliche Nachverfolgung von Einkommen, Ausgaben und Ersparnissen Ihres Haushalts.",

    settings_appearance_title: "🎨 Darstellung & Anzeige",
    label_language: "Sprache der Oberfläche:",
    label_theme: "Anwendungsthema:",
    label_icon: "Anwendungssymbol:",

    theme_default: "Standardthema",
    theme_light: "Helles Thema (weißer Hintergrund)",
    theme_dark: "Dunkles Thema (dunkler Hintergrund)",

        // Kontextfilter
    filter_period_label: "Zeitraum",
    filter_member_label: "Mitglied",
    filter_all_members: "Alle Mitglieder",
    filter_add_member: "+ Mitglied hinzufügen",

    // Kontextfilter
    filter_period_label: "Zeitraum",
    filter_member_label: "Mitglied",
    filter_all_members: "Alle Mitglieder",
    filter_add_member: "+ Mitglied hinzufügen",

    home_yearly_filter_all: "Alle Mitglieder",
	
	home_monthly_analysis_title: "Monatsanalyse",

    // KPI – Startseite
    kpi_expense_title: "Ausgaben",
    kpi_income_title: "Einnahmen",
    kpi_balance_title: "Verfügbarer Saldo",
    kpi_saving_title: "Monatliche Ersparnis",
    kpi_period_month: "Monat",
    kpi_expense_subtitle: "Letzte Ausgabe: noch keine.",
    kpi_income_subtitle: "Kein Einkommen für diesen Monat erfasst.",
    kpi_balance_subtitle: "Saldo nach Ausgaben und Ersparnis.",
    kpi_saving_subtitle: "Monatliches Sparziel nicht erreicht (keine Ersparnis erfasst).",
	
	    page_home: "Startseite",
    page_entry: "Erfassung",
    page_analysis: "Analyse",
    page_tools: "Tools & Verlauf",
    page_history: "Detaillierter Verlauf",

    home_monthly_analysis_title: "Monatsanalyse",


    // Startseite – Diagramme & Tools
    home_yearly_title: "📉 Jahreskurven & Gesamt",
    home_yearly_filter_label: "Anzeigen für:",
    home_yearly_filter_all: "Alle Mitglieder",

    home_conv_title: "Umrechnungsrechner",
    home_conv_text: "Wandeln Sie Ihre Beträge schnell zwischen Ihren Hauptwährungen um.",
    home_conv_btn: "Rechner öffnen",

    home_history_title: "Eingabeverlauf",
    home_history_text: "Greifen Sie auf die vollständige Liste der erfassten Vorgänge des Haushalts zu.",
    home_history_btn: "Verlauf anzeigen",

    // Eingabe-Seite
    entry_title: "✏️ Erfassung der Vorgänge",
    entry_income_section: "Einnahme",
    entry_expense_section: "Ausgabe / Sparen",
    entry_member_label: "Mitglied:",
    entry_currency_label: "Währung:",
    entry_category_label: "Kategorie:",
    entry_label_label: "Bezeichnung:",
    entry_amount_label: "Betrag:",
    entry_income_placeholder: "z. B.: Nettogehalt",
    entry_expense_placeholder: "z. B.: Überweisung auf Sparbuch",
    entry_fixed_salary_text: "Festes Gehalt für dieses Mitglied:",
    entry_fixed_salary_toggle: "Aktivieren",
    entry_add_income_btn: "Einnahme hinzufügen",
    entry_type_label: "Art:",
    entry_type_expense: "Ausgabe",
    entry_type_saving: "Sparen",
    entry_fixed_expense_text: "Feste Ausgabe für diese Kategorie:",
    entry_fixed_expense_toggle: "Aktivieren",
    entry_add_op_btn: "Vorgang hinzufügen",
    entry_datetime_hint: "Datum und Uhrzeit jeder Operation werden automatisch für den ausgewählten Monat gespeichert.",
    entry_update_op_btn: "Vorgang aktualisieren",
    entry_update_income_btn: "Einnahme aktualisieren",
 
    entry_recent_title: "📋 Letzte Vorgänge des Monats",
    entry_recent_subtitle: "Zeigt die letzten 5 Vorgänge des ausgewählten Monats.",
    entry_recent_delete_selected: "Auswahl löschen",
    entry_recent_th_date: "Datum",
    entry_recent_th_member: "Mitglied",
    entry_recent_th_type: "Art",
    entry_recent_th_category: "Kategorie",
    entry_recent_th_amount: "Betrag (Basis)",
    entry_recent_th_actions: "Aktionen",
    entry_recent_empty: "Noch kein Vorgang.",

    // Einkommenskategorien
    cat_income_salary: "Gehalt",
    cat_income_bonus: "Bonus",
    cat_income_allowance: "Zuschuss",
    cat_income_other: "Sonstige Einnahmen",

    // Ausgaben- / Spar-Kategorien
    cat_expense_courses: "Lebensmittel / Einkäufe",
    cat_expense_hygiene: "Hygiene / Kosmetik",
    cat_expense_clothes: "Kleidung / Schuhe",
    cat_expense_rent: "Miete",
    cat_expense_mortgage: "Hypothek",
    cat_expense_hoa: "Hausgeld / Gemeinschaftskosten",
    cat_expense_water: "Wasser",
    cat_expense_electricity: "Strom",
    cat_expense_gas: "Gas / Heizung",
    cat_expense_home_maintenance: "Arbeiten / Hauswartung",
    cat_expense_car_loan: "Kredit Fahrzeug",
    cat_expense_fuel: "Kraftstoff",
    cat_expense_tolls: "Maut / Parken",
    cat_expense_public_transport: "Öffentlicher Verkehr",
    cat_expense_car_maintenance: "Fahrzeugwartung",
    cat_expense_home_insurance: "Hausrat-/Wohngebäudeversicherung",
    cat_expense_car_insurance: "Kfz-Versicherung",
    cat_expense_health_insurance: "Kranken-/Vorsorgeversicherung",
    cat_expense_taxes: "Steuern",
    cat_expense_bank_fees: "Bankgebühren",
    cat_expense_mobile: "Mobiltelefon",
    cat_expense_internet: "Internet / Box",
    cat_expense_subscriptions: "Abonnements (Netflix etc.)",
    cat_expense_health: "Gesundheit / Arzt / Apotheke",
    cat_expense_daycare: "Kita / Kinderbetreuung",
    cat_expense_school: "Schule / Mensa",
    cat_expense_kids_leisure: "Kinderfreizeit",
    cat_expense_leisure: "Freizeit / Ausgehen",
    cat_expense_restaurants: "Restaurants / Fast-Food",
    cat_expense_holidays: "Urlaub / Reisen",
    cat_expense_gifts: "Geschenke",
    cat_expense_donations: "Spenden / Familienhilfe",
    cat_expense_saving_livretA: "Sparen - Livret A",
    cat_expense_saving_life_insurance: "Sparen - Lebensversicherung",
    cat_expense_saving_other: "Sparen - Sonstiges",
    cat_expense_other: "Sonstige Ausgabe",

    // Analyse – Seite
    analysis_year_cumul_title: "Jahressumme (Jahr des ausgewählten Monats)",

    analysis_month_chart_title: "📊 Monatsdiagramm",
    analysis_show_for_label: "Anzeigen für:",
    analysis_legend_income: "Einnahmen",
    analysis_legend_expense: "Ausgaben",
    analysis_legend_saving: "Sparen",
    analysis_legend_remainder: "Rest",
    analysis_month_chart_dataset: "Betrag",

    analysis_year_ratios_card_title: "📊 Jahresquoten",
    analysis_year_ratios_title: "Jahresquoten",
    analysis_ratio_exp_inc: "Ausgaben / Einnahmen:",
    analysis_ratio_sav_inc: "Sparen / Einnahmen:",
    analysis_ratio_sav_exp: "Sparen / Ausgaben:",
    analysis_ratio_rem_inc: "Rest / Einnahmen:",
    analysis_year_analysis_title: "Jahresanalyse",
    analysis_year_no_data:
      "Die Jahresanalyse erscheint hier, sobald mehrere Monate erfasst sind.",

    // Werkzeuge & Verlauf
    tools_title: "🧰 Werkzeuge & Verlauf",
    tools_tab_params: "Einstellungen & Rechner",
    tools_tab_history: "Verlauf & Löschungen",
    tools_tab_members: "Haushaltsmitglieder",
    tools_help: "Wähle ein Werkzeugmodul für den Haushalt.",

    // Block Haushaltsmitglieder
    members_title_main: "👥 Haushaltsmitglieder",
    members_subtitle: "Haushaltsmitglieder",
    members_name_label: "Name des Mitglieds:",
    members_name_placeholder: "Z. B.: Fidèle, Delphine...",
    members_add_update_btn: "Hinzufügen / aktualisieren",

    // Verlauf & Löschungen
    history_filter_all_categories: "Alle Kategorien",
    history_empty_month: "Keine Operation für diesen Monat.",
    journal_empty_month: "Keine gelöschte Operation für diesen Monat.",
    history_type_income: "Einnahme",
    history_type_expense: "Ausgabe",
    history_type_saving: "Sparen",
    common_edit: "Bearbeiten",
    common_delete: "Löschen",
    common_restore: "Wiederherstellen",

    // Tools & history – Detailverlauf & Löschprotokoll
    history_header_title: "📒 Detailverlauf",
    history_member_label: "Mitglied:",
    history_category_label: "Art:",
    history_month_label: "Monat:",
    history_th_date: "Datum & Uhrzeit",
    history_th_member: "Mitglied",
    history_th_type: "Art",
    history_th_category: "Kategorie",
    history_th_label: "Bezeichnung",
    history_th_amount: "Betrag (Basis)",
    history_th_actions: "Aktionen",
    history_empty_month: "Keine Operation für diesen Monat.",
    history_select_button: "Auswahl",
    history_export_month_btn: "Monat exportieren (CSV)",
    history_export_year_btn: "Jahr exportieren (CSV)",
    history_print_btn: "Drucken",

    journal_header_title: "🗂️ Löschprotokoll",
    journal_member_label: "Mitglied:",
    journal_category_label: "Art:",
    journal_month_label: "Monat:",
    journal_th_deleted_at: "Gelöscht am",
    journal_th_member: "Mitglied",
    journal_th_type: "Art",
    journal_th_category: "Kategorie",
    journal_th_label: "Bezeichnung",
    journal_th_amount: "Betrag (Basis)",
    journal_th_actions: "Aktion",
    journal_empty_month: "Keine gelöschte Operation für diesen Monat.",
    journal_select_button: "Auswahl",

    history_type_income: "Einnahme",
    history_type_expense: "Ausgabe",
    history_type_saving: "Sparen",
    common_edit: "Bearbeiten",
    common_delete: "Löschen",
    common_restore: "Wiederherstellen",

    // Währungseinstellungen
    currency_settings_title: "💱 Währungseinstellungen",
    currency_settings_base_label: "Basiswährung:",
    currency_settings_totals_hint:
      "Summen und Diagramme werden immer in der Basiswährung berechnet. Passe bei Bedarf unten die Wechselkurse an.",
    currency_settings_show_rates: "Kursliste anzeigen",
    currency_settings_table_currency: "Währung",
    currency_settings_table_rate: "Kurs (1 Einheit dieser Währung in Basiswährung)",
    currency_settings_example:
      "Beispiel: Wenn die Basiswährung EUR ist und 1 XAF = 0,00153 € entspricht, gib 0.00153 für XAF ein.",

    // Umrechnungsrechner
    converter_title: "🧮 Währungsrechner",
    converter_amount_label: "Betrag:",
    converter_from_label: "Von:",
    converter_to_label: "Nach:",
    converter_swap_btn: "Tauschen",
    converter_compute_btn: "Umrechnen",
    converter_help:
      "Gib einen Betrag ein, wähle die Währungen und klicke dann auf „Umrechnen“.",

    icon_default: "Standardsymbol"
  }
};

function getAppLanguage() {
  try {
    return localStorage.getItem("appLanguage") || "fr";
  } catch (e) {
    return "fr";
  }
}


// Applique une langue à tous les éléments ayant data-i18n
function applyTranslations(langCode) {
  const dict = I18N_DICTIONARY[langCode] || I18N_DICTIONARY.fr;

  // Textes classiques
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    const text = dict[key];
    if (text !== undefined) {
      el.textContent = text;
    }
  });

  // Placeholders (inputs)
  document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
    const key = el.getAttribute("data-i18n-placeholder");
    const text = dict[key];
    if (text !== undefined && "placeholder" in el) {
      el.placeholder = text;
    }
  });
}

// ===== Langue courante (FR / EN / ES / DE) =====
function getAppLanguage() {
  return localStorage.getItem("appLanguage") || "fr";
}

// Joindre une liste de mots avec "et / and / y / und"
function joinListByLang(labels, lang) {
  if (!labels || !labels.length) return "";
  if (labels.length === 1) return labels[0];

  let sep, lastSep;
  switch (lang) {
    case "en":
      sep = ", ";
      lastSep = " and ";
      break;
    case "es":
      sep = ", ";
      lastSep = " y ";
      break;
    case "de":
      sep = ", ";
      lastSep = " und ";
      break;
    default:
      // fr
      sep = ", ";
      lastSep = " et ";
  }
  if (labels.length === 2) {
    return labels[0] + lastSep + labels[1];
  }
  return labels.slice(0, -1).join(sep) + lastSep + labels[labels.length - 1];
}

// ----- Raccourci de traduction et catégories dynamiques -----

function t(key) {
  const lang = getAppLanguage();
  const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.fr || {};
  if (dict[key] != null) return dict[key];
  if (I18N_DICTIONARY.fr && I18N_DICTIONARY.fr[key] != null) {
    return I18N_DICTIONARY.fr[key];
  }
  return key;
}

// On va construire une table : valeur stockée -> clé de traduction de la catégorie
const CATEGORY_VALUE_TO_KEY = {};

function buildCategoryValueMap() {
  // On se base sur les listes de catégories de la page Saisie
  ["opCategory", "incomeCategory"].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    Array.from(sel.options).forEach(opt => {
      const value = (opt.value || "").trim();
      const key = opt.getAttribute("data-i18n");
      if (value && key) {
        CATEGORY_VALUE_TO_KEY[value] = key;
      }
    });
  });
}

// Utilisée pour afficher la catégorie dans l’historique / journal
function translateCategoryLabel(raw) {
  if (!raw) return "";
  const key = CATEGORY_VALUE_TO_KEY[raw.trim()];
  if (!key) return raw;
  const lang = getAppLanguage();
  const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.fr || {};
  if (dict[key] != null) return dict[key];
  if (I18N_DICTIONARY.fr && I18N_DICTIONARY.fr[key] != null) {
    return I18N_DICTIONARY.fr[key];
  }
  return raw;
}

// Libellé d'opération : si le libellé est identique à la catégorie,
// on réutilise la traduction de la catégorie. Sinon, on garde le texte saisi.
function translateOperationLabel(label, category) {
  if (!label) return "";
  const trimmed = label.trim();
  const cat = (category || "").trim();

  if (cat && trimmed === cat) {
    // ex : catégorie = "Courses", label = "Courses"
    return translateCategoryLabel(cat);
  }

  // Libellé personnalisé : on ne le modifie pas
  return trimmed;
}

// Initialise le système de langue (sélecteurs + rafraîchissement UI)
function initLanguageSystem() {
  const saved = getAppLanguage();
  const selects = Array.from(
    document.querySelectorAll("#languageSelect, #languageSelectInline")
  );

  function applyLangEverywhere(lang) {
  try {
    localStorage.setItem("appLanguage", lang);
  } catch (e) {
    console.warn("Impossible d’enregistrer la langue", e);
  }

  if (typeof state !== "undefined") {
    state.language = lang;
  }

  // Met à jour la valeur des <select> de langue
  selects.forEach(sel => {
    if (sel) sel.value = lang;
  });

  // 1) Traduire tout ce qui a data-i18n
  applyTranslations(lang);
  
    buildCategoryValueMap();


  // 2) Mettre à jour le titre de la page courante ("Accueil", "Saisie", etc.)
  const currentPageKey = document.body.getAttribute("data-page") || "accueil";
  if (typeof setPageTitle === "function") {
    const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.fr;
    const frDict = I18N_DICTIONARY.fr;

    let key;
    switch (currentPageKey) {
      case "accueil":
        key = "page_home";
        break;
      case "saisie":
        key = "page_entry";
        break;
      case "analyse":
        key = "page_analysis";
        break;
      case "outils":
        key = "page_tools";
        break;
      case "historique":
        key = "page_history";
        break;
      default:
        key = "page_home";
        break;
    }

    const title =
      (dict && dict[key]) ||
      (frDict && frDict[key]) ||
      "Accueil";

    setPageTitle(title);
  }

  // 3) Mettre à jour le libellé du bouton Read-only
  const readOnlyBtn = document.getElementById("readOnlyBtn");
  if (readOnlyBtn) {
    const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.fr;
    const frDict = I18N_DICTIONARY.fr;
    const key = state.readOnly ? "btn_readonly_on" : "btn_readonly_off";

    const txt =
      (dict && dict[key]) ||
      (frDict && frDict[key]) ||
      readOnlyBtn.textContent;

    readOnlyBtn.textContent = txt;
    readOnlyBtn.classList.toggle("readonly-on", state.readOnly);
    document.body.classList.toggle("readonly-mode", state.readOnly);
  }

  // 4) Recalculer KPI, graphiques, textes dynamiques
  if (typeof refreshAll === "function") {
    refreshAll();
  }
}

  // 🔁 écouteurs sur les listes de langues
    selects.forEach(sel => {
    if (!sel) return;
    sel.value = saved;
    sel.addEventListener("change", () => {
      const lang = sel.value || "fr";
      // ↪ On applique la langue partout, sans recharger la page
      applyLangEverywhere(lang);
    });
  });

  // ✅ appliqué une fois au chargement
  applyLangEverywhere(saved);
}



document.addEventListener("DOMContentLoaded", initLanguageSystem);

// ====================
// NOUVELLE VERSION MULTILINGUE DE renderSummary
// ====================
function renderSummary() {
  const lang = getAppLanguage();
  const { period, year } = getCurrentPeriod();
  const memberFilter = document.getElementById("summaryMemberFilter").value || "__all__";
  const totals = computeTotals(period, memberFilter);
  const yearTotals = computeYearTotals(year, memberFilter);

  // Libellé du mois pour les 4 KPI (ex : "novembre 2025")
  const periodLabel = formatPeriodLabel(period);

  const expPeriodEl = document.getElementById("kpiExpensePeriod");
  const incPeriodEl = document.getElementById("kpiIncomePeriod");
  const balPeriodEl = document.getElementById("kpiBalancePeriod");
  const savPeriodEl = document.getElementById("kpiSavingPeriod");

  if (expPeriodEl) expPeriodEl.textContent = periodLabel;
  if (incPeriodEl) incPeriodEl.textContent = periodLabel;
  if (balPeriodEl) balPeriodEl.textContent = periodLabel;
  if (savPeriodEl) savPeriodEl.textContent = periodLabel;

  // ----- Sous-texte : dernière dépense du mois -----
  const expenseSubtitleEl = document.getElementById("kpiExpenseSubtitle");
  if (expenseSubtitleEl) {
    const lastExpense = getLastOperationForPeriod(period, "expense");
    if (lastExpense) {
      const amountBase = formatBase(
        convertToBase(lastExpense.amount, lastExpense.currency)
      );

      const rawLabel = (lastExpense.label || "").trim();
      const labelOrCat = rawLabel || lastExpense.category || (
        lang === "en" ? "Expense" :
        lang === "es" ? "Gasto" :
        lang === "de" ? "Ausgabe" :
        "Dépense"
      );

      let text;
      if (lang === "en") {
        text = `Last expense — ${labelOrCat}: ${amountBase} ${state.baseCurrency}`;
      } else if (lang === "es") {
        text = `Último gasto — ${labelOrCat}: ${amountBase} ${state.baseCurrency}`;
      } else if (lang === "de") {
        text = `Letzte Ausgabe — ${labelOrCat}: ${amountBase} ${state.baseCurrency}`;
      } else {
        text = `Dernière dépense — ${labelOrCat} : ${amountBase} ${state.baseCurrency}`;
      }
      expenseSubtitleEl.textContent = text;
    } else {
      let text;
      if (lang === "en") {
        text = "Last expense: none yet.";
      } else if (lang === "es") {
        text = "Último gasto: ninguno por ahora.";
      } else if (lang === "de") {
        text = "Letzte Ausgabe: noch keine.";
      } else {
        text = "Dernière dépense : aucune pour l’instant.";
      }
      expenseSubtitleEl.textContent = text;
    }
  }

  // ----- Sous-texte Revenus : en fonction des catégories présentes -----
  const incomeSubtitleEl = document.getElementById("kpiIncomeSubtitle");
  if (incomeSubtitleEl) {
    const incomeCats = getIncomeCategories(period, memberFilter);

    if (!incomeCats.length) {
      let text;
      if (lang === "en") {
        text = "No income recorded for this month.";
      } else if (lang === "es") {
        text = "Ningún ingreso registrado para este mes.";
      } else if (lang === "de") {
        text = "Kein Einkommen für diesen Monat erfasst.";
      } else {
        text = "Aucun revenu saisi pour ce mois.";
      }
      incomeSubtitleEl.textContent = text;
    } else {
      const labels = incomeCats.map(c => c.toLowerCase());
      const listText = joinListByLang(labels, lang);

      let prefix;
      if (lang === "en") {
        prefix = labels.length === 1 ? "Included income: " : "Included incomes: ";
      } else if (lang === "es") {
        prefix = labels.length === 1 ? "Ingreso incluido: " : "Ingresos incluidos: ";
      } else if (lang === "de") {
        prefix = labels.length === 1 ? "Enthaltenes Einkommen: " : "Enthaltene Einkommen: ";
      } else {
        prefix = labels.length === 1 ? "Revenu inclus : " : "Revenus inclus : ";
      }
      incomeSubtitleEl.textContent = prefix + listText + ".";
    }
  }

  // ----- Sous-texte Épargne : objectif atteint ou non -----
  const savingSubtitleEl = document.getElementById("kpiSavingSubtitle");
  if (savingSubtitleEl) {
    let text;
    if ((totals.totalSaving || 0) > 0) {
      if (lang === "en") {
        text = "Monthly saving goal reached.";
      } else if (lang === "es") {
        text = "Objetivo de ahorro mensual alcanzado.";
      } else if (lang === "de") {
        text = "Monatliches Sparziel erreicht.";
      } else {
        text = "Objectif d’épargne mensuelle.";
      }
    } else {
      if (lang === "en") {
        text = "Monthly saving goal not reached (no saving recorded).";
      } else if (lang === "es") {
        text = "Objetivo de ahorro mensual no alcanzado (ningún ahorro registrado).";
      } else if (lang === "de") {
        text = "Monatliches Sparziel nicht atteint (kein Sparbetrag erfasst).";
      } else {
        text = "Objectif d’épargne mensuelle non atteint (aucune épargne saisie).";
      }
    }
    savingSubtitleEl.textContent = text;
  }

  // ----- Valeurs numériques -----
  document.getElementById("monthIncome").textContent = formatBase(totals.totalIncome);
  document.getElementById("monthExpense").textContent = formatBase(totals.totalExpense);
  document.getElementById("monthSaving").textContent = formatBase(totals.totalSaving);
  document.getElementById("monthRemainder").textContent = formatBase(totals.remainder);
  document.getElementById("monthAfterSaving").textContent = formatBase(totals.afterSaving);
  document.getElementById("yearSavingCum").textContent = formatBase(yearTotals.saving);

// ----- KPI principaux (4 grandes cartes en haut) -----
  const symbol = getCurrencySymbol(state.baseCurrency || "EUR");

  const kpiIncomeEl   = document.getElementById("kpiMonthIncome");
  const kpiExpenseEl  = document.getElementById("kpiMonthExpense");
  const kpiSavingEl   = document.getElementById("kpiMonthSaving");
  const kpiBalanceEl  = document.getElementById("kpiMonthRemainder"); // solde dispo = après épargne

  if (kpiIncomeEl) {
    kpiIncomeEl.textContent = `${formatBase(totals.totalIncome)} ${symbol}`;
  }
  if (kpiExpenseEl) {
    kpiExpenseEl.textContent = `${formatBase(totals.totalExpense)} ${symbol}`;
  }
  if (kpiSavingEl) {
    kpiSavingEl.textContent = `${formatBase(totals.totalSaving)} ${symbol}`;
  }
  if (kpiBalanceEl) {
    kpiBalanceEl.textContent = `${formatBase(totals.afterSaving)} ${symbol}`;
  }
  
  // Ratios
  const inc = totals.totalIncome || 0;
  const exp = totals.totalExpense || 0;
  const sav = totals.totalSaving || 0;
  const totalCharge = exp + sav;

  const rEI = inc > 0 ? (totalCharge / inc) * 100 : 0;
  const rSI = inc > 0 ? (sav / inc) * 100 : 0;
  const rSE = totalCharge > 0 ? (sav / totalCharge) * 100 : 0;
  const rRI = inc > 0 ? (totals.afterSaving / inc) * 100 : 0;

  document.getElementById("ratioExpInc").textContent = inc > 0 ? rEI.toFixed(1) + " %" : "–";
  document.getElementById("ratioSavInc").textContent = inc > 0 ? rSI.toFixed(1) + " %" : "–";
  document.getElementById("ratioSavExp").textContent = totalCharge > 0 ? rSE.toFixed(1) + " %" : "–";
  document.getElementById("ratioRemInc").textContent = inc > 0 ? rRI.toFixed(1) + " %" : "–";

  // Analyse textuelle (comparaison avec le mois précédent + alerte)
  const comparisonText = buildMonthlyComparisonAnalysis(period, memberFilter);
  generateMonthlyAdvice(period, inc, exp, sav, comparisonText);
}

// ====================
// NOUVELLE VERSION MULTILINGUE DE buildMonthlyComparisonAnalysis
// ====================
function buildMonthlyComparisonAnalysis(period, memberFilter) {
  try {
    const lang = getAppLanguage();
    if (!period) return "";
    const parts = period.split("-");
    if (parts.length !== 2) return "";
    let year = parseInt(parts[0], 10);
    let month = parseInt(parts[1], 10);
    if (isNaN(year) || isNaN(month)) return "";

    // Mois précédent
    if (month === 1) {
      month = 12;
      year -= 1;
    } else {
      month -= 1;
    }
    const prevPeriod = `${year}-${String(month).padStart(2, "0")}`;
    const prevLabel  = formatPeriodLabel(prevPeriod) ||
      (lang === "en" ? "the previous month" :
       lang === "es" ? "el mes anterior" :
       lang === "de" ? "der Vormonat" :
       "le mois précédent");

    const isAll = !memberFilter || memberFilter === "__all__";

    const currentOps = (state.operations || []).filter(op =>
      !op.deleted &&
      op.period === period &&
      op.type === "expense" &&
      (isAll || op.member === memberFilter)
    );

    const prevOps = (state.operations || []).filter(op =>
      !op.deleted &&
      op.period === prevPeriod &&
      op.type === "expense" &&
      (isAll || op.member === memberFilter)
    );

    if (!prevOps.length && !currentOps.length) {
      return "";
    }

    const sumBase = arr => arr.reduce((acc, op) => {
      return acc + convertToBase(op.amount, op.currency);
    }, 0);

    const totalCurrent = sumBase(currentOps);
    const totalPrev    = sumBase(prevOps);

    if (totalPrev <= 0 && totalCurrent <= 0) {
      return "";
    }

    const diffAmount      = totalCurrent - totalPrev;
    const absDiffGlobal   = Math.abs(diffAmount);
    const diffRate        = totalPrev > 0 ? diffAmount / totalPrev : 0;
    const absRate         = Math.abs(diffRate);
    const seuilStable     = 0.03;

    let globalPart = "";
    if (absRate < seuilStable) {
      if (lang === "en") {
        globalPart =
          `Your expenses are overall stable compared with ${prevLabel} (change below 3%).`;
      } else if (lang === "es") {
        globalPart =
          `Sus gastos son globalmente estables en comparación con ${prevLabel} (variación inferior al 3 %).`;
      } else if (lang === "de") {
        globalPart =
          `Ihre Ausgaben sind insgesamt stabil im Vergleich zu ${prevLabel} (Änderung unter 3 %).`;
      } else {
        globalPart =
          `Vos dépenses sont globalement stables par rapport à ${prevLabel} (variation inférieure à 3 %).`;
      }
    } else if (diffAmount > 0) {
      const part = `${formatBaseWithSymbol(diffAmount)} (${(diffRate * 100).toFixed(1)} %)`;
      if (lang === "en") {
        globalPart = `Your expenses increased by ${part} compared with ${prevLabel}.`;
      } else if (lang === "es") {
        globalPart = `Sus gastos han aumentado en ${part} en comparación con ${prevLabel}.`;
      } else if (lang === "de") {
        globalPart = `Ihre Ausgaben sind um ${part} gestiegen im Vergleich zu ${prevLabel}.`;
      } else {
        globalPart = `Vos dépenses ont augmenté de ${part} par rapport à ${prevLabel}.`;
      }
    } else {
      const part = `${formatBaseWithSymbol(absDiffGlobal)} (${(diffRate * 100).toFixed(1)} %)`;
      if (lang === "en") {
        globalPart = `Your expenses decreased by ${part} compared with ${prevLabel}.`;
      } else if (lang === "es") {
        globalPart = `Sus gastos han disminuido en ${part} en comparación con ${prevLabel}.`;
      } else if (lang === "de") {
        globalPart = `Ihre Ausgaben sind um ${part} gesunken im Vergleich zu ${prevLabel}.`;
      } else {
        globalPart = `Vos dépenses ont diminué de ${part} par rapport à ${prevLabel}.`;
      }
    }

    // --- Analyse par poste pour trouver la cause principale ---
    const mapCurrent = {};
    const mapPrev    = {};

    const register = (map, op) => {
      const label = (op.label || "").trim();
      const key   = label || op.category || "Autre";
      const val   = convertToBase(op.amount, op.currency);
      map[key] = (map[key] || 0) + val;
    };

    currentOps.forEach(op => register(mapCurrent, op));
    prevOps.forEach(op => register(mapPrev, op));

    const keys = new Set([...Object.keys(mapCurrent), ...Object.keys(mapPrev)]);
    let mainKey   = null;
    let mainDelta = 0;

    keys.forEach(k => {
      const cur = mapCurrent[k] || 0;
      const prev = mapPrev[k] || 0;
      const delta = cur - prev;
      if (Math.abs(delta) > Math.abs(mainDelta)) {
        mainDelta = delta;
        mainKey   = k;
      }
    });

    let causePart = "";
    if (mainKey !== null && mainDelta !== 0) {
      const isAllMembers = isAll;
      const memberName = isAllMembers
        ? (lang === "en" ? "the household" :
           lang === "es" ? "el hogar" :
           lang === "de" ? "der Haushalt" :
           "le foyer")
        : memberFilter;

      const absMain = Math.abs(mainDelta);
      const labelOrCat = mainKey;

      if (mainDelta > 0) {
        const part = `+${formatBaseWithSymbol(absMain)}`;
        if (lang === "en") {
          causePart =
            ` Mainly due to ${labelOrCat}` +
            (isAllMembers ? ` — ${memberName}` : "") +
            `: ${part} compared with ${prevLabel}.`;
        } else if (lang === "es") {
          causePart =
            ` Principalmente ligado a ${labelOrCat}` +
            (isAllMembers ? ` — ${memberName}` : "") +
            `: ${part} en comparación con ${prevLabel}.`;
        } else if (lang === "de") {
          causePart =
            ` Hauptsächlich bedingt durch ${labelOrCat}` +
            (isAllMembers ? ` — ${memberName}` : "") +
            `: ${part} im Vergleich zu ${prevLabel}.`;
        } else {
          causePart =
            ` Principalement lié à ${labelOrCat}` +
            (isAllMembers ? ` — ${memberName}` : "") +
            ` : ${part} par rapport à ${prevLabel}.`;
        }
      } else {
        const part = `-${formatBaseWithSymbol(absMain)}`;
        if (lang === "en") {
          causePart =
            ` Mainly due to ${labelOrCat}` +
            (isAllMembers ? ` — ${memberName}` : "") +
            `: ${part} compared with ${prevLabel}.`;
        } else if (lang === "es") {
          causePart =
            ` Principalmente ligado a ${labelOrCat}` +
            (isAllMembers ? ` — ${memberName}` : "") +
            `: ${part} en comparación con ${prevLabel}.`;
        } else if (lang === "de") {
          causePart =
            ` Hauptsächlich bedingt durch ${labelOrCat}` +
            (isAllMembers ? ` — ${memberName}` : "") +
            `: ${part} im Vergleich zu ${prevLabel}.`;
        } else {
          causePart =
            ` Principalement lié à ${labelOrCat}` +
            (isAllMembers ? ` — ${memberName}` : "") +
            ` : ${part} par rapport à ${prevLabel}.`;
        }
      }
    }

    return globalPart + (causePart ? " " + causePart : "");
  } catch (e) {
    console.error("Erreur dans buildMonthlyComparisonAnalysis:", e);
    return "";
  }
}

// ====================
// NOUVELLE VERSION MULTILINGUE DE generateMonthlyAdvice
// ====================
function generateMonthlyAdvice(period, income, expense, saving, comparisonText) {
  const lang = getAppLanguage();
  const mainAdvice = document.getElementById("summaryAdvice");
  const homeAdvice = document.getElementById("summaryAdviceHome");
  const targets = [mainAdvice, homeAdvice].filter(Boolean);
  if (!targets.length) return;

  const inc = Number(income) || 0;
  const exp = Number(expense) || 0;
  const sav = Number(saving) || 0;

  const used = exp + sav;

  let icon = "";
  let cssClass = "";
  let alertText = "";

  if (inc <= 0) {
    icon = "ℹ️";
    if (lang === "en") {
      alertText = "No income has been entered for this month.";
    } else if (lang === "es") {
      alertText = "Ningún ingreso ha sido registrado para este mes.";
    } else if (lang === "de") {
      alertText = "Für diesen Monat wurde kein Einkommen erfasst.";
    } else {
      alertText = "Aucun revenu saisi ce mois-ci.";
    }
    cssClass = "";
  } else {
    const expenseRatio = (exp / inc) * 100;
    const savingRatio  = (sav / inc) * 100;
    const usedRatio    = (used / inc) * 100;

    if (usedRatio < 50) {
      icon = "🟢";
      cssClass = "budget-ok";
      if (lang === "en") {
        alertText =
          `Spending + saving at ${usedRatio.toFixed(1)} % of income ` +
          `(spending ${expenseRatio.toFixed(1)} %, saving ${savingRatio.toFixed(1)} %). ` +
          `Comfortable situation.`;
      } else if (lang === "es") {
        alertText =
          `Gastos + ahorro al ${usedRatio.toFixed(1)} % de los ingresos ` +
          `(gastos ${expenseRatio.toFixed(1)} %, ahorro ${savingRatio.toFixed(1)} %). ` +
          `Situación confortable.`;
      } else if (lang === "de") {
        alertText =
          `Ausgaben + Sparen bei ${usedRatio.toFixed(1)} % des Einkommens ` +
          `(Ausgaben ${expenseRatio.toFixed(1)} %, Sparen ${savingRatio.toFixed(1)} %). ` +
          `Komfortable Situation.`;
      } else {
        alertText =
          `Dépenses + épargne à ${usedRatio.toFixed(1)} % des revenus ` +
          `(dépenses ${expenseRatio.toFixed(1)} %, épargne ${savingRatio.toFixed(1)} %). ` +
          `Situation confortable.`;
      }
    } else if (usedRatio < 80) {
      icon = "🟠";
      cssClass = "budget-warning";
      if (lang === "en") {
        alertText =
          `Spending + saving at ${usedRatio.toFixed(1)} % of income ` +
          `(spending ${expenseRatio.toFixed(1)} %, saving ${savingRatio.toFixed(1)} %). ` +
          `Monitor your budget carefully.`;
      } else if (lang === "es") {
        alertText =
          `Gastos + ahorro al ${usedRatio.toFixed(1)} % de los ingresos ` +
          `(gastos ${expenseRatio.toFixed(1)} %, ahorro ${savingRatio.toFixed(1)} %). ` +
          `Vigile su presupuesto.`;
      } else if (lang === "de") {
        alertText =
          `Ausgaben + Sparen bei ${usedRatio.toFixed(1)} % des Einkommens ` +
          `(Ausgaben ${expenseRatio.toFixed(1)} %, Sparen ${savingRatio.toFixed(1)} %). ` +
          `Behalten Sie Ihr Budget im Auge.`;
      } else {
        alertText =
          `Dépenses + épargne à ${usedRatio.toFixed(1)} % des revenus ` +
          `(dépenses ${expenseRatio.toFixed(1)} %, épargne ${savingRatio.toFixed(1)} %). ` +
          `Surveillez votre budget.`;
      }
    } else if (usedRatio < 100) {
      icon = "🟠";
      cssClass = "budget-warning";
      if (lang === "en") {
        alertText =
          `Spending + saving close to income ` +
          `(${usedRatio.toFixed(1)} %: spending ${expenseRatio.toFixed(1)} %, ` +
          `saving ${savingRatio.toFixed(1)} %). Budget under pressure.`;
      } else if (lang === "es") {
        alertText =
          `Gastos + ahorro cercanos a los ingresos ` +
          `(${usedRatio.toFixed(1)} %: gastos ${expenseRatio.toFixed(1)} %, ` +
          `ahorro ${savingRatio.toFixed(1)} %). Presupuesto bajo presión.`;
      } else if (lang === "de") {
        alertText =
          `Ausgaben + Sparen nahe am Einkommen ` +
          `(${usedRatio.toFixed(1)} %: Ausgaben ${expenseRatio.toFixed(1)} %, ` +
          `Sparen ${savingRatio.toFixed(1)} %). Budget unter Druck.`;
      } else {
        alertText =
          `Dépenses + épargne proches des revenus ` +
          `(${usedRatio.toFixed(1)} % : dépenses ${expenseRatio.toFixed(1)} %, ` +
          `épargne ${savingRatio.toFixed(1)} %). Budget sous tension.`;
      }
    } else {
      icon = "🔴";
      cssClass = "budget-danger";
      if (lang === "en") {
        alertText =
          `Spending + saving higher than income ` +
          `(${usedRatio.toFixed(1)} %: spending ${expenseRatio.toFixed(1)} %, ` +
          `saving ${savingRatio.toFixed(1)} %). Budget in the red.`;
      } else if (lang === "es") {
        alertText =
          `Gastos + ahorro superiores a los ingresos ` +
          `(${usedRatio.toFixed(1)} %: gastos ${expenseRatio.toFixed(1)} %, ` +
          `ahorro ${savingRatio.toFixed(1)} %). Presupuesto en números rojos.`;
      } else if (lang === "de") {
        alertText =
          `Ausgaben + Sparen höher als das Einkommen ` +
          `(${usedRatio.toFixed(1)} %: Ausgaben ${expenseRatio.toFixed(1)} %, ` +
          `Sparen ${savingRatio.toFixed(1)} %). Budget im roten Bereich.`;
      } else {
        alertText =
          `Dépenses + épargne supérieures aux revenus ` +
          `(${usedRatio.toFixed(1)} % : dépenses ${expenseRatio.toFixed(1)} %, ` +
          `épargne ${savingRatio.toFixed(1)} %). Budget dans le rouge.`;
      }
    }
  }

  const compText = (comparisonText && comparisonText.trim())
    ? comparisonText.trim()
    : "";
  const compIcon = compText ? "📊" : "";

  targets.forEach(el => {
    el.innerHTML = `
      <div class="analysis-content">
        <div class="analysis-half analysis-top ${cssClass}">
          <span class="analysis-icon">${icon}</span>
          <span class="analysis-text">${alertText}</span>
        </div>
        ${compText ? `
        <div class="analysis-separator"></div>
        <div class="analysis-half analysis-bottom">
          <span class="analysis-icon">${compIcon}</span>
          <span class="analysis-text">${compText}</span>
        </div>` : ""}
      </div>
    `;
  });
}

// ====================
// NOUVELLE VERSION MULTILINGUE DE updateSaisieBudgetBanner
// ====================
function updateSaisieBudgetBanner() {
  const lang = getAppLanguage();
  const banner = document.getElementById("saisieBudgetBanner");
  const textEl = document.getElementById("saisieBudgetText");
  if (!banner || !textEl) return;

  const { period } = getCurrentPeriod();
  const memberSelect = document.getElementById("topMemberFilter");
  const memberFilter = memberSelect ? (memberSelect.value || "__all__") : "__all__";

  const ops = state.operations
    .filter(op => !op.deleted && op.period === period)
    .filter(op => memberFilter === "__all__" || op.member === memberFilter);

  let income = 0;
  let expense = 0;

  ops.forEach(op => {
    const baseAmount = convertToBase(op.amount, op.currency);
    if (op.type === "income") {
      income += baseAmount;
    } else if (op.type === "expense" || op.type === "saving") {
      expense += baseAmount;
    }
  });

  // Réinitialiser
  banner.style.display = "none";
  banner.classList.remove("budget-warning", "budget-danger");

  if (!income || income <= 0) {
    // Pas de revenu → pas d’alerte
    return;
  }

  const ratio = (expense / income) * 100;
  const cibleTexte = (memberFilter === "__all__")
    ? (lang === "en" ? "the household" :
       lang === "es" ? "el hogar" :
       lang === "de" ? "den Haushalt" :
       "le foyer")
    : memberFilter;

  // Moins de 50 % → pas d’alerte sur Saisie
  if (ratio < 50) {
    return;
  }

  let message;
  if (ratio < 90) {
    banner.classList.add("budget-warning");
    if (lang === "en") {
      message = `⚠ You have already used ${ratio.toFixed(1)} % of your monthly budget for ${cibleTexte}.`;
    } else if (lang === "es") {
      message = `⚠ Ya ha utilizado el ${ratio.toFixed(1)} % de su presupuesto mensual para ${cibleTexte}.`;
    } else if (lang === "de") {
      message = `⚠ Sie haben bereits ${ratio.toFixed(1)} % Ihres Monatsbudgets für ${cibleTexte} verwendet.`;
    } else {
      message = `⚠ Vous avez déjà utilisé ${ratio.toFixed(1)} % de votre budget du mois pour ${cibleTexte}.`;
    }
  } else {
    banner.classList.add("budget-danger");
    if (lang === "en") {
      message = `🚨 You have consumed ${ratio.toFixed(1)} % of your monthly budget for ${cibleTexte}.`;
    } else if (lang === "es") {
      message = `🚨 Ha consumido el ${ratio.toFixed(1)} % de su presupuesto mensual para ${cibleTexte}.`;
    } else if (lang === "de") {
      message = `🚨 Sie haben ${ratio.toFixed(1)} % Ihres Monatsbudgets für ${cibleTexte} verbraucht.`;
    } else {
      message = `🚨 Vous avez consommé ${ratio.toFixed(1)} % de votre budget du mois pour ${cibleTexte}.`;
    }
  }

  textEl.textContent = message;
  banner.style.display = "block";
}

// =======================
//  Calculatrice simple
// =======================
document.addEventListener("DOMContentLoaded", () => {
  const aInput     = document.getElementById("simpleCalcA");
  const bInput     = document.getElementById("simpleCalcB");
  const opSelect   = document.getElementById("simpleCalcOperator");
  const resultElt  = document.getElementById("simpleCalcResult");
  const btnCompute = document.getElementById("simpleCalcComputeBtn");
  const btnClear   = document.getElementById("simpleCalcClearBtn");

  // Si la carte n'est pas présente (ancienne version), on sort proprement
  if (!aInput || !bInput || !opSelect || !resultElt || !btnCompute || !btnClear) {
    return;
  }

  function parseValue(raw) {
    if (!raw) return NaN;
    // accepte virgule ou point
    const normalized = String(raw).replace(",", ".");
    return parseFloat(normalized);
  }

  function formatResult(value) {
    if (!isFinite(value)) return "Erreur";
    // 2 décimales max, sans traîner des zéros inutiles
    return Number(value.toFixed(2)).toString();
  }

  btnCompute.addEventListener("click", (e) => {
    e.preventDefault();
    const a  = parseValue(aInput.value);
    const b  = parseValue(bInput.value);
    const op = opSelect.value;

    if (isNaN(a) || isNaN(b)) {
      resultElt.textContent = "Entrée invalide";
      return;
    }

    let result;
    switch (op) {
      case "+":
        result = a + b;
        break;
      case "-":
        result = a - b;
        break;
      case "*":
        result = a * b;
        break;
      case "/":
        if (b === 0) {
          resultElt.textContent = "Division par 0";
          return;
        }
        result = a / b;
        break;
      default:
        resultElt.textContent = "Opération ?";
        return;
    }

    resultElt.textContent = formatResult(result);
  });

  btnClear.addEventListener("click", (e) => {
    e.preventDefault();
    aInput.value = "";
    bInput.value = "";
    resultElt.textContent = "–";
  });
});

