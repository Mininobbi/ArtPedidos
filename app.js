const STORAGE_KEY = "artPedidos_v1";
const TOMBSTONES_KEY = "artPedidos_deleted_v1";
const CLOUD_SESSION_KEY = "artPedidos_cloud_session_v1";

const STATUS_LABELS = {
  pendiente: "🟡 Pendiente",
  proceso: "🎨 En proceso",
  listo: "✅ Listo",
  entregado: "📦 Entregado",
  cancelado: "❌ Cancelado",
};

const state = {
  orders: [],
  tombstones: [],
  cloudSession: null,
  syncTimer: null,
  syncInProgress: false,
  filterStatus: "por-entregar",
  search: "",
  sortBy: "newest",
  filterCategory: "",
};

// DOM Elements
const ordersContainer = document.getElementById("orders-container");
const emptyState = document.getElementById("empty-state");
const modal = document.getElementById("order-modal");
const modalTitle = document.getElementById("modal-title");
const orderForm = document.getElementById("order-form");
const itemsListEl = document.getElementById("items-list");
const autoSumToggle = document.getElementById("auto-sum-toggle");
const orderTotalInput = document.getElementById("order-total");
const orderDiamondsTotalInput = document.getElementById("order-diamonds-total");
const toastEl = document.getElementById("toast");

// Initialize
async function init() {
  state.orders = (await loadOrders()).map(normalizeOrder);
  state.tombstones = loadTombstones();
  if (window.desktopAPI?.isDesktop) {
    const dataBtn = document.getElementById("btn-data-folder");
    dataBtn?.classList.remove("hidden");
  }
  bindEvents();
  render();
  if (!window.desktopAPI?.isDesktop && location.protocol === "https:" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  if (await restoreCloudSession()) syncCloudData({ silent: true });
}

function normalizeOrder(order) {
  const { deposit, ...savedOrder } = order;
  const legacyItems = Array.isArray(savedOrder.items) ? savedOrder.items : [];
  const legacyCategories = [...new Set(legacyItems.map((item) => item.category).filter(Boolean))];
  const itemTotals = calculateItemTotals(legacyItems);
  const storedMoney = Number(savedOrder.total) || 0;
  const storedDiamonds = Number(savedOrder.diamondsTotal) || 0;
  const moneyTotal = savedOrder.autoSum === true || (savedOrder.autoSum !== false && storedMoney === 0 && itemTotals.money > 0)
    ? itemTotals.money
    : (savedOrder.total ?? itemTotals.money);
  const diamondsTotal = savedOrder.autoSum === true || (savedOrder.autoSum !== false && storedDiamonds === 0 && itemTotals.diamonds > 0)
    ? itemTotals.diamonds
    : (savedOrder.diamondsTotal ?? itemTotals.diamonds);
  const categories = Array.isArray(savedOrder.categories) && savedOrder.categories.length
    ? [...new Set(savedOrder.categories)]
    : savedOrder.category
      ? [savedOrder.category]
      : legacyCategories;
  return {
    ...savedOrder,
    categories,
    category: savedOrder.category || categories[0] || "",
    driveEmail: savedOrder.driveEmail || legacyItems.find((item) => item.driveEmail)?.driveEmail || "",
    total: moneyTotal,
    diamondsTotal,
  };
}

function getOrderCategories(order) {
  if (Array.isArray(order.categories) && order.categories.length) return order.categories;
  return order.category ? [order.category] : [];
}

function getSelectedOrderCategories() {
  return [...document.querySelectorAll(".order-category-option:checked")].map((input) => input.value);
}

function calculateItemTotals(items) {
  return (items || []).reduce((totals, item) => {
    const amount = Math.max(0, Number(item.qty) || 1) * Math.max(0, Number(item.price) || 0);
    if (item.currency === "diamonds") totals.diamonds += amount;
    else totals.money += amount;
    return totals;
  }, { money: 0, diamonds: 0 });
}

function formatDiamonds(amount) {
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 }).format(Number(amount) || 0);
}

function getOrderCurrencyTotals(order) {
  const calculated = calculateItemTotals(order.items);
  const money = Number(order.total ?? calculated.money) || 0;
  const diamonds = Number(order.diamondsTotal ?? calculated.diamonds) || 0;
  const items = order.items || [];
  return {
    money,
    diamonds,
    hasMoney: money > 0 || items.some((item) => item.currency !== "diamonds"),
    hasDiamonds: diamonds > 0 || items.some((item) => item.currency === "diamonds"),
  };
}

function formatItemAmount(item) {
  const amount = (Number(item.qty) || 1) * (Number(item.price) || 0);
  return item.currency === "diamonds" ? `💎 ${formatDiamonds(amount)}` : formatMoney(amount);
}

