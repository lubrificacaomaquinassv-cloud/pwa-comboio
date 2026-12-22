const STORAGE_KEY = "comboio-fuel-records";
const RECEIPTS_STORAGE_KEY = "comboio-fuel-receipts";
const DEVOLUCAO_STORAGE_KEY = "comboio-devolucoes";
const PENDING_SYNC_STORAGE_KEY = "comboio-pending-sync-events";
const ORDER_SEQ_KEY = "comboio-order-seq";
const AUTH_STORAGE_KEY = "comboio-auth-session";
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;

const POST_FUEL_OPTIONS = [
  "GASOLINA COMUM",
  "ETANOL COMUM",
  "DIESEL S-10",
  "DIESEL S-500 ADITIVADO",
  "DIESEL S-500 COMUM",
];
const RECEIPT_FUEL_OPTIONS = [...POST_FUEL_OPTIONS];
const TRANSFER_FUEL_DB = "DIESEL S-500 ADITIVADO";
const POSTO_MODE_ABAST = "abastecimento";
const POSTO_MODE_TRANSF = "transferencia";
const COMBOIO_MODE_RECEB = "recebimento";
const COMBOIO_MODE_DEVOL = "devolucao";

const API_BASE_URL = (window.APP_API_BASE_URL || "").replace(/\/$/, "");
const SUPABASE_URL = (window.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "";

// ============ DOM ELEMENTS ============
const form = document.getElementById("fuel-form");
const receiptForm = document.getElementById("receipt-form");
const devolucaoForm = document.getElementById("devolucao-form");
const workspacePosto = document.getElementById("workspace-posto");
const workspaceComboio = document.getElementById("workspace-comboio");
const trailingConfig = document.getElementById("trailing-config");
const trailingInforme = document.getElementById("trailing-informe");
const gateScreen = document.getElementById("gate-screen");
const appScreen = document.getElementById("app-screen");
const loginScreen = document.getElementById("login-screen");
const gatePostoButton = document.getElementById("gate-posto");
const gateComboioButton = document.getElementById("gate-comboio");
const changeAreaButton = document.getElementById("change-area");
const areaLabel = document.getElementById("area-label");
const appWorkflowHeading = document.getElementById("app-workflow-heading");
const appWorkflowSub = document.getElementById("app-workflow-sub");
const DOCUMENT_TITLE_DEFAULT = "CONTROLE DE ABASTECIMENTO DE FROTA";
const fuelDateTimeInput = document.getElementById("fuelDateTime");
const receiptDateTimeInput = document.getElementById("receiptDateTime");
const devolucaoDateTimeInput = document.getElementById("devolucaoDateTime");
const recentPostoList = document.getElementById("recent-posto-list");
const recentComboioList = document.getElementById("recent-comboio-list");
const nextOrderPreview = document.getElementById("next-order-preview");
const connectionStatus = document.getElementById("connection-status");
const dbSyncStatus = document.getElementById("db-sync-status");
const fuelTypeSelect = document.getElementById("fuelType");
const receiptFuelTypeSelect = document.getElementById("receiptFuelType");
const fuelSettingsForm = document.getElementById("fuel-settings-form");
const newFuelOptionInput = document.getElementById("new-fuel-option");
const fuelOptionsList = document.getElementById("fuel-options-list");
const lubeObservationWrap = document.getElementById("lube-observation-wrap");
const lubeObservationInput = document.getElementById("lubeObservation");
const postoModeAbastBtn = document.getElementById("posto-mode-abast");
const postoModeTransfBtn = document.getElementById("posto-mode-transf");
const postoModeHint = document.getElementById("posto-mode-hint");
const postoAbastFrota = document.getElementById("posto-abast-frota");
const postoAbastCampo = document.getElementById("posto-abast-campo");
const postoTransferFields = document.getElementById("posto-transfer-fields");
const vehicleInput = document.getElementById("vehicle");
const fuelSubmitBtn = document.getElementById("fuel-submit-btn");
const transferRemInput = document.getElementById("transferRem");
const transferOperatorInput = document.getElementById("transferOperator");
const transferAposAbastInput = document.getElementById("transferAposAbast");
const transferObsInput = document.getElementById("transferObs");
const frotaSuggestionsList = document.getElementById("frota-suggestions");
const comboioModeRecebBtn = document.getElementById("comboio-mode-receb");
const comboioModeDevolBtn = document.getElementById("comboio-mode-devol");
const receiptSection = document.getElementById("comboio-section");
const devolucaoSection = document.getElementById("devolucao-section");
const devolucaoLitersInput = document.getElementById("devolucaoLiters");
const devolucaoOperatorInput = document.getElementById("devolucaoOperator");
const devolucaoObsInput = document.getElementById("devolucaoObs");
const devolucaoSubmitBtn = document.getElementById("devolucao-submit-btn");
const loginForm = document.getElementById("login-form");
const loginMatriculaInput = document.getElementById("login-matricula");
const loginSenhaInput = document.getElementById("login-senha");
const loginError = document.getElementById("login-error");
const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("btn-logout");
const FROTA_DATALIST_STATIC = ["GALAO", "DRONE", "TRANSFERENCIA"];

let postoLaunchMode = POSTO_MODE_ABAST;
let comboioLaunchMode = COMBOIO_MODE_RECEB;
let currentUser = null;

// ============ SUPABASE HELPERS ============
async function supabaseGet(pathQuery) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${pathQuery}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}
async function supabaseSingle(pathQuery) {
  const data = await supabaseGet(pathQuery + "&limit=1");
  return data[0] || null;
}
function supabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}
function syncPostUrl() {
  if (!API_BASE_URL) return "";
  if (API_BASE_URL.indexOf("script.google.com") !== -1) return API_BASE_URL;
  return `${API_BASE_URL}/lancamentos`;
}

