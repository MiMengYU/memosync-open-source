/* 家庭存储管家 · 前端（真实 API 版本） */
(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const apiBase = "";

  const state = {
    loggedIn: false,
    status: null,
    device: null,
    version: "",
    page: "files",
    albumView: null,
    albumDetail: null,
    albumSelecting: false,
    albumSelected: new Set(),
    albumSort: "time",
    albumAsc: false,
    cwd: "/file/",
    files: [],
    filesLoading: false,
    query: "",
    searchItems: null,
    searchToken: 0,
    sort: "",
    asc: true,
    grid: false,
    selected: new Set(),
    recentlyDeleted: new Map(),
    filesError: "",
    recent: [],
    stars: {},
    binItems: [],
    binLoading: false,
    overview: null,
    overviewFetchedAt: 0,
    covers: {},
    coversLoaded: false,
    coversLoading: false,
    history: { cpu: [], ram: [], temp: [] },
    jobs: [],
    jobFilter: "all",
    jobsLoaded: false,
    login: null,
    loginTimer: null,
    loginCountdown: null,
    modalStack: [],
    modalPage: "",
    lastList: [],
    sdk: null,
  };

  const labels = {
    sync: "同步任务",
    overview: "设备概览",
    files: "我的文件",
    albums: "相册",
    recent: "最近使用",
    stars: "我的收藏",
    bin: "回收站",
  };

  // -------------------------------------------------------------------------
  // Icons (generated for this project and the existing app icon set)
  // -------------------------------------------------------------------------
  const paths = {
    folder: '<path d="M3 7V5a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 2h18"/>',
    newfolder: '<path d="M3 7V5a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm6 6h6m-3-3v6"/>',
    upload: '<path d="M12 15V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
    list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    star: '<path d="m12 2 3 6.4 7 1-5 5 1.2 7L12 18l-6.2 3.4 1.2-7-5-5 7-1Z"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>',
    sort: '<path d="m8 8 4-4 4 4M8 16l4 4 4-4"/>',
    edit: '<path d="M14 5 19 10M4 15 16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1Z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
    restore: '<path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 19 5-5 2.5 2.5 4.5-5 5 5"/>',
    disk: '<rect x="2" y="12" width="20" height="8" rx="2.5"/><path d="m2.3 13.4 3-8A2.5 2.5 0 0 1 7.7 4h8.6a2.5 2.5 0 0 1 2.4 1.4l3 8M6 16h.1m3.9 0h.1"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1m.5-15.4a3.5 3.5 0 0 1 0 6.7M18 14a5 5 0 0 1 4 5v1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
    moon: '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',
    refresh: '<path d="M20.5 9A9 9 0 0 0 5 6.5L3 9m0-5v5h5m-4.5 6A9 9 0 0 0 19 17.5l2-2.5m0 5v-5h-5"/>',
    down: '<path d="m6 9 6 6 6-6"/>', right: '<path d="m9 6 6 6-6 6"/>', left: '<path d="m15 6-6 6 6 6"/>',
    cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 9h6v6H9z"/>',
    place: '<path d="M12 22s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/>',
    sparkles: '<path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/>',
    ram: '<rect x="2" y="5" width="20" height="13" rx="2"/><path d="M6 9v4m4-4v4m4-4v4m4-4v4M6 18v2m4-2v2m4-2v2m4-2v2"/>',
    temp: '<path d="M9 13.5V5a3 3 0 0 1 6 0v8.5a5 5 0 1 1-6 0Zm3-4V17"/><circle cx="12" cy="17" r="1"/>',
    video: '<rect x="2" y="4" width="20" height="16" rx="4"/><path stroke-width="1.4" d="M10 9v6l5-3z" fill="currentColor"/>',
    album: '<rect x="3" y="8" width="18" height="13" rx="3"/><path d="M5 5h14M8 2h8"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3m-10 0 1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    pause: '<path d="M8 4v16M16 4v16"/>',
    check: '<path d="m5 12 4.5 4.5L19 6"/>',
  };

  const iconNames = Object.keys(paths);
  const icon = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${paths[name] || iconNames[0]}</svg>`;

  // Filled, colour-coded file icons (different file types get different glyphs).
  const FILE_DOC = (color, detail) => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 6a3 3 0 0 1 3-3h13l10 10v21a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3Z" fill="${color}"/><path d="M23 3v8q0 2 2 2h8" fill="#fff" opacity=".55"/>${detail}</svg>`;
  const FILE_ICONS = {
    folder: `<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#6db3ff" d="M2 10a4 4 0 0 1 4-4h9l5 5h14a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4Z"/><path fill="#9bd5ff" d="M4 13h32v12H4z"/><rect x="2" y="15" width="36" height="20" rx="4" fill="#528df1"/><path d="M2 19a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v3L2 33Z" fill="#68a8ff" opacity=".55"/></svg>`,
    image: FILE_DOC("#e76c9f", `<rect x="11" y="15" width="18" height="14" rx="2.5" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16" cy="20" r="1.4" fill="#fff"/><path d="M12.5 27l4.3-4 2.5 2.4 3.2-3.2 4.4 4.4" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`),
    video: FILE_DOC("#8a6df7", `<rect x="11" y="15" width="18" height="14" rx="3" fill="none" stroke="#fff" stroke-width="2"/><path d="M17 19l7 4.5-7 4.5z" fill="#fff"/>`),
    audio: FILE_DOC("#ed9845", `<path d="M18 26V16l8-2v10" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15.5" cy="26.5" r="2.5" fill="#fff"/><circle cx="23.5" cy="24.5" r="2.5" fill="#fff"/>`),
    archive: FILE_DOC("#efaa4a", `<path d="M15 3h3v3h-3zM18 6h3v3h-3zM15 9h3v3h-3zM18 12h3v3h-3zM15 15h3v3h-3zM18 18h3v3h-3z" fill="#fff"/><rect x="15.5" y="22" width="5" height="6" rx="1" stroke="#fff" stroke-width="2" fill="none"/>`),
    pdf: FILE_DOC("#e85850", `<text x="20" y="29" text-anchor="middle" font-family="Arial, sans-serif" font-size="8.5" font-weight="700" fill="#fff" stroke="none">PDF</text>`),
    word: FILE_DOC("#3b84e8", `<text x="20" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#fff" stroke="none">W</text>`),
    excel: FILE_DOC("#2aa26d", `<text x="20" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#fff" stroke="none">X</text>`),
    slides: FILE_DOC("#e77c38", `<text x="20" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#fff" stroke="none">P</text>`),
    text: FILE_DOC("#7f8fa6", `<path d="M13 17h14m-14 5h14m-14 5h9" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/>`),
    code: FILE_DOC("#20a9b8", `<path d="M17 15l-5 5 5 5M23 15l5 5-5 5M21 13l-2 14" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`),
    app: FILE_DOC("#8d99ad", `<rect x="14" y="14" width="5" height="5" rx="1" fill="#fff"/><rect x="21" y="14" width="5" height="5" rx="1" fill="#fff"/><rect x="14" y="21" width="5" height="5" rx="1" fill="#fff"/><rect x="21" y="21" width="5" height="5" rx="1" fill="#fff"/>`),
    other: FILE_DOC("#6199f9", `<path d="M13 17h14m-14 5h14m-14 5h9" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/>`),
  };
  const FILE_EXTS = {
    image: new Set("jpg jpeg png gif webp bmp svg heic heif tif tiff dng raw cr2 nef arw".split(" ")),
    video: new Set("mp4 mkv mov avi wmv flv webm m4v mpg mpeg 3gp ts m2ts".split(" ")),
    audio: new Set("mp3 wav flac aac m4a ogg wma ape opus".split(" ")),
    archive: new Set("zip rar 7z tar gz tgz bz2 xz iso cab".split(" ")),
    pdf: new Set(["pdf"]),
    word: new Set("doc docx odt rtf wps".split(" ")),
    excel: new Set("xls xlsx csv ods et".split(" ")),
    slides: new Set("ppt pptx key odp dps".split(" ")),
    text: new Set("txt md markdown log json xml yaml yml ini conf cfg".split(" ")),
    code: new Set("js mjs cjs ts tsx jsx html htm css scss less c cpp h hpp java go rs py rb php sh bash ps1 bat sql lua swift kt".split(" ")),
    app: new Set("exe msi apk dmg pkg deb rpm appimage ipa".split(" ")),
  };
  function fileKind(item) {
    if (item.folder) return "folder";
    const name = String(item.name || "");
    const dot = name.lastIndexOf(".");
    if (dot <= 0 || dot === name.length - 1) return "other";
    const ext = name.slice(dot + 1).toLowerCase();
    for (const [kind, set] of Object.entries(FILE_EXTS)) if (set.has(ext)) return kind;
    return "other";
  }
  function fileIcon(item) { return FILE_ICONS[fileKind(item)] || FILE_ICONS.other; }
  function isRawDngName(name) { return /\.dng$/i.test(String(name || "")); }

  // -------------------------------------------------------------------------
  // Formatting / helpers
  // -------------------------------------------------------------------------
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function fmtSize(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return "—";
    if (n < 1024) return `${n} B`;
    const u = ["KB", "MB", "GB", "TB"];
    let v = n / 1024, i = 0;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i += 1; }
    return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
  }
  function fmtTime(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "—";
    const d = new Date(n > 1e12 ? n : n * 1000);
    if (Number.isNaN(d.getTime())) return "—";
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  function fmtShortTime(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "—";
    const d = new Date(n > 1e12 ? n : n * 1000);
    if (Number.isNaN(d.getTime())) return "—";
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  function fmtNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString("zh-CN") : "—";
  }
  function clamp(x, a = 0, b = 1) { return Math.max(a, Math.min(b, x)); }
  let toastTimer = null;
  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 2700);
  }
  function debounce(fn, wait = 280) {
    let timer = null;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
  }

  async function api(path, options = {}) {
    const opts = { ...options, cache: "no-store", headers: { ...(options.headers || {}) } };
    if (opts.body !== undefined && typeof opts.body === "string" && !Object.keys(opts.headers).some((k) => k.toLowerCase() === "content-type")) {
      opts.headers["Content-Type"] = "application/json";
    }
    if (!Object.keys(opts.headers).some((k) => k.toLowerCase() === "x-memosync-csrf")) {
      opts.headers["X-Memosync-CSRF"] = "1";
    }
    const response = await fetch(apiBase + path, opts);
    let data = null;
    try { data = await response.json(); } catch { /* ignore non-JSON error */ }
    if (!response.ok || (data && data.ok === false)) {
      const error = new Error((data && (data.error || data.message)) || `请求失败（${response.status}）`);
      error.code = data && data.code;
      error.authRequired = !!(data && data.auth_required) || response.status === 401;
      if (error.code === "access_auth_required") showAccessGate(true);
      else if (error.authRequired) authRequired();
      throw error;
    }
    return data ?? {};
  }

  function authRequired() {
    state.loggedIn = false;
    state.device = null;
    state.status = null;
    // Keep all elements intact, but lock access behind the login modal.
    if (!$("#modal").open) openLoginModal();
  }

  function rememberRecent(item) {
    if (!item || !item.path) return;
    const entry = { name: item.name, path: item.path, folder: !!item.folder, size: item.size ?? null, mtime: item.mtime || 0 };
    state.recent = [entry, ...state.recent.filter((x) => x.path !== entry.path)].slice(0, 80);
    try { localStorage.setItem("hc-recent", JSON.stringify(state.recent)); } catch { /* ignore */ }
  }
  function readStored() {
    try { state.recent = JSON.parse(localStorage.getItem("hc-recent") || "[]"); } catch { state.recent = []; }
    try { state.stars = JSON.parse(localStorage.getItem("hc-stars") || "{}") || {}; } catch { state.stars = {}; }
  }
  function toggleStar(item) {
    if (!item) return;
    const on = !state.stars[item.path];
    if (on) state.stars[item.path] = { name: item.name, path: item.path, folder: !!item.folder, size: item.size ?? null, mtime: item.mtime || 0 };
    else delete state.stars[item.path];
    try { localStorage.setItem("hc-stars", JSON.stringify(state.stars)); } catch { /* ignore */ }
    toast(on ? "已添加收藏" : "已取消收藏");
    renderFilesView();
  }

  // -------------------------------------------------------------------------
  // Modal helpers
  // -------------------------------------------------------------------------
  function modalSnapshot() {
    return { title: $("#dialogTitle").textContent, html: $("#content").innerHTML, wide: $("#modal").classList.contains("wide") };
  }
  function showModal(title, html, options = {}) {
    const modal = $("#modal");
    const stack = options.stack !== false;
    if (modal.open && stack && !options.replace) state.modalStack.push(modalSnapshot());
    if (!modal.open) state.modalStack = [];
    $("#dialogTitle").textContent = title;
    $("#content").innerHTML = html;
    modal.classList.toggle("wide", !!options.wide);
    $("#back").hidden = !state.modalStack.length;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  function modalReplace(title, html, options = {}) {
    showModal(title, html, { ...options, replace: true, stack: false });
  }
  function modalBack() {
    if (!state.modalStack.length) return;
    const prev = state.modalStack.pop();
    $("#dialogTitle").textContent = prev.title;
    $("#content").innerHTML = prev.html;
    $("#modal").classList.toggle("wide", !!prev.wide);
    $("#back").hidden = !state.modalStack.length;
    if (state.modalPage === "login") closeLoginModal();
  }
  function closeModal() {
    const modal = $("#modal");
    if (modal.open) modal.close();
  }
  function modalRow(label, value) {
    return `<div class="detail"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
  }

  let actionCallback = null;
  function showAction(title, html, label, callback) {
    $("#actionTitle").textContent = title;
    $("#actionBody").innerHTML = html;
    $("#confirmBar").hidden = !callback;
    $("#confirm").textContent = label || "确定";
    $("#error").textContent = "";
    actionCallback = callback || null;
    $("#action").showModal();
    const input = $("#actionBody input,#actionBody select,#actionBody textarea");
    if (input) setTimeout(() => input.focus(), 0);
  }
  function closeAction() { if ($("#action").open) $("#action").close(); }

  // -------------------------------------------------------------------------
  // Login / account
  // -------------------------------------------------------------------------
  function stopLoginTimers() {
    if (state.loginTimer) { clearInterval(state.loginTimer); state.loginTimer = null; }
    if (state.loginCountdown) { clearInterval(state.loginCountdown); state.loginCountdown = null; }
  }
  function closeLoginModal() {
    stopLoginTimers();
    state.modalPage = "";
    closeModal();
  }
  function loginView(message = "") {
    const login = state.login;
    const qr = login ? `<div class="loginQr"><img src="/api/login/qr.svg?t=${login.stamp}" alt="华为账号扫码登录二维码"></div>
      <p class="hint" id="loginExpire">二维码 ${login.remain} 秒后过期</p>
      <p class="hint">打开华为手机扫一扫，并在手机上确认授权。</p>
      <details style="margin-top:12px"><summary>无法扫码？手动输入验证码</summary><p class="hint">验证码：<b>${esc(login.user_code)}</b></p><p><a href="${esc(login.full_url)}" target="_blank" rel="noopener noreferrer">打开华为账号授权页面</a></p></details>`
      : `<p class="hint">使用华为账号扫码授权后，即可查看和管理家庭存储。</p>`;
    return `<div style="padding:8px 0 4px">
      ${qr}
      <p id="loginError" class="hint" style="color:var(--danger)">${esc(message)}</p>
      <div class="prefs" style="margin-top:16px">
        <button type="button" data-action="login-start">${login ? "刷新二维码" : "扫码登录华为账号"}</button>
        <button type="button" data-action="account-close">关闭</button>
      </div>
    </div>`;
  }
  async function openLoginModal(message = "") {
    state.modalPage = "login";
    state.modalStack = [];
    stopLoginTimers();
    showModal("登录华为账号", loginView(message), { wide: false, stack: false, replace: true });
    await startLoginQr();
  }
  async function startLoginQr() {
    stopLoginTimers();
    try {
      const data = await api("/api/login/start", { method: "POST", body: "{}" });
      const info = data.login || data;
      state.login = {
        user_code: info.user_code || data.user_code || "",
        full_url: info.full_url || data.full_url || "",
        stamp: Date.now(),
        remain: Number(info.scan_remaining ?? data.scan_expire_in ?? 120) || 120,
      };
      showLoginQr();
      state.loginCountdown = setInterval(() => {
        if (!state.login) return;
        state.login.remain = Math.max(0, state.login.remain - 1);
        const el = $("#loginExpire");
        if (el) el.textContent = state.login.remain > 0 ? `二维码 ${state.login.remain} 秒后过期` : "二维码已过期，请刷新";
      }, 1000);
      state.loginTimer = setInterval(pollLoginStatus, 3000);
    } catch (error) {
      showLoginMessage(error.message || "申请登录二维码失败");
    }
  }
  function showLoginQr() {
    if (state.modalPage !== "login") return;
    $("#content").innerHTML = modalLoginHtml();
    $("#back").hidden = true;
  }
  function modalLoginHtml() { return loginView(""); }
  function showLoginMessage(message) {
    const el = $("#loginError");
    if (el) el.textContent = message;
    else if (state.modalPage === "login") $("#content").innerHTML = loginView(message);
  }
  async function pollLoginStatus() {
    try {
      const data = await api("/api/login/status");
      if (data.status === "authorized") {
        stopLoginTimers();
        closeModal();
        toast("华为账号登录成功");
        await refreshStatus();
        await initializeAfterLogin();
      } else if (data.status === "pending") {
        const info = data.login;
        if (info && (!state.login || info.user_code !== state.login.user_code)) {
          state.login = { user_code: info.user_code || "", full_url: info.full_url || "", stamp: Date.now(), remain: Number(info.scan_remaining || 0) || 120 };
          showLoginQr();
        }
      } else if (data.status === "expired" || data.status === "error") {
        stopLoginTimers();
        state.login = null;
        showLoginMessage(data.error || "二维码已过期，请刷新后重试");
      }
    } catch (error) {
      stopLoginTimers();
      showLoginMessage(error.message || "检查登录状态失败");
    }
  }
  async function refreshStatus() {
    const status = await api("/api/status");
    state.status = status;
    state.loggedIn = !!status.logged_in;
    state.device = status.device || null;
    state.version = status.version || "";
    state.profile = {
      nickname: String(status.nickname || ""),
      avatarUrl: String(status.avatar_url || ""),
    };
    const profile = $(".profile span");
    if (profile) profile.textContent = state.loggedIn ? (state.profile.nickname || "华为账号") : "未登录";
    const avatar = $(".profile img");
    if (avatar) {
      avatar.referrerPolicy = "no-referrer";
      if (state.loggedIn && state.profile.avatarUrl) {
        if (avatar.dataset.avatarUrl !== state.profile.avatarUrl) {
          avatar.dataset.avatarUrl = state.profile.avatarUrl;
          avatar.onerror = () => {
            avatar.onerror = null;
            avatar.dataset.avatarUrl = "";
            avatar.src = "/icon.png";
          };
          avatar.src = state.profile.avatarUrl;
        }
      } else {
        avatar.dataset.avatarUrl = "";
        avatar.src = "/icon.png";
      }
      avatar.alt = state.profile.nickname || "华为账号";
    }
    return status;
  }
  async function logout() {
    stopLoginTimers();
    try {
      await api("/api/logout", { method: "POST", body: "{}" });
    } catch (error) { toast(error.message || "退出失败"); return; }
    state.loggedIn = false; state.device = null; state.overview = null; state.covers = {}; state.coversLoaded = false;
    state.files = []; state.jobs = []; state.cwd = "/file/"; state.jobsLoaded = false;
    closeModal();
    toast("已退出登录");
    await openLoginModal();
  }
  async function ensureDeviceSelected() {
    if (!state.loggedIn) return false;
    try {
      const data = await api("/api/devices");
      const devices = data.devices || [];
      if (!devices.length) {
        await refreshStatus();
        return false;
      }
      let selectedId = String(data.selected || (state.device && state.device.dev_id) || "");
      if (!selectedId || !devices.some((device) => String(device.dev_id || "") === selectedId)) {
        const firstId = String(devices[0].dev_id || "");
        if (!firstId) {
          await refreshStatus();
          return false;
        }
        await api("/api/device/select", { method: "POST", body: JSON.stringify({ dev_id: firstId }) });
        selectedId = firstId;
      }
      await refreshStatus();
      return !!state.device;
    } catch (error) {
      console.warn("device auto-selection unavailable:", error);
      try { await refreshStatus(); } catch { /* keep the caller's fallback */ }
      return !!state.device;
    }
  }
  async function initializeAfterLogin() {
    if (state.loggedIn) {
      if (await ensureDeviceSelected()) await showPage(state.page || "files", { reload: true });
      else await openAccountModal();
    } else {
      await openLoginModal();
    }
  }
  async function openAccountModal() {
    if (!state.loggedIn) return openLoginModal();
    try {
      const data = await api("/api/devices");
      const devices = data.devices || [];
      const rows = devices.length ? devices.map((device) => {
        const selected = state.device && state.device.dev_id === device.dev_id;
        return `<button type="button" class="tool" style="width:100%;justify-content:space-between;margin:6px 0" data-action="select-device" data-id="${esc(device.dev_id)}"><span>${esc(device.name || "家庭存储")} <small style="color:var(--muted)">${esc(device.model || "")}</small></span><span>${selected ? "当前设备" : "选择"}</span></button>`;
      }).join("") : `<p class="hint">没有找到设备。</p>`;
      const who = (state.profile && state.profile.nickname) || "华为账号";
      const html = `<div class="member flex" style="margin:0 0 12px">${memberAvatar({ nick: who }, 0)}<span>${esc(who)}<small>已登录华为账号${state.status && state.status.uid ? ` · ${esc(state.status.uid)}` : ""}</small></span></div><div style="margin:12px 0">${rows}</div><div class="prefs"><button type="button" data-action="logout">退出登录</button></div>`;
      state.modalPage = "account";
      showModal("账号与设备", html, { stack: false });
    } catch (error) { toast(error.message || "读取设备失败"); }
  }

  // -------------------------------------------------------------------------
  // Overview
  // -------------------------------------------------------------------------
  function overviewMemoryPercent(status) {
    const total = Number(status && status.mem_total_bytes);
    const used = Number(status && status.mem_used_bytes);
    if (!(total > 0) || !Number.isFinite(used)) return NaN;
    return clamp((used / total) * 100, 0, 100);
  }
  function pushOverviewHistory(status) {
    const entries = {
      cpu: Number(status && status.cpu_usage),
      ram: overviewMemoryPercent(status),
      temp: Number(status && status.cpu_temp),
    };
    for (const key of Object.keys(entries)) {
      if (!Number.isFinite(entries[key])) continue;
      const list = state.history[key];
      list.push(entries[key]);
      if (list.length > 32) list.shift();
    }
  }
  function updatedText() {
    if (!state.overviewFetchedAt) return "";
    const s = Math.max(0, Math.floor((Date.now() - state.overviewFetchedAt) / 1000));
    return s < 60 ? "刚刚更新" : `${Math.floor(s / 60)} 分钟前更新`;
  }
  function memberAvatar(user, index = 0) {
    const nick = String(user && user.nick || "家庭成员");
    const initial = Array.from(nick.trim())[0] || "家";
    const gradients = ["linear-gradient(145deg,#5a8cff,#8ab5ff)", "linear-gradient(145deg,#8a6de9,#bca2ff)", "linear-gradient(145deg,#2db4a2,#75d9c8)", "linear-gradient(145deg,#e88e66,#f4b99c)"];
    const profile = state.profile || {};
    if (profile.avatarUrl && profile.nickname && nick.toLowerCase() === String(profile.nickname).toLowerCase()) {
      return `<img class="avatar" src="${esc(profile.avatarUrl)}" referrerpolicy="no-referrer" alt="${esc(nick)}">`;
    }
    return `<span class="avatar" style="background:${gradients[index % gradients.length]}">${esc(initial)}</span>`;
  }
  function sparkSvg(values, color = "currentColor") {
    const nums = (values || []).filter((v) => Number.isFinite(v));
    if (!nums.length) nums.push(0);
    if (nums.length === 1) nums.push(nums[0]);
    while (nums.length < 4) nums.push(nums[nums.length - 1]);
    const w = 155, h = 40, pad = 4;
    const lo = Math.min(...nums), hi = Math.max(...nums), range = hi - lo;
    const pts = nums.map((v, i) => {
      const x = pad + ((w - pad * 2) * i) / (nums.length - 1);
      const y = pad + (h - pad * 2) * (1 - (range > 1e-6 ? (v - lo) / range : 0.5));
      return [x, y];
    });
    // Catmull-Rom-style cubic segments keep the system-status traces smooth.
    const smoothed = pts.map(([x, y], i) => {
      if (!i) return `M${x.toFixed(1)},${y.toFixed(1)}`;
      const p0 = pts[i - 2] || pts[i - 1];
      const p1 = pts[i - 1];
      const p2 = pts[i];
      const p3 = pts[i + 1] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6, 1, h - 1);
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6, 1, h - 1);
      return `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }).join(" ");
    const d = smoothed;
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="spark" style="color:${color}" aria-hidden="true"><path d="${d} L${w},${h} L0,${h} Z" fill="currentColor" fill-opacity=".16"/><path d="${d}" stroke="currentColor" stroke-width="1.75" fill="none" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }

  const SAMPLE = {
    photo: "/assets/homecloud/samples/snow2.jpg",
    video: "/assets/homecloud/samples/sea2.jpg",
    albums: "/assets/homecloud/samples/pine0.jpg",
    trash: "/assets/homecloud/samples/hill0.jpg",
    face: "/assets/homecloud/samples/girl0.jpg",
    place: "/assets/homecloud/samples/city1.jpg",
    scene: "/assets/homecloud/samples/dog1.jpg",
  };

  async function loadCovers() {
    if (state.coversLoading || state.coversLoaded) return;
    state.coversLoading = true;
    try {
      const albumData = await api("/api/albums");
      const groups = albumData.groups || [];
      const pick = (key) => {
        const group = groups.find((item) => item.key === key);
        return (group && group.albums || []).find((album) => album.thumb_url)?.thumb_url || "";
      };
      const firstPhoto = async (albumId, albumType) => {
        try {
          const data = await api(`/api/album/photos?album_id=${albumId}&album_type=${albumType}&num=1&last_cre_time=0&last_row_id=0`);
          return (data.photos || []).find((photo) => photo.thumb_url)?.thumb_url || "";
        } catch (error) {
          console.warn("cover photo unavailable:", error);
          return "";
        }
      };
      const [video, trashData] = await Promise.all([
        firstPhoto(2, 2),
        api("/api/photo-trash?offset=0&num=1").catch(() => null),
      ]);
      const systemCover = pick("system") || pick("face") || pick("place") || pick("scene");
      state.covers = {
        photo: systemCover,
        video,
        albums: systemCover,
        trash: (trashData && trashData.photos || []).find((item) => item.thumb_url)?.thumb_url || "",
        face: pick("face"),
        place: pick("place"),
        scene: pick("scene"),
      };
      state.coversLoaded = true;
      if (state.page === "overview") renderOverview();
    } catch (error) {
      console.warn("overview covers unavailable:", error);
    } finally {
      state.coversLoading = false;
    }
  }

  function renderOverview() {
    const host = $("#overviewPage");
    if (!host) return;
    const data = state.overview;
    if (!data) {
      host.innerHTML = `<div class="flex sectionbar overviewBar"><h2>家庭存储</h2></div><div class="panel"><p class="hint">正在读取设备信息…</p></div>`;
      return;
    }
    const counts = data.albums || {};
    const storage = data.storage || {};
    const usage = data.account_usage || {};
    const status = data.status || {};
    const device = data.device || {};
    const usb = data.usb || {};
    const users = Array.isArray(data.users) ? data.users : [];
    const slots = Array.isArray(storage.slots) ? storage.slots : [];
    const usedPercent = clamp(Number(storage.usage_percent) || 0, 0, 100);
    const memPercent = overviewMemoryPercent(status);
    const online = data.online === true;
    const onlineText = data.online === true ? "在线" : data.online === false ? "离线" : "状态未知";
    const cover = (key) => state.covers[key] || SAMPLE[key] || SAMPLE.photo;
    const metrics = [
      ["cpu", "CPU 使用率", status.cpu_usage, "%", "var(--accent)", state.history.cpu],
      ["ram", "内存使用率", Number.isFinite(memPercent) ? Math.round(memPercent) : null, "%", "var(--blue)", state.history.ram],
      ["temp", "CPU 温度", status.cpu_temp, "°C", "var(--orange)", state.history.temp],
    ].map(([key, title, value, unit, color, history]) => `<button class="metric" type="button" data-go="device" style="--color:${color}" title="最近采样趋势"><i>${icon(key)}</i><span>${title}</span>${sparkSvg(history, color)}<b>${value === null || value === undefined || value === "" ? "—" : `${esc(value)}<small>${unit}</small>`}</b></button>`).join("");
    const coverData = [
      ["media:photos", "image", "照片", counts.photos, "photo"],
      ["media:videos", "video", "视频", counts.videos, "video"],
      ["media:albums", "album", "相册", counts.all_albums, "albums"],
      ["media:trash", "trash", "最近删除", counts.trash, "trash"],
    ];
    const covers = coverData.map(([go, ic, title, value, key]) => `<button class="cover" type="button" data-go="${go}"><img src="${esc(cover(key))}" alt=""><span class="flex">${icon(ic)}${title}</span><strong>${fmtNumber(value)}</strong></button>`).join("");
    const smartData = [
      ["smart:face", "users", "人物相册", counts.face_albums],
      ["smart:place", "place", "地点相册", counts.place_albums],
      ["smart:scene", "sparkles", "场景相册", counts.scene_albums],
    ];
    const smart = smartData.map(([go, ic, title, value]) => `<button class="collection" type="button" data-go="${go}"><i class="smartIcon">${icon(ic)}</i><span>${title}<b>${fmtNumber(value)}</b></span></button>`).join("");
    const members = users.length ? users.map((user, index) => {
      const nick = user.nick || "家庭成员";
      return `<button class="member" type="button" data-go="family">${memberAvatar(user, index)}<span>${esc(nick)}<small>${user.is_admin ? "管理员" : "普通成员"}</small></span></button>`;
    }).join("") : `<p class="hint">未读取到家庭成员</p>`;
    const drives = slots.length ? slots.map((slot) => {
      if (!slot.exists) return `<button class="drive" type="button" data-go="storage"><i class="diskIcon">${icon("disk")}</i><span>盘位 ${esc(slot.slot)}<small>未安装 / 未识别</small></span></button>`;
      const pct = Number(slot.total_bytes) > 0 ? clamp((Number(slot.used_bytes) / Number(slot.total_bytes)) * 100, 0, 100) : 0;
      return `<button class="drive" type="button" data-go="storage"><i class="diskIcon">${icon("disk")}</i><span>盘位 ${esc(slot.slot)}${slot.serial ? ` · ${esc(slot.serial)}` : ""}<small>${esc(fmtSize(slot.used_bytes))} / ${esc(fmtSize(slot.total_bytes))}</small></span><span class="track"><span style="width:${pct}%"></span></span></button>`;
    }).join("") : `<p class="hint">未读取到盘位信息</p>`;
    host.innerHTML = `
      <div class="flex sectionbar overviewBar">
        <h2>家庭存储<span class="online">${onlineText}</span></h2>
        <div class="flex tools"><span id="updated">${esc(updatedText())}</span><button id="refresh" type="button">${icon("refresh")}刷新</button></div>
      </div>
      <div class="board">
        <section class="panel hero">
          <div class="flex pair"><h2>存储空间</h2><button class="sub" type="button" data-go="storage">存储详情${icon("right")}</button></div>
          <div class="spaceBody flex">
            <div class="donut" style="background:conic-gradient(var(--accent) ${usedPercent}%, var(--line) 0)"><span>${usedPercent.toFixed(1)}%</span>已用</div>
            <div class="spaceDetails"><span>已用容量</span><span class="amount"><strong>${esc(fmtSize(storage.used_bytes))}</strong> <span>/ ${esc(fmtSize(storage.total_bytes))}</span></span><span>可用 ${esc(fmtSize(storage.free_bytes))}</span></div>
          </div>
          <p>${esc(device.model || "—")}<span class="sep"></span>系统版本 ${esc(device.software_version || "—")}</p>
        </section>
        <section class="panel status">
          <div class="flex pair"><h2>系统状态</h2><button class="sub" type="button" data-go="device">设备详情${icon("right")}</button></div>
          <div id="metrics">${metrics}</div>
        </section>
      </div>
      <section>
        <div class="flex sectionbar"><h2>相册</h2><button class="sub" type="button" data-go="albums">查看全部${icon("right")}</button></div>
        <div class="covers" id="covers">${covers}</div>
      </section>
      <div class="lower">
        <section class="panel smart"><div class="flex pair"><h2>智能相册</h2><button class="sub" type="button" data-go="smart">查看全部${icon("right")}</button></div><div id="smartRow">${smart}</div></section>
        <section class="panel household"><div class="flex pair"><h2>家庭成员 <span class="total">${users.length}</span></h2><button class="sub" type="button" data-go="family">查看详情${icon("right")}</button></div><div id="members">${members}</div></section>
      </div>
      <section class="panel bays"><div class="flex pair"><h2>存储盘位</h2><button class="sub" type="button" data-go="storage">存储详情${icon("right")}</button></div><div id="drives">${drives}</div></section>
      <footer class="flex"><span>家庭存储管家 · fnOS 管理</span><button type="button" data-go="about">关于</button></footer>`;
    const rail = $(".railDisk");
    if (rail) {
      const onlineEl = $(".online", rail);
      if (onlineEl) onlineEl.textContent = onlineText;
      const track = $(".track span", rail);
      if (track) track.style.width = `${usedPercent}%`;
      const space = $(".railSpace", rail);
      if (space) space.innerHTML = `${esc(fmtSize(storage.used_bytes))} <span>/ ${esc(fmtSize(storage.total_bytes))}</span>`;
    }
  }

  async function loadOverview() {
    if (!canBrowse()) return;
    if (state.overviewLoading) return;
    state.overviewLoading = true;
    renderOverview();
    try {
      const data = await api("/api/overview");
      state.overview = data;
      state.overviewFetchedAt = Date.now();
      pushOverviewHistory(data.status || {});
      state.overviewLoading = false;
      renderOverview();
      if (!state.coversLoaded && !state.coversLoading) loadCovers();
    } catch (error) {
      state.overviewLoading = false;
      renderOverview();
      toast(error.message || "概览加载失败");
    }
  }
  function canBrowse() {
    return state.loggedIn && !!state.device;
  }

  function overviewValue(value, suffix = "") {
    return value === null || value === undefined || value === "" ? "—" : `${value}${suffix}`;
  }
  function openStorageDetails() {
    const data = state.overview;
    if (!data) return toast("概览数据还没有加载");
    const storage = data.storage || {};
    const usage = data.account_usage || {};
    const usb = data.usb || {};
    const rows = [
      ["磁盘已用", `${fmtSize(storage.used_bytes)} / ${fmtSize(storage.total_bytes)}`],
      ["磁盘使用率", `${(Number(storage.usage_percent) || 0).toFixed(1)}%`],
      ["可用空间", fmtSize(storage.free_bytes)],
      ["账号已用容量", `${fmtSize(usage.used_bytes)} / ${fmtSize(usage.total_bytes)}`],
      ["用户文件 / 系统占用", `${fmtSize(usage.user_bytes)} / ${fmtSize(usage.sys_bytes)}`],
      ["公共空间", fmtSize(usage.public_bytes)],
      ["成员空间", fmtSize(usage.members_bytes)],
    ];
    for (const slot of (storage.slots || [])) {
      if (!slot.exists) rows.push([`盘位 ${slot.slot}`, "未安装 / 未识别"]);
      else {
        const pct = Number(slot.total_bytes) > 0 ? (Number(slot.used_bytes) / Number(slot.total_bytes)) * 100 : 0;
        rows.push([`盘位 ${slot.slot}${slot.serial ? ` · ${slot.serial}` : ""}`, `${fmtSize(slot.used_bytes)} / ${fmtSize(slot.total_bytes)} · ${pct.toFixed(1)}%`]);
      }
    }
    rows.push(["USB 外接存储", usb.connected ? `${fmtNumber(usb.count)} 个设备` : "未连接"]);
    showModal("存储详情", rows.map(([a, b]) => modalRow(a, b)).join(""), { wide: false });
  }
  function openDeviceDetails() {
    const data = state.overview;
    if (!data) return toast("概览数据还没有加载");
    const device = data.device || {};
    const status = data.status || {};
    const usb = data.usb || {};
    const mem = overviewMemoryPercent(status);
    const rows = [
      ["设备名称", device.name || "家庭存储"],
      ["设备状态", data.online === true ? "在线" : data.online === false ? "离线" : "未知"],
      ["设备型号", device.model || "—"],
      ["软件版本", device.software_version || "—"],
      ["序列号", device.serial || "—"],
      ["处理器", `${device.cpu || "—"}${device.cpu_cores ? ` · ${device.cpu_cores} 核` : ""}`],
      ["CPU 使用率 / 温度", `${overviewValue(status.cpu_usage, "%")} / ${overviewValue(status.cpu_temp, "°C")}`],
      ["运行内存", `${fmtSize(status.mem_used_bytes)} / ${fmtSize(status.mem_total_bytes)} · ${Number.isFinite(mem) ? `${Math.round(mem)}%` : "—"}`],
      ["USB 外接存储", usb.connected ? `${fmtNumber(usb.count)} 个设备` : "未连接"],
    ];
    showModal("设备详情", rows.map(([a, b]) => modalRow(a, b)).join(""), { wide: false });
  }
  function openFamilyModal() {
    const data = state.overview;
    const users = data && Array.isArray(data.users) ? data.users : [];
    const html = users.length
      ? users.map((user, index) => {
          const nick = user.nick || "家庭成员";
          return `<div class="member flex" style="margin:8px 0">${memberAvatar(user, index)}<span>${esc(nick)}<small>${user.is_admin ? "管理员" : "普通成员"}${user.usage_bytes ? ` · ${esc(fmtSize(user.usage_bytes))}` : ""}</small></span></div>`;
        }).join("")
      : `<p class="hint">未读取到家庭成员信息。</p>`;
    showModal("家庭成员", html + `<p class="note">共 ${users.length} 位用户（含管理员）。</p>`, { wide: false });
  }
  function openAboutModal() {
    showModal("关于", `<p>家庭存储管家是面向 fnOS 的第三方非官方管理工具，适用于局域网内的华为家庭存储。</p><p class="hint">账号登录实现来自 xiasi0/ha-huawei-smarthome（GPL-3.0）；云端与局域网协议客户端为本项目独立实现，整体按 GPL-3.0 分发。应用图标为原创设计；概览示例图片来自随包附带的 Unsplash 图片。</p><p class="hint">版本 ${esc(state.version || "—")} · 文件数据通过局域网直连家庭存储设备。</p><p class="hint">访问会话在浏览器中保持 7 天；应用重启不会掉登录，退出、锁定或修改密码后需要重新输入。</p><div class="prefs"><button type="button" data-action="change-access-password">修改访问密码</button><button type="button" data-action="lock-access">锁定应用</button></div>`, { wide: false });
  }

  function openChangeAccessPassword() {
    showModal("修改访问密码", `<form id="changeAccessForm" autocomplete="off" style="display:flex;flex-direction:column;gap:12px"><label class="accessField"><span>当前访问密码</span><input id="currentAccessPassword" type="password" autocomplete="current-password" required maxlength="128"></label><label class="accessField"><span>新访问密码</span><input id="newAccessPassword" type="password" autocomplete="new-password" required minlength="8" maxlength="128" placeholder="至少 8 位"></label><label class="accessField"><span>确认新访问密码</span><input id="newAccessPassword2" type="password" autocomplete="new-password" required minlength="8" maxlength="128"></label><p id="changeAccessError" role="alert" style="min-height:18px;margin:0;color:var(--danger);font-size:.83rem"></p><button type="submit" class="tool primary" id="changeAccessSubmit">保存新密码</button></form>`, { wide: false });
    const form = $("#changeAccessForm");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const errorEl = $("#changeAccessError");
      if (errorEl) errorEl.textContent = "";
      const current = String(($("#currentAccessPassword") || {}).value || "");
      const newPassword = String(($("#newAccessPassword") || {}).value || "");
      const confirm = String(($("#newAccessPassword2") || {}).value || "");
      if (newPassword.length < 8) { if (errorEl) errorEl.textContent = "新访问密码至少需要 8 位"; return; }
      if (newPassword !== confirm) { if (errorEl) errorEl.textContent = "两次输入的新访问密码不一致"; return; }
      const submit = $("#changeAccessSubmit");
      if (submit) submit.disabled = true;
      try {
        await api("/api/auth/password", { method: "POST", body: JSON.stringify({ current_password: current, new_password: newPassword }) });
        toast("访问密码已修改");
        closeModal();
      } catch (error) {
        if (errorEl) errorEl.textContent = error.message || "修改失败";
      } finally {
        if (submit) submit.disabled = false;
      }
    });
  }

  // -------------------------------------------------------------------------
  // File manager
  // -------------------------------------------------------------------------
  function normalizeFile(raw) {
    const p = String(raw.path || "");
    const folder = raw.is_dir === true || raw.folder === true || (raw.is_dir === undefined && p.endsWith("/"));
    return { ...raw, path: p, name: raw.name || p.replace(/\/+$/, "").split("/").pop() || "/", folder, size: raw.size ?? null, mtime: Number(raw.mtime) || 0 };
  }
  function parentPath(path) {
    const s = String(path || "").replace(/\/+$/, "");
    const i = s.lastIndexOf("/");
    return i > 0 ? s.slice(0, i + 1) : "/file/";
  }
  function fileKey(item) { return item.path || (item.rid !== undefined ? `rid:${item.rid}` : item.name || ""); }
  function isSuppressed(path) {
    const until = state.recentlyDeleted.get(path);
    if (!until) return false;
    if (until > Date.now()) return true;
    state.recentlyDeleted.delete(path);
    return false;
  }
  function sortedItems(items) {
    if (!state.sort) return items;
    const list = items.slice();
    list.sort((a, b) => {
      let av, bv;
      if (state.sort === "name") { av = String(a.name || ""); bv = String(b.name || ""); }
      else if (state.sort === "size") { av = Number(a.size || 0); bv = Number(b.size || 0); }
      else { av = Number(a.mtime || 0); bv = Number(b.mtime || 0); }
      if (av < bv) return state.asc ? -1 : 1;
      if (av > bv) return state.asc ? 1 : -1;
      return 0;
    });
    return list;
  }
  function sortAlbumPhotos(photos, key, asc) {
    if (!key) return photos;
    const list = photos.slice();
    list.sort((a, b) => {
      let av, bv;
      if (key === "name") {
        av = String(a.name || "");
        bv = String(b.name || "");
        return asc ? av.localeCompare(bv, "zh-Hans-CN") : bv.localeCompare(av, "zh-Hans-CN");
      }
      if (key === "size") { av = Number(a.size || 0); bv = Number(b.size || 0); }
      else { av = Number(a.mtime || a.createTime || 0); bv = Number(b.mtime || b.createTime || 0); }
      if (av < bv) return asc ? -1 : 1;
      if (av > bv) return asc ? 1 : -1;
      return 0;
    });
    return list;
  }
  function sortAlbumDetail() {
    const detail = state.albumDetail;
    if (!detail) return;
    detail.photos = sortAlbumPhotos(detail.photos || [], state.albumSort, state.albumAsc);
    const gallery = galleries.get(detail.gid);
    if (gallery) gallery.photos = detail.photos;
  }
  function startUpload(files) {
    if (!files.length || !canBrowse()) return;
    (async () => {
      let ok = 0;
      for (const file of files) {
        try {
          const dest = `${state.cwd}${file.name}`;
          const response = await fetch(`/api/files/upload?dest_path=${encodeURIComponent(dest)}&category=user`, {
            method: "POST",
            headers: { "X-File-Size": String(file.size), "X-File-Mtime": String(file.lastModified || Date.now()), "X-Memosync-CSRF": "1" },
            body: file,
          });
          const result = await response.json().catch(() => null);
          if (!response.ok || !result || result.ok === false) throw new Error(result && result.error || `上传失败（${response.status}）`);
          ok += 1;
        } catch (error) { toast(`${file.name}：${error.message || error}`); }
      }
      if (ok) toast(`已提交 ${ok} 个文件的上传`);
      if (state.page === "files") await loadDirectory(state.cwd);
    })();
  }
  function editName(item) {
    const editing = !!item;
    showAction(editing ? "重命名" : "新建文件夹", `<input id="filename" maxlength="255" placeholder="输入名称" aria-label="名称" required value="${esc(item ? item.name : "")}">`, editing ? "保存" : "创建", async () => {
      const name = $("#filename").value.trim();
      if (!name || name === "." || name === ".." || name.includes("/") || name.includes("\\")) throw new Error("请输入有效名称，不能包含斜杠。");
      if (editing) {
        const newPath = `${parentPath(item.path)}${name}${item.folder ? "/" : ""}`;
        if (newPath === item.path) return true;
        await api("/api/files/rename", { method: "POST", body: JSON.stringify({ old_path: item.path, new_path: newPath, category: "user", is_dir: !!item.folder }) });
        toast("已重命名");
      } else {
        await api("/api/files/mkdir", { method: "POST", body: JSON.stringify({ path: `${state.cwd}${name}/`, category: "user" }) });
        toast("文件夹已创建");
      }
      await loadDirectory(state.cwd);
      return true;
    });
  }
  function downloadItem(item) {
    if (!item || item.folder) return;
    const a = document.createElement("a");
    a.href = `/api/files/download?path=${encodeURIComponent(item.path)}&category=user`;
    a.download = item.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  function recycleItems(items) {
    const list = items.filter(Boolean);
    if (!list.length) return;
    showAction("移到回收站", `<p>将${list.length === 1 ? `「${esc(list[0].name)}」` : `${list.length} 项`}移到回收站？可以随时恢复。</p>`, "移入", async () => {
      await api("/api/files/delete", { method: "POST", body: JSON.stringify({ paths: list.map((item) => item.path), category: "user" }) });
      const removed = new Set(list.map((item) => item.path));
      const until = Date.now() + 20000;
      for (const path of removed) {
        state.recentlyDeleted.set(path, until);
        delete state.stars[path];
      }
      state.recent = state.recent.filter((item) => !removed.has(item.path));
      try { localStorage.setItem("hc-recent", JSON.stringify(state.recent)); } catch { /* ignore */ }
      persistStars();
      state.files = state.files.filter((item) => !removed.has(item.path));
      if (state.searchItems) state.searchItems = state.searchItems.filter((item) => !removed.has(item.path));
      state.selected.clear();
      toast("已移到回收站");
      renderFilesView();
      return true;
    });
  }
  function openFileDetails(item) {
    if (!item) return;
    rememberRecent(item);
    if (item.folder) {
      if (state.page === "files") loadDirectory(item.path);
      else openFilesPath(item.path);
      return;
    }
  const kind = fileKind(item);
  const isDng = isRawDngName(item.name);
  const preview = kind === "image"
      ? `<img class="large" src="${isDng ? `/api/raw-preview?path=${encodeURIComponent(item.path)}` : `/api/media?path=${encodeURIComponent(item.path)}`}" loading="lazy" alt="${esc(item.name)}">${isDng ? `<p class="note">DNG 原始文件 · 由 LibRaw 生成预览，原文件不会被修改。</p>` : ""}`
      : `<p class="note">${kind === "video" ? "视频文件，可下载后用本地播放器观看。" : "该文件类型暂不支持直接预览。"}</p>`;
  const rows = [
      ["类型", isDng ? "DNG 原始文件" : kind === "other" ? "文件" : kind],
      ["大小", fmtSize(item.size)],
      ["修改时间", fmtTime(item.mtime)],
      ["位置", state.cwd],
    ];
    showModal(item.name || "文件", `${preview}${rows.map(([a, b]) => modalRow(a, b)).join("")}<div class="prefs"><a class="tool primary" href="/api/files/download?path=${encodeURIComponent(item.path)}&category=user" target="_blank" rel="noopener noreferrer" style="text-decoration:none">${icon("download")}下载原文件</a></div>`, { wide: true });
  }
  function openMore(button, item) {
    const pop = $("#pop");
    const page = state.page;
    let options = [];
    if (page === "files") {
      options = [
        ["info", icon("info"), item.folder ? "打开" : "查看详情"],
        ...(item.folder ? [] : [["download", icon("download"), "下载"]]),
        ["star", icon("star"), state.stars[item.path] ? "取消收藏" : "收藏"],
        ["edit", icon("edit"), "重命名"],
        ["trash", icon("trash"), "移到回收站"],
      ];
    } else if (page === "recent" || page === "stars") {
      options = [
        ["info", icon("info"), "查看详情"],
        ...(item.folder ? [] : [["download", icon("download"), "下载"]]),
        ["star", icon("star"), state.stars[item.path] ? "取消收藏" : "收藏"],
      ];
    } else if (page === "bin") {
      options = [["restore", icon("restore"), "恢复"]];
    }
    pop.innerHTML = options.map(([op, ic, label]) => `<button type="button" data-op="${op}">${ic}${label}</button>`).join("");
    pop.hidden = false;
    state.popItem = item;
    const rect = button.getBoundingClientRect();
    pop.style.left = `${Math.max(6, rect.right - pop.offsetWidth)}px`;
    pop.style.top = rect.bottom + pop.offsetHeight + 8 > innerHeight ? `${Math.max(6, rect.top - pop.offsetHeight - 4)}px` : `${rect.bottom + 4}px`;
  }
  function closePop() { const pop = $("#pop"); if (pop) pop.hidden = true; }

  function renderFilesView() {
    if (!state.loggedIn || !state.device) return;
    const isFiles = state.page === "files";
    const inSearch = isFiles && !!state.query;
    let source = [];
    if (isFiles) source = inSearch ? (state.searchItems || []) : state.files;
    else if (state.page === "recent") source = state.recent;
    else if (state.page === "stars") source = Object.values(state.stars || {});
    else if (state.page === "bin") source = state.binItems;
    const list = sortedItems(source);
    state.lastList = list;
    const selected = state.selected;
    const all = list.length > 0 && list.every((item) => selected.has(item.path));
    const cols = $("#columns");
    if (isFiles && selected.size > 0) {
      cols.classList.add("multi");
      cols.innerHTML = `<input type="checkbox" id="selectAll" aria-label="全选" ${all ? "checked" : ""}><span>已选 ${selected.size} 项</span><button type="button" data-many="star">${icon("star")}收藏</button><button type="button" data-many="trash">${icon("trash")}移入回收站</button>`;
    } else {
      cols.classList.remove("multi");
      if (isFiles) {
        const sortButton = (key, label) => `<button type="button" data-sort="${key}" class="${state.sort === key ? "sorted" : ""}">${label}${state.sort === key ? `<small>${state.asc ? "↑" : "↓"}</small>` : ""}</button>`;
        cols.innerHTML = `<input type="checkbox" id="selectAll" aria-label="全选" ${all ? "checked" : ""}>${sortButton("name", "名称")}${sortButton("size", "大小")}${sortButton("time", "修改时间")}<span></span>`;
      } else {
        cols.innerHTML = `<span></span><span>名称</span><span>大小</span><span>修改时间</span><span></span>`;
      }
    }
    const itemsEl = $("#items");
    itemsEl.classList.toggle("grid", state.grid);
    if (!list.length) {
      let message = "没有找到文件。";
      if (state.filesLoading || state.binLoading) message = "正在加载…";
      else if (state.filesError) message = state.filesError;
      else if (state.page === "recent") message = "最近还没有打开过文件。";
      else if (state.page === "stars") message = "还没有收藏文件。";
      else if (state.page === "bin") message = "回收站为空。";
      else if (inSearch) message = "没有找到匹配的文件。";
      itemsEl.innerHTML = `<div class="empty">${icon(inSearch ? "search" : "folder")}${esc(message)}</div>`;
    } else {
      itemsEl.innerHTML = list.map((item) => {
        const checked = isFiles && selected.has(item.path);
        const star = !!state.stars[item.path];
        const name = esc(item.name || "未命名");
        const box = isFiles ? `<input type="checkbox" aria-label="选择 ${name}" data-select="${esc(item.path)}" ${checked ? "checked" : ""}>` : `<span></span>`;
        const folderSize = item.folder ? "folderSize" : "";
        const sizeText = item.folder ? "—" : fmtSize(item.size);
        const tail = state.page === "bin"
          ? `<button class="square" type="button" data-restore-bin="${esc(item.rid)}" title="恢复" aria-label="恢复">${icon("restore")}</button>`
          : `<button class="square more" type="button" aria-label="更多操作 ${name}" data-more="${esc(fileKey(item))}">${icon("more")}</button>`;
        return `<div class="fileLine ${checked ? "selected" : ""}" data-key="${esc(fileKey(item))}">${box}<button class="entry" type="button" title="${name}"><span class="fileGlyph">${fileIcon(item)}</span><span>${name}</span>${star ? icon("star").replace("<svg", '<svg class="marked"') : ""}</button><span class="size ${folderSize}">${sizeText}</span><time>${fmtTime(item.mtime)}</time>${tail}</div>`;
      }).join("");
    }
    const countLabel = inSearch ? `搜索到 ${fmtNumber(list.length)} 项` : `共 ${fmtNumber(list.length)} 项`;
    $("#count").textContent = state.filesLoading ? "正在加载…" : countLabel;
    const search = $("#search"); if (search) search.hidden = !isFiles;
    const mkdir = $("#mkdir"); if (mkdir) mkdir.hidden = !isFiles;
    const upload = $("#upload"); if (upload) upload.hidden = !isFiles;
    const emptyBin = $("#emptyBin");
    if (emptyBin) emptyBin.hidden = state.page !== "bin" || !state.binItems.length;
    const create = $(".create"); if (create) create.hidden = !(isFiles || (state.page === "bin" && state.binItems.length > 0));
    const foot = $("#localLabel");
    if (foot) foot.textContent = state.page === "files" ? "文件数据直连局域网家庭存储" : state.page === "bin" ? "删除的文件可在设备回收站恢复" : state.page === "stars" ? "收藏保存在当前浏览器" : state.page === "recent" ? "最近打开的文件" : "";
    $("#listView").setAttribute("aria-pressed", String(!state.grid));
    $("#gridView").setAttribute("aria-pressed", String(state.grid));
    if (state.page === "files") drawCrumbs(); else drawStaticCrumbs();
  }
  function drawStaticCrumbs() {
    const title = labels[state.page] || "";
    $("#crumbs").innerHTML = `<span>${esc(title)}</span>`;
  }
  function drawCrumbs() {
    const root = "/file/";
    const suffix = state.cwd.startsWith(root) ? state.cwd.slice(root.length) : "";
    const parts = suffix.split("/").filter(Boolean);
    const crumbs = [`<button type="button" data-at="${root}">我的文件</button>`];
    let accum = root;
    parts.forEach((part, index) => {
      accum += part + "/";
      crumbs.push(icon("right"));
      if (index === parts.length - 1) crumbs.push(`<span>${esc(part)}</span>`);
      else crumbs.push(`<button type="button" data-at="${esc(accum)}">${esc(part)}</button>`);
    });
    $("#crumbs").innerHTML = crumbs.join("");
  }
  async function loadDirectory(path) {
    if (!canBrowse()) return;
    state.cwd = path || "/file/";
    state.files = [];
    state.filesLoading = true;
    state.filesError = "";
    state.query = "";
    state.searchItems = null;
    state.selected.clear();
    const search = $("#search"); if (search) search.value = "";
    renderFilesView();
    try {
      const query = new URLSearchParams({ path: state.cwd, category: "user", limit: "500", offset: "0" });
      const data = await api(`/api/files?${query.toString()}`);
      state.cwd = data.path || state.cwd;
      state.files = (data.items || []).map(normalizeFile).filter((item) => !isSuppressed(item.path));
      state.filesHasMore = !!data.has_more;
    } catch (error) {
      state.files = [];
      state.filesError = error.message || "文件加载失败";
    }
    state.filesLoading = false;
    renderFilesView();
  }
  let searchTimer = null;
  function queueSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 280);
  }
  async function runSearch() {
    if (state.page !== "files") return;
    const q = ($("#search").value || "").trim();
    state.query = q;
    state.selected.clear();
    if (!q) { state.searchItems = null; renderFilesView(); return; }
    const token = ++state.searchToken;
    try {
      const data = await api(`/api/files/search?q=${encodeURIComponent(q)}&category=user&limit=200&offset=0`);
      if (token !== state.searchToken) return;
      state.searchItems = ((data.data && data.data.files) || []).map(normalizeFile).filter((item) => !isSuppressed(item.path));
      renderFilesView();
    } catch (error) {
      if (token !== state.searchToken) return;
      state.searchItems = [];
      toast(error.message || "搜索失败");
      renderFilesView();
    }
  }
  async function loadBin() {
    if (!canBrowse()) return;
    state.binLoading = true;
    renderFilesView();
    try {
      const data = await api("/api/recycle?category=user&limit=200&offset=0");
      state.binItems = (data.items || []).map((item) => ({
        ...item,
        name: item.name || "未命名",
        folder: Number(item.type) === 4,
        mtime: Number(item.mtime) || 0,
      }));
      if (state.binItems.length) {
        state.binRetry = 0;
      } else if (state.page === "bin" && Number(state.binRetry || 0) < 2) {
        state.binRetry = Number(state.binRetry || 0) + 1;
        clearTimeout(state.binRetryTimer);
        state.binRetryTimer = setTimeout(() => { if (state.page === "bin") loadBin(); }, 1200);
      }
    } catch (error) { state.binItems = []; toast(error.message || "回收站加载失败"); }
    state.binLoading = false;
    renderFilesView();
  }
  async function restoreRecycle(item) {
    if (!item) return;
    try {
      await api("/api/recycle/recover", { method: "POST", body: JSON.stringify({ rid: item.rid, name: item.name, category: "user", item_type: Number(item.type) || 4 }) });
      toast("已提交恢复请求");
      await loadBin();
    } catch (error) { toast(error.message || "恢复失败"); }
  }
  function emptyRecycleBin() {
    if (!state.binItems.length) return;
    showAction("清空回收站", "<p>将永久删除回收站中的全部文件，且无法恢复。确定继续吗？</p>", "清空回收站", async () => {
      await api("/api/recycle/clear", { method: "POST", body: JSON.stringify({ category: "user" }) });
      state.binItems = [];
      toast("回收站已清空");
      renderFilesView();
      return true;
    });
  }
  function performFileOp(op, item) {
    if (!item) return;
    if (op === "info") openFileDetails(item);
    else if (op === "download") downloadItem(item);
    else if (op === "star") toggleStar(item);
    else if (op === "edit") editName(item);
    else if (op === "trash") recycleItems([item]);
    else if (op === "restore") restoreRecycle(item);
  }
  function selectedItems() { return state.files.filter((item) => state.selected.has(item.path)); }

  const galleries = new Map();
  let gallerySeq = 0;
  function openGallery(title, photos, note = "", options = {}) {
    const gid = ++gallerySeq;
    galleries.set(gid, { photos, title, trash: !!options.trash });
    const tiles = photos.map((photo, index) => {
      const imageSource = photo.is_raw && photo.raw_preview_url ? photo.raw_preview_url : photo.thumb_url;
      const img = imageSource ? `<img src="${esc(imageSource)}" loading="lazy" alt="">` : "";
      return `<button class="tile" type="button" data-go="photoView:${gid}:${index}">${img}<span>${esc(photo.name || "")}</span></button>`;
    }).join("");
    showModal(title, `${note ? `<p class="note">${esc(note)}</p>` : ""}<div class="photos">${tiles}</div>`, { wide: true, stack: false, replace: true });
  }
  function videoPlaybackUrl(photo) {
    const raw = photo && (photo.view_url || photo.download_url) || "";
    if (!raw) return "";
    try {
      const url = new URL(raw, location.origin);
      url.searchParams.delete("download");
      return url.pathname + url.search;
    } catch {
      return raw.replace(/([?&])download=1(?:&|$)/, "$1").replace(/[?&]$/, "");
    }
  }
  function openPhotoViewer(gid, index) {
    const gallery = galleries.get(Number(gid));
    if (!gallery || !gallery.photos.length) return;
    const n = gallery.photos.length;
    const i = (Number(index) + n) % n;
    const photo = gallery.photos[i];
    const videoUrl = photo.is_video ? videoPlaybackUrl(photo) : "";
    const image = photo.is_video
      ? videoUrl
        ? `<video class="large videoPlayer" controls playsinline preload="metadata" poster="${esc(photo.thumb_url || "")}" src="${esc(videoUrl)}">浏览器不支持在线视频播放。</video>`
        : `${photo.thumb_url ? `<img class="large" src="${esc(photo.thumb_url)}" alt="">` : ""}<p class="note">该视频没有可用的播放地址，可下载原文件后观看。</p>`
      : `${photo.raw_preview_url || photo.view_url || photo.thumb_url ? `<img class="large" src="${esc(photo.raw_preview_url || photo.view_url || photo.thumb_url)}" alt="${esc(photo.name || "")}">` : `<p class="note">暂无预览图。</p>`}`;
    const controls = `<div class="viewer"><button class="square" type="button" aria-label="上一张" data-go="photoView:${gid}:${(i - 1 + n) % n}">${icon("left")}</button><span>${i + 1} / ${n}</span><button class="square" type="button" aria-label="下一张" data-go="photoView:${gid}:${(i + 1) % n}">${icon("right")}</button></div>`;
    const restore = gallery.trash && photo.file_id ? `<div class="prefs"><button type="button" class="primary" data-action="recover-photo" data-file-id="${esc(photo.file_id)}">恢复这张照片</button></div>` : "";
    const download = photo.download_url ? `<a class="tool" style="text-decoration:none" href="${esc(photo.download_url)}" target="_blank" rel="noopener noreferrer">${icon("download")}下载原文件</a>` : "";
    const inViewer = !!document.querySelector("#content .viewer");
    showModal(photo.name || "照片", `${image}${controls}${restore}<div class="prefs">${download}</div>`, { wide: true, stack: !inViewer, replace: inViewer });
  }
  async function openPhotoGallery() {
    showModal("照片", `<p class="note">正在读取照片…</p>`, { wide: true });
    try {
      const albumData = await api("/api/albums");
      const systemGroup = (albumData.groups || []).find((g) => g.key === "system");
      let sources = (systemGroup && systemGroup.albums || []).filter((a) => Number(a.count) > 0).map((a) => ({ id: a.id, type: a.type }));
      if (!sources.length) sources = [{ id: 5, type: 5 }, { id: 3, type: 3 }];
      const pages = await Promise.all(sources.map(async (a) => {
        try { return await api(`/api/album/photos?album_id=${a.id}&album_type=${a.type}&num=500&last_cre_time=0&last_row_id=0`); }
        catch (error) { console.warn(error); return null; }
      }));
      const seen = new Set();
      const photos = [];
      for (const page of pages) for (const p of (page && page.photos || [])) {
        if (!p || p.is_video) continue;
        const key = String(p.file_id || p.id || p.name || "");
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);
        photos.push(p);
      }
      openGallery("照片", photos, `已加载 ${photos.length} 张照片 · 点击可查看大图`);
    } catch (error) {
      showModal("照片", `<p class="note">读取照片失败：${esc(error.message || error)}</p>`, { wide: true });
    }
  }
  async function openVideoGallery() {
    showModal("视频", `<p class="note">正在读取视频…</p>`, { wide: true });
    try {
      const data = await api("/api/album/photos?album_id=2&album_type=2&num=500&last_cre_time=0&last_row_id=0");
      const photos = (data.photos || []).filter((p) => p.is_video);
      openGallery("视频", photos, `共 ${photos.length} 个视频 · 点击可查看封面`);
    } catch (error) {
      showModal("视频", `<p class="note">读取视频失败：${esc(error.message || error)}</p>`, { wide: true });
    }
  }
  async function openAlbumGallery(album) {
    const title = album.name || "相册";
    showModal(title, `<p class="note">正在读取相册…</p>`, { wide: true });
    try {
      const data = await api(`/api/album/photos?album_id=${album.id}&album_type=${album.type}&num=500&last_cre_time=0&last_row_id=0`);
      const photos = (data.photos || []).filter((p) => !p.is_video);
      openGallery(title, photos, `共 ${Number(album.count) || photos.length} 项 · 点击可查看大图`);
    } catch (error) {
      showModal(title, `<p class="note">读取相册失败：${esc(error.message || error)}</p>`, { wide: true });
    }
  }
  async function openAlbumsModal(groupKeys, title) {
    showModal(title, `<p class="note">正在读取相册…</p>`, { wide: true });
    try {
      const data = await api("/api/albums");
      let groups = data.groups || [];
      if (groupKeys) {
        const keys = Array.isArray(groupKeys) ? groupKeys : [groupKeys];
        groups = groups.filter((g) => keys.includes(g.key));
      }
      const sections = groups.map((group) => {
        const albums = (group.albums || []).map((album) => {
          const img = album.thumb_url ? `<img src="${esc(album.thumb_url)}" loading="lazy" alt="">` : `<div class="albumNoCover">${fileIcon({ folder: true })}</div>`;
          return `<button class="tile" type="button" data-go="album" data-album-id="${esc(album.id)}" data-album-type="${esc(album.type)}" data-album-name="${esc(album.name || "未命名相册")}" data-album-count="${esc(album.count)}">${img}<span>${esc(album.name || "未命名相册")} · ${fmtNumber(album.count)} 项</span></button>`;
        }).join("");
        return `<h3 style="margin:20px 0 4px;font-size:1rem">${esc(group.title || "")}</h3><div class="photos">${albums}</div>`;
      }).join("");
      const total = groups.reduce((n, g) => n + (g.albums || []).length, 0);
      showModal(title, `${sections || '<p class="note">这里还没有相册。</p>'}<p class="note">共 ${total} 个相册 · 点击相册查看照片</p>`, { wide: true, replace: true, stack: false });
    } catch (error) {
      showModal(title, `<p class="note">读取相册失败：${esc(error.message || error)}</p>`, { wide: true, replace: true, stack: false });
    }
  }
  function openAlbumsPage() {
    state.albumView = null;
    state.albumDetail = null;
    state.albumSelecting = false;
    state.albumSelected.clear();
    if (location.hash !== "#albums") location.hash = "#albums";
    else showPage("albums");
  }
  function openSpecialAlbumView(kind) {
    const counts = state.overview && state.overview.albums || {};
    const definitions = {
      photos: { id: 1, type: 1, name: "所有照片", count: counts.photos || 0 },
      videos: { id: 2, type: 2, name: "视频", count: counts.videos || 0 },
      trash: { id: -1, type: 7, name: "最近删除", count: counts.trash || 0 },
    };
    if (definitions[kind]) openAlbumDetailPage(definitions[kind]);
  }
  function openAlbumDetailPage(album) {
    state.albumView = { id: album.id, type: Number(album.type), name: album.name || "相册", count: Number(album.count) || 0 };
    state.albumDetail = null;
    state.albumSelecting = false;
    state.albumSelected.clear();
    closeModal();
    window.scrollTo({ top: 0, behavior: "auto" });
    if (location.hash !== "#albums") location.hash = "#albums";
    else showPage("albums");
  }
  function albumPageCard(album) {
    const img = album.thumb_url
      ? `<img src="${esc(album.thumb_url)}" loading="lazy" alt="">`
      : `<i>${icon("album")}</i>`;
    return `<button class="albumCard" type="button" data-go="album" data-album-id="${esc(album.id)}" data-album-type="${esc(album.type)}" data-album-name="${esc(album.name || "未命名相册")}" data-album-count="${esc(album.count)}"><span class="albumCover">${img}</span><span class="albumMeta"><b>${esc(album.name || "未命名相册")}</b><small>${fmtNumber(album.count)} 项</small></span></button>`;
  }
  async function loadAlbumsPage() {
    const host = $("#albumsPage");
    if (!host) return;
    host.innerHTML = `<div class="sectionbar"><h2>全部相册</h2></div><p class="note">正在读取相册…</p>`;
    try {
      const data = await api("/api/albums");
      const groups = data.groups || [];
      const total = groups.reduce((n, group) => n + (group.albums || []).length, 0);
      const sections = groups.map((group) => {
        const albums = group.albums || [];
        const cards = albums.length ? `<div class="albumGrid">${albums.map(albumPageCard).join("")}</div>` : `<p class="note">这里还没有相册。</p>`;
        return `<section class="albumGroup"><div class="flex albumGroupTitle"><h2>${esc(group.title || "相册")}</h2><span>${fmtNumber(albums.length)} 个相册</span></div>${cards}</section>`;
      }).join("");
      host.innerHTML = `<div class="flex sectionbar albumsHeader"><h2>全部相册</h2><span class="albumsCount">${fmtNumber(total)} 个相册</span></div>${sections || '<p class="note">还没有相册。</p>'}`;
    } catch (error) {
      host.innerHTML = `<div class="sectionbar"><h2>全部相册</h2></div><p class="note">读取相册失败：${esc(error.message || error)}</p>`;
    }
  }
  async function fetchAlbumPagePhotos(album) {
    if (Number(album.type) === 1) {
      // "所有照片" must come from the real all-photos datasource, not the
      // system albums (those cover only a subset and produced 759 of 2390).
      // The API pages by (createTime, fileId); load every page here.
      const seen = new Set();
      const photos = [];
      let lastCreTime = 0;
      let lastRowId = 0;
      for (let pageIndex = 0; pageIndex < 20; pageIndex += 1) {
        const data = await api(`/api/album/photos?album_id=${encodeURIComponent(album.id)}&album_type=1&num=500&last_cre_time=${lastCreTime}&last_row_id=${lastRowId}`);
        const batch = data.photos || [];
        for (const photo of batch) {
          if (!photo) continue;
          const key = String(photo.file_id || photo.id || photo.name || "");
          if (key && seen.has(key)) continue;
          if (key) seen.add(key);
          photos.push(photo);
        }
        if (batch.length < 500) break;
        const next = data.next || {};
        const nextCreTime = Number(next.last_cre_time || 0);
        const nextRowId = Number(next.last_row_id || 0);
        if ((!nextCreTime && !nextRowId) || (nextCreTime === lastCreTime && nextRowId === lastRowId)) break;
        lastCreTime = nextCreTime;
        lastRowId = nextRowId;
      }
      return { photos, trash: false };
    }
    if (Number(album.type) === 7) {
      const data = await api("/api/photo-trash?offset=0&num=200");
      return { photos: data.photos || [], trash: true };
    }
    const data = await api(`/api/album/photos?album_id=${encodeURIComponent(album.id)}&album_type=${encodeURIComponent(album.type)}&num=500&last_cre_time=0&last_row_id=0`);
    let photos = data.photos || [];
    if (Number(album.type) === 2) photos = photos.filter((photo) => photo.is_video);
    return { photos, trash: false };
  }
  function albumPhotoKey(photo, index) {
    const id = photo.file_id ?? photo.id;
    return id !== undefined && id !== null && id !== "" ? String(id) : `index:${index}:${photo.name || ""}`;
  }
  function renderAlbumDetailView() {
    const host = $("#albumsPage");
    const detail = state.albumDetail;
    if (!host || !detail) return;
    const { album, photos, gid } = detail;
    const selecting = state.albumSelecting;
    const selectedKeys = state.albumSelected;
    const selectedCount = photos.reduce((n, photo, index) => n + (selectedKeys.has(albumPhotoKey(photo, index)) ? 1 : 0), 0);
    const allSelected = photos.length > 0 && selectedCount === photos.length;
    const canSelect = photos.length > 0 && !detail.trash;
    const left = `<button class="tool" type="button" data-go="albums">${icon("left")}返回相册</button>`;
    const right = selecting
      ? `<div class="flex tools albumSelectTools"><span class="albumsCount">已选 ${selectedCount} 项</span><button class="tool" type="button" data-album-select="all">${allSelected ? "取消全选" : "全选"}</button><button class="tool" type="button" data-album-select="cancel">取消</button><button class="tool primary" type="button" data-album-select="delete" ${selectedCount ? "" : "disabled"}>${icon("trash")}删除所选</button></div>`
      : canSelect ? `<button class="tool" type="button" data-album-select="enter">${icon("check")}批量选择</button>` : "";
    const tiles = photos.map((photo, index) => {
      const thumbSrc = photo.is_raw && photo.raw_preview_url ? photo.raw_preview_url : (photo.thumb_url || photo.raw_preview_url);
      const thumb = thumbSrc
        ? `<img src="${esc(thumbSrc)}" loading="lazy" alt="">`
        : `<i>${icon(photo.is_video ? "video" : "image")}</i>`;
      const badge = photo.is_video ? `<em class="videoBadge">${icon("video")}视频</em>` : "";
      const key = albumPhotoKey(photo, index);
      const isSelected = selecting && selectedKeys.has(key);
      const action = selecting
        ? `data-album-toggle="${esc(key)}" aria-pressed="${isSelected}"`
        : `data-go="photoView:${gid}:${index}"`;
      const tick = selecting ? `<span class="albumSelectTick">${icon("check")}</span>` : "";
      return `<button class="albumPhotoCard${isSelected ? " selected" : ""}" type="button" ${action}><span class="albumPhotoThumb">${thumb}${badge}${tick}</span><span class="albumPhotoName">${esc(photo.name || "照片")}</span></button>`;
    }).join("");
    const sortLabel = (key, label) => `<button class="tool${state.albumSort === key ? " sorted" : ""}" type="button" data-album-sort="${key}">${label}${state.albumSort === key ? `<small>${state.albumAsc ? "↑" : "↓"}</small>` : ""}</button>`;
    const sortBar = `<div class="albumSortBar">${sortLabel("name", "名称")}${sortLabel("size", "大小")}${sortLabel("time", "拍摄时间")}</div>`;
    const note = selecting
      ? "点击照片或视频进行选择；删除后可在设备的“最近删除”中恢复。"
      : photos.length
        ? `已加载 ${fmtNumber(photos.length)} 项 · 点击一张照片或视频查看${album.count && Number(album.count) > photos.length ? `（相册共 ${fmtNumber(album.count)} 项）` : ""}`
        : "这个相册里没有可显示的内容。";
    host.innerHTML = `<div class="flex sectionbar albumDetailTop">${left}${right}</div><h2 class="albumDetailTitle">${esc(album.name || "相册")}</h2><p class="note">${esc(note)}</p>${sortBar}${photos.length ? `<div class="albumPhotoGrid">${tiles}</div>` : ""}`;
  }
  async function loadAlbumDetailPage(album) {
    const host = $("#albumsPage");
    if (!host) return;
    const top = `<div class="flex sectionbar albumDetailTop"><button class="tool" type="button" data-go="albums">${icon("left")}返回相册</button></div>`;
    host.innerHTML = `${top}<h2 class="albumDetailTitle">${esc(album.name || "相册")}</h2><p class="note">正在读取相册…</p>`;
    try {
      const result = await fetchAlbumPagePhotos(album);
      if (state.albumView !== album || state.page !== "albums") return;
      const gid = ++gallerySeq;
      galleries.set(gid, { photos: result.photos, title: album.name || "相册", trash: !!result.trash });
      state.albumDetail = { album, photos: result.photos, gid, trash: !!result.trash };
      sortAlbumDetail();
      state.albumSelecting = false;
      state.albumSelected.clear();
      renderAlbumDetailView();
    } catch (error) {
      if (state.albumView !== album) return;
      host.innerHTML = `${top}<h2 class="albumDetailTitle">${esc(album.name || "相册")}</h2><p class="note">读取相册失败：${esc(error.message || error)}</p>`;
    }
  }
  function deleteSelectedAlbumPhotos() {
    const detail = state.albumDetail;
    if (!detail) return;
    const entries = detail.photos.map((photo, index) => ({ photo, index })).filter(({ photo, index }) => state.albumSelected.has(albumPhotoKey(photo, index)));
    if (!entries.length) return;
    showAction("删除所选照片", `<p>将把选中的 ${entries.length} 项移到设备「最近删除」，之后可在那里恢复。确定删除吗？</p>`, "删除所选", async () => {
      const ids = [];
      for (const { photo } of entries) {
        const id = photo.file_id ?? photo.id;
        if (id !== undefined && id !== null && id !== "") ids.push(Number(id));
      }
      if (!ids.length) throw new Error("选中项目缺少可用的 fileId");
      await api("/api/photo/delete", { method: "POST", body: JSON.stringify({ file_ids: ids }) });
      const keys = new Set(state.albumSelected);
      detail.photos = detail.photos.filter((photo, index) => !keys.has(albumPhotoKey(photo, index)));
      detail.album.count = Math.max(0, Number(detail.album.count || 0) - ids.length);
      detail.gid = ++gallerySeq;
      galleries.set(detail.gid, { photos: detail.photos, title: detail.album.name || "相册", trash: !!detail.trash });
      state.albumSelecting = false;
      state.albumSelected.clear();
      renderAlbumDetailView();
      toast(`已移到最近删除 ${ids.length} 项`);
      return true;
    });
  }
  function handleAlbumSelectAction(action) {
    const detail = state.albumDetail;
    if (!detail) return;
    if (action === "enter") {
      if (!detail.photos.length || detail.trash) return;
      state.albumSelecting = true;
      state.albumSelected.clear();
      renderAlbumDetailView();
    } else if (action === "cancel") {
      state.albumSelecting = false;
      state.albumSelected.clear();
      renderAlbumDetailView();
    } else if (action === "all") {
      const allSelected = detail.photos.length > 0 && detail.photos.every((photo, index) => state.albumSelected.has(albumPhotoKey(photo, index)));
      state.albumSelected.clear();
      if (!allSelected) detail.photos.forEach((photo, index) => state.albumSelected.add(albumPhotoKey(photo, index)));
      renderAlbumDetailView();
    } else if (action === "delete") {
      deleteSelectedAlbumPhotos();
    }
  }
  function toggleAlbumPhotoSelection(key) {
    if (!state.albumSelecting) return;
    if (state.albumSelected.has(key)) state.albumSelected.delete(key);
    else state.albumSelected.add(key);
    renderAlbumDetailView();
  }
  async function openTrashGallery() {
    showModal("最近删除", `<p class="note">正在读取最近删除…</p>`, { wide: true });
    try {
      const data = await api("/api/photo-trash?offset=0&num=100");
      const photos = data.photos || [];
      const gid = ++gallerySeq;
      galleries.set(gid, { photos, title: "最近删除", trash: true });
      const tiles = photos.map((photo, index) => `<button class="tile" type="button" data-go="photoView:${gid}:${index}"><img src="${esc(photo.thumb_url || "")}" loading="lazy" alt=""><span>${esc(photo.name || "照片")}</span></button>`).join("");
      showModal("最近删除", `<p class="note">共 ${fmtNumber(photos.length)} 项 · 点击照片可预览或恢复</p><div class="photos">${tiles || '<p class="note">最近删除里没有照片。</p>'}</div>`, { wide: true, replace: true, stack: false });
    } catch (error) {
      showModal("最近删除", `<p class="note">读取最近删除失败：${esc(error.message || error)}</p>`, { wide: true, replace: true, stack: false });
    }
  }
  async function recoverPhoto(fileId) {
    if (!fileId) return;
    try {
      await api("/api/photo-trash/recover", { method: "POST", body: JSON.stringify({ file_ids: [Number(fileId)] }) });
      toast("照片已恢复");
      closeModal();
      if (state.albumView && Number(state.albumView.type) === 7) await loadAlbumDetailPage(state.albumView);
      else openSpecialAlbumView("trash");
    } catch (error) { toast(error.message || "恢复失败"); }
  }

  // -------------------------------------------------------------------------
  // Sync jobs (real fnOS sync backend)
  // -------------------------------------------------------------------------
  function jobMode(job) { return Number(job.interval_minutes || 0) > 0 ? "auto" : "manual"; }
  function syncPathHtml(title, path) {
    return `<div class="syncPath">${fileIcon({ folder: true })}<span><small>${title}</small><b title="${esc(path)}">${esc(path)}</b></span></div>`;
  }
  function taskCard(job) {
    const running = !!job.running;
    const mode = jobMode(job);
    const auto = mode === "auto";
    const paused = auto && !job.enabled;
    let stateLabel = "待首次同步";
    let stateClass = "";
    if (running) { stateLabel = "正在同步"; stateClass = "done"; }
    else if (paused) { stateLabel = "已暂停"; }
    else if (job.last_status === "error") { stateLabel = "同步失败"; stateClass = "issue"; }
    else if (job.last_status === "ok") { stateLabel = "已完成"; stateClass = "done"; }
    const direction = job.direction === "pull" ? "pull" : "push";
    const photoSource = direction === "pull" && job.source_type === "photos";
    const source = direction === "push" ? job.local_path || "—" : photoSource ? "华为相册 · 所有照片" : job.remote_path || "—";
    const target = direction === "push" ? job.remote_path || "—" : job.local_path || "—";
    const sourceTitle = direction === "push" ? "源文件夹 · fnOS" : photoSource ? "源相册 · 华为存储" : "源文件夹 · 华为存储";
    const targetTitle = direction === "push" ? "目标文件夹 · 华为存储" : "目标文件夹 · fnOS";
    const runtime = job.runtime || {};
    let report = "尚未执行";
    if (running) report = runtime.current_file ? `正在处理 ${runtime.current_file}` : "正在同步…";
    else if (job.last_status === "error") report = `同步失败${job.last_error ? `：${job.last_error}` : ""}`;
    else if (job.last_status === "ok") report = "上次同步成功";
    const lastTime = job.last_finish_at || job.last_run_at ? `上次执行 ${fmtShortTime(job.last_finish_at || job.last_run_at)}` : "";
    const disable = running ? " disabled" : "";
    const progress = running ? `<progress aria-label="同步进度"></progress>` : "";
    const pauseButton = auto ? `<button type="button" class="tool" data-do="pause"${disable}>${job.enabled ? "暂停" : "恢复"}</button>` : "";
    return `<article class="task" data-task="${esc(job.id)}">
      <div class="taskHead"><div class="taskLabel"><i>${icon("refresh")}</i><div style="min-width:0"><h2>${esc(job.name || "同步任务")}</h2><small>${auto ? "自动同步" : "手动同步"} · 单向新增${auto ? ` · 每 ${Number(job.interval_minutes || 0)} 分钟` : ""}</small></div></div><span class="taskState ${stateClass}">${stateLabel}</span></div>
      <div class="syncPaths">${syncPathHtml(sourceTitle, source)}<svg class="pathFlow" aria-label="单向同步到" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M2 12h19m-7-7 7 7-7 7"/></svg>${syncPathHtml(targetTitle, target)}</div>
      <div class="syncReport"><span>${esc(report)}</span><span>${esc(lastTime)}</span>${progress}</div>
      <div class="taskBottom"><button type="button" class="log" data-do="logs">${icon("clock")}同步记录</button><button type="button" class="square" data-do="edit" aria-label="编辑任务" title="编辑任务"${disable}>${icon("edit")}</button><button type="button" data-do="remove" class="square" aria-label="移除任务" title="移除任务"${disable}>${icon("trash")}</button><button type="button" class="tool primary" data-do="run"${disable}>${icon("refresh")}${running ? "同步中" : "立即同步"}</button>${pauseButton}</div>
    </article>`;
  }
  function updateSyncView() {
    const host = $("#tasks");
    if (!host) return;
    const visible = state.jobs.filter((job) => state.jobFilter === "all" || state.jobFilter === jobMode(job));
    host.innerHTML = visible.map(taskCard).join("") || `<div class="empty">${icon("refresh")}暂无${state.jobFilter === "auto" ? "自动" : state.jobFilter === "manual" ? "手动" : ""}同步任务</div>`;
    $$("#syncPage [data-filter]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.filter === state.jobFilter)));
    const notice = $("#syncNotice");
    if (notice) notice.textContent = "同步由 fnOS 后台任务执行，可定时自动运行。支持文件空间双向同步，也可把“华为相册 · 所有照片”备份到 fnOS。仅复制新增文件和子文件夹，跳过同名文件，不覆盖或删除目标内容。";
    const count = $("#taskCount");
    if (count) count.textContent = String(state.jobs.length);
    const newButton = $("#newSync");
    if (newButton) newButton.disabled = state.jobs.some((job) => job.running);
    if (state.jobs.some((job) => job.running)) {
      if (!state.jobsPoll) state.jobsPoll = setInterval(() => { if (state.page === "sync") loadJobs(true); }, 2500);
    } else if (state.jobsPoll) { clearInterval(state.jobsPoll); state.jobsPoll = null; }
  }
  async function loadJobs(silent = false) {
    if (!canBrowse()) return;
    try {
      const data = await api("/api/sync/jobs");
      state.jobs = data.jobs || [];
      state.jobsLoaded = true;
      const count = $("#taskCount");
      if (count) count.textContent = String(state.jobs.length);
    } catch (error) {
      if (!silent) toast(error.message || "同步任务加载失败");
    }
    if (state.page === "sync") updateSyncView();
  }
  function syncJobForm(job) {
    const editing = !!job;
    const direction = job && job.direction === "pull" ? "pull" : "push";
    const sourceType = job && job.direction === "pull" && job.source_type === "photos" ? "photos" : "files";
    const category = job && job.category === "public" ? "public" : "user";
    const interval = job ? Number(job.interval_minutes || 0) : 0;
    const enabled = job ? job.enabled !== false : true;
    const html = `<label class="syncField">任务名称<input id="filename" maxlength="120" required placeholder="例如：照片自动备份" value="${esc(job && job.name || "")}"></label>
      <label class="syncField">同步方向<span class="selectWrap"><select id="jobDirection">${[["push", "上传：fnOS → 华为存储"], ["pull", "下载：华为存储 → fnOS"]].map(([v, t]) => `<option value="${v}"${v === direction ? " selected" : ""}>${t}</option>`).join("")}</select>${icon("down")}</span></label>
      <label class="syncField" id="jobSourceTypeField"${direction === "pull" ? "" : ' style="display:none"'}>华为来源<span class="selectWrap"><select id="jobSourceType">${[["files", "文件空间（/file/ 文件夹）"], ["photos", "相册 · 所有照片（照片和视频）"]].map(([v, t]) => `<option value="${v}"${v === sourceType ? " selected" : ""}>${t}</option>`).join("")}</select>${icon("down")}</span></label>
      <label class="syncField">fnOS 本地路径<span class="pathPicker"><input id="jobLocalPath" maxlength="1024" required placeholder="/vol1/1000/照片" value="${esc(job && job.local_path || "")}"><button type="button" class="tool" data-path-pick="local" title="拉起 fnOS 文件夹选择器并授权">${icon("folder")}<span>选择</span></button></span></label>
      <label class="syncField" id="jobRemotePathField"${direction === "pull" && sourceType === "photos" ? ' style="display:none"' : ""}>华为存储路径<span class="pathPicker"><input id="jobRemotePath" maxlength="1024" required placeholder="/file/备份/" value="${esc(job && job.remote_path || "/file/")}"><button type="button" class="tool" data-path-pick="remote" title="浏览华为存储中的文件夹">${icon("folder")}<span>浏览</span></button></span></label>
      <label class="syncField" id="jobCategoryField"${direction === "pull" && sourceType === "photos" ? ' style="display:none"' : ""}>存储空间<span class="selectWrap"><select id="jobCategory">${[["user", "我的文件"], ["public", "共享"]].map(([v, t]) => `<option value="${v}"${v === category ? " selected" : ""}>${t}</option>`).join("")}</select>${icon("down")}</span></label>
      <label class="syncField">间隔（分钟）<input id="jobInterval" type="number" min="0" max="10080" value="${interval}"></label>
      <label class="syncCheck"><input id="jobEnabled" type="checkbox"${enabled ? " checked" : ""}> 启用定时任务（0 分钟 = 仅手动）</label>
      <p class="note" id="jobPhotoHint"${sourceType === "photos" ? "" : " hidden"} style="margin-top:6px">将把华为相册“所有照片”中的照片和视频按原目录备份到 fnOS 目标文件夹；已下载且大小相同的文件会跳过。注意：/file/ 是文件空间，不包含相册照片。</p>
      <p class="note" style="margin-top:6px">本地路径点“选择”可拉起 fnOS 文件夹选择器并自动授权；远程路径可点“浏览”。备份华为相册照片：方向选“下载：华为存储 → fnOS”，华为来源选“相册 · 所有照片”。同步只复制新增内容，不覆盖或删除目标文件。</p>`;
    showAction(editing ? "编辑同步任务" : "新建同步任务", html, editing ? "保存" : "创建任务", async () => {
      const dir = $("#jobDirection").value;
      const sourceType = dir === "pull" && $("#jobSourceType") && $("#jobSourceType").value === "photos" ? "photos" : "files";
      const payload = {
        name: $("#filename").value.trim(),
        direction: dir,
        source_type: sourceType,
        local_path: $("#jobLocalPath").value.trim(),
        remote_path: sourceType === "photos" ? "/picture/all" : $("#jobRemotePath").value.trim(),
        category: $("#jobCategory").value,
        interval_minutes: Math.max(0, Number($("#jobInterval").value || 0)),
        enabled: $("#jobEnabled").checked,
      };
      if (!payload.name) throw new Error("请填写任务名称");
      if (!payload.local_path) throw new Error("请填写 fnOS 本地路径");
      if (sourceType !== "photos" && !payload.remote_path) throw new Error("请填写华为存储路径");
      if (!Number.isFinite(payload.interval_minutes)) throw new Error("同步间隔无效");
      if (job) payload.id = job.id;
      await api("/api/sync/jobs/save", { method: "POST", body: JSON.stringify(payload) });
      toast(editing ? "同步任务已更新" : "同步任务已创建");
      await loadJobs();
      return true;
    });
    refreshSyncSourceFields();
  }
  function refreshSyncSourceFields() {
    const direction = $("#jobDirection");
    const source = $("#jobSourceType");
    if (!direction || !source) return;
    const isPull = direction.value === "pull";
    const isPhotos = isPull && source.value === "photos";
    const sourceField = $("#jobSourceTypeField");
    if (sourceField) sourceField.style.display = isPull ? "grid" : "none";
    const remoteField = $("#jobRemotePathField");
    if (remoteField) remoteField.style.display = isPhotos ? "none" : "grid";
    const categoryField = $("#jobCategoryField");
    if (categoryField) categoryField.style.display = isPhotos ? "none" : "grid";
    const hint = $("#jobPhotoHint");
    if (hint) hint.hidden = !isPhotos;
    const remote = $("#jobRemotePath");
    if (remote && !isPhotos && remote.value.trim() === "/picture/all") remote.value = "/file/";
  }
  function normalizeRemotePickerPath(value) {
    let path = String(value || "").trim().replace(/\\/g, "/");
    if (!path) return "/file/";
    if (!path.startsWith("/")) path = "/" + path;
    if (!path.startsWith("/file/") && path !== "/file") path = "/file/" + path.replace(/^\/+/, "");
    return path.endsWith("/") ? path : path + "/";
  }
  async function pickLocalSyncPath() {
    const sdk = state.sdk;
    const input = $("#jobLocalPath");
    if (!input) return;
    if (!sdk || sdk.isWeb !== true || sdk.isStandaloneWeb !== false || typeof sdk.pickUserFile !== "function") {
      toast("请在 fnOS 桌面应用中打开后，点击“选择”拉起 fnOS 文件夹选择器");
      return;
    }
    try {
      const result = await sdk.pickUserFile({
        directory: true,
        multiple: false,
        title: "选择 fnOS 同步文件夹",
        okText: "选择此文件夹",
        sidebarGroup: ["myFiles", "otherShare", "favorites"],
        creatable: true,
      });
      if (!result) return;
      if (result.code !== undefined && Number(result.code) !== 0) {
        if (Number(result.code) === -1 || /cancel|取消/i.test(String(result.msg || ""))) return;
        throw new Error(result.msg || "打开 fnOS 文件夹选择器失败");
      }
      const chosen = Array.isArray(result.data) ? result.data[0] : (typeof result.data === "string" ? result.data : "");
      if (!chosen) return;
      input.value = chosen;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      const error = $("#error");
      if (error) error.textContent = "";
      toast("已选择该目录并授权");
    } catch (error) {
      const message = String(error && error.message || error || "");
      if (!/cancel|取消/i.test(message)) toast(message || "选择 fnOS 路径失败");
    }
  }
  async function loadRemoteSyncPathDir(target) {
    const categorySelect = $("#jobCategory");
    const category = categorySelect && categorySelect.value === "public" ? "public" : "user";
    const categoryLabel = category === "public" ? "共享" : "我的文件";
    const wanted = normalizeRemotePickerPath(target);
    showModal("选择华为存储文件夹", `<p class="note">正在读取文件夹…</p>`, { wide: true, replace: true, stack: false });
    try {
      const query = new URLSearchParams({ path: wanted, category, limit: "500", offset: "0" });
      const data = await api(`/api/files?${query.toString()}`);
      const path = normalizeRemotePickerPath(data.path || wanted);
      const folders = (data.items || []).filter((item) => item && (item.is_dir === true || item.folder === true || (item.is_dir === undefined && String(item.path || "").endsWith("/"))));
      folders.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN"));
      const parent = parentPath(path);
      const folderHtml = folders.map((item) => `<button type="button" class="remotePickerItem" data-remote-dir="${esc(item.path)}">${icon("folder")}<span>${esc(item.name || "未命名文件夹")}</span></button>`).join("");
      const html = `<div class="remotePicker">
        <div class="remotePickerTop">
          <button type="button" class="tool" data-remote-dir="${esc(parent)}"${parent === path ? " disabled" : ""}>${icon("left")}上一级</button>
          <span class="remotePickerPath" title="${esc(path)}">${esc(categoryLabel)} · ${esc(path)}</span>
        </div>
        <div class="remotePickerList">${folderHtml || `<div class="empty">${icon("folder")}<span>这里没有子文件夹</span></div>`}</div>
        <div class="remotePickerFoot">
          <p class="note">进入文件夹后点击“选择当前文件夹”。</p>
          <button type="button" class="tool primary" data-remote-use="${esc(path)}">${icon("check")}选择当前文件夹</button>
        </div>
      </div>`;
      showModal("选择华为存储文件夹", html, { wide: true, replace: true, stack: false });
    } catch (error) {
      showModal("选择华为存储文件夹", `<p class="note">读取华为存储文件夹失败：${esc(error.message || error)}</p>`, { wide: true, replace: true, stack: false });
    }
  }
  async function openRemoteSyncPathPicker() {
    const raw = $("#jobRemotePath") ? $("#jobRemotePath").value : "/file/";
    await loadRemoteSyncPathDir(normalizeRemotePickerPath(raw));
  }
  function openSyncRecord(job) {
    if (!job) return;
    const direction = job.direction === "pull" ? "pull" : "push";
    const photoSource = direction === "pull" && job.source_type === "photos";
    const status = job.running ? "正在同步" : job.last_status === "error" ? `同步失败${job.last_error ? `：${job.last_error}` : ""}` : job.last_status === "ok" ? "成功" : "尚未执行";
    const rows = [
      ["任务名称", job.name || "同步任务"],
      ["同步方向", `${direction === "push" ? "fnOS → 华为存储" : "华为存储 → fnOS"} · 单向新增`],
      ["任务状态", job.enabled ? "已启用" : "已暂停"],
      ["最近执行结果", status],
      ["上次开始", job.last_run_at ? fmtTime(Number(job.last_run_at) * 1000) : "—"],
      ["上次完成", job.last_finish_at ? fmtTime(Number(job.last_finish_at) * 1000) : "—"],
      ["下次运行", job.next_run_at ? fmtNext(job.next_run_at) : "—"],
      ["源路径", direction === "push" ? job.local_path : photoSource ? "华为相册 · 所有照片" : job.remote_path],
      ["目标路径", direction === "push" ? job.remote_path : job.local_path],
    ];
    showModal("同步记录", rows.map(([a, b]) => modalRow(a, b)).join("") + `<p class="note">当前保留最近一次执行结果；最近失败信息会显示在上方。</p>`);
  }
  function fmtNext(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "—";
    return fmtTime(n > 1e12 ? n : n * 1000);
  }
  async function runJobAction(event) {
    const button = event.target.closest("[data-do]");
    if (!button) return;
    const card = button.closest("[data-task]");
    const job = state.jobs.find((item) => item.id === (card && card.dataset.task));
    if (!job) return;
    const action = button.dataset.do;
    if (action === "logs") { openSyncRecord(job); return; }
    if (action === "edit") { syncJobForm(job); return; }
    if (action === "remove") {
      showAction("移除同步任务", `<p>移除「${esc(job.name)}」后将停止同步，已复制的文件会保留。</p>`, "移除任务", async () => {
        await api("/api/sync/jobs/delete", { method: "POST", body: JSON.stringify({ id: job.id }) });
        toast("同步任务已移除");
        await loadJobs();
        return true;
      });
      return;
    }
    try {
      if (action === "run") {
        await api("/api/sync/jobs/run", { method: "POST", body: JSON.stringify({ id: job.id }) });
        toast("已开始同步");
      } else if (action === "pause") {
        await api("/api/sync/jobs/toggle", { method: "POST", body: JSON.stringify({ id: job.id, enabled: !job.enabled }) });
        toast(job.enabled ? "已暂停自动同步" : "已恢复自动同步");
      }
      await loadJobs();
    } catch (error) { toast(error.message || "操作失败"); }
  }

  // -------------------------------------------------------------------------
  // Navigation / view state
  // -------------------------------------------------------------------------
  function setNavCurrent(page) {
    $$("nav [data-page]").forEach((button) => {
      if (button.dataset.page === page) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }
  function closeMobileMenu() {
    document.body.classList.remove("open");
    const shade = $("#shade"); if (shade) shade.hidden = true;
  }
  function showPage(page) {
    if (!labels[page]) page = "files";
    state.page = page;
    const manager = document.getElementById("manager");
    if (manager) manager.hidden = !["files", "recent", "stars", "bin"].includes(page);
    const overviewPage = document.getElementById("overviewPage");
    if (overviewPage) overviewPage.hidden = page !== "overview";
    const syncPage = document.getElementById("syncPage");
    if (syncPage) syncPage.hidden = page !== "sync";
    const albumsPage = document.getElementById("albumsPage");
    if (albumsPage) albumsPage.hidden = page !== "albums";
    setNavCurrent(page);
    const heading = $("#heading");
    if (heading) heading.textContent = labels[page];
    document.title = `${labels[page]} · 家庭存储管家`;
    if (state.sdk && typeof state.sdk.setTitle === "function") Promise.resolve(state.sdk.setTitle(document.title)).catch(() => {});
    closeMobileMenu();
    if (!canBrowse()) {
      if (page === "overview") renderOverview();
      return;
    }
    if (page === "overview") { renderOverview(); if (!state.overview) loadOverview(); else if (!state.coversLoaded) loadCovers(); }
    else if (page === "sync") { updateSyncView(); loadJobs(); }
    else if (page === "albums") { if (state.albumView) loadAlbumDetailPage(state.albumView); else loadAlbumsPage(); }
    else if (page === "files") loadDirectory(state.cwd);
    else if (page === "recent" || page === "stars") renderFilesView();
    else if (page === "bin") loadBin();
  }
  function pageFromHash() {
    const raw = location.hash.replace(/^#/, "").split("?")[0];
    return labels[raw] ? raw : "files";
  }
  async function openFilesPath(path) {
    state.cwd = path || "/file/";
    if (location.hash === "#files" || location.hash === "#" || !location.hash) {
      if (state.page === "files") await loadDirectory(state.cwd);
      else showPage("files");
    } else {
      location.hash = "#files";
    }
  }
  function resetDataState() {
    state.overview = null; state.overviewFetchedAt = 0; state.covers = {}; state.coversLoaded = false; state.coversLoading = false;
    state.history = { cpu: [], ram: [], temp: [] }; state.files = []; state.filesLoading = false; state.filesError = "";
    state.cwd = "/file/"; state.selected.clear(); state.jobs = []; state.jobsLoaded = false; state.binItems = []; state.query = ""; state.searchItems = null;
    state.overviewLoading = false;
  }
  function handleDataGo(button) {
    const target = button.dataset.go || "";
    if (target === "account") { openAccountModal(); return; }
    if (target === "about") { openAboutModal(); return; }
    if (target === "storage") { openStorageDetails(); return; }
    if (target === "device") { openDeviceDetails(); return; }
    if (target === "family") { openFamilyModal(); return; }
    if (target === "library" || target === "albums") { openAlbumsPage(); return; }
    if (target === "media:photos") { openSpecialAlbumView("photos"); return; }
    if (target === "media:videos") { openSpecialAlbumView("videos"); return; }
    if (target === "media:albums") { openAlbumsPage(); return; }
    if (target === "media:trash") { openSpecialAlbumView("trash"); return; }
    if (target === "smart") { openAlbumsModal(["face", "place", "scene"], "智能相册"); return; }
    if (target.startsWith("smart:")) {
      const key = target.slice("smart:".length);
      const title = key === "face" ? "人物相册" : key === "place" ? "地点相册" : "场景相册";
      openAlbumsModal(key, title);
      return;
    }
    if (target === "album") {
      openAlbumDetailPage({ id: button.dataset.albumId, type: button.dataset.albumType, name: button.dataset.albumName, count: button.dataset.albumCount });
      return;
    }
    if (target.startsWith("photoView:")) {
      const [, gid, index] = target.split(":");
      openPhotoViewer(gid, index);
    }
  }
  function openBinDetails(item) {
    showModal(item.name || "回收站项目", `${modalRow("大小", fmtSize(item.size))}${modalRow("删除时间", fmtTime(item.mtime))}<div class="prefs"><button type="button" data-action="restore-bin" data-rid="${esc(item.rid)}">${icon("restore")}恢复到我的文件</button></div>`);
  }
  function persistStars() {
    try { localStorage.setItem("hc-stars", JSON.stringify(state.stars || {})); } catch { /* ignore */ }
  }

  async function handleDocumentClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (!target.closest("#pop") && !target.closest(".more")) closePop();
    const actionButton = target.closest("[data-action]");
    if (actionButton) {
      event.preventDefault();
      const action = actionButton.dataset.action;
      if (action === "login-start") { await startLoginQr(); return; }
      if (action === "account-close") { closeModal(); return; }
      if (action === "logout") { await logout(); return; }
      if (action === "change-access-password") { openChangeAccessPassword(); return; }
      if (action === "lock-access") {
        try { await api("/api/auth/logout", { method: "POST", body: "{}" }); } catch { /* reload still shows the gate */ }
        window.location.reload();
        return;
      }
      if (action === "select-device") {
        try {
          await api("/api/device/select", { method: "POST", body: JSON.stringify({ dev_id: actionButton.dataset.id }) });
          await refreshStatus();
          resetDataState();
          closeModal();
          toast("设备已选择");
          await showPage(state.page || "files");
        } catch (error) { toast(error.message || "选择设备失败"); }
        return;
      }
      if (action === "recover-photo") { await recoverPhoto(actionButton.dataset.fileId); return; }
      if (action === "restore-bin") {
        const item = state.binItems.find((it) => String(it.rid) === String(actionButton.dataset.rid));
        closeModal();
        if (item) await restoreRecycle(item);
        return;
      }
    }
    const albumSelectButton = target.closest("[data-album-select]");
    if (albumSelectButton) {
      event.preventDefault();
      handleAlbumSelectAction(albumSelectButton.dataset.albumSelect);
      return;
    }
    const albumToggle = target.closest("[data-album-toggle]");
    if (albumToggle) {
      event.preventDefault();
      toggleAlbumPhotoSelection(albumToggle.dataset.albumToggle);
      return;
    }
    const goButton = target.closest("[data-go]");
    if (goButton) { event.preventDefault(); handleDataGo(goButton); return; }
    const brandLink = target.closest("a.brand");
    if (brandLink) {
      event.preventDefault();
      state.cwd = "/file/";
      if (location.hash !== "#files") location.hash = "#files";
      else showPage("files");
      closeMobileMenu();
      return;
    }
    const pageButton = target.closest("nav [data-page]");
    if (pageButton) {
      const page = pageButton.dataset.page || "files";
      closeMobileMenu();
      if (page === "files") state.cwd = "/file/";
      if (page === "albums") {
        state.albumView = null;
        state.albumDetail = null;
        state.albumSelecting = false;
        state.albumSelected.clear();
      }
      if (location.hash !== `#${page}`) location.hash = `#${page}`;
      else {
        if (page === "files") state.cwd = "/file/";
        showPage(page);
      }
      return;
    }
    const pathPickButton = target.closest("[data-path-pick]");
    if (pathPickButton) {
      event.preventDefault();
      if (pathPickButton.dataset.pathPick === "local") await pickLocalSyncPath();
      else if (pathPickButton.dataset.pathPick === "remote") await openRemoteSyncPathPicker();
      return;
    }
    const remoteUseButton = target.closest("[data-remote-use]");
    if (remoteUseButton) {
      event.preventDefault();
      const input = $("#jobRemotePath");
      if (input) {
        input.value = remoteUseButton.dataset.remoteUse || "/file/";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      closeModal();
      return;
    }
    const remoteDirButton = target.closest("[data-remote-dir]");
    if (remoteDirButton) {
      event.preventDefault();
      if (!remoteDirButton.disabled) await loadRemoteSyncPathDir(remoteDirButton.dataset.remoteDir);
      return;
    }
    if (target.closest("#refresh")) {
      const button = target.closest("#refresh");
      if (button.disabled) return;
      button.disabled = true;
      button.classList.add("busy");
      try { await loadOverview(); toast("已刷新"); }
      finally { button.disabled = false; button.classList.remove("busy"); }
      return;
    }
    if (target.closest("#emptyBin")) { emptyRecycleBin(); return; }
    const moreButton = target.closest("[data-more]");
    if (moreButton) {
      const item = state.lastList.find((it) => fileKey(it) === moreButton.dataset.more);
      if (item) openMore(moreButton, item);
      return;
    }
    const entry = target.closest("#items .entry");
    if (entry) {
      const row = entry.closest(".fileLine");
      const item = state.lastList.find((it) => fileKey(it) === (row && row.dataset.key));
      if (!item) return;
      if (state.page === "bin") openBinDetails(item);
      else openFileDetails(item);
      return;
    }
    const restoreButton = target.closest("[data-restore-bin]");
    if (restoreButton) {
      const item = state.binItems.find((it) => String(it.rid) === String(restoreButton.dataset.restoreBin));
      if (item) await restoreRecycle(item);
      return;
    }
    const sortButton = target.closest("#columns [data-sort]");
    if (sortButton) {
      const key = sortButton.dataset.sort;
      if (state.sort === key) state.asc = !state.asc; else { state.sort = key; state.asc = true; }
      renderFilesView();
      return;
    }
    const albumSortButton = target.closest("[data-album-sort]");
    if (albumSortButton) {
      const key = albumSortButton.dataset.albumSort;
      if (state.albumSort === key) state.albumAsc = !state.albumAsc;
      else { state.albumSort = key; state.albumAsc = true; }
      sortAlbumDetail();
      renderAlbumDetailView();
      return;
    }
    const manyButton = target.closest("#columns [data-many]");
    if (manyButton) {
      const items = state.lastList.filter((it) => state.selected.has(it.path));
      if (!items.length) return;
      if (manyButton.dataset.many === "trash") recycleItems(items);
      else if (manyButton.dataset.many === "star") {
        const allStarred = items.every((it) => state.stars[it.path]);
        for (const it of items) {
          if (allStarred) delete state.stars[it.path];
          else state.stars[it.path] = { name: it.name, path: it.path, folder: !!it.folder, size: it.size ?? null, mtime: it.mtime || 0 };
        }
        persistStars();
        toast(allStarred ? "已取消收藏" : "已添加收藏");
        renderFilesView();
      }
      return;
    }
    const crumb = target.closest("#crumbs [data-at]");
    if (crumb) { await loadDirectory(crumb.dataset.at); return; }
    const filter = target.closest("#syncPage [data-filter]");
    if (filter) {
      state.jobFilter = filter.dataset.filter || "all";
      updateSyncView();
      return;
    }
    const newSync = target.closest("#newSync");
    if (newSync && !newSync.disabled) { syncJobForm(null); return; }
    const taskButton = target.closest("#tasks [data-do]");
    if (taskButton) { await runJobAction(event); return; }
    const viewButton = target.closest("#listView,#gridView");
    if (viewButton) { state.grid = viewButton.id === "gridView"; renderFilesView(); return; }
    const popButton = target.closest("#pop [data-op]");
    if (popButton) { const item = state.popItem; closePop(); performFileOp(popButton.dataset.op, item); return; }
  }

  function bindEvents() {
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("change", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.id === "selectAll") {
        state.selected.clear();
        if (target.checked) state.lastList.forEach((item) => { if (item.path) state.selected.add(item.path); });
        renderFilesView();
      } else if (target.dataset.select) {
        const path = target.dataset.select;
        if (target.checked) state.selected.add(path); else state.selected.delete(path);
        renderFilesView();
      }
    });
    document.addEventListener("change", (event) => {
      const target = event.target;
      if (target instanceof Element && (target.id === "jobDirection" || target.id === "jobSourceType")) refreshSyncSourceFields();
    });
    const search = $("#search");
    if (search) search.addEventListener("input", queueSearch);
    const mkdir = $("#mkdir"); if (mkdir) mkdir.addEventListener("click", () => editName(null));
    const upload = $("#upload"); if (upload) upload.addEventListener("click", () => { const choose = $("#choose"); if (choose) choose.click(); });
    const choose = $("#choose"); if (choose) choose.addEventListener("change", () => { const files = Array.from(choose.files || []); choose.value = ""; startUpload(files); });
    const actionForm = $("#actionForm");
    if (actionForm) actionForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!actionCallback) return;
      const confirm = $("#confirm"); confirm.disabled = true;
      try {
        const result = await actionCallback();
        if (result !== false) $("#action").close();
      } catch (error) { $("#error").textContent = error.message || String(error); }
      finally { confirm.disabled = false; }
    });
    const action = $("#action");
    if (action) {
      action.addEventListener("click", (event) => { if (event.target === action) action.close(); });
      action.addEventListener("close", () => { actionCallback = null; $("#actionBody").innerHTML = ""; });
    }
    const actionClose = $("#actionClose"); if (actionClose) actionClose.addEventListener("click", () => action.close());
    const cancel = $("#cancel"); if (cancel) cancel.addEventListener("click", () => action.close());
    const modal = $("#modal");
    const closeButton = $("#close"); if (closeButton) closeButton.addEventListener("click", () => closeModal());
    const back = $("#back"); if (back) back.addEventListener("click", () => modalBack());
    if (modal) {
      modal.addEventListener("click", (event) => { if (event.target === modal) closeModal(); });
      modal.addEventListener("close", () => { state.modalStack = []; if (state.modalPage === "login") stopLoginTimers(); state.modalPage = ""; });
    }
    const modeButton = $("#mode"); if (modeButton) modeButton.addEventListener("click", () => {
      const root = document.documentElement;
      root.dataset.mode = root.dataset.mode === "light" ? "dark" : "light";
      try { localStorage.cloudMode = root.dataset.mode; } catch { /* ignore */ }
      updateModeButton();
    });
    const menu = $("#menu"); if (menu) menu.addEventListener("click", () => { document.body.classList.add("open"); const shade = $("#shade"); if (shade) shade.hidden = false; });
    const dismiss = $("#dismiss"); if (dismiss) dismiss.addEventListener("click", closeMobileMenu);
    const shade = $("#shade"); if (shade) shade.addEventListener("click", closeMobileMenu);
    window.addEventListener("hashchange", () => { showPage(pageFromHash()); });
  }
  function updateModeButton() {
    const button = $("#mode");
    if (!button) return;
    const light = document.documentElement.dataset.mode === "light";
    button.innerHTML = icon(light ? "moon" : "sun");
    button.title = `切换至${light ? "深色" : "浅色"}模式`;
    button.setAttribute("aria-label", button.title);
  }
  function applyHostTheme(theme) {
    if (theme !== "light" && theme !== "dark") return;
    state.hostTheme = theme;
    document.documentElement.dataset.mode = theme;
    document.documentElement.style.colorScheme = theme;
    updateModeButton();
  }
  async function refreshHostTheme() {
    const sdk = state.sdk;
    if (!sdk) return;
    try {
      const config = await sdk.getPlatformConfig();
      if (config && (config.theme === "light" || config.theme === "dark") && config.theme !== state.hostTheme) applyHostTheme(config.theme);
      if (config && config.language && document.documentElement.lang !== config.language) document.documentElement.lang = config.language;
    } catch (error) {
      // Host bridge may be briefly unavailable while the fnOS desktop is reconnecting.
    }
  }
  async function initSdkTheme() {
    let sdk;
    try {
      const mod = await import("/trim-app.js");
      sdk = new mod.TrimApp();
      await sdk.ready();
      state.sdk = sdk;
    } catch (error) {
      state.sdk = null;
      return;
    }
    const hostEvents = sdk.isWeb === true && sdk.isStandaloneWeb === false && typeof sdk.$on === "function";
    if (hostEvents) {
      try {
        await sdk.$on("os/theme", (theme) => {
          if ((theme === "light" || theme === "dark") && theme !== state.hostTheme) applyHostTheme(theme);
        });
      } catch (error) {
        console.warn("fnOS theme subscription unavailable:", error);
      }
    }
    if (hostEvents || sdk.isWeb === false) {
      await refreshHostTheme();
      if (!state.themePollTimer) state.themePollTimer = setInterval(refreshHostTheme, 2500);
    } else {
      try {
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const applyMediaTheme = (event) => applyHostTheme(event.matches ? "dark" : "light");
        media.addEventListener("change", applyMediaTheme);
        if (!localStorage.cloudMode) applyHostTheme(media.matches ? "dark" : "light");
      } catch (error) { /* matchMedia is optional in some webviews */ }
    }
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------
  let accessMode = "login";
  async function accessRequest(path, options = {}) {
    const response = await fetch(path, {
      cache: "no-store",
      credentials: "same-origin",
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
    let data = null;
    try { data = await response.json(); } catch { /* ignore non-JSON */ }
    if (!response.ok || !data || data.ok === false) {
      throw new Error((data && (data.error || data.message)) || `请求失败（${response.status}）`);
    }
    return data;
  }
  function showAccessGate(initialized) {
    accessMode = initialized ? "login" : "setup";
    const gate = $("#accessGate");
    if (!gate) return;
    gate.hidden = false;
    const title = $("#accessSubtitle");
    if (title) title.textContent = initialized ? "请输入访问密码" : "首次使用，请设置访问密码";
    const confirmWrap = $("#accessConfirmWrap");
    if (confirmWrap) confirmWrap.hidden = initialized;
    const submit = $("#accessSubmit");
    if (submit) submit.textContent = initialized ? "解锁" : "设置并进入";
    const password = $("#accessPassword");
    if (password) {
      password.value = "";
      password.autocomplete = initialized ? "current-password" : "new-password";
      password.placeholder = initialized ? "输入访问密码" : "设置访问密码（至少 8 位）";
      setTimeout(() => password.focus(), 40);
    }
    const confirm = $("#accessPassword2");
    if (confirm) confirm.value = "";
    const error = $("#accessError");
    if (error) error.textContent = "";
  }
  function hideAccessGate() {
    const gate = $("#accessGate");
    if (gate) gate.hidden = true;
  }
  async function checkAccess() {
    try {
      const response = await fetch("/api/auth/status", { cache: "no-store", credentials: "same-origin" });
      const data = await response.json();
      if (data && data.authenticated) {
        hideAccessGate();
        return true;
      }
      showAccessGate(!!(data && data.initialized));
    } catch (error) {
      showAccessGate(false);
      const el = $("#accessError");
      if (el) el.textContent = "无法连接应用服务，请确认应用正在运行";
    }
    return false;
  }
  function bindAccessGate() {
    const form = $("#accessForm");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const errorEl = $("#accessError");
      if (errorEl) errorEl.textContent = "";
      const password = String(($("#accessPassword") || {}).value || "");
      const confirm = String(($("#accessPassword2") || {}).value || "");
      if (accessMode === "setup") {
        if (password.length < 8) {
          if (errorEl) errorEl.textContent = "访问密码至少需要 8 位";
          return;
        }
        if (password !== confirm) {
          if (errorEl) errorEl.textContent = "两次输入的访问密码不一致";
          return;
        }
      }
      const submit = $("#accessSubmit");
      if (submit) submit.disabled = true;
      try {
        await accessRequest(accessMode === "setup" ? "/api/auth/setup" : "/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ password }),
        });
        window.location.reload();
      } catch (error) {
        if (errorEl) errorEl.textContent = error.message || "验证失败";
      } finally {
        if (submit) submit.disabled = false;
      }
    });
  }
  async function boot() {
    $$("[data-i]").forEach((el) => { const name = el.dataset.i; if (name && paths[name]) el.innerHTML = icon(name); });
    updateModeButton();
    readStored();
    bindEvents();
    bindAccessGate();
    if (!(await checkAccess())) return;
    await initSdkTheme();
    window.addEventListener("focus", () => { if (state.sdk) refreshHostTheme(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && state.sdk) refreshHostTheme(); });
    await refreshStatus();
    const initialPage = pageFromHash();
    if (state.loggedIn) {
      if (await ensureDeviceSelected()) {
        showPage(initialPage);
        loadJobs(true);
      } else {
        await openAccountModal();
      }
    } else {
      showPage(initialPage);
      await openLoginModal();
    }
    setInterval(() => {
      const updated = $("#updated");
      if (updated) updated.textContent = updatedText();
    }, 15000);
    setInterval(() => {
      if (state.page === "overview" && canBrowse() && !state.overviewLoading) loadOverview();
    }, 30000);
  }

  window.addEventListener("DOMContentLoaded", () => {
    boot().catch((error) => {
      console.error(error);
      toast(`启动失败：${error.message || error}`);
    });
  });
})();
