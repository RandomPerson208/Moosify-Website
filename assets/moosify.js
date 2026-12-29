const services = {
  phones: {
    title: "Orange Phone Shop",
    copy: "Browse bright orange phones, matching cases, and friendly setup help. Moosify partnered with Orange for OPhone sales, setup, and service. Open the online phone trial before checkout to try apps and see each model's real limitations.",
    image: "url('/assets/phone-shop.svg')",
    products: [
      { id: "ophone-o1", name: "OPhone O1", description: "Classic Orange-partnered phone supporting PineappleOS 1 through 3.", price: 199 },
      { id: "ophone-o2", name: "OPhone O2", description: "Compact OPhone with Orange setup and pocket-sized power.", price: 249 },
      { id: "ophone-o3", name: "OPhone O3", description: "Daily driver OPhone with an online camera and app trial.", price: 299 },
      { id: "ophone-o4", name: "OPhone O4", description: "Wide-screen OPhone with Orange setup and three PineappleOS releases.", price: 349 },
      { id: "ophone-o5", name: "OPhone O5", description: "Creator OPhone tuned for photos, video, and cloud sync.", price: 449 },
      { id: "ophone-o6", name: "OPhone O6", description: "Top OPhone model supporting PineappleOS 6 through 8.", price: 599 }
    ]
  },
  donuts: {
    title: "Ishaan's Donuts",
    copy: "Order glazed classics, rainbow sprinkles, and the Triple Chocolate Shelf Special. The form is intentionally simple because donuts should not require a committee.",
    image: "url('/assets/donuts.svg')",
    products: [
      { id: "donut-sprinkle", name: "Rainbow Sprinkle Box", description: "Six soft donuts to share.", price: 18 },
      { id: "donut-chocolate", name: "Triple Chocolate Stack", description: "Rich chocolate donuts for serious snack missions.", price: 22 },
      { id: "donut-party", name: "Shelf Party Dozen", description: "Twelve assorted donuts with extra napkins.", price: 34 }
    ]
  },
  airlines: {
    title: "Moosify Airlines",
    copy: "Book cloud-soft routes with snack service, cozy seats, and a tiny co-pilot for every passenger. Destinations include everywhere the shelf can imagine.",
    image: "url('/assets/plane.svg')",
    products: [
      { id: "air-cloud", name: "Cloud Hopper Ticket", description: "One cozy round-trip pretend flight.", price: 59 },
      { id: "air-snack", name: "Snack Class Upgrade", description: "Extra legroom, juice box, and plush blanket.", price: 29 },
      { id: "air-world", name: "World Tour Pass", description: "A full itinerary with souvenir sticker.", price: 149 }
    ]
  },
  cellplans: {
    title: "Moosify Cell Plans",
    copy: "Compare unlimited talk, text, and data options with a plan family that keeps the copy readable and the pricing imaginary.",
    image: "url('/assets/cell-tower.svg')",
    products: [
      { id: "cell-tiny", name: "Tiny Text Plan", description: "Calls, texts, and tiny messages for one plush.", price: 12 },
      { id: "cell-unlimited", name: "Unlimited Moose 5G", description: "Unlimited data for memes, maps, and shelf calls.", price: 35 },
      { id: "cell-family", name: "Family Plan", description: "Five lines, shared data, and free setup.", price: 89 }
    ]
  }
};

// Presents opened on the Christmas homepage. The cart takes them, the shop never lists them.
const freebies = [
  { id: "gift-ophone-o1", name: "OPhone O1 (Used)", description: "Somebody's old phone.", price: 0 },
  { id: "gift-donut", name: "Donut (Stale)", description: "One donut, a while ago.", price: 0 }
];

const moosifyConfig = window.MOOSIFY_CONFIG || {};
const CURRENT_CHAT_STATUS = moosifyConfig.chatStatus || "up";
const API_URL = moosifyConfig.apiUrl || "";
const GOOGLE_CLIENT_ID = (moosifyConfig.googleClientId && !moosifyConfig.googleClientId.includes("PLACEHOLDER"))
  ? moosifyConfig.googleClientId
  : "";
const homeView = document.querySelector('[data-view="home"]');
const detailView = document.querySelector('[data-view="detail"]');
const chatView = document.querySelector('[data-view="chat"]');
const productsView = document.querySelector('[data-view="products"]');
const shopView = document.querySelector('[data-view="shop"]');
const featuresView = document.querySelector('[data-view="features"]');
const playroomView = document.querySelector('[data-view="playroom"]'); // only on the playroom's own pages
const primaryViews = [homeView, detailView, chatView, productsView, shopView, featuresView, playroomView];
const detailTitle = document.querySelector('[data-detail-title]');
const detailCopy = document.querySelector('[data-detail-copy]');
const detailVisual = document.querySelector('[data-detail-visual]');
const productList = document.querySelector("[data-product-list]");
function loadChatHistory() {
  try {
    const raw = localStorage.getItem("moosify-chat-history");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry) =>
      entry && typeof entry.role === "string" && ["user", "assistant"].includes(entry.role) &&
      typeof entry.content === "string" && entry.content.length > 0 && entry.content.length <= 2000
    ).slice(-40);
  } catch (error) {
    try { localStorage.removeItem("moosify-chat-history"); } catch {}
    return [];
  }
}

let savedChatHistory = loadChatHistory();
const chatHistory = savedChatHistory.slice(-40);
const pageChatLog = document.querySelector('[data-chat-log-page]');
function loadCart() {
  try {
    const raw = localStorage.getItem("moosify-cart");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) =>
      item && typeof item.id === "string" && typeof item.name === "string" &&
      typeof item.price === "number" && item.price >= 0 &&
      Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100
    );
  } catch (error) {
    try { localStorage.removeItem("moosify-cart"); } catch {}
    return [];
  }
}

// Rebuild the saved cart from the catalog so prices are today's prices and names are
// ours, never whatever was sitting in localStorage. Unknown products are dropped.
const cart = new Map();
for (const saved of loadCart()) {
  const product = findProduct(saved.id);
  if (product) cart.set(product.id, { ...product, quantity: saved.quantity });
}

// ---------------------------------------------------------------------------
// Saved account data. When someone is logged in and the Worker has its
// database, chat, cart and orders are also stored on their account.
// ---------------------------------------------------------------------------
const SESSION_KEY = "moosify-session-token";
let accountSync = false;
let cartSyncTimer;

function apiBase() {
  return (API_URL && API_URL.trim() !== "" && !API_URL.includes("__API_URL_PLACEHOLDER__"))
    ? API_URL.replace(/\/$/, "")
    : "";
}

function getSessionToken() {
  try { return localStorage.getItem(SESSION_KEY) || ""; } catch { return ""; }
}