// ============ ORDER SEQUENCE SYNC ============
async function syncOrderSequenceFromServer() {
  if (!supabaseConfigured() || !navigator.onLine) return;
  try {
    const rows = await supabaseGet(
      "comboio_v2?select=order_number&order_number=not.is.null&order=order_number.desc&limit=1"
    );
    if (rows[0]?.order_number) {
      const match = String(rows[0].order_number).match(/COM-(\d+)/);
      if (match) {
        const lastNum = parseInt(match[1], 10);
        const currentLocal = Number(localStorage.getItem(ORDER_SEQ_KEY) || "0");
        if (lastNum > currentLocal) {
          localStorage.setItem(ORDER_SEQ_KEY, String(lastNum));
          console.log(`[OrderSeq] Sincronizado do banco: ${lastNum} (era ${currentLocal})`);
        }
      }
    }
  } catch (err) {
    console.warn("[OrderSeq] Falha ao sincronizar do servidor:", err);
  }
}

// ============ UTILS ============
function attachTrailingBlocks(mode) {
  if (mode === "posto") {
    workspacePosto.appendChild(trailingConfig);
    workspacePosto.appendChild(trailingInforme);
  } else {
    workspacePosto.appendChild(trailingConfig);
    workspaceComboio.appendChild(trailingInforme);
  }
}
function showGate() {
  document.title = DOCUMENT_TITLE_DEFAULT;
  gateScreen.classList.remove("hidden");
  appScreen.classList.add("hidden");
  window.scrollTo(0, 0);
}
function enterWorkspace(mode) {
  gateScreen.classList.add("hidden");
  appScreen.classList.remove("hidden");
  const isPosto = mode === "posto";
  workspacePosto.classList.toggle("hidden", !isPosto);
  workspaceComboio.classList.toggle("hidden", isPosto);
  attachTrailingBlocks(mode);
  if (!isPosto) updateOrderPreview();
  areaLabel.textContent = isPosto
    ? "Fluxo do posto (escolhido no inicio). Nada do comboio nesta tela."
    : "Fluxo do comboio (escolhido no inicio). Nada do posto nesta tela.";
  if (appWorkflowHeading && appWorkflowSub) {
    appWorkflowHeading.textContent = isPosto ? "Posto de abastecimento" : "Comboio";
    appWorkflowSub.textContent = isPosto
      ? "Voce escolheu posto no inicio. Abaixo so entra lancamento do posto fixo."
      : "Voce escolheu comboio no inicio. Abaixo so entra recebimento e servico no campo.";
  }
  document.title = isPosto ? "Posto | Abastecimento frota" : "Comboio | Abastecimento frota";
  fillFuelSelects();
  renderFuelOptionsSettings();
  if (isPosto) {
    setPostoMode(postoLaunchMode);
    refreshFrotaSuggestions();
  } else {
    setComboioMode(comboioLaunchMode);
  }
  window.scrollTo(0, 0);
}
async function refreshFrotaSuggestions() {
  if (!frotaSuggestionsList) return;
  const seen = new Set(FROTA_DATALIST_STATIC.map((s) => s.toUpperCase()));
  const options = [...FROTA_DATALIST_STATIC];
  if (supabaseConfigured() && navigator.onLine) {
    try {
      const rows = await supabaseGet("dim_frota?select=id_frota&ativo=eq.true&order=id_frota.asc&limit=500");
      rows.forEach((r) => {
        const id = String(r.id_frota || "").trim();
        if (!id || seen.has(id.toUpperCase())) return;
        seen.add(id.toUpperCase());
        options.push(id);
      });
    } catch (err) { console.warn("Nao foi possivel carregar dim_frota:", err); }
  }
  frotaSuggestionsList.innerHTML = options.map((v) => `<option value="${escapeHtml(v)}"></option>`).join("");
}