async function loadOrders() {
  if (window.desktopAPI?.isDesktop) {
    try {
      const diskOrders = await window.desktopAPI.loadOrders();
      if (Array.isArray(diskOrders) && diskOrders.length > 0) {
        return diskOrders;
      }
      // Migrate from localStorage if user previously tested in browser
      const localRaw = localStorage.getItem(STORAGE_KEY);
      if (localRaw) {
        const parsed = JSON.parse(localRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          await window.desktopAPI.saveOrders(parsed);
          return parsed;
        }
      }
      return Array.isArray(diskOrders) ? diskOrders : [];
    } catch {
      return [];
    }
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveOrders() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.orders));
  if (window.desktopAPI?.isDesktop) {
    window.desktopAPI.saveOrders(state.orders).catch((err) => {
      console.error("Error guardando pedidos en disco:", err);
      showToast("No se pudo guardar en el archivo local");
    });
  }
  scheduleCloudSync();
}

function loadTombstones() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TOMBSTONES_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function markDeleted(type, id) {
  const next = { type, id, updatedAt: new Date().toISOString() };
  state.tombstones = [
    ...state.tombstones.filter((item) => !(item.type === type && item.id === id)),
    next,
  ];
  localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(state.tombstones));
}

function getCloudConfig() {
  return window.ARTPEDIDOS_CLOUD_CONFIG || {};
}

function hasCloudConfig() {
  const config = getCloudConfig();
  return Boolean(config.projectUrl?.trim() && config.publishableKey?.trim());
}

function updateCloudUi() {
  const connected = Boolean(state.cloudSession?.accessToken);
  document.getElementById("cloud-login-form")?.classList.toggle("hidden", connected);
  document.getElementById("btn-sign-out-cloud")?.classList.toggle("hidden", !connected);
  const syncButton = document.getElementById("btn-sync-now");
  if (syncButton) syncButton.disabled = !connected || state.syncInProgress;
  if (connected) {
    updateCloudStatus(`Conectado como ${state.cloudSession.user.email}`, "Usa Sincronizar ahora para actualizar los datos de todos tus dispositivos.");
  } else if (!hasCloudConfig()) {
    updateCloudStatus("Falta configurar la cuenta", "Añade la URL y la clave pública del proyecto en cloud-config.js.", "error");
  } else {
    updateCloudStatus("No conectado", "Tus pedidos siguen guardándose en este dispositivo.");
  }
}

function updateCloudStatus(status, message, kind = "") {
  const statusEl = document.getElementById("cloud-status");
  const messageEl = document.getElementById("cloud-sync-message");
  if (statusEl) statusEl.textContent = status;
  if (messageEl) {
    messageEl.textContent = message;
    messageEl.className = `cloud-sync-message ${kind}`;
  }
  const syncButton = document.getElementById("btn-sync-now");
  if (syncButton) syncButton.disabled = !state.cloudSession?.accessToken || state.syncInProgress;
}

function saveCloudSession(session) {
  state.cloudSession = {
    accessToken: session.access_token || session.accessToken,
    refreshToken: session.refresh_token || session.refreshToken,
    expiresAt: session.expires_at ? session.expires_at * 1000 : Date.now() + (Number(session.expires_in) || 3600) * 1000,
    user: session.user,
  };
  localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(state.cloudSession));
  updateCloudUi();
}

async function restoreCloudSession() {
  try {
    const session = JSON.parse(localStorage.getItem(CLOUD_SESSION_KEY) || "null");
    if (!session?.refreshToken || !hasCloudConfig()) return false;
    state.cloudSession = session;
    if (session.expiresAt <= Date.now() + 60_000) await refreshCloudSession();
    updateCloudUi();
    return Boolean(state.cloudSession?.accessToken);
  } catch {
    state.cloudSession = null;
    localStorage.removeItem(CLOUD_SESSION_KEY);
    updateCloudUi();
    return false;
  }
}

