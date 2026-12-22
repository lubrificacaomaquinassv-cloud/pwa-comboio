const RECEIPTS_STORAGE_KEY = "comboio-fuel-receipts";
const DEVOLUCAO_STORAGE_KEY = "comboio-devolucoes";
const CARGAS_STORAGE_KEY = "comboio-cargas-posto";
const PENDING_SYNC_STORAGE_KEY = "comboio-pending-sync-events";
const ORDER_SEQ_KEY = "comboio-order-seq";
const AUTH_STORAGE_KEY = "comboio-auth-session";
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const CARGA_COMBOISTA_MARK = "PWA comboio carga";
const LITROS_TOLERANCIA = 1;

const RECEIPT_FUEL_OPTIONS = [
  "GASOLINA COMUM",
  "ETANOL COMUM",
  "DIESEL S-10",
  "DIESEL S-500 ADITIVADO",
  "DIESEL S-500 COMUM",
];
const TRANSFER_FUEL_DB = "DIESEL S-500 ADITIVADO";
const COMBOIO_MODE_CARGA = "carga";
const COMBOIO_MODE_RECEB = "recebimento";
const COMBOIO_MODE_DEVOL = "devolucao";
const LOGIN_MATRICULA_MAP = {
  "509": "COL-008",
  "COL-008": "COL-008",
};

const API_BASE_URL = (window.APP_API_BASE_URL || "").replace(/\/$/, "");
const SUPABASE_URL = (window.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "";

const receiptForm = document.getElementById("receipt-form");
const devolucaoForm = document.getElementById("devolucao-form");
const cargaForm = document.getElementById("carga-form");
const loginScreen = document.getElementById("login-screen");
const appScreen = document.getElementById("app-screen");
const receiptDateTimeInput = document.getElementById("receiptDateTime");
const devolucaoDateTimeInput = document.getElementById("devolucaoDateTime");
const cargaDateTimeInput = document.getElementById("cargaDateTime");
const recentComboioList = document.getElementById("recent-comboio-list");
const nextOrderPreview = document.getElementById("next-order-preview");
const connectionStatus = document.getElementById("connection-status");
const dbSyncStatus = document.getElementById("db-sync-status");
const receiptFuelTypeSelect = document.getElementById("receiptFuelType");
const fuelSettingsForm = document.getElementById("fuel-settings-form");
const newFuelOptionInput = document.getElementById("new-fuel-option");
const fuelOptionsList = document.getElementById("fuel-options-list");
const lubeObservationWrap = document.getElementById("lube-observation-wrap");
const lubeObservationInput = document.getElementById("lubeObservation");
const comboioModeCargaBtn = document.getElementById("comboio-mode-carga");
const comboioModeRecebBtn = document.getElementById("comboio-mode-receb");
const comboioModeDevolBtn = document.getElementById("comboio-mode-devol");
const comboioModeHint = document.getElementById("comboio-mode-hint");
const receiptSection = document.getElementById("comboio-section");
const devolucaoSection = document.getElementById("devolucao-section");
const cargaSection = document.getElementById("carga-section");
const loginForm = document.getElementById("login-form");
const loginMatriculaInput = document.getElementById("login-matricula");
const loginSenhaInput = document.getElementById("login-senha");
const loginError = document.getElementById("login-error");
const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("btn-logout");
const areaLabel = document.getElementById("area-label");

let comboioLaunchMode = COMBOIO_MODE_RECEB;
let currentUser = null;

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
        if (lastNum > currentLocal) localStorage.setItem(ORDER_SEQ_KEY, String(lastNum));
      }
    }
  } catch (err) {
    console.warn("[OrderSeq] Falha ao sincronizar do servidor:", err);
  }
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
  if (receiptDateTimeInput && !receiptDateTimeInput.value) {
    receiptDateTimeInput.value = getNowLocalDateTimeInputValue();
  }
  if (devolucaoDateTimeInput && !devolucaoDateTimeInput.value) {
    devolucaoDateTimeInput.value = getNowLocalDateTimeInputValue();
  }
  if (cargaDateTimeInput && !cargaDateTimeInput.value) {
    cargaDateTimeInput.value = getNowLocalDateTimeInputValue();
  }
}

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