async function accountFetch(path, { method = "GET", body } = {}) {
  const token = getSessionToken();
  if (!token) throw new Error("Not logged in");
  const response = await fetch(`${apiBase()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  if (response.status === 401) {
    expireSession();
    throw new Error("Session ended");
  }
  if (!response.ok) throw new Error(`Account request failed (${response.status})`);
  return response.json();
}

// The session ran out while this page was open. Stop syncing, forget the token, and show
// "Sign in again" so the visitor knows changes now stay on this device.
let sessionExpired = false;

function expireSession() {
  accountSync = false;
  clearTimeout(cartSyncTimer);
  try { localStorage.removeItem(SESSION_KEY); } catch {}
  sessionExpired = true;
  setNavAuthState(false, "");
  announceCart("Your session ended. Changes are saved on this device only. Sign in again to keep saving.");
}

function cartPayload() {
  return Array.from(cart.values()).map(({ id, name, price, quantity }) => ({ id, name, price, quantity }));
}

async function pushCart() {
  clearTimeout(cartSyncTimer);
  cartSyncTimer = undefined;
  if (!accountSync) return;
  try {
    await accountFetch("/api/me/cart", { method: "PUT", body: { items: cartPayload() } });
  } catch (error) {
    console.error("Could not save cart", error);
  }
}

function scheduleCartSync() {
  if (!accountSync) return;
  clearTimeout(cartSyncTimer);
  cartSyncTimer = setTimeout(pushCart, 500);
}

// Pull chat and cart from the account. On a fresh login the guest cart and
// guest chat are merged in so nothing the visitor already did is lost.
async function loadAccountData({ mergeGuest }) {
  const data = await accountFetch("/api/me/data");

  const guestChat = chatHistory.slice();
  if (data.chat.length > 0) {
    chatHistory.length = 0;
    chatHistory.push(...data.chat);
  } else if (mergeGuest && guestChat.length > 0) {
    for (let i = 0; i < guestChat.length; i += 10) {
      await accountFetch("/api/me/chat", { method: "POST", body: { messages: guestChat.slice(i, i + 10) } });
    }
  }
  saveChatHistory();
  renderSavedChat();

  const merged = new Map();
  for (const saved of data.cart) merged.set(saved.id, saved.quantity);
  if (mergeGuest) {
    for (const guest of cart.values()) {
      merged.set(guest.id, Math.min(100, (merged.get(guest.id) || 0) + guest.quantity));
    }
  }
  cart.clear();
  for (const [id, quantity] of merged) {
    const product = findProduct(id); // only real catalog products, with today's prices
    if (product) cart.set(id, { ...product, quantity });
  }
  saveCart();
  renderCart();
  if (mergeGuest) await pushCart();
  await loadOrders();
}

function renderOrderHistory(orders) {
  const box = document.querySelector("[data-order-history]");
  const list = document.querySelector("[data-order-list]");
  if (!box || !list) return;
  box.hidden = !accountSync;
  list.replaceChildren(...orders.map((order) => {
    const entry = document.createElement("div");
    entry.className = "order-entry";
    const head = document.createElement("strong");
    head.textContent = `Order #${order.id} · ${formatMoney(order.total)}`;
    const when = document.createElement("small");
    when.textContent = new Date(order.createdAt).toLocaleString();
    const lines = document.createElement("div");
    lines.textContent = order.items.map((item) => `${item.quantity} x ${item.name}`).join(", ");
    entry.append(head, when, lines);
    return entry;
  }));
  if (orders.length === 0) list.textContent = "No orders yet.";
}