async function refreshCloudSession() {
  const config = getCloudConfig();
  const session = state.cloudSession;
  if (!session?.refreshToken) throw new Error("Inicia sesión de nuevo para sincronizar.");
  const response = await fetch(`${config.projectUrl.replace(/\/+$/, "")}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: config.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.msg || result.message || "La sesión venció. Inicia sesión de nuevo.");
  saveCloudSession(result);
}

async function cloudAuthHeaders() {
  if (!state.cloudSession?.accessToken) throw new Error("Inicia sesión para sincronizar.");
  if (state.cloudSession.expiresAt <= Date.now() + 60_000) await refreshCloudSession();
  const config = getCloudConfig();
  return {
    apikey: config.publishableKey,
    Authorization: `Bearer ${state.cloudSession.accessToken}`,
    "Content-Type": "application/json",
  };
}

async function cloudAuthRequest(path, body) {
  const config = getCloudConfig();
  const response = await fetch(`${config.projectUrl.replace(/\/+$/, "")}${path}`, {
    method: "POST",
    headers: { apikey: config.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.msg || result.message || result.error_description || "No se pudo conectar.");
  return result;
}

async function handleCloudLogin(e) {
  e.preventDefault();
  if (!hasCloudConfig()) {
    updateCloudUi();
    return;
  }
  const email = document.getElementById("cloud-email").value.trim();
  const password = document.getElementById("cloud-password").value;
  try {
    const session = await cloudAuthRequest("/auth/v1/token?grant_type=password", { email, password });
    saveCloudSession(session);
    document.getElementById("cloud-password").value = "";
    await syncCloudData();
  } catch (error) {
    updateCloudStatus("No se pudo iniciar sesión", error.message, "error");
  }
}

async function handleCloudSignup() {
  if (!hasCloudConfig()) {
    updateCloudUi();
    return;
  }
  const email = document.getElementById("cloud-email").value.trim();
  const password = document.getElementById("cloud-password").value;
  if (!email || password.length < 8) {
    updateCloudStatus("Revisa tus datos", "Escribe un correo y una contraseña de al menos 8 caracteres.", "error");
    return;
  }
  try {
    const result = await cloudAuthRequest("/auth/v1/signup", { email, password });
    if (result.access_token) {
      saveCloudSession(result);
      await syncCloudData();
    } else {
      updateCloudStatus("Revisa tu correo", "Confirma la cuenta y luego inicia sesión aquí.", "success");
    }
  } catch (error) {
    updateCloudStatus("No se pudo crear la cuenta", error.message, "error");
  }
}

async function signOutCloud() {
  const config = getCloudConfig();
  if (state.cloudSession?.accessToken && hasCloudConfig()) {
    fetch(`${config.projectUrl.replace(/\/+$/, "")}/auth/v1/logout`, {
      method: "POST",
      headers: { apikey: config.publishableKey, Authorization: `Bearer ${state.cloudSession.accessToken}` },
    }).catch(() => {});
  }
  state.cloudSession = null;
  localStorage.removeItem(CLOUD_SESSION_KEY);
  updateCloudUi();
}

function openCloudModal() {
  document.getElementById("cloud-modal").classList.remove("hidden");
  updateCloudUi();
  if (!state.cloudSession) document.getElementById("cloud-email").focus();
}

function closeCloudModal() {
  document.getElementById("cloud-modal").classList.add("hidden");
}

function scheduleCloudSync() {
  if (!state.cloudSession || state.syncInProgress) return;
  clearTimeout(state.syncTimer);
  state.syncTimer = setTimeout(() => syncCloudData({ silent: true }), 1800);
}

function getSnapshotTime(item) {
  return Date.parse(item?.updatedAt || item?.createdAt || 0) || 0;
}

function mergeCloudSnapshots(local, remote) {
  const tombstonesByKey = new Map();
  for (const tombstone of [...(remote.tombstones || []), ...(local.tombstones || [])]) {
    const key = `${tombstone.type}:${tombstone.id}`;
    const current = tombstonesByKey.get(key);
    if (!current || getSnapshotTime(tombstone) >= getSnapshotTime(current)) tombstonesByKey.set(key, tombstone);
  }
  const tombstones = [...tombstonesByKey.values()];
  const mergeItems = (type, localItems, remoteItems) => {
    const itemsById = new Map();
    for (const item of [...(remoteItems || []), ...(localItems || [])]) {
      const current = itemsById.get(item.id);
      if (!current || getSnapshotTime(item) >= getSnapshotTime(current)) itemsById.set(item.id, item);
    }
    return [...itemsById.values()].filter((item) => {
      const deletion = tombstonesByKey.get(`${type}:${item.id}`);
      return !deletion || getSnapshotTime(item) > getSnapshotTime(deletion);
    });
  };
  return {
    orders: mergeItems("order", local.orders, remote.orders),
    tombstones,
  };
}

async function syncCloudData({ silent = false } = {}) {
  if (state.syncInProgress || !state.cloudSession) return;
  if (!hasCloudConfig()) {
    updateCloudUi();
    return;
  }
  state.syncInProgress = true;
  updateCloudStatus("Sincronizando…", "Combinando los cambios de este dispositivo con tu cuenta privada.");
  updateCloudUi();
  try {
    const config = getCloudConfig();
    const headers = await cloudAuthHeaders();
    const baseUrl = config.projectUrl.replace(/\/+$/, "");
    const userId = state.cloudSession.user.id;
    const query = `${baseUrl}/rest/v1/artpedidos_snapshots?select=data&user_id=eq.${encodeURIComponent(userId)}&limit=1`;
    const remoteResponse = await fetch(query, { headers });
    const remoteRows = await remoteResponse.json().catch(() => []);
    if (!remoteResponse.ok) throw new Error(remoteRows.message || "No se pudieron leer los datos en la nube.");

    const localSnapshot = { orders: state.orders, tombstones: state.tombstones };
    const merged = mergeCloudSnapshots(localSnapshot, remoteRows[0]?.data || {});
    state.orders = merged.orders.map(normalizeOrder);
    state.tombstones = merged.tombstones;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.orders));
    localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(state.tombstones));
    if (window.desktopAPI?.isDesktop) await window.desktopAPI.saveOrders(state.orders);
    render();

    const saveResponse = await fetch(`${baseUrl}/rest/v1/artpedidos_snapshots?on_conflict=user_id`, {
      method: "POST",
      headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: userId, data: merged, updated_at: new Date().toISOString() }),
    });
    if (!saveResponse.ok) {
      const issue = await saveResponse.json().catch(() => ({}));
      throw new Error(issue.message || "No se pudieron guardar los cambios en la nube.");
    }
    const syncedAt = new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
    updateCloudStatus(`Sincronizado a las ${syncedAt}`, "Tus cambios están guardados en tu cuenta y disponibles en tus otros dispositivos.", "success");
    if (!silent) showToast("Pedidos sincronizados");
  } catch (error) {
    updateCloudStatus("Sin conexión con la nube", `${error.message} Tus cambios locales se conservan y puedes volver a sincronizar.`, "error");
  } finally {
    state.syncInProgress = false;
    const syncButton = document.getElementById("btn-sync-now");
    if (syncButton) syncButton.disabled = !state.cloudSession?.accessToken;
  }
}

function formatMoney(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML;
}

function sanitizePhoneForWhatsApp(phone) {
  return String(phone || "").replace(/[^\d]/g, "");
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 2600);
}

// Event Bindings
function bindEvents() {
  document.getElementById("btn-new-order").addEventListener("click", () => openModal());
  document.getElementById("btn-empty-new").addEventListener("click", () => openModal());
  document.getElementById("btn-load-demo").addEventListener("click", loadDemoOrders);
  document.getElementById("btn-close-modal").addEventListener("click", closeModal);
  document.getElementById("btn-cancel-modal").addEventListener("click", closeModal);
  document.getElementById("btn-add-item").addEventListener("click", () => addItemRow());
  document.querySelectorAll(".order-category-option").forEach((input) => input.addEventListener("change", updateDriveEmailField));
  document.getElementById("btn-open-cloud").addEventListener("click", openCloudModal);
  document.getElementById("btn-close-cloud").addEventListener("click", closeCloudModal);
  document.getElementById("cloud-login-form").addEventListener("submit", handleCloudLogin);
  document.getElementById("btn-cloud-signup").addEventListener("click", handleCloudSignup);
  document.getElementById("btn-sync-now").addEventListener("click", () => syncCloudData());
  document.getElementById("btn-sign-out-cloud").addEventListener("click", signOutCloud);
  document.getElementById("cloud-modal").addEventListener("click", (e) => {
    if (e.target.id === "cloud-modal") closeCloudModal();
  });

  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !document.getElementById("cloud-modal").classList.contains("hidden")) {
      closeCloudModal();
    }
    if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      closeModal();
    }
  });

  autoSumToggle.addEventListener("change", () => {
    orderTotalInput.readOnly = autoSumToggle.checked;
    orderDiamondsTotalInput.readOnly = autoSumToggle.checked;
    if (autoSumToggle.checked) recalculateTotalFromItems();
  });


  orderForm.addEventListener("submit", handleSaveOrder);

  document.getElementById("status-tabs").addEventListener("click", (e) => {
    const tab = e.target.closest(".tab");
    if (!tab) return;
    state.filterStatus = tab.dataset.status;
    document.querySelectorAll(".tab").forEach((t) => {
      t.classList.toggle("active", t === tab);
      t.setAttribute("aria-selected", String(t === tab));
    });
    render();
  });

  document.getElementById("search-input").addEventListener("input", (e) => {
    state.search = e.target.value.trim().toLowerCase();
    render();
  });

  document.getElementById("sort-select").addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    render();
  });

  document.getElementById("category-filter").addEventListener("change", (e) => {
    state.filterCategory = e.target.value;
    render();
  });

  document.getElementById("btn-data-folder")?.addEventListener("click", () => {
    window.desktopAPI?.openDataFolder();
  });

  ordersContainer.addEventListener("click", handleCardClick);
  ordersContainer.addEventListener("change", handleCardChange);
}

// Modal & Form Logic
function openModal(order = null) {
  orderForm.reset();
  itemsListEl.innerHTML = "";

  if (order) {
    modalTitle.textContent = `Editar pedido de ${order.clientName}`;
    document.getElementById("order-id").value = order.id;
    document.getElementById("client-name").value = order.clientName;
    document.getElementById("client-phone").value = order.clientPhone;
    const selectedCategories = getOrderCategories(order);
    document.querySelectorAll(".order-category-option").forEach((input) => {
      input.checked = selectedCategories.includes(input.value);
    });
    document.getElementById("order-drive-email").value = order.driveEmail || "";
    updateDriveEmailField();
    document.getElementById("order-status").value = order.status || "pendiente";
    document.getElementById("order-channel").value = order.channel || "";
    document.getElementById("order-notes").value = order.notes || "";

    const items = Array.isArray(order.items) && order.items.length ? order.items : [{ name: "", qty: 1, price: order.total || 0 }];
    items.forEach((it) => addItemRow(it));

    const itemsSum = calculateItemTotals(items);
    const matchesSum = Math.abs(itemsSum.money - Number(order.total || 0)) < 0.01
      && Math.abs(itemsSum.diamonds - Number(order.diamondsTotal || 0)) < 0.01;
    autoSumToggle.checked = matchesSum;
    orderTotalInput.readOnly = matchesSum;
    orderDiamondsTotalInput.readOnly = matchesSum;
    orderTotalInput.value = order.total ?? 0;
    orderDiamondsTotalInput.value = order.diamondsTotal ?? itemsSum.diamonds;
  } else {
    modalTitle.textContent = "Nuevo pedido de arte";
    document.getElementById("order-id").value = "";
    document.querySelectorAll(".order-category-option").forEach((input) => { input.checked = false; });
    document.getElementById("order-drive-email").value = "";
    updateDriveEmailField();
    autoSumToggle.checked = true;
    orderTotalInput.readOnly = true;
    orderDiamondsTotalInput.readOnly = true;
    orderTotalInput.value = 0;
    orderDiamondsTotalInput.value = 0;
    addItemRow();
  }

  modal.classList.remove("hidden");
  document.getElementById("client-name").focus();
}

function closeModal() {
  modal.classList.add("hidden");
}

function updateDriveEmailField() {
  const isDrive = getSelectedOrderCategories().includes("Drive");
  document.getElementById("drive-email-field").classList.toggle("hidden", !isDrive);
  document.getElementById("order-drive-email").required = isDrive;
}

function addItemRow(item = { name: "", category: "", driveEmail: "", qty: 1, price: "" }) {
  const row = document.createElement("div");
  row.className = "item-row";
  row.dataset.category = item.category || "";
  row.dataset.driveEmail = item.driveEmail || "";
  row.innerHTML = `
    <input type="text" class="item-name" placeholder="Qué pidió (ej: Retrato acuarela A4)" value="${escapeHtml(item.name)}" required />
    <select class="item-currency" aria-label="Moneda del artículo">
      <option value="money" ${item.currency === "diamonds" ? "" : "selected"}>💵 Dinero</option>
      <option value="diamonds" ${item.currency === "diamonds" ? "selected" : ""}>💎 Diamantes</option>
    </select>
    <input type="number" class="item-qty-input" min="1" step="1" value="${item.qty ?? 1}" title="Cantidad" required />
    <input type="number" class="item-price-input" min="0" step="0.01" placeholder="Precio" value="${item.price ?? ""}" title="Precio unitario" required />
    <button type="button" class="icon-btn btn-remove-item" title="Quitar ítem">🗑️</button>
  `;

  row.querySelector(".btn-remove-item").addEventListener("click", () => {
    if (itemsListEl.children.length > 1) {
      row.remove();
      if (autoSumToggle.checked) recalculateTotalFromItems();
    } else {
      showToast("El pedido debe tener al menos un ítem");
    }
  });

  row.querySelectorAll(".item-qty-input, .item-price-input").forEach((input) => {
    input.addEventListener("input", () => {
      if (autoSumToggle.checked) recalculateTotalFromItems();
    });
  });
  row.querySelector(".item-currency").addEventListener("change", () => {
    if (autoSumToggle.checked) recalculateTotalFromItems();
  });

  itemsListEl.appendChild(row);
  if (autoSumToggle.checked) recalculateTotalFromItems();
}

function collectItemsFromForm() {
  const rows = [...itemsListEl.querySelectorAll(".item-row")];
  return rows
    .map((row) => ({
      name: row.querySelector(".item-name").value.trim(),
      category: row.dataset.category,
      driveEmail: row.dataset.driveEmail,
      currency: row.querySelector(".item-currency").value,
      qty: Math.max(1, Number(row.querySelector(".item-qty-input").value) || 1),
      price: Math.max(0, Number(row.querySelector(".item-price-input").value) || 0),
    }))
    .filter((item) => item.name.length > 0);
}

function recalculateTotalFromItems() {
  const rows = [...itemsListEl.querySelectorAll(".item-row")];
  const totals = calculateItemTotals(rows.map((row) => ({
    qty: row.querySelector(".item-qty-input").value,
    price: row.querySelector(".item-price-input").value,
    currency: row.querySelector(".item-currency").value,
  })));
  orderTotalInput.value = Number(totals.money.toFixed(2));
  orderDiamondsTotalInput.value = Number(totals.diamonds.toFixed(2));
}

function handleSaveOrder(e) {
  e.preventDefault();
  const id = document.getElementById("order-id").value;
  const categories = getSelectedOrderCategories();
  if (categories.length === 0) {
    showToast("Elige al menos una categoría para el pedido");
    return;
  }
  const items = collectItemsFromForm();
  if (items.length === 0) {
    showToast("Agregá al menos un ítem en 'Qué pidió'");
    return;
  }

  const total = Math.max(0, Number(orderTotalInput.value) || 0);
  const diamondsTotal = Math.max(0, Number(orderDiamondsTotalInput.value) || 0);
  const now = new Date().toISOString();

  const existing = id ? state.orders.find((o) => o.id === id) : null;
  const orderData = {
    id: id || crypto.randomUUID?.() || `ord_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
    clientName: document.getElementById("client-name").value.trim(),
    clientPhone: document.getElementById("client-phone").value.trim(),
    category: categories[0],
    categories,
    driveEmail: categories.includes("Drive") ? document.getElementById("order-drive-email").value.trim() : "",
    items,
    total,
    diamondsTotal,
    autoSum: autoSumToggle.checked,
    status: document.getElementById("order-status").value,
    deliveryDate: existing?.deliveryDate || "",
    channel: document.getElementById("order-channel").value.trim(),
    notes: document.getElementById("order-notes").value.trim(),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };

  if (existing) {
    const idx = state.orders.findIndex((o) => o.id === id);
    state.orders[idx] = orderData;
    showToast("Pedido actualizado");
  } else {
    state.orders.unshift(orderData);
    showToast("Pedido guardado");
  }

  saveOrders();
  closeModal();
  render();
}