function toggleLubeObservationField() {
  const actions = [...receiptForm.querySelectorAll('input[name="lubeActions"]:checked')].map((n) => n.value);
  const requiresObservation = actions.includes("corretiva") || actions.includes("completar_nivel");
  lubeObservationWrap.classList.toggle("hidden", !requiresObservation);
  lubeObservationInput.required = requiresObservation;
  if (!requiresObservation) lubeObservationInput.value = "";
}

function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function getReceipts() {
  const r = localStorage.getItem(RECEIPTS_STORAGE_KEY);
  return r ? JSON.parse(r) : [];
}
function saveReceipts(r) {
  localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(r));
}
function getDevolucoes() {
  const r = localStorage.getItem(DEVOLUCAO_STORAGE_KEY);
  return r ? JSON.parse(r) : [];
}
function saveDevolucoes(r) {
  localStorage.setItem(DEVOLUCAO_STORAGE_KEY, JSON.stringify(r));
}
function getCargas() {
  const r = localStorage.getItem(CARGAS_STORAGE_KEY);
  return r ? JSON.parse(r) : [];
}
function saveCargas(r) {
  localStorage.setItem(CARGAS_STORAGE_KEY, JSON.stringify(r));
}
function getPendingSyncEvents() {
  const r = localStorage.getItem(PENDING_SYNC_STORAGE_KEY);
  return r ? JSON.parse(r) : [];
}
function savePendingSyncEvents(e) {
  localStorage.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify(e));
}

function canSyncEventType(type) {
  if (["recebimento", "devolucao_comboio_posto", "carga_posto_comboio"].includes(type)) {
    return supabaseConfigured();
  }
  return Boolean(API_BASE_URL);
}
function updateDbSyncStatus(customText) {
  const queue = getPendingSyncEvents();
  const pending = queue.length;
  if (!supabaseConfigured() && !API_BASE_URL) {
    dbSyncStatus.textContent = "Banco: configure Supabase em config.js ou APP_API_BASE_URL.";
    dbSyncStatus.className = "connection-status offline";
    return;
  }
  if (pending === 0) {
    dbSyncStatus.textContent = customText || "Sincronização com banco em dia.";
    dbSyncStatus.className = "connection-status online";
    return;
  }
  dbSyncStatus.textContent = `${pending} lançamento(s) aguardando envio ao banco.`;
  dbSyncStatus.className = "connection-status offline";
}

async function postLegacySync(event) {
  const url = syncPostUrl() + "?payload=" + encodeURIComponent(JSON.stringify(event));
  const response = await fetch(url);
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    return false;
  }
  if (!data || data.ok === false) {
    console.error("Sync recusado:", data && data.error);
    return false;
  }
  return true;
}

async function syncRecebimentoSupabase(payload) {
  if (!supabaseConfigured()) throw new Error("Supabase não configurado");
  const createdAt = payload.createdAt && String(payload.createdAt).includes("T")
    ? payload.createdAt
    : toIsoFromDateTimeLocal(payload.dateTimeLocal || payload.createdAt);
  const row = {
    id: payload.id,
    order_number: payload.orderNumber,
    vehicle: payload.vehicle,
    operator: payload.operatorDriver,
    fuel_type: payload.fuelType,
    liters: Number(payload.liters),
    location: payload.location,
    work_type: payload.workType,
    hourmeter: payload.hourmeter || null,
    work_front: payload.workFront || null,
    lubrication_actions: payload.lubrication?.actions || [],
    lubrication_oil_1: payload.lubrication?.oilLine1 || null,
    lubrication_oil_2: payload.lubrication?.oilLine2 || null,
    lubrication_filter_1: payload.lubrication?.filterLine1 || null,
    lubrication_filter_2: payload.lubrication?.filterLine2 || null,
    lubrication_observation: payload.lubrication?.observation || null,
    created_at: createdAt,
    source: "comboio",
  };
  const response = await fetch(`${SUPABASE_URL}/rest/v1/comboio_v2`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  });
  if (!response.ok && response.status !== 201 && response.status !== 409) {
    throw new Error(await response.text());
  }
}