async function loadOrders() {
  if (!accountSync) return renderOrderHistory([]);
  try {
    renderOrderHistory((await accountFetch("/api/orders")).orders);
  } catch (error) {
    console.error("Could not load orders", error);
  }
}
let activeServiceKey = "phones";
const ophoneModels = [
  { id: "O1", name: "OPhone O1", front: "Ophones/O1/O1 Front.jpg", back: "Ophones/O1/O1 Back.jpg", note: "starter model", osIds: ["pineappleos-1", "pineappleos-2", "pineappleos-3"] },
  { id: "O2", name: "OPhone O2", front: "Ophones/O2/O2 Front.jpg", back: "Ophones/O2/O2 Back.jpg", note: "compact model", osIds: ["pineappleos-2", "pineappleos-3", "pineappleos-4"] },
  { id: "O3", name: "OPhone O3", front: "Ophones/O3/O3 Front.jpg", back: "Ophones/O3/O3 Back.jpg", note: "daily driver", osIds: ["pineappleos-3", "pineappleos-4", "pineappleos-5"] },
  { id: "O4", name: "OPhone O4", front: "Ophones/O4/O4 Front.jpg", back: "Ophones/O4/SCN20250513171658543.jpg", note: "wide-screen model", osIds: ["pineappleos-4", "pineappleos-5", "pineappleos-6"] },
  { id: "O5", name: "OPhone O5", front: "Ophones/O5/O5 Front.jpg", back: "Ophones/O5/O5 Back.jpg", note: "creator model", osIds: ["pineappleos-5", "pineappleos-6", "pineappleos-7"] },
  { id: "O6", name: "OPhone O6", front: "Ophones/O6/O6 Front.jpg", back: "Ophones/O6/O6 Back.jpg", note: "flagship model", osIds: ["pineappleos-6", "pineappleos-7", "pineappleos-8"] }
];
const ophoneOSes = [
  { id: "pineappleos-1", name: "PineappleOS 1" },
  { id: "pineappleos-2", name: "PineappleOS 2" },
  { id: "pineappleos-3", name: "PineappleOS 3" },
  { id: "pineappleos-4", name: "PineappleOS 4" },
  { id: "pineappleos-5", name: "PineappleOS 5" },
  { id: "pineappleos-6", name: "PineappleOS 6" },
  { id: "pineappleos-7", name: "PineappleOS 7" },
  { id: "pineappleos-8", name: "PineappleOS 8" }
];
const ophoneTrialApps = [
  { id: "home", name: "Home screen", badge: "HOME" },
  { id: "camera", name: "Camera", badge: "CAM" },
  { id: "calls", name: "Orange Calls", badge: "CALL" },
  { id: "store", name: "Moosify Store", badge: "SHOP" },
  { id: "game", name: "Cloud Game", badge: "PLAY" },
  { id: "settings", name: "Settings", badge: "OS" }
];
const ophoneTrialProblems = {
  O1: {
    camera: ["watch", "The camera works, but low-light photos look grainy."],
    calls: ["limited", "Calls work on Orange 4G. This model does not have 5G hardware."],
    game: ["limited", "Cloud Game runs only on low graphics and may stutter in busy scenes."],
    settings: ["watch", "Storage settings take a few seconds to open on PineappleOS 3."]
  },
  O2: {
    camera: ["watch", "The camera opens slowly on PineappleOS 4, then works normally."],
    game: ["watch", "Cloud Game is playable on medium graphics, but frame rate can dip."],
    settings: ["watch", "The battery page can briefly freeze after an OS update."]
  },
  O3: {
    calls: ["watch", "Orange 5G may need one airplane-mode toggle after changing SIMs."],
    store: ["watch", "The Store may need a refresh after updating to PineappleOS 5."],
    game: ["watch", "Long game sessions drain the battery quickly."]
  },
  O4: {
    home: ["watch", "Home animations are less smooth on PineappleOS 6."],
    camera: ["watch", "The wide camera preview crops a little near the edges."],
    settings: ["watch", "The storage chart takes a moment to draw."]
  },
  O5: {
    calls: ["watch", "Orange eSIM setup needs one restart before 5G appears."],
    game: ["watch", "Cloud Game runs smoothly, but the phone gets warm during long sessions."],
    settings: ["watch", "PineappleOS 7 uses more battery with the always-on display enabled."]
  },
  O6: {
    camera: ["watch", "Portrait preview can blur fine hair against a bright background."],
    store: ["watch", "Large app downloads pause when battery saver is on."],
    settings: ["watch", "The battery graph may load slowly on PineappleOS 8."]
  }
};
// Chat status: if set to "down" disable chat UI
if (CURRENT_CHAT_STATUS === "down") {
  const chatForm = document.querySelector("[data-chat-form-page]");
  if (chatForm) {
    chatForm.querySelectorAll("input, button").forEach((el) => { el.disabled = true; });
    const chatInput = chatForm.querySelector("[data-chat-input-page]");
    if (chatInput) chatInput.placeholder = "Moosy chat is offline. Check back soon!";
  }
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function hidePrimaryViews() {
  primaryViews.forEach((view) => {
    if (view) view.hidden = true;
  });
}

function renderRoutePages() {
  const allProducts = document.querySelector("[data-all-products]");
  const shopGrid = document.querySelector("[data-shop-grid]");
  const iconNames = { phones: "smartphone", donuts: "circle-dot", airlines: "plane", cellplans: "radio-tower" };

  allProducts.innerHTML = Object.entries(services).map(([serviceKey, service]) => `
    <section class="catalog-group">
      <h2 class="brand-font">${service.title}</h2>
      ${service.products.map((product) => `
        <article class="product-row">
          <div><h3>${product.name}</h3><p>${product.description}</p><span class="product-price">${formatMoney(product.price)}</span></div>
          <button class="button orange" type="button" data-add-product="${product.id}" aria-label="Add ${product.name} to cart"><i class="icon" data-lucide="plus"></i>Add</button>
        </article>
      `).join("")}
    </section>
  `).join("");

  const servicePaths = { phones: "phones", donuts: "donuts", airlines: "airlines", cellplans: "cell-plans" };
  shopGrid.innerHTML = Object.entries(services).map(([serviceKey, service]) => {
    const image = service.image.replace(/^url\(['"]?|['"]?\)$/g, "");
    return `
      <a class="service-card" href="/shop/${servicePaths[serviceKey]}/">
        <img class="service-photo" src="${image}" alt="${service.title}">
        <span class="service-content">
          <span class="service-icon"><i class="icon" data-lucide="${iconNames[serviceKey]}"></i></span>
          <h3>${service.title}</h3>
          <p>${service.copy}</p>
          <span class="learn-more">Open shop <i class="icon" data-lucide="arrow-right"></i></span>
        </span>
      </a>
    `;
  }).join("");
}

function renderSavedChat() {
  if (!pageChatLog || chatHistory.length === 0) return;

  pageChatLog.innerHTML = '<div class="message">Moosy: Hey, I’m Moosy. What are you thinking about today?</div>';
  chatHistory.forEach((entry) => {
    const bubble = document.createElement("div");
    bubble.className = entry.role === "user" ? "message user" : "message";
    bubble.textContent = `${entry.role === "user" ? "You" : "Moosy"}: ${entry.content}`;
    pageChatLog.appendChild(bubble);
  });
  pageChatLog.scrollTop = pageChatLog.scrollHeight;
}

function saveChatHistory() {
  try {
    localStorage.setItem("moosify-chat-history", JSON.stringify(chatHistory.slice(-40)));
  } catch {}
}

let chatEpoch = 0;

function clearChat() {
  chatEpoch += 1; // a reply still on its way belongs to the old chat and gets dropped
  chatHistory.length = 0;
  if (accountSync) {
    accountFetch("/api/me/chat", { method: "DELETE" }).catch(() => {
      const notice = document.createElement("div");
      notice.className = "message";
      notice.textContent = "Chat cleared here, but your saved copy could not be cleared. Try again.";
      pageChatLog.appendChild(notice);
    });
  }
  try { localStorage.removeItem("moosify-chat-history"); } catch {}
  pageChatLog.innerHTML = '<div class="message">Moosy: Hey, I’m Moosy. What are you thinking about today?</div>';
  const sendButton = document.querySelector('[data-chat-form-page] button[type="submit"]');
  if (sendButton) sendButton.disabled = false;
  document.querySelector("[data-chat-input-page]")?.focus();
}

function openService(key) {
  const service = services[key];
  if (!service) return;
  activeServiceKey = key;
  detailTitle.textContent = service.title;
  detailCopy.innerHTML = service.copy;
  detailVisual.style.setProperty("--detail-image", service.image);
  renderProducts(service.products);
  closeModals();
  hidePrimaryViews();
  detailView.hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
  refreshIcons();
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

function findProduct(id) {
  for (const [serviceKey, service] of Object.entries(services)) {
    const product = service.products.find((item) => item.id === id);
    if (product) return { ...product, serviceKey, serviceTitle: service.title };
  }
  const freebie = freebies.find((item) => item.id === id);
  return freebie ? { ...freebie, serviceTitle: "From Moosy Claus" } : null;
}

function renderProducts(products) {
  productList.innerHTML = products.map((product) => `
    <article class="product-row">
      <div>
        <h3>${product.name}</h3>
        <p>${product.description}</p>
        <span class="product-price">${formatMoney(product.price)}</span>
      </div>
      <button class="button orange" type="button" data-add-product="${product.id}" aria-label="Add ${product.name} to cart">
        <i class="icon" data-lucide="plus"></i>Add
      </button>
    </article>
  `).join("");
}

const cartAnnouncer = document.querySelector("[data-cart-announcer]");
let cartAnnouncerTimer;

function announceCart(message) {
  if (!cartAnnouncer) return;
  cartAnnouncer.textContent = message;
  clearTimeout(cartAnnouncerTimer);
  cartAnnouncerTimer = setTimeout(() => { cartAnnouncer.textContent = ""; }, 2500);
}

function addToCart(id) {
  const product = findProduct(id);
  if (!product) return;
  const current = cart.get(id) || { ...product, quantity: 0 };
  current.quantity += 1;
  cart.set(id, current);
  saveCart();
  renderCart();
  announceCart(`Added ${product.name} to your cart. ${getCartTotals().quantity} in cart.`);
}

function changeQuantity(id, delta) {
  const current = cart.get(id);
  if (!current) return;
  current.quantity += delta;
  if (current.quantity <= 0) {
    cart.delete(id);
  } else {
    cart.set(id, current);
  }
  saveCart();
  renderCart();
}

function saveCart() {
  try {
    localStorage.setItem("moosify-cart", JSON.stringify(Array.from(cart.values())));
  } catch {}
  scheduleCartSync();
}

function getCartTotals() {
  const items = Array.from(cart.values());
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return { items, quantity, total };
}

function productCatalogText() {
  return Object.values(services).map((service) => {
    const products = service.products.map((item) => `${item.name} (${formatMoney(item.price)}): ${item.description}`).join("; ");
    return `${service.title}: ${products}`;
  }).join("\n");
}

function localMoosyReply(message) {
  const text = message.toLowerCase();
  const { items, quantity, total } = getCartTotals();
  const allProducts = Object.values(services).flatMap((service) => service.products.map((product) => ({
    ...product,
    serviceTitle: service.title
  })));
  const matched = allProducts.find((product) => text.includes(product.name.toLowerCase().split(" ")[0]) || text.includes(product.serviceTitle.toLowerCase().split(" ")[0]));

  if (text.includes("cheap") || text.includes("lowest")) {
    const cheapest = [...allProducts].sort((a, b) => a.price - b.price)[0];
    return `Moosy found the cheapest option: ${cheapest.name} for ${formatMoney(cheapest.price)}. Tiny price, mighty shelf energy.`;
  }
  if (text.includes("checkout") || text.includes("pay") || text.includes("buy")) {
    return quantity
      ? `Moosy says your demo cart has ${quantity} item${quantity === 1 ? "" : "s"} for ${formatMoney(total)}. Tap Checkout for the pretend checkout preview. No real payment happens.`
      : "Moosy says pick a product and tap Add first. Then I can help you review the checkout preview.";
  }
  if (text.includes("cart")) {
    return quantity
      ? `Moosy sees ${quantity} item${quantity === 1 ? "" : "s"} in your cart: ${items.map((item) => `${item.quantity} x ${item.name}`).join(", ")}. Total: ${formatMoney(total)}.`
      : "Moosy sees an empty cart. The donut boxes are very persuasive, just saying.";
  }
  if (matched && (text.includes("buy") || text.includes("price") || text.includes("cost") || text.includes("recommend"))) {
    return `Moosy recommends ${matched.name} from ${matched.serviceTitle}. It costs ${formatMoney(matched.price)} and ${matched.description.toLowerCase()} Tap Add if that sounds good.`;
  }
  if (text.includes("best") || text.includes("recommend")) {
    const service = services[activeServiceKey];
    const pick = service.products[Math.min(1, service.products.length - 1)];
    return `Moosy would start with ${pick.name} for ${formatMoney(pick.price)}. It is a good ${service.title} pick without getting too wild.`;
  }
  if (/\b(hi|hello|hey)\b/.test(text)) {
    return "Hey! I was just supervising the shelf and thinking about snacks. What is on your mind?";
  }
  return "That is a good question. I am listening, and I can chat about almost anything in the Moosify universe.";
}

async function askMoosy(message) {
  const { items, total } = getCartTotals();
  // If chat is marked down, return maintenance message immediately
  if (CURRENT_CHAT_STATUS === "down") {
      return "Our help desk chat is currently offline for testing. Check back soon!";
  }
  const payload = {
    message, chatStatus: CURRENT_CHAT_STATUS,
    activeDepartment: services[activeServiceKey].title,
    products: productCatalogText(),
    cart: items.map((item) => ({ name: item.name, quantity: item.quantity, price: item.price })),
    total,
    history: chatHistory.slice(-8)
};
  try {
    const endpoint = (API_URL && API_URL.trim() !== "" && !API_URL.includes("__API_URL_PLACEHOLDER__")) ? API_URL : "/api/moosy";
    const sessionToken = getSessionToken();
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {})
      },
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error(`Moosy API returned ${response.status}`);
    const data = await response.json();
    if (!data.reply) throw new Error("Moosy API returned no reply");
    return data.reply.replace(/^\s*moosy:\s*/i, "");
  } catch (error) {
    return localMoosyReply(message);
  }
}

function renderCart() {
  const { items, quantity, total } = getCartTotals();
  const empty = "Cart is empty.";
  const markup = items.length ? items.map((item) => `
    <div class="cart-line">
      <div>
        <strong>${item.name}</strong>
        <small>${item.serviceTitle} · ${item.price ? formatMoney(item.price) : "$0.00"} each</small>
      </div>
      <span class="qty-controls">
        <button type="button" data-cart-delta="-1" data-cart-product="${item.id}" aria-label="Remove one ${item.name}">-</button>
        <strong>${item.quantity}</strong>
        <button type="button" data-cart-delta="1" data-cart-product="${item.id}" aria-label="Add one ${item.name}">+</button>
      </span>
    </div>
  `).join("") : empty;

  document.querySelectorAll("[data-inline-cart], [data-modal-cart]").forEach((node) => {
    node.innerHTML = markup;
  });
  document.querySelectorAll("[data-cart-total]").forEach((node) => {
    node.textContent = formatMoney(total);
  });
  document.querySelector("[data-cart-count]").textContent = quantity;
  const toggleCount = document.querySelector("[data-cart-count-toggle]");
  if (toggleCount) {
    toggleCount.textContent = quantity;
    toggleCount.hidden = quantity === 0;
  }
  renderCheckoutSummary();
  refreshIcons();
}

function renderCheckoutSummary() {
  const { items, total } = getCartTotals();
  const summary = document.querySelector("[data-checkout-summary]");
  if (!summary) return;
  summary.innerHTML = items.length
    ? `${items.map((item) => `${item.quantity} x ${item.name}`).join("<br>")}<br><strong>Total: ${formatMoney(total)}</strong>`
    : "Cart is empty. Add something before checking out.";
}

function showHome() {
  if (window.location.pathname !== "/") {
    window.location.assign("/");
    return;
  }
  closeModals();
  hidePrimaryViews();
  homeView.hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showChat() {
  closeModals();
  hidePrimaryViews();
  chatView.hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
  refreshIcons();
}

function updatePageIdentity(route) {
  const titles = {
    "": "Moosify",
    products: "Products | Moosify",
    shop: "Shops | Moosify",
    features: "Features | Moosify",
    login: "Login | Moosify",
    chat: "Moosy Chat | Moosify",
    cart: "Cart | Moosify",
    checkout: "Demo Checkout | Moosify",
    "mobile-lab": "OPhone Lab | Moosify",
    "shop/phones": "OPhones | Moosify",
    "shop/donuts": "Ishaan's Donuts | Moosify",
    "shop/airlines": "Airlines | Moosify",
    "shop/cell-plans": "Cell Plans | Moosify",
    playroom: "Moosy's Playroom | Moosify",
    "playroom/excuses": "Department of Excuses | Moosify",
    "playroom/courtroom": "Tiny Courtroom | Moosify",
    "playroom/pet-rock": "Pet Rock | Moosify",
    "playroom/button": "Button of Regret | Moosify"
  };
  document.title = titles[route] || "Moosify";

  document.querySelectorAll("[data-nav-section]").forEach((link) => link.removeAttribute("aria-current"));
  let active = route.split("/")[0] || "home";
  if (route.startsWith("shop/")) active = "shop";
  document.querySelector(`[data-nav-section="${active}"]`)?.setAttribute("aria-current", "page");
  if (route.startsWith("shop/") || route === "shop") {
    document.querySelector('[data-nav-section="services"]')?.setAttribute("aria-current", "page");
  }
}

// Which game this page is ("excuses", "button"...). Sent once, so the owner can see today's visits.
const playroomGame = playroomView ? window.location.pathname.split("/")[2] || "" : "";
let uncountedGame = playroomGame;

async function updateNavAuthUI({ mergeGuest = false } = {}) {
  try {
    const sessionToken = getSessionToken();
    const visit = uncountedGame ? `?game=${encodeURIComponent(uncountedGame)}` : "";
    uncountedGame = "";
    const resp = await fetch(`${apiBase()}/api/auth-status${visit}`, {
      credentials: "include",
      headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}
    });
    // A failed check says nothing about the session, so keep the token for next time
    if (!resp.ok) throw new Error(`Auth check failed (${resp.status})`);
    const data = await resp.json();
    if (data.token) {
      // The Worker renewed an older session; keep using the fresh token
      try { localStorage.setItem(SESSION_KEY, data.token); } catch {}
    }
    const authenticated = data.authenticated === true;
    const email = data.user?.email || "";
    if (!authenticated && sessionToken) {
      // The saved session expired or was rejected, so stop sending it
      try { localStorage.removeItem(SESSION_KEY); } catch {}
    }

    accountSync = authenticated && data.persistence === true;
    setNavAuthState(authenticated, email);
    showOwnerMoose(data.owner === true);
    showAnnouncement(data.announcement);
    showStorm(data.stormLeft);
    showGeese(data.geeseLeft);
    showClosedGames(data.closedGames);
    document.documentElement.dataset.court = data.court || "fair"; // the Tiny Courtroom reads this
    if (accountSync) {
      try {
        await loadAccountData({ mergeGuest });
      } catch (error) {
        console.error("Could not load saved account data", error);
      }
    }
  } catch (error) {
    // Auth check failed – show Login as safe default
    accountSync = false;
    setNavAuthState(false, "");
  }
}

// The owner's message to everyone, set on the dashboard.
function showAnnouncement(text) {
  let bar = document.querySelector(".announce");
  if (!text) return bar?.remove();
  if (!bar) {
    bar = document.createElement("p");
    bar.className = "announce";
    bar.setAttribute("role", "status");
    document.querySelector(".site-header").after(bar);
  }
  bar.textContent = text;
}

// A snow storm the owner can set off from the dashboard. Pages only hear about it when they
// open, along with how many milliseconds are left, so asking costs no extra requests.
function showStorm(left) {
  let storm = document.querySelector(".storm");
  if (!(left > 0)) return storm?.remove();
  if (storm) return;
  storm = document.createElement("div");
  storm.className = "storm";
  storm.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 140; i++) {
    const flake = document.createElement("i");
    const size = 4 + Math.random() * 9;
    const time = 2.5 + Math.random() * 4;
    flake.style.cssText = `left:${Math.random() * 115 - 15}%;width:${size}px;height:${size}px;animation-duration:${time}s;animation-delay:${-Math.random() * time}s`;
    storm.append(flake);
  }
  document.body.append(storm);
  setTimeout(() => storm.remove(), left);
}

// The owner's goose invasion. It works like the storm.
function showGeese(left) {
  let geese = document.querySelector(".geese");
  if (!(left > 0)) return geese?.remove();
  if (geese) return;
  geese = document.createElement("div");
  geese.className = "geese";
  geese.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 9; i++) {
    const goose = document.createElement("i");
    const time = 11 + Math.random() * 12;
    goose.style.cssText = `--spot:${i * 11 + Math.random() * 5}vw;bottom:${Math.random() * 14}vh;width:${54 + Math.random() * 34}px;animation-duration:${time}s;animation-delay:${-(i + Math.random() * 0.6) / 9 * time}s`;
    goose.innerHTML = `${i % 3 ? "" : "<b>Honk</b>"}<img src="/assets/playroom/goose.svg" alt="">`;
    geese.append(goose);
  }
  document.body.append(geese);
  setTimeout(() => geese.remove(), left);
}

// Games the owner has closed: a tag on their cards, and a sign where the game was.
function showClosedGames(closed = []) {
  document.querySelectorAll('.service-card[href^="/playroom/"], .play-strip a').forEach((card) => {
    card.classList.toggle("is-closed", closed.includes(card.getAttribute("href").split("/")[2]));
  });
  if (!playroomGame) return;
  const shut = closed.includes(playroomGame);
  playroomView.classList.toggle("is-closed", shut);
  playroomView.querySelector(".closed-sign")?.remove();
  if (!shut) return;
  const sign = document.createElement("div");
  sign.className = "closed-sign";
  sign.setAttribute("role", "status");
  sign.innerHTML = '<img src="/assets/playroom/goose.svg" alt=""><h2 class="brand-font">Closed</h2><p>The goose has the keys.</p>';
  playroomView.append(sign);
}

// Only the owner gets this: a golden moose at the bottom that opens the dashboard.
// The server decides who that is, and checks again on every dashboard request.
function showOwnerMoose(show) {
  let moose = document.querySelector(".owner-moose");
  if (!show) return moose?.remove();
  if (moose) return;
  moose = document.createElement("a");
  moose.className = "owner-moose";
  moose.href = "/owner/";
  moose.setAttribute("aria-label", "Owner dashboard");
  moose.innerHTML = '<img src="/moosy-ceo-cutout.png" alt="">';
  document.querySelector(".footer").append(moose);
}

function setNavAuthState(authenticated, email) {
  const loginLink = document.querySelector('[data-nav-section="login"]');
  if (!loginLink) return;
  const icon = document.createElement("i");
  icon.className = "icon";
  const label = document.createElement("span");
  label.className = "button-label";

  if (authenticated) {
    sessionExpired = false;
    icon.dataset.lucide = "log-out";
    label.textContent = email;
    loginLink.setAttribute("data-action", "logout");
    loginLink.setAttribute("aria-label", `Log out ${email}`);
    loginLink.href = "#";
    loginLink.onclick = (e) => {
      e.preventDefault();
      handleLogout();
    };
  } else {
    icon.dataset.lucide = "user";
    label.textContent = sessionExpired ? "Sign in again" : "Login";
    loginLink.removeAttribute("data-action");
    loginLink.removeAttribute("aria-label");
    loginLink.href = "/login/";
    loginLink.onclick = null;
  }
  loginLink.replaceChildren(icon, label);

  const loginForm = document.querySelector("[data-login-form]");
  const accountPanel = document.querySelector("[data-account-panel]");
  if (loginForm) loginForm.hidden = authenticated;
  if (accountPanel) accountPanel.hidden = !authenticated;
  const accountEmail = document.querySelector("[data-account-email]");
  if (accountEmail) accountEmail.textContent = email;
  const loginTitle = document.getElementById("login-title");
  if (loginTitle) loginTitle.textContent = authenticated ? "Your account" : "Login";
  const savedNote = document.querySelector("[data-account-saved-note]");
  if (savedNote) {
    savedNote.textContent = accountSync
      ? "Your chat, cart and orders are saved to this account."
      : "Saving to your account is not available right now.";
  }
  refreshIcons();
}

async function handleLogout() {
  await pushCart(); // save the last cart change before the session goes away
  try {
    await accountFetch("/api/logout", { method: "POST" }); // the token stops working on the server too
  } catch (error) {
    console.error("Could not end the session on the server", error);
  }
  signOutLocally();
}

// Forget the session and the account's data on this device (shared computers).
function signOutLocally() {
  sessionExpired = false;
  try { localStorage.removeItem(SESSION_KEY); } catch {}
  accountSync = false;
  clearTimeout(cartSyncTimer);
  cart.clear();
  chatHistory.length = 0;
  try {
    localStorage.removeItem("moosify-cart");
    localStorage.removeItem("moosify-chat-history");
  } catch {}
  // Redraw what showed the old account, so nothing stays on screen until a reload
  renderCart();
  if (pageChatLog) pageChatLog.innerHTML = '<div class="message">Moosy: Hey, I’m Moosy. What are you thinking about today?</div>';
  renderOrderHistory([]);
  window.google?.accounts?.id?.disableAutoSelect();
  setNavAuthState(false, "");
  showOwnerMoose(false);
  showHome();
}

async function handleDeleteAccount() {
  const note = document.querySelector("[data-account-note]");
  if (!window.confirm("Delete your Moosify account and everything saved to it (chat, cart and orders)? This cannot be undone.")) return;
  try {
    await accountFetch("/api/me", { method: "DELETE" });
    signOutLocally();
  } catch (error) {
    if (note) note.textContent = "Could not delete your account. Please try again.";
  }
}

function showPath(path, replace = false) {
  const route = path.replace(/^\/+|\/+$/g, "");
  updatePageIdentity(route);
  if (route === "chat") return showChat();
  if (route === "products") {
    closeModals();
    hidePrimaryViews();
    productsView.hidden = false;
    refreshIcons();
    return;
  }
  if (route === "shop") {
    closeModals();
    hidePrimaryViews();
    shopView.hidden = false;
    refreshIcons();
    return;
  }
  if (route === "features") {
    closeModals();
    hidePrimaryViews();
    featuresView.hidden = false;
    refreshIcons();
    return;
  }
  if (playroomView && route.split("/")[0] === "playroom") {
    closeModals();
    hidePrimaryViews();
    playroomView.hidden = false;
    refreshIcons();
    return;
  }
  const departmentRoutes = {
    "shop/phones": "phones",
    "shop/donuts": "donuts",
    "shop/airlines": "airlines",
    "shop/cell-plans": "cellplans"
  };
  if (departmentRoutes[route]) return openService(departmentRoutes[route]);
  const modalRoutes = { login: "login", cart: "cart", checkout: "checkout", "mobile-lab": "device-tester" };
  if (modalRoutes[route]) return openModal(modalRoutes[route], true);
  showHome();
}

function openModal(name, keepPath = false) {
  if (name === "checkout" && getCartTotals().items.length === 0 && !keepPath) {
    name = "cart";
  }
  if (name === "checkout") renderCheckoutSummary();
  if (name === "login") renderGoogleLoginButton();
  if (name === "device-tester") {
    renderTesterPreview();
    renderTrialApps("home");
  }
  closeModals();
  hidePrimaryViews();
  document.getElementById(`${name}-modal`)?.removeAttribute("hidden");
  if (!keepPath) {
    const path = name === "device-tester" ? "mobile-lab" : name;
    history.pushState({}, "", `/${path}`);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
  refreshIcons();
}

function closeModals() {
  document.querySelectorAll(".modal").forEach((modal) => modal.setAttribute("hidden", ""));
}

const navToggle = document.querySelector("[data-nav-toggle]");
const navMenu = document.querySelector("[data-nav-menu]");
navToggle?.addEventListener("click", () => {
  const open = navMenu.classList.toggle("is-open");
  navToggle.setAttribute("aria-expanded", String(open));
});

navMenu?.addEventListener("click", (event) => {
  if (!event.target.closest("a")) return;
  navMenu.classList.remove("is-open");
  navToggle?.setAttribute("aria-expanded", "false");
});

document.addEventListener("click", (event) => {
  const serviceButton = event.target.closest("[data-open-service]");
  const modalButton = event.target.closest("[data-modal-open]");
  const scrollButton = event.target.closest("[data-scroll-to]");
  const homeButton = event.target.closest("[data-back-home], [data-home-link]");
  const closeButton = event.target.closest("[data-modal-close]");
  const addButton = event.target.closest("[data-add-product]");
  const qtyButton = event.target.closest("[data-cart-product]");

  if (serviceButton) openService(serviceButton.dataset.openService);
  if (modalButton) openModal(modalButton.dataset.modalOpen);
  if (addButton) {
    addToCart(addButton.dataset.addProduct);
    // Brief visual confirmation, visible even when the nav is collapsed on phones
    if (!addButton.dataset.added) {
      const label = addButton.lastChild;
      const original = label.textContent;
      addButton.dataset.added = "1";
      label.textContent = "Added!";
      setTimeout(() => {
        label.textContent = original;
        delete addButton.dataset.added;
      }, 1200);
    }
  }
  if (qtyButton) changeQuantity(qtyButton.dataset.cartProduct, Number(qtyButton.dataset.cartDelta));
  if (scrollButton) document.getElementById(scrollButton.dataset.scrollTo)?.scrollIntoView({ behavior: "smooth" });
  if (homeButton) {
    event.preventDefault();
    showHome();
  }
  const isOverlayBackdrop = event.target.classList.contains("modal") && !event.target.classList.contains("route-page");
  if (closeButton || isOverlayBackdrop) showHome();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !navMenu?.classList.contains("is-open")) return;
  navMenu.classList.remove("is-open");
  navToggle?.setAttribute("aria-expanded", "false");
  navToggle?.focus();
});

window.addEventListener("popstate", () => showPath(window.location.pathname));

// ---------------------------------------------------------------------
// Login – Google Sign-In via Google Identity Services.
// Renders a "Sign in with Google" button and sends the Google ID token to
// /api/login, which returns a signed Moosify session token. The client ID
// comes from MOOSIFY_CONFIG.googleClientId (injected at deploy time).
// ---------------------------------------------------------------------
function loadGoogleSdk() {
  return new Promise((resolve, reject) => {
    if (window.google && window.google.accounts) {
      resolve(window.google);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => reject(new Error("Failed to load Google Identity Services SDK"));
    document.head.appendChild(script);
  });
}

async function handleGoogleCredential(credentialResponse) {
  const note = document.querySelector("[data-login-note]");
  const credential = credentialResponse.credential;
  if (!credential) {
    if (note) note.textContent = "Google sign-in failed: no credential.";
    return;
  }
  if (note) note.textContent = "Validating with Moosify...";

  try {
    const apiBase = (API_URL && API_URL.trim() !== "" && !API_URL.includes("__API_URL_PLACEHOLDER__"))
      ? API_URL.replace(/\/$/, "")
      : "";
    const resp = await fetch(`${apiBase}/api/login`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential })
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || `Login failed (${resp.status})`);
    }

    const data = await resp.json();
    if (!data.token) throw new Error("No session token returned");

    // Store Moosify session token for authenticated requests
    try {
      localStorage.setItem(SESSION_KEY, data.token);
    } catch {}

    if (note) note.textContent = `Welcome back, ${data.user?.name || data.user?.email}!`;
    await updateNavAuthUI({ mergeGuest: true });
    history.replaceState({}, "", "/");
    showPath("/");
  } catch (error) {
    if (note) note.textContent = "Login failed. Please try again.";
    console.error("Google login error:", error);
  }
}