// ============ POSTO MODES ============
function setPostoMode(mode) {
  postoLaunchMode = mode === POSTO_MODE_TRANSF ? POSTO_MODE_TRANSF : POSTO_MODE_ABAST;
  const isTransf = postoLaunchMode === POSTO_MODE_TRANSF;
  postoModeAbastBtn?.classList.toggle("active", !isTransf);
  postoModeTransfBtn?.classList.toggle("active", isTransf);
  postoAbastFrota?.classList.toggle("hidden", isTransf);
  postoAbastCampo?.classList.toggle("hidden", isTransf);
  postoTransferFields?.classList.toggle("hidden", !isTransf);
  if (postoModeHint) {
    postoModeHint.textContent = isTransf
      ? "Transferência de Diesel S-500 do tanque do posto para o comboio (não é abastecimento de frota)."
      : "Abastecimento de frota no posto. Para carregar o comboio, use Transferência → Comboio.";
  }
  if (fuelSubmitBtn) fuelSubmitBtn.textContent = isTransf ? "Registrar transferência" : "Salvar abastecimento";
  if (vehicleInput) {
    vehicleInput.required = !isTransf;
    if (isTransf) vehicleInput.value = "TRANSFERENCIA";
    else if (vehicleInput.value.toUpperCase() === "TRANSFERENCIA") vehicleInput.value = "";
  }
  if (fuelTypeSelect) fuelTypeSelect.required = !isTransf;
  const hr = document.getElementById("hourmeterOdometer");
  const wf = document.getElementById("workFront");
  const wt = document.getElementById("workType");
  const op = document.getElementById("operatorDriver");
  if (hr) hr.required = !isTransf;
  if (wf) wf.required = !isTransf;
  if (wt) wt.required = !isTransf;
  if (op) op.required = !isTransf;
  if (transferOperatorInput) transferOperatorInput.required = isTransf;
}

// ============ COMBOIO MODES ============
function setComboioMode(mode) {
  comboioLaunchMode = mode === COMBOIO_MODE_DEVOL ? COMBOIO_MODE_DEVOL : COMBOIO_MODE_RECEB;
  const isDevol = comboioLaunchMode === COMBOIO_MODE_DEVOL;
  comboioModeRecebBtn?.classList.toggle("active", !isDevol);
  comboioModeDevolBtn?.classList.toggle("active", isDevol);
  receiptSection?.classList.toggle("hidden", isDevol);
  devolucaoSection?.classList.toggle("hidden", !isDevol);
  if (devolucaoDateTimeInput && !devolucaoDateTimeInput.value) {
    devolucaoDateTimeInput.value = getNowLocalDateTimeInputValue();
  }
}

// ============ DATE/TIME ============
function localDayBoundsFromDateTimeLocal(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return {
      start: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(),
      end: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString(),
    };
  }
  return {
    start: new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString(),
    end: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).toISOString(),
  };
}
function getNowLocalDateTimeInputValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}
function toIsoFromDateTimeLocal(value) {
  if (!value) return new Date().toISOString();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}
function setDefaultDateTimes() {
  if (!fuelDateTimeInput.value) fuelDateTimeInput.value = getNowLocalDateTimeInputValue();
  if (!receiptDateTimeInput.value) receiptDateTimeInput.value = getNowLocalDateTimeInputValue();
  if (!devolucaoDateTimeInput.value) devolucaoDateTimeInput.value = getNowLocalDateTimeInputValue();
}

// ============ ORDER NUMBER ============
function peekNextOrderNumber() {
  const n = Number(localStorage.getItem(ORDER_SEQ_KEY) || "0") + 1;
  return `COM-${String(n).padStart(5, "0")}`;
}
function assignNextOrderNumber() {
  const n = Number(localStorage.getItem(ORDER_SEQ_KEY) || "0") + 1;
  localStorage.setItem(ORDER_SEQ_KEY, String(n));
  return `COM-${String(n).padStart(5, "0")}`;
}
function updateOrderPreview() {
  const next = peekNextOrderNumber();
  nextOrderPreview.textContent = `Próxima ordem ao salvar: ${next}`;
  const last = Number(localStorage.getItem(ORDER_SEQ_KEY) || "0");
  if (last > 0) {
    nextOrderPreview.textContent += ` (último: COM-${String(last).padStart(5, "0")})`;
  }
}

// ============ LUBE OBSERVATION ============
function toggleLubeObservationField() {
  const actions = [...receiptForm.querySelectorAll('input[name="lubeActions"]:checked')].map(n => n.value);
  const requiresObservation = actions.includes("corretiva") || actions.includes("completar_nivel");
  lubeObservationWrap.classList.toggle("hidden", !requiresObservation);
  lubeObservationInput.required = requiresObservation;
  if (!requiresObservation) lubeObservationInput.value = "";
}

// ============ ID ============
function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

// ============ STORAGE ============
function getRecords() { const r = localStorage.getItem(STORAGE_KEY); return r ? JSON.parse(r) : []; }
function saveRecords(r) { localStorage.setItem(STORAGE_KEY, JSON.stringify(r)); }
function getReceipts() { const r = localStorage.getItem(RECEIPTS_STORAGE_KEY); return r ? JSON.parse(r) : []; }
function saveReceipts(r) { localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(r)); }
function getDevolucoes() { const r = localStorage.getItem(DEVOLUCAO_STORAGE_KEY); return r ? JSON.parse(r) : []; }
function saveDevolucoes(r) { localStorage.setItem(DEVOLUCAO_STORAGE_KEY, JSON.stringify(r)); }
function getPendingSyncEvents() { const r = localStorage.getItem(PENDING_SYNC_STORAGE_KEY); return r ? JSON.parse(r) : []; }
function savePendingSyncEvents(e) { localStorage.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify(e)); }

