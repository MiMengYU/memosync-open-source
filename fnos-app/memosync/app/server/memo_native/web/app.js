const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = {
  loaded: false,
  loggedIn: false,
  uid: "",
  pendingLogin: false,
  loginData: null,
  loginMessage: "",
  devices: [],
  selectedDeviceId: "",
  device: null,
  version: "",
  activeTab: "account",
  syncFilter: "all",
  filePath: "/file/",
  category: "user",
  fileItems: [],
  hasMore: false,
  fileLoading: false,
  fileSeq: 0,
  crumbs: [],
  jobs: [],
  editingJobId: null,
  uploading: false,
  loginTimer: null,
  loginCountdownTimer: null,
  loginRefreshing: false,
  loginRequestPending: false,
  sdkPromise: null,
  sdk: null,
  overview: null,
  overviewLoading: false,
  overviewFetchedAt: 0,
  overviewHistory: { cpu: [], memory: [], temp: [] },
  overviewCovers: {},
  overviewCoversLoading: false,
  overviewCoversLoaded: false,
  overviewPreview: null,
  albumGroups: [],
  albumFlat: [],
  albumView: "list",
  albumCurrent: null,
  albumPhotos: [],
  albumNext: null,
  albumHasMore: false,
  albumLoading: false,
  albumsLoaded: false,
  albumCounts: {},
  pendingAlbumJump: null,
  recycleItems: [],
  photoTrashPhotos: [],
  photoTrashNextOffset: 0,
  photoTrashHasMore: false,
  photoTrashLoading: false,
  viewerPhoto: null,
};

const FOLDER_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7h6l2 2h9v10.5h-17z"/></svg>`;
const FILE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/></svg>`;
const STAT_ICONS = {
  photo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="2.4"/><circle cx="8.3" cy="9.8" r="1.35"/><path d="M4.8 17.2l4.4-4 3 2.6 2.6-2.2 4.4 3.8"/></svg>`,
  video: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2.4"/><path d="M10.2 9.2l4.7 2.8-4.7 2.8z" fill="currentColor" stroke="none"/></svg>`,
  album: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="4" width="12" height="14" rx="2.2"/><path d="M4.5 7.5v10.7a2.3 2.3 0 0 0 2.3 2.3h8.7"/><path d="M10 8.3h6M10 11.5h6"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/></svg>`,
  face: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 10h.01M15.5 10h.01M8.2 14.2c1 1.1 2.2 1.7 3.8 1.7s2.8-.6 3.8-1.7"/></svg>`,
  place: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s6-5.3 6-10a6 6 0 1 0-12 0c0 4.7 6 10 6 10z"/><circle cx="12" cy="11" r="2"/></svg>`,
  scene: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.4"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M18 6l-1.4 1.4M7.4 16.6L6 18"/></svg>`,
  family: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3"/><path d="M3.5 19c.4-3 2.5-4.5 5.5-4.5s5.1 1.5 5.5 4.5"/><path d="M15.5 6.5a2.7 2.7 0 0 1 0 5.3"/><path d="M17 14.8c2 .4 3.2 1.6 3.5 3.7"/></svg>`,
};
const SYSTEM_ICONS = {
  cpu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx=".8"/><path d="M9.5 3.5v2M14.5 3.5v2M9.5 18.5v2M14.5 18.5v2M3.5 9.5h2M3.5 14.5h2M18.5 9.5h2M18.5 14.5h2"/></svg>`,
  memory: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="17" height="10" rx="2"/><path d="M7 17v2M11 17v2M15 17v2M17 17v2M7 10h2M11 10h2M15 10h2"/></svg>`,
  temp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14.5V5.5a2 2 0 0 1 4 0v9a4.2 4.2 0 1 1-4 0z"/><path d="M12 16.5V9"/><circle cx="12" cy="17.8" r="1.4" fill="currentColor" stroke="none"/></svg>`,
};
const SYNC_ICONS = {
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 9A9 9 0 0 0 5 6.5L3 9m0-5v5h5m-4.5 6A9 9 0 0 0 19 17.5l2-2.5m0 5v-5h-5"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5 19 10M4 15 16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1Z"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h19m-7-7 7 7-7 7"/></svg>`,
};
function fileDocIcon(color, detail) {
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 6a3 3 0 0 1 3-3h13l10 10v21a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3Z" fill="${color}"/><path d="M23 3v8q0 2 2 2h8" fill="#fff" opacity=".55"/>${detail}</svg>`;
}
const FILE_ICONS = {
  folder: `<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#6db3ff" d="M2 10a4 4 0 0 1 4-4h9l5 5h14a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4Z"/><path fill="#9bd5ff" d="M4 13h32v12H4z"/><rect x="2" y="15" width="36" height="20" rx="4" fill="#528df1"/><path d="M2 19a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v3L2 33Z" fill="#68a8ff" opacity=".55"/></svg>`,
  image: fileDocIcon("#e76c9f", `<rect x="11" y="15" width="18" height="14" rx="2.5" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16" cy="20" r="1.4" fill="#fff"/><path d="M12.5 27l4.3-4 2.5 2.4 3.2-3.2 4.4 4.4" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`),
  video: fileDocIcon("#8a6df7", `<rect x="11" y="15" width="18" height="14" rx="3" fill="none" stroke="#fff" stroke-width="2"/><path d="M17 19l7 4.5-7 4.5z" fill="#fff"/>`),
  audio: fileDocIcon("#ed9845", `<path d="M18 26V16l8-2v10" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15.5" cy="26.5" r="2.5" fill="#fff"/><circle cx="23.5" cy="24.5" r="2.5" fill="#fff"/>`),
  archive: fileDocIcon("#efaa4a", `<path d="M15 3h3v3h-3zM18 6h3v3h-3zM15 9h3v3h-3zM18 12h3v3h-3zM15 15h3v3h-3zM18 18h3v3h-3z" fill="#fff"/><rect x="15.5" y="22" width="5" height="6" rx="1" stroke="#fff" stroke-width="2" fill="none"/>`),
  pdf: fileDocIcon("#e85850", `<text x="20" y="29" text-anchor="middle" font-family="Arial, sans-serif" font-size="8.5" font-weight="700" fill="#fff" stroke="none">PDF</text>`),
  word: fileDocIcon("#3b84e8", `<text x="20" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#fff" stroke="none">W</text>`),
  excel: fileDocIcon("#2aa26d", `<text x="20" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#fff" stroke="none">X</text>`),
  slides: fileDocIcon("#e77c38", `<text x="20" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#fff" stroke="none">P</text>`),
  text: fileDocIcon("#7f8fa6", `<path d="M13 17h14m-14 5h14m-14 5h9" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/>`),
  code: fileDocIcon("#20a9b8", `<path d="M17 15l-5 5 5 5M23 15l5 5-5 5M21 13l-2 14" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`),
  app: fileDocIcon("#8d99ad", `<rect x="14" y="14" width="5" height="5" rx="1" fill="#fff"/><rect x="21" y="14" width="5" height="5" rx="1" fill="#fff"/><rect x="14" y="21" width="5" height="5" rx="1" fill="#fff"/><rect x="21" y="21" width="5" height="5" rx="1" fill="#fff"/>`),
  other: fileDocIcon("#6199f9", `<path d="M13 17h14m-14 5h14m-14 5h9" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/>`),
};
const FILE_TYPE_EXTS = {
  image: new Set("jpg jpeg png gif webp bmp svg heic heif tif tiff raw cr2 nef arw".split(" ")),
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
const TAB_TITLES = {
  overview: "概览",
  files: "文件",
  albums: "相册",
  sync: "主动同步",
  account: "账号与设备",
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

function fmtSize(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let current = n / 1024;
  let index = 0;
  while (current >= 1024 && index < units.length - 1) {
    current /= 1024;
    index += 1;
  }
  return `${current >= 100 ? Math.round(current) : current.toFixed(1)} ${units[index]}`;
}

function fmtTime(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "—";
  const date = new Date(n > 1e12 ? n : n * 1000);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });
}

