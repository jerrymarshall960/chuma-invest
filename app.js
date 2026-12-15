/* Chuma Invest — front-end demo app (data stored in this browser) */
(() => {
  "use strict";

  const DAY = 86400000;
  const MIN_INVEST = 150;
  const MIN_WITHDRAW = 500;
  const MIN_DEPOSIT = 10;
  const WELCOME_BONUS = 50;
  const DEMO_SPEED = 1440; // demo time-lapse: 1 minute = 1 day, so growth is visible
  const KEY = "chuma_invest_v1";

  const PRODUCTS = [
    { id: "excavator", name: "Mini Excavator", tag: "Earthworks", img: "img/excavator.jpg", rate: 1.8, days: 21, unit: 850000, raised: 612000, blurb: "Digs foundations, trenches and pools for contractors." },
    { id: "roller", name: "Road Roller", tag: "Roads", img: "img/road-roller.jpg", rate: 1.6, days: 30, unit: 4200000, raised: 3150000, blurb: "Compacts roads and building sites. Hired by counties." },
    { id: "dump-truck", name: "Mining Dump Truck", tag: "Mining", img: "img/dump-truck.jpg", rate: 2.0, days: 45, unit: 18500000, raised: 12950000, blurb: "Hauls ore and gravel for mining and quarry firms." },
    { id: "backhoe", name: "Backhoe Loader", tag: "Earthworks", img: "img/backhoe.jpg", rate: 1.5, days: 30, unit: 7800000, raised: 5460000, blurb: "One machine for digging, loading and trenching." },
    { id: "wheel-loader", name: "Wheel Loader", tag: "Quarry", img: "img/wheel-loader.jpg", rate: 1.9, days: 35, unit: 11200000, raised: 8400000, blurb: "Loads sand, ballast and gravel all day." },
    { id: "motor-grader", name: "Motor Grader", tag: "Roads", img: "img/motor-grader.jpg", rate: 2.1, days: 40, unit: 14600000, raised: 9490000, blurb: "Shapes and levels roads for big contractors." },
  ];

  const $ = (id) => document.getElementById(id);
  const r2 = (n) => Math.round(n * 100) / 100;
  const nf = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 2 });
  const kes = (n) => "KSh " + nf.format(Math.max(0, r2(n || 0)));
  const product = (id) => PRODUCTS.find((p) => p.id === id);
  const totalPct = (p) => p.rate * p.days;
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------------- photos (built from text parts in img/parts) ---------------- */
  const photoUrls = {};
  const imgSrc = (p) => photoUrls[p.id] || p.img;
  async function loadPhotos() {
    let any = false;
    for (const p of PRODUCTS) {
      try {
        let b64 = "";
        for (let n = 0; n < 12; n++) {
          const r = await fetch(`img/parts/${p.id}.${n}.b64`);
          if (!r.ok) break;
          b64 += (await r.text()).trim();
        }
        if (!b64) continue;
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        photoUrls[p.id] = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
        any = true;
      } catch (e) {}
    }
    if (any) {
      const hero = document.querySelector(".hero-card img");
      if (hero && photoUrls.excavator) hero.src = photoUrls.excavator;
      render();
      if (sheetPid) { const sp = product(sheetPid); if (sp) $("sheetProductImg").src = imgSrc(sp); }
    }
  }

  /* ---------------- state ---------------- */
  function freshState() { return { users: [], accounts: {}, session: null }; }
  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && Array.isArray(s.users)) { s.accounts = s.accounts || {}; return s; }
    } catch (e) {}
    return freshState();
  }
  let state = loadState();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function currentUser() { return state.users.find((u) => u.id === state.session) || null; }
  function account() {
    const u = currentUser();
    if (!u) return null;
    if (!state.accounts[u.id]) state.accounts[u.id] = { wallet: 0, holdings: [], tx: [] };
    const a = state.accounts[u.id];
    a.holdings = a.holdings || []; a.tx = a.tx || []; a.wallet = Number(a.wallet) || 0;
    return a;
  }
  function addTx(acc, tx) {
    tx.id = "t" + Math.random().toString(36).slice(2, 9);
    acc.tx.unshift(tx);
    if (acc.tx.length > 60) acc.tx.length = 60;
  }
  function normalizePhone(raw) {
    let d = (raw || "").replace(/\D/g, "");
    if (d.startsWith("254")) d = "0" + d.slice(3);
    else if (d.length === 9 && (d[0] === "7" || d[0] === "1")) d = "0" + d;
    return /^0[17]\d{8}$/.test(d) ? d : "";
  }

  /* ---------------- money math ---------------- */
  function simElapsed(h, now) {
    return Math.max(0, (now - h.startedAt) * DEMO_SPEED);
  }
  function profitOf(h, now) {
    const p = product(h.productId);
    if (!p) return 0;
    const days = Math.min(simElapsed(h, now) / DAY, p.days);
    return r2(h.principal * (p.rate / 100) * days);
  }
  function settle(acc) {
    if (!acc) return false;
    let changed = false;
    const now = Date.now();
    for (const h of [...acc.holdings]) {
      const p = product(h.productId);
      if (!p) { acc.holdings = acc.holdings.filter((x) => x !== h); changed = true; continue; }
      if (simElapsed(h, now) >= p.days * DAY) {
        const profit = r2(h.principal * (p.rate / 100) * p.days);
        const payout = r2(h.principal + profit);
        acc.wallet = r2(acc.wallet + payout);
        acc.holdings = acc.holdings.filter((x) => x !== h);
        addTx(acc, { type: "mature", amount: payout, label: `${p.name} finished · ${kes(profit)} profit`, at: now });
        changed = true;
      }
    }
    return changed;
  }

  /* ---------------- toast ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  /* ---------------- product cards ---------------- */
  function productCard(p) {
    const funded = Math.min(100, Math.round((p.raised / p.unit) * 100));
    return `<article class="product" data-id="${p.id}">
      <div class="product-img">
        <img src="${imgSrc(p)}" alt="${escapeHtml(p.name)}" loading="lazy" />
        <span class="tag">${escapeHtml(p.tag)}</span>
        <span class="rate-badge">+${p.rate}% <small>/day</small></span>
      </div>
      <div class="product-body">
        <h3>${escapeHtml(p.name)}</h3>
        <p class="product-blurb">${escapeHtml(p.blurb)}</p>
        <div class="funded">
          <div class="funded-top"><span>Funded</span><b>${funded}%</b></div>
          <div class="bar"><i style="width:${funded}%"></i></div>
        </div>
        <div class="product-meta">
          <span><b>${p.days} days</b> cycle</span>
          <span><b>+${totalPct(p).toFixed(1)}%</b> total</span>
        </div>
        <div class="product-foot">
          <span class="from">From <b>KSh ${MIN_INVEST}</b></span>
          <button class="btn btn-primary btn-sm" type="button" data-invest="${p.id}">Invest</button>
        </div>
      </div>
    </article>`;
  }

  /* ---------------- router ---------------- */
  let currentPage = "home";
  let currentTag = "All";
  let authMode = "signup";

  function pageFromHash() {
    const raw = location.hash.replace(/^#\/?/, "").split("?")[0];
    return raw || "home";
  }

  function render() {
    const page = pageFromHash();
    const allowed = ["home", "signup", "signin", "dashboard", "invest", "wallet"];

    if (!allowed.includes(page)) {
      const el = document.getElementById(page);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const user = currentUser();
    const acc = account();

    if (user && (page === "signin" || page === "signup")) { location.hash = "#/dashboard"; return; }
    if (!user && ["dashboard", "invest", "wallet"].includes(page)) { location.hash = "#/signin"; return; }

    const isAuth = page === "signin" || page === "signup";
    const isApp = ["dashboard", "invest", "wallet"].includes(page);
    const changed = page !== currentPage;
    currentPage = page;

    $("view-landing").hidden = isAuth || isApp;
    $("view-auth").hidden = !isAuth;
    $("view-app").hidden = !isApp;

    if (isAuth) { setupAuth(page === "signup" ? "signup" : "signin"); if (changed) window.scrollTo(0, 0); return; }

    if (isApp) {
      if (settle(acc)) save();
      renderApp(page, user, acc);
      if (changed) window.scrollTo(0, 0);
      return;
    }

    // landing
    $("landingProducts").innerHTML = PRODUCTS.map(productCard).join("");
    if (changed) window.scrollTo(0, 0);
  }

  /* ---------------- auth ---------------- */
  function setupAuth(mode) {
    authMode = mode;
    const isSignup = mode === "signup";
    $("authTitle").textContent = isSignup ? "Create your account" : "Welcome back";
    $("authSub").textContent = isSignup ? `Start with KSh ${MIN_INVEST} and get a KSh ${WELCOME_BONUS} welcome bonus.` : "Sign in to see your dashboard and wallet.";
    $("nameField").hidden = !isSignup;
    $("authSubmit").textContent = isSignup ? "Create account" : "Sign in";
    $("authSwitch").innerHTML = isSignup
      ? 'Already have an account? <a href="#/signin">Sign in</a>'
      : 'New to Chuma? <a href="#/signup">Create free account</a>';
    $("authError").textContent = "";
  }

  $("authForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const err = $("authError");
    err.textContent = "";
    const name = $("authName").value.trim();
    const phone = normalizePhone($("authPhone").value);
    const pin = $("authPin").value.trim();

    if (authMode === "signup" && name.length < 2) { err.textContent = "Please enter your name."; return; }
    if (!phone) { err.textContent = "Enter a valid phone number, like 0712 345 678."; return; }
    if (!/^\d{4,}$/.test(pin)) { err.textContent = "Your PIN must be 4 digits or more."; return; }

    if (authMode === "signup") {
      if (state.users.some((u) => u.phone === phone)) { err.textContent = "This phone already has an account. Sign in instead."; return; }
      const user = { id: "u" + Date.now().toString(36), name, phone, pin, createdAt: Date.now() };
      state.users.push(user);
      state.accounts[user.id] = { wallet: WELCOME_BONUS, holdings: [], tx: [] };
      addTx(state.accounts[user.id], { type: "bonus", amount: WELCOME_BONUS, label: "Welcome bonus", at: Date.now() });
      state.session = user.id;
      save();
      $("authForm").reset();
      toast(`Welcome ${name.split(" ")[0]}! KSh ${WELCOME_BONUS} bonus added to your wallet 🎉`);
      location.hash = "#/dashboard";
      render();
    } else {
      const user = state.users.find((u) => u.phone === phone);
      if (!user) { err.textContent = "No account found for this phone. Create one first."; return; }
      if (user.pin !== pin) { err.textContent = "Wrong PIN. Try again."; return; }
      state.session = user.id;
      save();
      $("authForm").reset();
      toast(`Welcome back, ${user.name.split(" ")[0]}!`);
      location.hash = "#/dashboard";
      render();
    }
  });

  /* ---------------- app shell ---------------- */
  function updateHeader(user, acc) {
    $("walletChip").textContent = kes(acc.wallet);
    $("userAvatar").textContent = (user.name || "U").trim().charAt(0).toUpperCase();
    $("greetingName").textContent = user.name.split(" ")[0];
  }

  function renderApp(page, user, acc) {
    updateHeader(user, acc);

    $("panel-dashboard").hidden = page !== "dashboard";
    $("panel-invest").hidden = page !== "invest";
    $("panel-wallet").hidden = page !== "wallet";

    document.querySelectorAll(".bottom-nav a").forEach((a) => {
      a.classList.toggle("active", a.getAttribute("data-nav") === page);
    });

    if (page === "dashboard") updateDashboard(acc);
    if (page === "invest") { renderFilter(); renderAppGrid(); }
    if (page === "wallet") updateWallet(acc, user);
  }

  function updateDashboard(acc) {
    const now = Date.now();
    const holdings = [...acc.holdings].sort((a, b) => b.startedAt - a.startedAt);
    let invested = 0, profit = 0;
    for (const h of holdings) { invested += h.principal; profit += profitOf(h, now); }
    const portfolio = invested + profit;
    const pct = invested > 0 ? (profit / invested) * 100 : 0;

    $("portfolioValue").textContent = kes(portfolio);
    $("statInvested").textContent = kes(invested);
    $("statProfit").textContent = "+" + kes(profit);
    $("portfolioPercent").textContent = "+" + pct.toFixed(2) + "%";
    $("statWallet").textContent = kes(acc.wallet);
    $("statMachines").textContent = String(holdings.length);

    if (!holdings.length) {
      $("holdingList").innerHTML = `<div class="empty-state">
        <span class="emoji">🏗️</span>
        <h3>No investments yet</h3>
        <p>Buy a share of a machine from KSh ${MIN_INVEST} and watch your money grow every day.</p>
        <a class="btn btn-primary" href="#/invest">See the machines</a>
      </div>`;
      return;
    }

    $("holdingList").innerHTML = holdings.map((h) => {
      const p = product(h.productId);
      if (!p) return "";
      const elapsed = simElapsed(h, now);
      const days = Math.min(elapsed / DAY, p.days);
      const profitNow = r2(h.principal * (p.rate / 100) * days);
      const accumulatedPct = (profitNow / h.principal) * 100;
      const progress = Math.min(100, (days / p.days) * 100);
      const dayNo = Math.min(Math.floor(days) + 1, p.days);
      const started = now - h.startedAt < DAY ? "today" : new Date(h.startedAt).toLocaleDateString("en-KE", { day: "numeric", month: "short" });
      return `<article class="holding">
        <div class="holding-top">
          <img src="${imgSrc(p)}" alt="${escapeHtml(p.name)}" />
          <div>
            <h3>${escapeHtml(p.name)}</h3>
            <p>Invested ${kes(h.principal)} · started ${started}</p>
          </div>
          <span class="pct-badge">+${accumulatedPct.toFixed(2)}%<small>accumulated</small></span>
        </div>
        <div>
          <div class="bar"><i style="width:${progress.toFixed(1)}%"></i></div>
          <div class="holding-legend"><span>Day ${dayNo} of ${p.days}</span><span><b>+${totalPct(p).toFixed(1)}%</b> at maturity</span></div>
        </div>
        <div class="holding-vals">
          <div><span>Invested</span><b>${kes(h.principal)}</b></div>
          <div><span>Profit so far</span><b class="gain">+${kes(profitNow)}</b></div>
          <div><span>Value now</span><b>${kes(h.principal + profitNow)}</b></div>
        </div>
      </article>`;
    }).join("");
  }

  /* ---------------- invest page ---------------- */
  function renderFilter() {
    const tags = ["All", ...new Set(PRODUCTS.map((p) => p.tag))];
    $("tagFilter").innerHTML = tags.map((t) =>
      `<button type="button" class="filter-chip ${t === currentTag ? "active" : ""}" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`
    ).join("");
  }
  function renderAppGrid() {
    const list = currentTag === "All" ? PRODUCTS : PRODUCTS.filter((p) => p.tag === currentTag);
    $("productGrid").innerHTML = list.map(productCard).join("");
  }
  $("tagFilter").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tag]");
    if (!btn) return;
    currentTag = btn.getAttribute("data-tag");
    renderFilter();
    renderAppGrid();
  });

  /* ---------------- invest sheet ---------------- */
  let sheetPid = null;

  function investValue() {
    const v = parseFloat($("investAmount").value);
    return isFinite(v) ? v : 0;
  }
  function updateInvestPreview() {
    const p = product(sheetPid);
    if (!p) return;
    const amt = Math.max(0, investValue());
    const profit = r2(amt * (p.rate / 100) * p.days);
    $("pvInvest").textContent = kes(amt);
    $("pvProfit").textContent = "+" + kes(profit);
    $("pvTotal").textContent = kes(amt + profit);
  }
  function clearChips(containerId) {
    document.querySelectorAll(`#${containerId} .chip`).forEach((c) => c.classList.remove("active"));
  }
  function openInvest(pid) {
    if (!currentUser()) { location.hash = "#/signup"; return; }
    const p = product(pid);
    if (!p) return;
    const acc = account();
    sheetPid = pid;
    $("sheetProductImg").src = imgSrc(p);
    $("sheetProductImg").alt = p.name;
    $("sheetProductTag").textContent = p.tag;
    $("sheetProductName").textContent = p.name;
    $("sheetProductMeta").innerHTML = `<b>+${p.rate}% per day</b> · ${p.days} day cycle · <b>+${totalPct(p).toFixed(1)}%</b> total profit`;
    $("investAmount").value = MIN_INVEST;
    $("investAmount").min = String(MIN_INVEST);
    $("investError").textContent = "";
    $("investAddMoney").hidden = true;
    $("sheetWallet").textContent = kes(acc.wallet);
    clearChips("investChips");
    updateInvestPreview();
    $("investSheet").hidden = false;
    document.body.classList.add("no-scroll");
  }
  function closeInvest() {
    sheetPid = null;
    $("investSheet").hidden = true;
    document.body.classList.remove("no-scroll");
  }
  $("investClose").addEventListener("click", closeInvest);
  $("investSheet").addEventListener("click", (e) => { if (e.target === $("investSheet")) closeInvest(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("investSheet").hidden) closeInvest(); });

  $("investChips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    $("investAmount").value = chip.getAttribute("data-amt");
    clearChips("investChips");
    chip.classList.add("active");
    $("investError").textContent = "";
    updateInvestPreview();
  });
  $("investAmount").addEventListener("input", () => { clearChips("investChips"); $("investError").textContent = ""; updateInvestPreview(); });

  $("investSubmit").addEventListener("click", () => {
    const p = product(sheetPid);
    const acc = account();
    if (!p || !acc) return;
    const err = $("investError");
    err.textContent = "";
    const amt = r2(investValue());
    if (!isFinite(amt) || amt < MIN_INVEST) { err.textContent = `The smallest investment is KSh ${MIN_INVEST}.`; return; }
    if (amt > acc.wallet + 1e-9) {
      err.textContent = `You have ${kes(acc.wallet)} in your wallet. Add ${kes(Math.ceil(amt - acc.wallet))} more to invest ${kes(amt)}.`;
      $("investAddMoney").hidden = false;
      return;
    }
    acc.wallet = r2(acc.wallet - amt);
    acc.holdings.unshift({ id: "h" + Date.now().toString(36), productId: p.id, principal: amt, startedAt: Date.now() });
    addTx(acc, { type: "invest", amount: amt, label: `Bought ${p.name}`, at: Date.now() });
    save();
    closeInvest();
    toast(`Invested ${kes(amt)} in ${p.name} 🎉`);
    location.hash = "#/dashboard";
    render();
  });

  $("investAddMoney").addEventListener("click", () => {
    closeInvest();
    location.hash = "#/wallet";
    render();
  });

  /* ---------------- wallet ---------------- */
  const TX_META = {
    deposit: { icon: "💰", sign: "+" },
    withdraw: { icon: "📤", sign: "−" },
    invest: { icon: "🏗️", sign: "−" },
    mature: { icon: "🎉", sign: "+" },
    bonus: { icon: "🎁", sign: "+" },
  };
  function renderTx(acc) {
    if (!acc.tx.length) return `<li class="tx-empty">No activity yet. Add money to your wallet to get started.</li>`;
    return acc.tx.map((t) => {
      const meta = TX_META[t.type] || { icon: "•", sign: "+" };
      const negative = meta.sign === "−";
      const when = new Date(t.at).toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      return `<li class="tx-item">
        <span class="tx-ico">${meta.icon}</span>
        <div class="tx-main"><strong>${escapeHtml(t.label || t.type)}</strong><span>${when}</span></div>
        <span class="tx-amt ${negative ? "out" : "in"}">${meta.sign}${kes(t.amount)}</span>
      </li>`;
    }).join("");
  }
  function updateWallet(acc, user) {
    acc = acc || account();
    user = user || currentUser();
    if (!acc || !user) return;
    const unlocked = acc.wallet >= MIN_WITHDRAW;
    const pct = Math.min(100, (acc.wallet / MIN_WITHDRAW) * 100);

    $("walletBalance").textContent = kes(acc.wallet);
    $("withdrawBar").style.width = pct.toFixed(1) + "%";
    $("withdrawPct").textContent = pct >= 100 ? "Unlocked" : Math.round(pct) + "%";
    $("withdrawLock").classList.toggle("open", unlocked);
    $("withdrawHint").textContent = unlocked
      ? "Withdrawals are open · KSh 500 minimum"
      : `Add ${kes(MIN_WITHDRAW - acc.wallet)} more to unlock withdrawal (KSh ${MIN_WITHDRAW} minimum)`;
    $("txList").innerHTML = renderTx(acc);
  }

  $("depositChips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    $("depositAmount").value = chip.getAttribute("data-amt");
    clearChips("depositChips");
    chip.classList.add("active");
    $("depositError").textContent = "";
  });
  $("depositAmount").addEventListener("input", () => clearChips("depositChips"));

  $("depositForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const err = $("depositError");
    err.textContent = "";
    const acc = account();
    if (!acc) return;
    const amt = r2(parseFloat($("depositAmount").value));
    if (!isFinite(amt) || amt < MIN_DEPOSIT) { err.textContent = `Add at least KSh ${MIN_DEPOSIT}.`; return; }
    if (amt > 500000) { err.textContent = "The demo allows up to KSh 500,000 at a time."; return; }
    acc.wallet = r2(acc.wallet + amt);
    addTx(acc, { type: "deposit", amount: amt, label: "M-Pesa deposit (demo)", at: Date.now() });
    save();
    $("depositAmount").value = "";
    clearChips("depositChips");
    updateWallet(acc);
    updateHeader(currentUser(), acc);
    toast(`${kes(amt)} added to your wallet 💰`);
  });

  $("withdrawForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const err = $("withdrawError");
    err.textContent = "";
    const user = currentUser();
    const acc = account();
    if (!user || !acc) return;
    const amt = r2(parseFloat($("withdrawAmount").value));
    if (!isFinite(amt) || amt <= 0) { err.textContent = "Enter an amount to withdraw."; return; }
    if (acc.wallet < MIN_WITHDRAW) {
      err.textContent = `You can withdraw once your wallet has KSh ${MIN_WITHDRAW}. Add ${kes(MIN_WITHDRAW - acc.wallet)} more to unlock it.`;
      return;
    }
    if (amt < MIN_WITHDRAW) { err.textContent = `The smallest withdrawal is KSh ${MIN_WITHDRAW}.`; return; }
    if (amt > acc.wallet) { err.textContent = `You only have ${kes(acc.wallet)} in your wallet.`; return; }
    acc.wallet = r2(acc.wallet - amt);
    addTx(acc, { type: "withdraw", amount: amt, label: `Withdrawal to M-Pesa ${user.phone}`, at: Date.now() });
    save();
    $("withdrawAmount").value = "";
    updateWallet(acc, user);
    updateHeader(user, acc);
    toast(`${kes(amt)} sent to M-Pesa ${user.phone} 📲`);
  });

  /* ---------------- header actions ---------------- */
  $("signOutBtn").addEventListener("click", () => {
    state.session = null;
    save();
    closeInvest();
    location.hash = "#/";
    render();
    toast("Signed out");
  });

  /* ---------------- delegated clicks ---------------- */
  document.addEventListener("click", (e) => {
    const inv = e.target.closest("[data-invest]");
    if (inv) {
      openInvest(inv.getAttribute("data-invest"));
      return;
    }
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const href = a.getAttribute("href");
    if (href === "#" || href.startsWith("#/")) return;
    const id = href.slice(1);
    const targetId = id === "depositBox" ? "depositForm" : id === "withdrawBox" ? "withdrawForm" : id;
    const el = document.getElementById(targetId);
    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });

  window.addEventListener("hashchange", render);

  /* ---------------- live growth ticker ---------------- */
  setInterval(() => {
    const user = currentUser();
    if (!user) return;
    const acc = account();
    if (!acc) return;
    if (settle(acc)) save();
    updateHeader(user, acc);
    const page = pageFromHash();
    if (page === "dashboard") updateDashboard(acc);
    if (page === "wallet") updateWallet(acc, user);
  }, 1000);

  /* ---------------- start ---------------- */
  if (!location.hash) location.hash = "#/";
  render();
  void loadPhotos();
})();