// Card Actions
function handleCardClick(e) {
  const card = e.target.closest(".order-card");
  if (!card) return;
  const id = card.dataset.id;
  const order = state.orders.find((o) => o.id === id);
  if (!order) return;

  if (e.target.closest(".btn-edit")) {
    openModal(order);
  } else if (e.target.closest(".btn-duplicate")) {
    const copy = {
      ...structuredClone(order),
      id: crypto.randomUUID?.() || `ord_${Date.now()}`,
      status: "pendiente",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.orders.unshift(copy);
    saveOrders();
    render();
    showToast(`Pedido de ${order.clientName} duplicado`);
  } else if (e.target.closest(".btn-copy-summary")) {
    copySummary(order);
  } else if (e.target.closest(".btn-delete")) {
    if (confirm(`¿Eliminar el pedido de ${order.clientName}?`)) {
      markDeleted("order", id);
      state.orders = state.orders.filter((o) => o.id !== id);
      saveOrders();
      render();
      showToast("Pedido eliminado");
    }
  }
}

function handleCardChange(e) {
  const select = e.target.closest(".status-select-inline");
  if (!select) return;
  const card = e.target.closest(".order-card");
  const order = state.orders.find((o) => o.id === card?.dataset.id);
  if (!order) return;

  order.status = select.value;
  order.updatedAt = new Date().toISOString();
  saveOrders();
  render();
  showToast(`Estado actualizado a ${STATUS_LABELS[order.status]}`);
}

function buildOrderMessage(order) {
  const totals = getOrderCurrencyTotals(order);
  const itemsText = order.items
    .map((it) => `• ${it.qty}x ${it.name}${it.category ? ` [${it.category}]` : ""}${it.category === "Drive" && it.driveEmail ? ` — correo: ${it.driveEmail}` : ""} (${formatItemAmount(it)})`)
    .join("\n");
  return [
    `¡Hola ${order.clientName}! Te paso el resumen de tu pedido de arte 🎨:`,
    getOrderCategories(order).length ? `Categorías: ${getOrderCategories(order).join(" + ")}` : null,
    getOrderCategories(order).includes("Drive") && order.driveEmail ? `Correo de Drive: ${order.driveEmail}` : null,
    itemsText,
    totals.hasMoney ? `Total en dinero: ${formatMoney(totals.money)}` : null,
    totals.hasDiamonds ? `Total en diamantes: 💎 ${formatDiamonds(totals.diamonds)}` : null,
    order.deliveryDate ? `Fecha estimada de entrega: ${formatDateShort(order.deliveryDate)}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

async function copySummary(order) {
  const text = buildOrderMessage(order);
  try {
    await navigator.clipboard.writeText(text);
    showToast("Resumen copiado para pegar en WhatsApp");
  } catch {
    showToast("No se pudo copiar automáticamente");
  }
}

// Rendering
function render() {
  renderStats();
  renderCounts();

  const filtered = getFilteredAndSortedOrders();
  ordersContainer.innerHTML = "";

  if (filtered.length === 0) {
    emptyState.classList.remove("hidden");
    const isDefaultView = state.filterStatus === "por-entregar";
    const title = emptyState.querySelector("h2");
    const description = emptyState.querySelector("p");
    title.textContent = state.filterCategory === "__uncategorized__" ? "No hay pedidos sin categoría" : state.filterCategory ? `No hay pedidos de ${state.filterCategory}` : isDefaultView ? "No hay pedidos por entregar" : state.filterStatus === "entregado" ? "Todavía no hay pedidos entregados" : "Todavía no hay pedidos aquí";
    description.textContent = state.filterCategory ? "Prueba otra categoría o edita un pedido para cambiar su categoría." : isDefaultView ? "Los pedidos nuevos aparecerán aquí hasta que los marques como entregados." : "Cuando cambies el estado de un pedido a Entregado, lo encontrarás en esta lista.";
    document.getElementById("btn-load-demo").classList.toggle("hidden", state.orders.length > 0 || state.filterStatus !== "todos" || Boolean(state.filterCategory));
    return;
  }

  emptyState.classList.add("hidden");
  const fragment = document.createDocumentFragment();
  filtered.forEach((order) => fragment.appendChild(createOrderCard(order)));
  ordersContainer.appendChild(fragment);
}

function getFilteredAndSortedOrders() {
  const q = state.search;
  const filtered = state.orders.filter((order) => {
    if (state.filterStatus === "por-entregar" && !["pendiente", "proceso", "listo"].includes(order.status)) return false;
    if (state.filterStatus === "entregado" && order.status !== "entregado") return false;
    const orderCategories = getOrderCategories(order);
    const itemCategories = (order.items || []).map((item) => item.category).filter(Boolean);
    if (state.filterCategory === "__uncategorized__" && (orderCategories.length || itemCategories.length)) return false;
    if (state.filterCategory && state.filterCategory !== "__uncategorized__" && !orderCategories.includes(state.filterCategory) && !itemCategories.includes(state.filterCategory)) return false;
    if (!q) return true;
    const haystack = [
      order.clientName,
      order.clientPhone,
      order.channel,
      order.notes,
      ...orderCategories,
      order.driveEmail,
      ...(order.items || []).flatMap((i) => [i.name, i.category, i.driveEmail]),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (state.sortBy) {
      case "delivery":
        if (!a.deliveryDate && !b.deliveryDate) return 0;
        if (!a.deliveryDate) return 1;
        if (!b.deliveryDate) return -1;
        return a.deliveryDate.localeCompare(b.deliveryDate);
      case "total-desc":
        return (b.total || 0) - (a.total || 0);
      case "total-asc":
        return (a.total || 0) - (b.total || 0);
      case "name":
        return a.clientName.localeCompare(b.clientName, "es");
      case "newest":
      default:
        return (b.createdAt || "").localeCompare(a.createdAt || "");
    }
  });
  return sorted;
}

function renderStats() {
  const validOrders = state.orders.filter((o) => o.status !== "cancelado");
  const pending = validOrders.filter((o) => o.status === "pendiente").length;
  const inProgress = validOrders.filter((o) => o.status === "proceso").length;
  const ready = validOrders.filter((o) => o.status === "listo").length;
  const delivered = validOrders.filter((o) => o.status === "entregado").length;
  const totalBilled = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalDiamonds = validOrders.reduce((sum, o) => sum + (Number(o.diamondsTotal) || 0), 0);
  const diamondOrders = validOrders.filter((order) => Number(order.diamondsTotal) > 0 || (order.items || []).some((item) => item.currency === "diamonds")).length;

  document.getElementById("stat-active").textContent = pending + inProgress + ready;
  document.getElementById("stat-active-detail").textContent = `${pending} pendientes · ${inProgress} en proceso · ${ready} listos`;
  document.getElementById("stat-delivered").textContent = delivered;
  document.getElementById("stat-total").textContent = formatMoney(totalBilled);
  document.getElementById("stat-orders-count").textContent = `${validOrders.length} pedidos válidos`;
  document.getElementById("stat-diamonds").textContent = `💎 ${formatDiamonds(totalDiamonds)}`;
  document.getElementById("stat-diamonds-orders").textContent = `${diamondOrders} ${diamondOrders === 1 ? "pedido" : "pedidos"} con diamantes`;
}

function renderCounts() {
  const counts = {
    todos: state.orders.length,
    "por-entregar": state.orders.filter((o) => ["pendiente", "proceso", "listo"].includes(o.status)).length,
    entregado: state.orders.filter((o) => o.status === "entregado").length,
  };
  Object.entries(counts).forEach(([key, val]) => {
    const el = document.getElementById(`cnt-${key}`);
    if (el) el.textContent = val;
  });
}

function formatDateShort(isoDate) {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return new Date(isoDate).toLocaleDateString("es-AR");
  return `${d}/${m}/${y}`;
}

function isOverdue(order) {
  if (!order.deliveryDate) return false;
  if (order.status === "entregado" || order.status === "cancelado") return false;
  const today = new Date().toISOString().slice(0, 10);
  return order.deliveryDate < today;
}

function createOrderCard(order) {
  const card = document.createElement("article");
  card.className = "order-card";
  card.dataset.id = order.id;

  const totals = getOrderCurrencyTotals(order);

  const waDigits = sanitizePhoneForWhatsApp(order.clientPhone);
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(buildOrderMessage(order))}`
    : null;

  const itemsHtml = (order.items || [])
    .map(
      (it) => `
      <li>
        <span class="item-main"><span><span class="item-qty">${it.qty}x</span> ${escapeHtml(it.name)}</span>${it.category ? `<span class="category-pill">${escapeHtml(it.category)}</span>` : ""}${it.category === "Drive" && it.driveEmail ? `<span class="drive-email">Drive: ${escapeHtml(it.driveEmail)}</span>` : ""}</span>
        <span class="item-price">${formatItemAmount(it)}</span>
      </li>`
    )
    .join("");

  const statusOptions = Object.entries(STATUS_LABELS)
    .map(
      ([val, label]) =>
        `<option value="${val}" ${order.status === val ? "selected" : ""}>${label}</option>`
    )
    .join("");

  const overdue = isOverdue(order);

  card.innerHTML = `
    <div class="card-top">
      <div class="client-info">
        <h3>${escapeHtml(order.clientName)}</h3>
        <div class="client-phone">
          <span>📞 ${escapeHtml(order.clientPhone)}</span>
          ${order.channel ? `<span class="channel-pill">${escapeHtml(order.channel)}</span>` : ""}
        </div>
        <div class="order-labels">
          ${getOrderCategories(order).map((category) => `<span class="category-pill">${escapeHtml(category)}</span>`).join("")}
          ${getOrderCategories(order).includes("Drive") && order.driveEmail ? `<span class="drive-email-pill">${escapeHtml(order.driveEmail)}</span>` : ""}
        </div>
      </div>

      <select class="status-select-inline badge-${order.status}" aria-label="Cambiar estado">
        ${statusOptions}
      </select>
    </div>

    <div class="card-items">
      <div class="card-items-title">Qué pidió</div>
      <ul>${itemsHtml}</ul>
    </div>

    ${order.notes ? `<p class="card-notes">📝 ${escapeHtml(order.notes)}</p>` : ""}

    <div class="card-totals">
      ${totals.hasMoney ? `<div class="total-main"><span>Total en dinero</span><strong>${formatMoney(totals.money)}</strong></div>` : ""}
      ${totals.hasDiamonds ? `<div class="total-main"><span>Total en diamantes</span><strong>💎 ${formatDiamonds(totals.diamonds)}</strong></div>` : ""}
    </div>

    <div class="card-dates">
      <span>Cargado: ${new Date(order.createdAt).toLocaleDateString("es-AR")}</span>
      ${
        order.deliveryDate
          ? `<span class="${overdue ? "overdue" : ""}">${overdue ? "⚠️ Vencido:" : "Entrega:"} ${formatDateShort(order.deliveryDate)}</span>`
          : "<span>Sin fecha límite</span>"
      }
    </div>

    <div class="card-actions">
      ${
        waHref
          ? `<a class="btn btn-small btn-whatsapp" href="${waHref}" target="_blank" rel="noopener">💬 WhatsApp</a>`
          : ""
      }
      <button type="button" class="btn btn-small btn-ghost btn-copy-summary">📋 Copiar</button>
      <button type="button" class="btn btn-small btn-ghost btn-edit">✏️ Editar</button>
      <button type="button" class="btn btn-small btn-ghost btn-duplicate" title="Duplicar pedido">📄</button>
      <button type="button" class="btn btn-small btn-ghost btn-danger btn-delete" title="Eliminar pedido">🗑️</button>
    </div>
  `;

  return card;
}

// Demo Data
function loadDemoOrders() {
  const today = new Date();
  const addDays = (days) => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };

  state.orders = [
    {
      id: "demo-1",
      clientName: "Valentina Gómez",
      clientPhone: "+54 9 11 4521-8890",
      items: [
        { name: "Retrato en acuarela 30x40cm", qty: 1, price: 32000 },
        { name: "Marco de madera natural", qty: 1, price: 9500 },
      ],
      total: 41500,
      status: "proceso",
      deliveryDate: addDays(4),
      channel: "Instagram @valen.g",
      notes: "Fondo celeste pastel, agregar dedicatoria atrás.",
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "demo-2",
      clientName: "Mateo Rojas",
      clientPhone: "+54 9 351 612-3340",
      items: [
        { name: "Pack 3 prints botánicos A5", qty: 2, price: 6500 },
        { name: "Stickers holográficos", qty: 5, price: 900 },
      ],
      total: 17500,
      status: "listo",
      deliveryDate: addDays(1),
      channel: "WhatsApp",
      notes: "Retira por el taller a la tarde.",
      createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "demo-3",
      clientName: "Camila Duarte",
      clientPhone: "+54 9 11 3309-1122",
      items: [
        { name: "Ilustración digital mascota (archivo HD)", qty: 1, price: 24000 },
      ],
      total: 24000,
      status: "pendiente",
      deliveryDate: addDays(7),
      channel: "Feria de diseño",
      notes: "Mandó fotos de referencia de su gato siamés.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  saveOrders();
  render();
  showToast("Ejemplos cargados");
}

init();