function fmtNext(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "";
  const date = new Date(n * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("zh-CN", {
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

let toastTimer = null;
function toast(message, kind = "") {
  const element = $("#toast");
  if (!element) return;
  element.textContent = message;
  element.className = "toast" + (kind ? ` ${kind}` : "");
  element.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { element.hidden = true; }, 3800);
}

async function api(path, options = {}) {
  const opts = { ...options, headers: { ...(options.headers || {}) } };
  if (opts.body !== undefined && typeof opts.body === "string") {
    const hasType = Object.keys(opts.headers).some((k) => k.toLowerCase() === "content-type");
    if (!hasType) opts.headers["Content-Type"] = "application/json";
  }
  const response = await fetch(path, opts);
  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new Error(`服务响应异常 (HTTP ${response.status})`);
  }
  if (!data || data.ok !== true) {
    const error = new Error(data?.error || `请求失败 (HTTP ${response.status})`);
    error.code = data?.code || "";
    error.authRequired = !!data?.auth_required;
    throw error;
  }
  return data;
}

function canBrowse() {
  return state.loggedIn && !!state.device;
}

function stopLoginPolling() {
  if (state.loginTimer) window.clearInterval(state.loginTimer);
  state.loginTimer = null;
}

function stopLoginCountdown() {
  if (state.loginCountdownTimer) window.clearInterval(state.loginCountdownTimer);
  state.loginCountdownTimer = null;
}

function setLoginDataFromPending(login) {
  if (!login || !login.full_url) return false;
  const remaining = Number(login.scan_remaining ?? login.scan_expire_in ?? 120);
  const same = state.loginData && state.loginData.user_code
    && state.loginData.user_code === (login.user_code || "");
  const qrUrl = same && state.loginData.qr_url
    ? state.loginData.qr_url
    : `/api/login/qr.svg?t=${Date.now()}`;
  state.loginData = {
    user_code: login.user_code || "",
    verify_url: login.verify_url || "",
    full_url: login.full_url || login.verify_url || "",
    scan_expires_at: Date.now() + Math.max(0, Number.isFinite(remaining) ? remaining : 120) * 1000,
    qr_url: qrUrl,
  };
  state.pendingLogin = true;
  return true;
}

function updateLoginCountdown() {
  if (!state.pendingLogin || !state.loginData) return;
  const remain = Math.max(0, Math.ceil((state.loginData.scan_expires_at - Date.now()) / 1000));
  const expire = $("#loginQrExpire");
  if (expire) expire.textContent = remain > 0 ? `二维码 ${remain} 秒后过期` : "二维码已过期，正在刷新…";
  const overlay = $("#loginQrExpired");
  if (overlay) overlay.hidden = remain > 0;
  const image = $("#loginQr");
  if (image) image.classList.toggle("is-expired", remain <= 0);
  if (remain <= 0 && !state.loginRefreshing && !state.loginRequestPending) {
    state.loginRefreshing = true;
    refreshLoginQr();
  }
}

function startLoginCountdown() {
  stopLoginCountdown();
  if (!state.pendingLogin || !state.loginData) return;
  updateLoginCountdown();
  state.loginCountdownTimer = window.setInterval(updateLoginCountdown, 1000);
}

function resetDataViews() {
  state.overview = null;
  state.overviewLoading = false;
  state.overviewFetchedAt = 0;
  state.overviewHistory = { cpu: [], memory: [], temp: [] };
  state.overviewCovers = {};
  state.overviewCoversLoading = false;
  state.overviewCoversLoaded = false;
  state.overviewPreview = null;
  const overviewPreviewModal = $("#overviewPreviewModal");
  if (overviewPreviewModal) overviewPreviewModal.hidden = true;
  state.albumGroups = [];
  state.albumFlat = [];
  state.albumView = "list";
  state.albumCurrent = null;
  state.albumPhotos = [];
  state.albumNext = null;
  state.albumHasMore = false;
  state.albumLoading = false;
  state.albumsLoaded = false;
  state.albumCounts = {};
  state.pendingAlbumJump = null;
  state.recycleItems = [];
  state.photoTrashPhotos = [];
  state.photoTrashNextOffset = 0;
  state.photoTrashHasMore = false;
  state.photoTrashLoading = false;
  state.viewerPhoto = null;
  const recycle = $("#recycleModal");
  if (recycle) recycle.hidden = true;
  const photoTrash = $("#photoTrashModal");
  if (photoTrash) photoTrash.hidden = true;
  const viewer = $("#photoViewer");
  if (viewer) viewer.hidden = true;
}

async function handleError(error) {
  if (!error) return;
  if (error.authRequired || error.code === "login_required") {
    stopLoginPolling();
    stopLoginCountdown();
    state.loggedIn = false;
    state.pendingLogin = false;
    state.loginData = null;
    state.loginRefreshing = false;
    state.devices = [];
    state.selectedDeviceId = "";
    state.device = null;
    state.jobs = [];
    state.fileItems = [];
    state.hasMore = false;
    resetDataViews();
    renderAll();
    setTab("account", false);
    toast("华为账号登录已失效，请重新登录", "error");
    return;
  }
  if (error.code === "device_required") {
    toast("请先选择一台家庭存储设备", "warn");
    renderAll();
    setTab("account", false);
    return;
  }
  toast(error.message || "操作失败", "error");
}

async function initSdk() {
  try {
    const mod = await import("/trim-app.js");
    const sdk = new mod.TrimApp();
    await sdk.ready();
    state.sdk = sdk;
    updateSdkHint();
    updatePageTitle();
    try {
      const config = await sdk.getPlatformConfig();
      if (config && (config.theme === "light" || config.theme === "dark")) {
        applyTheme(config.theme);
      }
      if (config?.language) document.documentElement.lang = config.language;
      if (sdk.isWeb === true && sdk.isStandaloneWeb === false && typeof sdk.$on === "function") {
        await sdk.$on("os/theme", (theme) => applyTheme(theme));
      }
    } catch (configError) {
      console.warn("fnOS platform config unavailable:", configError);
    }
  } catch (error) {
    console.warn("TrimApp SDK unavailable:", error);
    state.sdk = null;
    updateSdkHint();
  }
}

function applyTheme(theme) {
  if (theme !== "light" && theme !== "dark") return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

function updatePageTitle() {
  const label = TAB_TITLES[state.activeTab] || "管理";
  const title = `${label} · 家庭存储管家`;
  document.title = title;
  const heading = $("#pageHeading");
  if (heading) heading.textContent = label;
  const sdk = state.sdk;
  if (sdk && typeof sdk.setTitle === "function") {
    Promise.resolve(sdk.setTitle(title)).catch(() => {});
  }
}

function updateSdkHint() {
  const hint = $("#jobLocalHint");
  if (!hint) return;
  if (state.sdk && !state.sdk.isStandaloneWeb) {
    hint.textContent = "目录选择器已连接 fnOS";
  } else {
    hint.textContent = "独立页面：目录选择器不可用，可手动填写已有权限的路径";
  }
}

async function pickLocalDirectory() {
  const input = $("#jobLocalPath");
  if (state.sdkPromise) await state.sdkPromise;
  const sdk = state.sdk;
  if (!sdk || sdk.isStandaloneWeb) {
    setJobHint("目录选择器不可用：请从 fnOS 桌面应用入口打开本应用；本地预览可手动填写目录路径。");
    toast("当前是独立页面，无法打开 fnOS 目录选择器", "warn");
    return;
  }
  try {
    const result = await sdk.pickUserFile({
      directory: true,
      title: "选择 fnOS 目录",
      okText: "授权并选择",
      sidebarGroup: ["myFiles", "otherShare", "favorites"],
    });
    if (result && result.code === 0 && Array.isArray(result.data) && result.data.length) {
      input.value = result.data[0];
      setJobHint("已选择并授权该目录，可直接保存同步任务。");
      toast("目录已授权", "ok");
    } else if (result && result.msg) {
      toast(result.msg, "warn");
    }
  } catch (error) {
    setJobHint(`打开目录选择器失败：${error.message || error}`);
    toast("打开目录选择器失败", "error");
  }
}

async function authorizeLocalPath() {
  const input = $("#jobLocalPath");
  const path = input.value.trim();
  if (!path) {
    toast("请先填写或选择一个 fnOS 目录", "warn");
    return;
  }
  if (state.sdkPromise) await state.sdkPromise;
  const sdk = state.sdk;
  if (!sdk || sdk.isStandaloneWeb) {
    toast("当前是独立页面，无法向 fnOS 申请目录授权", "warn");
    return;
  }
  try {
    const result = await sdk.authorizeUserFile(path);
    if (result && result.code === 0) {
      setJobHint("授权请求已完成；如果 fnOS 弹出确认框，请确认授权。");
      toast("授权请求已提交", "ok");
    } else if (result && result.msg) {
      toast(result.msg, "warn");
    }
  } catch (error) {
    toast(`申请授权失败：${error.message || error}`, "error");
  }
}

async function refreshStatus() {
  const status = await api("/api/status");
  state.loaded = true;
  state.version = status.version || "";
  state.loggedIn = !!status.logged_in;
  state.uid = status.uid || "";
  state.pendingLogin = !!status.pending_login;
  if (state.loggedIn) {
    const data = await api("/api/devices");
    state.devices = data.devices || [];
    state.selectedDeviceId = data.selected || "";
    state.device =
      state.devices.find((d) => d.dev_id === state.selectedDeviceId) || status.device || null;
  } else {
    state.devices = [];
    state.selectedDeviceId = "";
    state.device = null;
  }
  if (state.pendingLogin) {
    if (status.login) setLoginDataFromPending(status.login);
    else if (!state.loginData) state.loginData = null;
    if (!state.loginTimer) startLoginPolling();
    if (state.loginData) {
      updateLoginCountdown();
      if (!state.loginCountdownTimer) startLoginCountdown();
    }
  } else {
    state.loginData = null;
    state.loginRefreshing = false;
    stopLoginCountdown();
    stopLoginPolling();
  }
  renderAll();
}

function renderHeader() {
  const pill = $("#connPill");
  if (!state.loaded) {
    pill.textContent = "加载中…";
    pill.className = "status-pill";
    return;
  }
  if (!state.loggedIn) {
    pill.textContent = "未登录";
    pill.className = "status-pill";
  } else if (!state.device) {
    pill.textContent = "已登录 · 待选择设备";
    pill.className = "status-pill warn";
  } else {
    const suffix = state.device.model ? ` · ${state.device.model}` : "";
    pill.textContent = `设备：${state.device.name || "华为家庭存储"}${suffix}`;
    pill.className = "status-pill online";
  }
}

async function renderAccount() {
  const card = $("#accountLoginCard");
  const content = $("#accountContent");
  const pending = $("#loginPendingBox");
  const loginButton = $("#btnLogin");
  const loginMessage = $("#loginMessage");
  const waitText = $("#loginWaitText");
  const code = $("#loginCode");
  const link = $("#loginLink");
  const qr = $("#loginQr");
  const qrExpired = $("#loginQrExpired");
  const qrExpire = $("#loginQrExpire");

  if (state.loggedIn) {
    card.hidden = true;
    content.hidden = false;
    content.querySelector("#accountUid").textContent = state.uid || "—";
    const versionElement = $("#aboutVersion");
    if (versionElement) versionElement.textContent = state.version || "";
    renderDevices();
    return;
  }

  card.hidden = false;
  content.hidden = true;
  loginButton.textContent = state.pendingLogin ? "刷新二维码" : "扫码登录华为账号";
  loginMessage.textContent = state.loginMessage || "";
  pending.hidden = !state.pendingLogin;

  if (state.pendingLogin) {
    if (state.loginData) {
      if (qr) {
        if (qr.getAttribute("src") !== state.loginData.qr_url) qr.src = state.loginData.qr_url;
        qr.hidden = false;
      }
      const remain = Math.max(0, Math.ceil((state.loginData.scan_expires_at - Date.now()) / 1000));
      if (qrExpire) qrExpire.textContent = remain > 0 ? `二维码 ${remain} 秒后过期` : "二维码已过期，正在刷新…";
      if (qrExpired) qrExpired.hidden = remain > 0;
      if (qr) qr.classList.toggle("is-expired", remain <= 0);
      code.textContent = state.loginData.user_code || "—";
      link.hidden = false;
      link.href = state.loginData.full_url || state.loginData.verify_url || "#";
      link.textContent = "打开华为账号授权页面";
      waitText.textContent = "扫码后在手机上确认授权，登录成功后会自动进入应用。";
    } else {
      if (qr) {
        qr.removeAttribute("src");
        qr.hidden = true;
      }
      if (qrExpired) qrExpired.hidden = true;
      if (qrExpire) qrExpire.textContent = "";
      code.textContent = "—";
      link.hidden = true;
      link.href = "#";
      link.textContent = "";
      waitText.textContent = "正在获取登录二维码…";
    }
  } else {
    if (qr) {
      qr.removeAttribute("src");
      qr.hidden = true;
    }
    if (qrExpired) qrExpired.hidden = true;
    if (qrExpire) qrExpire.textContent = "";
    code.textContent = "—";
    link.hidden = true;
    link.href = "#";
    link.textContent = "";
    waitText.textContent = "";
  }
}

function renderDevices() {
  const container = $("#deviceList");
  if (!state.devices.length) {
    container.innerHTML = `<div class="hint">账号下没有找到华为家庭存储设备。</div>`;
    return;
  }
  container.innerHTML = state.devices.map((device) => {
    const selected = device.dev_id === state.selectedDeviceId;
    const meta = [
      device.model ? `型号 ${esc(device.model)}` : "",
      device.fwv ? `固件 ${esc(device.fwv)}` : "",
      device.sn ? `SN ${esc(device.sn)}` : "",
      device.mac ? `MAC ${esc(device.mac)}` : "",
    ].filter(Boolean).join(" · ");
    return `<div class="device-card ${selected ? "selected" : ""}">
      <div>
        <div class="device-name">${esc(device.name || "华为家庭存储")}${selected ? '<span class="selected-tag">当前设备</span>' : ""}</div>
        <div class="device-meta">${meta || "局域网直连"}</div>
      </div>
      <button class="soft-btn small-btn" type="button" data-select-device="${esc(device.dev_id)}" ${selected ? "disabled" : ""}>${selected ? "已选择" : "使用此设备"}</button>
    </div>`;
  }).join("");
}

function buildCrumbs() {
  const rootLabel = state.category === "public" ? "共享" : "我的文件";
  const crumbs = [{ label: rootLabel, path: "/file/" }];
  const suffix = state.filePath.startsWith("/file/") ? state.filePath.slice("/file/".length) : "";
  let current = "/file/";
  for (const part of suffix.split("/").filter(Boolean)) {
    current += part + "/";
    crumbs.push({ label: part, path: current });
  }
  state.crumbs = crumbs;
  return crumbs;
}

function fileKindFor(item) {
  if (item.is_dir) return "folder";
  const name = String(item.name || "");
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "other";
  const ext = name.slice(dot + 1).toLowerCase();
  for (const [kind, extensions] of Object.entries(FILE_TYPE_EXTS)) {
    if (extensions.has(ext)) return kind;
  }
  return "other";
}

function iconFor(item) {
  return FILE_ICONS[fileKindFor(item)] || FILE_ICONS.other;
}

function renderFileRows() {
  const rows = $("#fileRows");
  if (!state.fileItems.length) {
    rows.innerHTML = `<div class="no-files">${state.fileLoading ? "正在加载…" : "当前目录为空"}</div>`;
    return;
  }
  rows.innerHTML = state.fileItems.map((item, index) => {
    const isDir = !!item.is_dir;
    const iconKind = fileKindFor(item);
    const url = `/api/files/download?path=${encodeURIComponent(item.path)}&category=${encodeURIComponent(state.category)}`;
    const nameHtml = isDir
      ? `<button class="name-btn" type="button" data-open="${index}" title="${esc(item.name)}">${esc(item.name)}</button>`
      : `<span class="name-text" title="${esc(item.name)}">${esc(item.name)}</span>`;
    const primaryAction = isDir
      ? `<button class="link" type="button" data-open="${index}">打开</button>`
      : `<a class="link" href="${esc(url)}">下载</a>`;
    const actionHtml = `${primaryAction}<button class="link" type="button" data-rename="${index}">改名</button><button class="link danger-link" type="button" data-delete="${index}">删除</button>`;
    return `<div class="file-row">
      <div class="fname"><span class="ficon type-${iconKind}" aria-hidden="true">${iconFor(item)}</span>${nameHtml}</div>
      <div class="fmeta">${isDir ? "—" : esc(fmtSize(item.size))}</div>
      <div class="fdate">${esc(fmtTime(item.mtime))}</div>
      <div class="factions">${actionHtml}</div>
    </div>`;
  }).join("");
}

function renderFiles() {
  const loginEmpty = $("#filesLoginEmpty");
  const deviceEmpty = $("#filesDeviceEmpty");
  const content = $("#filesContent");
  const connected = canBrowse();
  loginEmpty.hidden = state.loggedIn;
  deviceEmpty.hidden = !state.loggedIn || !!state.device;
  content.hidden = !connected;
  if (!connected) return;

  $("#btnCatUser").classList.toggle("active", state.category === "user");
  $("#btnCatPublic").classList.toggle("active", state.category === "public");
  $("#btnUp").disabled = state.filePath === "/file/";

  const crumbs = buildCrumbs();
  $("#crumbBar").innerHTML = crumbs.map((crumb, index) => {
    const last = index === crumbs.length - 1;
    const label = esc(crumb.label);
    return `${index ? '<span class="crumb-sep">/</span>' : ""}<button class="crumb-btn ${last ? "current" : ""}" type="button" data-crumb="${index}">${label}</button>`;
  }).join("");

  const status = $("#filesStatus");
  if (state.fileLoading) {
    status.textContent = "正在加载…";
  } else if (state.fileItems.length) {
    status.textContent = `已加载 ${state.fileItems.length} 项${state.hasMore ? "，可继续加载" : ""}`;
  } else {
    status.textContent = "";
  }
  renderFileRows();
  $("#fileMoreWrap").hidden = !(state.hasMore && state.fileItems.length > 0);
}

async function loadFiles(reset = true) {
  if (!canBrowse()) {
    renderFiles();
    return;
  }
  if (!reset && state.fileLoading) return;
  const seq = ++state.fileSeq;
  if (reset) {
    state.fileItems = [];
    state.hasMore = false;
  }
  state.fileLoading = true;
  renderFiles();
  try {
    const query = new URLSearchParams({
      path: state.filePath,
      category: state.category,
      limit: "200",
      offset: reset ? "0" : String(state.fileItems.length),
    });
    const data = await api(`/api/files?${query.toString()}`);
    if (seq !== state.fileSeq) return;
    state.filePath = data.path || state.filePath;
    state.fileLoading = false;
    state.hasMore = !!data.has_more;
    state.fileItems = reset ? (data.items || []) : state.fileItems.concat(data.items || []);
    renderFiles();
  } catch (error) {
    if (seq !== state.fileSeq) return;
    state.fileLoading = false;
    renderFiles();
    await handleError(error);
  }
}

async function navigateTo(path) {
  state.filePath = path || "/file/";
  await loadFiles(true);
}

function goUp() {
  const trimmed = state.filePath.replace(/\/+$/, "");
  if (!trimmed || trimmed === "/file") {
    navigateTo("/file/");
    return;
  }
  const index = trimmed.lastIndexOf("/");
  navigateTo(index > 0 ? trimmed.slice(0, index + 1) : "/file/");
}

async function createFolder() {
  const name = window.prompt("新建文件夹名称");
  if (name === null) return;
  const folder = name.trim();
  if (!folder) return;
  if (folder.includes("/") || folder.includes("\\")) {
    toast("文件夹名称不能包含斜杠", "warn");
    return;
  }
  const path = `${state.filePath}${folder}/`;
  try {
    await api("/api/files/mkdir", {
      method: "POST",
      body: JSON.stringify({ path, category: state.category }),
    });
    toast("文件夹已创建", "ok");
    await loadFiles(true);
  } catch (error) {
    await handleError(error);
  }
}

function setUploadProgress(done, total, text, waiting = false) {
  const box = $("#uploadProgress");
  const bar = $("#uploadBar");
  const label = $("#uploadText");
  const pct = $("#uploadPct");
  box.hidden = false;
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  bar.style.width = `${percent}%`;
  pct.textContent = `${percent}%`;
  label.textContent = text + (waiting ? "（等待设备写入…）" : "");
}

function uploadOne(file, destPath, category, callbacks = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = `/api/files/upload?dest_path=${encodeURIComponent(destPath)}&category=${encodeURIComponent(category)}`;
    xhr.open("POST", url, true);
    xhr.setRequestHeader("X-File-Size", String(file.size));
    xhr.setRequestHeader("X-File-Mtime", String(file.lastModified || Date.now()));
    xhr.upload.onprogress = (event) => {
      callbacks.onProgress?.(event.loaded || 0);
    };
    xhr.upload.onload = () => { callbacks.onWaiting?.(); };
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch (error) { /* handled below */ }
      if (xhr.status >= 200 && xhr.status < 300 && data && data.ok) {
        resolve(data);
      } else {
        const error = new Error(data?.error || `上传失败 (HTTP ${xhr.status})`);
        error.authRequired = !!data?.auth_required;
        error.code = data?.code || "";
        reject(error);
      }
    };
    xhr.onerror = () => reject(new Error("上传失败：网络错误"));
    xhr.send(file);
  });
}