function renderGoogleLoginButton() {
  const note = document.querySelector("[data-login-note]");
  const slot = document.querySelector("[data-google-login]");
  if (!slot) return;

  if (!GOOGLE_CLIENT_ID) {
    if (note) note.textContent = "Google Sign-In is not set up on this site yet.";
    return;
  }

  loadGoogleSdk().then((google) => {
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCredential
    });
    slot.innerHTML = "";
    google.accounts.id.renderButton(slot, {
      theme: "outline",
      size: "large",
      width: Math.min(slot.clientWidth || 320, 400),
      logo_alignment: "center"
    });
  }).catch((error) => {
    if (note) note.textContent = "Google Sign-In could not load. Please try again later.";
    console.error(error);
  });
}

const deviceForm = document.getElementById("device-tester-form");
const testerDevice = document.getElementById("tester-device");
const testerOS = document.getElementById("tester-os");
const testerFront = document.getElementById("tester-front");
const testerBack = document.getElementById("tester-back");
const testerLabel = document.getElementById("tester-device-label");
const testerResult = document.getElementById("tester-result");
const testerResults = document.getElementById("tester-results");
const phoneRig = document.getElementById("phone-rig");

function populateTester() {
  if (!testerDevice || !testerOS) return;
  testerDevice.innerHTML = ophoneModels.map((model) => `<option value="${model.id}">${model.name} - ${model.note}</option>`).join("");
  populateOSOptions(selectedOPhone());
  renderTesterPreview();
  renderTrialApps("home");
}

