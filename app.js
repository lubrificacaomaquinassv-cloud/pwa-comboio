const STORAGE_KEY = "comboio-v2-records";
const PENDING_KEY = "comboio-v2-pending";
const FAILED_KEY = "comboio-v2-failed";
const LAST_ORDER_KEY = "comboio-v2-last-official-order";

const SB_URL = window.SUPABASE_URL || "https://azhpxhrwhegfysoeqmft.supabase.co";
const SB_KEY = window.SUPABASE_ANON_KEY || "";
const SB_HEADERS = {
  "Content-Type": "application/json",
  apikey: SB_KEY,
  Authorization: "Bearer " + SB_KEY,
};

const form = document.getElementById("com-form");
const submitBtn = document.getElementById("submit-btn");
const connectionStatus = document.getElementById("connection-status");
const dbSyncStatus = document.getElementById("db-sync-status");
const nextOrderPreview = document.getElementById("next-order-preview");
const recentList = document.getElementById("recent-list");
const failedSection = document.getElementById("failed-section");
const failedList = document.getElementById("failed-list");
const comDateTime = document.getElementById("comDateTime");

let syncing = false;
let submitting = false;

function makeId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function getNow() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function toIso(val) {
  if (!val) return new Date().toISOString();
  const d = new Date(val);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function parseOrderNum(value) {
  const match = /^COM-(\d+)$/i.exec(String(value || "").trim());
  return match ? parseInt(match[1], 10) : 0;
}

function formatOrder(num) {
  return `COM-${String(num).padStart(5, "0")}`;
}

function getRecords() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveRecords(records) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function getPending() {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
  } catch {
    return [];
  }
}

function savePending(queue) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(queue));
}