async function uploadFiles(files) {
  if (!files.length || state.uploading) return;
  state.uploading = true;
  const destDir = state.filePath;
  const category = state.category;
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  let sentBytes = 0;
  try {
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const destPath = destDir + file.name;
      await uploadOne(file, destPath, category, {
        onProgress: (loaded) => setUploadProgress(
          sentBytes + loaded, totalBytes, `上传 ${file.name}（${i + 1}/${files.length}）`
        ),
        onWaiting: () => setUploadProgress(
          sentBytes + file.size, totalBytes, `写入 ${file.name}（${i + 1}/${files.length}）`, true
        ),
      });
      sentBytes += file.size;
    }
    setUploadProgress(totalBytes, totalBytes, "上传完成", false);
    await loadFiles(true);
    window.setTimeout(() => { $("#uploadProgress").hidden = true; }, 1200);
  } catch (error) {
    $("#uploadText").textContent = `上传失败：${error.message || error}`;
    await handleError(error);
  } finally {
    state.uploading = false;
    $("#fileInput").value = "";
  }
}

async function startLoginPolling() {
  stopLoginPolling();
  await pollLogin();
  if (state.pendingLogin && !state.loginTimer) {
    state.loginTimer = window.setInterval(pollLogin, 5000);
  }
}

async function pollLogin() {
  try {
    const response = await fetch("/api/login/status", { cache: "no-store" });
    const data = await response.json();
    if (data.status === "authorized") {
      stopLoginPolling();
      stopLoginCountdown();
      state.pendingLogin = false;
      state.loginData = null;
      state.loginRefreshing = false;
      state.loginMessage = "";
      await refreshStatus();
      resetDataViews();
      toast("登录成功", "ok");
      setTab(state.device ? "overview" : "account");
    } else if (data.status === "pending") {
      state.pendingLogin = true;
      if (data.login) {
        if (!state.loginData || state.loginData.user_code !== data.login.user_code) {
          setLoginDataFromPending(data.login);
        } else {
          state.loginData.scan_expires_at = Date.now()
            + Math.max(0, Number(data.login.scan_remaining) || 0) * 1000;
        }
      }
      if (state.activeTab === "account") renderAccount();
    } else if (data.status === "expired" || data.status === "error") {
      stopLoginPolling();
      stopLoginCountdown();
      state.pendingLogin = false;
      state.loginData = null;
      state.loginRefreshing = false;
      state.loginMessage = data.error || "登录失败，请重试";
      if (state.activeTab === "account") renderAccount();
      toast(state.loginMessage, "error");
    } else if (data.status === "idle") {
      stopLoginPolling();
      stopLoginCountdown();
      state.pendingLogin = false;
      state.loginData = null;
      state.loginRefreshing = false;
      if (state.activeTab === "account") renderAccount();
    }
  } catch (error) {
    console.warn("login polling error:", error);
  }
}

async function requestLoginCode(auto = false) {
  if (state.loginRequestPending) return;
  state.loginRequestPending = true;
  const button = $("#btnLogin");
  if (!auto) {
    button.disabled = true;
    state.loginMessage = "";
  }
  try {
    const data = await api("/api/login/start", { method: "POST", body: "{}" });
    setLoginDataFromPending(data.login || data);
    state.loginMessage = "";
    state.loginRefreshing = false;
    renderAccount();
    startLoginCountdown();
    await startLoginPolling();
  } catch (error) {
    state.loginRefreshing = false;
    if (auto) {
      stopLoginCountdown();
      state.loginMessage = error.message || "二维码刷新失败，请点击刷新二维码";
      renderAccount();
      toast(state.loginMessage, "error");
    } else {
      state.loginMessage = error.message || "申请登录二维码失败";
      renderAccount();
      await handleError(error);
    }
  } finally {
    state.loginRequestPending = false;
    button.disabled = false;
  }
}

async function startLogin() {
  return requestLoginCode(false);
}

async function refreshLoginQr() {
  return requestLoginCode(true);
}

async function selectDevice(devId) {
  try {
    await api("/api/device/select", { method: "POST", body: JSON.stringify({ dev_id: devId }) });
    await refreshStatus();
    resetDataViews();
    toast("设备已选择", "ok");
    setTab("overview");
  } catch (error) {
    await handleError(error);
  }
}

function renderSync() {
  const empty = $("#syncEmpty");
  const content = $("#syncContent");
  const connected = canBrowse();
  if (!connected) {
    empty.hidden = false;
    content.hidden = true;
    const title = $("#syncEmptyTitle");
    const text = $("#syncEmptyText");
    if (!state.loggedIn) {
      title.textContent = "先登录华为账号";
      text.textContent = "定时同步需要先登录华为账号并选择家庭存储设备。";
    } else {
      title.textContent = "请选择家庭存储设备";
      text.textContent = "在“账号与设备”里选择一台设备后，就可以创建同步任务。";
    }
    return;
  }
  empty.hidden = true;
  content.hidden = false;
  updateJobFormLabels();
  renderJobs();
}

function jobStatusHtml(job) {
  const runtime = job.runtime || {};
  if (job.running) {
    const phaseLabels = { scan: "扫描中", upload: "上传中", download: "下载中" };
    const phase = phaseLabels[runtime.phase] || "运行中";
    const totalFiles = Number(runtime.total_files || 0);
    const doneFiles = Number(runtime.done_files || 0);
    const totalBytes = Number(runtime.total_bytes || 0);
    const doneBytes = Number(runtime.done_bytes || 0);
    const parts = [phase];
    if (totalFiles > 0) parts.push(`${doneFiles}/${totalFiles} 个文件`);
    if (totalBytes > 0) parts.push(`${fmtSize(doneBytes)} / ${fmtSize(totalBytes)}`);
    if (runtime.current_file) parts.push(String(runtime.current_file));
    return `<div class="job-status muted">${esc(parts.join(" · "))}</div>`;
  }
  if (job.last_status === "ok") {
    return `<div class="job-status ok">上次同步成功${job.last_finish_at ? ` · ${esc(fmtTime(job.last_finish_at * 1000))}` : ""}</div>`;
  }
  if (job.last_status === "error") {
    return `<div class="job-status error">上次同步失败${job.last_error ? `：${esc(job.last_error)}` : ""}</div>`;
  }
  return `<div class="job-status muted">尚未执行</div>`;
}

function isAutoJob(job) {
  return Number(job.interval_minutes || 0) > 0;
}