function selectedOPhone() {
  return ophoneModels.find((model) => model.id === testerDevice.value) || ophoneModels[0];
}

function compatibleOSes(model) {
  return ophoneOSes.filter((os) => model.osIds.includes(os.id));
}

function populateOSOptions(model) {
  const previous = testerOS.value;
  const compatible = compatibleOSes(model);
  testerOS.innerHTML = compatible.map((os) => `<option value="${os.id}">${os.name}</option>`).join("");
  testerOS.value = compatible.some((os) => os.id === previous) ? previous : compatible[0].id;
}

function selectedOS() {
  const model = selectedOPhone();
  return compatibleOSes(model).find((os) => os.id === testerOS.value) || compatibleOSes(model)[0];
}

function renderTesterPreview() {
  const model = selectedOPhone();
  const os = selectedOS();
  testerFront.src = model.front;
  testerBack.src = model.back;
  testerFront.alt = `${model.name} front`;
  testerBack.alt = `${model.name} back`;
  testerLabel.textContent = `${model.name} on ${os.name}`;

  // Fallback if images fail to load
  testerFront.onerror = () => {
    testerFront.src = "moosy-ceo-cutout.png";
    testerFront.alt = "Image unavailable";
  };
  testerBack.onerror = () => {
    testerBack.src = "moosy-ceo-cutout.png";
    testerBack.alt = "Image unavailable";
  };
}