function litersClose(a, b) {
  return Math.abs(Number(a) - Number(b)) <= LITROS_TOLERANCIA;
}

async function findTransferenciasDoDia(data, origem, destino) {
  const enc = encodeURIComponent;
  return supabaseGet(
    `combustivel_transferencia?select=id,quantidade_l,observacao,created_at&data=eq.${enc(data)}&origem=eq.${enc(origem)}&destino=eq.${enc(destino)}&order=id.asc&limit=50`
  );
}

async function cargaJaRegistrada(payload) {
  const data = String(payload.data || String(payload.dateTimeLocal || payload.createdAt || "").slice(0, 10));
  const liters = Number(payload.liters);
  if (!data || !Number.isFinite(liters) || liters <= 0) return false;
  try {
    const rows = await findTransferenciasDoDia(data, "POSTO", "COMBOIO");
    const marker = payload.id ? `app:${payload.id}` : "";
    return rows.some((row) => {
      const obs = String(row.observacao || "");
      if (marker && obs.includes(marker)) return true;
      return litersClose(row.quantidade_l, liters);
    });
  } catch (err) {
    console.warn("Não foi possível checar carga duplicada:", err);
    return false;
  }
}

async function devolucaoJaRegistrada(payload) {
  const data = String(payload.data || String(payload.dateTimeLocal || payload.createdAt || "").slice(0, 10));
  const marker = payload.id ? `app:${payload.id}` : "";
  if (!data || !marker) return false;
  try {
    const rows = await findTransferenciasDoDia(data, "COMBOIO", "POSTO");
    return rows.some((row) => String(row.observacao || "").includes(marker));
  } catch (err) {
    console.warn("Não foi possível checar devolução duplicada:", err);
    return false;
  }
}

async function syncCargaSupabase(payload) {
  if (!supabaseConfigured()) throw new Error("Supabase não configurado");
  if (await cargaJaRegistrada(payload)) return;
  const createdAt = toIsoFromDateTimeLocal(payload.dateTimeLocal || payload.createdAt);
  const obsParts = [];
  if (payload.operator) obsParts.push(`Responsável: ${payload.operator}`);
  if (payload.remanescenteL != null && payload.remanescenteL !== "") {
    obsParts.push(`Régua antes: ${payload.remanescenteL} L`);
  }
  if (payload.observacao) obsParts.push(payload.observacao);
  obsParts.push(CARGA_COMBOISTA_MARK);
  if (payload.id) obsParts.push(`app:${payload.id}`);
  const row = {
    data: String(payload.data || createdAt.slice(0, 10)),
    combustivel: TRANSFER_FUEL_DB,
    origem: "POSTO",
    destino: "COMBOIO",
    quantidade_l: Number(payload.liters),
    saldo_remanescente_l:
      payload.remanescenteL != null && payload.remanescenteL !== ""
        ? Number(payload.remanescenteL)
        : null,
    observacao: obsParts.join(" | "),
    created_at: createdAt,
  };
  const response = await fetch(`${SUPABASE_URL}/rest/v1/combustivel_transferencia`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  });
  if (!response.ok) throw new Error(await response.text());
}

async function syncDevolucaoSupabase(payload) {
  if (!supabaseConfigured()) throw new Error("Supabase não configurado");
  if (await devolucaoJaRegistrada(payload)) return;
  const createdAt = toIsoFromDateTimeLocal(payload.dateTimeLocal || payload.createdAt);
  const obsParts = [];
  if (payload.operator) obsParts.push(`Responsável: ${payload.operator}`);
  if (payload.observacao) obsParts.push(payload.observacao);
  obsParts.push("Devolução comboio → posto (PWA comboio)");
  if (payload.id) obsParts.push(`app:${payload.id}`);
  const row = {
    data: String(payload.data || createdAt.slice(0, 10)),
    combustivel: TRANSFER_FUEL_DB,
    origem: "COMBOIO",
    destino: "POSTO",
    quantidade_l: Number(payload.liters),
    saldo_remanescente_l: null,
    observacao: obsParts.join(" | "),
    created_at: createdAt,
  };
  const response = await fetch(`${SUPABASE_URL}/rest/v1/combustivel_transferencia`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  });
  if (!response.ok) throw new Error(await response.text());
}