function renderJobs() {
  const container = $("#jobsList");
  const filter = state.syncFilter || "all";
  $$("#syncFilters [data-sync-filter]").forEach((button) => {
    const active = button.dataset.syncFilter === filter;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
  if (!state.jobs.length) {
    container.innerHTML = `<div class="sync-task-empty">还没有同步任务。点击右上角“新建任务”，把 fnOS 的文件同步到家庭存储。</div>`;
    return;
  }
  const visible = state.jobs.filter((job) => {
    if (filter === "all") return true;
    return filter === "auto" ? isAutoJob(job) : !isAutoJob(job);
  });
  if (!visible.length) {
    container.innerHTML = `<div class="sync-task-empty">暂无${filter === "auto" ? "自动" : "手动"}同步任务。</div>`;
    return;
  }
  container.innerHTML = visible.map((job) => {
    const running = !!job.running;
    const runtime = job.runtime || {};
    const direction = job.direction === "pull" ? "pull" : "push";
    const interval = Number(job.interval_minutes || 0);
    const auto = isAutoJob(job);
    const localPath = job.local_path || "—";
    const remotePath = job.remote_path || "—";
    const sourcePath = direction === "push" ? localPath : remotePath;
    const targetPath = direction === "push" ? remotePath : localPath;
    const sourceLabel = direction === "push" ? "源文件夹 · fnOS" : "源文件夹 · 华为存储";
    const targetLabel = direction === "push" ? "目标文件夹 · 华为存储" : "目标文件夹 · fnOS";
    const percent = running && Number(runtime.total_bytes || 0) > 0
      ? Math.min(100, Math.round((Number(runtime.done_bytes || 0) / Number(runtime.total_bytes || 1)) * 100))
      : 0;
    const progress = running
      ? `<div class="job-progress"><div class="upload-top"><span>${esc(runtime.current_file || "正在处理…")}</span><span>${percent}%</span></div><div class="bar"><div class="bar-fill" style="width:${percent}%"></div></div></div>`
      : "";
    let stateLabel = "待首次同步";
    let stateClass = "";
    if (running) stateLabel = "正在同步";
    else if (auto && !job.enabled) stateLabel = "已暂停";
    else if (job.last_status === "error") { stateLabel = "同步失败"; stateClass = "issue"; }
    else if (job.last_status === "ok") { stateLabel = "已完成"; stateClass = "done"; }
    const metaParts = [auto ? "自动同步" : "手动同步", "单向新增"];
    if (auto) metaParts.push(`每 ${interval} 分钟`);
    if (auto && !job.enabled) metaParts.push("已暂停");
    const nextRun = job.next_run_at ? fmtNext(job.next_run_at) : "";
    return `<article class="sync-task" data-job-card="${esc(job.id)}">
      <div class="sync-task-head">
        <div class="sync-task-label">
          <span class="sync-task-icon" aria-hidden="true">${SYNC_ICONS.refresh}</span>
          <div class="sync-task-title-wrap">
            <h3 class="sync-task-title">${esc(job.name || "同步任务")}</h3>
            <div class="sync-task-sub">${esc(metaParts.join(" · "))}</div>
          </div>
        </div>
        <span class="sync-task-state ${stateClass}">${stateLabel}</span>
      </div>
      <div class="sync-flow">
        <div class="sync-path-card" title="${esc(sourcePath)}">
          <span class="sync-path-icon" aria-hidden="true">${FILE_ICONS.folder}</span>
          <span class="sync-path-copy"><span class="sync-path-label">${sourceLabel}</span><span class="sync-path-value">${esc(sourcePath)}</span></span>
        </div>
        <span class="sync-path-arrow" aria-hidden="true">${SYNC_ICONS.arrow}</span>
        <div class="sync-path-card" title="${esc(targetPath)}">
          <span class="sync-path-icon" aria-hidden="true">${FILE_ICONS.folder}</span>
          <span class="sync-path-copy"><span class="sync-path-label">${targetLabel}</span><span class="sync-path-value">${esc(targetPath)}</span></span>
        </div>
      </div>
      <div class="sync-task-report">
        ${jobStatusHtml(job)}
        ${nextRun ? `<span>下次运行 ${esc(nextRun)}</span>` : ""}
      </div>
      ${progress}
      <div class="sync-task-actions">
        <button type="button" class="sync-log-btn" data-job-action="logs" data-job-id="${esc(job.id)}">${SYNC_ICONS.clock}同步记录</button>
        <button type="button" class="sync-icon-btn" data-job-action="edit" data-job-id="${esc(job.id)}" title="编辑任务" aria-label="编辑任务" ${running ? "disabled" : ""}>${SYNC_ICONS.edit}</button>
        <button type="button" class="sync-icon-btn sync-icon-danger" data-job-action="delete" data-job-id="${esc(job.id)}" title="删除任务" aria-label="删除任务" ${running ? "disabled" : ""}>${STAT_ICONS.trash}</button>
        <button type="button" class="primary-btn sync-run-btn" data-job-action="run" data-job-id="${esc(job.id)}" ${running ? "disabled" : ""}>${SYNC_ICONS.refresh}${running ? "同步中" : "立即同步"}</button>
        ${auto ? `<button type="button" class="soft-btn sync-toggle-btn" data-job-action="toggle" data-job-id="${esc(job.id)}" ${running ? "disabled" : ""}>${job.enabled ? "暂停" : "恢复"}</button>` : ""}
      </div>
    </article>`;
  }).join("");
}

async function loadJobs(silent = false) {
  if (!canBrowse()) {
    renderSync();
    return;
  }
  try {
    const data = await api("/api/sync/jobs");
    state.jobs = data.jobs || [];
    renderSync();
  } catch (error) {
    if (silent) console.warn("load jobs failed:", error);
    else await handleError(error);
  }
}

function setJobHint(message) {
  const hint = $("#jobFormHint");
  if (hint) hint.textContent = message || "";
}

function updateJobFormLabels() {
  const direction = $("#jobDirection")?.value || "push";
  if (direction === "pull") {
    $("#jobLocalLabel").textContent = "本地目标目录";
    $("#jobLocalPath").placeholder = "/vol1/1000/下载";
    $("#jobRemoteLabel").textContent = "华为存储源目录";
    $("#jobRemotePath").placeholder = "/file/照片/";
    setJobHint("把华为存储目录下载到 fnOS；本地已存在且大小一致的文件会跳过。");
  } else {
    $("#jobLocalLabel").textContent = "本地源目录或文件";
    $("#jobLocalPath").placeholder = "/vol1/1000/照片";
    $("#jobRemoteLabel").textContent = "华为存储目标目录";
    $("#jobRemotePath").placeholder = "/file/备份/";
    setJobHint("把 fnOS 目录中的文件上传到华为存储；远端已存在且大小一致的文件会跳过。");
  }
}

function resetJobForm() {
  state.editingJobId = null;
  $("#jobFormTitle").textContent = "新建同步任务";
  $("#btnJobSubmit").textContent = "保存任务";
  $("#jobName").value = "";
  $("#jobDirection").value = "push";
  $("#jobLocalPath").value = "";
  $("#jobRemotePath").value = "/file/";
  $("#jobCategory").value = "user";
  $("#jobInterval").value = "60";
  $("#jobEnabled").checked = true;
  updateJobFormLabels();
}

function openJobEditor() {
  const modal = $("#jobEditorModal");
  if (modal) modal.hidden = false;
}

function closeJobEditor() {
  const modal = $("#jobEditorModal");
  if (modal) modal.hidden = true;
}

function editJob(jobId) {
  const job = state.jobs.find((item) => item.id === jobId);
  if (!job) return;
  if (job.running) {
    toast("任务正在运行，暂不能编辑", "warn");
    return;
  }
  state.editingJobId = job.id;
  $("#jobFormTitle").textContent = "编辑同步任务";
  $("#btnJobSubmit").textContent = "保存修改";
  $("#jobName").value = job.name || "";
  $("#jobDirection").value = job.direction || "push";
  $("#jobLocalPath").value = job.local_path || "";
  $("#jobRemotePath").value = job.remote_path || "/file/";
  $("#jobCategory").value = job.category || "user";
  $("#jobInterval").value = job.interval_minutes ?? 0;
  $("#jobEnabled").checked = !!job.enabled;
  updateJobFormLabels();
  setJobHint("正在编辑该任务；保存后生效。");
  openJobEditor();
}

async function submitJob(event) {
  event.preventDefault();
  const direction = $("#jobDirection").value;
  const localPath = $("#jobLocalPath").value.trim();
  const remotePath = $("#jobRemotePath").value.trim();
  const interval = Number($("#jobInterval").value);
  if (!localPath) {
    toast("请选择或填写 fnOS 路径", "warn");
    return;
  }
  if (!remotePath) {
    toast("请填写华为存储路径", "warn");
    return;
  }
  if (!Number.isInteger(interval) || interval < 0) {
    toast("同步间隔必须是非负整数分钟", "warn");
    return;
  }
  const payload = {
    name: $("#jobName").value.trim(),
    direction,
    local_path: localPath,
    remote_path: remotePath,
    category: $("#jobCategory").value,
    interval_minutes: interval,
    enabled: $("#jobEnabled").checked,
  };
  if (state.editingJobId) payload.id = state.editingJobId;
  try {
    await api("/api/sync/jobs/save", { method: "POST", body: JSON.stringify(payload) });
    toast(state.editingJobId ? "同步任务已更新" : "同步任务已创建", "ok");
    resetJobForm();
    closeJobEditor();
    await loadJobs();
  } catch (error) {
    await handleError(error);
  }
}

async function handleJobAction(event) {
  const button = event.target.closest("[data-job-action]");
  if (!button) return;
  const id = button.dataset.jobId;
  const action = button.dataset.jobAction;
  const job = state.jobs.find((item) => item.id === id);
  if (!job) return;
  try {
    if (action === "logs") {
      openSyncJobRecord(job);
      return;
    }
    if (action === "run") {
      await api("/api/sync/jobs/run", { method: "POST", body: JSON.stringify({ id }) });
      toast("已开始同步", "ok");
      await loadJobs(true);
    } else if (action === "toggle") {
      await api("/api/sync/jobs/toggle", {
        method: "POST",
        body: JSON.stringify({ id, enabled: !job.enabled }),
      });
      await loadJobs(true);
    } else if (action === "edit") {
      editJob(id);
    } else if (action === "delete") {
      if (!window.confirm(`删除同步任务“${job.name || "未命名"}”？`)) return;
      await api("/api/sync/jobs/delete", { method: "POST", body: JSON.stringify({ id }) });
      if (state.editingJobId === id) resetJobForm();
      toast("同步任务已删除", "ok");
      await loadJobs(true);
    }
  } catch (error) {
    await handleError(error);
  }
}

function openSyncJobRecord(job) {
  if (!job) return;
  const direction = job.direction === "pull" ? "pull" : "push";
  const statusText = job.running
    ? "正在同步"
    : job.last_status === "error"
      ? `失败${job.last_error ? `：${job.last_error}` : ""}`
      : job.last_status === "ok"
        ? "成功"
        : "尚未执行";
  const rows = [
    ["任务名称", job.name || "同步任务"],
    ["同步类型", `${isAutoJob(job) ? "自动同步" : "手动同步"} · 单向新增`],
    ["任务状态", job.enabled ? "已启用" : "已暂停"],
    ["同步方向", direction === "push" ? "fnOS → 华为存储" : "华为存储 → fnOS"],
    ["源路径", direction === "push" ? job.local_path || "—" : job.remote_path || "—"],
    ["目标路径", direction === "push" ? job.remote_path || "—" : job.local_path || "—"],
    ["最近执行结果", statusText],
    ["上次开始", job.last_run_at ? fmtTime(Number(job.last_run_at) * 1000) : "—"],
    ["上次完成", job.last_finish_at ? fmtTime(Number(job.last_finish_at) * 1000) : "—"],
    ["下次运行", job.next_run_at ? fmtNext(job.next_run_at) : "—"],
  ];
  openOverviewPreviewDetails("同步记录", rows, "当前保留最近一次执行结果");
}

function fmtNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString("zh-CN") : "—";
}

function clampPercent(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0;
}

function overviewMemoryPercent(status) {
  const total = Number(status?.mem_total_bytes);
  const used = Number(status?.mem_used_bytes);
  if (!(total > 0) || !Number.isFinite(used)) return NaN;
  return clampPercent((used / total) * 100);
}

function pushOverviewHistory(status) {
  const memory = overviewMemoryPercent(status);
  const entries = {
    cpu: Number(status?.cpu_usage),
    memory,
    temp: Number(status?.cpu_temp),
  };
  for (const key of Object.keys(entries)) {
    const value = entries[key];
    if (!Number.isFinite(value)) continue;
    const list = state.overviewHistory[key];
    list.push(value);
    if (list.length > 18) list.shift();
  }
}

function updateOverviewUpdated() {
  const label = $("#overviewUpdated");
  if (!label) return;
  if (!state.overviewFetchedAt) {
    label.textContent = "";
    label.removeAttribute("title");
    return;
  }
  const seconds = Math.max(0, Math.floor((Date.now() - state.overviewFetchedAt) / 1000));
  label.textContent = seconds < 45 ? "刚刚更新" : `${Math.max(1, Math.floor(seconds / 60))} 分钟前更新`;
  label.title = new Date(state.overviewFetchedAt).toLocaleString("zh-CN");
}

function sparklineSvg(values) {
  const points = (values || []).filter((value) => Number.isFinite(value)).map(Number);
  if (!points.length) points.push(0);
  if (points.length === 1) points.push(points[0]);
  const width = 128;
  const height = 34;
  const padding = 4;
  const minValue = Math.min(...points);
  const maxValue = Math.max(...points);
  const range = maxValue - minValue;
  const coords = points.map((value, index) => {
    const x = padding + ((width - padding * 2) * index) / (points.length - 1);
    const ratio = range > 1e-6 ? (value - minValue) / range : 0.5;
    const y = padding + (height - padding * 2) * (1 - ratio);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,${height} ${coords.join(" ")} ${width},${height}" fill="currentColor" fill-opacity=".10"/><polyline points="${coords.join(" ")}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

function renderOverview() {
  const connected = canBrowse();
  $("#overviewLoginEmpty").hidden = state.loggedIn;
  $("#overviewDeviceEmpty").hidden = !state.loggedIn || !!state.device;
  $("#overviewContent").hidden = !connected;
  if (!connected) return;

  const cards = $("#overviewCards");
  const data = state.overview;
  const onlinePill = $("#overviewOnline");
  if (!data) {
    cards.innerHTML = `<div class="hint overview-loading">${state.overviewLoading ? "正在读取设备状态…" : "暂无数据"}</div>`;
    $("#overviewStorage").innerHTML = `<div class="overview-panel-head"><h3 class="overview-panel-title">存储空间</h3></div><div class="hint">正在读取…</div>`;
    $("#overviewDevice").innerHTML = `<div class="overview-panel-head"><h3 class="overview-panel-title">系统状态</h3></div><div class="hint">正在读取…</div>`;
    $("#overviewSmart").innerHTML = `<div class="hint">正在读取…</div>`;
    $("#overviewSlots").innerHTML = `<div class="hint">正在读取…</div>`;
    $("#overviewUsers").innerHTML = `<div class="hint">正在读取…</div>`;
    $("#overviewFamilyCount").textContent = "";
    $("#overviewErrors").textContent = "";
    if (onlinePill) onlinePill.hidden = true;
    $("#overviewUpdated").textContent = "";
    return;
  }

  const counts = data.albums || {};
  const users = Array.isArray(data.users) ? data.users : [];
  const storage = data.storage || {};
  const accountUsage = data.account_usage || {};
  const device = data.device || {};
  const status = data.status || {};
  const usb = data.usb || {};
  const usedPercent = clampPercent(storage.usage_percent || 0);
  const memPercent = overviewMemoryPercent(status);
  const optional = (value, suffix = "") => value === null || value === undefined || value === "" ? "—" : `${value}${suffix}`;
  const coverFor = (key, fallback) => state.overviewCovers[key] || fallback;

  if (onlinePill) {
    onlinePill.hidden = false;
    onlinePill.textContent = data.online === true ? "在线" : data.online === false ? "离线" : "状态未知";
    onlinePill.classList.toggle("is-off", data.online !== true);
  }
  updateOverviewUpdated();

  const mediaItems = [
    { label: "照片", value: counts.photos, sub: "全部照片", action: "photo", icon: STAT_ICONS.photo, cover: coverFor("photo", "/assets/covers/cover-photo.jpg?v=1") },
    { label: "视频", value: counts.videos, sub: "视频相册", action: "video", icon: STAT_ICONS.video, cover: coverFor("video", "/assets/covers/cover-video.jpg?v=1") },
    { label: "相册", value: counts.all_albums, sub: "设备上的全部相册", action: "albums", icon: STAT_ICONS.album, cover: coverFor("albums", "/assets/covers/cover-albums.jpg?v=1") },
    { label: "最近删除", value: counts.trash, sub: "照片回收站", action: "trash", icon: STAT_ICONS.trash, cover: coverFor("trash", "/assets/covers/cover-trash.jpg?v=1") },
  ];
  cards.innerHTML = mediaItems.map((item) => `
    <button class="media-card media-${item.action}" type="button" data-stat-action="${item.action}" aria-label="${item.label}：${fmtNumber(item.value)}，${item.sub}">
      <img class="media-cover" src="${esc(item.cover)}" alt="" loading="lazy">
      <span class="media-top">
        <span class="media-label"><span class="media-icon" aria-hidden="true">${item.icon}</span>${item.label}</span>
      </span>
      <span class="media-bottom">
        <span class="media-count">${fmtNumber(item.value)}</span>
        <span class="media-sub">${item.sub}</span>
      </span>
    </button>`).join("");

  $("#overviewStorage").innerHTML = `
    <div class="overview-panel-head">
      <h3 class="overview-panel-title">存储空间</h3>
      <button class="overview-more" type="button" data-stat-action="storage">存储详情 ›</button>
    </div>
    <div class="overview-storage-main">
      <div class="storage-ring" style="--pct:${usedPercent}%" role="img" aria-label="已用 ${usedPercent.toFixed(1)}%">
        <div class="storage-ring-inner">
          <span class="storage-percent">${usedPercent.toFixed(1)}%</span>
          <span class="storage-percent-label">已用</span>
        </div>
      </div>
      <div class="storage-details">
        <div class="storage-eyebrow">已用容量</div>
        <div class="storage-used">${esc(fmtSize(storage.used_bytes))}<span class="storage-total">/ ${esc(fmtSize(storage.total_bytes))}</span></div>
        <div class="storage-free">可用 ${esc(fmtSize(storage.free_bytes))}</div>
      </div>
    </div>
    <div class="storage-foot">${esc(device.model || "—")}<span class="dot"></span>系统版本 ${esc(device.software_version || "—")}</div>`;

  $("#overviewDevice").innerHTML = `
    <div class="overview-panel-head">
      <h3 class="overview-panel-title">系统状态</h3>
      <button class="overview-more" type="button" data-stat-action="device">设备详情 ›</button>
    </div>
    <div class="system-status-list">
      <div class="system-status-row cpu">
        <span class="system-status-icon" aria-hidden="true">${SYSTEM_ICONS.cpu}</span>
        <span class="system-status-copy"><span class="system-status-label">CPU 使用率</span></span>
        ${sparklineSvg(state.overviewHistory.cpu)}
        <span class="system-status-value">${esc(optional(status.cpu_usage, "%"))}</span>
      </div>
      <div class="system-status-row memory">
        <span class="system-status-icon" aria-hidden="true">${SYSTEM_ICONS.memory}</span>
        <span class="system-status-copy"><span class="system-status-label">内存使用率</span></span>
        ${sparklineSvg(state.overviewHistory.memory)}
        <span class="system-status-value">${Number.isFinite(memPercent) ? `${Math.round(memPercent)}%` : "—"}</span>
      </div>
      <div class="system-status-row temp">
        <span class="system-status-icon" aria-hidden="true">${SYSTEM_ICONS.temp}</span>
        <span class="system-status-copy"><span class="system-status-label">CPU 温度</span></span>
        ${sparklineSvg(state.overviewHistory.temp)}
        <span class="system-status-value">${esc(optional(status.cpu_temp, "°C"))}</span>
      </div>
    </div>`;

  const smartItems = [
    { label: "人物相册", value: counts.face_albums, action: "face", cls: "smart-face", cover: coverFor("face", "/assets/covers/smart-face.jpg?v=1") },
    { label: "地点相册", value: counts.place_albums, action: "place", cls: "smart-place", cover: coverFor("place", "/assets/covers/smart-place.jpg?v=1") },
    { label: "场景相册", value: counts.scene_albums, action: "scene", cls: "smart-scene", cover: coverFor("scene", "/assets/covers/smart-scene.jpg?v=1") },
  ];
  $("#overviewSmart").innerHTML = smartItems.map((item) => `
    <button class="smart-album" type="button" data-stat-action="${item.action}" aria-label="${item.label}：${fmtNumber(item.value)} 个相册">
      <span class="smart-thumb ${item.cls}" aria-hidden="true"><img src="${esc(item.cover)}" alt="" loading="lazy"></span>
      <span class="smart-meta"><span class="smart-name">${item.label}</span><span class="smart-count">${fmtNumber(item.value)} 个相册</span></span>
    </button>`).join("");

  const avatarPalettes = [
    ["#5a8cff", "#8ab5ff"],
    ["#8a6de9", "#bca2ff"],
    ["#2db4a2", "#75d9c8"],
    ["#e88e66", "#f4b99c"],
  ];
  const familyCount = $("#overviewFamilyCount");
  if (familyCount) familyCount.textContent = users.length ? String(users.length) : "";
  $("#overviewUsers").innerHTML = users.length ? users.map((user, index) => {
    const nick = user.nick || "家庭成员";
    const initial = Array.from(nick.trim())[0] || "家";
    const palette = avatarPalettes[index % avatarPalettes.length];
    const usage = Number(user.usage_bytes);
    return `<div class="family-item" style="--avatar-a:${palette[0]};--avatar-b:${palette[1]}">
      <span class="family-avatar" aria-hidden="true">${esc(initial)}</span>
      <span class="family-meta"><span class="family-name">${esc(nick)}</span><span class="family-role">${user.is_admin ? "管理员" : "普通成员"}</span></span>
      ${Number.isFinite(usage) && usage > 0 ? `<span class="family-usage">${esc(fmtSize(usage))}</span>` : ""}
    </div>`;
  }).join("") : `<div class="hint">未读取到家庭成员信息。</div>`;

  const slots = Array.isArray(storage.slots) ? storage.slots : [];
  $("#overviewSlots").innerHTML = slots.length ? slots.map((slot) => {
    if (!slot.exists) {
      return `<div class="slot-item"><div class="slot-title"><span class="slot-dot off"></span><span>盘位 ${esc(slot.slot)}</span></div><div class="slot-meta"><span>未安装 / 未识别</span></div></div>`;
    }
    const slotPercent = Number(slot.total_bytes) > 0
      ? clampPercent((Number(slot.used_bytes) / Number(slot.total_bytes)) * 100)
      : 0;
    return `<div class="slot-item">
      <div class="slot-title"><span class="slot-dot"></span><span>盘位 ${esc(slot.slot)}</span><span class="slot-serial">${esc(slot.serial || "—")}</span></div>
      <div class="slot-meta"><span>${esc(fmtSize(slot.used_bytes))} / ${esc(fmtSize(slot.total_bytes))}</span><span>${slotPercent.toFixed(1)}%</span></div>
      <div class="slot-progress" aria-hidden="true"><span style="width:${slotPercent}%"></span></div>
    </div>`;
  }).join("") : `<div class="hint">未读取到盘位信息。</div>`;

  const errors = Array.isArray(data.errors) ? data.errors : [];
  $("#overviewErrors").textContent = errors.length
    ? `部分接口暂不可用：${errors.map((item) => `${item.section}: ${item.error}`).join("；")}`
    : "";
}

async function loadOverview() {
  if (!canBrowse()) {
    renderOverview();
    return;
  }
  if (state.overviewLoading) return;
  state.overviewLoading = true;
  renderOverview();
  try {
    state.overview = await api("/api/overview");
    state.overviewFetchedAt = Date.now();
    pushOverviewHistory(state.overview.status || {});
    if (!state.overviewCoversLoaded && !state.overviewCoversLoading) loadOverviewCovers();
    state.overviewLoading = false;
    renderOverview();
  } catch (error) {
    state.overviewLoading = false;
    renderOverview();
    await handleError(error);
  }
}

async function loadOverviewCovers() {
  if (state.overviewCoversLoading || state.overviewCoversLoaded) return;
  state.overviewCoversLoading = true;
  try {
    const albumData = await api("/api/albums");
    const groups = albumData.groups || [];
    const pick = (key) => {
      const group = groups.find((item) => item.key === key);
      return (group?.albums || []).find((album) => album.thumb_url)?.thumb_url || "";
    };
    const firstPhoto = async (albumId, albumType) => {
      try {
        const data = await api(`/api/album/photos?album_id=${albumId}&album_type=${albumType}&num=1&last_cre_time=0&last_row_id=0`);
        return (data.photos || []).find((photo) => photo.thumb_url)?.thumb_url || "";
      } catch (error) {
        console.warn("overview cover photo unavailable:", error);
        return "";
      }
    };
    const [photo, video, trashData] = await Promise.all([
      firstPhoto(1, 1),
      firstPhoto(2, 2),
      api("/api/photo-trash?offset=0&num=1").catch(() => null),
    ]);
    state.overviewCovers = {
      photo,
      video,
      trash: (trashData?.photos || []).find((photoItem) => photoItem.thumb_url)?.thumb_url || "",
      albums: pick("system") || pick("face") || pick("place") || pick("scene"),
      face: pick("face"),
      place: pick("place"),
      scene: pick("scene"),
    };
    state.overviewCoversLoaded = true;
    if (state.overview) renderOverview();
  } catch (error) {
    console.warn("overview covers unavailable:", error);
  } finally {
    state.overviewCoversLoading = false;
  }
}

function renderAlbumPhotosGrid() {
  const grid = $("#albumPhotosGrid");
  if (state.albumLoading && !state.albumPhotos.length) {
    grid.innerHTML = `<div class="empty-inline" style="grid-column:1/-1">正在加载照片…</div>`;
  } else if (!state.albumPhotos.length) {
    grid.innerHTML = `<div class="empty-inline" style="grid-column:1/-1">这个相册暂时没有照片。</div>`;
  } else {
    grid.innerHTML = state.albumPhotos.map((photo, index) => {
      const cover = photo.thumb_url
        ? `<img src="${esc(photo.thumb_url)}" loading="lazy" alt="">`
        : `<div class="photo-empty">无缩略图</div>`;
      const badge = photo.is_video ? `<span class="photo-badge">视频</span>` : "";
      return `<button class="photo-card" type="button" data-photo-index="${index}" title="${esc(photo.name || "照片")}">${cover}${badge}</button>`;
    }).join("");
  }
  $("#albumPhotosMore").hidden = !state.albumHasMore;
  const more = $("#btnMorePhotos");
  more.disabled = state.albumLoading;
  more.textContent = state.albumLoading ? "加载中…" : "加载更多";
}

function renderAlbums() {
  const connected = canBrowse();
  $("#albumsLoginEmpty").hidden = state.loggedIn;
  $("#albumsDeviceEmpty").hidden = !state.loggedIn || !!state.device;
  $("#albumsContent").hidden = !connected;
  if (!connected) return;

  const inPhotos = state.albumView === "photos" && !!state.albumCurrent;
  $("#albumsListView").hidden = inPhotos;
  $("#albumPhotosView").hidden = !inPhotos;
  if (inPhotos) {
    const album = state.albumCurrent;
    $("#albumPhotosTitle").textContent = album.name || "相册";
    $("#albumPhotosMeta").textContent = `${album.groupTitle ? `${album.groupTitle} · ` : ""}${fmtNumber(album.count)} 项${state.albumLoading ? " · 加载中…" : ""}`;
    renderAlbumPhotosGrid();
    return;
  }

  state.albumFlat = [];
  const sections = [];
  for (const group of state.albumGroups || []) {
    const cards = (group.albums || []).map((album) => {
      const index = state.albumFlat.length;
      state.albumFlat.push({ ...album, groupTitle: group.title });
      const cover = album.thumb_url
        ? `<div class="album-cover"><img src="${esc(album.thumb_url)}" loading="lazy" alt=""></div>`
        : `<div class="album-cover placeholder">${FOLDER_ICON}</div>`;
      return `<button class="album-card" type="button" data-album-index="${index}">
        ${cover}
        <div class="album-meta">
          <div class="album-name">${esc(album.name || "未命名相册")}</div>
          <div class="album-count">${fmtNumber(album.count)} 项${album.hidden ? " · 已隐藏" : ""}</div>
        </div>
      </button>`;
    }).join("");
    if (cards) {
      sections.push(`<section class="album-group" data-group-key="${esc(group.key)}">
        <div class="album-group-title">${esc(group.title || "相册")}<span class="hint">${(group.albums || []).length} 个</span></div>
        <div class="album-grid">${cards}</div>
      </section>`);
    }
  }
  $("#albumGroups").innerHTML = sections.length
    ? sections.join("")
    : `<div class="empty-inline">${state.albumsLoaded ? "没有找到相册。" : "正在读取相册…"}</div>`;
  const counts = state.albumCounts || {};
  $("#albumsSummary").textContent = state.albumsLoaded
    ? `共 ${fmtNumber(counts.all_albums)} 个相册 · ${fmtNumber(counts.photos)} 张照片 · ${fmtNumber(counts.videos)} 个视频`
    : "正在读取相册…";
}

async function loadAlbums() {
  if (!canBrowse()) {
    renderAlbums();
    return;
  }
  state.albumView = "list";
  state.albumCurrent = null;
  state.albumPhotos = [];
  state.albumNext = null;
  state.albumHasMore = false;
  state.albumLoading = false;
  state.albumGroups = [];
  state.albumCounts = {};
  state.albumsLoaded = false;
  state.albumFlat = [];
  renderAlbums();
  try {
    const data = await api("/api/albums");
    state.albumGroups = data.groups || [];
    state.albumCounts = data.counts || {};
    state.albumsLoaded = true;
    renderAlbums();
    applyPendingAlbumJump();
  } catch (error) {
    state.pendingAlbumJump = null;
    renderAlbums();
    await handleError(error);
  }
}

function openAlbum(index) {
  openAlbumObject(state.albumFlat[Number(index)]);
}

function openAlbumObject(album) {
  if (!album) return;
  if (Number(album.type) === 7) {
    // The device's "最近删除" album cannot be read through getAlbumInfo
    // (it returns 30101); photos in the trash come from queryBin instead.
    openPhotoTrash();
    return;
  }
  state.albumCurrent = album;
  state.albumView = "photos";
  state.albumPhotos = [];
  state.albumNext = null;
  state.albumHasMore = false;
  state.albumLoading = false;
  renderAlbums();
  window.scrollTo({ top: 0, behavior: "smooth" });
  loadAlbumPhotos(true);
}

function findAlbumSummary(type, id) {
  for (const group of state.albumGroups || []) {
    const album = (group.albums || []).find((item) => Number(item.type) === Number(type) && Number(item.id) === Number(id));
    if (album) return { ...album, groupTitle: group.title };
  }
  return null;
}

function applyPendingAlbumJump() {
  const jump = state.pendingAlbumJump;
  if (!jump || !state.albumsLoaded || state.albumView !== "list") return;
  state.pendingAlbumJump = null;
  if (jump.kind === "album") {
    const album = findAlbumSummary(jump.type, jump.id);
    if (album) openAlbumObject(album);
    else toast("没有找到对应的相册", "warn");
    return;
  }
  if (jump.kind === "group") {
    const selector = `#albumGroups [data-group-key="${jump.groupKey}"]`;
    const section = document.querySelector(selector);
    if (!section) {
      toast("这个分类下暂时没有相册", "warn");
      return;
    }
    window.requestAnimationFrame(() => {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
      section.classList.add("is-jump-target");
      window.setTimeout(() => section.classList.remove("is-jump-target"), 1800);
    });
  }
}

function handleStatAction(action) {
  if (!canBrowse()) return;
  const counts = state.overview?.albums || {};
  if (action === "photo") {
    openOverviewPhotoGallery();
    return;
  }
  if (action === "video") {
    openOverviewPreviewPhotos(2, 2, "视频", counts.videos);
    return;
  }
  if (action === "albums") {
    openOverviewPreviewAlbums(null, "相册");
    return;
  }
  if (action === "smart") {
    openOverviewPreviewAlbums("smart", "智能相册");
    return;
  }
  if (action === "storage") {
    openOverviewStorageDetails();
    return;
  }
  if (action === "device") {
    openOverviewDeviceDetails();
    return;
  }
  if (action === "family") {
    openOverviewFamilyDetails();
    return;
  }
  if (action === "trash") {
    openPhotoTrash();
    return;
  }
  const groupTargets = {
    face: { key: "face", title: "人物相册" },
    place: { key: "place", title: "地点相册" },
    scene: { key: "scene", title: "场景相册" },
  };
  if (groupTargets[action]) {
    openOverviewPreviewAlbums(groupTargets[action].key, groupTargets[action].title);
  }
}

function closeOverviewPreview() {
  state.overviewPreview = null;
  const modal = $("#overviewPreviewModal");
  if (modal) modal.hidden = true;
}

function renderOverviewPreview() {
  const preview = state.overviewPreview;
  if (!preview) return;
  const modal = $("#overviewPreviewModal");
  if (modal) modal.hidden = false;
  $("#overviewPreviewTitle").textContent = preview.title || "预览";
  $("#btnOverviewPreviewBack").hidden = !preview.back;
  const body = $("#overviewPreviewBody");
  const meta = $("#overviewPreviewMeta");
  const moreWrap = $("#overviewPreviewMore");
  const more = $("#btnOverviewPreviewMore");
  moreWrap.hidden = true;

  if (preview.kind === "details") {
    meta.textContent = preview.meta || "";
    body.innerHTML = `<div class="overview-info-list">${(preview.rows || []).map(([label, value]) => `<div class="overview-info-row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join("")}</div>`;
    return;
  }

  if (preview.kind === "albums") {
    if (preview.loading && !(preview.groups || []).length) {
      meta.textContent = "正在读取相册…";
      body.innerHTML = `<div class="overview-preview-empty">正在读取相册…</div>`;
      return;
    }
    const flat = [];
    const sections = (preview.groups || []).map((group) => {
      const cards = (group.albums || []).map((album) => {
        const index = flat.push({ ...album, groupTitle: group.title }) - 1;
        const cover = album.thumb_url
          ? `<div class="album-cover"><img src="${esc(album.thumb_url)}" loading="lazy" alt=""></div>`
          : `<div class="album-cover placeholder">${FOLDER_ICON}</div>`;
        return `<button class="album-card" type="button" data-preview-album-index="${index}">
          ${cover}
          <div class="album-meta">
            <div class="album-name">${esc(album.name || "未命名相册")}</div>
            <div class="album-count">${fmtNumber(album.count)} 项</div>
          </div>
        </button>`;
      }).join("");
      if (!cards) return "";
      return `<section class="album-group">
        <div class="album-group-title">${esc(group.title || "相册")}<span class="hint">${fmtNumber((group.albums || []).length)} 个相册</span></div>
        <div class="album-grid">${cards}</div>
      </section>`;
    }).join("");
    preview.albumsFlat = flat;
    meta.textContent = `${fmtNumber(flat.length)} 个相册 · 点击相册查看预览`;
    body.innerHTML = sections
      ? `<div class="album-groups">${sections}</div>`
      : `<div class="overview-preview-empty">${esc(preview.error || "这里还没有相册。")}</div>`;
    return;
  }

  const total = preview.total;
  if (preview.loading && !preview.photos.length) {
    meta.textContent = total !== null && total !== undefined ? `共 ${fmtNumber(total)} 项 · 正在读取…` : "正在读取照片…";
    body.innerHTML = `<div class="overview-preview-empty">正在读取…</div>`;
    return;
  }
  meta.textContent = `${total !== null && total !== undefined ? `共 ${fmtNumber(total)} 项` : `已加载 ${fmtNumber(preview.photos.length)} 项`} · 点击可查看大图`;
  if (!preview.photos.length) {
    body.innerHTML = `<div class="overview-preview-empty">${esc(preview.error || "这里还没有可以预览的内容。")}</div>`;
  } else {
    body.innerHTML = `<div class="photo-grid">${preview.photos.map((photo, index) => {
      const cover = photo.thumb_url
        ? `<img src="${esc(photo.thumb_url)}" loading="lazy" alt="">`
        : `<div class="photo-empty">无缩略图</div>`;
      const badge = photo.is_video ? `<span class="photo-badge">视频</span>` : "";
      return `<button class="photo-card" type="button" data-preview-photo-index="${index}" title="${esc(photo.name || "照片")}">${cover}${badge}</button>`;
    }).join("")}</div>`;
  }
  moreWrap.hidden = !preview.hasMore;
  more.disabled = !!preview.loading;
  more.textContent = preview.loading ? "加载中…" : "加载更多";
}

async function openOverviewPhotoGallery(back = null) {
  if (!canBrowse()) return;
  const preview = {
    kind: "photos", title: "照片", total: null,
    albumId: null, albumType: null,
    photos: [], next: null, hasMore: false, loading: true, error: "", back,
  };
  state.overviewPreview = preview;
  const modal = $("#overviewPreviewModal");
  if (modal) modal.hidden = false;
  renderOverviewPreview();
  try {
    const albumData = await api("/api/albums");
    if (state.overviewPreview !== preview) return;
    const systemGroup = (albumData.groups || []).find((group) => group.key === "system");
    let sources = (systemGroup?.albums || [])
      .filter((album) => Number(album.count) > 0)
      .map((album) => ({ id: album.id, type: album.type }));
    if (!sources.length) {
      sources = [{ id: 5, type: 5 }, { id: 3, type: 3 }];
      preview.error = "";
    }
    const pages = await Promise.all(sources.map(async (album) => {
      try {
        return await api(`/api/album/photos?album_id=${album.id}&album_type=${album.type}&num=500&last_cre_time=0&last_row_id=0`);
      } catch (error) {
        console.warn("photo gallery album unavailable:", error);
        return null;
      }
    }));
    if (state.overviewPreview !== preview) return;
    const seen = new Set();
    const photos = [];
    for (const page of pages) {
      for (const photo of (page?.photos || [])) {
        if (!photo || photo.is_video) continue;
        const key = String(photo.id ?? photo.file_id ?? photo.name ?? "");
        if (key) {
          if (seen.has(key)) continue;
          seen.add(key);
        }
        photos.push(photo);
      }
    }
    preview.photos = photos;
    preview.loading = false;
    preview.error = photos.length ? "" : "没有找到可以预览的照片。";
    renderOverviewPreview();
  } catch (error) {
    if (state.overviewPreview !== preview) return;
    preview.loading = false;
    preview.error = error.message || "照片加载失败";
    renderOverviewPreview();
    await handleError(error);
  }
}

async function openOverviewPreviewPhotos(albumId, albumType, title, total, back = null) {
  if (!canBrowse()) return;
  const preview = {
    kind: "photos", title, total, albumId, albumType,
    photos: [], next: null, hasMore: false, loading: false, error: "", back,
  };
  state.overviewPreview = preview;
  const modal = $("#overviewPreviewModal");
  if (modal) modal.hidden = false;
  renderOverviewPreview();
  await loadOverviewPreviewPhotos(preview, true);
}

async function loadOverviewPreviewPhotos(preview, reset = true) {
  if (!preview || preview !== state.overviewPreview || preview.loading) return;
  const previous = preview.next || {};
  preview.loading = true;
  if (reset) {
    preview.photos = [];
    preview.next = null;
    preview.hasMore = false;
    preview.error = "";
  }
  renderOverviewPreview();
  const params = new URLSearchParams({
    album_id: String(preview.albumId),
    album_type: String(preview.albumType),
    num: "60",
    last_cre_time: String(reset ? 0 : (previous.last_cre_time || 0)),
    last_row_id: String(reset ? 0 : (previous.last_row_id || 0)),
  });
  try {
    const data = await api(`/api/album/photos?${params.toString()}`);
    if (state.overviewPreview !== preview) return;
    preview.photos = reset ? (data.photos || []) : preview.photos.concat(data.photos || []);
    preview.next = data.next || null;
    preview.hasMore = (Number(data.count) || 0) >= 60;
    preview.loading = false;
    preview.error = "";
    renderOverviewPreview();
  } catch (error) {
    if (state.overviewPreview !== preview) return;
    preview.loading = false;
    preview.error = error.message || "预览加载失败";
    renderOverviewPreview();
    await handleError(error);
  }
}

async function openOverviewPreviewAlbums(groupKey, title) {
  if (!canBrowse()) return;
  const preview = {
    kind: "albums", title, groupKey,
    groups: [], albumsFlat: [], loading: false, error: "", back: null,
  };
  state.overviewPreview = preview;
  const modal = $("#overviewPreviewModal");
  if (modal) modal.hidden = false;
  renderOverviewPreview();
  await loadOverviewPreviewAlbums(preview);
}

async function loadOverviewPreviewAlbums(preview) {
  if (!preview || preview !== state.overviewPreview || preview.loading) return;
  preview.loading = true;
  preview.error = "";
  renderOverviewPreview();
  try {
    const data = await api("/api/albums");
    if (state.overviewPreview !== preview) return;
    let groups = data.groups || [];
    if (preview.groupKey === "smart") groups = groups.filter((group) => ["face", "place", "scene"].includes(group.key));
    else if (preview.groupKey) groups = groups.filter((group) => group.key === preview.groupKey);
    preview.groups = groups;
    preview.loading = false;
    renderOverviewPreview();
  } catch (error) {
    if (state.overviewPreview !== preview) return;
    preview.loading = false;
    preview.error = error.message || "读取相册失败";
    renderOverviewPreview();
    await handleError(error);
  }
}

function openOverviewPreviewAlbum(album) {
  if (!album) return;
  if (Number(album.type) === 7) {
    closeOverviewPreview();
    openPhotoTrash();
    return;
  }
  const back = state.overviewPreview;
  if (Number(album.type) === 1 && Number(album.id) === 1) {
    openOverviewPhotoGallery(back);
    return;
  }
  openOverviewPreviewPhotos(album.id, album.type, album.name || "相册", album.count, back);
}

function backOverviewPreview() {
  const preview = state.overviewPreview;
  if (!preview?.back) return;
  state.overviewPreview = preview.back;
  renderOverviewPreview();
}

function openOverviewPreviewDetails(title, rows, meta = "") {
  if (!canBrowse()) return;
  state.overviewPreview = { kind: "details", title, rows, meta, back: null };
  const modal = $("#overviewPreviewModal");
  if (modal) modal.hidden = false;
  renderOverviewPreview();
}

function openOverviewStorageDetails() {
  const data = state.overview;
  if (!data) return;
  const storage = data.storage || {};
  const usage = data.account_usage || {};
  const usb = data.usb || {};
  const usedPercent = clampPercent(storage.usage_percent || 0);
  const rows = [
    ["磁盘已用", `${fmtSize(storage.used_bytes)} / ${fmtSize(storage.total_bytes)}`],
    ["磁盘使用率", `${usedPercent.toFixed(1)}%`],
    ["可用空间", fmtSize(storage.free_bytes)],
    ["账号已用容量", `${fmtSize(usage.used_bytes)} / ${fmtSize(usage.total_bytes)}`],
    ["用户文件", fmtSize(usage.user_bytes)],
    ["系统占用", fmtSize(usage.sys_bytes)],
    ["公共空间", fmtSize(usage.public_bytes)],
    ["成员空间", fmtSize(usage.members_bytes)],
  ];
  const slots = Array.isArray(storage.slots) ? storage.slots : [];
  for (const slot of slots) {
    if (!slot.exists) {
      rows.push([`盘位 ${slot.slot}`, "未安装 / 未识别"]);
      continue;
    }
    const slotPercent = Number(slot.total_bytes) > 0
      ? clampPercent((Number(slot.used_bytes) / Number(slot.total_bytes)) * 100)
      : 0;
    rows.push([
      `盘位 ${slot.slot}${slot.serial ? ` · ${slot.serial}` : ""}`,
      `${fmtSize(slot.used_bytes)} / ${fmtSize(slot.total_bytes)} · ${slotPercent.toFixed(1)}%`,
    ]);
  }
  rows.push(["USB 外接存储", usb.connected ? `${fmtNumber(usb.count)} 个设备` : "未连接"]);
  openOverviewPreviewDetails("存储详情", rows, `可用 ${fmtSize(storage.free_bytes)}`);
}

function openOverviewDeviceDetails() {
  const data = state.overview;
  if (!data) return;
  const device = data.device || {};
  const status = data.status || {};
  const usb = data.usb || {};
  const memPercent = overviewMemoryPercent(status);
  const display = (value, suffix = "") => value === null || value === undefined || value === "" ? "—" : `${value}${suffix}`;
  const rows = [
    ["设备名称", device.name || "家庭存储"],
    ["设备状态", data.online === true ? "在线" : data.online === false ? "离线" : "未知"],
    ["设备型号", device.model || "—"],
    ["软件版本", device.software_version || "—"],
    ["序列号", device.serial || "—"],
    ["处理器", `${device.cpu || "—"}${device.cpu_cores ? ` · ${device.cpu_cores} 核` : ""}${device.frequency_mhz ? ` · ${device.frequency_mhz} MHz` : ""}`],
    ["CPU 使用率", display(status.cpu_usage, "%")],
    ["CPU 温度", display(status.cpu_temp, "°C")],
    ["运行内存", `${fmtSize(status.mem_used_bytes)} / ${fmtSize(status.mem_total_bytes)} · ${Number.isFinite(memPercent) ? `${Math.round(memPercent)}%` : "—"}`],
    ["USB 外接存储", usb.connected ? `${fmtNumber(usb.count)} 个设备` : "未连接"],
  ];
  openOverviewPreviewDetails("设备详情", rows, data.online === true ? "设备在线" : "设备离线");
}

function openOverviewFamilyDetails() {
  const data = state.overview;
  if (!data) return;
  const users = Array.isArray(data.users) ? data.users : [];
  const rows = users.map((user) => {
    const role = user.is_admin ? "管理员" : "普通成员";
    const usage = Number(user.usage_bytes);
    return [user.nick || "家庭成员", `${role}${Number.isFinite(usage) && usage > 0 ? ` · ${fmtSize(usage)}` : ""}`];
  });
  if (!rows.length) rows.push(["成员信息", "暂无成员信息"]);
  openOverviewPreviewDetails("家庭成员", rows, users.length ? `共 ${users.length} 位用户（含管理员）` : "暂无成员信息");
}

async function loadAlbumPhotos(reset = true) {
  const album = state.albumCurrent;
  if (!album || !canBrowse() || state.albumLoading) return;
  const previous = state.albumNext || {};
  state.albumLoading = true;
  if (reset) {
    state.albumPhotos = [];
    state.albumNext = null;
    state.albumHasMore = false;
  }
  renderAlbums();
  const params = new URLSearchParams({
    album_id: String(album.id),
    album_type: String(album.type),
    num: "100",
    last_cre_time: String(reset ? 0 : (previous.last_cre_time || 0)),
    last_row_id: String(reset ? 0 : (previous.last_row_id || 0)),
  });
  try {
    const data = await api(`/api/album/photos?${params.toString()}`);
    if (state.albumCurrent !== album || state.albumView !== "photos") {
      state.albumLoading = false;
      return;
    }
    state.albumPhotos = reset ? (data.photos || []) : state.albumPhotos.concat(data.photos || []);
    state.albumNext = data.next || null;
    state.albumHasMore = (Number(data.count) || 0) >= 100;
    state.albumLoading = false;
    renderAlbums();
  } catch (error) {
    state.albumLoading = false;
    renderAlbums();
    await handleError(error);
  }
}

function backToAlbums() {
  state.albumView = "list";
  state.albumCurrent = null;
  state.albumPhotos = [];
  state.albumNext = null;
  state.albumHasMore = false;
  state.albumLoading = false;
  renderAlbums();
}

function openPhoto(index) {
  showPhotoViewer(state.albumPhotos[Number(index)]);
}

function renderPhotoTrash() {
  const grid = $("#photoTrashGrid");
  if (state.photoTrashLoading && !state.photoTrashPhotos.length) {
    grid.innerHTML = `<div class="empty-inline" style="grid-column:1/-1">正在读取最近删除…</div>`;
  } else if (!state.photoTrashPhotos.length) {
    grid.innerHTML = `<div class="empty-inline" style="grid-column:1/-1">最近删除里没有照片。</div>`;
  } else {
    grid.innerHTML = state.photoTrashPhotos.map((photo, index) => {
      const cover = photo.thumb_url
        ? `<img src="${esc(photo.thumb_url)}" loading="lazy" alt="">`
        : `<div class="photo-empty">无缩略图</div>`;
      const badge = photo.is_video ? `<span class="photo-badge">视频</span>` : "";
      return `<button class="photo-card" type="button" data-trash-photo-index="${index}" title="${esc(photo.name || "照片")}">${cover}${badge}</button>`;
    }).join("");
  }
  $("#photoTrashMeta").textContent = state.photoTrashPhotos.length
    ? `已加载 ${fmtNumber(state.photoTrashPhotos.length)} 项`
    : "";
  $("#photoTrashMoreWrap").hidden = !state.photoTrashHasMore;
  const more = $("#btnMorePhotoTrash");
  more.disabled = state.photoTrashLoading;
  more.textContent = state.photoTrashLoading ? "加载中…" : "加载更多";
}

async function loadPhotoTrash(reset = true) {
  if (!canBrowse() || state.photoTrashLoading) return;
  state.photoTrashLoading = true;
  if (reset) {
    state.photoTrashPhotos = [];
    state.photoTrashNextOffset = 0;
    state.photoTrashHasMore = false;
  }
  renderPhotoTrash();
  const offset = reset ? 0 : state.photoTrashNextOffset;
  try {
    const data = await api(`/api/photo-trash?offset=${offset}&num=100`);
    state.photoTrashPhotos = reset ? (data.photos || []) : state.photoTrashPhotos.concat(data.photos || []);
    state.photoTrashNextOffset = data.next_offset || (offset + (data.count || 0));
    state.photoTrashHasMore = !!data.has_more;
    state.photoTrashLoading = false;
    renderPhotoTrash();
  } catch (error) {
    state.photoTrashLoading = false;
    renderPhotoTrash();
    await handleError(error);
  }
}

function openPhotoTrash() {
  if (!canBrowse()) return;
  $("#photoTrashModal").hidden = false;
  state.photoTrashPhotos = [];
  state.photoTrashNextOffset = 0;
  state.photoTrashHasMore = false;
  state.photoTrashLoading = false;
  renderPhotoTrash();
  loadPhotoTrash(true);
}

function closePhotoTrash() {
  $("#photoTrashModal").hidden = true;
}

function showPhotoViewer(photo, options = {}) {
  if (!photo) return;
  state.viewerPhoto = { ...photo, _trash: !!options.trash };
  $("#photoViewerTitle").textContent = photo.name || "照片";
  const image = $("#photoViewerImage");
  const source = photo.view_url || photo.thumb_url || "";
  if (source) {
    image.src = source;
    image.hidden = false;
  } else {
    image.removeAttribute("src");
    image.hidden = true;
  }
  $("#photoViewerVideoNote").hidden = !photo.is_video;
  const download = $("#photoViewerDownload");
  const href = photo.download_url || photo.view_url || "";
  if (href) {
    download.href = href;
    download.hidden = false;
  } else {
    download.hidden = true;
  }
  $("#photoViewerRestore").hidden = !(options.trash && photo.file_id);
  $("#photoViewer").hidden = false;
}

function closePhotoViewer() {
  $("#photoViewer").hidden = true;
  $("#photoViewerImage").removeAttribute("src");
  state.viewerPhoto = null;
}

async function recoverViewerPhoto() {
  const photo = state.viewerPhoto;
  if (!photo || !photo.file_id) return;
  try {
    await api("/api/photo-trash/recover", {
      method: "POST",
      body: JSON.stringify({ file_ids: [photo.file_id] }),
    });
    toast("照片已恢复", "ok");
    closePhotoViewer();
    await loadPhotoTrash(true);
  } catch (error) {
    await handleError(error);
  }
}

function renderRecycle() {
  const list = $("#recycleList");
  const items = Array.isArray(state.recycleItems) ? state.recycleItems : [];
  if (!items.length) {
    list.innerHTML = `<div class="empty-inline">回收站为空。</div>`;
    return;
  }
  list.innerHTML = items.map((item, index) => {
    const type = Number(item.type) === 4 ? "目录" : "文件";
    const meta = `${type} · ${esc(fmtTime(item.mtime))}${item.path ? ` · ${esc(item.path)}` : ""}`;
    return `<div class="recycle-item">
      <div><div class="recycle-name">${esc(item.name || "未命名")}</div><div class="recycle-meta">${meta}</div></div>
      <button class="soft-btn small-btn" type="button" data-recover-index="${index}">恢复</button>
    </div>`;
  }).join("");
}

async function loadRecycle() {
  const list = $("#recycleList");
  list.textContent = "正在加载…";
  try {
    const data = await api(`/api/recycle?category=${encodeURIComponent(state.category)}&limit=200&offset=0`);
    state.recycleItems = data.items || [];
    renderRecycle();
  } catch (error) {
    list.innerHTML = `<div class="empty-inline">加载失败：${esc(error.message || error)}</div>`;
    await handleError(error);
  }
}

function openRecycle() {
  $("#recycleSpaceLabel").textContent = state.category === "public" ? "共享" : "我的文件";
  $("#recycleModal").hidden = false;
  loadRecycle();
}

function closeRecycle() {
  $("#recycleModal").hidden = true;
}

async function recoverRecycleItem(index) {
  const item = state.recycleItems[Number(index)];
  if (!item) return;
  try {
    await api("/api/recycle/recover", {
      method: "POST",
      body: JSON.stringify({
        rid: item.rid,
        name: item.name,
        category: state.category,
        item_type: Number(item.type) || 4,
      }),
    });
    toast("已提交恢复请求", "ok");
    await loadRecycle();
    window.setTimeout(() => loadFiles(true), 1000);
  } catch (error) {
    await handleError(error);
  }
}

async function renameItem(index) {
  const item = state.fileItems[Number(index)];
  if (!item) return;
  const value = window.prompt("重命名为", item.name || "");
  if (value === null) return;
  const newName = value.trim();
  if (!newName || newName === item.name) return;
  if (newName.includes("/") || newName.includes("\\") || newName === "." || newName === "..") {
    toast("文件名不能包含斜杠，也不能是 . 或 ..", "warn");
    return;
  }
  const base = item.is_dir ? item.path.replace(/\/+$/, "") : item.path;
  const slash = base.lastIndexOf("/");
  const parent = base.slice(0, slash + 1);
  const newPath = parent + newName + (item.is_dir ? "/" : "");
  try {
    await api("/api/files/rename", {
      method: "POST",
      body: JSON.stringify({
        old_path: item.path,
        new_path: newPath,
        category: state.category,
        is_dir: !!item.is_dir,
      }),
    });
    toast("已重命名", "ok");
    await loadFiles(true);
  } catch (error) {
    await handleError(error);
  }
}

async function deleteItem(index) {
  const item = state.fileItems[Number(index)];
  if (!item) return;
  if (!window.confirm(`将“${item.name}”移入华为存储回收站？`)) return;
  try {
    await api("/api/files/delete", {
      method: "POST",
      body: JSON.stringify({
        paths: [item.path],
        category: state.category,
      }),
    });
    toast("已提交删除，稍后刷新列表", "ok");
    window.setTimeout(() => loadFiles(true), 1000);
  } catch (error) {
    await handleError(error);
  }
}

function renderAll() {
  renderHeader();
  renderOverview();
  renderAlbums();
  renderAccount();
  renderFiles();
  renderSync();
}

function setTab(tab) {
  const allowed = ["overview", "files", "albums", "sync", "account"];
  state.activeTab = allowed.includes(tab) ? tab : "overview";
  $$(".tab-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === state.activeTab);
  });
  $$(".tab-pane").forEach((pane) => {
    pane.hidden = pane.id !== `tab-${state.activeTab}`;
  });
  if (state.activeTab === "overview") {
    if (canBrowse()) loadOverview();
    else renderOverview();
  } else if (state.activeTab === "files") {
    if (canBrowse()) loadFiles(true);
    else renderFiles();
  } else if (state.activeTab === "albums") {
    if (canBrowse()) loadAlbums();
    else renderAlbums();
  } else if (state.activeTab === "sync") {
    if (canBrowse()) loadJobs();
    else renderSync();
  } else {
    renderAccount();
  }
  updatePageTitle();
}

async function boot() {
  state.sdkPromise = initSdk();
  try {
    await refreshStatus();
  } catch (error) {
    state.loaded = true;
    await handleError(error);
    return;
  }
  renderAll();
  if (!state.loggedIn || !state.device) setTab("account");
  else setTab("overview");
  const requestedTab = new URLSearchParams(window.location.search).get("tab");
  if (["overview", "files", "albums", "sync", "account"].includes(requestedTab)) {
    setTab(requestedTab);
  }
  window.setInterval(() => {
    if (state.activeTab === "sync" && canBrowse()) loadJobs(true);
  }, 2500);
  updateSdkHint();
}

function bindEvents() {
  $$(".tab-btn").forEach((button) => {
    button.addEventListener("click", () => setTab(button.dataset.tab));
  });
  $("#btnAccountHeader").addEventListener("click", () => setTab("account"));
  $("#btnGoLogin").addEventListener("click", () => setTab("account"));
  $("#btnGoDevice").addEventListener("click", () => setTab("account"));
  $("#syncEmptyBtn").addEventListener("click", () => setTab("account"));
  $$("[data-go-account]").forEach((button) => {
    button.addEventListener("click", () => setTab("account"));
  });

  $("#btnRefreshOverview").addEventListener("click", loadOverview);
  $("#overviewContent").addEventListener("click", (event) => {
    const card = event.target.closest("[data-stat-action]");
    if (card) handleStatAction(card.dataset.statAction);
  });
  window.setInterval(() => {
    updateOverviewUpdated();
    if (document.visibilityState === "hidden") return;
    if (state.activeTab === "overview" && state.loggedIn && state.device && !state.overviewLoading) {
      loadOverview();
    }
  }, 30000);
  $("#btnRefreshAlbums").addEventListener("click", loadAlbums);
  $("#btnBackAlbums").addEventListener("click", backToAlbums);
  $("#btnMorePhotos").addEventListener("click", () => loadAlbumPhotos(false));
  $("#albumGroups").addEventListener("click", (event) => {
    const card = event.target.closest("[data-album-index]");
    if (card) openAlbum(card.dataset.albumIndex);
  });
  $("#albumPhotosGrid").addEventListener("click", (event) => {
    const card = event.target.closest("[data-photo-index]");
    if (card) openPhoto(card.dataset.photoIndex);
  });
  $("#btnClosePhotoViewer").addEventListener("click", closePhotoViewer);
  $("#photoViewer").addEventListener("click", (event) => {
    if (event.target.closest("[data-close-photo]")) closePhotoViewer();
  });
  $("#photoViewerRestore").addEventListener("click", recoverViewerPhoto);
  $("#btnClosePhotoTrash").addEventListener("click", closePhotoTrash);
  $("#photoTrashModal").addEventListener("click", (event) => {
    if (event.target.closest("[data-close-photo-trash]")) closePhotoTrash();
  });
  $("#photoTrashGrid").addEventListener("click", (event) => {
    const card = event.target.closest("[data-trash-photo-index]");
    if (!card) return;
    const photo = state.photoTrashPhotos[Number(card.dataset.trashPhotoIndex)];
    if (photo) showPhotoViewer(photo, { trash: true });
  });
  $("#btnMorePhotoTrash").addEventListener("click", () => loadPhotoTrash(false));
  $("#btnCloseOverviewPreview").addEventListener("click", closeOverviewPreview);
  $("#overviewPreviewModal").addEventListener("click", (event) => {
    if (event.target.closest("[data-close-overview-preview]")) closeOverviewPreview();
  });
  $("#btnOverviewPreviewBack").addEventListener("click", backOverviewPreview);
  $("#btnOverviewPreviewMore").addEventListener("click", () => {
    const preview = state.overviewPreview;
    if (preview?.kind === "photos") loadOverviewPreviewPhotos(preview, false);
  });
  $("#overviewPreviewBody").addEventListener("click", (event) => {
    const preview = state.overviewPreview;
    if (!preview) return;
    const photoButton = event.target.closest("[data-preview-photo-index]");
    if (photoButton) {
      const photo = preview.photos[Number(photoButton.dataset.previewPhotoIndex)];
      if (photo) showPhotoViewer(photo);
      return;
    }
    const albumButton = event.target.closest("[data-preview-album-index]");
    if (albumButton) {
      const album = preview.albumsFlat?.[Number(albumButton.dataset.previewAlbumIndex)];
      if (album) openOverviewPreviewAlbum(album);
    }
  });

  $("#btnLogin").addEventListener("click", startLogin);
  $("#btnLogout").addEventListener("click", async () => {
    if (!window.confirm("确定退出当前华为账号？")) return;
    try {
      await api("/api/logout", { method: "POST", body: "{}" });
      stopLoginPolling();
      stopLoginCountdown();
      state.loggedIn = false;
      state.pendingLogin = false;
      state.loginData = null;
      state.loginRefreshing = false;
      state.uid = "";
      state.devices = [];
      state.selectedDeviceId = "";
      state.device = null;
      state.jobs = [];
      state.fileItems = [];
      state.loginMessage = "";
      resetDataViews();
      toast("已退出登录", "ok");
      renderAll();
      setTab("account");
    } catch (error) {
      await handleError(error);
    }
  });
  $("#btnRefreshDevices").addEventListener("click", async () => {
    try {
      await refreshStatus();
      toast("设备列表已刷新", "ok");
    } catch (error) {
      await handleError(error);
    }
  });
  $("#deviceList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-select-device]");
    if (button) selectDevice(button.dataset.selectDevice);
  });

  $("#btnCatUser").addEventListener("click", () => {
    if (state.category === "user") return;
    state.category = "user";
    state.filePath = "/file/";
    state.fileItems = [];
    state.hasMore = false;
    loadFiles(true);
  });
  $("#btnCatPublic").addEventListener("click", () => {
    if (state.category === "public") return;
    state.category = "public";
    state.filePath = "/file/";
    state.fileItems = [];
    state.hasMore = false;
    loadFiles(true);
  });
  $("#btnUp").addEventListener("click", goUp);
  $("#btnRefreshFiles").addEventListener("click", () => loadFiles(true));
  $("#btnMoreFiles").addEventListener("click", () => loadFiles(false));
  $("#btnNewFolder").addEventListener("click", createFolder);
  $("#btnRecycle").addEventListener("click", openRecycle);
  $("#btnCloseRecycle").addEventListener("click", closeRecycle);
  $("#recycleModal").addEventListener("click", (event) => {
    if (event.target.closest("[data-close-recycle]")) closeRecycle();
  });
  $("#recycleList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-recover-index]");
    if (button) recoverRecycleItem(button.dataset.recoverIndex);
  });
  $("#btnUploadClick").addEventListener("click", () => {
    if (!state.uploading) $("#fileInput").click();
  });
  $("#fileInput").addEventListener("change", (event) => {
    const files = Array.from(event.target.files || []);
    uploadFiles(files);
  });
  $("#crumbBar").addEventListener("click", (event) => {
    const button = event.target.closest("[data-crumb]");
    if (!button) return;
    const crumb = state.crumbs[Number(button.dataset.crumb)];
    if (crumb) navigateTo(crumb.path);
  });
  $("#fileRows").addEventListener("click", (event) => {
    const rename = event.target.closest("[data-rename]");
    if (rename) {
      renameItem(Number(rename.dataset.rename));
      return;
    }
    const remove = event.target.closest("[data-delete]");
    if (remove) {
      deleteItem(Number(remove.dataset.delete));
      return;
    }
    const button = event.target.closest("[data-open]");
    if (!button) return;
    const item = state.fileItems[Number(button.dataset.open)];
    if (item) navigateTo(item.path);
  });

  $("#jobDirection").addEventListener("change", updateJobFormLabels);
  $("#btnPickLocal").addEventListener("click", pickLocalDirectory);
  $("#btnAuthorizeLocal").addEventListener("click", authorizeLocalPath);
  $("#btnJobReset").addEventListener("click", resetJobForm);
  $("#jobForm").addEventListener("submit", submitJob);
  $("#jobsList").addEventListener("click", handleJobAction);
  $("#syncFilters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-sync-filter]");
    if (!button) return;
    state.syncFilter = button.dataset.syncFilter || "all";
    renderSync();
  });
  $("#btnNewSync").addEventListener("click", () => {
    resetJobForm();
    openJobEditor();
  });
  $("#btnCloseJobEditor").addEventListener("click", closeJobEditor);
  $("#jobEditorModal").addEventListener("click", (event) => {
    if (event.target.closest("[data-close-job-editor]")) closeJobEditor();
  });
}

bindEvents();
boot().catch((error) => {
  console.error(error);
  toast(`启动失败：${error.message || error}`, "error");
});