function canSyncEventType(type) {
  if (["transferencia", "abastecimento", "devolucao_comboio_posto"].includes(type)) return supabaseConfigured();
  return Boolean(API_BASE_URL);
}
function updateDbSyncStatus(customText) {
  const queue = getPendingSyncEvents();
  const pending = queue.length;
  const canPostoSb = supabaseConfigured();
  const canComboioApi = Boolean(API_BASE_URL);
  if (!canPostoSb && !canComboioApi) {
    dbSyncStatus.textContent = "Banco: configure Supabase em config.js (posto) ou APP_API_BASE_URL (comboio).";
    dbSyncStatus.className = "connection-status offline"; return;
  }
  if (pending > 0 && queue.every(ev => !canSyncEventType(ev.type)) && queue.some(ev => ev.type === "recebimento")) {
    dbSyncStatus.textContent = `${pending} lancamento(s) de comboio aguardam APP_API_BASE_URL.`;
    dbSyncStatus.className = "connection-status offline"; return;
  }
  if (pending === 0) {
    dbSyncStatus.textContent = customText || "Sincronizacao com banco em dia.";
    dbSyncStatus.className = "connection-status online"; return;
  }
  dbSyncStatus.textContent = `${pending} lancamento(s) aguardando envio ao banco.`;
  dbSyncStatus.className = "connection-status offline";
}

// ============ SYNC LEGACY ============
async function postLegacySync(event) {
  const url = syncPostUrl() + "?payload=" + encodeURIComponent(JSON.stringify(event));
  const response = await fetch(url);
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch { return false; }
  if (!data || data.ok === false) { console.error("Sync recusado:", data && data.error); return false; }
  return true;
}

// ============ SYNC TRANSFERENCIA POSTO->COMBOIO ============
async function resolveTransferCreatedAt(dateTimeLocal, aposAbast) {
  const fallback = toIsoFromDateTimeLocal(dateTimeLocal);
  if (!supabaseConfigured() || !navigator.onLine) return fallback;
  const { start, end } = localDayBoundsFromDateTimeLocal(dateTimeLocal);
  const enc = encodeURIComponent;
  try {
    if (aposAbast) {
      const rows = await supabaseGet(`comboio_v2?select=created_at&created_at=gte.${enc(start)}&created_at=lt.${enc(end)}&order=created_at.desc&limit=1`);
      if (rows[0]?.created_at) return new Date(new Date(rows[0].created_at).getTime() + 60000).toISOString();
      return fallback;
    }
    const rows = await supabaseGet(`comboio_v2?select=created_at&created_at=gte.${enc(start)}&created_at=lt.${enc(end)}&order=created_at.asc&limit=1`);
    if (rows[0]?.created_at) return new Date(new Date(rows[0].created_at).getTime() - 60000).toISOString();
  } catch (err) { console.warn("Nao foi possivel ordenar transferencia vs comboio:", err); }
  return fallback;
}
async function transferAlreadyRecorded(payload) {
  const data = String(payload.data || String(payload.dateTimeLocal || payload.createdAt || "").slice(0, 10));
  const liters = Number(payload.liters);
  if (!data || !Number.isFinite(liters) || liters <= 0) return false;
  const enc = encodeURIComponent;
  try {
    const rows = await supabaseGet(`combustivel_transferencia?select=observacao&data=eq.${enc(data)}&origem=eq.POSTO&destino=eq.COMBOIO&quantidade_l=eq.${enc(String(liters))}&limit=20`);
    const marker = payload.id ? `app:${payload.id}` : "";
    return rows.some(row => { const obs = String(row.observacao || ""); return marker && obs.includes(marker); });
  } catch (err) { console.warn("Nao foi possivel checar transferencia duplicada:", err); return false; }
}
async function syncTransferenciaSupabase(payload) {
  if (!supabaseConfigured()) throw new Error("Supabase nao configurado");
  if (await transferAlreadyRecorded(payload)) return;
  const createdAt = await resolveTransferCreatedAt(payload.dateTimeLocal || payload.createdAt, Boolean(payload.aposAbastecimentosHoje));
  const obsParts = [];
  if (payload.operator) obsParts.push(`Responsavel: ${payload.operator}`);
  if (payload.observacao) obsParts.push(payload.observacao);
  if (payload.aposAbastecimentosHoje) obsParts.push("Carga apos abastecimentos comboio no dia (PWA posto)");
  if (payload.id) obsParts.push(`app:${payload.id}`);
  const row = {
    data: String(payload.data || createdAt.slice(0, 10)),
    combustivel: TRANSFER_FUEL_DB,
    origem: "POSTO", destino: "COMBOIO",
    quantidade_l: Number(payload.liters),
    saldo_remanescente_l: payload.remanescenteL != null && payload.remanescenteL !== "" ? Number(payload.remanescenteL) : null,
    observacao: obsParts.length ? obsParts.join(" | ") : null,
    created_at: createdAt,
  };
  const response = await fetch(`${SUPABASE_URL}/rest/v1/combustivel_transferencia`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Prefer: "return=minimal" },
    body: JSON.stringify(row),
  });
  if (!response.ok) throw new Error(await response.text());
}