function getFailed() {
  try {
    return JSON.parse(localStorage.getItem(FAILED_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveFailed(items) {
  localStorage.setItem(FAILED_KEY, JSON.stringify(items));
}

function escapeHtml(text) {
  const node = document.createElement("div");
  node.textContent = text;
  return node.innerHTML;
}

function patchRecord(recordId, patch) {
  const records = getRecords();
  const index = records.findIndex((item) => item.id === recordId);
  if (index < 0) return;
  records[index] = { ...records[index], ...patch };
  saveRecords(records);
}

function buildPayload(record) {
  return {
    client_id: record.id,
    created_at: record.createdAt,
    vehicle: record.vehicle || null,
    operator: record.operator || null,
    location: record.location || null,
    work_front: record.workFront || null,
    fuel_type: record.fuelType || null,
    liters: record.liters ?? null,
    hourmeter: record.hourmeter || null,
    observation: record.observation || null,
  };
}

function syncStatusLabel(status) {
  if (status === "synced") return "No banco";
  if (status === "failed") return "Erro";
  return "Aguardando";
}

function syncStatusClass(status) {
  if (status === "synced") return "sync-badge synced";
  if (status === "failed") return "sync-badge failed";
  return "sync-badge pending";
}

function updateConnectionStatus() {
  connectionStatus.textContent = navigator.onLine
    ? "Online"
    : "Offline - dados salvos localmente";
  connectionStatus.className = "connection-status " + (navigator.onLine ? "online" : "offline");
}

function updateSyncStatus() {
  const pendingCount = getPending().length;
  const failedCount = getFailed().length;

  if (pendingCount === 0 && failedCount === 0) {
    dbSyncStatus.textContent = "Sincronizacao com banco em dia.";
    dbSyncStatus.className = "connection-status online";
  } else if (pendingCount > 0 && failedCount === 0) {
    dbSyncStatus.textContent = `${pendingCount} lancamento(s) aguardando envio ao banco.`;
    dbSyncStatus.className = "connection-status offline";
  } else if (pendingCount === 0 && failedCount > 0) {
    dbSyncStatus.textContent = `Atencao: ${failedCount} lancamento(s) com erro - revise abaixo.`;
    dbSyncStatus.className = "connection-status offline";
  } else {
    dbSyncStatus.textContent = `${pendingCount} aguardando envio - ${failedCount} com erro.`;
    dbSyncStatus.className = "connection-status offline";
  }
}

async function fetchLatestOfficialOrder() {
  if (!SB_KEY) return null;

  try {
    const response = await fetch(
      `${SB_URL}/rest/v1/comboio_v2?select=order_number&order=created_at.desc&limit=20`,
      {
        headers: {
          apikey: SB_KEY,
          Authorization: `Bearer ${SB_KEY}`,
        },
      }
    );
    if (!response.ok) return null;

    const rows = await response.json();
    let maxNum = 0;
    let latestOrder = null;

    for (const row of rows) {
      const num = parseOrderNum(row.order_number);
      if (num >= maxNum) {
        maxNum = num;
        latestOrder = row.order_number;
      }
    }

    return latestOrder;
  } catch (error) {
    console.warn("Nao foi possivel consultar ultima ordem:", error);
    return null;
  }
}

async function refreshOrderPreview() {
  if (navigator.onLine && SB_KEY) {
    const latest = await fetchLatestOfficialOrder();
    if (latest) {
      localStorage.setItem(LAST_ORDER_KEY, latest);
      nextOrderPreview.textContent = `Proxima ordem no banco: ${formatOrder(parseOrderNum(latest) + 1)}`;
      return;
    }
  }

  const cached = localStorage.getItem(LAST_ORDER_KEY);
  if (cached) {
    nextOrderPreview.textContent = `Proxima ordem estimada: ${formatOrder(parseOrderNum(cached) + 1)} (confirma ao sincronizar)`;
  } else {
    nextOrderPreview.textContent = "Proxima ordem sera gerada pelo banco ao sincronizar.";
  }
}

async function fetchRowByClientId(clientId) {
  try {
    const response = await fetch(
      `${SB_URL}/rest/v1/comboio_v2?client_id=eq.${encodeURIComponent(clientId)}&select=id,order_number,client_id&limit=1`,
      {
        headers: {
          apikey: SB_KEY,
          Authorization: `Bearer ${SB_KEY}`,
        },
      }
    );
    if (!response.ok) return null;
    const rows = await response.json();
    return rows[0] || null;
  } catch (error) {
    console.warn("Consulta client_id falhou:", error);
    return null;
  }
}

async function postComboioV2(record, prefer, useUpsert) {
  const query = useUpsert ? "?on_conflict=client_id" : "";
  return fetch(`${SB_URL}/rest/v1/comboio_v2${query}`, {
    method: "POST",
    headers: {
      ...SB_HEADERS,
      Prefer: prefer,
    },
    body: JSON.stringify(buildPayload(record)),
  });
}

async function readPostResponse(response) {
  if (response.ok || response.status === 201) {
    let rows = [];
    try {
      rows = await response.json();
    } catch (_) {
      rows = [];
    }
    return { ok: true, row: rows[0] || null };
  }

  let body = "";
  try {
    body = await response.text();
  } catch (_) {}

  return {
    ok: false,
    fatal: response.status >= 400 && response.status < 500,
    error: `HTTP ${response.status}: ${body}`,
  };
}

function isConflictMissingError(errorText) {
  return String(errorText || "").includes("42P10");
}

function isDuplicateKeyError(errorText) {
  return String(errorText || "").includes("23505");
}

async function syncToSupabase(record) {
  try {
    const upsertResponse = await postComboioV2(
      record,
      "resolution=merge-duplicates,return=representation",
      true
    );
    let result = await readPostResponse(upsertResponse);
    if (result.ok) return result;

    if (!result.fatal || !isConflictMissingError(result.error)) {
      return result;
    }

    const existing = await fetchRowByClientId(record.id);
    if (existing) return { ok: true, row: existing };

    const insertResponse = await postComboioV2(record, "return=representation", false);
    result = await readPostResponse(insertResponse);
    if (result.ok) return result;

    if (isDuplicateKeyError(result.error)) {
      const again = await fetchRowByClientId(record.id);
      if (again) return { ok: true, row: again };
    }

    return result;
  } catch (error) {
    console.error("Sync error:", error);
    return { ok: false, fatal: false, error: String(error) };
  }
}

async function processQueue() {
  if (!navigator.onLine || !SB_KEY) {
    updateSyncStatus();
    return;
  }
  if (syncing) return;

  syncing = true;
  try {
    let queue = getPending();
    const stuck = [];
    let index = 0;

    while (index < queue.length) {
      const current = queue[index];
      const result = await syncToSupabase(current);

      if (result.ok) {
        const officialOrder = result.row?.order_number || current.orderNumber || null;
        if (officialOrder) {
          localStorage.setItem(LAST_ORDER_KEY, officialOrder);
        }

        patchRecord(current.id, {
          orderNumber: officialOrder,
          syncStatus: "synced",
          syncError: null,
          syncedAt: new Date().toISOString(),
        });

        queue.splice(index, 1);
        savePending(queue);
        continue;
      }

      if (result.fatal) {
        console.error("Lancamento rejeitado pelo servidor:", current.id, result.error);
        patchRecord(current.id, {
          syncStatus: "failed",
          syncError: result.error,
        });
        stuck.push({
          ...current,
          syncStatus: "failed",
          syncError: result.error,
          falhouEm: new Date().toISOString(),
        });
        queue.splice(index, 1);
        savePending(queue);
        continue;
      }

      index += 1;
    }

    if (stuck.length) {
      saveFailed([...getFailed(), ...stuck]);
    }
  } finally {
    syncing = false;
    updateSyncStatus();
    renderRecent();
    renderFailed();
    refreshOrderPreview();
  }
}

function enqueue(record) {
  const queue = getPending();
  queue.push(record);
  savePending(queue);
  updateSyncStatus();
  processQueue();
}

function renderRecent() {
  const records = getRecords().slice(-5).reverse();
  recentList.innerHTML = "";

  if (!records.length) {
    recentList.innerHTML =
      "<li class='recent-item recent-empty'><span class='recent-cell'>Nenhum abastecimento ainda.</span></li>";
    return;
  }

  records.forEach((record) => {
    const item = document.createElement("li");
    item.className = "recent-item recent-item-4";
    item.setAttribute("role", "row");
    item.innerHTML = `
      <span class="recent-cell">${escapeHtml(record.orderNumber || "—")}</span>
      <span class="recent-cell">${escapeHtml(record.vehicle || "-")}</span>
      <span class="recent-cell">${escapeHtml(String(record.liters ?? "0"))} L</span>
      <span class="recent-cell"><span class="${syncStatusClass(record.syncStatus)}">${syncStatusLabel(record.syncStatus)}</span></span>
    `;
    recentList.appendChild(item);
  });
}

function renderFailed() {
  const failed = getFailed();
  if (!failedSection || !failedList) return;

  if (!failed.length) {
    failedSection.hidden = true;
    failedList.innerHTML = "";
    return;
  }

  failedSection.hidden = false;
  failedList.innerHTML = "";

  failed.forEach((record) => {
    const item = document.createElement("li");
    item.className = "failed-item";
    item.innerHTML = `
      <div class="failed-item-main">
        <strong>${escapeHtml(record.vehicle || "Sem frota")}</strong>
        <span>${escapeHtml(String(record.liters ?? "0"))} L — ${escapeHtml(record.createdAt || "")}</span>
        <span class="failed-error">${escapeHtml(record.syncError || "Erro desconhecido")}</span>
      </div>
      <button type="button" class="btn-secondary retry-failed" data-id="${escapeHtml(record.id)}">Tentar de novo</button>
    `;
    failedList.appendChild(item);
  });
}

function retryFailed(recordId) {
  const failed = getFailed();
  const index = failed.findIndex((item) => item.id === recordId);
  if (index < 0) return;

  const [record] = failed.splice(index, 1);
  saveFailed(failed);

  const pending = getPending();
  pending.push({
    ...record,
    syncStatus: "pending",
    syncError: null,
  });
  savePending(pending);

  patchRecord(recordId, { syncStatus: "pending", syncError: null });
  updateSyncStatus();
  renderFailed();
  renderRecent();
  processQueue();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting) return;

  submitting = true;
  if (submitBtn) submitBtn.disabled = true;

  try {
    const formData = new FormData(form);
    const record = {
      id: makeId(),
      orderNumber: null,
      syncStatus: "pending",
      syncError: null,
      createdAt: toIso(String(formData.get("comDateTime") || "")),
      vehicle: String(formData.get("vehicle") || "")
        .trim()
        .toUpperCase(),
      operator: String(formData.get("operator") || "")
        .trim()
        .toUpperCase(),
      location: String(formData.get("location") || "")
        .trim()
        .toUpperCase(),
      workFront: String(formData.get("workFront") || "")
        .trim()
        .toUpperCase(),
      fuelType: String(formData.get("fuelType") || "").trim(),
      liters: parseFloat(formData.get("liters")) || null,
      hourmeter: String(formData.get("hourmeter") || "").trim() || null,
      observation: String(formData.get("observation") || "").trim() || null,
    };

    const records = getRecords();
    records.push(record);
    saveRecords(records);
    enqueue(record);

    form.reset();
    comDateTime.value = getNow();
    renderRecent();
    await refreshOrderPreview();
  } finally {
    submitting = false;
    if (submitBtn) submitBtn.disabled = false;
  }
});

if (failedList) {
  failedList.addEventListener("click", (event) => {
    const button = event.target.closest(".retry-failed");
    if (!button) return;
    retryFailed(button.dataset.id);
  });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js?v=4", {
        updateViaCache: "none",
      });
      registration.update();
    } catch (error) {
      console.error("SW error:", error);
    }
  });
}

window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
window.addEventListener("online", () => {
  refreshOrderPreview();
  processQueue();
});
window.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    refreshOrderPreview();
    processQueue();
  }
});

comDateTime.value = getNow();
updateConnectionStatus();
updateSyncStatus();
refreshOrderPreview();
processQueue();
renderRecent();
renderFailed();

setInterval(() => {
  refreshOrderPreview();
  processQueue();
}, 30000);