async function processPendingSyncEvents() {
  if (!navigator.onLine) {
    updateDbSyncStatus();
    return;
  }
  const queue = getPendingSyncEvents();
  if (!queue.length) {
    updateDbSyncStatus();
    return;
  }
  const remaining = [];
  let lastError = "";
  for (const event of queue) {
    try {
      if (event.type === "recebimento") {
        if (supabaseConfigured()) await syncRecebimentoSupabase(event.payload);
        else if (!API_BASE_URL) {
          remaining.push(event);
          continue;
        } else {
          const delivered = await postLegacySync(event);
          if (!delivered) {
            remaining.push(event);
            lastError = "Envio legado falhou";
            continue;
          }
        }
      } else if (event.type === "carga_posto_comboio") {
        if (!supabaseConfigured()) {
          remaining.push(event);
          continue;
        }
        await syncCargaSupabase(event.payload);
      } else if (event.type === "devolucao_comboio_posto") {
        if (!supabaseConfigured()) {
          remaining.push(event);
          continue;
        }
        await syncDevolucaoSupabase(event.payload);
      } else if (!API_BASE_URL) {
        remaining.push(event);
        continue;
      } else {
        const delivered = await postLegacySync(event);
        if (!delivered) {
          remaining.push(event);
          lastError = "Envio legado falhou";
          continue;
        }
      }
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
  queue.push(ev);
  savePendingSyncEvents(queue);
  updateDbSyncStatus();
  processPendingSyncEvents();
}

function getUniqueFuelOptions() {
  const receipts = getReceipts();
  const devolucoes = getDevolucoes();
  const cargas = getCargas();
  return [
    ...new Set([
      ...RECEIPT_FUEL_OPTIONS,
      ...receipts.map((r) => r.fuelType),
      ...devolucoes.map((r) => r.fuelType),
      ...cargas.map((r) => r.fuelType),
    ]),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
function renderFuelOptionsSettings() {
  const options = getUniqueFuelOptions();
  fuelOptionsList.innerHTML = "";
  if (!options.length) {
    fuelOptionsList.innerHTML = "<li class='fuel-option-item'><span>Nenhum combustível cadastrado.</span></li>";
    return;
  }
  options.forEach((fuel) => {
    const item = document.createElement("li");
    item.className = "fuel-option-item";
    item.innerHTML = `<span>${fuel}</span><span>Regra fixa</span>`;
    fuelOptionsList.appendChild(item);
  });
}
function fillFuelSelects() {
  if (!receiptFuelTypeSelect) return;
  const selectedReceiptFuelType = receiptFuelTypeSelect.value;
  receiptFuelTypeSelect.innerHTML = "<option value=''>Selecione</option>";
  RECEIPT_FUEL_OPTIONS.forEach((f) => {
    const o = document.createElement("option");
    o.value = f;
    o.textContent = f;
    receiptFuelTypeSelect.appendChild(o);
  });
  if (selectedReceiptFuelType && RECEIPT_FUEL_OPTIONS.includes(selectedReceiptFuelType)) {
    receiptFuelTypeSelect.value = selectedReceiptFuelType;
  }
}

function renderRecentComboio() {
  const receipts = getReceipts();
  const devolucoes = getDevolucoes();
  const cargas = getCargas();
  const all = [...receipts, ...devolucoes, ...cargas]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 10);
  recentComboioList.innerHTML = "";
  if (!all.length) {
    recentComboioList.innerHTML =
      "<li class='recent-item recent-item-4 recent-empty'><span class='recent-cell'>Nenhum serviço ainda.</span></li>";
    return;
  }
  all.forEach((item) => {
    const li = document.createElement("li");
    li.className = "recent-item recent-item-4";
    li.setAttribute("role", "row");
    const isDevol = item.kind === "devolucao";
    const isCarga = item.kind === "carga";
    const ord = isCarga
      ? "CARGA"
      : isDevol
        ? "DEV-" + String(item.id || "").slice(0, 8)
        : escapeHtml(String(item.orderNumber || "-"));
    const veh = isCarga ? "Posto → Comboio" : isDevol ? "→ Posto" : escapeHtml(String(item.vehicle || "-"));
    const fuel = escapeHtml(String(item.fuelType || "-"));
    const qty = escapeHtml(String(item.liters || "0"));
    const badge = isCarga
      ? ' <span class="badge-carga">CARGA</span>'
      : isDevol
        ? ' <span class="badge-devol">DEVOLUÇÃO</span>'
        : "";
    li.innerHTML = `<span class="recent-cell">${ord}</span><span class="recent-cell">${veh}</span><span class="recent-cell">${fuel}</span><span class="recent-cell">${qty} L${badge}</span>`;
    recentComboioList.appendChild(li);
  });
}
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function updateConnectionStatus() {
  if (navigator.onLine) {
    connectionStatus.textContent = "Online";
    connectionStatus.className = "connection-status online";
  } else {
    connectionStatus.textContent = "Offline - os dados continuam salvos localmente";
    connectionStatus.className = "connection-status offline";
  }
}

function setComboioMode(mode) {
  comboioLaunchMode =
    mode === COMBOIO_MODE_DEVOL ? COMBOIO_MODE_DEVOL : mode === COMBOIO_MODE_CARGA ? COMBOIO_MODE_CARGA : COMBOIO_MODE_RECEB;
  const isDevol = comboioLaunchMode === COMBOIO_MODE_DEVOL;
  const isCarga = comboioLaunchMode === COMBOIO_MODE_CARGA;
  comboioModeCargaBtn?.classList.toggle("active", isCarga);
  comboioModeRecebBtn?.classList.toggle("active", !isDevol && !isCarga);
  comboioModeDevolBtn?.classList.toggle("active", isDevol);
  cargaSection?.classList.toggle("hidden", !isCarga);
  receiptSection?.classList.toggle("hidden", isDevol || isCarga);
  devolucaoSection?.classList.toggle("hidden", !isDevol);
  if (comboioModeHint) {
    comboioModeHint.textContent = isCarga
      ? "Carga recebida do posto. Soma no tanque uma vez, mesmo se o posto também lançar a transferência."
      : isDevol
        ? "Devolução de diesel do comboio para o tanque do posto."
        : "Abastecimento de frota no campo. A ordem COM- continua sendo gerada ao salvar.";
  }
  if (areaLabel) {
    areaLabel.textContent = isCarga
      ? "Comboio - Carga do posto"
      : isDevol
        ? "Comboio - Devolução ao posto"
        : "Comboio - Abastecimento no campo";
  }
  setDefaultDateTimes();
}

function getAuthSession() {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw);
    if (session.expires > Date.now()) return session.user;
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}
function setAuthSession(user) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user, expires: Date.now() + SESSION_DURATION_MS }));
}
function clearAuthSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}
function resolveLoginId(matricula) {
  const mat = String(matricula || "").trim().toUpperCase();
  return LOGIN_MATRICULA_MAP[mat] || mat;
}
async function doLogin(matricula, senha) {
  const typed = String(matricula || "").trim();
  if (!typed || !senha) throw new Error("Preencha matrícula e senha");
  if (!navigator.onLine) throw new Error("Sem internet para validar o login. Conecte e tente de novo.");
  if (!supabaseConfigured()) throw new Error("Supabase não configurado");

  const rpc = await fetch(`${SUPABASE_URL}/rest/v1/rpc/comboio_verificar_login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ p_matricula: typed, p_senha: String(senha) }),
  });
  if (rpc.ok) {
    const rows = await rpc.json();
    const colaborador = Array.isArray(rows) ? rows[0] : rows;
    if (!colaborador || !colaborador.id_colaborador) throw new Error("Matrícula ou senha incorreta");
    const user = {
      id_colaborador: colaborador.id_colaborador,
      matricula_rh: typed,
      nome: colaborador.nome,
      funcao: colaborador.funcao,
    };
    setAuthSession(user);
    return user;
  }

  if (typeof bcrypt === "undefined") {
    throw new Error("Não foi possível validar o login. Tente novamente com internet.");
  }
  const id = resolveLoginId(typed);
  const colaborador = await supabaseSingle(
    `dim_colaborador?select=id_colaborador,nome,funcao,senha_hash&id_colaborador=eq.${encodeURIComponent(id)}&ativo=eq.true`
  );
  if (!colaborador) throw new Error("Matrícula não encontrada ou inativa");
  if (!colaborador.senha_hash) throw new Error("Senha não configurada para este usuário. Contate o administrador.");
  const valid = bcrypt.verify(String(senha), colaborador.senha_hash);
  if (!valid) throw new Error("Senha incorreta");
  const user = {
    id_colaborador: colaborador.id_colaborador,
    matricula_rh: typed,
    nome: colaborador.nome,
    funcao: colaborador.funcao,
  };
  setAuthSession(user);
  return user;
}
function doLogout() {
  clearAuthSession();
  location.reload();
}
function showLoginScreen() {
  loginScreen.classList.remove("hidden");
  appScreen.classList.add("hidden");
  document.title = "Login - Comboio";
}
function hideLoginScreen() {
  loginScreen.classList.add("hidden");
  document.title = "COMBOIO - Controle de Abastecimento";
}

receiptForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(receiptForm);
  const fuelType = String(formData.get("receiptFuelType") || "").trim().toUpperCase();
  if (!RECEIPT_FUEL_OPTIONS.includes(fuelType)) return;
  const lubeActions = formData.getAll("lubeActions");
  const requiresObservation = lubeActions.includes("corretiva") || lubeActions.includes("completar_nivel");
  const lubeObservation = String(formData.get("lubeObservation") || "").trim();
  if (requiresObservation && !lubeObservation) return;
  const oilLine1 = String(formData.get("lubeOilType1") || "").trim();
  const oilLine2 = String(formData.get("lubeOilType2") || "").trim();
  const filterLine1 = String(formData.get("lubeFilterType1") || "").trim();
  const filterLine2 = String(formData.get("lubeFilterType2") || "").trim();
  const orderNumber = assignNextOrderNumber();
  const vehicle = String(formData.get("receiptVehicle") || "").trim();
  const operatorDriverComboio = String(formData.get("receiptOperatorDriver") || "").trim();
  const receipt = {
    id: makeId(),
    orderNumber,
    vehicle,
    operatorDriver: operatorDriverComboio,
    fuelType,
    liters: Number(formData.get("receiptLiters")).toFixed(1),
    location: String(formData.get("receiptLocation") || "").trim(),
    workType: String(formData.get("receiptWorkType") || "").trim(),
    lubrication: {
      actions: lubeActions,
      oilLine1,
      oilLine2,
      filterLine1,
      filterLine2,
      observation: lubeObservation,
    },
    source: "comboio",
    createdAt: toIsoFromDateTimeLocal(String(formData.get("receiptDateTime") || "")),
    kind: "recebimento",
  };
  const receipts = getReceipts();
  receipts.push(receipt);
  saveReceipts(receipts);
  enqueueSyncEvent("recebimento", receipt);
  receiptForm.reset();
  receiptDateTimeInput.value = getNowLocalDateTimeInputValue();
  toggleLubeObservationField();
  updateOrderPreview();
  fillFuelSelects();
  renderFuelOptionsSettings();
  renderRecentComboio();
});

cargaForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(cargaForm);
  const dateTimeLocal = String(formData.get("cargaDateTime") || "");
  const liters = Number(formData.get("cargaLiters"));
  const operator = String(formData.get("cargaOperator") || "").trim();
  const obs = String(formData.get("cargaObs") || "").trim();
  const remRaw = String(formData.get("cargaRem") || "").trim();
  const remanescenteL = remRaw === "" ? null : Number(remRaw);
  if (Number.isNaN(liters) || liters <= 0) return;
  if (!operator) return;
  if (remanescenteL != null && (Number.isNaN(remanescenteL) || remanescenteL < 0)) return;
  const record = {
    id: makeId(),
    kind: "carga",
    vehicle: "CARGA_POSTO",
    fuelType: TRANSFER_FUEL_DB,
    liters: liters.toFixed(1),
    operator,
    observacao: obs,
    remanescenteL,
    dateTimeLocal,
    data: dateTimeLocal.slice(0, 10),
    source: "comboio",
    createdAt: toIsoFromDateTimeLocal(dateTimeLocal),
  };
  const cargas = getCargas();
  cargas.push(record);
  saveCargas(cargas);
  enqueueSyncEvent("carga_posto_comboio", record);
  cargaForm.reset();
  if (currentUser?.nome) document.getElementById("cargaOperator").value = currentUser.nome;
  cargaDateTimeInput.value = getNowLocalDateTimeInputValue();
  renderRecentComboio();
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
  const record = {
    id: makeId(),
    kind: "devolucao",
    vehicle: "DEVOLUCAO_POSTO",
    fuelType: TRANSFER_FUEL_DB,
    liters: liters.toFixed(1),
    operator,
    observacao: obs,
    dateTimeLocal,
    data: dateTimeLocal.slice(0, 10),
    source: "comboio",
    createdAt: toIsoFromDateTimeLocal(dateTimeLocal),
  };
  const devolucoes = getDevolucoes();
  devolucoes.push(record);
  saveDevolucoes(devolucoes);
  enqueueSyncEvent("devolucao_comboio_posto", record);
  devolucaoForm.reset();
  devolucaoDateTimeInput.value = getNowLocalDateTimeInputValue();
  renderRecentComboio();
});

fuelSettingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  window.alert("Ação bloqueada: configurações só podem ser conciliadas pelo responsável.");
  newFuelOptionInput.value = "";
});

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  loginError.textContent = "";
  loginBtn.disabled = true;
  loginBtn.textContent = "Entrando...";
  try {
    currentUser = await doLogin(loginMatriculaInput.value, loginSenhaInput.value);
    hideLoginScreen();
    appScreen.classList.remove("hidden");
    const cargaOperator = document.getElementById("cargaOperator");
    if (cargaOperator && !cargaOperator.value) cargaOperator.value = currentUser.nome || "";
    loginForm.reset();
  } catch (err) {
    loginError.textContent = err.message;
    loginError.hidden = false;
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Entrar";
  }
});
logoutBtn?.addEventListener("click", doLogout);

comboioModeCargaBtn?.addEventListener("click", () => setComboioMode(COMBOIO_MODE_CARGA));
comboioModeRecebBtn?.addEventListener("click", () => setComboioMode(COMBOIO_MODE_RECEB));
comboioModeDevolBtn?.addEventListener("click", () => setComboioMode(COMBOIO_MODE_DEVOL));
receiptForm.querySelectorAll('input[name="lubeActions"]').forEach((cb) => cb.addEventListener("change", toggleLubeObservationField));

window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
window.addEventListener("online", processPendingSyncEvents);

document.getElementById("btn-sync-now")?.addEventListener("click", async () => {
  updateDbSyncStatus("Reenviando pendentes...");
  await processPendingSyncEvents();
  const left = getPendingSyncEvents().length;
  if (left === 0) updateDbSyncStatus("Sincronização com banco em dia.");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js?v=30", { updateViaCache: "none" });
      reg.update();
      if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (sessionStorage.getItem("sw-refreshed-v30")) return;
        sessionStorage.setItem("sw-refreshed-v30", "1");
        location.reload();
      });
    } catch (error) {
      console.error("Falha ao registrar service worker:", error);
    }
  });
}

(async function init() {
  fillFuelSelects();
  renderFuelOptionsSettings();
  setComboioMode(COMBOIO_MODE_RECEB);
  setDefaultDateTimes();
  toggleLubeObservationField();
  updateConnectionStatus();
  updateDbSyncStatus();
  processPendingSyncEvents();
  renderRecentComboio();
  await syncOrderSequenceFromServer();
  updateOrderPreview();

  const user = getAuthSession();
  if (user) {
    currentUser = user;
    hideLoginScreen();
    appScreen.classList.remove("hidden");
    const cargaOperator = document.getElementById("cargaOperator");
    if (cargaOperator && !cargaOperator.value) cargaOperator.value = currentUser.nome || "";
  } else {
    showLoginScreen();
  }
})();