function trialExperience(model, os, appId) {
  const problem = ophoneTrialProblems[model.id]?.[appId];
  if (problem) return { tone: problem[0], message: problem[1] };

  const osNumber = Number(os.id.replace("pineappleos-", ""));
  const modelNumber = Number(model.id.replace("O", ""));
  if (appId === "home" && osNumber === modelNumber + 2) {
    return { tone: "watch", message: "This newest supported OS works, but opening apps feels a little slower than the release OS." };
  }

  const smoothMessages = {
    home: "Swipe between the home pages: icons and widgets respond smoothly.",
    camera: "The shutter, zoom, and front-camera switch respond normally.",
    calls: "Orange calling and mobile data connect normally.",
    store: "Browse apps, open product pages, and start downloads normally.",
    game: "Cloud Game opens and the touch controls respond normally.",
    settings: "Display, sound, battery, and privacy options open normally."
  };
  return { tone: "smooth", message: smoothMessages[appId] };
}

function showTrialApp(appId) {
  const model = selectedOPhone();
  const os = selectedOS();
  const app = ophoneTrialApps.find((item) => item.id === appId) || ophoneTrialApps[0];
  const experience = trialExperience(model, os, app.id);
  testerResult.dataset.trialTone = experience.tone;
  testerResult.textContent = `${app.name} on ${model.name} with ${os.name}: ${experience.message}`;
  testerResults.querySelectorAll("[data-trial-app]").forEach((button) => {
    button.classList.toggle("active", button.dataset.trialApp === app.id);
    button.setAttribute("aria-pressed", String(button.dataset.trialApp === app.id));
  });
}