// ============ SYNC DEVOLUCAO COMBOIO->POSTO ============
async function syncDevolucaoSupabase(payload) {
  if (!supabaseConfigured()) throw new Error("Supabase nao configurado");
  const createdAt = toIsoFromDateTimeLocal(payload.dateTimeLocal || payload.createdAt);
  const obsParts = [];
  if (payload.operator) obsParts.push(`Responsavel: ${payload.operator}`);
  if (payload.observacao) obsParts.push(payload.observacao);
  obsParts.push("Devolução comboio → posto (PWA comboio)");
  if (payload.id) obsParts.push(`app:${payload.id}`);
  const row = {
    data: String(payload.data || createdAt.slice(0, 10)),
    combustivel: TRANSFER_FUEL_DB,
    origem: "COMBOIO", destino: "POSTO",
    quantidade_l: Number(payload.liters),
    saldo_remanescente_l: null,
    observacao: obsParts.join(" | "),
    created_at: createdAt,
  };
  const response = await fetch(`${SUPABASE_URL}/rest/v1/combustivel_transferencia`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Prefer: "return=minimal" },
    body: JSON.stringify(row),
  });
  if (!response.ok) throw new Error(await response.text());
}

// ============ SYNC ABASTECIMENTO POSTO ============
function buildPostoAbastRow(payload) {
  const createdAt = toIsoFromDateTimeLocal(payload.dateTimeLocal || payload.createdAt || payload.fuelDateTime);
  return {
    id: payload.id, vehicle: String(payload.vehicle || "").trim(),
    fuel_type: String(payload.fuelType || "").trim().toUpperCase(),
    liters: Number(payload.liters),
    operator: String(payload.operatorDriver || payload.operator || "").trim() || null,
    hourmeter: String(payload.hourmeterOdometer || payload.hourmeter || "").trim() || null,
    work_front: String(payload.workFront || "").trim() || null,
    work_type: String(payload.workType || "").trim() || null,
    frente_trabalho: String(payload.workFront || "").trim() || null,
    created_at: createdAt,
  };
}
async function syncAbastecimentoPostoSupabase(payload) {
  if (!supabaseConfigured()) throw new Error("Supabase nao configurado");
  const row = buildPostoAbastRow(payload);
  if (!row.vehicle || !row.fuel_type || Number.isNaN(row.liters) || row.liters <= 0) throw new Error("Payload de abastecimento incompleto");
  delete row.origem;
  const response = await fetch(`${SUPABASE_URL}/rest/v1/posto`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Prefer: "return=minimal" },
    body: JSON.stringify(row),
  });
  if (response.ok || response.status === 201) return;
  const body = await response.text();
  if (response.status === 409 && /duplicate|unique/i.test(body)) return;
  throw new Error(body || `HTTP ${response.status}`);
}

// ============ PROCESS PENDING SYNC ============
async function processPendingSyncEvents() {
  if (!navigator.onLine) { updateDbSyncStatus(); return; }
  const queue = getPendingSyncEvents();
  if (!queue.length) { updateDbSyncStatus(); return; }
  const remaining = []; let lastError = "";
  for (const event of queue) {
    try {
      if (event.type === "transferencia") {
        if (!supabaseConfigured()) { remaining.push(event); continue; }
        await syncTransferenciaSupabase(event.payload);
      } else if (event.type === "abastecimento") {
        if (supabaseConfigured()) await syncAbastecimentoPostoSupabase(event.payload);
        else if (!API_BASE_URL) { remaining.push(event); continue; }
        else { const delivered = await postLegacySync(event); if (!delivered) { remaining.push(event); lastError = "Envio legado falhou"; continue; } }
      } else if (event.type === "devolucao_comboio_posto") {
        if (!supabaseConfigured()) { remaining.push(event); continue; }
        await syncDevolucaoSupabase(event.payload);
      } else if (!API_BASE_URL) { remaining.push(event); continue; }
      else { const delivered = await postLegacySync(event); if (!delivered) { remaining.push(event); lastError = "Envio legado falhou"; continue; } }
    } catch (err) {
      console.error("Sync falhou:", event.type, err);
      lastError = err && err.message ? String(err.message) : String(err);
      remaining.push(event);
    }
  }
  savePendingSyncEvents(remaining);
  if (lastError && remaining.length) updateDbSyncStatus(`Envio ao banco falhou: ${lastError.slice(0, 120)}`);
  else updateDbSyncStatus();
}
function enqueueSyncEvent(type, payload) {
  const queue = getPendingSyncEvents();
  const ev = { id: makeId(), type, payload, createdAt: new Date().toISOString() };
  const shSecret = typeof window !== "undefined" && window.SHEETS_SYNC_SECRET;
  if (shSecret && String(shSecret).trim()) ev.secret = String(shSecret).trim();
  queue.push(ev);
  savePendingSyncEvents(queue);
  updateDbSyncStatus();
  processPendingSyncEvents();
}

// ============ FUEL OPTIONS ============
function getUniqueFuelOptions() {
  const records = getRecords();
  const receipts = getReceipts();
  const devolucoes = getDevolucoes();
  const dynamicOptions = records.map(r => r.fuelType);
  const dynamicReceiptOptions = receipts.map(r => r.fuelType);
  const dynamicDevolOptions = devolucoes.map(r => r.fuelType);
  return [...new Set([...POST_FUEL_OPTIONS, ...RECEIPT_FUEL_OPTIONS, ...dynamicOptions, ...dynamicReceiptOptions, ...dynamicDevolOptions])].sort((a,b)=>a.localeCompare(b,"pt-BR"));
}
function renderFuelOptionsSettings() {
  const options = getUniqueFuelOptions();
  fuelOptionsList.innerHTML = "";
  if (!options.length) { fuelOptionsList.innerHTML = "<li class='fuel-option-item'><span>Nenhum combustivel cadastrado.</span></li>"; return; }
  options.forEach(fuel => {
    const item = document.createElement("li"); item.className = "fuel-option-item";
    item.innerHTML = `<span>${fuel}</span><span>Regra fixa</span>`;
    fuelOptionsList.appendChild(item);
  });
}
function fillFuelSelects() {
  if (!fuelTypeSelect || !receiptFuelTypeSelect) { console.warn("fillFuelSelects: select de combustivel nao encontrado no DOM."); return; }
  const selectedFuelType = fuelTypeSelect.value;
  const selectedReceiptFuelType = receiptFuelTypeSelect.value;
  fuelTypeSelect.innerHTML = "<option value=''>Selecione</option>";
  POST_FUEL_OPTIONS.forEach(f => { const o = document.createElement("option"); o.value = f; o.textContent = f; fuelTypeSelect.appendChild(o); });
  receiptFuelTypeSelect.innerHTML = "<option value=''>Selecione</option>";
  RECEIPT_FUEL_OPTIONS.forEach(f => { const o = document.createElement("option"); o.value = f; o.textContent = f; receiptFuelTypeSelect.appendChild(o); });
  if (selectedFuelType && POST_FUEL_OPTIONS.includes(selectedFuelType)) fuelTypeSelect.value = selectedFuelType;
  if (selectedReceiptFuelType && RECEIPT_FUEL_OPTIONS.includes(selectedReceiptFuelType)) receiptFuelTypeSelect.value = selectedReceiptFuelType;
}

// ============ RENDER RECENTES ============
function renderRecentPosto() {
  const postoRecords = getRecords().filter(r => r.source === "posto" || !r.source);
  recentPostoList.innerHTML = "";
  const last5 = postoRecords.slice(-5).reverse();
  if (!last5.length) { recentPostoList.innerHTML = "<li class='recent-item recent-empty'><span class='recent-cell'>Nenhum abastecimento ainda.</span></li>"; return; }
  last5.forEach(record => {
    const li = document.createElement("li"); li.className = "recent-item"; li.setAttribute("role", "row");
    const isTr = record.kind === POSTO_MODE_TRANSF;
    const frota = isTr ? "TRANSFERENCIA" : String(record.vehicle || "-");
    const comb = isTr ? "→ Comboio S-500" : String(record.fuelType || "-");
    li.innerHTML = `<span class="recent-cell">${escapeHtml(frota)}</span><span class="recent-cell">${escapeHtml(comb)}</span><span class="recent-cell">${escapeHtml(String(record.liters || "0"))} L</span>`;
    recentPostoList.appendChild(li);
  });
}
function renderRecentComboio() {
  const receipts = getReceipts();
  const devolucoes = getDevolucoes();
  const all = [...receipts, ...devolucoes].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 10);
  recentComboioList.innerHTML = "";
  if (!all.length) { recentComboioList.innerHTML = "<li class='recent-item recent-item-4 recent-empty'><span class='recent-cell'>Nenhum serviço ainda.</span></li>"; return; }
  all.forEach(item => {
    const li = document.createElement("li"); li.className = "recent-item recent-item-4"; li.setAttribute("role", "row");
    const isDevol = item.kind === "devolucao";
    const ord = isDevol ? "DEV-" + item.id.slice(0, 8) : escapeHtml(String(item.orderNumber || "-"));
    const veh = isDevol ? "→ Posto" : escapeHtml(String(item.vehicle || "-"));
    const fuel = escapeHtml(String(item.fuelType || "-"));
    const qty = escapeHtml(String(item.liters || "0"));
    li.innerHTML = `<span class="recent-cell">${ord}</span><span class="recent-cell">${veh}</span><span class="recent-cell">${fuel}</span><span class="recent-cell">${qty} L${isDevol ? ' <span style="background:#c0392b;color:#fff;padding:1px 6px;border-radius:4px;font-size:9px">DEVOLUÇÃO</span>' : ''}</span>`;
    recentComboioList.appendChild(li);
  });
}
function escapeHtml(text) { const div = document.createElement("div"); div.textContent = text; return div.innerHTML; }
function renderAll() { renderRecentPosto(); renderRecentComboio(); }

// ============ CONNECTION STATUS ============
function updateConnectionStatus() {
  if (navigator.onLine) { connectionStatus.textContent = "Online"; connectionStatus.className = "connection-status online"; }
  else { connectionStatus.textContent = "Offline - os dados continuam salvos localmente"; connectionStatus.className = "connection-status offline"; }
}