function renderTrialApps(activeId = "home") {
  testerResults.innerHTML = ophoneTrialApps.map((app) => {
    const active = app.id === activeId ? " active" : "";
    return `<button type="button" class="test-chip${active}" data-trial-app="${app.id}" aria-pressed="${app.id === activeId}"><span>${app.name}</span><strong>${app.badge}</strong></button>`;
  }).join("");
  showTrialApp(activeId);
}

if (deviceForm) {
  populateTester();
  testerDevice.addEventListener("change", () => {
    populateOSOptions(selectedOPhone());
    renderTesterPreview();
    renderTrialApps("home");
  });
  testerOS.addEventListener("change", () => {
    renderTesterPreview();
    renderTrialApps("home");
  });
  testerResults.addEventListener("click", (event) => {
    const appButton = event.target.closest("[data-trial-app]");
    if (appButton) showTrialApp(appButton.dataset.trialApp);
  });
  deviceForm.addEventListener("submit", (e) => {
    e.preventDefault();
    phoneRig.style.animationDuration = "1.25s";
    renderTrialApps("home");
    window.setTimeout(() => {
      phoneRig.style.animationDuration = "5s";
    }, 700);
  });
}

document.querySelector("[data-clear-chat]")?.addEventListener("click", clearChat);

document.querySelector("[data-chat-form-page]").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const input = document.querySelector("[data-chat-input-page]");
  const sendButton = form.querySelector('button[type="submit"]');
  const message = input.value.trim().slice(0, 2000);
  if (!message || sendButton.disabled) return;
  sendButton.disabled = true;

  const userBubble = document.createElement("div");
  userBubble.className = "message user";
  userBubble.textContent = `You: ${message}`;
  pageChatLog.appendChild(userBubble);

  const reply = document.createElement("div");
  reply.className = "message";
  reply.textContent = "Moosy: thinking with antlers...";
  pageChatLog.appendChild(reply);

  input.value = "";
  pageChatLog.scrollTop = pageChatLog.scrollHeight;

  const epoch = chatEpoch;
  const answer = await askMoosy(message);
  if (epoch !== chatEpoch) return; // chat was cleared while Moosy was thinking
  reply.textContent = `Moosy: ${answer}`;
  // The API rejects history entries over 2000 characters, so store them trimmed.
  chatHistory.push({ role: "user", content: message }, { role: "assistant", content: answer.slice(0, 2000) });
  saveChatHistory();
  if (accountSync) {
    accountFetch("/api/me/chat", {
      method: "POST",
      body: { messages: [{ role: "user", content: message }, { role: "assistant", content: answer.slice(0, 2000) }] }
    }).catch((error) => console.error("Could not save chat", error));
  }
  pageChatLog.scrollTop = pageChatLog.scrollHeight;
  sendButton.disabled = false;
  input.focus();
});

document.querySelector("[data-checkout-form]").addEventListener("submit", async (event) => {
  event.preventDefault();
  const { quantity, total } = getCartTotals();
  const note = document.querySelector("[data-checkout-note]");
  const submit = event.currentTarget.querySelector('button[type="submit"]');
  if (quantity === 0) {
    note.textContent = "Your cart is empty. Add something before checking out.";
    return;
  }
  const summary = `${quantity} item${quantity === 1 ? "" : "s"} for ${formatMoney(total)}`;
  if (!accountSync) {
    note.textContent = `Demo order ready: ${summary}. No payment was charged. Log in to keep a history of your orders.`;
    return;
  }
  submit.disabled = true;
  try {
    const { order } = await accountFetch("/api/orders", { method: "POST", body: { items: cartPayload() } });
    cart.clear();
    saveCart();
    renderCart();
    note.textContent = `Demo order #${order.id} saved: ${summary}. No payment was charged.`;
    await loadOrders();
  } catch (error) {
    note.textContent = "Could not save your order, so your cart was left as it is. Please try again.";
  } finally {
    submit.disabled = false;
  }
});

document.querySelector("[data-delete-account]")?.addEventListener("click", handleDeleteAccount);

renderRoutePages();
renderProducts(services[activeServiceKey].products);
renderCart();
renderSavedChat();
showPath(window.location.pathname);
updateNavAuthUI();
refreshIcons();

// Lucky moose: 1 visitor in 10 wins a real sticker, handed out at school against a screenshot.
// The server rolls and keeps the winning codes, so the owner can check them. Each browser asks once.
(async function () {
  const KEY = "moosify-lucky-moose";
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(KEY));
    if (!saved) {
      localStorage.setItem(KEY, "null"); // no storage means no roll, or every refresh would roll again
      const response = await fetch(`${apiBase()}/api/lucky`, { method: "POST" });
      if (!response.ok) return; // try again next visit
      const { won, code } = await response.json();
      saved = won ? { won, code, date: new Date().toLocaleDateString() } : { won: false };
      localStorage.setItem(KEY, JSON.stringify(saved));
    }
  } catch {
    return;
  }
  if (!saved.won) return;

  const box = document.createElement("dialog");
  box.className = "lucky";
  box.innerHTML = `<img src="/moosy-ceo-cutout.png" alt="Moosy">
    <h2>You found a lucky moose!</h2>
    <form class="lucky-name">
      <label for="lucky-name">Enter your name to get your code.</label>
      <input id="lucky-name" required minlength="2" maxlength="40" autocomplete="off" placeholder="First name, last initial">
      <button>Get my code</button>
    </form>
    <p class="lucky-note" role="status"></p>
    <div class="lucky-win">
      <p class="lucky-code"><b></b><span></span></p>
      <p><strong>Screenshot this and save the code too.</strong> Show it at school to get your sticker.</p>
    </div>
    <form method="dialog"><button>Close</button></form>`;
  const form = box.querySelector(".lucky-name"), win = box.querySelector(".lucky-win"), note = box.querySelector(".lucky-note");
  const draw = () => {
    form.hidden = !!saved.name;
    win.hidden = !saved.name;
    if (!saved.name) return;
    win.querySelector("b").textContent = saved.code;
    win.querySelector("span").textContent = `${saved.name} · ${saved.date}`;
  };
  const keep = (changes) => {
    saved = { ...saved, ...changes };
    localStorage.setItem(KEY, JSON.stringify(saved));
  };
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    note.textContent = "";
    try {
      const response = await fetch(`${apiBase()}/api/lucky/name`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: saved.code, name: form.querySelector("input").value })
      });
      const data = await response.json();
      if (response.ok) {
        keep({ name: data.name });
        draw();
      } else {
        note.textContent = data.error;
        if (response.status === 404) { // the owner cleared this code
          keep({ won: false });
          form.hidden = true;
          reopen.remove();
        }
      }
    } catch {
      note.textContent = "Could not reach Moosy. Try again.";
    }
    button.disabled = false;
  });
  draw();
  const reopen = document.createElement("button");
  reopen.className = "lucky-tab";
  reopen.textContent = "My sticker";
  reopen.addEventListener("click", () => box.showModal());
  document.body.append(box);
  document.querySelector(".footer").append(reopen);
  if (!saved.seen) {
    box.showModal();
    keep({ seen: true });
  }
})();