// ============ AUTH ============
function getAuthSession() {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw);
    if (session.expires > Date.now()) return session.user;
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  } catch { return null; }
}
function setAuthSession(user) {
  const session = { user, expires: Date.now() + SESSION_DURATION_MS };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}
function clearAuthSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}
async function doLogin(matricula, senha) {
  const mat = String(matricula).trim().toUpperCase();
  if (!mat || !senha) throw new Error("Preencha matrícula e senha");
  const colaborador = await supabaseSingle(
    `dim_colaborador?select=id_colaborador,nome,funcao,senha_hash&id_colaborador=eq.${encodeURIComponent(mat)}&ativo=eq.true`
  );
  if (!colaborador) throw new Error("Matrícula não encontrada ou inativa");
  if (!colaborador.senha_hash) throw new Error("Senha não configurada para este usuário. Contate o administrador.");
  const valid = bcrypt.verify(senha, colaborador.senha_hash);
  if (!valid) throw new Error("Senha incorreta");
  const user = { id_colaborador: colaborador.id_colaborador, nome: colaborador.nome, funcao: colaborador.funcao };
  setAuthSession(user);
  return user;
}
function doLogout() {
  clearAuthSession();
  location.reload();
}
function showLoginScreen() {
  loginScreen.classList.remove("hidden");
  gateScreen.classList.add("hidden");
  appScreen.classList.add("hidden");
  document.title = "Login - Comboio";
}
function hideLoginScreen() {
  loginScreen.classList.add("hidden");
}

// ============ FORM SUBMITS ============
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(form);
  const dateTimeLocal = String(formData.get("fuelDateTime") || "");
  const liters = Number(formData.get("liters"));
  if (Number.isNaN(liters) || liters <= 0) return;
  if (postoLaunchMode === POSTO_MODE_TRANSF) {
    const operator = String(formData.get("transferOperator") || "").trim(); if (!operator) return;
    const remRaw = String(formData.get("transferRem") || "").trim();
    const remanescenteL = remRaw === "" ? null : Number(remRaw);
    if (remanescenteL != null && (Number.isNaN(remanescenteL) || remanescenteL < 0)) return;
    const record = { id: makeId(), kind: POSTO_MODE_TRANSF, vehicle: "TRANSFERENCIA", fuelType: TRANSFER_FUEL_DB, liters: liters.toFixed(1), operator, remanescenteL, aposAbastecimentosHoje: Boolean(formData.get("transferAposAbast")), observacao: String(formData.get("transferObs") || "").trim(), dateTimeLocal, data: dateTimeLocal.slice(0, 10), source: "posto", createdAt: toIsoFromDateTimeLocal(dateTimeLocal) };
    const records = getRecords(); records.push(record); saveRecords(records); enqueueSyncEvent("transferencia", record);
    form.reset(); fuelDateTimeInput.value = getNowLocalDateTimeInputValue(); setPostoMode(POSTO_MODE_TRANSF); renderAll(); return;
  }
  const fuelType = String(formData.get("fuelType") || "").trim().toUpperCase(); if (!POST_FUEL_OPTIONS.includes(fuelType)) return;
  const record = { id: makeId(), kind: POSTO_MODE_ABAST, vehicle: formData.get("vehicle"), fuelType, liters: liters.toFixed(1), operatorDriver: String(formData.get("operatorDriver") || "").trim(), hourmeterOdometer: String(formData.get("hourmeterOdometer") || "").trim(), workFront: String(formData.get("workFront") || "").trim(), workType: String(formData.get("workType") || "").trim(), dateTimeLocal, source: "posto", createdAt: toIsoFromDateTimeLocal(dateTimeLocal) };
  const records = getRecords(); records.push(record); saveRecords(records); enqueueSyncEvent("abastecimento", record);
  form.reset(); fuelDateTimeInput.value = getNowLocalDateTimeInputValue(); fillFuelSelects(); renderFuelOptionsSettings(); setPostoMode(POSTO_MODE_ABAST); renderAll();
});

receiptForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(receiptForm);
  const fuelType = String(formData.get("receiptFuelType") || "").trim().toUpperCase(); if (!RECEIPT_FUEL_OPTIONS.includes(fuelType)) return;
  const lubeActions = formData.getAll("lubeActions");
  const requiresObservation = lubeActions.includes("corretiva") || lubeActions.includes("completar_nivel");
  const lubeObservation = String(formData.get("lubeObservation") || "").trim(); if (requiresObservation && !lubeObservation) return;
  const oilLine1 = String(formData.get("lubeOilType1") || "").trim(); const oilLine2 = String(formData.get("lubeOilType2") || "").trim();
  const filterLine1 = String(formData.get("lubeFilterType1") || "").trim(); const filterLine2 = String(formData.get("lubeFilterType2") || "").trim();
  const orderNumber = assignNextOrderNumber();
  const vehicle = String(formData.get("receiptVehicle") || "").trim();
  const operatorDriverComboio = String(formData.get("receiptOperatorDriver") || "").trim();
  const receipt = { id: makeId(), orderNumber, vehicle, operatorDriver: operatorDriverComboio, fuelType, liters: Number(formData.get("receiptLiters")).toFixed(1), location: String(formData.get("receiptLocation") || "").trim(), workType: String(formData.get("receiptWorkType") || "").trim(), lubrication: { actions: lubeActions, oilLine1, oilLine2, filterLine1, filterLine2, observation: lubeObservation }, source: "comboio", createdAt: toIsoFromDateTimeLocal(String(formData.get("receiptDateTime") || "")) };
  const receipts = getReceipts(); receipts.push(receipt); saveReceipts(receipts); enqueueSyncEvent("recebimento", receipt);
  receiptForm.reset(); receiptDateTimeInput.value = getNowLocalDateTimeInputValue(); toggleLubeObservationField(); updateOrderPreview(); fillFuelSelects(); renderFuelOptionsSettings(); renderAll();
});

devolucaoForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(devolucaoForm);
  const dateTimeLocal = String(formData.get("devolucaoDateTime") || "");
  const liters = Number(formData.get("devolucaoLiters"));
  const operator = String(formData.get("devolucaoOperator") || "").trim();
  const obs = String(formData.get("devolucaoObs") || "").trim();
  if (Number.isNaN(liters) || liters <= 0) return;
  if (!operator) return;
  const record = { id: makeId(), kind: "devolucao", vehicle: "DEVOLUCAO_POSTO", fuelType: TRANSFER_FUEL_DB, liters: liters.toFixed(1), operator, observacao: obs, dateTimeLocal, data: dateTimeLocal.slice(0, 10), source: "comboio", createdAt: toIsoFromDateTimeLocal(dateTimeLocal) };
  const devolucoes = getDevolucoes(); devolucoes.push(record); saveDevolucoes(devolucoes); enqueueSyncEvent("devolucao_comboio_posto", record);
  devolucaoForm.reset(); devolucaoDateTimeInput.value = getNowLocalDateTimeInputValue(); renderAll();
});

fuelSettingsForm.addEventListener("submit", (event) => { event.preventDefault(); window.alert("Acao bloqueada: configuracoes so podem ser conciliadas pelo responsavel."); newFuelOptionInput.value = ""; });

// ============ LOGIN ============
loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.style.display = "none"; loginError.textContent = "";
  loginBtn.disabled = true; loginBtn.textContent = "Entrando...";
  try {
    const matricula = loginMatriculaInput.value; const senha = loginSenhaInput.value;
    currentUser = await doLogin(matricula, senha);
    hideLoginScreen(); showGate();
    loginForm.reset();
  } catch (err) {
    loginError.textContent = err.message; loginError.style.display = "block";
  } finally { loginBtn.disabled = false; loginBtn.textContent = "Entrar"; }
});
logoutBtn?.addEventListener("click", doLogout);

// ============ NAVIGATION ============
gatePostoButton.addEventListener("click", () => enterWorkspace("posto"));
gateComboioButton.addEventListener("click", () => enterWorkspace("comboio"));
changeAreaButton.addEventListener("click", () => showGate());
postoModeAbastBtn?.addEventListener("click", () => setPostoMode(POSTO_MODE_ABAST));
postoModeTransfBtn?.addEventListener("click", () => setPostoMode(POSTO_MODE_TRANSF));
vehicleInput?.addEventListener("input", () => { if (String(vehicleInput.value || "").trim().toUpperCase() === "TRANSFERENCIA") setPostoMode(POSTO_MODE_TRANSF); });
comboioModeRecebBtn?.addEventListener("click", () => setComboioMode(COMBOIO_MODE_RECEB));
comboioModeDevolBtn?.addEventListener("click", () => setComboioMode(COMBOIO_MODE_DEVOL));
receiptForm.querySelectorAll('input[name="lubeActions"]').forEach(cb => cb.addEventListener("change", toggleLubeObservationField));

// ============ EVENT LISTENERS ============
window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
window.addEventListener("online", processPendingSyncEvents);

document.getElementById("btn-sync-now")?.addEventListener("click", async () => {
  updateDbSyncStatus("Reenviando pendentes..."); await processPendingSyncEvents();
  const left = getPendingSyncEvents().length; if (left === 0) updateDbSyncStatus("Sincronizacao com banco em dia.");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js?v=28", { updateViaCache: "none" }); reg.update();
      if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (sessionStorage.getItem("sw-refreshed-v28")) return; sessionStorage.setItem("sw-refreshed-v28", "1"); location.reload(); });
    } catch (error) { console.error("Falha ao registrar service worker:", error); }
  });
}

// ============ BOOTSTRAP ============
(async function init() {
  fillFuelSelects();
  renderFuelOptionsSettings();
  setPostoMode(POSTO_MODE_ABAST);
  setComboioMode(COMBOIO_MODE_RECEB);
  setDefaultDateTimes();
  toggleLubeObservationField();
  updateConnectionStatus();
  updateDbSyncStatus();
  processPendingSyncEvents();
  renderAll();

  // Sincroniza contador de ordens COM- do servidor
  await syncOrderSequenceFromServer();
  updateOrderPreview();

  const user = getAuthSession();
  if (user) { currentUser = user; hideLoginScreen(); showGate(); }
  else { showLoginScreen(); }
})();
