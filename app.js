"use strict";

const VIEW_MODE_STORAGE_KEY = "theBoxOSViewMode";
const VALID_VIEW_MODES = new Set(["auto", "mobile", "tablet", "windows"]);

// Phase 7N.6.1 stability hotfix:
// This state must exist before the first updateDeviceUiClasses() call.
let mobileActiveApp = "dashboard";
let quickCaptureDestination = "task";

function getViewModePreference() {
  const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY) || "auto";
  return VALID_VIEW_MODES.has(saved) ? saved : "auto";
}

function getDetectedDeviceLayout() {
  const userAgent = navigator.userAgent || "";
  const androidDevice = /Android/i.test(userAgent);
  const iosDevice =
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const touchCapable =
    androidDevice ||
    iosDevice ||
    navigator.maxTouchPoints > 0 ||
    "ontouchstart" in window ||
    window.matchMedia("(pointer: coarse)").matches;

  const phone =
    touchCapable &&
    Math.min(window.innerWidth || 0, window.innerHeight || 0) <= 680;

  const safeRenderer =
    androidDevice || (touchCapable && !phone && window.innerWidth > 680);

  const tablet =
    safeRenderer && !phone && window.innerWidth > 680;

  return {
    androidDevice,
    iosDevice,
    touchCapable,
    phone,
    tablet,
    safeRenderer
  };
}

function getEffectiveViewMode() {
  if (document.documentElement.classList.contains("phone-ui")) return "mobile";
  if (document.documentElement.classList.contains("tablet-ui")) return "tablet";
  return "windows";
}

function updateViewModeControls() {
  const selected = getViewModePreference();
  const effective = getEffectiveViewMode();
  const labels = {
    auto: "Auto",
    mobile: "Mobile",
    tablet: "Tablet",
    windows: "Windows"
  };

  const currentLabel = document.getElementById("viewModeCurrentLabel");
  if (currentLabel) {
    currentLabel.textContent =
      selected === "auto"
        ? `Auto · ${labels[effective]}`
        : labels[selected];
  }

  const help = document.getElementById("viewModeHelp");
  if (help) {
    help.textContent = {
      auto: `Auto is currently using ${labels[effective]} view.`,
      mobile: "Mobile view is locked on this device. Recommended for iPhone 13 and other phones.",
      tablet: "Tablet view is locked on this device. Recommended for Honor Pad.",
      windows: "Windows view is locked on this device. Recommended for PC and large desktop screens."
    }[selected];
  }

  document.querySelectorAll("[data-view-mode-option]").forEach((button) => {
    const active = button.dataset.viewModeOption === selected;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function updateDeviceUiClasses() {
  const root = document.documentElement;
  const detected = getDetectedDeviceLayout();
  const selectedMode = getViewModePreference();

  let phoneMode = detected.phone;
  let tabletMode = detected.tablet;
  let safeRendererMode = detected.safeRenderer;

  if (selectedMode === "mobile") {
    phoneMode = true;
    tabletMode = false;
    safeRendererMode = false;
  } else if (selectedMode === "tablet") {
    phoneMode = false;
    tabletMode = true;
    safeRendererMode = true;
  } else if (selectedMode === "windows") {
    phoneMode = false;
    tabletMode = false;
    safeRendererMode = false;
  }

  root.dataset.viewMode = selectedMode;
  root.classList.toggle("touch-ui", detected.touchCapable);
  root.classList.toggle("ios-ui", detected.iosDevice);
  root.classList.toggle("phone-ui", phoneMode);
  root.classList.toggle("safe-render-ui", safeRendererMode);
  root.classList.toggle("tablet-ui", tabletMode);
  root.classList.toggle(
    "performance-ui",
    detected.androidDevice || detected.tablet || detected.safeRenderer
  );
  root.classList.toggle("view-mode-auto", selectedMode === "auto");
  root.classList.toggle("view-mode-mobile", selectedMode === "mobile");
  root.classList.toggle("view-mode-tablet", selectedMode === "tablet");
  root.classList.toggle("view-mode-windows", selectedMode === "windows");

  updateViewModeControls();
  if (typeof updateMobileNavigation === "function") {
    updateMobileNavigation(mobileActiveApp);
  }
}

function setViewModePreference(mode, { notify = true } = {}) {
  const nextMode = VALID_VIEW_MODES.has(mode) ? mode : "auto";
  localStorage.setItem(VIEW_MODE_STORAGE_KEY, nextMode);
  document.documentElement.classList.remove("mobile-input-active");

  updateDeviceUiClasses();
  updateAppViewportHeight();

  if (nextMode === "mobile") {
    document.querySelectorAll(".app-window .window-content").forEach((content) => {
      content.scrollTop = 0;
    });
  }

  document.querySelectorAll(".app-window").forEach((windowElement) => {
    if (!isCompactWindowMode()) {
      applyTabletDefaultWindowLayout(windowElement);
      clampWindowToDesktop(windowElement);
    }
    updateWindowResponsiveState(windowElement);
  });

  updateViewModeControls();
  if (typeof renderDesktopStickyNotes === "function") {
    renderDesktopStickyNotes();
  }
  if (typeof renderMemoryFrameDesktop === "function") {
    renderMemoryFrameDesktop();
  }

  if (notify && typeof showToast === "function") {
    const labels = {
      auto: "Auto display mode",
      mobile: "Mobile view",
      tablet: "Tablet view",
      windows: "Windows view"
    };
    showToast(`${labels[nextMode]} enabled`);
  }
}

updateDeviceUiClasses();

function updateAppViewportHeight() {
  const viewportHeight = Math.round(
    window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight
  );

  if (viewportHeight > 0) {
    document.documentElement.style.setProperty(
      "--box-viewport-height",
      `${viewportHeight}px`
    );
  }
}

updateAppViewportHeight();

function setMobileInputState(active) {
  if (!document.documentElement.classList.contains("phone-ui")) {
    document.documentElement.classList.remove("mobile-input-active");
    return;
  }
  document.documentElement.classList.toggle("mobile-input-active", Boolean(active));
}

document.addEventListener("focusin", (event) => {
  if (!event.target?.matches?.("input, textarea, select, [contenteditable='true']")) return;
  setMobileInputState(true);
});

document.addEventListener("focusout", () => {
  window.setTimeout(() => {
    const active = document.activeElement;
    const editing = active?.matches?.("input, textarea, select, [contenteditable='true']");
    setMobileInputState(Boolean(editing));
  }, 80);
});

const STORAGE = {
  tasks: "theBoxOS4Tasks",
  events: "theBoxOS4Events",
  notes: "theBoxOS4Notes",
  notesPendingSync: "theBoxOSNotesPendingSync",
  notesHydrateBackup: "theBoxOSNotesPreHydrateBackup",
  notesAccountId: "theBoxOSNotesOwnerId",
  finance: "theBoxOS4Finance",
  theme: "theBoxOS4Theme",
  backgroundMode: "theBoxOSBackgroundMode",
  clockFormat: "theBoxOSClockFormat",
  clockShowSeconds: "theBoxOSClockShowSeconds",
  clockShowDate: "theBoxOSClockShowDate",
  memoryFrameConfig: "theBoxOSMemoryFrameConfig",
  memoryFrameGalleryMigration: "theBoxOSMemoryFrameGalleryMigration",
  timerMinutes: "theBoxOS4TimerMinutes",
  focusTotal: "theBoxOS4FocusTotal",
  windowLayouts: "theBoxOSWindowLayouts",
  documentView: "theBoxOSDocumentView",
  lastBackupAt: "theBoxOSLastBackupAt",
  safetyBackup: "theBoxOSSafetyBackup",
  honorPadUiFix: "theBoxOSHonorPadUiFixV3",
  customTemplates: "theBoxOSCustomTemplates",
  reminderSettings: "theBoxOSReminderSettings",
  dismissedReminders: "theBoxOSDismissedReminders",
  lastDailyReminderSummary: "theBoxOSLastDailyReminderSummary",
  lastBrowserReminderSignature: "theBoxOSLastBrowserReminderSignature",
  taskView: "theBoxOSTaskView",
  journal: "theBoxOSJournalEntries",
  journalDraft: "theBoxOSJournalDraft",
  journalPendingSync: "theBoxOSJournalPendingSync",
  ourSpace: "theBoxOSOurSpacePlans",
  ourSpacePendingSync: "theBoxOSOurSpacePendingSync"
};

const DAVAO = {
  latitude: 7.0731,
  longitude: 125.6128
};

const DAILY_QUOTES = [
  "Start where you are. Make the next move count.",
  "Progress grows from the work you repeat.",
  "Clear priorities create calmer days.",
  "Small wins are still wins.",
  "Do the important thing before the urgent noise.",
  "Consistency turns plans into outcomes.",
  "Protect your focus; it shapes your future.",
  "One completed step is better than ten delayed plans.",
  "Make today useful, not perfect.",
  "Momentum begins with one honest action.",
  "Your systems should make hard days easier.",
  "Rest is part of sustainable progress.",
  "Finish what matters, then let the rest wait.",
  "Good work grows from clear attention.",
  "A calm plan can carry a demanding day.",
  "Choose progress over pressure.",
  "Build the day you want, one decision at a time.",
  "Your next action matters more than your last delay.",
  "Keep moving, even when the step is small.",
  "Direction matters more than speed.",
  "Make room for the work that changes things.",
  "Discipline is how goals survive busy days.",
  "Focus on what you can finish today.",
  "Reliable habits create remarkable results.",
  "Today does not need to be perfect to be meaningful.",
  "Plan clearly. Act steadily. Adjust wisely.",
  "Work with purpose, then rest without guilt.",
  "Let your priorities decide where your energy goes.",
  "Progress is easier when the next step is visible.",
  "Use the day; do not let the day use you.",
  "Begin with clarity and end with peace."
];

function getDailyQuote(date = new Date()) {
  const startOfYear = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date - startOfYear) / 86400000);
  return DAILY_QUOTES[dayOfYear % DAILY_QUOTES.length];
}

const WEATHER_CODES = {
  0: ["Clear sky", "☀"],
  1: ["Mainly clear", "🌤"],
  2: ["Partly cloudy", "⛅"],
  3: ["Overcast", "☁"],
  45: ["Fog", "🌫"],
  48: ["Rime fog", "🌫"],
  51: ["Light drizzle", "🌦"],
  53: ["Drizzle", "🌦"],
  55: ["Heavy drizzle", "🌧"],
  61: ["Light rain", "🌦"],
  63: ["Rain", "🌧"],
  65: ["Heavy rain", "🌧"],
  80: ["Rain showers", "🌦"],
  81: ["Rain showers", "🌧"],
  82: ["Heavy showers", "⛈"],
  95: ["Thunderstorm", "⛈"],
  96: ["Thunderstorm with hail", "⛈"],
  99: ["Severe thunderstorm", "⛈"]
};

const $ = (id) => document.getElementById(id);

const initialTaskCloudRecords = loadJSON(STORAGE.tasks, []);
let goals = normalizeGoals(
  initialTaskCloudRecords
    .filter(isGoalCloudRecord)
    .map(extractGoalFromCloudRecord)
);
let routines = normalizeRoutines(
  initialTaskCloudRecords
    .filter(isRoutineCloudRecord)
    .map(extractRoutineFromCloudRecord)
);
let tasks = initialTaskCloudRecords.filter(
  (item) => !isGoalCloudRecord(item) && !isRoutineCloudRecord(item)
);
let events = loadJSON(STORAGE.events, []);
let financeEntries = loadJSON(STORAGE.finance, []);
let customTemplates = loadJSON(STORAGE.customTemplates, []);
let journalEntries = normalizeJournalEntries(loadJSON(STORAGE.journal, []));
let selectedJournalEntryId = null;
let journalSearchTerm = "";
let journalMoodFilter = "all";
let journalFavoritesOnly = false;
let journalDateFrom = "";
let journalDateTo = "";
let journalEditorInitialized = false;
let journalEditorDirty = false;
let journalFocusMode = false;
let journalFocusAutoMaximized = false;

let ourSpacePlans = normalizeOurSpacePlans(loadJSON(STORAGE.ourSpace, []));
let selectedOurSpacePlanId = null;
let ourSpaceSearchTerm = "";
let ourSpaceCategoryFilter = "all";
let ourSpaceStatusFilter = "all";
let ourSpaceFavoritesOnly = false;
let ourSpaceDraftChecklist = [];
let ourSpaceDraftLinks = [];
let ourSpaceDraftAttachments = [];
const ourSpaceAttachmentPreviewCache = new Map();



let activeFilter = "all";
let activeWorkspaceFilter = "all";
let searchTerm = "";
let activeTaskTagFilter = "all";
let activeTaskProjectFilter = "all";
let selectedProjectName = "";
let projectsSearchTerm = "";
let projectsWorkspaceFilter = "all";
let activityTypeFilter = "all";
let activityRangeFilter = "30";
let activitySearchTerm = "";
let commandPaletteActiveIndex = 0;
let commandPaletteItems = [];
let commandPaletteLastQuery = "";
let selectedWorkspaceHub = "personal";
let agendaTypeFilter = "all";
let agendaWorkspaceFilter = "all";
let agendaRangeDays = 14;
let agendaSearchTerm = "";
let selectedGoalId = null;
let goalSearchTerm = "";
let goalWorkspaceFilter = "all";
let goalStatusFilter = "all";
let goalTaskPickerSearch = "";
let goalDraftMilestones = [];
let goalDraftLinkedProjects = [];
let goalDraftLinkedTaskIds = [];
let selectedRoutineId = null;
let routineSearchTerm = "";
let routineWorkspaceFilter = "all";
let routineStateFilter = "all";
let insightsRangeDays = 30;
let insightsWorkspaceFilter = "all";
const SLIM_MODE = true;
const SLIM_DISABLED_APPS = new Set([
  "clinic",
  "templates",
  "pharmacy",
  "sk",
  "finance",
  "goals"
]);
let favoritesFilter = "all";
let favoritesSearchTerm = "";
let taskViewMode = localStorage.getItem(STORAGE.taskView) === "kanban" ? "kanban" : "list";
let shownMonth = new Date().getMonth();
let shownYear = new Date().getFullYear();

let selectedTimerMinutes = Number(localStorage.getItem(STORAGE.timerMinutes) || 25);
let timerSeconds = selectedTimerMinutes * 60;
let timerRunning = false;
let timerInterval = null;

let topWindowZ = 20;
let toastTimer = null;


const DEFAULT_DOCUMENT_FOLDERS = [
  "FDA",
  "PhilHealth",
  "Suppliers",
  "SK",
  "HR",
  "Finance",
  "Legal",
  "Personal"
];

let documents = [];
let documentFolders = [];
let activeDocumentFolder = "all";
let documentSearchTerm = "";
let documentComplianceFilter = "all";
let documentsLoading = false;
let complianceReminderShown = false;
let currentDocumentUserId = null;
let documentViewMode = localStorage.getItem(STORAGE.documentView) === "list" ? "list" : "grid";
let previewDocumentItem = null;
let previewDocumentSignedUrl = "";
let activeDocumentLinkFilter = null;
let versionDocumentItem = null;
let documentVersions = [];
let documentVersionsLoading = false;
let pendingBackupImport = null;
let backupBusy = false;

const SMART_TEXT_DB_NAME = "the-box-smart-document-tools";
const SMART_TEXT_DB_VERSION = 1;
const SMART_TEXT_STORE = "extracted_text";
const SMART_TEXT_MAX_CHARACTERS = 1500000;
const SMART_PDF_MAX_PAGES = 500;
const PDFJS_MODULE_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.1.200/legacy/build/pdf.min.mjs";
const PDFJS_WORKER_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.1.200/legacy/build/pdf.worker.min.mjs";
const PDFJS_CMAP_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.1.200/cmaps/";
const PDFJS_STANDARD_FONT_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.1.200/standard_fonts/";

let smartDocumentItem = null;
let smartDocumentRecord = null;
let smartDocumentSearchMatches = [];
let smartDocumentSearchIndex = -1;
let smartDocumentExtractionBusy = false;
let smartPdfModulePromise = null;
let smartTextDatabasePromise = null;


const BUILT_IN_TEMPLATES = [];

let selectedTemplateId = "";
let templateSearchTerm = "";
let templateCategoryFilter = "all";
let generatedComplianceReport = null;
let templatesCloudLoading = false;


const DEFAULT_REMINDER_SETTINGS = {
  dailySummary: true,
  browserNotifications: false,
  taskLeadDays: 3,
  eventLeadDays: 3
};

let reminderSettings = {
  ...DEFAULT_REMINDER_SETTINGS,
  ...loadJSON(STORAGE.reminderSettings, {})
};
let currentReminderItems = [];
let reminderCheckTimer = null;

let noteItems = [];
let noteFolders = [];
let notesPurgedItems = [];
let notesLibraryView = "all";
let selectedNotesFolderId = "";
let selectedNoteId = null;
let notesSearchTerm = "";
let noteSaveTimer = null;



function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.error(`Could not read ${key}:`, error);
    return fallback;
  }
}



function createJournalEntryId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function normalizeJournalDate(value) {
  const text = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : new Date().toISOString().slice(0, 10);
}

function normalizeJournalTime(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : "";
}

function normalizeJournalTags(value) {
  const raw = Array.isArray(value) ? value : String(value || "").split(",");
  const seen = new Set();
  return raw
    .map((item) => String(item || "").trim().replace(/\s+/g, " ").slice(0, 40))
    .filter((item) => {
      if (!item) return false;
      const key = item.toLocaleLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 20);
}

function normalizeJournalEntry(entry = {}) {
  const now = new Date().toISOString();
  return {
    id: String(entry.id || createJournalEntryId()),
    entry_date: normalizeJournalDate(entry.entry_date || entry.entryDate),
    entry_time: normalizeJournalTime(entry.entry_time || entry.entryTime),
    title: String(entry.title || "").trim().slice(0, 180),
    content: String(entry.content || "").slice(0, 100000),
    mood: ["Great", "Good", "Okay", "Low", "Stressed"].includes(entry.mood) ? entry.mood : "",
    tags: normalizeJournalTags(entry.tags),
    favorite: Boolean(entry.favorite),
    created_at: entry.created_at || entry.createdAt || now,
    updated_at: entry.updated_at || entry.updatedAt || entry.created_at || entry.createdAt || now
  };
}

function normalizeJournalEntries(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map(normalizeJournalEntry)
    .filter((entry) => {
      if (!entry.id || seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    })
    .slice(0, 5000);
}

function persistJournalEntries({ pendingCloudSync = false } = {}) {
  journalEntries = normalizeJournalEntries(journalEntries);
  localStorage.setItem(STORAGE.journal, JSON.stringify(journalEntries));
  if (pendingCloudSync) localStorage.setItem(STORAGE.journalPendingSync, "1");
}


function createOurSpaceId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `our-space-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeOurSpaceChecklist(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({
      id: String(item?.id || createOurSpaceId()),
      text: String(item?.text || item || "").trim().slice(0, 240),
      completed: Boolean(item?.completed)
    }))
    .filter((item) => item.text)
    .slice(0, 80);
}

function normalizeOurSpaceLinks(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return { id: createOurSpaceId(), label: "", url: item.trim() };
      return {
        id: String(item?.id || createOurSpaceId()),
        label: String(item?.label || "").trim().slice(0, 120),
        url: String(item?.url || "").trim().slice(0, 2000)
      };
    })
    .filter((item) => item.url)
    .slice(0, 30);
}

function normalizeOurSpaceAttachments(value) {
  if (!Array.isArray(value)) return [];
  const map = new Map();
  value.forEach((item) => {
    const documentId = String(item?.documentId || item?.document_id || item?.id || "");
    if (!documentId || map.has(documentId)) return;
    map.set(documentId, {
      documentId,
      name: String(item?.name || "Attached file").trim().slice(0, 240),
      folder: String(item?.folder || "Documents").trim().slice(0, 100),
      mimeType: String(item?.mimeType || item?.mime_type || "").slice(0, 160),
      sizeBytes: Math.max(0, Number(item?.sizeBytes ?? item?.size_bytes) || 0),
      storagePath: String(item?.storagePath || item?.storage_path || "").slice(0, 600)
    });
  });
  return Array.from(map.values()).slice(0, 30);
}

function normalizeOurSpacePlan(plan = {}) {
  const now = new Date().toISOString();
  const categories = [
    "Date", "Travel", "Food / Café", "Movie / Series", "Activity",
    "Gift idea", "Future purchase", "Milestone", "Bucket list", "Other"
  ];
  const statuses = ["idea", "planning", "scheduled", "done", "someday"];
  const priorities = ["low", "medium", "high"];
  const estimatedBudget = Number(plan.estimated_budget ?? plan.estimatedBudget);
  const actualBudget = Number(plan.actual_budget ?? plan.actualBudget);
  const rating = Number(plan.rating);

  return {
    id: String(plan.id || createOurSpaceId()),
    title: String(plan.title || "").trim().slice(0, 180),
    category: categories.includes(plan.category) ? plan.category : "Other",
    status: statuses.includes(plan.status) ? plan.status : "idea",
    target_date: /^\d{4}-\d{2}-\d{2}$/.test(plan.target_date || plan.targetDate || "")
      ? String(plan.target_date || plan.targetDate).slice(0, 10)
      : "",
    place: String(plan.place || "").trim().slice(0, 180),
    estimated_budget: Number.isFinite(estimatedBudget) && estimatedBudget >= 0 ? estimatedBudget : null,
    notes: String(plan.notes || "").slice(0, 20000),
    checklist: normalizeOurSpaceChecklist(plan.checklist),
    links: normalizeOurSpaceLinks(plan.links),
    attachments: normalizeOurSpaceAttachments(plan.attachments),
    favorite: Boolean(plan.favorite),
    priority: priorities.includes(plan.priority) ? plan.priority : "medium",
    actual_date: /^\d{4}-\d{2}-\d{2}$/.test(plan.actual_date || plan.actualDate || "")
      ? String(plan.actual_date || plan.actualDate).slice(0, 10)
      : "",
    favorite_memory: String(plan.favorite_memory || plan.favoriteMemory || "").slice(0, 12000),
    actual_budget: Number.isFinite(actualBudget) && actualBudget >= 0 ? actualBudget : null,
    rating: rating >= 1 && rating <= 5 ? Math.round(rating) : null,
    created_at: plan.created_at || plan.createdAt || now,
    updated_at: plan.updated_at || plan.updatedAt || plan.created_at || plan.createdAt || now
  };
}

function normalizeOurSpacePlans(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map(normalizeOurSpacePlan)
    .filter((plan) => {
      if (!plan.id || seen.has(plan.id)) return false;
      seen.add(plan.id);
      return true;
    })
    .slice(0, 3000);
}

function persistOurSpacePlans({ pendingCloudSync = false } = {}) {
  ourSpacePlans = normalizeOurSpacePlans(ourSpacePlans);
  localStorage.setItem(STORAGE.ourSpace, JSON.stringify(ourSpacePlans));
  if (pendingCloudSync) localStorage.setItem(STORAGE.ourSpacePendingSync, "1");
}

function createLocalTemplateId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `template-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeCustomTemplate(template = {}) {
  const createdAt = template.createdAt || template.created_at || new Date().toISOString();
  return {
    id: String(template.id || createLocalTemplateId()),
    title: String(template.title || "Untitled template").trim().slice(0, 120),
    category: String(template.category || "General").trim().slice(0, 50) || "General",
    content: String(template.content || "").slice(0, 250000),
    createdAt,
    updatedAt: template.updatedAt || template.updated_at || createdAt
  };
}

function normalizeCustomTemplates(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map(normalizeCustomTemplate)
    .filter((template) => {
      if (!template.id || seen.has(template.id)) return false;
      seen.add(template.id);
      return true;
    })
    .slice(0, 500);
}

function saveJSON(key, value) {
  const storedValue =
    key === STORAGE.tasks
      ? getTaskGoalCloudRecords(value, goals)
      : value;

  if (key === STORAGE.tasks) {
    const previous = JSON.parse(localStorage.getItem(key) || "[]");
    window.BoxCloud?.recordTaskChanges(previous, storedValue);
  }
  localStorage.setItem(key, JSON.stringify(storedValue));

  if (window.BoxCloud?.isReady()) {
    const cloudCollections = {
      [STORAGE.events]: "events",
      [STORAGE.finance]: "finance_entries"
    };

    const table = cloudCollections[key];
    if (table) {
      window.BoxCloud.queueCollectionSync(table, storedValue);
    }
  }
}


function createNoteItemId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `note-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeStickyLayoutEntry(layout = {}) {
  const finiteOrNull = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };

  return {
    x: finiteOrNull(layout.x),
    y: finiteOrNull(layout.y),
    width: finiteOrNull(layout.width),
    height: finiteOrNull(layout.height),
    locked: Boolean(layout.locked),
    z: Math.max(1, Math.min(999, Number(layout.z) || 1))
  };
}

function normalizeStickyLayouts(value = {}) {
  const source = value && typeof value === "object" ? value : {};
  const layouts = {};
  ["windows", "tablet", "mobile"].forEach((mode) => {
    if (source[mode] && typeof source[mode] === "object") {
      layouts[mode] = normalizeStickyLayoutEntry(source[mode]);
    }
  });
  return layouts;
}


function normalizeNoteAttachments(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.filter((item) => item && typeof item === "object")
    .map((item) => ({
      id: String(item.id || "").slice(0, 100),
      name: String(item.name || "Attachment").slice(0, 250),
      mimeType: String(item.mimeType || item.mime_type || "").slice(0, 120),
      size: Math.max(0, Number(item.size || item.size_bytes) || 0)
    }))
    .filter((item) => {
      if (!item.id || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    }).slice(0, 30);
}

function normalizeNoteFolders(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.filter((item) => item && typeof item === "object")
    .map((item) => ({
      id: String(item.id || "").slice(0, 100),
      name: String(item.name || "").trim().slice(0, 60),
      updatedAt: item.updatedAt || new Date().toISOString(),
      deletedAt: item.deletedAt || null
    }))
    .filter((item) => {
      if (!item.id || !item.name || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    }).slice(0, 100);
}

function decodeNotesFolders(raw) {
  try {
    const value = JSON.parse(String(raw || ""));
    return normalizeNoteFolders(value?.folders);
  } catch (_) {
    return [];
  }
}

function getActiveNoteItems() {
  return noteItems.filter((note) => !note.deletedAt && !note.archivedAt);
}

function getActiveNoteFolders() {
  return noteFolders.filter((folder) => !folder.deletedAt)
    .sort((a, b) => a.name.localeCompare(b.name));
}


function normalizeNotesPurged(value) {
  if (!Array.isArray(value)) return [];
  const entries = new Map();
  value.forEach((item) => {
    const id = String(item?.id || "").slice(0, 100);
    const deletedAt = String(item?.deletedAt || "");
    if (!id || !deletedAt) return;
    if (!entries.has(id) || entries.get(id).deletedAt < deletedAt) {
      entries.set(id, { id, deletedAt });
    }
  });
  return Array.from(entries.values()).slice(-2000);
}

function decodeNotesPurged(raw) {
  try {
    return normalizeNotesPurged(JSON.parse(String(raw || ""))?.purged);
  } catch (_) {
    return [];
  }
}

// Merge only when a local pending sync belongs to this signed-in account.
// Resolve each note/folder by updated timestamp. Tombstones prevent deleted
// records from returning after an offline edit from another device.
function mergePendingNotesPayload(localRaw, remoteRaw) {
  const tombstones = normalizeNotesPurged([
    ...decodeNotesPurged(localRaw), ...decodeNotesPurged(remoteRaw)
  ]);
  const removed = new Map(tombstones.map((item) => [item.id, item.deletedAt]));
  const byId = new Map();
  [...decodeNotesPayload(remoteRaw), ...decodeNotesPayload(localRaw)].forEach((note) => {
    const old = byId.get(note.id);
    if (!old || String(note.updatedAt) >= String(old.updatedAt)) byId.set(note.id, note);
  });
  const mergedItems = normalizeNoteItems(Array.from(byId.values())
    .filter((note) => !removed.has(note.id)));
  const folders = new Map();
  [...decodeNotesFolders(remoteRaw), ...decodeNotesFolders(localRaw)].forEach((folder) => {
    const old = folders.get(folder.id);
    if (!old || String(folder.updatedAt) >= String(old.updatedAt)) folders.set(folder.id, folder);
  });
  return JSON.stringify({
    format: "the-box-notes-v2", version: 3,
    folders: normalizeNoteFolders(Array.from(folders.values())),
    purged: tombstones,
    items: mergedItems
  });
}

function normalizeNoteItem(note = {}) {
  const now = new Date().toISOString();
  return {
    id: String(note.id || createNoteItemId()),
    title: String(note.title || "").trim().slice(0, 180),
    content: String(note.content || "").slice(0, 250000),
    sticky: Boolean(note.sticky),
    pinned: Boolean(note.pinned),
    folderId: String(note.folderId || "").slice(0, 100),
    archivedAt: note.archivedAt || null,
    deletedAt: note.deletedAt || null,
    attachments: normalizeNoteAttachments(note.attachments),
    stickyLayouts: normalizeStickyLayouts(note.stickyLayouts),
    createdAt: note.createdAt || note.created_at || now,
    updatedAt: note.updatedAt || note.updated_at || note.createdAt || note.created_at || now
  };
}

function normalizeNoteItems(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map(normalizeNoteItem)
    .filter((note) => {
      if (!note.id || seen.has(note.id)) return false;
      seen.add(note.id);
      return true;
    })
    .slice(0, 2000);
}

function decodeNotesPayload(rawValue) {
  const raw = String(rawValue || "");
  if (!raw.trim()) return [];

  try {
    const parsed = JSON.parse(raw);
    if (parsed?.format === "the-box-notes-v2" && Array.isArray(parsed.items)) {
      return normalizeNoteItems(parsed.items);
    }
  } catch (error) {
    // The old Notes app stored one plain-text note. Migrate it below.
  }

  const now = new Date().toISOString();
  return [
    normalizeNoteItem({
      id: createNoteItemId(),
      title: "Quick Note",
      content: raw,
      sticky: false,
      createdAt: now,
      updatedAt: now
    })
  ];
}

function serializeNotesPayload(items = noteItems) {
  return JSON.stringify({
    format: "the-box-notes-v2",
    version: 3,
    folders: normalizeNoteFolders(noteFolders),
    purged: normalizeNotesPurged(notesPurgedItems),
    items: normalizeNoteItems(items)
  });
}

function persistNoteItems({ sync = true } = {}) {
  noteItems = normalizeNoteItems(noteItems);
  noteFolders = normalizeNoteFolders(noteFolders);
  notesPurgedItems = normalizeNotesPurged(notesPurgedItems);
  const payload = serializeNotesPayload(noteItems);
  localStorage.setItem(STORAGE.notes, payload);

  if (sync) {
    try { localStorage.setItem(STORAGE.notesPendingSync, "1"); } catch (_) {}
    if (window.BoxCloud?.isReady()) window.BoxCloud.queueNoteSync(payload);
  }
}

function getSortedNoteItems(items = noteItems) {
  return [...items].sort((a, b) => {
    if (a.sticky !== b.sticky) return a.sticky ? -1 : 1;
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
}

function initializeNoteItems(rawValue = localStorage.getItem(STORAGE.notes) || "") {
  noteItems = decodeNotesPayload(rawValue);
  noteFolders = decodeNotesFolders(rawValue);
  notesPurgedItems = decodeNotesPurged(rawValue);
  persistNoteItems({ sync: false });
  if (selectedNoteId && !getActiveNoteItems().some((note) => note.id === selectedNoteId)) {
    selectedNoteId = null;
  }
  if (!selectedNoteId) selectedNoteId = getSortedNoteItems(getActiveNoteItems())[0]?.id || null;
}

function getSelectedNoteItem() {
  return noteItems.find((note) => note.id === selectedNoteId) || null;
}

function getFilteredNoteItems() {
  const query = notesSearchTerm.toLocaleLowerCase();
  return getSortedNoteItems(noteItems.filter((note) => {
    if (notesLibraryView === "trash") {
      if (!note.deletedAt) return false;
    } else if (notesLibraryView === "archive") {
      if (!note.archivedAt || note.deletedAt) return false;
    } else if (note.archivedAt || note.deletedAt) return false;
    if (notesLibraryView === "pinned" && !note.pinned) return false;
    if (selectedNotesFolderId && note.folderId !== selectedNotesFolderId) return false;
    if (!query) return true;
    return [note.title, note.content].join(" ").toLocaleLowerCase().includes(query);
  }));
}

function getNotePreview(note, limit = 120) {
  const text = String(note?.content || "").replace(/\s+/g, " ").trim();
  if (!text) return "Empty note";
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function formatNoteUpdatedAt(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `Updated ${date.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric"
  })}`;
}

// Phase 7O.17.3 — Notes list collapse is a display-only, per-device preference.
const NOTES_LIST_COLLAPSED_KEY = "the-box-notes-list-collapsed";

function setNotesListCollapsed(collapsed, { persist = true } = {}) {
  const workspace = document.querySelector('.app-window[data-app-window="notes"] .notes-workspace');
  const sidebar = $("notesSidebar");
  const collapseButton = $("notesSidebarToggle");
  const restoreButton = $("notesSidebarRestore");
  if (!workspace || !sidebar || !collapseButton || !restoreButton) return;

  const isCollapsed = Boolean(collapsed);
  workspace.classList.toggle("notes-sidebar-collapsed", isCollapsed);
  sidebar.hidden = isCollapsed;
  collapseButton.setAttribute("aria-expanded", String(!isCollapsed));
  restoreButton.hidden = !isCollapsed;
  restoreButton.setAttribute("aria-expanded", String(!isCollapsed));

  if (persist) {
    try {
      localStorage.setItem(NOTES_LIST_COLLAPSED_KEY, String(isCollapsed));
    } catch (_) {
      // Storage-disabled browsers can still use the toggle until refresh.
    }
  }
}

function initializeNotesListCollapse() {
  let collapsed = false;
  try {
    collapsed = localStorage.getItem(NOTES_LIST_COLLAPSED_KEY) === "true";
  } catch (_) {
    // The notes sidebar stays expanded if storage is unavailable.
  }
  setNotesListCollapsed(collapsed, { persist: false });
}


function renderNotesProLibraryControls() {
  const view = $("notesLibraryView");
  const folder = $("notesFolderFilter");
  if (!view || !folder) return;
  view.value = notesLibraryView;
  const active = getActiveNoteFolders();
  folder.innerHTML = '<option value="">All folders</option>' +
    active.map((item) => '<option value="' + escapeHtml(item.id) + '">' +
      escapeHtml(item.name) + "</option>").join("");
  if (!active.some((item) => item.id === selectedNotesFolderId)) selectedNotesFolderId = "";
  folder.value = selectedNotesFolderId;
  $("notesRenameFolderButton").disabled = !selectedNotesFolderId;
  $("notesRemoveFolderButton").disabled = !selectedNotesFolderId;
}

function renderNotesProEditorControls(note) {
  const assign = $("noteFolderAssign");
  const pin = $("notePinButton");
  const archive = $("noteArchiveButton");
  const restore = $("noteRestoreButton");
  const del = $("deleteNoteButton");
  if (!assign || !pin || !archive || !restore || !del) return;
  assign.innerHTML = '<option value="">Unfiled</option>' +
    getActiveNoteFolders().map((folder) =>
      '<option value="' + escapeHtml(folder.id) + '">' +
      escapeHtml(folder.name) + "</option>").join("");
  assign.value = note?.folderId || "";
  const locked = !note || Boolean(note.deletedAt || note.archivedAt) ||
    isStickyNoteLockedForCurrentMode(note);
  assign.disabled = locked;
  pin.disabled = locked;
  pin.textContent = note?.pinned ? "★ Unpin" : "☆ Pin";
  archive.disabled = !note || Boolean(note.deletedAt) || isStickyNoteLockedForCurrentMode(note);
  archive.textContent = note?.archivedAt ? "Restore from archive" : "Archive";
  restore.hidden = !note?.deletedAt;
  restore.disabled = !note?.deletedAt || isStickyNoteLockedForCurrentMode(note);
  del.textContent = note?.deletedAt ? "Delete permanently" : "Move to Trash";
  del.disabled = !note || isStickyNoteLockedForCurrentMode(note);
}

function renderNotesInlineChecklist() {
  const region = $("notesInlineChecklist");
  if (!region) return;
  const note = getSelectedNoteItem();
  if (!note || notePreviewActive || note.deletedAt || note.archivedAt) {
    region.hidden = true;
    region.replaceChildren();
    return;
  }
  const matches = [];
  String($("noteContent").value).split(/\r?\n/).forEach((line, index) => {
    const check = line.match(/^(\s*[-*+]\s+\[)([xX ])(\]\s*)(.*)$/);
    if (check) matches.push({ line: index, checked: check[2].toLowerCase() === "x", text: check[4] });
  });
  region.hidden = !matches.length;
  region.replaceChildren();
  if (!matches.length) return;
  const heading = document.createElement("small");
  heading.textContent = "CHECKLIST · Tick or edit items while writing";
  region.appendChild(heading);
  matches.forEach((item) => {
    const row = document.createElement("div");
    row.className = "notes-pro-check-row";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = item.checked;
    cb.setAttribute("aria-label", "Complete checklist item");
    cb.addEventListener("change", () => updateNotesInlineItem(item.line, { checked: cb.checked }));
    const field = document.createElement("input");
    field.type = "text";
    field.maxLength = 1500;
    field.value = item.text;
    field.setAttribute("aria-label", "Checklist item text");
    field.addEventListener("change", () => updateNotesInlineItem(item.line, { text: field.value }));
    row.append(cb, field);
    region.appendChild(row);
  });
}

function updateNotesInlineItem(lineIndex, changes) {
  const note = getSelectedNoteItem();
  if (!note || note.deletedAt || note.archivedAt || isStickyNoteLockedForCurrentMode(note)) return;
  const lines = $("noteContent").value.split(/\r?\n/);
  const match = lines[lineIndex]?.match(/^(\s*[-*+]\s+\[)([xX ])(\]\s*)(.*)$/);
  if (!match) return;
  const checked = changes.checked === undefined ? match[2] : (changes.checked ? "x" : " ");
  const text = changes.text === undefined ? match[4] : String(changes.text).replace(/[\r\n]/g, " ");
  lines[lineIndex] = match[1] + checked + match[3] + text;
  $("noteContent").value = lines.join("\n");
  updateSelectedNoteFromEditor();
  renderNotesInlineChecklist();
}

function createNotesFolder() {
  const name = window.prompt("New Notes folder name (up to 60 characters):");
  if (name === null) return;
  const clean = name.trim().slice(0, 60);
  if (!clean) return;
  if (getActiveNoteFolders().some((folder) => folder.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) {
    showToast("This folder already exists");
    return;
  }
  const id = createNoteItemId();
  noteFolders.push({ id, name: clean, updatedAt: new Date().toISOString(), deletedAt: null });
  selectedNotesFolderId = id;
  notesLibraryView = "all";
  persistNoteItems();
  renderNotesCenter();
}

function renameNotesFolder() {
  const item = getActiveNoteFolders().find((folder) => folder.id === selectedNotesFolderId);
  if (!item) return;
  const name = window.prompt("Rename Notes folder:", item.name);
  if (name === null) return;
  const clean = name.trim().slice(0, 60);
  if (!clean) return;
  if (getActiveNoteFolders().some((folder) => folder.id !== item.id &&
      folder.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) {
    showToast("This folder already exists");
    return;
  }
  item.name = clean;
  item.updatedAt = new Date().toISOString();
  persistNoteItems();
  renderNotesCenter();
}

function removeNotesFolder() {
  const item = getActiveNoteFolders().find((folder) => folder.id === selectedNotesFolderId);
  if (!item || !window.confirm('Remove folder "' + item.name + '"? Notes will become unfiled.')) return;
  item.deletedAt = new Date().toISOString();
  item.updatedAt = item.deletedAt;
  noteItems.forEach((note) => {
    if (note.folderId === item.id) {
      note.folderId = "";
      note.updatedAt = item.updatedAt;
    }
  });
  selectedNotesFolderId = "";
  persistNoteItems();
  renderNotesCenter();
}

function restoreNoteFromTrash() {
  const note = getSelectedNoteItem();
  if (!note || !note.deletedAt || isStickyNoteLockedForCurrentMode(note)) return;
  note.deletedAt = null;
  note.updatedAt = new Date().toISOString();
  selectedNoteId = null;
  persistNoteItems();
  renderNotesCenter();
  showToast("Note restored from Trash");
}

function changeSelectedNoteFolder(id) {
  const note = getSelectedNoteItem();
  if (!note || note.archivedAt || note.deletedAt || isStickyNoteLockedForCurrentMode(note)) return;
  if (id && !getActiveNoteFolders().some((folder) => folder.id === id)) return;
  note.folderId = id || "";
  note.updatedAt = new Date().toISOString();
  persistNoteItems();
  renderNotesCenter();
}

function toggleNotePin() {
  const note = getSelectedNoteItem();
  if (!note || note.archivedAt || note.deletedAt || isStickyNoteLockedForCurrentMode(note)) return;
  note.pinned = !note.pinned;
  note.updatedAt = new Date().toISOString();
  persistNoteItems();
  renderNotesCenter();
}

function toggleNoteArchive() {
  const note = getSelectedNoteItem();
  if (!note || note.deletedAt || isStickyNoteLockedForCurrentMode(note)) return;
  note.archivedAt = note.archivedAt ? null : new Date().toISOString();
  note.updatedAt = new Date().toISOString();
  selectedNoteId = null;
  persistNoteItems();
  renderNotesCenter();
  showToast(note.archivedAt ? "Note archived" : "Note restored");
}


// Phase 7O.18.3 — Attachments reuse the existing private Supabase Documents Vault.
let notesVaultCatalog = [];
let notesVaultCatalogAt = 0;
let notesVaultCatalogOwner = "";
let notesVaultLoading = false;

function canEditNotesAttachment(note) {
  return Boolean(note && !note.deletedAt && !note.archivedAt &&
    !isStickyNoteLockedForCurrentMode(note) && window.BoxCloud?.isReady());
}

function setNotesAttachmentStatus(message) {
  const el = $("notesAttachmentsStatus");
  if (el) el.textContent = String(message || "");
}

function renderNotesAttachmentPicker() {
  const select = $("notesVaultFilePicker");
  if (!select) return;
  const selected = select.value;
  select.replaceChildren(new Option("Select a document", ""));
  notesVaultCatalog.filter((doc) => !doc.deleted_at).slice(0, 500).forEach((doc) => {
    select.add(new Option(String(doc.name || "Untitled document"), String(doc.id)));
  });
  if (notesVaultCatalog.some((doc) => String(doc.id) === selected)) select.value = selected;
}

async function loadNotesVaultCatalog({ force = false } = {}) {
  if (!window.BoxCloud?.isReady()) {
    notesVaultCatalog = [];
    notesVaultCatalogAt = 0;
    renderNotesAttachmentPicker();
    setNotesAttachmentStatus("Sign in to use your private Documents Vault.");
    return;
  }
  if (notesVaultLoading || (!force && notesVaultCatalogAt && Date.now() - notesVaultCatalogAt < 120000)) return;
  notesVaultLoading = true;
  const requestOwner = notesVaultCatalogOwner;
  setNotesAttachmentStatus("Loading your private Vault…");
  try {
    const result = await window.BoxCloud.listDocuments();
    if (requestOwner !== notesVaultCatalogOwner) return;
    if (result.error) {
      setNotesAttachmentStatus(result.error.message || "Could not load Vault.");
      return;
    }
    notesVaultCatalog = Array.isArray(result.data) ? result.data.filter((doc) => !doc.deleted_at) : [];
    notesVaultCatalogAt = Date.now();
    renderNotesAttachmentPicker();
    renderNotesProAttachments();
    setNotesAttachmentStatus("Vault ready · linked files stay private");
  } finally {
    notesVaultLoading = false;
  }
}

async function openNotesVaultAttachment(id) {
  if (!window.BoxCloud?.isReady()) {
    showToast("Sign in to open Vault attachments");
    return;
  }
  await loadNotesVaultCatalog();
  const documentItem = notesVaultCatalog.find((doc) => String(doc.id) === String(id));
  if (!documentItem || documentItem.deleted_at) {
    showToast("This Vault document is unavailable");
    return;
  }
  const result = await window.BoxCloud.createDocumentUrl(documentItem.storage_path, 300);
  const url = result.data?.signedUrl || result.data?.signedURL;
  if (!url || result.error) {
    showToast(result.error?.message || "Unable to open attachment");
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

function renderNotesProAttachments() {
  const panel = $("notesAttachmentsPanel");
  const list = $("notesAttachmentList");
  if (!panel || !list) return;
  const note = getSelectedNoteItem();
  panel.hidden = !note;
  if (!note) return;
  const editable = canEditNotesAttachment(note);
  for (const id of ["notesAttachmentFileInput","notesAttachmentUploadButton",
    "notesVaultFilePicker","notesVaultAttachButton","notesVaultRefreshButton"]) {
    const el = $(id);
    if (el) el.disabled = !editable;
  }
  list.replaceChildren();
  const attachments = normalizeNoteAttachments(note.attachments);
  if (!attachments.length) {
    const hint = document.createElement("small");
    hint.textContent = "No files linked yet. Files remain in your private Documents Vault.";
    list.appendChild(hint);
  }
  attachments.forEach((item) => {
    const row = document.createElement("div");
    row.className = "notes-pro-attachment-item";
    const title = document.createElement("span");
    title.textContent = item.name;
    title.title = item.name;
    const open = document.createElement("button");
    open.type = "button";
    open.textContent = "Open";
    open.disabled = !window.BoxCloud?.isReady();
    open.addEventListener("click", () => openNotesVaultAttachment(item.id));
    const unlink = document.createElement("button");
    unlink.type = "button";
    unlink.textContent = "Unlink";
    unlink.disabled = !editable;
    unlink.title = "Unlink from note; keep Vault file";
    unlink.addEventListener("click", () => {
      const current = getSelectedNoteItem();
      if (!canEditNotesAttachment(current)) return;
      current.attachments = normalizeNoteAttachments(current.attachments)
        .filter((ref) => ref.id !== item.id);
      current.updatedAt = new Date().toISOString();
      persistNoteItems();
      renderNotesProAttachments();
      showToast("File unlinked; the Vault document was kept");
    });
    row.append(title, open, unlink);
    list.appendChild(row);
  });
  if (window.BoxCloud?.isReady() && !notesVaultCatalogAt && !notesVaultLoading) {
    loadNotesVaultCatalog();
  }
}

function appendNotesVaultLink(note, documentItem) {
  if (!canEditNotesAttachment(note) || !documentItem || documentItem.deleted_at) return false;
  const current = normalizeNoteAttachments(note.attachments);
  if (current.some((item) => item.id === String(documentItem.id))) return true;
  if (current.length >= 30) {
    showToast("Maximum 30 files per note");
    return false;
  }
  current.push({
    id: String(documentItem.id),
    name: String(documentItem.name || "Vault file"),
    mimeType: String(documentItem.mime_type || ""),
    size: Number(documentItem.size_bytes || 0)
  });
  note.attachments = normalizeNoteAttachments(current);
  note.updatedAt = new Date().toISOString();
  persistNoteItems();
  return true;
}

async function uploadNotesAttachments() {
  const note = getSelectedNoteItem();
  const field = $("notesAttachmentFileInput");
  if (!canEditNotesAttachment(note)) {
    showToast("Sign in and select an editable note to attach files");
    return;
  }
  const files = Array.from(field.files || []);
  if (!files.length) {
    showToast("Choose a file to attach");
    return;
  }
  if (files.length > 5) {
    showToast("Upload at most 5 files at a time");
    return;
  }
  if (normalizeNoteAttachments(note.attachments).length + files.length > 30) {
    showToast("Maximum 30 files per note");
    return;
  }
  const noteId = note.id;
  const button = $("notesAttachmentUploadButton");
  button.disabled = true;
  try {
    for (const file of files) {
      if (file.size > 25 * 1024 * 1024) {
        setNotesAttachmentStatus(file.name + " exceeds the 25 MB Vault limit");
        continue;
      }
      setNotesAttachmentStatus("Uploading " + file.name + "…");
      const result = await window.BoxCloud.uploadDocument(file, "Notes",
        "Attached from Notes Pro: " + String(note.title || "Untitled note").slice(0, 120));
      if (result.error) {
        setNotesAttachmentStatus(result.error.message || "Upload failed");
        continue;
      }
      const current = noteItems.find((item) => item.id === noteId);
      if (current && !current.deletedAt) appendNotesVaultLink(current, result.data);
    }
    field.value = "";
    await loadNotesVaultCatalog({ force: true });
    renderNotesProAttachments();
  } finally {
    button.disabled = false;
  }
}

async function linkExistingNotesVaultFile() {
  const note = getSelectedNoteItem();
  if (!canEditNotesAttachment(note)) return;
  await loadNotesVaultCatalog();
  const id = $("notesVaultFilePicker").value;
  const documentItem = notesVaultCatalog.find((doc) => String(doc.id) === id && !doc.deleted_at);
  if (!documentItem) {
    showToast("Select a Vault document first");
    return;
  }
  if (appendNotesVaultLink(note, documentItem)) {
    renderNotesProAttachments();
    showToast("Vault file linked");
  }
}

function renderNotesList() {
  const list = $("notesList");
  if (!list) return;

  const filtered = getFilteredNoteItems();
  const stickyCount = getActiveNoteItems().filter((note) => note.sticky).length;

  $("notesCount").textContent = String(filtered.length);
  if ($("notesOverviewTotal")) $("notesOverviewTotal").textContent = String(getActiveNoteItems().length);
  if ($("notesOverviewSticky")) $("notesOverviewSticky").textContent = String(stickyCount);
  $("notesEmptyState").hidden = filtered.length > 0;

  list.innerHTML = filtered.map((note) => `
    <button
      class="note-card ${note.id === selectedNoteId ? "active" : ""} ${note.sticky ? "sticky" : ""}"
      type="button"
      data-note-id="${escapeHtml(note.id)}"
    >
      <span class="note-card-top">
        <strong>${escapeHtml(note.title || "Untitled note")}</strong>
        <span>${note.pinned ? "★ " : ""}${note.sticky ? "▱" : ""}</span>
      </span>
      <p>${escapeHtml(getNotePreview(note))}</p>
      <span class="note-card-meta">
        ${note.sticky ? "<em>Sticky</em>" : ""}
        <em>${escapeHtml(new Date(note.updatedAt).toLocaleDateString("en-PH", { month: "short", day: "numeric" }))}</em>
      </span>
    </button>
  `).join("");

  list.querySelectorAll("[data-note-id]").forEach((button) => {
    button.addEventListener("click", () => selectNoteItem(button.dataset.noteId));
  });
}

function setNotesEditorDisabled(disabled) {
  ["noteTitle", "noteSticky", "noteContent", "noteFolderAssign", "notePinButton", "noteArchiveButton", "noteRestoreButton"].forEach((id) => {
    const element = $(id);
    if (element) element.disabled = disabled;
  });
  $("deleteNoteButton").disabled = disabled;
  document.querySelectorAll('#noteFormattingToolbar [data-note-format]').forEach((button) => {
    button.disabled = disabled;
  });
}

function updateNoteEditorMeta(note = getSelectedNoteItem()) {
  const content = note?.content || "";
  const words = content.trim() ? content.trim().split(/\s+/).length : 0;
  $("noteWordCount").textContent = `${words} word${words === 1 ? "" : "s"}`;
  $("noteUpdatedAt").textContent = note ? formatNoteUpdatedAt(note.updatedAt) : "—";
}

// Phase 7O.17.4 — Notes formatting and interactive checklists.
// Retains the existing text-based note payload and cloud synchronization.
let notePreviewActive = false;

function formatNoteInlineText(value) {
  return escapeHtml(String(value || ""))
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/~~([^~\n]+)~~/g, "<del>$1</del>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
}

function buildNotesMarkdownPreview(content, { readOnly = false } = {}) {
  const sourceLines = String(content || "").split(/\r?\n/);
  const output = [];
  let openList = "";
  const closeList = () => {
    if (openList) output.push(openList === "ordered" ? "</ol>" : "</ul>");
    openList = "";
  };
  const useList = (type) => {
    if (openList === type) return;
    closeList();
    output.push(type === "ordered" ? '<ol class="note-preview-list">' :
      '<ul class="note-preview-list' + (type === "checks" ? ' note-preview-checks' : '') + '">');
    openList = type;
  };
  sourceLines.forEach((line, index) => {
    const checkbox = line.match(/^\s*[-*+]\s+\[([xX ])\]\s*(.*)$/);
    if (checkbox) {
      const checked = checkbox[1].toLowerCase() === "x";
      useList("checks");
      output.push('<li class="note-preview-check-item"><label>' +
        '<input type="checkbox" data-note-check-line="' + index + '" ' +
        (checked ? "checked " : "") + (readOnly ? "disabled " : "") +
        'aria-label="Mark item ' + (index + 1) + (checked ? ' incomplete' : ' complete') + '">' +
        '<span' + (checked ? ' class="is-complete"' : "") + '>' +
        formatNoteInlineText(checkbox[2]) + "</span></label></li>");
      return;
    }
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    if (bullet) {
      useList("bullet");
      output.push("<li>" + formatNoteInlineText(bullet[1]) + "</li>");
      return;
    }
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (numbered) {
      if (openList !== "ordered") {
        closeList();
        const start = Math.max(1, Math.min(999999, Number(numbered[1]) || 1));
        output.push('<ol class="note-preview-list" start="' + start + '">');
        openList = "ordered";
      }
      output.push("<li>" + formatNoteInlineText(numbered[2]) + "</li>");
      return;
    }
    closeList();
    const trimmed = line.trim();
    if (!trimmed) {
      output.push('<div class="note-preview-space" aria-hidden="true"></div>');
      return;
    }
    if (/^(?:---|\*\*\*|___)$/.test(trimmed)) {
      output.push("<hr>");
      return;
    }
    const heading = line.match(/^\s*(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length + 1;
      output.push("<h" + level + ">" + formatNoteInlineText(heading[2]) + "</h" + level + ">");
      return;
    }
    const quoted = line.match(/^\s*>\s?(.*)$/);
    if (quoted) {
      output.push("<blockquote>" + formatNoteInlineText(quoted[1]) + "</blockquote>");
      return;
    }
    output.push("<p>" + formatNoteInlineText(line) + "</p>");
  });
  closeList();
  return output.join("");
}

function renderNoteMarkdownPreview() {
  const preview = $("noteMarkdownPreview");
  if (!preview || !notePreviewActive) return;
  const note = getSelectedNoteItem();
  preview.innerHTML = note
    ? buildNotesMarkdownPreview(note.content, { readOnly: isStickyNoteLockedForCurrentMode(note) || Boolean(note.archivedAt || note.deletedAt) })
    : '<p class="note-preview-empty">Select a note to preview.</p>';
}

function updateNotePreviewVisibility() {
  const note = getSelectedNoteItem();
  const active = notePreviewActive && Boolean(note);
  const field = $("noteContentField");
  const preview = $("noteMarkdownPreview");
  const toggle = $("notePreviewToggle");
  if (!field || !preview || !toggle) return;
  field.hidden = active;
  preview.hidden = !active;
  toggle.disabled = !note;
  toggle.setAttribute("aria-label", active ? "Return to edit note" : "Preview formatted note");
  document.querySelectorAll('#noteFormattingToolbar [data-note-format]').forEach((button) => {
    button.disabled = active || !note || isStickyNoteLockedForCurrentMode(note);
  });
  toggle.setAttribute("aria-pressed", String(active));
  toggle.textContent = active ? "✎ Edit" : "◉ Preview";
  toggle.title = active ? "Return to text editing" : "Preview formatting and check off items";
  if (active) renderNoteMarkdownPreview();
}

function replaceNoteEditorRange(replacement, start, end, cursorStart, cursorEnd = cursorStart) {
  const textarea = $("noteContent");
  if (textarea.value.length - (end - start) + replacement.length > textarea.maxLength) {
    showToast("Note is at its maximum length");
    return false;
  }
  textarea.focus();
  textarea.setRangeText(replacement, start, end, "end");
  textarea.setSelectionRange(cursorStart, cursorEnd);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

function applyNoteFormatting(action) {
  const note = getSelectedNoteItem();
  const textarea = $("noteContent");
  if (!note || !textarea || notePreviewActive || isStickyNoteLockedForCurrentMode(note)) return;
  const value = textarea.value;
  const from = textarea.selectionStart;
  const to = textarea.selectionEnd;
  const wrappers = { bold: "**", italic: "*", strike: "~~" };
  if (Object.prototype.hasOwnProperty.call(wrappers, action)) {
    const marker = wrappers[action];
    const selected = value.slice(from, to);
    const wrapped = selected.length >= marker.length * 2 &&
      selected.startsWith(marker) && selected.endsWith(marker);
    const insert = wrapped ? selected.slice(marker.length, -marker.length) :
      marker + selected + marker;
    const start = from + (wrapped ? 0 : marker.length);
    const finish = start + (wrapped ? insert.length : selected.length);
    replaceNoteEditorRange(insert, from, to, start, finish);
    return;
  }
  if (action === "divider") {
    const prefix = from > 0 && value[from - 1] !== "\n" ? "\n" : "";
    const suffix = to < value.length && value[to] !== "\n" ? "\n" : "";
    const insert = prefix + "---\n" + suffix;
    replaceNoteEditorRange(insert, from, to, from + insert.length);
    return;
  }
  const lineStart = value.lastIndexOf("\n", Math.max(0, from - 1)) + 1;
  const targetEnd = Math.max(from, to > from ? to - 1 : to);
  const endIndex = value.indexOf("\n", targetEnd);
  const lineEnd = endIndex < 0 ? value.length : endIndex;
  const selectedLines = value.slice(lineStart, lineEnd).split("\n");
  const pattern = {
    bullet: /^[-*+]\s+(?!\[[xX ]\])/,
    number: /^\d+[.)]\s+/,
    checklist: /^[-*+]\s+\[[xX ]\]\s*/,
    heading: /^##\s+/,
    quote: /^>\s+/
  }[action];
  if (!pattern) return;
  const already = selectedLines.every((line) => pattern.test(line));
  const anyPrefix = /^(?:[-*+]\s+\[[xX ]\]\s*|[-*+]\s+|\d+[.)]\s+|#{1,3}\s+|>\s+)/;
  const transformed = selectedLines.map((line, index) => {
    if (already) return line.replace(pattern, "");
    const text = line.replace(anyPrefix, "");
    const prefix = action === "bullet" ? "- " :
      action === "number" ? (index + 1) + ". " :
      action === "checklist" ? "- [ ] " :
      action === "heading" ? "## " : "> ";
    return prefix + text;
  }).join("\n");
  const multi = to > from && selectedLines.length > 1;
  const newCursor = lineStart + transformed.length;
  replaceNoteEditorRange(transformed, lineStart, lineEnd,
    multi ? lineStart : newCursor, newCursor);
}

function handleNoteListEnter(event) {
  if (event.key !== "Enter" || event.shiftKey || event.altKey || event.ctrlKey ||
      event.metaKey || event.isComposing) return;
  const textarea = event.currentTarget;
  const note = getSelectedNoteItem();
  if (!note || isStickyNoteLockedForCurrentMode(note)) return;
  const caret = textarea.selectionStart;
  if (caret !== textarea.selectionEnd) return;
  const lineStart = textarea.value.lastIndexOf("\n", Math.max(0, caret - 1)) + 1;
  const lineEnd = textarea.value.indexOf("\n", caret);
  if (lineEnd !== -1 && caret !== lineEnd) return;
  const match = textarea.value.slice(lineStart, caret).match(/^(\s*)(- \[[xX ]\] |- |\d+[.)] )(.*)$/);
  if (!match) return;
  event.preventDefault();
  if (!match[3].trim()) {
    replaceNoteEditorRange(match[1], lineStart, caret, lineStart + match[1].length);
    return;
  }
  const prefix = match[2].startsWith("- [") ? "- [ ] " :
    match[2] === "- " ? "- " : (parseInt(match[2], 10) + 1) + ". ";
  const insertion = "\n" + match[1] + prefix;
  replaceNoteEditorRange(insertion, caret, caret, caret + insertion.length);
}

function updateNoteChecklistFromPreview(event) {
  const target = event.target;
  if (!target.matches('input[data-note-check-line]')) return;
  const note = getSelectedNoteItem();
  if (!note || note.archivedAt || note.deletedAt || isStickyNoteLockedForCurrentMode(note)) return;
  const lineIndex = Number(target.dataset.noteCheckLine);
  const lines = note.content.split(/\r?\n/);
  if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= lines.length) return;
  const pattern = /^(\s*[-*+]\s+\[)[xX ](\]\s*)/;
  if (!pattern.test(lines[lineIndex])) return;
  lines[lineIndex] = lines[lineIndex].replace(pattern, "$1" + (target.checked ? "x" : " ") + "$2");
  $("noteContent").value = lines.join("\n");
  updateSelectedNoteFromEditor();
  renderNoteMarkdownPreview();
}

function renderNotesEditor() {
  const note = getSelectedNoteItem();

  if (!note) {
    $("noteEditorMode").textContent = "NOTES";
    $("noteEditorHeading").textContent = "Select a note";
    $("noteTitle").value = "";
    $("noteSticky").checked = false;
    $("noteContent").value = "";
    $("noteStatus").textContent = "Saved";
    setNotesEditorDisabled(true);
    updateNoteEditorMeta(null);
    renderNotesProEditorControls(null);
    renderNotesInlineChecklist();
    renderNotesProAttachments();
    updateNotePreviewVisibility();
    return;
  }

  const locked = isStickyNoteLockedForCurrentMode(note) || Boolean(note.deletedAt || note.archivedAt);
  setNotesEditorDisabled(locked);
  $("noteEditorMode").textContent = note.deletedAt ? "NOTE IN TRASH" : note.archivedAt ? "ARCHIVED NOTE" : locked
    ? "LOCKED STICKY NOTE"
    : (note.sticky ? "STICKY NOTE" : "NOTE");
  $("noteEditorHeading").textContent = note.title || "Untitled note";
  $("noteTitle").value = note.title;
  $("noteSticky").checked = note.sticky;
  $("noteContent").value = note.content;
  $("noteStatus").textContent = note.deletedAt ? "In Trash · restore to edit" :
    note.archivedAt ? "Archived · restore to edit" :
    locked ? "Locked · unlock on desktop to edit" : "Saved";
  if (!locked) updateNotesSaveStatus();
  updateNoteEditorMeta(note);
  renderNotesProEditorControls(note);
  renderNotesInlineChecklist();
  renderNotesProAttachments();
  updateNotePreviewVisibility();
}

function getStickyLayoutMode() {
  return getEffectiveViewMode();
}

function getStickyNoteContainerRect() {
  const container = $("desktopStickyNotes");
  if (!container) return { width: 1000, height: 600 };
  return {
    width: Math.max(1, container.clientWidth || container.getBoundingClientRect().width || 1000),
    height: Math.max(1, container.clientHeight || container.getBoundingClientRect().height || 600)
  };
}

function getStickySizeLimits(mode, bounds) {
  const minimumWidth = mode === "mobile" ? 160 : 180;
  const minimumHeight = 100;
  return {
    minWidth: Math.min(minimumWidth, bounds.width),
    minHeight: Math.min(minimumHeight, bounds.height),
    maxWidth: Math.max(minimumWidth, Math.min(mode === "windows" ? 560 : 460, bounds.width - 12)),
    maxHeight: Math.max(minimumHeight, Math.min(mode === "windows" ? 460 : 380, bounds.height - 12))
  };
}

function getDefaultStickyLayout(index, mode, bounds) {
  const limits = getStickySizeLimits(mode, bounds);

  if (mode === "mobile") {
    const width = Math.min(limits.maxWidth, Math.max(limits.minWidth, bounds.width - 24));
    const height = Math.min(limits.maxHeight, 130);
    const x = Math.max(0, Math.min(12 + (index % 3) * 10, bounds.width - width));
    const yBase = Math.max(150, bounds.height - height - 14);
    const y = Math.max(0, Math.min(yBase - (index % 5) * 24, bounds.height - height));
    return { x, y, width, height, locked: false, z: index + 1 };
  }

  const width = Math.min(limits.maxWidth, mode === "tablet" ? 220 : 230);
  const height = Math.min(limits.maxHeight, mode === "tablet" ? 136 : 140);
  const leftPadding = mode === "tablet" ? 22 : 35;
  const rightReserve = mode === "windows" ? 230 : 24;
  const usableWidth = Math.max(width, bounds.width - leftPadding - rightReserve);
  const columns = Math.max(1, Math.floor((usableWidth + 10) / (width + 10)));
  const column = index % columns;
  const row = Math.floor(index / columns);
  const x = Math.max(0, Math.min(leftPadding + column * (width + 10), bounds.width - width));
  const y = Math.max(0, Math.min(bounds.height - height - 14 - row * (height + 10), bounds.height - height));
  return { x, y, width, height, locked: false, z: index + 1 };
}

function clampStickyLayout(layout, mode, bounds) {
  const limits = getStickySizeLimits(mode, bounds);
  const width = Math.max(limits.minWidth, Math.min(Number(layout.width) || limits.minWidth, limits.maxWidth, bounds.width));
  const height = Math.max(limits.minHeight, Math.min(Number(layout.height) || limits.minHeight, limits.maxHeight, bounds.height));
  const x = Math.max(0, Math.min(Number(layout.x) || 0, Math.max(0, bounds.width - width)));
  const y = Math.max(0, Math.min(Number(layout.y) || 0, Math.max(0, bounds.height - height)));
  return {
    x,
    y,
    width,
    height,
    locked: Boolean(layout.locked),
    z: Math.max(1, Math.min(999, Number(layout.z) || 1))
  };
}

function getStickyLayoutForNote(note, index, mode, bounds) {
  const saved = note.stickyLayouts?.[mode];
  if (!saved || saved.x === null || saved.y === null || saved.width === null || saved.height === null) {
    return clampStickyLayout(getDefaultStickyLayout(index, mode, bounds), mode, bounds);
  }
  return clampStickyLayout(saved, mode, bounds);
}

function getLiveStickyCardLayout(card, note, mode, bounds, fallbackIndex = 0) {
  const saved = getStickyLayoutForNote(note, fallbackIndex, mode, bounds);
  if (!card) return saved;

  const container = $("desktopStickyNotes");
  const cardRect = card.getBoundingClientRect();
  const containerRect = container?.getBoundingClientRect();

  const styleX = Number.parseFloat(card.style.left);
  const styleY = Number.parseFloat(card.style.top);
  const styleWidth = Number.parseFloat(card.style.width);
  const styleHeight = Number.parseFloat(card.style.height);

  const live = {
    ...saved,
    x: Number.isFinite(styleX)
      ? styleX
      : (containerRect ? cardRect.left - containerRect.left : saved.x),
    y: Number.isFinite(styleY)
      ? styleY
      : (containerRect ? cardRect.top - containerRect.top : saved.y),
    width: Number.isFinite(styleWidth) ? styleWidth : (cardRect.width || saved.width),
    height: Number.isFinite(styleHeight) ? styleHeight : (cardRect.height || saved.height),
    locked: saved.locked,
    z: Math.max(1, Number(card.style.zIndex) || saved.z || 1)
  };

  return clampStickyLayout(live, mode, bounds);
}

function isStickyNoteLockedForCurrentMode(note) {
  if (!note?.sticky) return false;
  const mode = getStickyLayoutMode();
  return Boolean(note.stickyLayouts?.[mode]?.locked);
}

function setStickyLayoutForNote(note, mode, layout, { sync = true } = {}) {
  note.stickyLayouts = normalizeStickyLayouts(note.stickyLayouts);
  note.stickyLayouts[mode] = normalizeStickyLayoutEntry(layout);
  if (sync) persistNoteItems();
}

function getTopStickyZ(mode) {
  return noteItems.reduce((max, note) => {
    const z = Number(note.stickyLayouts?.[mode]?.z || 0);
    return Math.max(max, z);
  }, 0);
}

function applyStickyCardLayout(card, layout) {
  card.style.left = `${layout.x}px`;
  card.style.top = `${layout.y}px`;
  card.style.width = `${layout.width}px`;
  card.style.height = `${layout.height}px`;
  card.style.zIndex = String(layout.z || 1);
  card.dataset.locked = layout.locked ? "true" : "false";
  card.classList.toggle("locked", layout.locked);

  const lockButton = card.querySelector("[data-sticky-lock]");
  if (lockButton) {
    lockButton.textContent = layout.locked ? "🔒" : "🔓";
    lockButton.title = layout.locked ? "Unlock position and size" : "Lock position and size";
    lockButton.setAttribute("aria-label", lockButton.title);
  }
}

function beginStickyPointerInteraction(event, note, card, type) {
  const mode = getStickyLayoutMode();
  const bounds = getStickyNoteContainerRect();
  let layout = getLiveStickyCardLayout(card, note, mode, bounds, 0);
  if (layout.locked) return;

  event.preventDefault();
  event.stopPropagation();

  const target = event.currentTarget;
  target.setPointerCapture?.(event.pointerId);

  layout = {
    ...layout,
    z: Math.min(999, getTopStickyZ(mode) + 1)
  };
  setStickyLayoutForNote(note, mode, layout, { sync: false });
  applyStickyCardLayout(card, layout);

  const startX = event.clientX;
  const startY = event.clientY;
  const startLayout = { ...layout };
  let finished = false;
  document.documentElement.classList.add("sticky-layout-active");
  card.classList.add(type === "move" ? "moving" : "resizing");

  const move = (moveEvent) => {
    if (moveEvent.pointerId !== event.pointerId || finished) return;
    moveEvent.preventDefault();

    const dx = moveEvent.clientX - startX;
    const dy = moveEvent.clientY - startY;
    let next = { ...startLayout };

    if (type === "move") {
      next.x = startLayout.x + dx;
      next.y = startLayout.y + dy;
    } else {
      next.width = startLayout.width + dx;
      next.height = startLayout.height + dy;
    }

    layout = clampStickyLayout(next, mode, bounds);

    // Keep the live position in the note object while dragging. This means a
    // lock tap immediately after a drag uses the position the user can see,
    // even on browsers where pointerup/pointer-capture delivery is imperfect.
    setStickyLayoutForNote(note, mode, layout, { sync: false });
    applyStickyCardLayout(card, layout);
  };

  const cleanup = () => {
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", finish);
    target.removeEventListener("pointercancel", finish);
    window.removeEventListener("pointerup", finish, true);
    window.removeEventListener("pointercancel", finish, true);
    try { target.releasePointerCapture?.(event.pointerId); } catch (error) { /* noop */ }
    document.documentElement.classList.remove("sticky-layout-active");
    card.classList.remove("moving", "resizing");
  };

  const finish = (finishEvent) => {
    if (finished || finishEvent.pointerId !== event.pointerId) return;
    finished = true;

    // Read the rendered card one final time before saving. This avoids losing
    // the last visible movement if the browser coalesced pointer events.
    layout = getLiveStickyCardLayout(card, note, mode, bounds, 0);
    layout.locked = false;
    cleanup();
    setStickyLayoutForNote(note, mode, layout, { sync: true });
  };

  target.addEventListener("pointermove", move, { passive: false });
  target.addEventListener("pointerup", finish);
  target.addEventListener("pointercancel", finish);
  window.addEventListener("pointerup", finish, true);
  window.addEventListener("pointercancel", finish, true);
}

function toggleStickyNoteLock(noteId, card) {
  const note = noteItems.find((item) => item.id === noteId);
  if (!note) return;

  const mode = getStickyLayoutMode();
  const bounds = getStickyNoteContainerRect();
  const stickyNotes = getSortedNoteItems(getActiveNoteItems().filter((item) => item.sticky));
  const index = Math.max(0, stickyNotes.findIndex((item) => item.id === note.id));

  // IMPORTANT: lock the card exactly where it is visibly sitting now.
  // Do not reconstruct position from an older saved/default layout.
  const layout = getLiveStickyCardLayout(card, note, mode, bounds, index);
  layout.locked = !Boolean(note.stickyLayouts?.[mode]?.locked);

  setStickyLayoutForNote(note, mode, layout, { sync: true });
  applyStickyCardLayout(card, layout);

  if (selectedNoteId === note.id) renderNotesEditor();
  showToast(layout.locked ? "Sticky note locked in place" : "Sticky note unlocked");
}

function resetStickyNoteLayoutsForCurrentMode() {
  const stickyNotes = getActiveNoteItems().filter((note) => note.sticky);
  if (!stickyNotes.length) {
    showToast("No sticky notes to reset");
    return;
  }

  const mode = getStickyLayoutMode();
  if (!window.confirm(`Reset sticky note positions and sizes for ${mode} view?`)) return;

  stickyNotes.forEach((note) => {
    note.stickyLayouts = normalizeStickyLayouts(note.stickyLayouts);
    delete note.stickyLayouts[mode];
  });

  persistNoteItems();
  renderDesktopStickyNotes();
  showToast("Sticky layout reset");
}

function renderDesktopStickyNotes() {
  const container = $("desktopStickyNotes");
  if (!container) return;

  const stickyNotes = getSortedNoteItems(getActiveNoteItems().filter((note) => note.sticky));
  container.hidden = stickyNotes.length === 0;
  container.innerHTML = "";
  if (!stickyNotes.length) return;

  const mode = getStickyLayoutMode();
  const bounds = getStickyNoteContainerRect();

  stickyNotes.forEach((note, index) => {
    const layout = getStickyLayoutForNote(note, index, mode, bounds);
    const card = document.createElement("article");
    card.className = "desktop-sticky-note";
    card.dataset.desktopStickyNoteId = note.id;
    applyStickyCardLayout(card, layout);

    card.innerHTML = `
      <div class="desktop-sticky-note-top">
        <div class="sticky-drag-handle" data-sticky-drag title="Drag to move">
          <span class="sticky-drag-grip" aria-hidden="true">⋮⋮</span>
          <strong>${escapeHtml(note.title || "Untitled note")}</strong>
        </div>
        <div class="sticky-note-controls">
          <button class="sticky-lock-button" type="button" data-sticky-lock aria-label="Lock position and size">${layout.locked ? "🔒" : "🔓"}</button>
        </div>
      </div>
      <button class="sticky-note-open" type="button" data-sticky-open>
        <p>${escapeHtml(getNotePreview(note, 360))}</p>
        <small>${escapeHtml(formatNoteUpdatedAt(note.updatedAt))}</small>
      </button>
      <span class="sticky-resize-handle" data-sticky-resize title="Drag to resize" aria-hidden="true">◢</span>
    `;

    container.appendChild(card);

    card.querySelector("[data-sticky-open]").addEventListener("click", () => {
      const liveNote = noteItems.find((item) => item.id === note.id);
      if (isStickyNoteLockedForCurrentMode(liveNote)) {
        showToast("Unlock this sticky note before editing");
        return;
      }
      openApp("notes");
      selectNoteItem(note.id);
    });

    const lockButton = card.querySelector("[data-sticky-lock]");
    lockButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleStickyNoteLock(note.id, card);
    });

    const dragHandle = card.querySelector("[data-sticky-drag]");
    dragHandle.addEventListener("pointerdown", (event) => {
      beginStickyPointerInteraction(event, note, card, "move");
    });

    const resizeHandle = card.querySelector("[data-sticky-resize]");
    resizeHandle.addEventListener("pointerdown", (event) => {
      beginStickyPointerInteraction(event, note, card, "resize");
    });
  });
}

function renderNotesCenter() {
  if (!$("notesList")) return;
  $("notesSearchInput").value = notesSearchTerm;

  renderNotesProLibraryControls();
  if (!getFilteredNoteItems().some((note) => note.id === selectedNoteId)) {
    selectedNoteId = getFilteredNoteItems()[0]?.id || null;
  }

  renderNotesList();
  renderNotesEditor();
  renderDesktopStickyNotes();
}

function selectNoteItem(noteId) {
  if (!getFilteredNoteItems().some((note) => note.id === noteId)) return;
  selectedNoteId = noteId;
  renderNotesList();
  renderNotesEditor();
}

function createNewNoteItem() {
  const now = new Date().toISOString();
  if (notesLibraryView === "archive" || notesLibraryView === "trash") notesLibraryView = "all";
  const note = normalizeNoteItem({
    id: createNoteItemId(),
    title: "",
    content: "",
    folderId: selectedNotesFolderId,
    pinned: notesLibraryView === "pinned",
    sticky: false,
    createdAt: now,
    updatedAt: now
  });

  noteItems.unshift(note);
  selectedNoteId = note.id;
  persistNoteItems();
  renderNotesCenter();
  $("noteTitle").focus();
  showToast("New note created");
}

// Phase 7O.18.6 — Report the actual Notes save state, not timer completion.
function updateNotesSaveStatus() {
  const status = $("noteStatus");
  const note = getSelectedNoteItem();
  if (!status || !note || note.deletedAt || note.archivedAt ||
      isStickyNoteLockedForCurrentMode(note)) return;
  const pending = localStorage.getItem(STORAGE.notesPendingSync) === "1";
  status.textContent = pending
    ? "Saved locally · cloud sync pending"
    : (window.BoxCloud?.isReady() ? "Synced" : "Saved locally");
}

function updateSelectedNoteFromEditor() {
  const note = getSelectedNoteItem();
  if (!note) return;
  if (isStickyNoteLockedForCurrentMode(note) || note.deletedAt || note.archivedAt) {
    renderNotesEditor();
    return;
  }

  note.title = $("noteTitle").value.slice(0, 180);
  note.content = $("noteContent").value.slice(0, 250000);
  note.sticky = $("noteSticky").checked;
  note.updatedAt = new Date().toISOString();

  $("noteEditorMode").textContent = note.sticky ? "STICKY NOTE" : "NOTE";
  $("noteEditorHeading").textContent = note.title || "Untitled note";
  $("noteStatus").textContent = "Saving…";
  updateNoteEditorMeta(note);
  if (!$("notesInlineChecklist").contains(document.activeElement)) renderNotesInlineChecklist();

  // Commit the text before scheduling UI refresh. Previously the 450ms timer
  // delayed the only local write, losing edits if the tab closed in that gap.
  try {
    persistNoteItems();
    updateNotesSaveStatus();
  } catch (error) {
    $("noteStatus").textContent = "Save failed · browser storage unavailable";
    return;
  }

  clearTimeout(noteSaveTimer);
  noteSaveTimer = setTimeout(() => {
    renderNotesList();
    renderDesktopStickyNotes();
    renderDashboard();
    renderIfAppOpen("favorites", renderFavoritesHub);
    renderIfAppOpen("activity", renderActivityTimeline);
  }, 450);
}

function deleteSelectedNoteItem() {
  const note = getSelectedNoteItem();
  if (!note) return;
  if (isStickyNoteLockedForCurrentMode(note)) {
    showToast("Unlock this sticky note before deleting it");
    return;
  }
  if (note.deletedAt) {
    if (!window.confirm("Permanently delete this note? The linked Vault files are NOT deleted.")) return;
    notesPurgedItems.push({ id: note.id, deletedAt: new Date().toISOString() });
    noteItems = noteItems.filter((item) => item.id !== note.id);
    showToast("Note permanently deleted; Vault files kept");
  } else {
    note.deletedAt = new Date().toISOString();
    note.updatedAt = note.deletedAt;
    showToast("Note moved to Trash");
  }
  selectedNoteId = null;
  persistNoteItems();
  renderNotesCenter();
}

function getSelectedNoteLinesForTasks() {
  const note = getSelectedNoteItem();
  if (!note || note.deletedAt || note.archivedAt) return [];
  return note.content
    .split("\n")
    .map((line) => line.replace(/^[-•*]\s*(?:\[[xX ]\]\s*)?/, "").replace(/^\d+[.)]\s*/, "").trim())
    .filter((line) => line.length >= 4)
    .slice(0, 12);
}


// ============================================================================
// Phase 7O.17 — Memory Frame Desktop Widget
// Photos are stored as Blobs in IndexedDB. Only the active slideshow image is
// kept as a full-size object URL, avoiding repeated base64/localStorage writes.
// ============================================================================

const MEMORY_FRAME_DB_NAME = "theBoxOSMemoryFrame";
const MEMORY_FRAME_DB_VERSION = 1;
const MEMORY_FRAME_STORE = "photos";
const MEMORY_FRAME_MAX_PHOTOS = 40;
const MEMORY_FRAME_MAX_FILE_SIZE = 15 * 1024 * 1024;
const MEMORY_FRAME_INTERVALS = new Set([5, 8, 10, 15, 30, 60]);
const MEMORY_FRAME_STYLES = new Set(["frame", "cinematic", "polaroid"]);
const MEMORY_FRAME_FITS = new Set(["adaptive", "cover", "contain"]);

let memoryFrameDbPromise = null;
let memoryFrameCurrentIndex = 0;
let memoryFramePaused = false;
let memoryFrameSlideTimer = null;
let memoryFrameActiveImageLayer = 0;
let memoryFrameImageObjectUrls = [null, null];
let memoryFrameCurrentPhotoId = null;
let memoryFrameRequestedPhotoId = null;
let memoryFrameImageLoadToken = 0;
let memoryFrameManagerRenderToken = 0;
let memoryFrameControlsTimer = null;

function createMemoryFramePhotoId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `memory-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeMemoryFramePhotoMeta(value = {}) {
  return {
    id: String(value.id || createMemoryFramePhotoId()),
    name: String(value.name || "Photo").slice(0, 180),
    caption: String(value.caption || "").slice(0, 180),
    type: String(value.type || "image/jpeg").slice(0, 80),
    size: Math.max(0, Number(value.size) || 0),
    createdAt: value.createdAt || new Date().toISOString()
  };
}

function normalizeMemoryFrameLayout(value = {}) {
  const finiteOrNull = (input) => {
    const number = Number(input);
    return Number.isFinite(number) ? number : null;
  };

  return {
    x: finiteOrNull(value.x),
    y: finiteOrNull(value.y),
    width: finiteOrNull(value.width),
    height: finiteOrNull(value.height),
    locked: Boolean(value.locked)
  };
}

function normalizeMemoryFrameConfig(value = {}) {
  const photos = Array.isArray(value.photos)
    ? value.photos
        .map(normalizeMemoryFramePhotoMeta)
        .filter((photo, index, array) =>
          photo.id && array.findIndex((item) => item.id === photo.id) === index
        )
        .slice(0, MEMORY_FRAME_MAX_PHOTOS)
    : [];

  const layouts = {};
  const sourceLayouts =
    value.layouts && typeof value.layouts === "object" && !Array.isArray(value.layouts)
      ? value.layouts
      : {};

  ["windows", "tablet", "mobile"].forEach((mode) => {
    if (mode === "tablet" && value.tabletFrameVersion !== 1) return;
    if (sourceLayouts[mode] && typeof sourceLayouts[mode] === "object") {
      layouts[mode] = normalizeMemoryFrameLayout(sourceLayouts[mode]);
    }
  });

  const interval = Number(value.interval);

  return {
    enabled: Boolean(value.enabled),
    tabletFrameVersion: 1,
    interval: MEMORY_FRAME_INTERVALS.has(interval) ? interval : 10,
    shuffle: Boolean(value.shuffle),
    fit: MEMORY_FRAME_FITS.has(value.fit) ? value.fit : "adaptive",
    style: MEMORY_FRAME_STYLES.has(value.style) ? value.style : "frame",
    showCaption: value.showCaption !== false,
    photos,
    layouts
  };
}

let memoryFrameConfig = normalizeMemoryFrameConfig(
  loadJSON(STORAGE.memoryFrameConfig, {})
);

let frameOwner = null;
let frameRevision = 0;
let frameRefresh = null;
const frameDownloads = new Map();

function frameConfigKey(owner) {
  return owner ? STORAGE.memoryFrameConfig + ":" + owner : STORAGE.memoryFrameConfig;
}

function setFrameOwner(owner) {
  if (owner === frameOwner) return;
  frameOwner = owner;
  frameRevision++;
  frameRefresh = null;
  frameDownloads.clear();
  memoryFrameImageLoadToken++;
  clearMemoryFrameSlideTimer();
  clearMemoryFrameWidgetImages();
  memoryFrameCurrentIndex = 0;
  memoryFrameConfig = normalizeMemoryFrameConfig(loadJSON(frameConfigKey(owner), {}));
  renderMemoryFrameManager();
  renderMemoryFrameDesktop();
  if (owner) setTimeout(refreshFramePhotos, 0);
}

async function refreshFramePhotos() {
  if (!frameOwner || frameRefresh || document.hidden) return;
  const owner = frameOwner;
  const revision = frameRevision;
  const request = {};
  frameRefresh = request;
  try {
    const rows = await window.BoxCloud.listFramePhotos(owner);
    if (owner !== frameOwner || revision !== frameRevision) return;
    const previous = memoryFrameConfig.photos;
    const byId = new Map(previous.map(p => [p.id,p]));
    const photos = rows.map(row => byId.get(row.id) || normalizeMemoryFramePhotoMeta(row));
    if (photos.length === previous.length && photos.every((p,i) => p === previous[i])) return;
    const selected = previous[memoryFrameCurrentIndex]?.id;
    memoryFrameCurrentIndex = Math.max(0, photos.findIndex(p => p.id === selected));
    if (!previous.length && photos.length) memoryFrameConfig.enabled = true;
    memoryFrameConfig.photos = photos;
    if (!photos.some(p => p.id === memoryFrameCurrentPhotoId)) {
      memoryFrameImageLoadToken++;
      clearMemoryFrameWidgetImages();
    }
    saveMemoryFrameConfig();
    renderMemoryFrameManager();
    renderMemoryFrameDesktop();
  } catch {
    if (owner === frameOwner) setMemoryFrameStatus("Photo sync pending. Reconnect to refresh.");
  } finally {
    if (frameRefresh === request) frameRefresh = null;
  }
}

async function importLocalFramePhotos(button) {
  const owner = frameOwner;
  if (!owner || button.disabled) return;
  button.disabled = true;
  try {
    const remote = await window.BoxCloud.listFramePhotos(owner);
    const known = new Set(remote.map(p => p.id));
    const local = normalizeMemoryFrameConfig(loadJSON(STORAGE.memoryFrameConfig, {})).photos;
    for (const photo of local) {
      if (owner !== frameOwner) return;
      if (known.has(photo.id)) continue;
      if (known.size >= MEMORY_FRAME_MAX_PHOTOS) throw new Error("The account frame is full.");
      const record = await readFrameRecord(photo.id);
      if (!record?.blob) throw new Error("An original photo is missing on this device.");
      await window.BoxCloud.uploadFramePhoto(owner, photo, record.blob);
      known.add(photo.id);
    }
    if (owner === frameOwner) showToast("Device photos synced");
  } catch (error) {
    if (owner === frameOwner) showToast(error.message || "Photo sync interrupted. Try again.");
  } finally {
    button.disabled = false;
    if (owner === frameOwner) await refreshFramePhotos();
  }
}

function saveMemoryFrameConfig() {
  localStorage.setItem(
    frameConfigKey(frameOwner),
    JSON.stringify(memoryFrameConfig)
  );
}

function migrateMemoryFrameGalleryLayout() {
  if (localStorage.getItem(STORAGE.memoryFrameGalleryMigration) === "1") return;

  memoryFrameConfig.fit = "adaptive";
  memoryFrameConfig.layouts = {};
  saveMemoryFrameConfig();
  localStorage.setItem(STORAGE.memoryFrameGalleryMigration, "1");
}

function openMemoryFrameDb() {
  if (memoryFrameDbPromise) return memoryFrameDbPromise;

  memoryFrameDbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }

    const request = indexedDB.open(
      MEMORY_FRAME_DB_NAME,
      MEMORY_FRAME_DB_VERSION
    );

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MEMORY_FRAME_STORE)) {
        db.createObjectStore(MEMORY_FRAME_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("Could not open photo storage."));
  });

  return memoryFrameDbPromise;
}

function waitForMemoryFrameTransaction(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error || new Error("Photo storage operation failed."));
    transaction.onabort = () =>
      reject(transaction.error || new Error("Photo storage operation was cancelled."));
  });
}

async function putMemoryFramePhotoRecord(record) {
  const db = await openMemoryFrameDb();
  const transaction = db.transaction(MEMORY_FRAME_STORE, "readwrite");
  transaction.objectStore(MEMORY_FRAME_STORE).put(record);
  await waitForMemoryFrameTransaction(transaction);
}

async function getMemoryFramePhotoRecord(photoId) {
  const owner = frameOwner;
  if (!owner) return readFrameRecord(photoId);
  const key = owner + ":" + photoId;
  if (frameDownloads.has(key)) return frameDownloads.get(key);
  const photo = memoryFrameConfig.photos.find(p => p.id === photoId);
  if (!photo) return null;
  const download = (async () => {
    const cached = await readFrameRecord(key);
    if (cached) return cached;
    const blob = await window.BoxCloud.downloadFramePhoto(owner, photo);
    if (owner !== frameOwner) return null;
    const record = {id:key, blob, thumbnail:await createMemoryFrameThumbnail(blob)};
    await putMemoryFramePhotoRecord(record).catch(() => {});
    return record;
  })();
  frameDownloads.set(key, download);
  try { return await download; }
  finally { if (frameDownloads.get(key) === download) frameDownloads.delete(key); }
}

async function readFrameRecord(photoId) {
  const db = await openMemoryFrameDb();

  return new Promise((resolve, reject) => {
    const request = db
      .transaction(MEMORY_FRAME_STORE, "readonly")
      .objectStore(MEMORY_FRAME_STORE)
      .get(photoId);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () =>
      reject(request.error || new Error("Could not read this photo."));
  });
}

async function deleteMemoryFramePhotoRecord(photoId) {
  const db = await openMemoryFrameDb();
  const transaction = db.transaction(MEMORY_FRAME_STORE, "readwrite");
  transaction.objectStore(MEMORY_FRAME_STORE).delete(photoId);
  await waitForMemoryFrameTransaction(transaction);
}

async function clearMemoryFramePhotoRecords() {
  const db = await openMemoryFrameDb();
  const transaction = db.transaction(MEMORY_FRAME_STORE, "readwrite");
  transaction.objectStore(MEMORY_FRAME_STORE).clear();
  await waitForMemoryFrameTransaction(transaction);
}

async function createMemoryFrameThumbnail(file, maxSide = 320) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#090507";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    return await new Promise((resolve) => {
      canvas.toBlob(
        (blob) => resolve(blob || null),
        "image/jpeg",
        0.78
      );
    });
  } catch (error) {
    return null;
  }
}

function getMemoryFrameMode() {
  return getEffectiveViewMode();
}

function getMemoryFrameBounds() {
  const layer = $("memoryFrameDesktopLayer");
  const desktop = $("desktop");
  const source = layer || desktop;

  return {
    width: Math.max(
      1,
      source?.clientWidth ||
      source?.getBoundingClientRect?.().width ||
      1000
    ),
    height: Math.max(
      1,
      source?.clientHeight ||
      source?.getBoundingClientRect?.().height ||
      650
    )
  };
}

function getMemoryFrameSizeLimits(mode, bounds) {
  const mobile = mode === "mobile";
  const tablet = mode === "tablet";

  const minWidth = Math.min(tablet ? 152 : mobile ? 220 : 250, Math.max(1, bounds.width - 8));
  const minHeight = Math.min(tablet ? 110 : mobile ? 145 : 165, Math.max(1, bounds.height - 8));
  const maxWidth = Math.max(
    minWidth,
    Math.min(
      mobile ? 430 : tablet ? 600 : 760,
      Math.max(minWidth, bounds.width - (mobile ? 12 : 20))
    )
  );
  const maxHeight = Math.max(
    minHeight,
    Math.min(
      mobile ? 340 : tablet ? 460 : 560,
      Math.max(minHeight, bounds.height - (mobile ? 12 : 20))
    )
  );

  return { minWidth, minHeight, maxWidth, maxHeight };
}

function getDefaultMemoryFrameLayout(mode, bounds) {
  const limits = getMemoryFrameSizeLimits(mode, bounds);
  const mobile = mode === "mobile";
  const tablet = mode === "tablet";

  const targetWidth = mobile
    ? Math.min(390, Math.round(bounds.width * 0.88))
    : tablet
      ? Math.round(Math.min(184, bounds.width * 0.22, bounds.height * 0.26))
      : Math.min(450, Math.round(bounds.width * 0.34));

  const width = Math.max(
    limits.minWidth,
    Math.min(targetWidth, limits.maxWidth)
  );

  const targetRatio = tablet ? 1.25 : mobile ? 0.70 : 0.75;
  const height = Math.max(
    limits.minHeight,
    Math.min(Math.round(width * targetRatio), limits.maxHeight)
  );

  let x;
  let y;

  if (mobile) {
    x = Math.max(6, Math.round((bounds.width - width) / 2));
    const maxY = Math.max(6, bounds.height - height - 10);
    const preferredY = Math.round(bounds.height * 0.48);
    y = Math.max(8, Math.min(preferredY, maxY));
  } else if (tablet) {
    const inset = 20;
    x = bounds.width - width - inset;
    y = bounds.height - height - inset;
  } else {
    const centerX = bounds.width * 0.74;
    const centerY = bounds.height * 0.59;
    x = Math.round(centerX - width / 2);
    y = Math.round(centerY - height / 2);
  }

  return {
    x: Math.max(0, Math.min(x, Math.max(0, bounds.width - width))),
    y: Math.max(0, Math.min(y, Math.max(0, bounds.height - height))),
    width,
    height,
    locked: false
  };
}

function clampMemoryFrameLayout(layout, mode, bounds) {
  const limits = getMemoryFrameSizeLimits(mode, bounds);
  const width = Math.max(
    limits.minWidth,
    Math.min(Number(layout.width) || limits.minWidth, limits.maxWidth, bounds.width)
  );
  const height = Math.max(
    limits.minHeight,
    Math.min(Number(layout.height) || limits.minHeight, limits.maxHeight, bounds.height)
  );
  const x = Math.max(
    0,
    Math.min(Number(layout.x) || 0, Math.max(0, bounds.width - width))
  );
  const y = Math.max(
    0,
    Math.min(Number(layout.y) || 0, Math.max(0, bounds.height - height))
  );

  return {
    x,
    y,
    width,
    height,
    locked: Boolean(layout.locked)
  };
}

function getMemoryFrameLayout(mode = getMemoryFrameMode(), bounds = getMemoryFrameBounds()) {
  const saved = memoryFrameConfig.layouts?.[mode];
  if (
    !saved ||
    saved.x === null ||
    saved.y === null ||
    saved.width === null ||
    saved.height === null
  ) {
    return clampMemoryFrameLayout(
      getDefaultMemoryFrameLayout(mode, bounds),
      mode,
      bounds
    );
  }

  return clampMemoryFrameLayout(saved, mode, bounds);
}

function getLiveMemoryFrameLayout(widget, mode, bounds) {
  const saved = getMemoryFrameLayout(mode, bounds);
  if (!widget) return saved;

  const layer = $("memoryFrameDesktopLayer");
  const widgetRect = widget.getBoundingClientRect();
  const layerRect = layer?.getBoundingClientRect();
  const styleX = Number.parseFloat(widget.style.left);
  const styleY = Number.parseFloat(widget.style.top);
  const styleWidth = Number.parseFloat(widget.style.width);
  const styleHeight = Number.parseFloat(widget.style.height);

  return clampMemoryFrameLayout(
    {
      x: Number.isFinite(styleX)
        ? styleX
        : (layerRect ? widgetRect.left - layerRect.left : saved.x),
      y: Number.isFinite(styleY)
        ? styleY
        : (layerRect ? widgetRect.top - layerRect.top : saved.y),
      width: Number.isFinite(styleWidth)
        ? styleWidth
        : (widgetRect.width || saved.width),
      height: Number.isFinite(styleHeight)
        ? styleHeight
        : (widgetRect.height || saved.height),
      locked: saved.locked
    },
    mode,
    bounds
  );
}

function setMemoryFrameLayout(mode, layout) {
  memoryFrameConfig.layouts = {
    ...(memoryFrameConfig.layouts || {}),
    [mode]: normalizeMemoryFrameLayout(layout)
  };
  saveMemoryFrameConfig();
}

function applyMemoryFrameLayout(widget, layout) {
  if (!widget) return;
  widget.style.left = `${layout.x}px`;
  widget.style.top = `${layout.y}px`;
  widget.style.width = `${layout.width}px`;
  widget.style.height = `${layout.height}px`;
  widget.classList.toggle("locked", layout.locked);
  widget.dataset.locked = layout.locked ? "true" : "false";

  const lock = widget.querySelector("[data-memory-frame-lock]");
  if (lock) {
    lock.textContent = layout.locked ? "🔒" : "🔓";
    lock.title = layout.locked ? "Unlock Memory Frame" : "Lock Memory Frame";
    lock.setAttribute("aria-label", lock.title);
  }
}

function clearMemoryFrameSlideTimer() {
  clearTimeout(memoryFrameSlideTimer);
  memoryFrameSlideTimer = null;
}

function revokeMemoryFrameImageUrl(index) {
  const url = memoryFrameImageObjectUrls[index];
  if (url) {
    URL.revokeObjectURL(url);
    memoryFrameImageObjectUrls[index] = null;
  }
}

function clearMemoryFrameWidgetImages() {
  revokeMemoryFrameImageUrl(0);
  revokeMemoryFrameImageUrl(1);
  memoryFrameCurrentPhotoId = null;
  memoryFrameRequestedPhotoId = null;

  const widget = document.querySelector(".memory-frame-widget");
  widget?.style.removeProperty("--memory-frame-backdrop-image");
  widget?.removeAttribute("data-effective-photo-fit");
  widget?.querySelectorAll("[data-memory-frame-image]").forEach((image) => {
    image.removeAttribute("src");
    image.classList.remove("active");
  });
}

function updateMemoryFrameWidgetMeta() {
  const widget = document.querySelector(".memory-frame-widget");
  if (!widget) return;

  const photo = memoryFrameConfig.photos[memoryFrameCurrentIndex] || null;
  const caption = widget.querySelector("[data-memory-frame-caption]");

  if (caption) {
    caption.textContent = photo?.caption || "";
    caption.hidden =
      !memoryFrameConfig.showCaption ||
      !String(photo?.caption || "").trim();
  }
}

function getMemoryFrameAdaptiveFit(widget, image) {
  if (memoryFrameConfig.fit !== "adaptive") return memoryFrameConfig.fit;

  const media = widget?.querySelector(".memory-frame-media");
  const frameWidth = media?.clientWidth || widget?.clientWidth || 1;
  const frameHeight = media?.clientHeight || widget?.clientHeight || 1;
  const frameRatio = frameWidth / Math.max(1, frameHeight);
  const photoRatio =
    (image?.naturalWidth || 1) / Math.max(1, image?.naturalHeight || 1);

  // Use contain whenever the source and frame proportions differ
  // substantially. The blurred same-photo backdrop fills the remaining area.
  const ratioDistance = Math.abs(Math.log(photoRatio / frameRatio));
  return ratioDistance > 0.22 ? "contain" : "cover";
}

function applyMemoryFrameImageFit(widget, image) {
  if (!widget || !image) return;

  const effectiveFit = getMemoryFrameAdaptiveFit(widget, image);
  image.style.objectFit = effectiveFit;
  widget.dataset.effectivePhotoFit = effectiveFit;
}

function applyMemoryFrameCurrentFit(widget = document.querySelector(".memory-frame-widget")) {
  if (!widget) return;
  const activeImage = widget.querySelector("[data-memory-frame-image].active");
  if (activeImage?.naturalWidth) {
    applyMemoryFrameImageFit(widget, activeImage);
  }
}

function hideMemoryFrameControls(widget) {
  window.clearTimeout(memoryFrameControlsTimer);
  memoryFrameControlsTimer = null;
  widget?.classList.remove("controls-visible");
}

function revealMemoryFrameControls(widget, duration = 3600) {
  if (!widget) return;

  widget.classList.add("controls-visible");
  window.clearTimeout(memoryFrameControlsTimer);

  if (duration > 0) {
    memoryFrameControlsTimer = window.setTimeout(() => {
      widget.classList.remove("controls-visible");
    }, duration);
  }
}

function getNextMemoryFrameIndex(direction = 1) {
  const count = memoryFrameConfig.photos.length;
  if (count <= 1) return 0;

  if (memoryFrameConfig.shuffle && direction > 0) {
    let next = memoryFrameCurrentIndex;
    while (next === memoryFrameCurrentIndex && count > 1) {
      next = Math.floor(Math.random() * count);
    }
    return next;
  }

  return (memoryFrameCurrentIndex + direction + count) % count;
}

function scheduleMemoryFrameSlide() {
  clearMemoryFrameSlideTimer();

  if (
    !memoryFrameConfig.enabled ||
    memoryFrameConfig.photos.length <= 1 ||
    document.hidden ||
    document.documentElement.classList.contains("desk-clock-mode")
  ) {
    return;
  }

  memoryFrameSlideTimer = window.setTimeout(() => {
    showMemoryFramePhoto(getNextMemoryFrameIndex(1), {
      immediate: false,
      restartTimer: true
    });
  }, memoryFrameConfig.interval * 1000);
}

async function waitForMemoryFrameImage(image, url) {
  return new Promise((resolve) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      finish(image.naturalWidth > 0);
    }, 8000);

    const finish = (success) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      image.removeEventListener("load", onLoad);
      image.removeEventListener("error", onError);
      resolve(Boolean(success));
    };

    const onLoad = async () => {
      if (typeof image.decode === "function") {
        try {
          await image.decode();
        } catch (error) {
          // The load event already confirms the object URL is displayable.
        }
      }
      finish(image.naturalWidth > 0);
    };

    const onError = () => finish(false);

    image.addEventListener("load", onLoad, { once: true });
    image.addEventListener("error", onError, { once: true });
    image.src = url;

    // Edge can temporarily report complete=true with naturalWidth=0 for a new
    // Blob/object URL. Only short-circuit when it is already genuinely loaded.
    if (image.complete && image.naturalWidth > 0) {
      window.setTimeout(() => finish(true), 0);
    }
  });
}

async function showMemoryFramePhoto(
  index,
  { immediate = false, restartTimer = true } = {}
) {
  const widget = document.querySelector(".memory-frame-widget");
  const photos = memoryFrameConfig.photos;

  if (!widget || !photos.length) {
    clearMemoryFrameWidgetImages();
    updateMemoryFrameWidgetMeta();
    return;
  }

  const safeIndex = Math.max(0, Math.min(Number(index) || 0, photos.length - 1));
  const photo = photos[safeIndex];
  const loadToken = ++memoryFrameImageLoadToken;
  memoryFrameRequestedPhotoId = photo.id;
  memoryFrameCurrentIndex = safeIndex;

  const placeholder = widget.querySelector("[data-memory-frame-placeholder]");
  if (placeholder) {
    placeholder.hidden = true;
    placeholder.textContent = "";
  }

  let record = null;
  try {
    record = await getMemoryFramePhotoRecord(photo.id);
  } catch (error) {
    record = null;
  }

  if (loadToken !== memoryFrameImageLoadToken) return;

  const originalBlob = record?.blob instanceof Blob ? record.blob : null;
  const thumbnailBlob =
    record?.thumbnail instanceof Blob ? record.thumbnail : null;
  const displayBlob = originalBlob || thumbnailBlob;

  if (!displayBlob) {
    memoryFrameCurrentPhotoId = null;
    if (placeholder) {
      placeholder.hidden = false;
      placeholder.innerHTML =
        '<strong>Photo unavailable on this device</strong><span>Open Memory Frame to remove or re-add it.</span>';
    }
    updateMemoryFrameWidgetMeta();
    if (restartTimer) scheduleMemoryFrameSlide();
    return;
  }

  const incomingIndex = memoryFrameActiveImageLayer === 0 ? 1 : 0;
  const outgoingIndex = memoryFrameActiveImageLayer;
  const images = widget.querySelectorAll("[data-memory-frame-image]");
  const incoming = images[incomingIndex];
  const outgoing = images[outgoingIndex];

  if (!incoming || !outgoing) return;

  revokeMemoryFrameImageUrl(incomingIndex);
  const url = URL.createObjectURL(displayBlob);
  memoryFrameImageObjectUrls[incomingIndex] = url;

  let loaded = await waitForMemoryFrameImage(incoming, url);

  if (loadToken !== memoryFrameImageLoadToken) {
    revokeMemoryFrameImageUrl(incomingIndex);
    return;
  }

  if (!loaded && thumbnailBlob && thumbnailBlob !== displayBlob) {
    revokeMemoryFrameImageUrl(incomingIndex);
    const fallbackUrl = URL.createObjectURL(thumbnailBlob);
    memoryFrameImageObjectUrls[incomingIndex] = fallbackUrl;
    const fallbackLoaded = await waitForMemoryFrameImage(incoming, fallbackUrl);

    if (loadToken !== memoryFrameImageLoadToken) {
      revokeMemoryFrameImageUrl(incomingIndex);
      return;
    }

    if (!fallbackLoaded) {
      revokeMemoryFrameImageUrl(incomingIndex);
    } else {
      loaded = true;
    }
  }

  if (!loaded) {
    if (placeholder) {
      placeholder.hidden = false;
      placeholder.innerHTML =
        '<strong>Could not display this photo</strong><span>Open Memory Frame and re-add this picture.</span>';
    }
    if (restartTimer) scheduleMemoryFrameSlide();
    return;
  }

  incoming.alt = photo.caption || photo.name || "Memory Frame photo";
  applyMemoryFrameImageFit(widget, incoming);

  const activePhotoUrl = memoryFrameImageObjectUrls[incomingIndex];
  if (activePhotoUrl) {
    widget.style.setProperty(
      "--memory-frame-backdrop-image",
      `url("${activePhotoUrl}")`
    );
  }

  if (immediate) widget.classList.add("no-photo-transition");
  incoming.classList.add("active");
  outgoing.classList.remove("active");

  memoryFrameActiveImageLayer = incomingIndex;
  memoryFrameCurrentPhotoId = photo.id;
  memoryFrameRequestedPhotoId = null;
  updateMemoryFrameWidgetMeta();

  window.setTimeout(() => {
    if (immediate) widget.classList.remove("no-photo-transition");
    if (!outgoing.classList.contains("active")) {
      outgoing.removeAttribute("src");
      revokeMemoryFrameImageUrl(outgoingIndex);
    }
  }, immediate ? 40 : 720);

  if (restartTimer) scheduleMemoryFrameSlide();
}

function nextMemoryFramePhoto(direction = 1) {
  if (!memoryFrameConfig.photos.length) return;
  showMemoryFramePhoto(getNextMemoryFrameIndex(direction), {
    immediate: false,
    restartTimer: true
  });
}

function toggleMemoryFramePause() {
  memoryFramePaused = !memoryFramePaused;
  updateMemoryFrameWidgetMeta();
  scheduleMemoryFrameSlide();
  showToast(memoryFramePaused ? "Memory Frame paused" : "Memory Frame resumed");
}

function ensureMemoryFrameWidget() {
  const layer = $("memoryFrameDesktopLayer");
  if (!layer) return null;

  let widget = layer.querySelector(".memory-frame-widget");
  if (widget) return widget;

  widget = document.createElement("article");
  widget.className = "memory-frame-widget";
  widget.innerHTML = `
    <div class="memory-frame-widget-toolbar">
      <div class="memory-frame-drag-handle" data-memory-frame-drag title="Drag to move" aria-label="Drag Memory Frame">
        <span class="memory-frame-drag-grip" aria-hidden="true">⋮⋮</span>
      </div>
      <div class="memory-frame-widget-actions">
        <button type="button" data-memory-frame-lock aria-label="Lock Memory Frame">🔓</button>
        <button type="button" data-memory-frame-settings aria-label="Open Memory Frame settings">•••</button>
      </div>
    </div>
    <div class="memory-frame-media">
      <img data-memory-frame-image="0" alt="">
      <img data-memory-frame-image="1" alt="">
      <div class="memory-frame-widget-placeholder" data-memory-frame-placeholder hidden></div>
      <div class="memory-frame-widget-caption" data-memory-frame-caption hidden></div>
    </div>
    <span class="memory-frame-resize-handle" data-memory-frame-resize title="Drag to resize" aria-hidden="true">◢</span>
  `;

  layer.appendChild(widget);

  widget.querySelector("[data-memory-frame-settings]").addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    revealMemoryFrameControls(widget, 0);
    openApp("memoryframe");
  });

  widget.querySelector("[data-memory-frame-lock]").addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();

    const mode = getMemoryFrameMode();
    const bounds = getMemoryFrameBounds();
    const layout = getLiveMemoryFrameLayout(widget, mode, bounds);
    layout.locked = !layout.locked;
    setMemoryFrameLayout(mode, layout);
    applyMemoryFrameLayout(widget, layout);
    revealMemoryFrameControls(widget);
    showToast(layout.locked ? "Memory Frame locked" : "Memory Frame unlocked");
  });

  widget.querySelector(".memory-frame-media").addEventListener("click", (event) => {
    if (event.pointerType === "mouse") return;
    event.stopPropagation();

    if (widget.classList.contains("controls-visible")) {
      hideMemoryFrameControls(widget);
    } else {
      revealMemoryFrameControls(widget);
    }
  });

  widget.querySelector("[data-memory-frame-drag]").addEventListener("pointerdown", (event) => {
    beginMemoryFramePointerInteraction(event, widget, "move");
  });

  widget.querySelector("[data-memory-frame-resize]").addEventListener("pointerdown", (event) => {
    beginMemoryFramePointerInteraction(event, widget, "resize");
  });

  return widget;
}

function beginMemoryFramePointerInteraction(event, widget, type) {
  const mode = getMemoryFrameMode();
  const bounds = getMemoryFrameBounds();
  let layout = getLiveMemoryFrameLayout(widget, mode, bounds);
  if (layout.locked) return;

  event.preventDefault();
  event.stopPropagation();

  const target = event.currentTarget;
  target.setPointerCapture?.(event.pointerId);

  const startX = event.clientX;
  const startY = event.clientY;
  const startLayout = { ...layout };
  let finished = false;

  document.documentElement.classList.add("memory-frame-layout-active");
  widget.classList.add(type === "move" ? "moving" : "resizing");
  revealMemoryFrameControls(widget, 0);

  const move = (moveEvent) => {
    if (finished) return;

    const deltaX = moveEvent.clientX - startX;
    const deltaY = moveEvent.clientY - startY;

    if (type === "move") {
      layout = clampMemoryFrameLayout(
        {
          ...startLayout,
          x: startLayout.x + deltaX,
          y: startLayout.y + deltaY
        },
        mode,
        bounds
      );
    } else {
      layout = clampMemoryFrameLayout(
        {
          ...startLayout,
          width: startLayout.width + deltaX,
          height: startLayout.height + deltaY
        },
        mode,
        bounds
      );
    }

    applyMemoryFrameLayout(widget, layout);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    target.releasePointerCapture?.(event.pointerId);
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", finish);
    target.removeEventListener("pointercancel", finish);
    document.documentElement.classList.remove("memory-frame-layout-active");
    widget.classList.remove("moving", "resizing");

    const live = getLiveMemoryFrameLayout(widget, mode, bounds);
    setMemoryFrameLayout(mode, live);
    applyMemoryFrameLayout(widget, live);
    applyMemoryFrameCurrentFit(widget);
    revealMemoryFrameControls(widget);
  };

  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", finish, { once: true });
  target.addEventListener("pointercancel", finish, { once: true });
}

function renderMemoryFrameDesktop() {
  const layer = $("memoryFrameDesktopLayer");
  if (!layer) return;

  const mode = getMemoryFrameMode();
  const shouldShow =
    memoryFrameConfig.enabled &&
    memoryFrameConfig.photos.length > 0 &&
    !document.documentElement.classList.contains("desk-clock-mode");

  const slot = $("homePhoto");
  if (slot) {
    if (mode === "windows") {
      if (layer.parentElement !== slot) slot.prepend(layer);
      slot.classList.toggle("has-photo", shouldShow);
      slot.classList.toggle("multiple", shouldShow && memoryFrameConfig.photos.length > 1);
    } else if (layer.parentElement === slot) {
      $("windowLayer").before(layer);
    }
  }
  layer.hidden = !shouldShow;

  if (!shouldShow) {
    clearMemoryFrameSlideTimer();
    return;
  }

  const widget = ensureMemoryFrameWidget();
  const bounds = getMemoryFrameBounds();
  const layout = getMemoryFrameLayout(mode, bounds);

  applyMemoryFrameLayout(widget, layout);
  widget.dataset.frameStyle = memoryFrameConfig.style;
  widget.dataset.photoFit = memoryFrameConfig.fit;

  widget.querySelectorAll("[data-memory-frame-image]").forEach((image) => {
    if (memoryFrameConfig.fit !== "adaptive") {
      image.style.objectFit = memoryFrameConfig.fit;
    }
  });
  applyMemoryFrameCurrentFit(widget);

  updateMemoryFrameWidgetMeta();

  const photo = memoryFrameConfig.photos[memoryFrameCurrentIndex];
  if (!photo) {
    memoryFrameCurrentIndex = 0;
  }

  const nextPhoto = memoryFrameConfig.photos[memoryFrameCurrentIndex];
  if (nextPhoto && memoryFrameCurrentPhotoId !== nextPhoto.id) {
    showMemoryFramePhoto(memoryFrameCurrentIndex, {
      immediate: true,
      restartTimer: true
    });
  } else {
    scheduleMemoryFrameSlide();
  }
}

function setMemoryFrameStatus(message) {
  if ($("memoryFrameStatus")) {
    $("memoryFrameStatus").textContent = message;
  }
}

function formatMemoryFrameFileSize(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / (1024 * 1024)).toFixed(value >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

async function loadMemoryFrameThumbnail(card, photo, token) {
  try {
    const record = await getMemoryFramePhotoRecord(photo.id);
    if (token !== memoryFrameManagerRenderToken || !card.isConnected) return;

    const blob = record?.thumbnail || record?.blob;
    if (!blob) {
      card.classList.add("missing-photo");
      return;
    }

    const image = card.querySelector("img");
    const url = URL.createObjectURL(blob);
    image.addEventListener(
      "load",
      () => URL.revokeObjectURL(url),
      { once: true }
    );
    image.addEventListener(
      "error",
      () => URL.revokeObjectURL(url),
      { once: true }
    );
    image.src = url;
  } catch (error) {
    card.classList.add("missing-photo");
  }
}

function renderMemoryFrameManager() {
  if (!$("memoryFramePhotoList")) return;

  const importButton = $("frameImportButton");
  if (importButton) importButton.hidden = !frameOwner || !normalizeMemoryFrameConfig(loadJSON(STORAGE.memoryFrameConfig, {})).photos.some(p => !memoryFrameConfig.photos.some(row => row.id === p.id));
  $("memoryFrameEnabledToggle").checked = memoryFrameConfig.enabled;
  $("memoryFrameStyleSelect").value = memoryFrameConfig.style;
  $("memoryFrameFitSelect").value = memoryFrameConfig.fit;
  $("memoryFrameIntervalSelect").value = String(memoryFrameConfig.interval);
  $("memoryFrameShuffleToggle").checked = memoryFrameConfig.shuffle;
  $("memoryFrameCaptionToggle").checked = memoryFrameConfig.showCaption;
  $("memoryFramePhotoCount").textContent =
    `${memoryFrameConfig.photos.length} ${memoryFrameConfig.photos.length === 1 ? "photo" : "photos"}`;

  const list = $("memoryFramePhotoList");
  const empty = $("memoryFrameEmptyState");
  list.innerHTML = "";
  empty.hidden = memoryFrameConfig.photos.length > 0;

  const token = ++memoryFrameManagerRenderToken;

  memoryFrameConfig.photos.forEach((photo, index) => {
    const card = document.createElement("article");
    card.className = "memory-frame-photo-card";
    card.dataset.memoryFramePhotoId = photo.id;
    card.innerHTML = `
      <button class="memory-frame-photo-thumb" type="button" data-memory-frame-select title="Show this photo">
        <img alt="${escapeHtml(photo.caption || photo.name || "Memory Frame photo")}" loading="lazy">
        <span>Show</span>
      </button>
      <div class="memory-frame-photo-card-body">
        <strong title="${escapeHtml(photo.name)}">${escapeHtml(photo.name)}</strong>
        <small>${escapeHtml(formatMemoryFrameFileSize(photo.size))}</small>
        <input maxlength="180" type="text" data-memory-frame-caption-input
          placeholder="Caption (optional)" value="${escapeHtml(photo.caption)}">
      </div>
      <button class="memory-frame-photo-delete" type="button" data-memory-frame-delete aria-label="Remove photo">✕</button>
    `;

    list.appendChild(card);
    loadMemoryFrameThumbnail(card, photo, token);

    card.querySelector("[data-memory-frame-select]").addEventListener("click", () => {
      memoryFrameCurrentIndex = index;
      memoryFrameConfig.enabled = true;
      saveMemoryFrameConfig();
      renderMemoryFrameManager();
      renderMemoryFrameDesktop();
      showMemoryFramePhoto(index, {
        immediate: false,
        restartTimer: true
      });
    });

    card.querySelector("[data-memory-frame-caption-input]").addEventListener("change", (event) => {
      const current = memoryFrameConfig.photos.find((item) => item.id === photo.id);
      if (!current) return;
      current.caption = String(event.currentTarget.value || "").slice(0, 180);
      saveMemoryFrameConfig();
      updateMemoryFrameWidgetMeta();
    });

    card.querySelector("[data-memory-frame-delete]").addEventListener("click", async () => {
      await removeMemoryFramePhoto(photo.id);
    });
  });

  if (!("indexedDB" in window)) {
    setMemoryFrameStatus("Photo storage unavailable in this browser");
  } else if (!memoryFrameConfig.photos.length) {
    setMemoryFrameStatus("Add photos to begin");
  } else {
    setMemoryFrameStatus("Slideshow ready");
  }
}

async function handleMemoryFrameFiles(fileList) {
  const owner = frameOwner;
  const files = Array.from(fileList || []);
  if (!files.length) return;

  if (!("indexedDB" in window)) {
    showToast("This browser does not provide local photo storage");
    return;
  }

  const remaining = Math.max(
    0,
    MEMORY_FRAME_MAX_PHOTOS - memoryFrameConfig.photos.length
  );

  if (!remaining) {
    showToast(`Memory Frame supports up to ${MEMORY_FRAME_MAX_PHOTOS} photos`);
    return;
  }

  let added = 0;
  let skipped = 0;
  let firstAddedId = null;

  setMemoryFrameStatus("Adding photos…");

  for (const file of files.slice(0, remaining)) {
    const isImage = String(file.type || "").startsWith("image/");
    if (!isImage || file.size > MEMORY_FRAME_MAX_FILE_SIZE) {
      skipped += 1;
      continue;
    }

    const meta = normalizeMemoryFramePhotoMeta({
      id: createMemoryFramePhotoId(),
      name: file.name || "Photo",
      caption: "",
      type: file.type || "image/jpeg",
      size: file.size,
      createdAt: new Date().toISOString()
    });

    try {
      if (owner !== frameOwner) return;
      if (owner) await window.BoxCloud.uploadFramePhoto(owner, meta, file);
      const thumbnail = await createMemoryFrameThumbnail(file);
      const record = {id: owner ? owner + ":" + meta.id : meta.id, blob:file, thumbnail};
      if (owner) await putMemoryFramePhotoRecord(record).catch(() => {});
      else await putMemoryFramePhotoRecord(record);
      if (owner !== frameOwner) return;
      frameRevision++;
      if (memoryFrameConfig.photos.some(p => p.id === meta.id)) continue;
      memoryFrameConfig.photos.push(meta);
      firstAddedId ||= meta.id;
      added += 1;
    } catch (error) {
      skipped += 1;
    }
  }

  if (files.length > remaining) {
    skipped += files.length - remaining;
  }

  if (added) {
    memoryFrameConfig.enabled = true;
    memoryFramePaused = false;
    const firstIndex = memoryFrameConfig.photos.findIndex(
      (photo) => photo.id === firstAddedId
    );
    memoryFrameCurrentIndex = Math.max(0, firstIndex);
    memoryFrameCurrentPhotoId = null;
    saveMemoryFrameConfig();
    renderMemoryFrameManager();
    renderMemoryFrameDesktop();
    showMemoryFramePhoto(memoryFrameCurrentIndex, {
      immediate: true,
      restartTimer: true
    });
  }

  if ($("memoryFramePhotoInput")) {
    $("memoryFramePhotoInput").value = "";
  }

  const message = added
    ? `${added} ${added === 1 ? "photo" : "photos"} added${skipped ? ` · ${skipped} skipped` : ""}`
    : owner ? "Upload failed. Check your connection and try again." : "No photos were added";
  setMemoryFrameStatus(message);
  showToast(message);
}

async function removeMemoryFramePhoto(photoId) {
  const photo = memoryFrameConfig.photos.find((item) => item.id === photoId);
  if (!photo) return;

  const owner = frameOwner;
  if (!window.confirm(owner ? "Remove this photo from Memory Frame on all signed-in devices?" : "Remove this photo from this device?")) return;
  if (owner) {
    try { await window.BoxCloud.removeFramePhotos(owner, [photo]); }
    catch { showToast("Could not remove the synced photo. Try again."); return; }
    if (owner !== frameOwner) return;
  }
  frameRevision++;

  try {
    await deleteMemoryFramePhotoRecord(owner ? owner + ':' + photoId : photoId);
  } catch (error) {
    // Continue removing stale metadata even if the blob is already missing.
  }

  if (owner !== frameOwner) return;
  const wasCurrent = memoryFrameConfig.photos[memoryFrameCurrentIndex]?.id === photoId;
  memoryFrameConfig.photos = memoryFrameConfig.photos.filter(
    (item) => item.id !== photoId
  );

  if (!memoryFrameConfig.photos.length) {
    memoryFrameConfig.enabled = false;
    memoryFrameCurrentIndex = 0;
    memoryFrameCurrentPhotoId = null;
    clearMemoryFrameWidgetImages();
  } else {
    memoryFrameCurrentIndex = Math.min(
      memoryFrameCurrentIndex,
      memoryFrameConfig.photos.length - 1
    );
    if (wasCurrent) memoryFrameCurrentPhotoId = null;
  }

  saveMemoryFrameConfig();
  renderMemoryFrameManager();
  renderMemoryFrameDesktop();
  showToast("Photo removed");
}

async function clearMemoryFrameLibrary() {
  if (!memoryFrameConfig.photos.length) return;
  const owner = frameOwner;
  if (!window.confirm(owner ? "Remove the listed Memory Frame photos from all signed-in devices?" : "Remove all photos from Memory Frame on this device?")) return;

  try {
    const photos = memoryFrameConfig.photos.slice();
    if (owner) await window.BoxCloud.removeFramePhotos(owner, photos);
    if (owner !== frameOwner) return;
    frameRevision++;
    await Promise.all(photos.map(p => deleteMemoryFramePhotoRecord(owner ? owner + ":" + p.id : p.id)));
    if (owner !== frameOwner) return;
  } catch (error) {
    showToast("Could not finish clearing photos. Refresh and try again.");
    return;
  }

  memoryFrameConfig.photos = [];
  memoryFrameConfig.enabled = false;
  memoryFrameCurrentIndex = 0;
  memoryFrameCurrentPhotoId = null;
  memoryFramePaused = false;
  clearMemoryFrameWidgetImages();
  clearMemoryFrameSlideTimer();
  saveMemoryFrameConfig();
  renderMemoryFrameManager();
  renderMemoryFrameDesktop();
  showToast("Memory Frame photo library cleared");
}

function resetMemoryFrameLayoutForCurrentMode() {
  const mode = getMemoryFrameMode();
  memoryFrameConfig.layouts = { ...(memoryFrameConfig.layouts || {}) };
  delete memoryFrameConfig.layouts[mode];
  saveMemoryFrameConfig();
  renderMemoryFrameDesktop();
  showToast(`Memory Frame position reset for ${mode} view`);
}

function handleMemoryFrameVisibilityChange() {
  if (document.hidden) {
    clearMemoryFrameSlideTimer();
  } else {
    scheduleMemoryFrameSlide();
  }
}

function initializeMemoryFrame() {
  const fileInput = $("memoryFramePhotoInput");
  const enabled = $("memoryFrameEnabledToggle");
  const style = $("memoryFrameStyleSelect");
  const fit = $("memoryFrameFitSelect");
  const interval = $("memoryFrameIntervalSelect");
  const shuffle = $("memoryFrameShuffleToggle");
  const caption = $("memoryFrameCaptionToggle");
  const reset = $("memoryFrameResetLayoutButton");
  const clear = $("memoryFrameClearButton");

  const importButton = document.createElement("button");
  importButton.id = "frameImportButton";
  importButton.type = "button";
  importButton.textContent = "Sync existing device photos";
  importButton.addEventListener("click", () => importLocalFramePhotos(importButton));
  clear?.after(importButton);
  const help = clear?.closest(".app-window")?.querySelectorAll("p, small");
  help?.forEach(p => {
    if (p.textContent.includes("Photos stay on this device")) p.textContent = "Sign in to sync photos across your devices. In local mode, pictures stay in this browser.";
  });
  window.addEventListener("online", refreshFramePhotos);
  window.addEventListener("focus", refreshFramePhotos);
  document.addEventListener("visibilitychange", refreshFramePhotos);
  setInterval(refreshFramePhotos, 45000);
  fileInput?.addEventListener("change", (event) => {
    handleMemoryFrameFiles(event.currentTarget.files);
  });

  enabled?.addEventListener("change", (event) => {
    if (event.currentTarget.checked && !memoryFrameConfig.photos.length) {
      event.currentTarget.checked = false;
      showToast("Add at least one photo first");
      return;
    }

    memoryFrameConfig.enabled = event.currentTarget.checked;
    saveMemoryFrameConfig();
    renderMemoryFrameDesktop();
  });

  style?.addEventListener("change", (event) => {
    memoryFrameConfig.style = MEMORY_FRAME_STYLES.has(event.currentTarget.value)
      ? event.currentTarget.value
      : "frame";
    saveMemoryFrameConfig();
    renderMemoryFrameDesktop();
  });

  fit?.addEventListener("change", (event) => {
    memoryFrameConfig.fit = MEMORY_FRAME_FITS.has(event.currentTarget.value)
      ? event.currentTarget.value
      : "adaptive";
    saveMemoryFrameConfig();
    renderMemoryFrameDesktop();
  });

  interval?.addEventListener("change", (event) => {
    const value = Number(event.currentTarget.value);
    memoryFrameConfig.interval = MEMORY_FRAME_INTERVALS.has(value) ? value : 10;
    saveMemoryFrameConfig();
    scheduleMemoryFrameSlide();
  });

  shuffle?.addEventListener("change", (event) => {
    memoryFrameConfig.shuffle = event.currentTarget.checked;
    saveMemoryFrameConfig();
    scheduleMemoryFrameSlide();
  });

  caption?.addEventListener("change", (event) => {
    memoryFrameConfig.showCaption = event.currentTarget.checked;
    saveMemoryFrameConfig();
    updateMemoryFrameWidgetMeta();
  });

  reset?.addEventListener("click", resetMemoryFrameLayoutForCurrentMode);
  clear?.addEventListener("click", clearMemoryFrameLibrary);

  document.addEventListener("visibilitychange", handleMemoryFrameVisibilityChange);

  let resizeFrame = 0;
  const refreshLayout = () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      renderMemoryFrameDesktop();
    });
  };

  window.addEventListener("resize", refreshLayout);
  window.visualViewport?.addEventListener("resize", refreshLayout);

  migrateMemoryFrameGalleryLayout();

  openMemoryFrameDb()
    .then(() => setMemoryFrameStatus(memoryFrameConfig.photos.length ? "Slideshow ready" : "Add photos to begin"))
    .catch(() => setMemoryFrameStatus("Photo storage unavailable in this browser"));

  renderMemoryFrameManager();
  renderMemoryFrameDesktop();
}


let boxFullscreenFallbackActive = false;

function getNativeFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function isStandaloneAppMode() {
  return Boolean(
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.matchMedia?.("(display-mode: fullscreen)")?.matches ||
    window.navigator.standalone
  );
}

function isFullscreenActive() {
  return Boolean(getNativeFullscreenElement() || boxFullscreenFallbackActive);
}

function updateFullscreenUi() {
  const nativeActive = Boolean(getNativeFullscreenElement());
  const fallbackActive = Boolean(boxFullscreenFallbackActive);
  const active = nativeActive || fallbackActive;
  const root = document.documentElement;

  root.classList.toggle("box-native-fullscreen", nativeActive);
  root.classList.toggle("box-fallback-fullscreen", fallbackActive);

  const quickButton = $("fullscreenButton");
  const launcherButton = $("launcherFullscreenButton");
  const fallbackExit = $("fullscreenFallbackExitButton");
  const help = $("fullscreenHelp");

  if (quickButton) {
    quickButton.textContent = active ? "⤢" : "⛶";
    quickButton.setAttribute(
      "aria-label",
      active ? "Exit full screen" : "Enter full screen"
    );
    quickButton.title = active ? "Exit full screen" : "Full screen";
    quickButton.classList.toggle("active", active);
  }

  if (launcherButton) {
    const icon = launcherButton.querySelector("span");
    const label = launcherButton.querySelector("strong");
    if (icon) icon.textContent = active ? "⤢" : "⛶";
    if (label) label.textContent = active ? "Exit full screen" : "Enter full screen";
    launcherButton.classList.toggle("active", active);
  }

  if (fallbackExit) {
    fallbackExit.hidden = !fallbackActive;
  }

  if (help) {
    if (nativeActive) {
      help.textContent =
        "Browser full screen is active. The Box layout and navigation stay unchanged.";
    } else if (fallbackActive) {
      help.textContent =
        "Immersive app mode is active. Browser tabs/address bars can only be hidden by native browser fullscreen or an installed PWA.";
    } else if (isStandaloneAppMode()) {
      help.textContent =
        "The Box is already running as an installed app. Full screen can still maximize the workspace where supported.";
    } else {
      help.textContent =
        "Windows and supported tablets use browser full screen. Phones use the safest available full-screen mode.";
    }
  }

  updateAppViewportHeight();

  // Recalculate open-window breakpoints after the browser or fallback viewport
  // changes. We intentionally do not alter the user's selected device layout.
  window.requestAnimationFrame(() => {
    document.querySelectorAll(".app-window.open").forEach((windowElement) => {
      updateWindowResponsiveState(windowElement);
      if (!isCompactWindowMode()) {
        clampWindowToDesktop(windowElement);
      }
    });
    renderDesktopStickyNotes();
  });
}

function enterFullscreenFallback() {
  boxFullscreenFallbackActive = true;
  closeLauncher();
  updateFullscreenUi();
}

async function enterBoxFullscreen() {
  const root = document.documentElement;
  if (root.classList.contains("phone-ui")) {
    enterFullscreenFallback();
    return;
  }

  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  const tablet = root.classList.contains("tablet-ui") || getDetectedDeviceLayout().tablet;
  if (!request) {
    if (tablet) {
      showToast("Full screen is unavailable in this tab.");
    } else {
      enterFullscreenFallback();
    }
    return;
  }

  root.classList.add("box-native-fullscreen-preparing");
  closeLauncher();
  try {
    // Request fullscreen directly from the tap, before yielding to a frame.
    if (root.requestFullscreen) {
      await root.requestFullscreen({ navigationUI: "hide" });
    } else {
      await root.webkitRequestFullscreen();
    }
    boxFullscreenFallbackActive = false;
    window.setTimeout(() => {
      updateAppViewportHeight();
      window.dispatchEvent(new Event("resize"));
    }, 120);
  } catch (error) {
    if (tablet) {
      showToast("Your browser couldn’t enter full screen. The desktop is still available.");
    } else {
      boxFullscreenFallbackActive = true;
    }
  } finally {
    root.classList.remove("box-native-fullscreen-preparing");
    updateFullscreenUi();
  }
}

async function exitBoxFullscreen() {
  const nativeElement = getNativeFullscreenElement();
  const exitFullscreen =
    document.exitFullscreen ||
    document.webkitExitFullscreen;

  if (nativeElement && exitFullscreen) {
    try {
      await exitFullscreen.call(document);
    } catch (error) {
      // Continue cleaning up our local state below.
    }
  }

  boxFullscreenFallbackActive = false;
  document.documentElement.classList.remove("box-native-fullscreen-preparing");
  updateFullscreenUi();
}

async function toggleBoxFullscreen() {
  if (isFullscreenActive()) {
    await exitBoxFullscreen();
  } else {
    await enterBoxFullscreen();
  }
}

function handleFullscreenChange() {
  // Escape/F11/system gestures can end native fullscreen without our button.
  const root = document.documentElement;
  root.classList.remove("box-native-fullscreen-preparing");

  if (!getNativeFullscreenElement()) {
    root.classList.remove("box-native-fullscreen");
  }

  updateFullscreenUi();

  if (deskClockDeskModeActive) {
    updateDeskClock();
  }
}



const COMMAND_PALETTE_APPS = [
  { app: "dashboard", icon: "⌂", label: "Home", keywords: "dashboard today home command center" },
  { app: "tasks", icon: "✓", label: "Tasks", keywords: "tasks todo work checklist kanban" },
  { app: "calendar", icon: "◫", label: "Calendar", keywords: "calendar events dates schedule" },
  { app: "notes", icon: "✎", label: "Notes", keywords: "notes sticky writing" },
  { app: "journal", icon: "☷", label: "Journal", keywords: "journal diary reflection writing" },
  { app: "ourspace", icon: "♥", label: "Our Space", keywords: "plans memories partner dates trips" },
  { app: "documents", icon: "▱", label: "Document Vault", keywords: "files documents vault storage compliance" },
  { app: "memoryframe", icon: "▧", label: "Memory Frame", keywords: "photos pictures slideshow frame desktop widget memories" },
  { app: "projects", icon: "◆", label: "Projects", keywords: "projects outcomes grouped tasks" },
  { app: "favorites", icon: "★", label: "Favorites", keywords: "favorites pinned sticky important" },
  { app: "insights", icon: "⌁", label: "Insights", keywords: "insights analytics progress trends workload dashboard" },
  { app: "routines", icon: "↻", label: "Routines", keywords: "routines recurring habits repeat schedule consistency" },
  { app: "agenda", icon: "≡", label: "Agenda", keywords: "agenda timeline schedule due dates deadlines events plans" },
  { app: "today", icon: "☀", label: "Today", keywords: "today daily planner agenda priorities focus" },
  { app: "weeklyreview", icon: "◷", label: "Weekly Review", keywords: "weekly review planning recap wins overdue upcoming" },
  { app: "workspaces", icon: "▦", label: "Workspaces", keywords: "workspaces context personal tasks projects routines" },
  { app: "activity", icon: "↺", label: "Activity", keywords: "activity timeline history recent changes" },
  { app: "clock", icon: "◷", label: "Desk Clock", keywords: "clock digital desk stationary fullscreen time" },
  { app: "focus", icon: "◉", label: "Focus", keywords: "focus timer pomodoro" },
  { app: "assistant", icon: "◇", label: "Assistant", keywords: "assistant helper" },
  { app: "reminders", icon: "♢", label: "Reminders", keywords: "reminders alerts due expiry" },
  { app: "backup", icon: "↥", label: "Backup", keywords: "backup restore export recovery" },
];

function isCommandPaletteOpen() {
  return $("commandPaletteOverlay")?.classList.contains("open");
}

function getCommandPaletteActions() {
  return [
    {
      key: "action-quick-capture",
      type: "action",
      icon: "＋",
      title: "Quick Capture",
      description: "Capture a Task, Note, Event, Journal entry, or Our Space plan",
      keywords: "new capture add inbox",
      run: () => openQuickCapture()
    },
    {
      key: "action-insights",
      type: "action",
      icon: "⌁",
      title: "Open Insights",
      description: "Review task progress, workload, routines, Projects, and activity trends",
      keywords: "insights analytics progress trends dashboard",
      run: () => openApp("insights")
    },
    {
      key: "action-new-routine",
      type: "action",
      icon: "↻",
      title: "New Routine",
      description: "Create a recurring plan that generates today’s Task",
      keywords: "routine recurring habit repeat schedule new",
      run: () => {
        openApp("routines");
        resetRoutineEditor();
      }
    },
    {
      key: "action-agenda",
      type: "action",
      icon: "≡",
      title: "Open Agenda",
      description: "View overdue work and upcoming tasks, events, plans, and Vault deadlines",
      keywords: "agenda schedule dates deadlines upcoming overdue",
      run: () => openApp("agenda")
    },
    {
      key: "action-today",
      type: "action",
      icon: "☀",
      title: "Open Today",
      description: "See overdue work, today's schedule, priorities, and what comes next",
      keywords: "today daily planner agenda priorities focus",
      run: () => openApp("today")
    },
    {
      key: "action-weekly-review",
      type: "action",
      icon: "◷",
      title: "Open Weekly Review",
      description: "Review wins, overdue work, Projects, routines, and the next 7 days",
      keywords: "weekly review planning recap wins overdue upcoming",
      run: () => openApp("weeklyreview")
    },
    {
      key: "action-workspaces",
      type: "action",
      icon: "▦",
      title: "Open Workspaces",
      description: "Open your Personal task, event, Project, and Routine context",
      keywords: "workspaces contexts personal pharmacy clinic sk",
      run: () => openApp("workspaces")
    },
    {
      key: "action-new-task",
      type: "action",
      icon: "✓",
      title: "New Task",
      description: "Open the Task Composer",
      keywords: "task todo add new",
      run: () => {
        openApp("tasks");
        openTaskModal({ text: "", workspace: "personal", priority: "normal" }, "command");
      }
    },
    {
      key: "action-new-note",
      type: "action",
      icon: "✎",
      title: "New Note",
      description: "Create a blank note",
      keywords: "note sticky writing add new",
      run: () => {
        openApp("notes");
        createNewNoteItem();
      }
    },
    {
      key: "action-new-journal",
      type: "action",
      icon: "☷",
      title: "New Journal Entry",
      description: "Start writing today's journal entry",
      keywords: "journal diary reflection add new",
      run: () => {
        openApp("journal");
        newJournalEntry();
      }
    },
    {
      key: "action-new-plan",
      type: "action",
      icon: "♥",
      title: "New Our Space Plan",
      description: "Start a new shared plan",
      keywords: "our space plan date trip memory add new",
      run: () => {
        openApp("ourspace");
        resetOurSpaceEditor();
        $("ourSpaceTitle").focus();
      }
    },
    {
      key: "action-theme",
      type: "action",
      icon: "☾",
      title: "Toggle Theme",
      description: "Switch between dark and light appearance",
      keywords: "theme dark light appearance",
      run: () => $("themeButton").click()
    },
    {
      key: "action-fullscreen",
      type: "action",
      icon: "⛶",
      title: "Toggle Full Screen",
      description: "Enter or exit The Box full-screen workspace",
      keywords: "fullscreen full screen immersive",
      run: () => toggleBoxFullscreen()
    },
    {
      key: "action-reminders",
      type: "action",
      icon: "♢",
      title: "Open Reminders",
      description: "Review upcoming task, event, and document reminders",
      keywords: "reminders alerts notifications",
      run: () => openApp("reminders")
    }
  ];
}

function getCommandPaletteContentItems() {
  const items = [];

  tasks.forEach((task) => {
    items.push({
      key: `task-${task.id}`,
      type: "task",
      icon: task.completed ? "✓" : "○",
      title: task.text || "Untitled task",
      description: [
        task.project ? `◆ ${task.project}` : "",
        task.workspace || "personal",
        task.dueDate ? getDashboardTaskDueLabel(task) : ""
      ].filter(Boolean).join(" · "),
      keywords: `${task.text || ""} ${task.details || ""} ${task.project || ""} ${(task.tags || []).join(" ")}`,
      run: () => {
        openApp("tasks");
        openTaskModal(task, "tasks", task.id);
      }
    });
  });

  events.forEach((eventItem) => {
    items.push({
      key: `event-${eventItem.id}`,
      type: "event",
      icon: "◫",
      title: eventItem.title || "Untitled event",
      description: [
        eventItem.date ? formatTaskDate(eventItem.date) : "",
        eventItem.workspace || "personal"
      ].filter(Boolean).join(" · "),
      keywords: `${eventItem.title || ""} ${eventItem.workspace || ""} ${eventItem.date || ""}`,
      run: () => {
        if (eventItem.date) {
          const date = new Date(`${eventItem.date}T00:00:00`);
          shownMonth = date.getMonth();
          shownYear = date.getFullYear();
        }
        openApp("calendar");
        renderCalendar();
        renderEvents();
      }
    });
  });

  noteItems.forEach((note) => {
    items.push({
      key: `note-${note.id}`,
      type: "note",
      icon: note.sticky ? "★" : "✎",
      title: note.title || "Untitled note",
      description: getNotePreview(note, 90),
      keywords: `${note.title || ""} ${note.content || ""}`,
      run: () => {
        openApp("notes");
        selectNoteItem(note.id);
      }
    });
  });

  journalEntries.forEach((entry) => {
    items.push({
      key: `journal-${entry.id}`,
      type: "journal",
      icon: entry.favorite ? "★" : "☷",
      title: entry.title || "Untitled journal entry",
      description: formatJournalDate(entry.entry_date),
      keywords: `${entry.title || ""} ${entry.content || ""} ${(entry.tags || []).join(" ")}`,
      run: () => {
        openApp("journal");
        selectJournalEntry(entry.id, { bypassDirtyCheck: true });
      }
    });
  });

  ourSpacePlans.forEach((plan) => {
    items.push({
      key: `ourspace-${plan.id}`,
      type: "ourspace",
      icon: getOurSpaceCategoryIcon(plan.category),
      title: plan.title || "Untitled plan",
      description: [
        plan.category || "Other",
        getOurSpaceStatusLabel(plan.status),
        plan.place || ""
      ].filter(Boolean).join(" · "),
      keywords: `${plan.title || ""} ${plan.notes || ""} ${plan.favorite_memory || ""} ${plan.place || ""}`,
      run: () => {
        openApp("ourspace");
        selectOurSpacePlan(plan.id);
      }
    });
  });

  documents
    .filter((documentItem) => !documentItem.deleted_at)
    .forEach((documentItem) => {
      items.push({
        key: `file-${documentItem.id}`,
        type: "file",
        icon: getDocumentTypeLabel(documentItem),
        title: documentItem.name || "Untitled file",
        description: [
          documentItem.folder || "Documents",
          formatBytes(Number(documentItem.size_bytes || 0))
        ].filter(Boolean).join(" · "),
        keywords: `${documentItem.name || ""} ${documentItem.folder || ""} ${documentItem.details || ""} ${(getDocumentTags(documentItem) || []).join(" ")}`,
        run: () => {
          openApp("documents");
          openDocumentPreview(documentItem);
        }
      });
    });

  routines.forEach((routine) => {
    const today = getLocalDateKey();
    const dueToday = isRoutineScheduledOnDate(routine, today);
    const todayTask = dueToday ? getRoutineTaskForDate(routine, today) : null;
    items.push({
      key: `routine-${routine.id}`,
      type: "routine",
      icon: "↻",
      title: routine.title || "Untitled routine",
      description: `${getRoutineScheduleLabel(routine)} · ${routine.workspace}${dueToday ? todayTask?.completed ? " · Done today" : " · Due today" : ""}`,
      keywords: `${routine.title || ""} ${routine.details || ""} ${routine.project || ""} ${routine.workspace || ""} ${getRoutineScheduleLabel(routine)}`,
      run: () => {
        openApp("routines");
        selectRoutine(routine.id);
      }
    });
  });


  getProjectRecords().forEach((project) => {
    items.push({
      key: `project-${project.key}`,
      type: "project",
      icon: "◆",
      title: project.name,
      description: `${project.open} open · ${project.progress}% complete`,
      keywords: `${project.name} ${project.tasks.map((task) => task.text).join(" ")}`,
      run: () => {
        selectedProjectName = project.name;
        openApp("projects");
        renderProjectsHub();
      }
    });
  });


  return items;
}

function getCommandPaletteTypeLabel(type) {
  return {
    app: "App",
    action: "Action",
    task: "Task",
    goal: "Goal",
    routine: "Routine",
    event: "Event",
    note: "Note",
    journal: "Journal",
    ourspace: "Our Space",
    file: "File",
    project: "Project",
    goal: "Goal",
    routine: "Routine",
    finance: "Finance"
  }[type] || "Result";
}

function getCommandPaletteItems(query = "") {
  const normalizedQuery = String(query || "").trim().toLocaleLowerCase();

  const apps = COMMAND_PALETTE_APPS
    .filter((app) => document.querySelector(`[data-app-window="${app.app}"]`))
    .map((app) => ({
      key: `app-${app.app}`,
      type: "app",
      icon: app.icon,
      title: app.label,
      description: "Open app",
      keywords: `${app.label} ${app.keywords}`,
      run: () => openApp(app.app)
    }));

  const actions = getCommandPaletteActions();
  const content = getCommandPaletteContentItems();

  const source = normalizedQuery
    ? [...actions, ...apps, ...content]
    : [...actions.slice(0, 5), ...apps.slice(0, 10)];

  if (!normalizedQuery) return source.slice(0, 18);

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  return source
    .map((item) => {
      const haystack =
        `${item.title} ${item.description || ""} ${item.keywords || ""} ${getCommandPaletteTypeLabel(item.type)}`
          .toLocaleLowerCase();

      let score = 0;
      tokens.forEach((token) => {
        if (item.title.toLocaleLowerCase().startsWith(token)) score += 14;
        else if (item.title.toLocaleLowerCase().includes(token)) score += 9;
        if (haystack.includes(token)) score += 3;
      });

      if (item.type === "action") score += 2;
      if (item.type === "app") score += 1;

      return { item, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item)
    .slice(0, 36);
}

function renderCommandPalette() {
  const results = $("commandPaletteResults");
  if (!results) return;

  const query = $("commandPaletteInput").value;
  commandPaletteLastQuery = query;
  commandPaletteItems = getCommandPaletteItems(query);

  if (commandPaletteActiveIndex >= commandPaletteItems.length) {
    commandPaletteActiveIndex = Math.max(0, commandPaletteItems.length - 1);
  }

  $("commandPaletteSummary").textContent = query.trim()
    ? `${commandPaletteItems.length} result${commandPaletteItems.length === 1 ? "" : "s"}`
    : "Apps, actions, and your content.";

  if (!commandPaletteItems.length) {
    results.innerHTML = `
      <div class="command-palette-empty">
        <span>⌕</span>
        <strong>No matches</strong>
        <p>Try another app, task, note, project, file, or action.</p>
      </div>
    `;
    return;
  }

  results.innerHTML = commandPaletteItems.map((item, index) => `
    <button class="command-palette-result ${index === commandPaletteActiveIndex ? "active" : ""}"
      type="button"
      role="option"
      aria-selected="${index === commandPaletteActiveIndex ? "true" : "false"}"
      data-command-index="${index}">
      <span class="command-result-icon">${escapeHtml(item.icon || "◇")}</span>
      <span class="command-result-copy">
        <small>${escapeHtml(getCommandPaletteTypeLabel(item.type))}</small>
        <strong>${escapeHtml(item.title)}</strong>
        <p>${escapeHtml(item.description || "Open")}</p>
      </span>
      <span class="command-result-enter" aria-hidden="true">↵</span>
    </button>
  `).join("");

  results.querySelectorAll("[data-command-index]").forEach((button) => {
    button.addEventListener("pointerenter", () => {
      commandPaletteActiveIndex = Number(button.dataset.commandIndex) || 0;
      renderCommandPalette();
    });
    button.addEventListener("click", () => {
      runCommandPaletteItem(Number(button.dataset.commandIndex) || 0);
    });
  });

  const active = results.querySelector(".command-palette-result.active");
  active?.scrollIntoView({ block: "nearest" });
}

function openCommandPalette(initialQuery = "") {
  closeLauncher();

  const overlay = $("commandPaletteOverlay");
  overlay.classList.add("open");
  overlay.setAttribute("aria-hidden", "false");
  document.documentElement.classList.add("command-palette-open");

  $("commandPaletteInput").value = String(initialQuery || "");
  commandPaletteActiveIndex = 0;
  renderCommandPalette();

  window.setTimeout(() => {
    $("commandPaletteInput").focus();
    $("commandPaletteInput").select();
  }, 30);

  if (window.BoxCloud?.isReady() && !documents.length && !documentsLoading) {
    loadDocuments({ silent: true }).then(() => {
      if (isCommandPaletteOpen()) renderCommandPalette();
    });
  }
}

function closeCommandPalette() {
  $("commandPaletteOverlay").classList.remove("open");
  $("commandPaletteOverlay").setAttribute("aria-hidden", "true");
  document.documentElement.classList.remove("command-palette-open");
  $("globalSearch").value = "";
}

function runCommandPaletteItem(index = commandPaletteActiveIndex) {
  const item = commandPaletteItems[index];
  if (!item) return;
  closeCommandPalette();
  item.run();
}

function moveCommandPaletteSelection(direction) {
  if (!commandPaletteItems.length) return;
  commandPaletteActiveIndex =
    (commandPaletteActiveIndex + direction + commandPaletteItems.length) %
    commandPaletteItems.length;
  renderCommandPalette();
}

function getQuickCaptureFirstLine(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean) || "";
}

function getQuickCaptureRemainder(text) {
  const lines = String(text || "").split(/\r?\n/);
  const firstNonEmptyIndex = lines.findIndex((line) => line.trim());
  if (firstNonEmptyIndex < 0) return "";
  return lines
    .slice(firstNonEmptyIndex + 1)
    .join("\n")
    .trim();
}

const QUICK_ADD_WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function parseQuickAdd(text, today = new Date()) {
  const title = getQuickCaptureFirstLine(text);
  const details = getQuickCaptureRemainder(text);
  const match = title.match(/^(.+?)\s+((?:on\s+)?\d{4}-\d{2}-\d{2}|today|tomorrow|(?:(?:on|next)\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\.?$/i);
  if (!match) return { title, details, dueDate: "", plainTitle: title };
  const term = match[2].toLowerCase().replace(/^on\s+/, "");
  let dueDate;
  if (/^\d/.test(term)) {
    dueDate = normalizeTaskFollowUpDate(term);
  } else {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    let offset = 0;
    if (term === "tomorrow") offset = 1;
    else if (term !== "today") {
      const wanted = QUICK_ADD_WEEKDAYS.indexOf(term.replace(/^next\s+/, ""));
      offset = term.startsWith("next ")
        ? 7 - ((day.getDay() + 6) % 7) + ((wanted + 6) % 7)
        : (wanted - day.getDay() + 7) % 7;
    }
    day.setDate(day.getDate() + offset);
    dueDate = getLocalDateKey(day);
  }
  return { title, details, dueDate, plainTitle: dueDate ? match[1].trim() : title };
}

const quickAddDrafts = new Map();

function updateQuickAdd(textId, dateId, previewId, mode = "text") {
  const text = $(textId).value;
  const date = $(dateId);
  let draft = quickAddDrafts.get(textId);
  if (!draft || mode === "reset") draft = { manualDate: false, parsed: parseQuickAdd(text) };
  else if (mode === "text") draft.parsed = parseQuickAdd(text);
  if (mode === "date") draft.manualDate = true;
  if (!draft.manualDate) date.value = draft.parsed.dueDate;
  quickAddDrafts.set(textId, draft);
  const preview = $(previewId);
  preview.textContent = date.value
    ? "Due " + new Date(date.value + "T12:00:00").toLocaleDateString("en-PH", {
        weekday: "short", month: "short", day: "numeric", year: "numeric"
      })
    : "No due date";
}

function quickAddTaskFields(textId, dateId, workspaceId, priorityId, projectId) {
  const raw = $(textId).value;
  const parsed = quickAddDrafts.get(textId)?.parsed || parseQuickAdd(raw);
  const dueDate = $(dateId).value;
  return {
    text: (dueDate ? parsed.plainTitle : parsed.title).slice(0, 180),
    details: parsed.details,
    dueDate,
    workspace: $(workspaceId).value,
    priority: $(priorityId).value,
    project: projectId ? $(projectId).value : ""
  };
}

function bindQuickAddForm(formId, textId, dateId, previewId, workspaceId, priorityId, detailsId, source) {
  const reset = () => {
    $(textId).value = "";
    updateQuickAdd(textId, dateId, previewId, "reset");
  };
  const values = () => quickAddTaskFields(textId, dateId, workspaceId, priorityId);
  $(textId).addEventListener("input", () => updateQuickAdd(textId, dateId, previewId));
  $(dateId).addEventListener("input", () => updateQuickAdd(textId, dateId, previewId, "date"));
  $(formId).addEventListener("submit", event => {
    event.preventDefault();
    const task = values();
    if (!task.text) { $(textId).focus(); return; }
    if (createTask(task)) {
      reset();
      showToast("Task saved");
    }
  });
  $(detailsId).addEventListener("click", () => {
    const task = values();
    if (task.text) openTaskModal(task, source);
    else $(textId).focus();
  });
  updateQuickAdd(textId, dateId, previewId, "reset");
}

function getQuickCaptureAutoTitle(text, fallback = "Untitled") {
  const firstLine = getQuickCaptureFirstLine(text);
  if (!firstLine) return fallback;
  return firstLine.length > 100 ? `${firstLine.slice(0, 99)}…` : firstLine;
}

function setQuickCaptureDestination(destination) {
  const allowed = new Set(["task", "note", "event", "journal", "ourspace"]);
  quickCaptureDestination = allowed.has(destination) ? destination : "task";

  document.querySelectorAll("[data-capture-destination]").forEach((button) => {
    const active = button.dataset.captureDestination === quickCaptureDestination;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });

  document.querySelectorAll("[data-capture-for]").forEach((group) => {
    const destinations = String(group.dataset.captureFor || "").split(/\s+/);
    group.classList.toggle("hidden", !destinations.includes(quickCaptureDestination));
  });

  const dateLabel = $("quickCaptureDateLabel");
  const dateInput = $("quickCaptureDate");
  const saveButton = $("saveQuickCaptureButton");

  const labels = {
    task: "Save now",
    note: "Save note",
    event: "Save event",
    journal: "Save journal entry",
    ourspace: "Save plan"
  };
  saveButton.textContent = labels[quickCaptureDestination];

  if (quickCaptureDestination === "event") {
    dateLabel.innerHTML = "Event date <small>Required</small>";
    dateInput.required = true;
  } else if (quickCaptureDestination === "journal") {
    dateLabel.innerHTML = "Journal date";
    dateInput.required = false;
    if (!dateInput.value) dateInput.value = getLocalDateKey();
  } else if (quickCaptureDestination === "ourspace") {
    dateLabel.innerHTML = "Target date <small>Optional</small>";
    dateInput.required = false;
  } else {
    dateLabel.innerHTML = "Due date <small>Optional</small>";
    dateInput.required = false;
  }
}

function resetQuickCaptureForm() {
  $("quickCaptureForm").reset();
  updateQuickAdd("quickCaptureText", "quickCaptureTaskDate", "quickCaptureTaskPreview", "reset");
  $("quickCaptureWorkspace").value = "personal";
  $("quickCapturePriority").value = "normal";
  $("quickCaptureProject").value = "";
  $("quickCaptureOurSpaceCategory").value = "Date";
  setQuickCaptureDestination("task");
}

function openQuickCapture(destination = "task") {
  closeLauncher();
  resetQuickCaptureForm();
  setQuickCaptureDestination(destination);
  $("quickCaptureOverlay").classList.add("open");
  $("quickCaptureOverlay").setAttribute("aria-hidden", "false");
  document.documentElement.classList.add("quick-capture-open");
  window.setTimeout(() => $("quickCaptureText").focus(), 40);
}

function closeQuickCapture() {
  $("quickCaptureOverlay").classList.remove("open");
  $("quickCaptureOverlay").setAttribute("aria-hidden", "true");
  document.documentElement.classList.remove("quick-capture-open");
}

async function saveQuickCapture() {
  const text = $("quickCaptureText").value.trim();
  if (!text) {
    showToast("Write something first");
    $("quickCaptureText").focus();
    return false;
  }

  const firstLine = getQuickCaptureFirstLine(text);
  const remainder = getQuickCaptureRemainder(text);
  const date = $("quickCaptureDate").value;
  const workspace = $("quickCaptureWorkspace").value;

  if (quickCaptureDestination === "task") {
    const saved = createTask({
      ...quickAddTaskFields("quickCaptureText", "quickCaptureTaskDate", "quickCaptureWorkspace",
        "quickCapturePriority", "quickCaptureProject"),
      status: "todo",
      tags: ["quick-capture"],
      subtasks: [],
      recurrence: { type: "none", days: [] }
    });
    if (!saved) return false;
    showToast("Task captured");
    return true;
  }

  if (quickCaptureDestination === "note") {
    const now = new Date().toISOString();
    const note = normalizeNoteItem({
      id: createNoteItemId(),
      title: getQuickCaptureAutoTitle(text, "Quick Note"),
      content: text,
      sticky: $("quickCaptureSticky").checked,
      createdAt: now,
      updatedAt: now
    });
    noteItems.unshift(note);
    selectedNoteId = note.id;
    persistNoteItems();
    renderNotesCenter();
    renderDashboard();
    showToast(note.sticky ? "Sticky Note captured" : "Note captured");
    return true;
  }

  if (quickCaptureDestination === "event") {
    if (!date) {
      showToast("Choose an event date");
      $("quickCaptureDate").focus();
      return false;
    }
    events.unshift({
      id: Date.now() + Math.random(),
      title: firstLine || text,
      date,
      workspace
    });
    saveJSON(STORAGE.events, events);
    renderAll();
    showToast("Event captured");
    return true;
  }

  if (quickCaptureDestination === "journal") {
    const now = new Date().toISOString();
    const entry = normalizeJournalEntry({
      id: createJournalEntryId(),
      entry_date: date || getJournalToday(),
      entry_time: "",
      title: getQuickCaptureAutoTitle(text, "Journal entry"),
      content: text,
      mood: "",
      tags: ["quick-capture"],
      favorite: $("quickCaptureFavorite").checked,
      created_at: now,
      updated_at: now
    });

    journalEntries.unshift(entry);
    persistJournalEntries({ pendingCloudSync: !window.BoxCloud?.isReady() });
    renderJournalCenter();

    if (window.BoxCloud?.isReady() && window.BoxCloud.saveJournalEntry) {
      const result = await window.BoxCloud.saveJournalEntry(entry);
      if (result?.error) {
        localStorage.setItem(STORAGE.journalPendingSync, "1");
        showToast("Journal captured locally · sync pending");
        return true;
      }
    }

    showToast("Journal entry captured");
    return true;
  }

  if (quickCaptureDestination === "ourspace") {
    const now = new Date().toISOString();
    const plan = normalizeOurSpacePlan({
      id: createOurSpaceId(),
      title: firstLine || text,
      category: $("quickCaptureOurSpaceCategory").value,
      status: date ? "scheduled" : "idea",
      target_date: date,
      place: "",
      estimated_budget: null,
      notes: remainder,
      checklist: [],
      links: [],
      attachments: [],
      favorite: false,
      priority: "medium",
      actual_date: "",
      favorite_memory: "",
      actual_budget: null,
      rating: null,
      created_at: now,
      updated_at: now
    });

    ourSpacePlans.unshift(plan);
    persistOurSpacePlans({ pendingCloudSync: !window.BoxCloud?.isReady() });
    renderOurSpaceCenter();

    if (window.BoxCloud?.isReady() && window.BoxCloud.saveOurSpacePlan) {
      const result = await window.BoxCloud.saveOurSpacePlan(plan);
      if (result?.error) {
        localStorage.setItem(STORAGE.ourSpacePendingSync, "1");
        showToast("Plan captured locally · sync pending");
        return true;
      }
    }

    showToast("Our Space plan captured");
    return true;
  }

  return false;
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function normalizeTaskTags(value) {
  const source = Array.isArray(value) ? value : String(value || "").split(",");
  return Array.from(new Set(source
    .map((tag) => String(tag).trim().replace(/^#/, "").slice(0, 40))
    .filter(Boolean)))
    .slice(0, 20);
}

function normalizeTaskAttachment(value = {}) {
  const documentId = value.documentId || value.document_id || value.id || "";
  if (!documentId) return null;
  return {
    documentId: String(documentId),
    name: String(value.name || "Attached document").trim().slice(0, 240),
    folder: String(value.folder || "Documents").trim().slice(0, 80),
    mimeType: String(value.mimeType || value.mime_type || "").slice(0, 160),
    sizeBytes: Math.max(0, Number(value.sizeBytes ?? value.size_bytes) || 0)
  };
}

function normalizeTaskSubtasks(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({
      id: item?.id || `subtask-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      text: String(item?.text || item || "").trim().slice(0, 240),
      details: String(item?.details || "").trim().slice(0, 2000),
      completed: Boolean(item?.completed),
      attachments: Array.from(new Map(
        (Array.isArray(item?.attachments) ? item.attachments : [])
          .map(normalizeTaskAttachment)
          .filter(Boolean)
          .map((attachment) => [attachment.documentId, attachment])
      ).values()).slice(0, 20)
    }))
    .filter((item) => item.text)
    .slice(0, 50);
}

function normalizeTaskRecurrence(value) {
  const allowed = ["none", "daily", "weekdays", "weekly", "monthly", "custom"];
  const type = allowed.includes(value?.type) ? value.type : "none";
  const days = Array.isArray(value?.days)
    ? Array.from(new Set(value.days.map(Number).filter((day) => day >= 0 && day <= 6))).sort()
    : [];
  return { type, days };
}




function getInsightsBounds(days = insightsRangeDays, previous = false) {
  const end = new Date();
  end.setHours(23, 59, 59, 999);

  if (previous) {
    end.setDate(end.getDate() - Number(days || 30));
  }

  const start = new Date(end);
  start.setDate(start.getDate() - Number(days || 30) + 1);
  start.setHours(0, 0, 0, 0);

  return { start, end };
}

function isInsightsTimestampInRange(value, days = insightsRangeDays, previous = false) {
  const timestamp = getActivityTimestamp(value);
  if (!timestamp) return false;
  const { start, end } = getInsightsBounds(days, previous);
  return timestamp >= start.getTime() && timestamp <= end.getTime();
}

function matchesInsightsWorkspace(value) {
  return insightsWorkspaceFilter === "all" || value === insightsWorkspaceFilter;
}

function getInsightsTaskCompletionItems(previous = false) {
  return tasks.filter((task) =>
    task.completed &&
    matchesInsightsWorkspace(task.workspace || "personal") &&
    isInsightsTimestampInRange(task.updatedAt || task.createdAt, insightsRangeDays, previous)
  );
}

function getInsightsFinanceEntries(previous = false) {
  if (SLIM_MODE) return [];

  return financeEntries.filter((entry) =>
    matchesInsightsWorkspace(entry.workspace || "personal") &&
    isInsightsTimestampInRange(entry.createdAt, insightsRangeDays, previous)
  );
}

function getInsightsActivityWorkspace(item) {
  if (item.type === "tasks") {
    return tasks.find((task) => String(task.id) === String(item.id))?.workspace || "";
  }
  if (item.type === "goals") {
    return goals.find((goal) => String(goal.id) === String(item.id))?.workspace || "";
  }
  if (item.type === "routines") {
    return routines.find((routine) => String(routine.id) === String(item.id))?.workspace || "";
  }
  if (item.type === "finance") {
    return financeEntries.find((entry) => String(entry.id) === String(item.id))?.workspace || "";
  }
  return "";
}

function getInsightsActivityItems(previous = false) {
  return getActivityItems().filter((item) => {
    if (!isInsightsTimestampInRange(item.timestamp, insightsRangeDays, previous)) return false;
    if (insightsWorkspaceFilter === "all") return true;
    return getInsightsActivityWorkspace(item) === insightsWorkspaceFilter;
  });
}

function getInsightsGoals() {
  if (SLIM_MODE) return [];
  return goals.filter((goal) => matchesInsightsWorkspace(goal.workspace || "personal"));
}

function getInsightsActiveGoals() {
  return getInsightsGoals().filter((goal) =>
    !["completed", "paused"].includes(getGoalDerivedStatus(goal))
  );
}

function getInsightsRoutines() {
  return routines.filter((routine) =>
    routine.state === "active" &&
    matchesInsightsWorkspace(routine.workspace || "personal")
  );
}

function getInsightsProjects() {
  return getProjectRecords().filter((project) =>
    insightsWorkspaceFilter === "all" ||
    project.workspaces.includes(insightsWorkspaceFilter)
  );
}

function getInsightsRoutineStats(routine) {
  const { start, end } = getInsightsBounds();
  let scheduled = 0;
  let completed = 0;
  const cursor = new Date(start);

  while (cursor <= end) {
    const key = getAgendaDateKey(cursor);
    if (isRoutineScheduledOnDate(routine, key)) {
      scheduled += 1;
      if (getRoutineTaskForDate(routine, key)?.completed) completed += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    scheduled,
    completed,
    rate: scheduled ? Math.round((completed / scheduled) * 100) : 0
  };
}

function getInsightsRoutineSummary() {
  const items = getInsightsRoutines().map((routine) => ({
    routine,
    stats: getInsightsRoutineStats(routine)
  }));

  const scheduled = items.reduce((sum, item) => sum + item.stats.scheduled, 0);
  const completed = items.reduce((sum, item) => sum + item.stats.completed, 0);

  return {
    items,
    scheduled,
    completed,
    rate: scheduled ? Math.round((completed / scheduled) * 100) : 0
  };
}

function getInsightsDeltaLabel(current, previous, { money = false } = {}) {
  const difference = Number(current || 0) - Number(previous || 0);
  if (!difference) return "No change vs previous";

  const prefix = difference > 0 ? "+" : "−";
  const absolute = Math.abs(difference);

  return money
    ? `${prefix}${formatMoney(absolute)} vs previous`
    : `${prefix}${absolute} vs previous`;
}

function getInsightsCompletionBuckets() {
  const days = Number(insightsRangeDays || 30);
  const bucketSize = days <= 14 ? 1 : days <= 30 ? 3 : 7;
  const { start, end } = getInsightsBounds();
  const completed = getInsightsTaskCompletionItems();
  const buckets = [];

  let cursor = new Date(start);
  while (cursor <= end) {
    const bucketStart = new Date(cursor);
    const bucketEnd = new Date(cursor);
    bucketEnd.setDate(bucketEnd.getDate() + bucketSize - 1);
    if (bucketEnd > end) bucketEnd.setTime(end.getTime());
    bucketEnd.setHours(23, 59, 59, 999);

    const count = completed.filter((task) => {
      const timestamp = getActivityTimestamp(task.updatedAt || task.createdAt);
      return timestamp >= bucketStart.getTime() && timestamp <= bucketEnd.getTime();
    }).length;

    buckets.push({
      start: new Date(bucketStart),
      end: new Date(bucketEnd),
      count
    });

    cursor = new Date(bucketEnd);
    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(0, 0, 0, 0);
  }

  return buckets;
}

function formatInsightsBucketLabel(bucket) {
  const start = bucket.start.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric"
  });
  const end = bucket.end.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric"
  });
  return getAgendaDateKey(bucket.start) === getAgendaDateKey(bucket.end)
    ? start
    : `${start}–${end}`;
}

function openInsightsWorkspace(workspaceKey) {
  selectedWorkspaceHub = workspaceKey;
  openApp("workspaces");
  renderWorkspacesHub();
}

function openInsightsGoalStatus(status) {
  goalWorkspaceFilter = insightsWorkspaceFilter;
  goalStatusFilter = status;
  openApp("goals");
  renderGoalsHub();
}

function openInsightsActivitySource(type) {
  activityTypeFilter = type;
  activityRangeFilter = String(insightsRangeDays);
  activitySearchTerm = "";
  openApp("activity");
  renderActivityTimeline();
}

function renderInsights() {
  if (!$("insightsCompletionTrend")) return;

  const rangeLabel = `Last ${insightsRangeDays} days`;
  const workspaceLabel = insightsWorkspaceFilter === "all"
    ? "All workspaces"
    : getWorkspaceHubDefinition(insightsWorkspaceFilter).label;

  $("insightsRangeFilter").value = String(insightsRangeDays);
  $("insightsWorkspaceFilter").value = insightsWorkspaceFilter;
  $("insightsRangeLabel").textContent = `${rangeLabel} · ${workspaceLabel}`;

  const currentCompleted = getInsightsTaskCompletionItems();
  const previousCompleted = getInsightsTaskCompletionItems(true);
  const currentActivity = getInsightsActivityItems();
  const previousActivity = getInsightsActivityItems(true);
  const currentFinance = getInsightsFinanceEntries();
  const previousFinance = getInsightsFinanceEntries(true);

  const income = currentFinance
    .filter((entry) => entry.type === "income")
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const expenses = currentFinance
    .filter((entry) => entry.type === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const net = income - expenses;

  const previousIncome = previousFinance
    .filter((entry) => entry.type === "income")
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const previousExpenses = previousFinance
    .filter((entry) => entry.type === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const previousNet = previousIncome - previousExpenses;

  const activeGoals = getInsightsActiveGoals();
  const goalAverage = activeGoals.length
    ? Math.round(
        activeGoals.reduce((sum, goal) => sum + getGoalProgress(goal), 0) /
        activeGoals.length
      )
    : 0;
  const goalStatuses = getInsightsGoals().map((goal) => getGoalDerivedStatus(goal));
  const atRiskGoalCount = goalStatuses.filter((status) => status === "at-risk").length;

  const routineSummary = getInsightsRoutineSummary();

  $("insightsCompletedCount").textContent = String(currentCompleted.length);
  $("insightsCompletedDelta").textContent =
    getInsightsDeltaLabel(currentCompleted.length, previousCompleted.length);

  $("insightsActivityCount").textContent = String(currentActivity.length);
  $("insightsActivityDelta").textContent =
    getInsightsDeltaLabel(currentActivity.length, previousActivity.length);

  $("insightsFinanceNet").textContent = formatMoney(net);
  $("insightsFinanceDelta").textContent =
    getInsightsDeltaLabel(net, previousNet, { money: true });

  $("insightsGoalAverage").textContent = `${goalAverage}%`;
  $("insightsGoalHealth").textContent = activeGoals.length
    ? `${atRiskGoalCount} at risk · ${activeGoals.length} active`
    : "No active goals";

  $("insightsRoutineRate").textContent = `${routineSummary.rate}%`;
  $("insightsRoutineMeta").textContent = routineSummary.scheduled
    ? `${routineSummary.completed}/${routineSummary.scheduled} scheduled days`
    : "No scheduled days";

  $("insightsIncome").textContent = formatMoney(income);
  $("insightsExpenses").textContent = formatMoney(expenses);
  $("insightsNet").textContent = formatMoney(net);

  // Completion trend
  const buckets = getInsightsCompletionBuckets();
  const maxBucket = Math.max(1, ...buckets.map((bucket) => bucket.count));
  $("insightsTrendSummary").textContent = currentCompleted.length
    ? `${currentCompleted.length} completed-task update${currentCompleted.length === 1 ? "" : "s"}`
    : "No completion activity";

  $("insightsCompletionTrend").innerHTML = buckets.map((bucket) => {
    const height = Math.round((bucket.count / maxBucket) * 100);
    return `
      <div class="insights-trend-column" title="${escapeHtml(formatInsightsBucketLabel(bucket))}: ${bucket.count}">
        <span>${bucket.count || ""}</span>
        <div><i style="height:${height}%"></i></div>
        <small>${escapeHtml(formatInsightsBucketLabel(bucket))}</small>
      </div>
    `;
  }).join("");

  // Workspace pressure
  const today = getLocalDateKey();
  const workspaceRows = WORKSPACE_HUB_DEFINITIONS
    .filter((definition) =>
      insightsWorkspaceFilter === "all" || definition.key === insightsWorkspaceFilter
    )
    .map((definition) => {
      const data = getWorkspaceHubData(definition.key);
      const overdue = data.openTasks.filter((task) => task.dueDate && task.dueDate < today).length;
      return { definition, data, overdue };
    });

  $("insightsWorkspaceList").innerHTML = workspaceRows.map(({ definition, data, overdue }) => `
    <button class="insights-list-row workspace" type="button"
      data-insights-workspace="${escapeHtml(definition.key)}">
      <span class="insights-row-icon">${escapeHtml(definition.icon)}</span>
      <span class="insights-row-copy">
        <strong>${escapeHtml(definition.label)}</strong>
        <small>${data.openTasks.length} open · ${data.urgentTasks.length} urgent · ${overdue} overdue</small>
      </span>
      <span class="insights-row-value">${data.activeGoals.length}G · ${data.activeRoutines.length}R</span>
    </button>
  `).join("");

  $("insightsWorkspaceList").querySelectorAll("[data-insights-workspace]").forEach((button) => {
    button.addEventListener("click", () =>
      openInsightsWorkspace(button.dataset.insightsWorkspace)
    );
  });

  // Goal health
  const goalHealthRows = [
    ["on-track", "On track"],
    ["at-risk", "At risk"],
    ["paused", "Paused"],
    ["completed", "Completed"]
  ].map(([status, label]) => ({
    status,
    label,
    count: goalStatuses.filter((value) => value === status).length
  }));

  const maxGoalHealth = Math.max(1, ...goalHealthRows.map((row) => row.count));
  $("insightsGoalHealthList").innerHTML = goalHealthRows.map((row) => `
    <button class="insights-health-row ${escapeHtml(row.status)}" type="button"
      data-insights-goal-status="${escapeHtml(row.status)}">
      <span><strong>${escapeHtml(row.label)}</strong><small>${row.count} goal${row.count === 1 ? "" : "s"}</small></span>
      <span class="insights-mini-track"><i style="width:${Math.round((row.count / maxGoalHealth) * 100)}%"></i></span>
      <b>${row.count}</b>
    </button>
  `).join("");

  $("insightsGoalHealthList").querySelectorAll("[data-insights-goal-status]").forEach((button) => {
    button.addEventListener("click", () =>
      openInsightsGoalStatus(button.dataset.insightsGoalStatus)
    );
  });

  // Routine consistency
  const routineRows = routineSummary.items
    .sort((a, b) => {
      if (a.stats.rate !== b.stats.rate) return a.stats.rate - b.stats.rate;
      return a.routine.title.localeCompare(b.routine.title);
    })
    .slice(0, 7);

  $("insightsRoutineEmpty").hidden = routineRows.length > 0;
  $("insightsRoutineList").innerHTML = routineRows.map(({ routine, stats }) => `
    <button class="insights-list-row routine" type="button"
      data-insights-routine="${escapeHtml(routine.id)}">
      <span class="insights-row-icon">↻</span>
      <span class="insights-row-copy">
        <strong>${escapeHtml(routine.title)}</strong>
        <small>${stats.completed}/${stats.scheduled} scheduled · ${escapeHtml(routine.workspace)}</small>
        <span class="insights-mini-track"><i style="width:${stats.rate}%"></i></span>
      </span>
      <span class="insights-row-value">${stats.rate}%</span>
    </button>
  `).join("");

  $("insightsRoutineList").querySelectorAll("[data-insights-routine]").forEach((button) => {
    button.addEventListener("click", () => {
      openApp("routines");
      selectRoutine(button.dataset.insightsRoutine);
    });
  });

  // Project portfolio
  const projectRows = getInsightsProjects()
    .sort((a, b) => {
      if (a.urgent !== b.urgent) return b.urgent - a.urgent;
      if (a.progress !== b.progress) return a.progress - b.progress;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 7);

  $("insightsProjectEmpty").hidden = projectRows.length > 0;
  $("insightsProjectList").innerHTML = projectRows.map((project) => `
    <button class="insights-list-row project" type="button"
      data-insights-project="${escapeHtml(project.name)}">
      <span class="insights-row-icon">◆</span>
      <span class="insights-row-copy">
        <strong>${escapeHtml(project.name)}</strong>
        <small>${project.open} open · ${project.urgent} urgent · ${project.done}/${project.total} done</small>
        <span class="insights-mini-track"><i style="width:${project.progress}%"></i></span>
      </span>
      <span class="insights-row-value">${project.progress}%</span>
    </button>
  `).join("");

  $("insightsProjectList").querySelectorAll("[data-insights-project]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedProjectName = button.dataset.insightsProject;
      openApp("projects");
      renderProjectsHub();
    });
  });

  // Activity source mix
  const activityCounts = new Map();
  currentActivity.forEach((item) => {
    activityCounts.set(item.type, (activityCounts.get(item.type) || 0) + 1);
  });

  const activityRows = Array.from(activityCounts.entries())
    .sort((a, b) => b[1] - a[1]);

  const maxActivity = Math.max(1, ...activityRows.map(([, count]) => count));
  $("insightsActivityEmpty").hidden = activityRows.length > 0;
  $("insightsActivityMix").innerHTML = activityRows.map(([type, count]) => `
    <button class="insights-bar-row" type="button"
      data-insights-activity-type="${escapeHtml(type)}">
      <span>${escapeHtml(getActivityTypeLabel(type))}</span>
      <span class="insights-bar-track"><i style="width:${Math.round((count / maxActivity) * 100)}%"></i></span>
      <strong>${count}</strong>
    </button>
  `).join("");

  $("insightsActivityMix").querySelectorAll("[data-insights-activity-type]").forEach((button) => {
    button.addEventListener("click", () =>
      openInsightsActivitySource(button.dataset.insightsActivityType)
    );
  });

  // Pressure
  const openTasks = tasks.filter((task) =>
    !task.completed &&
    matchesInsightsWorkspace(task.workspace || "personal")
  );
  const nextWeek = new Date(`${today}T00:00:00`);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const nextWeekKey = getAgendaDateKey(nextWeek);

  $("insightsOverdueTasks").textContent = String(
    openTasks.filter((task) => task.dueDate && task.dueDate < today).length
  );
  $("insightsDueSoonTasks").textContent = String(
    openTasks.filter((task) =>
      task.dueDate &&
      task.dueDate >= today &&
      task.dueDate <= nextWeekKey
    ).length
  );
  $("insightsAtRiskGoals").textContent = String(atRiskGoalCount);
  $("insightsUrgentTasks").textContent = String(
    openTasks.filter((task) => task.priority === "urgent").length
  );
}

function createRoutineId() {
  if (window.crypto?.randomUUID) return `routine-${window.crypto.randomUUID()}`;
  return `routine-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isRoutineCloudRecord(record) {
  return Boolean(record && typeof record === "object" && record.recordType === "routine");
}

function extractRoutineFromCloudRecord(record) {
  if (!isRoutineCloudRecord(record)) return record;
  return record.routine && typeof record.routine === "object" ? record.routine : record;
}

function normalizeRoutineDays(value) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(
    value.map(Number).filter((day) => day >= 0 && day <= 6)
  )).sort();
}

function normalizeRoutine(routine = {}) {
  const now = new Date().toISOString();
  const scheduleType = ["daily", "weekdays", "weekly", "custom"].includes(routine.scheduleType || routine.schedule_type)
    ? (routine.scheduleType || routine.schedule_type)
    : "daily";
  let days = normalizeRoutineDays(routine.days);
  if (scheduleType === "weekly" && !days.length) days = [new Date().getDay()];
  if (scheduleType === "custom" && !days.length) days = [1, 2, 3, 4, 5];

  return {
    id: String(routine.id || createRoutineId()),
    title: String(routine.title || "Untitled routine").trim().slice(0, 180),
    workspace: ["personal", "pharmacy", "clinic", "sk"].includes(routine.workspace)
      ? routine.workspace
      : "personal",
    state: routine.state === "paused" ? "paused" : "active",
    scheduleType,
    days,
    preferredTime: /^\d{2}:\d{2}$/.test(routine.preferredTime || routine.preferred_time || "")
      ? String(routine.preferredTime || routine.preferred_time).slice(0, 5)
      : "",
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(routine.startDate || routine.start_date || "")
      ? String(routine.startDate || routine.start_date).slice(0, 10)
      : getLocalDateKey(),
    priority: ["normal", "important", "urgent"].includes(routine.priority)
      ? routine.priority
      : "normal",
    project: String(routine.project || "").trim().replace(/\s+/g, " ").slice(0, 80),
    details: String(routine.details || "").slice(0, 5000),
    createdAt: routine.createdAt || routine.created_at || now,
    updatedAt: routine.updatedAt || routine.updated_at || routine.createdAt || routine.created_at || now
  };
}

function normalizeRoutines(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map(normalizeRoutine)
    .filter((routine) => {
      if (!routine.id || seen.has(routine.id)) return false;
      seen.add(routine.id);
      return true;
    })
    .slice(0, 500);
}

function routineToCloudRecord(routine) {
  const normalized = normalizeRoutine(routine);
  return {
    id: normalized.id,
    recordType: "routine",
    routine: normalized
  };
}

function getRoutineScheduleLabel(routine) {
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  if (routine.scheduleType === "daily") return "Daily";
  if (routine.scheduleType === "weekdays") return "Weekdays";
  if (routine.scheduleType === "weekly") {
    return `Weekly · ${dayNames[routine.days[0] ?? 1]}`;
  }
  return routine.days.length
    ? routine.days.map((day) => dayNames[day]).join(" · ")
    : "Custom";
}

function isRoutineScheduledOnDate(routine, dateKey) {
  if (routine.state !== "active") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || "")) return false;
  if (routine.startDate && dateKey < routine.startDate) return false;

  const date = new Date(`${dateKey}T00:00:00`);
  const day = date.getDay();

  if (routine.scheduleType === "daily") return true;
  if (routine.scheduleType === "weekdays") return day >= 1 && day <= 5;
  if (routine.scheduleType === "weekly") return routine.days.includes(day);
  if (routine.scheduleType === "custom") return routine.days.includes(day);
  return false;
}

function getRoutineTaskId(routine, dateKey) {
  return `routine-task:${routine.id}:${dateKey}`;
}

function getRoutineTaskForDate(routine, dateKey = getLocalDateKey()) {
  const deterministicId = getRoutineTaskId(routine, dateKey);
  return tasks.find((task) =>
    String(task.id) === deterministicId ||
    (String(task.sourceRoutineId || "") === routine.id && task.routineDate === dateKey)
  ) || null;
}

function createRoutineTaskForDate(routine, dateKey, { save = true } = {}) {
  if (!isRoutineScheduledOnDate(routine, dateKey)) return null;

  const existing = getRoutineTaskForDate(routine, dateKey);
  if (existing) return existing;

  const timestamp = new Date().toISOString();
  const task = normalizeTask({
    id: getRoutineTaskId(routine, dateKey),
    text: routine.title,
    details: routine.details,
    dueDate: dateKey,
    workspace: routine.workspace,
    priority: routine.priority,
    project: routine.project,
    status: "todo",
    completed: false,
    tags: ["routine", routine.scheduleType],
    subtasks: [],
    recurrence: { type: "none", days: [] },
    sourceRoutineId: routine.id,
    routineDate: dateKey,
    createdAt: timestamp,
    updatedAt: timestamp
  });

  tasks.unshift(task);
  if (save) saveJSON(STORAGE.tasks, tasks);
  return task;
}

function ensureScheduledRoutineTasks({ silent = false } = {}) {
  const today = getLocalDateKey();
  let created = 0;

  routines.forEach((routine) => {
    if (!isRoutineScheduledOnDate(routine, today)) return;
    if (getRoutineTaskForDate(routine, today)) return;
    createRoutineTaskForDate(routine, today, { save: false });
    created += 1;
  });

  if (created) {
    saveJSON(STORAGE.tasks, tasks);
    if (!silent) {
      showToast(`${created} routine Task${created === 1 ? "" : "s"} prepared for today`);
    }
  }

  return created;
}

function getNextRoutineDate(routine, { afterToday = false, maxDays = 120 } = {}) {
  const start = new Date(`${getLocalDateKey()}T00:00:00`);
  if (afterToday) start.setDate(start.getDate() + 1);

  for (let offset = 0; offset <= maxDays; offset += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + offset);
    const key = getAgendaDateKey(date);
    if (isRoutineScheduledOnDate(routine, key)) return key;
  }

  return "";
}

function getRoutineCurrentStreak(routine) {
  const today = getLocalDateKey();
  let date = new Date(`${today}T00:00:00`);
  const todayTask = getRoutineTaskForDate(routine, today);

  if (isRoutineScheduledOnDate(routine, today) && (!todayTask || !todayTask.completed)) {
    date.setDate(date.getDate() - 1);
  }

  let streak = 0;
  let scheduledChecked = 0;

  for (let offset = 0; offset < 180 && scheduledChecked < 90; offset += 1) {
    const key = getAgendaDateKey(date);
    if (routine.startDate && key < routine.startDate) break;

    if (isRoutineScheduledOnDate(routine, key)) {
      scheduledChecked += 1;
      const task = getRoutineTaskForDate(routine, key);
      if (task?.completed) streak += 1;
      else break;
    }

    date.setDate(date.getDate() - 1);
  }

  return streak;
}

function getRoutineRecentScheduledDays(routine, limit = 7) {
  const rows = [];
  let date = new Date(`${getLocalDateKey()}T00:00:00`);

  for (let offset = 0; offset < 120 && rows.length < limit; offset += 1) {
    const key = getAgendaDateKey(date);
    if (routine.startDate && key < routine.startDate) break;

    if (isRoutineScheduledOnDate(routine, key)) {
      const task = getRoutineTaskForDate(routine, key);
      rows.push({
        date: key,
        completed: Boolean(task?.completed),
        exists: Boolean(task)
      });
    }

    date.setDate(date.getDate() - 1);
  }

  return rows;
}

function getFilteredRoutines() {
  const query = routineSearchTerm.toLocaleLowerCase();

  return [...routines]
    .filter((routine) => {
      if (routineWorkspaceFilter !== "all" && routine.workspace !== routineWorkspaceFilter) return false;
      if (routineStateFilter !== "all" && routine.state !== routineStateFilter) return false;
      if (query) {
        const haystack = `${routine.title} ${routine.details} ${routine.project} ${routine.workspace} ${getRoutineScheduleLabel(routine)}`
          .toLocaleLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.state !== b.state) return a.state === "active" ? -1 : 1;
      const aToday = isRoutineScheduledOnDate(a, getLocalDateKey()) ? 0 : 1;
      const bToday = isRoutineScheduledOnDate(b, getLocalDateKey()) ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      const aTime = a.preferredTime || "99:99";
      const bTime = b.preferredTime || "99:99";
      if (aTime !== bTime) return aTime.localeCompare(bTime);
      return a.title.localeCompare(b.title);
    });
}

function getSelectedRoutine() {
  return routines.find((routine) => routine.id === selectedRoutineId) || null;
}

function setRoutineDayControls(scheduleType, days = []) {
  const inputs = Array.from(document.querySelectorAll("[data-routine-day]"));

  inputs.forEach((input) => {
    const day = Number(input.dataset.routineDay);
    if (scheduleType === "daily") input.checked = true;
    else if (scheduleType === "weekdays") input.checked = day >= 1 && day <= 5;
    else input.checked = days.includes(day);

    input.disabled = ["daily", "weekdays"].includes(scheduleType);
  });

  $("routineDaysHint").textContent =
    scheduleType === "daily"
      ? "Daily routines run every day."
      : scheduleType === "weekdays"
        ? "Weekdays automatically run Monday through Friday."
        : scheduleType === "weekly"
          ? "Choose one day for this weekly routine."
          : "Choose one or more custom days.";
}

function getRoutineDayControlValues() {
  return Array.from(document.querySelectorAll("[data-routine-day]:checked"))
    .map((input) => Number(input.dataset.routineDay));
}

function resetRoutineEditor() {
  selectedRoutineId = null;
  $("routineForm").reset();
  $("routineWorkspace").value = "personal";
  $("routineState").value = "active";
  $("routineScheduleType").value = "daily";
  $("routinePriority").value = "normal";
  $("routineStartDate").value = getLocalDateKey();
  $("routineEditorMode").textContent = "NEW ROUTINE";
  $("routineEditorHeading").textContent = "Build a repeatable plan";
  $("deleteRoutineButton").disabled = true;
  setRoutineDayControls("daily", []);
  renderRoutineEditorSupport();
  renderRoutinesList();
  window.setTimeout(() => $("routineTitle")?.focus(), 20);
}

function selectRoutine(routineId) {
  const routine = routines.find((item) => item.id === routineId);
  if (!routine) return;

  selectedRoutineId = routine.id;
  $("routineTitle").value = routine.title;
  $("routineWorkspace").value = routine.workspace;
  $("routineState").value = routine.state;
  $("routineScheduleType").value = routine.scheduleType;
  $("routinePreferredTime").value = routine.preferredTime || "";
  $("routineStartDate").value = routine.startDate || getLocalDateKey();
  $("routinePriority").value = routine.priority;
  $("routineProject").value = routine.project || "";
  $("routineDetails").value = routine.details || "";
  $("routineEditorMode").textContent = "EDIT ROUTINE";
  $("routineEditorHeading").textContent = routine.title;
  $("deleteRoutineButton").disabled = false;

  setRoutineDayControls(routine.scheduleType, routine.days);
  renderRoutineEditorSupport();
  renderRoutinesList();
}

function getRoutineEditorDraft() {
  const scheduleType = $("routineScheduleType").value;
  let days = getRoutineDayControlValues();
  if (scheduleType === "daily") days = [0, 1, 2, 3, 4, 5, 6];
  if (scheduleType === "weekdays") days = [1, 2, 3, 4, 5];
  if (scheduleType === "weekly" && days.length > 1) days = [days[0]];

  return normalizeRoutine({
    id: selectedRoutineId || createRoutineId(),
    title: $("routineTitle").value.trim(),
    workspace: $("routineWorkspace").value,
    state: $("routineState").value,
    scheduleType,
    days,
    preferredTime: $("routinePreferredTime").value,
    startDate: $("routineStartDate").value || getLocalDateKey(),
    priority: $("routinePriority").value,
    project: $("routineProject").value.trim(),
    details: $("routineDetails").value.trim(),
    createdAt: getSelectedRoutine()?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}

function renderRoutineProjectOptions() {
  const datalist = $("routineProjectOptions");
  if (!datalist) return;
  datalist.innerHTML = getProjectRecords()
    .map((project) => `<option value="${escapeHtml(project.name)}"></option>`)
    .join("");
}

function renderRoutineTodayCard() {
  const card = $("routineTodayTaskCard");
  if (!card) return;

  const routine = selectedRoutineId ? getSelectedRoutine() : null;
  if (!routine) {
    $("routineTodayBadge").textContent = "Not due today";
    $("routineTodayBadge").className = "routine-today-badge";
    $("routineStreakValue").textContent = "0-day streak";
    $("routineTodayTaskStatus").textContent = "No Task today";
    $("routineTodayTaskTitle").textContent = "Save this routine to activate today’s Task.";
    $("routineTodayTaskMeta").textContent = "Generated Tasks appear in Tasks, Today, Agenda, and Projects.";
    $("routineOpenTodayTaskButton").disabled = true;
    $("routineCompleteTodayButton").disabled = true;
    card.className = "routine-today-task-card empty";
    return;
  }

  const today = getLocalDateKey();
  const dueToday = isRoutineScheduledOnDate(routine, today);
  const task = getRoutineTaskForDate(routine, today);
  const streak = getRoutineCurrentStreak(routine);

  $("routineStreakValue").textContent = `${streak}-day streak`;

  if (!dueToday) {
    const next = getNextRoutineDate(routine);
    $("routineTodayBadge").textContent = "Not due today";
    $("routineTodayBadge").className = "routine-today-badge";
    $("routineTodayTaskStatus").textContent = next ? `Next · ${formatTaskDate(next)}` : "No upcoming date";
    $("routineTodayTaskTitle").textContent = routine.title;
    $("routineTodayTaskMeta").textContent = getRoutineScheduleLabel(routine);
    $("routineOpenTodayTaskButton").disabled = true;
    $("routineCompleteTodayButton").disabled = true;
    card.className = "routine-today-task-card";
    return;
  }

  $("routineTodayBadge").textContent = task?.completed ? "Done today" : "Due today";
  $("routineTodayBadge").className = `routine-today-badge ${task?.completed ? "done" : "due"}`;
  $("routineTodayTaskStatus").textContent = task?.completed ? "Completed" : "Open Task";
  $("routineTodayTaskTitle").textContent = routine.title;
  $("routineTodayTaskMeta").textContent = [
    routine.preferredTime ? `Preferred ${routine.preferredTime}` : "",
    routine.workspace,
    routine.project ? `◆ ${routine.project}` : ""
  ].filter(Boolean).join(" · ");
  $("routineOpenTodayTaskButton").disabled = !task;
  $("routineCompleteTodayButton").disabled = !task || task.completed;
  $("routineCompleteTodayButton").textContent = task?.completed ? "Completed" : "Complete Today";
  card.className = `routine-today-task-card ${task?.completed ? "done" : "due"}`;
}

function renderRoutineConsistency() {
  const list = $("routineConsistencyList");
  if (!list) return;

  const routine = selectedRoutineId ? getSelectedRoutine() : null;
  if (!routine) {
    list.innerHTML = "";
    $("routineConsistencySummary").textContent = "No history yet";
    return;
  }

  const rows = getRoutineRecentScheduledDays(routine, 7);
  const completed = rows.filter((row) => row.completed).length;
  $("routineConsistencySummary").textContent =
    rows.length ? `${completed}/${rows.length} completed` : "No scheduled history";

  list.innerHTML = rows.map((row) => `
    <div class="routine-consistency-day ${row.completed ? "done" : row.exists ? "open" : "missing"}">
      <strong>${escapeHtml(new Date(`${row.date}T00:00:00`).toLocaleDateString("en-PH", { weekday: "short" }))}</strong>
      <span>${escapeHtml(new Date(`${row.date}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" }))}</span>
      <em>${row.completed ? "✓" : row.exists ? "○" : "–"}</em>
    </div>
  `).join("");
}

function renderRoutineEditorSupport() {
  renderRoutineProjectOptions();
  renderRoutineTodayCard();
  renderRoutineConsistency();
}

function renderRoutinesList() {
  const list = $("routinesList");
  if (!list) return;

  const visible = getFilteredRoutines();
  const today = getLocalDateKey();

  $("routinesVisibleCount").textContent = String(visible.length);
  $("routinesEmptyState").hidden = visible.length > 0;

  list.innerHTML = visible.map((routine) => {
    const dueToday = isRoutineScheduledOnDate(routine, today);
    const task = dueToday ? getRoutineTaskForDate(routine, today) : null;
    const streak = getRoutineCurrentStreak(routine);
    const stateLabel = routine.state === "paused"
      ? "Paused"
      : task?.completed
        ? "Done today"
        : dueToday
          ? "Due today"
          : "Active";

    return `
      <button class="routine-list-card ${routine.id === selectedRoutineId ? "active" : ""} ${routine.state}"
        type="button" data-routine-id="${escapeHtml(routine.id)}">
        <span class="routine-list-icon">↻</span>
        <span class="routine-list-copy">
          <small>${escapeHtml(routine.workspace)} · ${escapeHtml(stateLabel)}</small>
          <strong>${escapeHtml(routine.title)}</strong>
          <span>${escapeHtml(getRoutineScheduleLabel(routine))}${routine.preferredTime ? ` · ${escapeHtml(routine.preferredTime)}` : ""}</span>
        </span>
        <span class="routine-list-streak">${streak}d</span>
      </button>
    `;
  }).join("");

  list.querySelectorAll("[data-routine-id]").forEach((button) => {
    button.addEventListener("click", () => selectRoutine(button.dataset.routineId));
  });
}

function renderRoutinesHub() {
  if (!$("routinesList")) return;

  const today = getLocalDateKey();
  const active = routines.filter((routine) => routine.state === "active");
  const dueToday = active.filter((routine) => isRoutineScheduledOnDate(routine, today));
  const doneToday = dueToday.filter((routine) => getRoutineTaskForDate(routine, today)?.completed);
  const bestStreak = active.reduce(
    (max, routine) => Math.max(max, getRoutineCurrentStreak(routine)),
    0
  );

  $("routinesActiveCount").textContent = String(active.length);
  $("routinesDueTodayCount").textContent = String(dueToday.length);
  $("routinesDoneTodayCount").textContent = String(doneToday.length);
  $("routinesBestStreak").textContent = String(bestStreak);
  $("routinesSearchInput").value = routineSearchTerm;
  $("routinesWorkspaceFilter").value = routineWorkspaceFilter;
  $("routinesStateFilter").value = routineStateFilter;

  renderRoutinesList();
  renderRoutineEditorSupport();
}

function saveRoutineFromEditor() {
  const title = $("routineTitle").value.trim();
  if (!title) {
    showToast("Enter a routine title");
    $("routineTitle").focus();
    return false;
  }

  const draft = getRoutineEditorDraft();
  if (["weekly", "custom"].includes(draft.scheduleType) && !draft.days.length) {
    showToast("Choose at least one routine day");
    return false;
  }

  const existingIndex = routines.findIndex((routine) => routine.id === selectedRoutineId);
  if (existingIndex >= 0) {
    draft.createdAt = routines[existingIndex].createdAt;
    routines[existingIndex] = draft;
  } else {
    routines.unshift(draft);
  }

  selectedRoutineId = draft.id;
  saveJSON(STORAGE.tasks, tasks);
  ensureScheduledRoutineTasks({ silent: true });
  renderAll();
  selectRoutine(draft.id);
  showToast(existingIndex >= 0 ? "Routine updated" : "Routine created");
  return true;
}

function deleteSelectedRoutine() {
  const routine = getSelectedRoutine();
  if (!routine) return;

  if (!window.confirm(
    `Delete routine “${routine.title}”? Existing generated Tasks will be kept.`
  )) return;

  routines = routines.filter((item) => item.id !== routine.id);
  saveJSON(STORAGE.tasks, tasks);
  resetRoutineEditor();
  renderAll();
  showToast("Routine deleted; existing Tasks were kept");
}

function openSelectedRoutineTodayTask() {
  const routine = getSelectedRoutine();
  if (!routine) return;
  const task = getRoutineTaskForDate(routine, getLocalDateKey());
  if (!task) return;

  openApp("tasks");
  openTaskModal(task, "routines", task.id);
}

function completeSelectedRoutineToday() {
  const routine = getSelectedRoutine();
  if (!routine) return;

  let task = getRoutineTaskForDate(routine, getLocalDateKey());
  if (!task && isRoutineScheduledOnDate(routine, getLocalDateKey())) {
    task = createRoutineTaskForDate(routine, getLocalDateKey());
  }
  if (!task || task.completed) return;

  setTaskStatus(task, "done");
  renderRoutinesHub();
  showToast("Routine completed for today");
}

function getWeeklyRoutineStats(routine) {
  const { start, end } = getWeeklyReviewBounds();
  let scheduled = 0;
  let completed = 0;
  const cursor = new Date(start);

  while (cursor <= end) {
    const key = getAgendaDateKey(cursor);
    if (isRoutineScheduledOnDate(routine, key)) {
      scheduled += 1;
      if (getRoutineTaskForDate(routine, key)?.completed) completed += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return { scheduled, completed };
}

function createGoalId() {
  if (window.crypto?.randomUUID) return `goal-${window.crypto.randomUUID()}`;
  return `goal-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isGoalCloudRecord(record) {
  return Boolean(record && typeof record === "object" && record.recordType === "goal");
}

function extractGoalFromCloudRecord(record) {
  if (!isGoalCloudRecord(record)) return record;
  return record.goal && typeof record.goal === "object" ? record.goal : record;
}

function normalizeGoalMilestones(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map((item, index) => {
      const id = String(item?.id || `milestone-${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`);
      return {
        id,
        text: String(item?.text || "").trim().slice(0, 180),
        targetDate: /^\d{4}-\d{2}-\d{2}$/.test(item?.targetDate || item?.target_date || "")
          ? String(item.targetDate || item.target_date).slice(0, 10)
          : "",
        completed: Boolean(item?.completed)
      };
    })
    .filter((item) => {
      if (!item.text || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .slice(0, 80);
}

function normalizeGoal(goal = {}) {
  const now = new Date().toISOString();
  const baseStatus = ["active", "paused", "completed"].includes(goal.baseStatus || goal.status)
    ? (goal.baseStatus || goal.status)
    : "active";
  const workspace = ["personal", "pharmacy", "clinic", "sk"].includes(goal.workspace)
    ? goal.workspace
    : "personal";
  const linkedProjects = Array.from(new Set(
    (Array.isArray(goal.linkedProjects) ? goal.linkedProjects : [])
      .map((item) => String(item || "").trim().replace(/\s+/g, " ").slice(0, 80))
      .filter(Boolean)
  )).slice(0, 50);
  const linkedTaskIds = Array.from(new Set(
    (Array.isArray(goal.linkedTaskIds) ? goal.linkedTaskIds : [])
      .map((item) => String(item || "").trim())
      .filter(Boolean)
  )).slice(0, 200);

  return {
    id: String(goal.id || createGoalId()),
    title: String(goal.title || "Untitled goal").trim().slice(0, 180),
    workspace,
    targetDate: /^\d{4}-\d{2}-\d{2}$/.test(goal.targetDate || goal.target_date || "")
      ? String(goal.targetDate || goal.target_date).slice(0, 10)
      : "",
    baseStatus,
    priority: goal.priority === "high" ? "high" : "normal",
    description: String(goal.description || "").slice(0, 12000),
    linkedProjects,
    linkedTaskIds,
    milestones: normalizeGoalMilestones(goal.milestones),
    createdAt: goal.createdAt || goal.created_at || now,
    updatedAt: goal.updatedAt || goal.updated_at || goal.createdAt || goal.created_at || now
  };
}

function normalizeGoals(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map(normalizeGoal)
    .filter((goal) => {
      if (!goal.id || seen.has(goal.id)) return false;
      seen.add(goal.id);
      return true;
    })
    .slice(0, 500);
}

function goalToCloudRecord(goal) {
  const normalized = normalizeGoal(goal);
  return {
    id: normalized.id,
    recordType: "goal",
    goal: normalized
  };
}

function getTaskGoalCloudRecords(taskItems = tasks, goalItems = goals, routineItems = routines) {
  return [
    ...taskItems.map((task) => ({ ...task })),
    ...normalizeGoals(goalItems).map(goalToCloudRecord),
    ...normalizeRoutines(routineItems).map(routineToCloudRecord)
  ];
}

function writeTaskGoalLocalRecords() {
  localStorage.setItem(
    STORAGE.tasks,
    JSON.stringify(getTaskGoalCloudRecords(tasks, goals))
  );
}

function persistGoals() {
  goals = normalizeGoals(goals);
  saveJSON(STORAGE.tasks, tasks);
}

function getGoalLinkedTasks(goal) {
  const linkedIds = new Set((goal.linkedTaskIds || []).map(String));
  const linkedProjects = new Set(goal.linkedProjects || []);

  const seen = new Set();
  return tasks.filter((task) => {
    const matches =
      linkedIds.has(String(task.id)) ||
      (task.project && linkedProjects.has(task.project));
    if (!matches || seen.has(String(task.id))) return false;
    seen.add(String(task.id));
    return true;
  });
}

function getGoalProgress(goal) {
  if (goal.baseStatus === "completed") return 100;

  const linkedTasks = getGoalLinkedTasks(goal);
  const milestones = goal.milestones || [];
  const total = linkedTasks.length + milestones.length;
  if (!total) return 0;

  const completed =
    linkedTasks.filter((task) => task.completed).length +
    milestones.filter((milestone) => milestone.completed).length;

  return Math.round((completed / total) * 100);
}

function getGoalDerivedStatus(goal) {
  const progress = getGoalProgress(goal);
  if (goal.baseStatus === "completed" || progress >= 100) return "completed";
  if (goal.baseStatus === "paused") return "paused";

  if (goal.targetDate) {
    const today = getLocalDateKey();
    if (goal.targetDate < today) return "at-risk";

    const due = new Date(`${goal.targetDate}T00:00:00`);
    const now = new Date(`${today}T00:00:00`);
    const days = Math.round((due - now) / 86400000);

    if (days <= 14 && progress < 70) return "at-risk";
  }

  return "on-track";
}

function getGoalStatusLabel(status) {
  return {
    "on-track": "On track",
    "at-risk": "At risk",
    paused: "Paused",
    completed: "Completed"
  }[status] || "On track";
}

function formatGoalTargetDate(value) {
  if (!value) return "No target date";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function getSortedGoals(items = goals) {
  const rank = { "at-risk": 0, "on-track": 1, paused: 2, completed: 3 };
  return [...items].sort((a, b) => {
    const aStatus = getGoalDerivedStatus(a);
    const bStatus = getGoalDerivedStatus(b);
    const statusDiff = (rank[aStatus] ?? 9) - (rank[bStatus] ?? 9);
    if (statusDiff) return statusDiff;

    const aDate = a.targetDate || "9999-12-31";
    const bDate = b.targetDate || "9999-12-31";
    if (aDate !== bDate) return aDate.localeCompare(bDate);

    if (a.priority !== b.priority) return a.priority === "high" ? -1 : 1;
    return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
  });
}

function getFilteredGoals() {
  const query = goalSearchTerm.toLocaleLowerCase();
  return getSortedGoals(goals.filter((goal) => {
    if (goalWorkspaceFilter !== "all" && goal.workspace !== goalWorkspaceFilter) return false;

    const status = getGoalDerivedStatus(goal);
    if (goalStatusFilter !== "all" && status !== goalStatusFilter) return false;

    if (query) {
      const haystack = [
        goal.title,
        goal.description,
        goal.workspace,
        ...(goal.linkedProjects || []),
        ...(goal.milestones || []).map((item) => item.text)
      ].join(" ").toLocaleLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  }));
}

function getSelectedGoal() {
  return goals.find((goal) => goal.id === selectedGoalId) || null;
}

function resetGoalEditor() {
  selectedGoalId = null;
  goalDraftMilestones = [];
  goalDraftLinkedProjects = [];
  goalDraftLinkedTaskIds = [];
  goalTaskPickerSearch = "";

  $("goalForm").reset();
  $("goalWorkspace").value = "personal";
  $("goalBaseStatus").value = "active";
  $("goalPriority").value = "normal";
  $("goalTaskSearchInput").value = "";
  $("goalEditorMode").textContent = "NEW GOAL";
  $("goalEditorHeading").textContent = "Define an outcome";
  $("deleteGoalButton").disabled = true;

  renderGoalEditorSupport();
  renderGoalsList();
  window.setTimeout(() => $("goalTitle")?.focus(), 20);
}

function selectGoal(goalId) {
  const goal = goals.find((item) => item.id === goalId);
  if (!goal) return;

  selectedGoalId = goal.id;
  goalDraftMilestones = normalizeGoalMilestones(goal.milestones);
  goalDraftLinkedProjects = [...goal.linkedProjects];
  goalDraftLinkedTaskIds = [...goal.linkedTaskIds];
  goalTaskPickerSearch = "";

  $("goalTitle").value = goal.title;
  $("goalWorkspace").value = goal.workspace;
  $("goalTargetDate").value = goal.targetDate || "";
  $("goalBaseStatus").value = goal.baseStatus;
  $("goalPriority").value = goal.priority;
  $("goalDescription").value = goal.description || "";
  $("goalTaskSearchInput").value = "";
  $("goalEditorMode").textContent = "EDIT GOAL";
  $("goalEditorHeading").textContent = goal.title || "Goal";
  $("deleteGoalButton").disabled = false;

  renderGoalEditorSupport();
  renderGoalsList();
}

function getGoalEditorDraft() {
  return normalizeGoal({
    id: selectedGoalId || createGoalId(),
    title: $("goalTitle").value.trim(),
    workspace: $("goalWorkspace").value,
    targetDate: $("goalTargetDate").value,
    baseStatus: $("goalBaseStatus").value,
    priority: $("goalPriority").value,
    description: $("goalDescription").value.trim(),
    linkedProjects: goalDraftLinkedProjects,
    linkedTaskIds: goalDraftLinkedTaskIds,
    milestones: goalDraftMilestones,
    createdAt: getSelectedGoal()?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}

function renderGoalProjectPicker() {
  const picker = $("goalProjectPicker");
  if (!picker) return;

  const projects = getProjectRecords();
  $("goalProjectPickerEmpty").hidden = projects.length > 0;
  $("goalProjectLinkCount").textContent =
    `${goalDraftLinkedProjects.length} linked`;

  picker.innerHTML = projects.map((project) => {
    const checked = goalDraftLinkedProjects.includes(project.name);
    return `
      <label class="goal-picker-option ${checked ? "selected" : ""}">
        <input type="checkbox" data-goal-project="${escapeHtml(project.name)}" ${checked ? "checked" : ""}>
        <span>
          <strong>${escapeHtml(project.name)}</strong>
          <small>${project.open} open · ${project.progress}% complete</small>
        </span>
      </label>
    `;
  }).join("");

  picker.querySelectorAll("[data-goal-project]").forEach((input) => {
    input.addEventListener("change", () => {
      const name = input.dataset.goalProject;
      if (input.checked) {
        if (!goalDraftLinkedProjects.includes(name)) goalDraftLinkedProjects.push(name);
      } else {
        goalDraftLinkedProjects = goalDraftLinkedProjects.filter((item) => item !== name);
      }
      renderGoalEditorSupport();
    });
  });
}

function renderGoalTaskPicker() {
  const picker = $("goalTaskPicker");
  if (!picker) return;

  const query = goalTaskPickerSearch.toLocaleLowerCase();
  const visible = [...tasks]
    .filter((task) => {
      if (!query) return true;
      return `${task.text} ${task.details || ""} ${task.project || ""} ${(task.tags || []).join(" ")}`
        .toLocaleLowerCase()
        .includes(query);
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.priority !== b.priority) return a.priority === "urgent" ? -1 : 1;
      return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    })
    .slice(0, 120);

  $("goalTaskPickerEmpty").hidden = visible.length > 0;
  $("goalTaskLinkCount").textContent =
    `${goalDraftLinkedTaskIds.length} linked`;

  picker.innerHTML = visible.map((task) => {
    const id = String(task.id);
    const checked = goalDraftLinkedTaskIds.includes(id);
    return `
      <label class="goal-picker-option task ${checked ? "selected" : ""}">
        <input type="checkbox" data-goal-task="${escapeHtml(id)}" ${checked ? "checked" : ""}>
        <span>
          <strong>${escapeHtml(task.text || "Untitled task")}</strong>
          <small>
            ${escapeHtml(task.workspace || "personal")}
            ${task.project ? ` · ◆ ${escapeHtml(task.project)}` : ""}
            ${task.completed ? " · Done" : ""}
          </small>
        </span>
      </label>
    `;
  }).join("");

  picker.querySelectorAll("[data-goal-task]").forEach((input) => {
    input.addEventListener("change", () => {
      const id = input.dataset.goalTask;
      if (input.checked) {
        if (!goalDraftLinkedTaskIds.includes(id)) goalDraftLinkedTaskIds.push(id);
      } else {
        goalDraftLinkedTaskIds = goalDraftLinkedTaskIds.filter((item) => item !== id);
      }
      renderGoalEditorSupport();
    });
  });
}

function renderGoalMilestones() {
  const list = $("goalMilestoneList");
  if (!list) return;

  $("goalMilestoneCount").textContent =
    `${goalDraftMilestones.length} milestone${goalDraftMilestones.length === 1 ? "" : "s"}`;
  $("goalMilestoneEmpty").hidden = goalDraftMilestones.length > 0;

  list.innerHTML = goalDraftMilestones.map((milestone) => `
    <div class="goal-milestone-row ${milestone.completed ? "completed" : ""}">
      <label>
        <input type="checkbox" data-goal-milestone-toggle="${escapeHtml(milestone.id)}" ${milestone.completed ? "checked" : ""}>
        <span>
          <strong>${escapeHtml(milestone.text)}</strong>
          <small>${milestone.targetDate ? escapeHtml(formatGoalTargetDate(milestone.targetDate)) : "No milestone date"}</small>
        </span>
      </label>
      <button type="button" data-goal-milestone-remove="${escapeHtml(milestone.id)}" aria-label="Remove milestone">✕</button>
    </div>
  `).join("");

  list.querySelectorAll("[data-goal-milestone-toggle]").forEach((input) => {
    input.addEventListener("change", () => {
      const milestone = goalDraftMilestones.find(
        (item) => item.id === input.dataset.goalMilestoneToggle
      );
      if (milestone) milestone.completed = input.checked;
      renderGoalEditorSupport();
    });
  });

  list.querySelectorAll("[data-goal-milestone-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      goalDraftMilestones = goalDraftMilestones.filter(
        (item) => item.id !== button.dataset.goalMilestoneRemove
      );
      renderGoalEditorSupport();
    });
  });
}

function renderGoalEditorProgress() {
  const goal = getGoalEditorDraft();
  const status = getGoalDerivedStatus(goal);
  const progress = getGoalProgress(goal);

  $("goalEditorStatusBadge").textContent = getGoalStatusLabel(status);
  $("goalEditorStatusBadge").className = `goal-status-badge ${status}`;
  $("goalEditorProgress").textContent = `${progress}%`;
  $("goalEditorProgressBar").style.width = `${progress}%`;
}

function renderGoalEditorSupport() {
  renderGoalProjectPicker();
  renderGoalTaskPicker();
  renderGoalMilestones();
  renderGoalEditorProgress();
}

function renderGoalsList() {
  const list = $("goalsList");
  if (!list) return;

  const visible = getFilteredGoals();
  $("goalsVisibleCount").textContent = String(visible.length);
  $("goalsEmptyState").hidden = visible.length > 0;

  list.innerHTML = visible.map((goal) => {
    const status = getGoalDerivedStatus(goal);
    const progress = getGoalProgress(goal);
    return `
      <button class="goal-list-card ${goal.id === selectedGoalId ? "active" : ""} ${escapeHtml(status)}"
        type="button" data-goal-id="${escapeHtml(goal.id)}">
        <span class="goal-list-icon">◎</span>
        <span class="goal-list-copy">
          <small>${escapeHtml(goal.workspace)} · ${escapeHtml(getGoalStatusLabel(status))}</small>
          <strong>${escapeHtml(goal.title)}</strong>
          <span class="goal-list-progress"><i style="width:${progress}%"></i></span>
          <em>${goal.targetDate ? escapeHtml(formatGoalTargetDate(goal.targetDate)) : "No target date"}</em>
        </span>
        <span class="goal-list-percent">${progress}%</span>
      </button>
    `;
  }).join("");

  list.querySelectorAll("[data-goal-id]").forEach((button) => {
    button.addEventListener("click", () => selectGoal(button.dataset.goalId));
  });
}

function renderGoalsHub() {
  if (!$("goalsList")) return;

  const statuses = goals.map((goal) => getGoalDerivedStatus(goal));
  $("goalsActiveCount").textContent = String(
    goals.filter((goal) => !["completed", "paused"].includes(getGoalDerivedStatus(goal))).length
  );
  $("goalsOnTrackCount").textContent = String(statuses.filter((status) => status === "on-track").length);
  $("goalsAtRiskCount").textContent = String(statuses.filter((status) => status === "at-risk").length);
  $("goalsCompletedCount").textContent = String(statuses.filter((status) => status === "completed").length);

  $("goalsSearchInput").value = goalSearchTerm;
  $("goalsWorkspaceFilter").value = goalWorkspaceFilter;
  $("goalsStatusFilter").value = goalStatusFilter;

  renderGoalsList();

  if (selectedGoalId && !getSelectedGoal()) selectedGoalId = null;
  if (selectedGoalId) {
    const goal = getSelectedGoal();
    if (goal && $("goalTitle").value !== goal.title && !$("goalTitle").matches(":focus")) {
      selectGoal(goal.id);
      return;
    }
  }

  renderGoalEditorSupport();
}

function saveGoalFromEditor() {
  const title = $("goalTitle").value.trim();
  if (!title) {
    showToast("Enter a goal title");
    $("goalTitle").focus();
    return false;
  }

  const draft = getGoalEditorDraft();
  const existingIndex = goals.findIndex((goal) => goal.id === selectedGoalId);

  if (existingIndex >= 0) {
    draft.createdAt = goals[existingIndex].createdAt;
    goals[existingIndex] = draft;
  } else {
    goals.unshift(draft);
  }

  selectedGoalId = draft.id;
  persistGoals();
  renderAll();
  selectGoal(draft.id);
  showToast(existingIndex >= 0 ? "Goal updated" : "Goal created");
  return true;
}

function deleteSelectedGoal() {
  const goal = getSelectedGoal();
  if (!goal) return;
  if (!window.confirm(`Delete goal “${goal.title}”? Linked Tasks and Projects will not be deleted.`)) return;

  goals = goals.filter((item) => item.id !== goal.id);
  persistGoals();
  resetGoalEditor();
  renderAll();
  showToast("Goal deleted");
}

function addGoalMilestoneFromControls() {
  const text = $("goalMilestoneText").value.trim();
  if (!text) {
    $("goalMilestoneText").focus();
    return;
  }

  goalDraftMilestones.push({
    id: `milestone-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    text: text.slice(0, 180),
    targetDate: $("goalMilestoneDate").value,
    completed: false
  });

  $("goalMilestoneText").value = "";
  $("goalMilestoneDate").value = "";
  renderGoalEditorSupport();
}

function getGoalFocusCandidate() {
  if (SLIM_MODE) return null;

  return getSortedGoals(
    goals.filter((goal) => !["completed", "paused"].includes(getGoalDerivedStatus(goal)))
  )[0] || null;
}

function normalizeTask(task = {}) {
  const createdAt = task.createdAt || new Date().toISOString();
  const legacyCompleted = Boolean(task.completed);
  const allowedStatuses = ["todo", "in-progress", "waiting", "done"];
  const status = allowedStatuses.includes(task.status)
    ? task.status
    : (legacyCompleted ? "done" : "todo");

  return {
    id: task.id || Date.now() + Math.random(),
    text: task.text || "Untitled task",
    details: typeof task.details === "string"
      ? task.details
      : (typeof task.notes === "string" ? task.notes : ""),
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate || "")
      ? task.dueDate
      : "",
    workspace: task.workspace || "personal",
    priority: task.priority || "normal",
    project: String(task.project || "").trim().replace(/\s+/g, " ").slice(0, 80),
    status,
    followUpDate: status === "waiting" ? normalizeTaskFollowUpDate(task.followUpDate) : "",
    completed: status === "done",
    tags: normalizeTaskTags(task.tags),
    subtasks: normalizeTaskSubtasks(task.subtasks),
    recurrence: normalizeTaskRecurrence(task.recurrence),
    recurrenceSeriesId: task.recurrenceSeriesId || task.id || null,
    nextOccurrenceId: task.nextOccurrenceId || null,
    sourceOccurrenceId: task.sourceOccurrenceId || null,
    sourceRoutineId: task.sourceRoutineId || null,
    routineDate: /^\d{4}-\d{2}-\d{2}$/.test(task.routineDate || "")
      ? task.routineDate
      : "",
    createdAt,
    updatedAt: task.updatedAt || createdAt
  };
}

function normalizeData() {
  tasks = tasks.map(normalizeTask);
  goals = normalizeGoals(goals);
  routines = normalizeRoutines(routines);

  events = events.map((event) => ({
    id: event.id || Date.now() + Math.random(),
    title: event.title || "Untitled event",
    date: event.date || new Date().toISOString().slice(0, 10),
    workspace: event.workspace || "personal"
  }));

  customTemplates = normalizeCustomTemplates(customTemplates);

  financeEntries = financeEntries.map((entry) => ({
    id: entry.id || Date.now() + Math.random(),
    description: entry.description || "Untitled entry",
    amount: Number(entry.amount) || 0,
    type: entry.type || "expense",
    workspace: entry.workspace || "personal",
    createdAt: entry.createdAt || new Date().toISOString()
  }));

  saveJSON(STORAGE.tasks, tasks);
  saveJSON(STORAGE.events, events);
  saveJSON(STORAGE.finance, financeEntries);
}

function updateClock() {
  const now = new Date();
  const hour = now.getHours();

  const greeting =
    hour < 12 ? "Good morning, Lance" :
    hour < 18 ? "Good afternoon, Lance" :
    "Good evening, Lance";

  const dailyQuote = getDailyQuote(now);

  const welcomeDate = now.toLocaleDateString("en-PH", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });
  const systemTime = now.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  });
  const systemDate = now.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric"
  });
  const quoteText = `“${dailyQuote}”`;

  if ($("greeting").textContent !== greeting) $("greeting").textContent = greeting;
  if ($("welcomeMessage").textContent !== quoteText) $("welcomeMessage").textContent = quoteText;
  if ($("welcomeDate").textContent !== welcomeDate) {
    $("welcomeDate").textContent = welcomeDate;
    renderTabletDeadlines();
  }
  if ($("systemTime").textContent !== systemTime) $("systemTime").textContent = systemTime;
  if ($("systemDate").textContent !== systemDate) $("systemDate").textContent = systemDate;

  if (isAppWindowOpen("clock") || deskClockDeskModeActive) {
    updateDeskClock();
  }
}


function getPrimaryNavigationKey(appName = mobileActiveApp) {
  return ["dashboard", "tasks", "calendar", "notes"].includes(appName)
    ? appName
    : "more";
}

function updateMobileNavigation(appName = mobileActiveApp) {
  const mapped = getPrimaryNavigationKey(appName);

  document.querySelectorAll("[data-mobile-nav-app]").forEach((item) => {
    item.classList.toggle("active", item.dataset.mobileNavApp === mapped);
  });
}

function updateDockNavigation(appName = mobileActiveApp) {
  const mapped = getPrimaryNavigationKey(appName);

  document.querySelectorAll("[data-dock-nav-app]").forEach((item) => {
    item.classList.toggle("active", item.dataset.dockNavApp === mapped);
  });
}

function setMobileActiveApp(appName) {
  mobileActiveApp = appName || "dashboard";
  updateMobileNavigation(mobileActiveApp);
  updateDockNavigation(mobileActiveApp);
}

function toggleMobileMoreMenu() {
  const launcher = $("launcher");
  const opening = !launcher.classList.contains("open");
  launcher.classList.toggle("open", opening);

  if (opening) {
    updateMobileNavigation("more");
    updateDockNavigation("more");
  } else {
    updateMobileNavigation(mobileActiveApp);
    updateDockNavigation(mobileActiveApp);
  }
}

function isAppWindowOpen(appName) {
  const windowElement = document.querySelector(`[data-app-window="${appName}"]`);
  return Boolean(
    windowElement &&
    windowElement.classList.contains("open") &&
    !windowElement.classList.contains("minimized")
  );
}

function renderIfAppOpen(appName, renderer) {
  if (!isAppWindowOpen(appName) || typeof renderer !== "function") return;
  renderer();
}

function openApp(appName) {
  if (SLIM_MODE && SLIM_DISABLED_APPS.has(appName)) {
    showToast("This module is disabled in Slim mode");
    closeLauncher();
    return;
  }

  const windowElement = document.querySelector(`[data-app-window="${appName}"]`);
  if (!windowElement) return;

  windowElement.classList.add("open");
  windowElement.classList.remove("minimized");
  updateWindowResponsiveState(windowElement);
  focusWindow(windowElement);

  $("activeAppLabel").textContent =
    appName.charAt(0).toUpperCase() + appName.slice(1);

  setMobileActiveApp(appName);

  updateDockNavigation(appName);

  closeLauncher();

  if (appName === "clock") {
    updateDeskClock();
    updateDeskClockControls();
  }

  if (appName === "memoryframe") {
    renderMemoryFrameManager();
  }

  if (appName === "tasks") renderTasks();

  if (appName === "calendar") {
    renderCalendar();
    renderEvents();
  }

  if (appName === "finance") renderFinance();
  if (appName === "documents") {
    renderDocuments();
    refreshFileDrop();
  }

  if (["pharmacy", "clinic", "sk"].includes(appName)) {
    renderWorkspaceTaskList(appName, $(`${appName}TaskList`));
  }

  if (appName === "documents" && window.BoxCloud?.isReady()) {
    const forceVisibleMobileRefresh =
      document.documentElement.classList.contains("phone-ui");
    loadDocuments({
      silent: forceVisibleMobileRefresh ? false : documents.length > 0
    });
  }

  if (appName === "backup") {
    renderBackupCenter();
  }

  if (appName === "reminders") {
    renderReminderCenter();
  }

  if (appName === "insights") {
    renderInsights();
  }

  if (appName === "routines") {
    ensureScheduledRoutineTasks({ silent: true });
    renderRoutinesHub();
  }

  if (appName === "goals") {
    renderGoalsHub();
  }

  if (appName === "agenda") {
    renderAgenda();
    if (window.BoxCloud?.isReady() && !documents.length && !documentsLoading) {
      loadDocuments({ silent: true }).then(() => renderAgenda());
    }
  }

  if (appName === "today") {
    renderTodayPlanner();
  }

  if (appName === "weeklyreview") {
    renderWeeklyReview();
    if (window.BoxCloud?.isReady() && !documents.length && !documentsLoading) {
      loadDocuments({ silent: true }).then(() => renderWeeklyReview());
    }
  }

  if (appName === "workspaces") {
    renderWorkspacesHub();
  }

  if (appName === "activity") {
    renderActivityTimeline();
    if (window.BoxCloud?.isReady() && !documents.length && !documentsLoading) {
      loadDocuments({ silent: true }).then(() => renderActivityTimeline());
    }
  }

  if (appName === "projects") {
    renderProjectsHub();
  }

  if (appName === "favorites") {
    renderFavoritesHub();
    if (window.BoxCloud?.isReady() && !documents.length && !documentsLoading) {
      loadDocuments({ silent: true }).then(() => renderFavoritesHub());
    }
  }

  if (appName === "dashboard") {
    renderDashboard();
    if (window.BoxCloud?.isReady() && !documents.length && !documentsLoading) {
      loadDocuments({ silent: true }).then(() => renderDashboard());
    }
  }

  if (appName === "notes") {
    renderNotesCenter();
  }

  if (appName === "journal") {
    renderJournalCenter();
  }

  if (appName === "ourspace") {
    renderOurSpaceCenter();
    if (window.BoxCloud?.isReady() && !documents.length) {
      loadDocuments({ silent: true }).then(() => renderOurSpaceCenter());
    }
    syncPendingOurSpaceIfNeeded();
  }

  if (appName === "templates") {
    renderTemplateCenter();
    if (window.BoxCloud?.isReady() && !templatesCloudLoading) {
      loadCustomTemplatesFromCloud({ mergeLocal: true });
    }
    if (window.BoxCloud?.isReady() && !documents.length) {
      loadDocuments({ silent: true });
    }
  }
}

function closeApp(windowElement) {
  windowElement.classList.remove("open", "maximized", "minimized");
  updateMaximizeButton(windowElement);
}

function focusWindow(windowElement) {
  // Taps on controls bubble to the window that already owns focus.
  if (windowElement.classList.contains("active-window") &&
      Number(windowElement.style.zIndex) === topWindowZ) return;

  topWindowZ += 1;
  windowElement.style.zIndex = topWindowZ;

  document.querySelectorAll(".app-window").forEach((item) => {
    item.classList.toggle("active-window", item === windowElement);
  });
}

function isCompactWindowMode() {
  const selectedMode = getViewModePreference();
  if (selectedMode === "mobile") return true;
  if (selectedMode === "tablet" || selectedMode === "windows") return false;

  return (
    document.documentElement.classList.contains("phone-ui") ||
    window.matchMedia("(max-width: 680px)").matches
  );
}

function isTabletUiMode() {
  return document.documentElement.classList.contains("tablet-ui");
}

function prepareTabletUiLayoutMigration() {
  if (!isTabletUiMode()) return;
  if (localStorage.getItem(STORAGE.honorPadUiFix) === "1") return;

  // Older desktop-sized defaults look too small on Android tablets.
  // Reset only the saved window geometry once; no user data is removed.
  localStorage.removeItem(STORAGE.windowLayouts);
  localStorage.setItem(STORAGE.honorPadUiFix, "1");
}

const TABLET_WINDOW_PRESETS = {
  compact: { width: 0.68, height: 0.62, label: "Compact" },
  medium: { width: 0.82, height: 0.74, label: "Medium" },
  large: { width: 0.94, height: 0.86, label: "Large" }
};

function getDesktopSafeArea() {
  const desktopRect = $("desktop").getBoundingClientRect();
  const tablet = isTabletUiMode();
  const marginX = tablet ? 12 : 0;
  const marginTop = tablet ? 10 : 0;
  const marginBottom = tablet ? 18 : 0;

  return {
    desktopRect,
    marginX,
    marginTop,
    marginBottom,
    width: Math.max(0, desktopRect.width - marginX * 2),
    height: Math.max(0, desktopRect.height - marginTop - marginBottom)
  };
}

function getNextTabletPreset(windowElement) {
  const current = windowElement.dataset.windowPreset || "custom";
  if (current === "compact") return "large";
  if (current === "large") return "medium";
  return "compact";
}

function updateWindowSizeButton(windowElement) {
  const button = windowElement.querySelector(".window-size-button");
  if (!button) return;

  const nextPreset = getNextTabletPreset(windowElement);
  const nextLabel = TABLET_WINDOW_PRESETS[nextPreset]?.label || "Compact";
  button.textContent = nextPreset === "large" ? "↗" : "↙";
  button.title = `Set ${nextLabel.toLowerCase()} window size`;
  button.setAttribute("aria-label", button.title);
}

function setTabletWindowPreset(
  windowElement,
  presetName = "medium",
  { announce = false, save = true } = {}
) {
  if (!isTabletUiMode() || isCompactWindowMode()) return;

  const preset = TABLET_WINDOW_PRESETS[presetName] || TABLET_WINDOW_PRESETS.medium;
  const safeArea = getDesktopSafeArea();
  if (!safeArea.width || !safeArea.height) return;

  windowElement.classList.remove("maximized");

  const minWidth = Math.min(360, safeArea.width);
  const minHeight = Math.min(280, safeArea.height);
  const width = Math.min(
    safeArea.width,
    Math.max(minWidth, safeArea.width * preset.width)
  );
  const height = Math.min(
    safeArea.height,
    Math.max(minHeight, safeArea.height * preset.height)
  );
  const left = safeArea.marginX + Math.max(0, (safeArea.width - width) / 2);
  const top = safeArea.marginTop + Math.max(0, (safeArea.height - height) / 2);

  windowElement.style.left = `${left}px`;
  windowElement.style.top = `${top}px`;
  windowElement.style.width = `${width}px`;
  windowElement.style.height = `${height}px`;
  windowElement.dataset.windowPreset = presetName;

  clampWindowToDesktop(windowElement);
  updateMaximizeButton(windowElement);
  updateWindowSizeButton(windowElement);
  updateWindowResponsiveState(windowElement);

  if (save) saveWindowLayout(windowElement);
  if (announce) showToast(`${preset.label} window size`);
}

function cycleTabletWindowPreset(windowElement) {
  const nextPreset = getNextTabletPreset(windowElement);
  setTabletWindowPreset(windowElement, nextPreset, {
    announce: true,
    save: true
  });
  focusWindow(windowElement);
}

function applyTabletDefaultWindowLayout(windowElement) {
  if (!isTabletUiMode() || isCompactWindowMode()) return;
  if (windowElement.classList.contains("maximized")) return;

  const appName = windowElement.dataset.appWindow;
  if (!appName || readWindowLayouts()[appName]) return;

  setTabletWindowPreset(windowElement, "medium", {
    announce: false,
    save: false
  });
}
const WINDOW_LAYOUT_BREAKPOINTS = {
  medium: 900,
  narrow: 700,
  compact: 500,
  short: 520,
  veryShort: 380
};

function updateWindowResponsiveState(windowElement, observedSize = null) {
  if (!windowElement) return;

  const rect = observedSize || windowElement.getBoundingClientRect();
  const width = Number(rect.width) || 0;
  const height = Number(rect.height) || 0;

  windowElement.classList.toggle(
    "window-medium",
    width > 0 && width <= WINDOW_LAYOUT_BREAKPOINTS.medium
  );
  windowElement.classList.toggle(
    "window-narrow",
    width > 0 && width <= WINDOW_LAYOUT_BREAKPOINTS.narrow
  );
  windowElement.classList.toggle(
    "window-compact",
    width > 0 && width <= WINDOW_LAYOUT_BREAKPOINTS.compact
  );
  windowElement.classList.toggle(
    "window-short",
    height > 0 && height <= WINDOW_LAYOUT_BREAKPOINTS.short
  );
  windowElement.classList.toggle(
    "window-very-short",
    height > 0 && height <= WINDOW_LAYOUT_BREAKPOINTS.veryShort
  );

  windowElement.style.setProperty("--current-window-width", `${Math.round(width)}px`);
  windowElement.style.setProperty("--current-window-height", `${Math.round(height)}px`);
}

function observeWindowResponsiveState(windowElement) {
  updateWindowResponsiveState(windowElement);

  if (!("ResizeObserver" in window)) return;

  const observer = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    updateWindowResponsiveState(windowElement, entry.contentRect);
  });

  observer.observe(windowElement);
  windowElement._boxResponsiveObserver = observer;
}

function readWindowLayouts() {
  return loadJSON(STORAGE.windowLayouts, {});
}

function writeWindowLayouts(layouts) {
  try {
    localStorage.setItem(STORAGE.windowLayouts, JSON.stringify(layouts));
  } catch (error) {
    console.error("Could not save window layouts:", error);
  }
}

function saveWindowLayout(windowElement) {
  if (isCompactWindowMode() || windowElement.classList.contains("maximized")) return;

  const desktopRect = $("desktop").getBoundingClientRect();
  const rect = windowElement.getBoundingClientRect();
  const appName = windowElement.dataset.appWindow;
  if (!appName || !desktopRect.width || !desktopRect.height) return;

  const layouts = readWindowLayouts();
  layouts[appName] = {
    left: Math.max(0, rect.left - desktopRect.left),
    top: Math.max(0, rect.top - desktopRect.top),
    width: rect.width,
    height: rect.height,
    preset: windowElement.dataset.windowPreset || "custom"
  };
  writeWindowLayouts(layouts);
}

function applyStoredWindowLayout(windowElement) {
  if (isCompactWindowMode()) return;

  const appName = windowElement.dataset.appWindow;
  const layout = readWindowLayouts()[appName];
  if (!layout) return;

  const values = [layout.left, layout.top, layout.width, layout.height];
  if (!values.every(Number.isFinite)) return;

  windowElement.style.left = `${layout.left}px`;
  windowElement.style.top = `${layout.top}px`;
  windowElement.style.width = `${layout.width}px`;
  windowElement.style.height = `${layout.height}px`;
  windowElement.dataset.windowPreset = layout.preset || "custom";
  clampWindowToDesktop(windowElement);
  updateWindowSizeButton(windowElement);
}

function clampWindowToDesktop(windowElement) {
  if (isCompactWindowMode() || windowElement.classList.contains("maximized")) return;

  const safeArea = getDesktopSafeArea();
  const rect = windowElement.getBoundingClientRect();
  if (!safeArea.desktopRect.width || !safeArea.desktopRect.height) return;

  const minWidth = Math.min(isTabletUiMode() ? 360 : 300, safeArea.width);
  const minHeight = Math.min(isTabletUiMode() ? 280 : 230, safeArea.height);
  const width = Math.min(Math.max(rect.width, minWidth), safeArea.width);
  const height = Math.min(Math.max(rect.height, minHeight), safeArea.height);
  const currentLeft = rect.left - safeArea.desktopRect.left;
  const currentTop = rect.top - safeArea.desktopRect.top;
  const minLeft = safeArea.marginX;
  const minTop = safeArea.marginTop;
  const maxLeft = safeArea.marginX + Math.max(0, safeArea.width - width);
  const maxTop = safeArea.marginTop + Math.max(0, safeArea.height - height);
  const left = Math.max(minLeft, Math.min(currentLeft, maxLeft));
  const top = Math.max(minTop, Math.min(currentTop, maxTop));

  windowElement.style.left = `${left}px`;
  windowElement.style.top = `${top}px`;
  windowElement.style.width = `${width}px`;
  windowElement.style.height = `${height}px`;
  updateWindowResponsiveState(windowElement);
}
function updateMaximizeButton(windowElement) {
  const button = windowElement.querySelector(".maximize-button");
  if (!button) return;

  const maximized = windowElement.classList.contains("maximized");
  button.textContent = maximized ? "❐" : "□";
  button.title = maximized ? "Restore window" : "Maximize window";
  button.setAttribute("aria-label", button.title);
  updateWindowSizeButton(windowElement);
}

function toggleMaximize(windowElement) {
  if (windowElement.classList.contains("maximized")) {
    windowElement.classList.remove("maximized");
    applyStoredWindowLayout(windowElement);
    clampWindowToDesktop(windowElement);
  } else {
    saveWindowLayout(windowElement);
    windowElement.classList.add("maximized");
  }

  updateMaximizeButton(windowElement);
  requestAnimationFrame(() => updateWindowResponsiveState(windowElement));
  focusWindow(windowElement);
}

function minimizeWindow(windowElement) {
  windowElement.classList.add("minimized");
}

function openLauncher() {
  $("launcher").classList.add("open");
}

function closeLauncher() {
  $("launcher").classList.remove("open");
  updateMobileNavigation(mobileActiveApp);
  updateDockNavigation(mobileActiveApp);
}

function initializeWindowControls() {
  prepareTabletUiLayoutMigration();

  document.querySelectorAll(".app-window").forEach((windowElement) => {
    windowElement.addEventListener("pointerdown", () => focusWindow(windowElement));

    windowElement.querySelector(".close-button").addEventListener("click", () => {
      closeApp(windowElement);
    });

    windowElement.querySelector(".minimize-button").addEventListener("click", () => {
      minimizeWindow(windowElement);
    });

    windowElement.querySelector(".maximize-button").addEventListener("click", () => {
      toggleMaximize(windowElement);
    });

    const controls = windowElement.querySelector(".window-controls");
    const maximizeButton = windowElement.querySelector(".maximize-button");
    const sizeButton = document.createElement("button");
    sizeButton.type = "button";
    sizeButton.className = "window-button window-size-button";
    sizeButton.textContent = "↙";
    sizeButton.addEventListener("click", () => {
      cycleTabletWindowPreset(windowElement);
    });
    controls.insertBefore(sizeButton, maximizeButton);

    const resizeHandle = document.createElement("div");
    resizeHandle.className = "window-resize-handle";
    resizeHandle.setAttribute("role", "button");
    resizeHandle.setAttribute("aria-label", "Resize window");
    resizeHandle.title = "Drag to resize";
    windowElement.appendChild(resizeHandle);

    applyTabletDefaultWindowLayout(windowElement);
    applyStoredWindowLayout(windowElement);
    updateMaximizeButton(windowElement);
    updateWindowSizeButton(windowElement);
    observeWindowResponsiveState(windowElement);
    enableDragging(windowElement);
    enableResizing(windowElement, resizeHandle);
  });
}

function enableDragging(windowElement) {
  const titlebar = windowElement.querySelector(".window-titlebar");
  let dragging = false;
  let moved = false;
  let offsetX = 0;
  let offsetY = 0;
  let startX = 0;
  let startY = 0;
  let lastTouchTap = 0;

  titlebar.addEventListener("dblclick", (event) => {
    if (event.target.closest("button")) return;
    event.preventDefault();
    toggleMaximize(windowElement);
  });

  titlebar.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button") || windowElement.classList.contains("maximized")) return;

    dragging = true;
    moved = false;
    startX = event.clientX;
    startY = event.clientY;
    const rect = windowElement.getBoundingClientRect();
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;
    titlebar.setPointerCapture(event.pointerId);
    focusWindow(windowElement);
  });

  titlebar.addEventListener("pointermove", (event) => {
    if (!dragging) return;

    if (Math.abs(event.clientX - startX) > 4 || Math.abs(event.clientY - startY) > 4) {
      moved = true;
    }

    const desktopRect = $("desktop").getBoundingClientRect();
    const windowRect = windowElement.getBoundingClientRect();

    let nextLeft = event.clientX - desktopRect.left - offsetX;
    let nextTop = event.clientY - desktopRect.top - offsetY;

    nextLeft = Math.max(0, Math.min(nextLeft, desktopRect.width - windowRect.width));
    nextTop = Math.max(0, Math.min(nextTop, desktopRect.height - windowRect.height));

    windowElement.style.left = `${nextLeft}px`;
    windowElement.style.top = `${nextTop}px`;
  });

  const finishDrag = (event) => {
    if (!dragging) return;
    dragging = false;

    if (titlebar.hasPointerCapture?.(event.pointerId)) {
      titlebar.releasePointerCapture(event.pointerId);
    }

    if (moved) {
      saveWindowLayout(windowElement);
      return;
    }

    if (event.pointerType !== "mouse") {
      const now = Date.now();
      if (now - lastTouchTap < 360) {
        lastTouchTap = 0;
        toggleMaximize(windowElement);
      } else {
        lastTouchTap = now;
      }
    }
  };

  titlebar.addEventListener("pointerup", finishDrag);
  titlebar.addEventListener("pointercancel", finishDrag);
}

function enableResizing(windowElement, resizeHandle) {
  let resizing = false;
  let startX = 0;
  let startY = 0;
  let startWidth = 0;
  let startHeight = 0;
  let startLeft = 0;
  let startTop = 0;

  resizeHandle.addEventListener("pointerdown", (event) => {
    if (isCompactWindowMode() || windowElement.classList.contains("maximized")) return;

    event.preventDefault();
    event.stopPropagation();
    clampWindowToDesktop(windowElement);

    const desktopRect = $("desktop").getBoundingClientRect();
    const rect = windowElement.getBoundingClientRect();
    resizing = true;
    startX = event.clientX;
    startY = event.clientY;
    startWidth = rect.width;
    startHeight = rect.height;
    startLeft = rect.left - desktopRect.left;
    startTop = rect.top - desktopRect.top;

    windowElement.classList.add("resizing");
    resizeHandle.setPointerCapture(event.pointerId);
    focusWindow(windowElement);
  });

  resizeHandle.addEventListener("pointermove", (event) => {
    if (!resizing) return;

    const safeArea = getDesktopSafeArea();
    const minWidth = Math.min(isTabletUiMode() ? 360 : 300, safeArea.width);
    const minHeight = Math.min(isTabletUiMode() ? 280 : 230, safeArea.height);
    const maxWidth = Math.max(
      minWidth,
      safeArea.marginX + safeArea.width - startLeft
    );
    const maxHeight = Math.max(
      minHeight,
      safeArea.marginTop + safeArea.height - startTop
    );
    const width = Math.max(minWidth, Math.min(startWidth + event.clientX - startX, maxWidth));
    const height = Math.max(minHeight, Math.min(startHeight + event.clientY - startY, maxHeight));

    windowElement.style.width = `${width}px`;
    windowElement.style.height = `${height}px`;
    windowElement.dataset.windowPreset = "custom";
    updateWindowSizeButton(windowElement);
    updateWindowResponsiveState(windowElement, { width, height });
  });

  const finishResize = (event) => {
    if (!resizing) return;
    resizing = false;
    windowElement.classList.remove("resizing");

    if (resizeHandle.hasPointerCapture?.(event.pointerId)) {
      resizeHandle.releasePointerCapture(event.pointerId);
    }

    clampWindowToDesktop(windowElement);
    saveWindowLayout(windowElement);
  };

  resizeHandle.addEventListener("pointerup", finishResize);
  resizeHandle.addEventListener("pointercancel", finishResize);
}

function handleViewportResize() {
  updateDeviceUiClasses();
  updateAppViewportHeight();

  document.querySelectorAll(".app-window").forEach((windowElement) => {
    if (!isCompactWindowMode()) {
      applyTabletDefaultWindowLayout(windowElement);
      clampWindowToDesktop(windowElement);
    }
    updateWindowResponsiveState(windowElement);
  });

  if (typeof renderDesktopStickyNotes === "function") {
    renderDesktopStickyNotes();
  }
}

window.addEventListener("resize", handleViewportResize);
window.visualViewport?.addEventListener("resize", handleViewportResize);

let editingTaskId = null;
let pendingTaskSource = null;
let taskDraftSubtasks = [];
let taskChecklistAttachmentContext = null;
let taskChecklistFileSearchTerm = "";

function buildSubtasksFromText(value, existing = []) {
  const previousByText = new Map(existing.map((item) => [item.text.toLocaleLowerCase(), item]));
  return String(value || "")
    .split(/\r?\n/)
    .map((text) => text.trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((text) => {
      const previous = previousByText.get(text.toLocaleLowerCase());
      return normalizeTaskSubtasks([{
        id: previous?.id,
        text,
        details: previous?.details || "",
        completed: Boolean(previous?.completed),
        attachments: previous?.attachments || []
      }])[0];
    });
}

function createDraftChecklistItem(defaults = {}) {
  return normalizeTaskSubtasks([{
    id: defaults.id || `subtask-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    text: defaults.text || "",
    details: defaults.details || "",
    completed: defaults.completed,
    attachments: defaults.attachments || []
  }])[0] || {
    id: `subtask-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    text: "",
    details: "",
    completed: false,
    attachments: []
  };
}

function getChecklistAttachmentCount(task) {
  return normalizeTaskSubtasks(task?.subtasks).reduce(
    (count, item) => count + item.attachments.length,
    0
  );
}

function findChecklistContextSubtask() {
  const context = taskChecklistAttachmentContext;
  if (!context) return null;
  if (context.mode === "draft") {
    return taskDraftSubtasks.find((item) => String(item.id) === String(context.subtaskId)) || null;
  }
  const task = tasks.find((item) => String(item.id) === String(context.taskId));
  return task?.subtasks.find((item) => String(item.id) === String(context.subtaskId)) || null;
}

function saveChecklistContextChanges() {
  const context = taskChecklistAttachmentContext;
  if (!context || context.mode === "draft") {
    renderTaskModalChecklist();
    return;
  }
  const task = tasks.find((item) => String(item.id) === String(context.taskId));
  if (!task) return;
  task.updatedAt = new Date().toISOString();
  saveJSON(STORAGE.tasks, tasks);
  renderAll();
}

function getDocumentAttachmentRecord(documentItem) {
  return normalizeTaskAttachment({
    documentId: documentItem.id,
    name: documentItem.name,
    folder: documentItem.folder,
    mimeType: documentItem.mime_type,
    sizeBytes: documentItem.size_bytes
  });
}

function attachDocumentToChecklist(documentItem) {
  const subtask = findChecklistContextSubtask();
  const attachment = getDocumentAttachmentRecord(documentItem);
  if (!subtask || !attachment) return;
  if (subtask.attachments.some((item) => String(item.documentId) === String(attachment.documentId))) {
    showToast("File is already attached");
    return;
  }
  subtask.attachments.push(attachment);
  subtask.attachments = subtask.attachments.slice(0, 20);
  saveChecklistContextChanges();
  renderTaskChecklistFilePicker();
  showToast("File attached to checklist item");
}

function removeChecklistAttachment(context, documentId) {
  taskChecklistAttachmentContext = context;
  const subtask = findChecklistContextSubtask();
  if (!subtask) return;
  subtask.attachments = subtask.attachments.filter(
    (item) => String(item.documentId) !== String(documentId)
  );
  saveChecklistContextChanges();
  if (context.mode === "draft") renderTaskModalChecklist();
}

async function openTaskChecklistAttachment(attachment) {
  if (!window.BoxCloud?.isReady()) {
    openAuthOverlay();
    return;
  }
  let documentItem = documents.find(
    (item) => String(item.id) === String(attachment.documentId) && !item.deleted_at
  );
  if (!documentItem) {
    await loadDocuments({ silent: true });
    documentItem = documents.find(
      (item) => String(item.id) === String(attachment.documentId) && !item.deleted_at
    );
  }
  if (!documentItem) {
    showToast("Attached file is unavailable or in the Recycle Bin");
    return;
  }
  const result = await window.BoxCloud.createDocumentUrl(documentItem.storage_path, 600);
  const signedUrl = result.data?.signedUrl || result.data?.signedURL;
  if (signedUrl) window.open(signedUrl, "_blank", "noopener");
  else showToast(result.error?.message || "Could not open attached file");
}

function renderTaskModalChecklist() {
  const list = $("taskModalChecklistList");
  if (!list) return;
  list.innerHTML = "";
  $("taskModalChecklistEmpty").hidden = taskDraftSubtasks.length > 0;

  taskDraftSubtasks.forEach((subtask, index) => {
    const row = document.createElement("article");
    row.className = "task-checklist-editor-item";

    const top = document.createElement("div");
    top.className = "task-checklist-editor-top";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = subtask.completed;
    checkbox.setAttribute("aria-label", "Checklist item completed");
    checkbox.addEventListener("change", () => { subtask.completed = checkbox.checked; });

    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.maxLength = 240;
    titleInput.placeholder = `Checklist item ${index + 1}`;
    titleInput.value = subtask.text;
    titleInput.addEventListener("input", () => { subtask.text = titleInput.value; });

    const actions = document.createElement("div");
    actions.className = "task-checklist-editor-actions";

    const addFile = document.createElement("button");
    addFile.type = "button";
    addFile.className = "secondary-button";
    addFile.textContent = "＋ Add file";
    addFile.addEventListener("click", () => openTaskChecklistFileModal({ mode: "draft", subtaskId: subtask.id }));

    const detailsButton = document.createElement("button");
    detailsButton.type = "button";
    detailsButton.className = "secondary-button";
    detailsButton.textContent = subtask.details ? "Edit details" : "＋ Details";

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "task-checklist-remove-button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      taskDraftSubtasks = taskDraftSubtasks.filter((item) => item.id !== subtask.id);
      renderTaskModalChecklist();
    });

    actions.append(addFile, detailsButton, remove);
    top.append(checkbox, titleInput, actions);

    const detailsWrap = document.createElement("div");
    detailsWrap.className = `task-checklist-editor-details ${subtask.details ? "open" : ""}`;
    const detailsInput = document.createElement("textarea");
    detailsInput.maxLength = 2000;
    detailsInput.placeholder = "Add instructions, requirements, notes, or status details for this checklist item.";
    detailsInput.value = subtask.details;
    detailsInput.addEventListener("input", () => {
      subtask.details = detailsInput.value;
      detailsButton.textContent = subtask.details.trim() ? "Edit details" : "＋ Details";
    });
    detailsWrap.appendChild(detailsInput);
    detailsButton.addEventListener("click", () => {
      detailsWrap.classList.toggle("open");
      if (detailsWrap.classList.contains("open")) detailsInput.focus();
    });

    const attachments = document.createElement("div");
    attachments.className = "task-checklist-editor-attachments";
    subtask.attachments.forEach((attachment) => {
      const chip = document.createElement("span");
      chip.className = "task-checklist-file-chip";
      const open = document.createElement("button");
      open.type = "button";
      open.textContent = `▣ ${attachment.name}`;
      open.title = `Open ${attachment.name}`;
      open.addEventListener("click", () => openTaskChecklistAttachment(attachment));
      const detach = document.createElement("button");
      detach.type = "button";
      detach.className = "task-checklist-file-remove";
      detach.textContent = "✕";
      detach.title = "Remove attachment from checklist item";
      detach.addEventListener("click", () => removeChecklistAttachment(
        { mode: "draft", subtaskId: subtask.id }, attachment.documentId
      ));
      chip.append(open, detach);
      attachments.appendChild(chip);
    });

    row.append(top, detailsWrap, attachments);
    list.appendChild(row);
  });
}

function addTaskModalChecklistItem() {
  const item = createDraftChecklistItem();
  taskDraftSubtasks.push(item);
  renderTaskModalChecklist();
  setTimeout(() => {
    const rows = $("taskModalChecklistList").querySelectorAll(".task-checklist-editor-item input[type='text']");
    rows[rows.length - 1]?.focus();
  }, 0);
}

function populateTaskChecklistUploadFolders() {
  const select = $("taskChecklistUploadFolder");
  if (!select) return;
  const current = select.value;
  select.innerHTML = getAllDocumentFolderNames()
    .map((folder) => `<option value="${escapeHtml(folder)}">${escapeHtml(folder)}</option>`)
    .join("");
  if (getAllDocumentFolderNames().includes(current)) select.value = current;
  else select.value = getAllDocumentFolderNames().includes("Personal") ? "Personal" : getAllDocumentFolderNames()[0];
}

function renderTaskChecklistFilePicker() {
  const list = $("taskChecklistDocumentList");
  if (!list) return;
  const subtask = findChecklistContextSubtask();
  const attachedIds = new Set((subtask?.attachments || []).map((item) => String(item.documentId)));
  const query = taskChecklistFileSearchTerm.toLocaleLowerCase();
  const visible = documents
    .filter((item) => !item.deleted_at)
    .filter((item) => [item.name, item.folder, item.details, ...(item.tags || [])]
      .join(" ").toLocaleLowerCase().includes(query))
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));

  list.innerHTML = visible.map((item) => {
    const attached = attachedIds.has(String(item.id));
    return `<article class="task-checklist-document-option">
      <span class="task-checklist-document-icon">${escapeHtml(getDocumentTypeLabel(item).slice(0, 4))}</span>
      <span class="task-checklist-document-copy">
        <strong>${escapeHtml(item.name)}</strong>
        <small>${escapeHtml(item.folder || "Documents")} · ${escapeHtml(formatBytes(item.size_bytes))}</small>
      </span>
      <button class="${attached ? "secondary-button" : "primary-button"}" type="button"
        data-task-checklist-document="${escapeHtml(String(item.id))}" ${attached ? "disabled" : ""}>
        ${attached ? "Attached" : "Attach"}
      </button>
    </article>`;
  }).join("");
  $("taskChecklistDocumentEmpty").hidden = visible.length > 0;

  list.querySelectorAll("[data-task-checklist-document]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = documents.find((documentItem) => String(documentItem.id) === button.dataset.taskChecklistDocument);
      if (item) attachDocumentToChecklist(item);
    });
  });
}

async function openTaskChecklistFileModal(context) {
  taskChecklistAttachmentContext = context;
  taskChecklistFileSearchTerm = "";
  $("taskChecklistFileSearch").value = "";
  $("taskChecklistUploadInput").value = "";
  const subtask = findChecklistContextSubtask();
  $("taskChecklistFileTarget").textContent = subtask?.text
    ? `Checklist item: ${subtask.text}`
    : "Choose a document for this checklist item.";
  $("taskChecklistFileStatus").textContent = window.BoxCloud?.isReady()
    ? "Select an existing Document Vault file or upload a new one."
    : "Sign in to use private Document Vault attachments.";
  $("taskChecklistFileModal").classList.add("open");
  $("taskChecklistFileModal").setAttribute("aria-hidden", "false");
  populateTaskChecklistUploadFolders();
  renderTaskChecklistFilePicker();
  if (window.BoxCloud?.isReady()) {
    await loadDocuments({ silent: true });
    populateTaskChecklistUploadFolders();
    renderTaskChecklistFilePicker();
  }
}

function closeTaskChecklistFileModal() {
  $("taskChecklistFileModal").classList.remove("open");
  $("taskChecklistFileModal").setAttribute("aria-hidden", "true");
  $("taskChecklistUploadInput").value = "";
  taskChecklistAttachmentContext = null;
}

async function uploadTaskChecklistFile() {
  if (!window.BoxCloud?.isReady()) {
    openAuthOverlay();
    return;
  }
  const file = $("taskChecklistUploadInput").files?.[0];
  if (!file) {
    $("taskChecklistUploadInput").click();
    return;
  }
  if (file.size > 25 * 1024 * 1024) {
    $("taskChecklistFileStatus").textContent = `${file.name} is larger than the 25 MB limit.`;
    return;
  }
  const subtask = findChecklistContextSubtask();
  const button = $("uploadTaskChecklistFileButton");
  button.disabled = true;
  button.textContent = "Uploading…";
  $("taskChecklistFileStatus").textContent = `Uploading ${file.name}…`;
  const result = await window.BoxCloud.uploadDocument(
    file,
    $("taskChecklistUploadFolder").value,
    subtask?.text ? `Checklist attachment: ${subtask.text}` : "Checklist attachment",
    {}
  );
  button.disabled = false;
  button.textContent = "Upload and attach";
  if (result.error) {
    $("taskChecklistFileStatus").textContent = result.error.message;
    return;
  }
  documents.unshift(result.data);
  $("taskChecklistUploadInput").value = "";
  $("taskChecklistFileStatus").textContent = `${file.name} uploaded and attached.`;
  attachDocumentToChecklist(result.data);
  renderDocuments();
}

function getTaskModalCustomDays() {
  return Array.from(document.querySelectorAll("#taskCustomDaysField input[type='checkbox']:checked"))
    .map((input) => Number(input.value))
    .sort();
}

function setTaskModalCustomDays(days = []) {
  const selected = new Set(days.map(Number));
  document.querySelectorAll("#taskCustomDaysField input[type='checkbox']").forEach((input) => {
    input.checked = selected.has(Number(input.value));
  });
}

function updateTaskRecurrenceControls() {
  const type = $("taskModalRecurrence").value;
  $("taskCustomDaysField").classList.toggle("hidden", type !== "custom");
}

function createTask({
  text,
  workspace,
  priority,
  project = "",
  status = "todo",
  details = "",
  dueDate = "",
  followUpDate = "",
  tags = [],
  subtasks = [],
  recurrence = { type: "none", days: [] }
}) {
  const cleanText = text.trim();
  if (!cleanText) return false;

  const timestamp = new Date().toISOString();
  const taskId = Date.now() + Math.random();
  const cleanStatus = ["todo", "in-progress", "waiting", "done"].includes(status) ? status : "todo";

  const createdTask = normalizeTask({
    id: taskId,
    text: cleanText,
    details: details.trim(),
    dueDate,
    workspace,
    priority,
    project,
    status: cleanStatus,
    followUpDate,
    completed: cleanStatus === "done",
    tags,
    subtasks,
    recurrence,
    recurrenceSeriesId: taskId,
    createdAt: timestamp,
    updatedAt: timestamp
  });
  tasks.unshift(createdTask);
  if (createdTask.completed) ensureNextRecurringTask(createdTask);

  saveJSON(STORAGE.tasks, tasks);
  renderAll();
  return true;
}

function updateTask(taskId, values) {
  const task = tasks.find((item) => String(item.id) === String(taskId));
  if (!task) return false;

  const cleanText = values.text.trim();
  if (!cleanText) return false;

  task.text = cleanText;
  task.details = values.details.trim();
  task.dueDate = values.dueDate;
  task.workspace = values.workspace;
  task.priority = values.priority;
  task.project = String(values.project || "").trim().replace(/\s+/g, " ").slice(0, 80);
  task.tags = normalizeTaskTags(values.tags);
  task.subtasks = normalizeTaskSubtasks(values.subtasks);
  task.recurrence = normalizeTaskRecurrence(values.recurrence);
  task.status = ["todo", "in-progress", "waiting", "done"].includes(values.status)
    ? values.status
    : task.status;
  task.followUpDate = task.status === "waiting" ? normalizeTaskFollowUpDate(values.followUpDate) : "";
  task.completed = task.status === "done";
  task.updatedAt = new Date().toISOString();

  if (task.completed) ensureNextRecurringTask(task);
  saveJSON(STORAGE.tasks, tasks);
  renderAll();
  return true;
}

function openTaskModal(defaults = {}, source = null, taskId = null) {
  editingTaskId = taskId;
  pendingTaskSource = source;

  $("taskModalTitle").value = defaults.text || "";
  $("taskModalWorkspace").value = defaults.workspace || "personal";
  $("taskModalPriority").value = defaults.priority || "normal";
  $("taskModalStatus").value = defaults.status || (defaults.completed ? "done" : "todo");
  $("taskModalDueDate").value = defaults.dueDate || "";
  $("taskModalFollowUpDate").value = defaults.followUpDate || "";
  updateTaskFollowUpControls();
  $("taskModalProject").value = defaults.project || "";
  $("taskModalTags").value = normalizeTaskTags(defaults.tags).join(", ");
  taskDraftSubtasks = normalizeTaskSubtasks(defaults.subtasks).map((item) => ({
    ...item,
    attachments: item.attachments.map((attachment) => ({ ...attachment }))
  }));
  renderTaskModalChecklist();
  $("taskModalDetails").value = defaults.details || "";
  const recurrence = normalizeTaskRecurrence(defaults.recurrence);
  $("taskModalRecurrence").value = recurrence.type;
  setTaskModalCustomDays(recurrence.days);
  updateTaskRecurrenceControls();

  $("taskModalHeading").textContent = taskId ? "Edit task" : "Create task";
  $("saveTaskModalButton").textContent = taskId ? "Save changes" : "Create task";

  const modal = $("taskModal");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");

  setTimeout(() => {
    $("taskModalTitle").focus();
    $("taskModalTitle").select();
  }, 30);
}

function closeTaskModal() {
  const modal = $("taskModal");
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  editingTaskId = null;
  pendingTaskSource = null;
  taskDraftSubtasks = [];
}

const TASK_STATUSES = [
  { key: "todo", label: "To Do" },
  { key: "in-progress", label: "In Progress" },
  { key: "waiting", label: "Waiting On" },
  { key: "done", label: "Done" }
];

function normalizeTaskFollowUpDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

function getTaskActionDate(task) {
  return task.status === "waiting" ? task.followUpDate || "" : task.dueDate || "";
}

function isTaskActionable(task, today = getLocalDateKey()) {
  return !task.completed && (task.status !== "waiting" ||
    Boolean(task.followUpDate && task.followUpDate <= today));
}

function updateTaskFollowUpControls() {
  const waiting = $("taskModalStatus").value === "waiting";
  $("taskModalFollowUpField").classList.toggle("hidden", !waiting);
  $("taskModalFollowUpDate").disabled = !waiting;
}

function handleTaskStatusSelection(task, select) {
  if (select.value === "waiting" && task.status !== "waiting") {
    select.value = task.status;
    openTaskModal({ ...task, status: "waiting" }, null, task.id);
    return;
  }
  setTaskStatus(task, select.value);
}

function getTaskStatusLabel(status) {
  return TASK_STATUSES.find((item) => item.key === status)?.label || "To Do";
}

function getTaskRecurrenceLabel(recurrence) {
  const rule = normalizeTaskRecurrence(recurrence);
  if (rule.type === "daily") return "Daily";
  if (rule.type === "weekdays") return "Weekdays";
  if (rule.type === "weekly") return "Weekly";
  if (rule.type === "monthly") return "Monthly";
  if (rule.type === "custom") {
    const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return rule.days.length ? rule.days.map((day) => labels[day]).join(", ") : "Custom";
  }
  return "";
}

function getNextRecurringDate(task) {
  const rule = normalizeTaskRecurrence(task.recurrence);
  if (rule.type === "none") return "";

  // An undated first occurrence starts its repeat interval on completion.
  const date = new Date(`${task.dueDate || getLocalDateKey()}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";

  if (rule.type === "daily") date.setDate(date.getDate() + 1);
  else if (rule.type === "weekdays") {
    do date.setDate(date.getDate() + 1);
    while ([0, 6].includes(date.getDay()));
  } else if (rule.type === "weekly") date.setDate(date.getDate() + 7);
  else if (rule.type === "monthly") {
    const targetDay = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(targetDay, lastDay));
  } else if (rule.type === "custom") {
    if (!rule.days.length) return "";
    do date.setDate(date.getDate() + 1);
    while (!rule.days.includes(date.getDay()));
  }

  return getLocalDateKey(date);
}

function ensureNextRecurringTask(task) {
  const nextDueDate = getNextRecurringDate(task);
  if (!nextDueDate || task.nextOccurrenceId) return null;

  const timestamp = new Date().toISOString();
  const nextId = Date.now() + Math.random();
  const nextTask = normalizeTask({
    ...task,
    id: nextId,
    status: "todo",
    completed: false,
    dueDate: nextDueDate,
    subtasks: task.subtasks.map((item) => ({
      ...item,
      id: `subtask-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      completed: false,
      attachments: item.attachments.map((attachment) => ({ ...attachment }))
    })),
    recurrenceSeriesId: task.recurrenceSeriesId || task.id,
    nextOccurrenceId: null,
    sourceOccurrenceId: task.id,
    createdAt: timestamp,
    updatedAt: timestamp
  });

  task.nextOccurrenceId = nextId;
  task.updatedAt = timestamp;
  tasks.unshift(nextTask);
  showToast(`Next recurring task created for ${formatTaskDate(nextDueDate)}`);
  return nextTask;
}

function setTaskStatus(task, status) {
  const nextStatus = TASK_STATUSES.some((item) => item.key === status) ? status : "todo";
  task.status = nextStatus;
  if (nextStatus !== "waiting") task.followUpDate = "";
  task.completed = nextStatus === "done";
  task.updatedAt = new Date().toISOString();
  if (task.completed) ensureNextRecurringTask(task);
  saveJSON(STORAGE.tasks, tasks);
  renderAll();
}

function formatTaskDate(dateString) {
  if (!dateString) return "";

  return new Date(`${dateString}T00:00:00`).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function getDueDateInfo(task) {
  if (task.status === "waiting") {
    if (!task.followUpDate) return { className: "upcoming", label: "No follow-up date" };
    const today = getLocalDateKey();
    return {
      className: task.followUpDate < today ? "overdue" : task.followUpDate === today ? "today" : "upcoming",
      label: task.followUpDate === today ? "Follow up today" : `Follow up · ${formatTaskDate(task.followUpDate)}`
    };
  }
  if (!task.dueDate) return null;

  const due = new Date(`${task.dueDate}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const daysAway = Math.round((due - today) / 86400000);

  if (task.completed) {
    return { className: "completed", label: `Due ${formatTaskDate(task.dueDate)}` };
  }

  if (daysAway < 0) {
    return { className: "overdue", label: `Overdue · ${formatTaskDate(task.dueDate)}` };
  }

  if (daysAway === 0) {
    return { className: "today", label: "Due today" };
  }

  if (daysAway === 1) {
    return { className: "tomorrow", label: "Due tomorrow" };
  }

  return { className: "upcoming", label: `Due ${formatTaskDate(task.dueDate)}` };
}

function formatTaskTimestamp(timestamp) {
  if (!timestamp) return "";

  return new Date(timestamp).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function getVisibleTasks() {
  return tasks.filter((task) => {
    const matchesStatus =
      activeFilter === "all" ||
      (activeFilter === "open" && !task.completed) ||
      (activeFilter === "waiting" && task.status === "waiting") ||
      (activeFilter === "done" && task.completed);

    const matchesWorkspace =
      activeWorkspaceFilter === "all" ||
      task.workspace === activeWorkspaceFilter;

    const matchesTag = activeTaskTagFilter === "all" || task.tags.includes(activeTaskTagFilter);
    const matchesProject = activeTaskProjectFilter === "all" || task.project === activeTaskProjectFilter;
    const searchableText = [
      task.text,
      task.details || "",
      task.project || "",
      task.tags.join(" "),
      task.subtasks.map((item) => [
        item.text,
        item.details || "",
        item.attachments.map((attachment) => attachment.name).join(" ")
      ].join(" ")).join(" ")
    ].join(" ").toLowerCase();
    const matchesSearch = searchableText.includes(searchTerm.toLowerCase());

    return matchesStatus && matchesWorkspace && matchesTag && matchesProject && matchesSearch;
  });
}

function renderTaskTagFilter() {
  const select = $("taskTagFilter");
  if (!select) return;
  const tags = Array.from(new Set(tasks.flatMap((task) => task.tags))).sort((x, y) => x.localeCompare(y));
  const current = activeTaskTagFilter;
  select.innerHTML = `<option value="all">All tags</option>` + tags
    .map((tag) => `<option value="${escapeHtml(tag)}">#${escapeHtml(tag)}</option>`)
    .join("");
  activeTaskTagFilter = tags.includes(current) ? current : "all";
  select.value = activeTaskTagFilter;
}

function getTaskProjectNames() {
  return Array.from(new Set(
    tasks.map((task) => String(task.project || "").trim()).filter(Boolean)
  )).sort((a, b) => a.localeCompare(b));
}

function renderTaskProjectControls() {
  const names = getTaskProjectNames();

  const filter = $("taskProjectFilter");
  if (filter) {
    const current = activeTaskProjectFilter;
    filter.innerHTML = `<option value="all">All projects</option>` +
      names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
    activeTaskProjectFilter = names.includes(current) ? current : "all";
    filter.value = activeTaskProjectFilter;
  }

  const options = names.map((name) => `<option value="${escapeHtml(name)}"></option>`).join("");
  if ($("taskProjectSuggestions")) $("taskProjectSuggestions").innerHTML = options;
  if ($("quickCaptureProjectSuggestions")) $("quickCaptureProjectSuggestions").innerHTML = options;
}

function buildTaskRow(task) {
  const dueInfo = getDueDateInfo(task);
  const row = document.createElement("div");
  row.className = [
    "task-item",
    task.completed ? "done" : "",
    dueInfo ? `due-${dueInfo.className}` : ""
  ].filter(Boolean).join(" ");

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.setAttribute("aria-label", `Mark ${task.text} as ${task.completed ? "open" : "complete"}`);

  checkbox.addEventListener("change", () => {
    setTaskStatus(task, checkbox.checked ? "done" : "todo");
  });

  const content = document.createElement("div");
  content.className = "task-content";

  const title = document.createElement("strong");
  title.className = "task-title";
  title.textContent = task.text;

  const meta = document.createElement("div");
  meta.className = "task-meta";

  const workspaceBadge = document.createElement("span");
  workspaceBadge.className = `task-badge workspace-${task.workspace}`;
  workspaceBadge.textContent = task.workspace;

  const priorityBadge = document.createElement("span");
  priorityBadge.className = `task-badge priority-${task.priority}`;
  priorityBadge.textContent = task.priority;

  const statusBadge = document.createElement("span");
  statusBadge.className = `task-badge task-status-badge status-${task.status}`;
  statusBadge.textContent = getTaskStatusLabel(task.status);

  meta.append(workspaceBadge, priorityBadge, statusBadge);

  if (task.project) {
    const projectBadge = document.createElement("span");
    projectBadge.className = "task-badge task-project-badge";
    projectBadge.textContent = `◆ ${task.project}`;
    meta.appendChild(projectBadge);
  }

  const recurrenceLabel = getTaskRecurrenceLabel(task.recurrence);
  if (recurrenceLabel) {
    const recurrenceBadge = document.createElement("span");
    recurrenceBadge.className = "task-badge recurrence-badge";
    recurrenceBadge.textContent = `↻ ${recurrenceLabel}`;
    meta.appendChild(recurrenceBadge);
  }

  task.tags.forEach((tag) => {
    const tagBadge = document.createElement("span");
    tagBadge.className = "task-badge task-tag-badge";
    tagBadge.textContent = `#${tag}`;
    meta.appendChild(tagBadge);
  });

  if (dueInfo) {
    const dueBadge = document.createElement("span");
    dueBadge.className = `task-badge due-badge ${dueInfo.className}`;
    dueBadge.textContent = dueInfo.label;
    meta.appendChild(dueBadge);
  }

  content.append(title, meta);

  if (task.subtasks.length) {
    const checklist = document.createElement("div");
    checklist.className = "task-checklist task-checklist-rich";
    const completedCount = task.subtasks.filter((item) => item.completed).length;

    const checklistHeading = document.createElement("div");
    checklistHeading.className = "task-checklist-heading";
    checklistHeading.innerHTML = `<strong>Checklist</strong><span>${completedCount}/${task.subtasks.length}</span>`;
    checklist.appendChild(checklistHeading);

    task.subtasks.forEach((subtask) => {
      const item = document.createElement("article");
      item.className = `task-subtask-rich ${subtask.completed ? "completed" : ""}`;

      const main = document.createElement("div");
      main.className = "task-subtask-main";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = subtask.completed;
      input.addEventListener("change", () => {
        subtask.completed = input.checked;
        task.updatedAt = new Date().toISOString();
        saveJSON(STORAGE.tasks, tasks);
        renderAll();
      });
      const text = document.createElement("span");
      text.textContent = subtask.text;
      main.append(input, text);

      const itemActions = document.createElement("div");
      itemActions.className = "task-subtask-actions";
      const addFile = document.createElement("button");
      addFile.type = "button";
      addFile.className = "task-subtask-action-button";
      addFile.textContent = "＋ Add file";
      addFile.addEventListener("click", () => openTaskChecklistFileModal({
        mode: "task", taskId: task.id, subtaskId: subtask.id
      }));
      const editDetails = document.createElement("button");
      editDetails.type = "button";
      editDetails.className = "task-subtask-action-button";
      editDetails.textContent = subtask.details ? "Edit details" : "＋ Details";
      itemActions.append(addFile, editDetails);

      const detailsEditor = document.createElement("div");
      detailsEditor.className = "task-subtask-inline-details";
      const detailsInput = document.createElement("textarea");
      detailsInput.maxLength = 2000;
      detailsInput.placeholder = "Add checklist item details";
      detailsInput.value = subtask.details;
      const detailsButtons = document.createElement("div");
      const saveDetails = document.createElement("button");
      saveDetails.type = "button";
      saveDetails.className = "primary-button";
      saveDetails.textContent = "Save details";
      const cancelDetails = document.createElement("button");
      cancelDetails.type = "button";
      cancelDetails.className = "secondary-button";
      cancelDetails.textContent = "Cancel";
      detailsButtons.append(saveDetails, cancelDetails);
      detailsEditor.append(detailsInput, detailsButtons);
      editDetails.addEventListener("click", () => {
        detailsInput.value = subtask.details;
        detailsEditor.classList.toggle("open");
        if (detailsEditor.classList.contains("open")) detailsInput.focus();
      });
      cancelDetails.addEventListener("click", () => detailsEditor.classList.remove("open"));
      saveDetails.addEventListener("click", () => {
        subtask.details = detailsInput.value.trim();
        task.updatedAt = new Date().toISOString();
        saveJSON(STORAGE.tasks, tasks);
        detailsEditor.classList.remove("open");
        renderAll();
        showToast("Checklist details saved");
      });

      const attachments = document.createElement("div");
      attachments.className = "task-subtask-attachments";
      subtask.attachments.forEach((attachment) => {
        const chip = document.createElement("span");
        chip.className = "task-checklist-file-chip";
        const open = document.createElement("button");
        open.type = "button";
        open.textContent = `▣ ${attachment.name}`;
        open.title = `Open ${attachment.name}`;
        open.addEventListener("click", () => openTaskChecklistAttachment(attachment));
        const detach = document.createElement("button");
        detach.type = "button";
        detach.className = "task-checklist-file-remove";
        detach.textContent = "✕";
        detach.title = "Detach file";
        detach.addEventListener("click", () => removeChecklistAttachment(
          { mode: "task", taskId: task.id, subtaskId: subtask.id }, attachment.documentId
        ));
        chip.append(open, detach);
        attachments.appendChild(chip);
      });

      item.append(main, itemActions);
      if (subtask.details) {
        const detailPreview = document.createElement("p");
        detailPreview.className = "task-subtask-detail-preview";
        detailPreview.textContent = subtask.details;
        item.appendChild(detailPreview);
      }
      item.append(attachments, detailsEditor);
      checklist.appendChild(item);
    });
    content.appendChild(checklist);
  }

  if (task.details) {
    const details = document.createElement("details");
    details.className = "task-details-block";

    const summary = document.createElement("summary");
    summary.textContent = "View notes/details";

    const detailsText = document.createElement("p");
    detailsText.textContent = task.details;

    const timestamps = document.createElement("small");
    timestamps.className = "task-timestamps";
    timestamps.textContent = `Created ${formatTaskTimestamp(task.createdAt)} · Updated ${formatTaskTimestamp(task.updatedAt || task.createdAt)}`;

    details.append(summary, detailsText, timestamps);
    content.appendChild(details);
  }

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const statusSelect = document.createElement("select");
  statusSelect.className = "task-status-select";
  statusSelect.title = "Move task";
  TASK_STATUSES.forEach((statusOption) => {
    const option = document.createElement("option");
    option.value = statusOption.key;
    option.textContent = statusOption.label;
    statusSelect.appendChild(option);
  });
  statusSelect.value = task.status;
  statusSelect.addEventListener("change", () => handleTaskStatusSelection(task, statusSelect));
  actions.appendChild(statusSelect);

  const editButton = document.createElement("button");
  editButton.className = "edit-button";
  editButton.type = "button";
  editButton.textContent = "✎";
  editButton.title = "Edit task";
  editButton.setAttribute("aria-label", `Edit ${task.text}`);

  editButton.addEventListener("click", () => {
    openTaskModal(task, null, task.id);
  });

  const linkedDocuments = getLinkedDocuments("task", task.id);
  if (linkedDocuments.length) {
    const documentsButton = document.createElement("button");
    documentsButton.className = "linked-documents-button";
    documentsButton.type = "button";
    documentsButton.textContent = `▣ ${linkedDocuments.length}`;
    documentsButton.title = `${linkedDocuments.length} linked document${linkedDocuments.length === 1 ? "" : "s"}`;
    documentsButton.setAttribute("aria-label", `Open documents linked to ${task.text}`);
    documentsButton.addEventListener("click", () => openDocumentsForLinkedItem("task", task));
    actions.appendChild(documentsButton);
  }

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.textContent = "✕";
  deleteButton.title = "Delete task";
  deleteButton.setAttribute("aria-label", `Delete ${task.text}`);

  deleteButton.addEventListener("click", () => {
    tasks = tasks.filter((item) => item.id !== task.id);
    saveJSON(STORAGE.tasks, tasks);
    renderAll();
    showToast("Task deleted");
  });

  actions.append(editButton, deleteButton);
  row.append(checkbox, content, actions);
  return row;
}

function buildKanbanTaskCard(task) {
  const card = document.createElement("article");
  card.className = `kanban-task-card priority-${task.priority}`;

  const title = document.createElement("strong");
  title.textContent = task.text;
  card.appendChild(title);

  const dueInfo = getDueDateInfo(task);
  const meta = document.createElement("div");
  meta.className = "kanban-task-meta";
  if (dueInfo) {
    const due = document.createElement("span");
    due.className = `kanban-due ${dueInfo.className}`;
    due.textContent = dueInfo.label;
    meta.appendChild(due);
  }
  if (task.subtasks.length) {
    const progress = document.createElement("span");
    progress.textContent = `☑ ${task.subtasks.filter((item) => item.completed).length}/${task.subtasks.length}`;
    meta.appendChild(progress);
    const attachmentCount = getChecklistAttachmentCount(task);
    if (attachmentCount) {
      const files = document.createElement("span");
      files.textContent = `▣ ${attachmentCount}`;
      meta.appendChild(files);
    }
  }
  if (getTaskRecurrenceLabel(task.recurrence)) {
    const recurring = document.createElement("span");
    recurring.textContent = `↻ ${getTaskRecurrenceLabel(task.recurrence)}`;
    meta.appendChild(recurring);
  }
  card.appendChild(meta);

  if (task.tags.length) {
    const tags = document.createElement("div");
    tags.className = "kanban-task-tags";
    task.tags.slice(0, 4).forEach((tag) => {
      const badge = document.createElement("span");
      badge.textContent = `#${tag}`;
      tags.appendChild(badge);
    });
    card.appendChild(tags);
  }

  const actions = document.createElement("div");
  actions.className = "kanban-task-actions";
  const statusSelect = document.createElement("select");
  statusSelect.setAttribute("aria-label", `Move ${task.text}`);
  TASK_STATUSES.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.key;
    option.textContent = item.label;
    statusSelect.appendChild(option);
  });
  statusSelect.value = task.status;
  statusSelect.addEventListener("change", () => handleTaskStatusSelection(task, statusSelect));

  const edit = document.createElement("button");
  edit.type = "button";
  edit.textContent = "Edit";
  edit.addEventListener("click", () => openTaskModal(task, null, task.id));
  actions.append(statusSelect, edit);
  card.appendChild(actions);
  return card;
}

function renderTaskKanban(visibleTasks) {
  const board = $("taskKanban");
  board.innerHTML = "";
  TASK_STATUSES.forEach((status) => {
    const column = document.createElement("section");
    column.className = `kanban-column status-${status.key}`;
    const columnTasks = visibleTasks.filter((task) => task.status === status.key);
    const heading = document.createElement("div");
    heading.className = "kanban-column-heading";
    heading.innerHTML = `<strong>${status.label}</strong><span>${columnTasks.length}</span>`;
    const list = document.createElement("div");
    list.className = "kanban-column-list";
    columnTasks.forEach((task) => list.appendChild(buildKanbanTaskCard(task)));
    if (!columnTasks.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No tasks";
      list.appendChild(empty);
    }
    column.append(heading, list);
    board.appendChild(column);
  });
}

function updateTaskViewControls() {
  const listMode = taskViewMode === "list";
  $("taskList").classList.toggle("hidden", !listMode);
  $("taskKanban").classList.toggle("hidden", listMode);
  $("taskListViewButton").classList.toggle("active", listMode);
  $("taskKanbanViewButton").classList.toggle("active", !listMode);
}

function setTaskViewMode(mode) {
  taskViewMode = mode === "kanban" ? "kanban" : "list";
  localStorage.setItem(STORAGE.taskView, taskViewMode);
  renderTasks();
}

function renderTaskOverview() {
  const today = getLocalDateKey();
  const open = tasks.filter((task) => !task.completed);
  const done = tasks.filter((task) => task.completed);
  const dueToday = open.filter((task) => getTaskActionDate(task) === today);
  const urgent = open.filter((task) => task.priority === "urgent");

  if ($("taskOverviewOpen")) $("taskOverviewOpen").textContent = String(open.length);
  if ($("taskOverviewToday")) $("taskOverviewToday").textContent = String(dueToday.length);
  if ($("taskOverviewUrgent")) $("taskOverviewUrgent").textContent = String(urgent.length);
  if ($("taskOverviewDone")) $("taskOverviewDone").textContent = String(done.length);
}

function renderTasks() {
  const list = $("taskList");
  renderTaskTagFilter();
  renderTaskProjectControls();
  renderTaskOverview();

  const visible = getVisibleTasks();
  list.innerHTML = "";
  updateTaskViewControls();

  if (taskViewMode === "list") {
    visible.forEach((task) => list.appendChild(buildTaskRow(task)));
  } else {
    renderTaskKanban(visible);
  }
  $("emptyTasks").style.display = visible.length ? "none" : "block";

  renderWorkspaceTaskList("pharmacy", $("pharmacyTaskList"));
  renderWorkspaceTaskList("clinic", $("clinicTaskList"));
  renderWorkspaceTaskList("sk", $("skTaskList"));
}

function renderWorkspaceTaskList(workspace, container) {
  const workspaceTasks = tasks
    .filter((task) => task.workspace === workspace)
    .slice(0, 8);

  container.innerHTML = "";

  if (!workspaceTasks.length) {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "No tasks in this workspace.";
    container.appendChild(message);
    return;
  }

  workspaceTasks.forEach((task) => container.appendChild(buildTaskRow(task)));
}

function getDashboardGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning.";
  if (hour < 18) return "Good afternoon.";
  return "Good evening.";
}

function getDashboardDateLabel() {
  return new Date().toLocaleDateString("en-PH", {
    weekday: "long",
    month: "long",
    day: "numeric"
  }).toUpperCase();
}

function getDashboardTaskQueue(openTasks) {
  const todayKey = getLocalDateKey();
  const priorityRank = { urgent: 0, important: 1, normal: 2 };

  return openTasks.filter(task => isTaskActionable(task, todayKey))
    .sort((a, b) => {
      const aToday = getTaskActionDate(a) === todayKey ? 0 : 1;
      const bToday = getTaskActionDate(b) === todayKey ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;

      const aOverdue = getTaskActionDate(a) && getTaskActionDate(a) < todayKey ? 0 : 1;
      const bOverdue = getTaskActionDate(b) && getTaskActionDate(b) < todayKey ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;

      const priorityDifference =
        (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3);
      if (priorityDifference) return priorityDifference;

      if (getTaskActionDate(a) && getTaskActionDate(b)) return getTaskActionDate(a).localeCompare(getTaskActionDate(b));
      if (getTaskActionDate(a)) return -1;
      if (getTaskActionDate(b)) return 1;
      return String(b.updatedAt || b.createdAt || "").localeCompare(
        String(a.updatedAt || a.createdAt || "")
      );
    })
    .slice(0, 5);
}

function getDashboardTaskDueLabel(task) {
  if (task.status === "waiting") return getDueDateInfo(task).label;
  if (!task.dueDate) return "";
  const today = getLocalDateKey();
  if (task.dueDate === today) return "Due today";
  if (task.dueDate < today) return "Overdue";
  return formatEventDate(task.dueDate);
}

function renderDashboardTaskQueue(openTasks) {
  const list = $("dashboardTaskList");
  if (!list) return;

  const queue = getDashboardTaskQueue(openTasks);
  const today = getLocalDateKey();
  const todayCount = openTasks.filter((task) => getTaskActionDate(task) === today).length;
  const overdueCount = openTasks.filter(
    (task) => getTaskActionDate(task) && getTaskActionDate(task) < today
  ).length;

  $("dashboardTaskEyebrow").textContent =
    overdueCount ? "ATTENTION" : todayCount ? "TODAY" : "PRIORITY QUEUE";
  $("dashboardTaskHeading").textContent =
    overdueCount
      ? `${overdueCount} overdue task${overdueCount === 1 ? "" : "s"}`
      : todayCount
        ? `${todayCount} task${todayCount === 1 ? "" : "s"} due today`
        : "What to work on next";
  $("dashboardTaskSubheading").textContent =
    overdueCount
      ? "Clear overdue work first, then move into today."
      : todayCount
        ? "Your time-sensitive work is already sorted to the top."
        : "Urgent and important work is surfaced automatically.";

  $("dashboardTaskEmpty").hidden = queue.length > 0;

  list.innerHTML = queue.map((task) => {
    const dueLabel = getDashboardTaskDueLabel(task);
    const statusLabel =
      typeof getTaskStatusLabel === "function"
        ? getTaskStatusLabel(task.status || (task.completed ? "done" : "todo"))
        : "Open";

    return `
      <button class="dashboard-task-row ${escapeHtml(task.priority || "normal")}"
        type="button" data-dashboard-task-id="${escapeHtml(String(task.id))}">
        <span class="dashboard-task-priority-dot" aria-hidden="true"></span>
        <span class="dashboard-task-copy">
          <strong>${escapeHtml(task.text || "Untitled task")}</strong>
          <span>
            ${escapeHtml(String(task.workspace || "personal"))}
            <em>·</em>
            ${escapeHtml(statusLabel)}
            ${dueLabel ? `<em>·</em><b>${escapeHtml(dueLabel)}</b>` : ""}
          </span>
        </span>
        <span class="dashboard-task-arrow" aria-hidden="true">→</span>
      </button>
    `;
  }).join("");

  list.querySelectorAll("[data-dashboard-task-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const task = tasks.find(
        (item) => String(item.id) === button.dataset.dashboardTaskId
      );
      if (!task) {
        openApp("tasks");
        return;
      }

      openApp("tasks");
      openTaskModal(task, "tasks", task.id);
    });
  });
}

function renderDashboardNextEvent() {
  const upcoming = getUpcomingEvents();
  const nextEvent = upcoming[0];
  const dateBadge = $("dashboardNextEventDateBadge");
  const title = $("dashboardNextEventTitle");
  const meta = $("dashboardNextEventMeta");
  if (!dateBadge || !title || !meta) return;

  if (!nextEvent) {
    dateBadge.textContent = "—";
    title.textContent = "Nothing scheduled";
    meta.textContent = "Your next event will appear here.";
    return;
  }

  const date = new Date(`${nextEvent.date}T00:00:00`);
  dateBadge.innerHTML =
    `<strong>${escapeHtml(String(date.getDate()))}</strong>` +
    `<span>${escapeHtml(date.toLocaleDateString("en-US", { month: "short" }).toUpperCase())}</span>`;
  title.textContent = nextEvent.title || "Untitled event";
  meta.textContent = `${formatEventDate(nextEvent.date)} · ${nextEvent.workspace || "Personal"}`;
}

function renderDashboardStickyNote() {
  const button = $("dashboardStickyNote");
  if (!button) return;

  const sticky = getSortedNoteItems(
    getActiveNoteItems().filter((note) => note.sticky)
  )[0];

  button.dataset.noteId = sticky?.id || "";
  button.classList.toggle("has-note", Boolean(sticky));

  $("dashboardStickyTitle").textContent =
    sticky?.title || "No sticky note";
  $("dashboardStickyPreview").textContent =
    sticky
      ? getNotePreview(sticky, 180)
      : "Mark a note as Sticky and it will surface here.";
  $("dashboardStickyMeta").textContent =
    sticky ? formatNoteUpdatedAt(sticky.updatedAt) : "Open Notes";
}

function getDashboardRecentDocuments() {
  return documents
    .filter((documentItem) => !documentItem.deleted_at)
    .sort((a, b) => {
      const aDate = String(a.updated_at || a.created_at || "");
      const bDate = String(b.updated_at || b.created_at || "");
      return bDate.localeCompare(aDate);
    })
    .slice(0, 3);
}

function renderDashboardRecentDocuments() {
  const list = $("dashboardRecentDocuments");
  if (!list) return;

  const recent = getDashboardRecentDocuments();
  $("dashboardRecentDocumentsEmpty").hidden = recent.length > 0;

  list.innerHTML = recent.map((documentItem) => `
    <button class="dashboard-document-row" type="button"
      data-dashboard-document-id="${escapeHtml(String(documentItem.id))}">
      <span class="dashboard-document-type">${escapeHtml(getDocumentTypeLabel(documentItem))}</span>
      <span class="dashboard-document-copy">
        <strong>${escapeHtml(documentItem.name || "Untitled file")}</strong>
        <small>${escapeHtml(documentItem.folder || "Documents")} · ${escapeHtml(formatDocumentDate(documentItem.updated_at || documentItem.created_at))}</small>
      </span>
      <span aria-hidden="true">→</span>
    </button>
  `).join("");

  list.querySelectorAll("[data-dashboard-document-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const documentItem = documents.find(
        (item) => String(item.id) === button.dataset.dashboardDocumentId
      );
      if (!documentItem) {
        openApp("documents");
        return;
      }

      openApp("documents");
      if (typeof openDocumentPreview === "function") {
        openDocumentPreview(documentItem);
      }
    });
  });
}

function getDashboardOurSpacePlan() {
  const today = getLocalDateKey();
  return [...ourSpacePlans]
    .filter((plan) => plan.status !== "done")
    .sort((a, b) => {
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;

      const aFuture = a.target_date && a.target_date >= today ? 0 : 1;
      const bFuture = b.target_date && b.target_date >= today ? 0 : 1;
      if (aFuture !== bFuture) return aFuture - bFuture;

      if (a.target_date && b.target_date) {
        return a.target_date.localeCompare(b.target_date);
      }
      if (a.target_date) return -1;
      if (b.target_date) return 1;

      return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
    })[0] || null;
}

function renderDashboardOurSpace() {
  const button = $("dashboardOurSpacePlan");
  if (!button) return;

  const plan = getDashboardOurSpacePlan();
  button.dataset.planId = plan?.id || "";
  button.classList.toggle("has-plan", Boolean(plan));

  $("dashboardOurSpaceIcon").textContent =
    plan && typeof getOurSpaceCategoryIcon === "function"
      ? getOurSpaceCategoryIcon(plan.category)
      : "♥";
  $("dashboardOurSpaceTitle").textContent =
    plan?.title || "No active plan yet";

  if (!plan) {
    $("dashboardOurSpaceMeta").textContent =
      "Create something to look forward to.";
    return;
  }

  const meta = [];
  if (plan.target_date) meta.push(formatOurSpaceDate(plan.target_date));
  if (plan.place) meta.push(plan.place);
  meta.push(getOurSpaceStatusLabel(plan.status));
  $("dashboardOurSpaceMeta").textContent = meta.join(" · ");
}

function initializeWindowsHome() {
  const host = document.createElement("div");
  host.id = "windowsHome";
  host.innerHTML = `
    <section class="home-today"><header><h2>Today</h2><button data-home-app="today">Open Today</button></header>
      <div class="home-task-list" id="homeTasks"></div>
      <h3 class="home-upcoming-title">Upcoming</h3><div class="home-task-list" id="homeUpcomingTasks"></div>
      <button id="homeEvent" data-home-app="calendar"></button>
    </section>
    <nav class="home-links" aria-label="Desktop shortcuts">
      <button data-home-app="tasks"><b>✓</b>Tasks</button><button data-home-app="calendar"><b>▦</b>Calendar</button>
      <button data-home-app="notes"><b>✎</b>Notes</button><button data-home-app="documents"><b>▱</b>Documents</button>
    </nav>
    <section class="home-frame" aria-label="Photo slideshow and note">
      <div id="homePhoto"><button data-home-app="memoryframe" class="home-add">Set up Memory Frame</button>
        <div class="home-arrows"><button data-step="-1" aria-label="Previous photo">‹</button><button data-step="1" aria-label="Next photo">›</button></div>
      </div>
      <label class="home-note">My note <textarea id="homeNote" rows="2" placeholder="Write a note…" aria-label="My desktop note"></textarea></label>
    </section>`;
  document.querySelector(".desktop-welcome").append(host);
  const note = $("homeNote");
  const key = "the-box-windows-home-note";
  note.value = localStorage.getItem(key) || "";
  note.addEventListener("input", () => {
    try { localStorage.setItem(key, note.value); }
    catch { showToast("Could not save the desktop note on this device."); }
  });
  host.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button?.dataset.homeApp) openApp(button.dataset.homeApp);
    if (button?.dataset.step) nextMemoryFramePhoto(Number(button.dataset.step));
  });
}

function renderTabletDeadlines() {
  let card = $("tabletDeadlines");
  if (!card) {
    card = document.createElement("section");
    card.id = "tabletDeadlines";
    card.setAttribute("aria-labelledby", "tabletDeadlinesTitle");
    card.innerHTML = '<header><h2 id="tabletDeadlinesTitle">Due soon</h2></header><div class="tablet-deadline-list"></div>';
    document.querySelector(".desktop-summary").before(card);
  }

  const today = getLocalDateKey();
  const end = new Date();
  end.setDate(end.getDate() + 7);
  const cutoff = getLocalDateKey(end);
  const upcoming = tasks.filter(task => !task.completed && getTaskActionDate(task) >= today && getTaskActionDate(task) <= cutoff)
    .sort((a, b) => getTaskActionDate(a).localeCompare(getTaskActionDate(b)))
    .slice(0, 3);
  const list = card.querySelector(".tablet-deadline-list");
  list.replaceChildren();
  if (!upcoming.length) list.textContent = "Nothing due today or in the next 7 days.";
  for (const task of upcoming) {
    const row = document.createElement("button");
    row.type = "button";
    const title = document.createElement("span");
    title.textContent = task.text;
    const due = document.createElement("time");
    due.dateTime = getTaskActionDate(task);
    due.textContent = getDueDateInfo(task).label;
    row.append(title, due);
    row.addEventListener("click", () => openTaskModal(task, "tasks", task.id));
    list.append(row);
  }
}

function createHomeTaskRow(task) {
  const row = document.createElement("label");
  const check = document.createElement("input");
  check.type = "checkbox";
  check.addEventListener("change", () => setTaskStatus(task, "done"));
  const title = document.createElement("span");
  title.textContent = task.text || "Untitled task";
  const due = document.createElement("time");
  due.dateTime = getTaskActionDate(task);
  due.textContent = new Date(`${getTaskActionDate(task)}T00:00:00`).toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" });
  if (task.status === "waiting") {
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Follow up";
    edit.addEventListener("click", () => openTaskModal(task, null, task.id));
    const followUpRow = document.createElement("div");
    followUpRow.className = "home-waiting-row";
    followUpRow.append(edit, title, due);
    return followUpRow;
  }
  row.append(check, title, due);
  return row;
}

function renderWindowsTasks(open, nextEvent) {
  const list = $("homeTasks");
  if (!list) return;
  list.replaceChildren();
  const today = getLocalDateKey();
  const queue = getDashboardTaskQueue(open.filter(task => getTaskActionDate(task) === today ||
    (task.status === "waiting" && isTaskActionable(task, today)))).slice(0, 2);
  if (!queue.length) list.textContent = "No tasks due today.";
  list.append(...queue.map(createHomeTaskRow));

  const upcoming = open.filter(task => getTaskActionDate(task) > today)
    .sort((a, b) => getTaskActionDate(a).localeCompare(getTaskActionDate(b)))
    .slice(0, 3);
  const upcomingList = $("homeUpcomingTasks");
  upcomingList.replaceChildren(...upcoming.map(createHomeTaskRow));
  if (!upcoming.length) upcomingList.textContent = "No upcoming tasks.";
  $("homeEvent").textContent = nextEvent
    ? formatEventDate(nextEvent.date) + " · " + nextEvent.title : "No upcoming event";
}

function renderDashboard() {
  const open = tasks.filter((task) => !task.completed);
  const done = tasks.filter((task) => task.completed);
  const urgent = open.filter((task) => task.priority === "urgent");
  const percent = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0;
  const topPriority =
    urgent[0] ||
    open.find((task) => task.priority === "important") ||
    open[0];

  $("desktopOpenTasks").textContent = open.length;
  $("desktopUrgentTasks").textContent = urgent.length;
  $("dashboardOpen").textContent = open.length;
  $("dashboardUrgent").textContent = urgent.length;
  $("dashboardFocus").textContent = Number(
    localStorage.getItem(STORAGE.focusTotal) || 0
  );

  if ($("dashboardGreeting")) {
    $("dashboardGreeting").textContent = getDashboardGreeting();
  }
  if ($("dashboardDateLabel")) {
    $("dashboardDateLabel").textContent = getDashboardDateLabel();
  }

  $("topPriority").textContent =
    topPriority ? topPriority.text : "Everything is complete";
  $("completionText").textContent =
    tasks.length
      ? `${percent}% of your tasks are complete.`
      : "Your task list is clear. Capture something when you are ready.";
  $("completionPercent").textContent = `${percent}%`;
  $("progressRing").style.background =
    `conic-gradient(var(--accent) ${percent * 3.6}deg, var(--surface-soft) 0deg)`;

  const reminders = getVisibleReminderItems();
  const reminderSummary = getReminderSummary(reminders);
  const pressingReminders = reminderSummary.attention + reminderSummary.today;
  $("dashboardReminderCount").textContent = String(pressingReminders);
  $("dashboardReminderLabel").textContent =
    reminderSummary.attention
      ? `${reminderSummary.attention} need attention`
      : reminderSummary.today
        ? `${reminderSummary.today} due today`
        : reminderSummary.upcoming
          ? `${reminderSummary.upcoming} upcoming`
          : "Nothing pressing";

  $("pharmacyOpenCount").textContent =
    `${open.filter((task) => task.workspace === "pharmacy").length} open`;
  $("clinicOpenCount").textContent =
    `${open.filter((task) => task.workspace === "clinic").length} open`;
  $("skOpenCount").textContent =
    `${open.filter((task) => task.workspace === "sk").length} open`;

  const upcoming = getUpcomingEvents();
  const nextEvent = upcoming[0];
  $("desktopNextEvent").textContent = nextEvent ? nextEvent.title : "None";
  $("desktopNextEventDate").textContent = nextEvent
    ? formatEventDate(nextEvent.date)
    : "No upcoming date";

  renderTabletDeadlines();
  renderWindowsTasks(open, nextEvent);
  renderDashboardTaskQueue(open);
  renderDashboardNextEvent();
  renderDashboardStickyNote();
  renderDashboardRecentDocuments();
  renderDashboardOurSpace();
}

function updateCalendarOverview() {
  const today = new Date();
  const currentMonthKey =
    `${shownYear}-${String(shownMonth + 1).padStart(2, "0")}`;

  const upcoming = getUpcomingEvents();
  const monthEvents = events.filter((event) =>
    String(event.date || "").startsWith(currentMonthKey)
  );
  const monthTasks = tasks.filter((task) =>
    !task.completed && String(task.dueDate || "").startsWith(currentMonthKey)
  );

  if ($("calendarTodayLabel")) {
    $("calendarTodayLabel").textContent =
      today.toLocaleDateString("en-PH", {
        weekday: "long",
        month: "long",
        day: "numeric"
      });
  }
  if ($("calendarUpcomingCount")) {
    $("calendarUpcomingCount").textContent = String(upcoming.length);
  }
  if ($("calendarMonthEventCount")) {
    $("calendarMonthEventCount").textContent = String(monthEvents.length);
  }
  if ($("calendarMonthTaskCount")) {
    $("calendarMonthTaskCount").textContent = String(monthTasks.length);
  }
}

function selectCalendarDate(dateKey) {
  const input = $("eventDate");
  if (!input) return;

  input.value = dateKey;

  const titleInput = $("eventTitle");
  if (titleInput) titleInput.focus();

  if (document.documentElement.classList.contains("phone-ui")) {
    $("eventForm")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function renderCalendar() {
  const calendarDays = $("calendarDays");
  calendarDays.innerHTML = "";

  const firstDay = new Date(shownYear, shownMonth, 1).getDay();
  const numberOfDays = new Date(shownYear, shownMonth + 1, 0).getDate();
  const today = new Date();

  $("calendarTitle").textContent =
    new Date(shownYear, shownMonth).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric"
    });

  updateCalendarOverview();

  for (let index = 0; index < firstDay; index += 1) {
    const spacer = document.createElement("div");
    spacer.className = "calendar-day-spacer";
    spacer.setAttribute("aria-hidden", "true");
    calendarDays.appendChild(spacer);
  }

  for (let day = 1; day <= numberOfDays; day += 1) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = "calendar-day";
    element.textContent = day;

    const isToday =
      day === today.getDate() &&
      shownMonth === today.getMonth() &&
      shownYear === today.getFullYear();

    if (isToday) element.classList.add("today");

    const dateKey =
      `${shownYear}-${String(shownMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    element.dataset.date = dateKey;
    element.setAttribute(
      "aria-label",
      new Date(`${dateKey}T00:00:00`).toLocaleDateString("en-PH", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric"
      })
    );

    if (events.some((event) => event.date === dateKey)) {
      element.classList.add("has-event");
    }

    if (tasks.some((task) => !task.completed && task.dueDate === dateKey)) {
      element.classList.add("has-task-due");
    }

    element.addEventListener("click", () => selectCalendarDate(dateKey));
    calendarDays.appendChild(element);
  }
}

function formatEventDate(dateString) {
  if (!dateString) return "";

  return new Date(`${dateString}T00:00:00`).toLocaleDateString("en-PH", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function getUpcomingEvents() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return [...events]
    .filter((event) => new Date(`${event.date}T00:00:00`) >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function renderEvents() {
  const list = $("eventList");
  const upcoming = getUpcomingEvents();
  list.innerHTML = "";

  upcoming.slice(0, 10).forEach((event) => {
    const date = new Date(`${event.date}T00:00:00`);

    const row = document.createElement("div");
    row.className = "event-item";

    const dateBox = document.createElement("div");
    dateBox.className = "event-date";

    const day = document.createElement("strong");
    day.textContent = date.getDate();

    const month = document.createElement("span");
    month.textContent = date.toLocaleDateString("en-US", { month: "short" });

    dateBox.append(day, month);

    const content = document.createElement("div");

    const title = document.createElement("strong");
    title.textContent = event.title;

    const meta = document.createElement("span");
    meta.className = "task-meta";
    meta.textContent = event.workspace;

    content.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "event-actions";
    const linkedDocuments = getLinkedDocuments("event", event.id);
    if (linkedDocuments.length) {
      const documentsButton = document.createElement("button");
      documentsButton.className = "linked-documents-button";
      documentsButton.type = "button";
      documentsButton.textContent = `▣ ${linkedDocuments.length}`;
      documentsButton.title = `${linkedDocuments.length} linked document${linkedDocuments.length === 1 ? "" : "s"}`;
      documentsButton.addEventListener("click", () => openDocumentsForLinkedItem("event", event));
      actions.appendChild(documentsButton);
    }

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.textContent = "✕";

    deleteButton.addEventListener("click", () => {
      events = events.filter((item) => item.id !== event.id);
      saveJSON(STORAGE.events, events);
      renderAll();
      showToast("Event deleted");
    });

    actions.appendChild(deleteButton);
    row.append(dateBox, content, actions);
    list.appendChild(row);
  });

  $("emptyEvents").style.display = upcoming.length ? "none" : "block";
  updateCalendarOverview();
}

function formatMoney(amount) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP"
  }).format(amount);
}

function renderFinance() {
  const income = financeEntries
    .filter((entry) => entry.type === "income")
    .reduce((sum, entry) => sum + entry.amount, 0);

  const expenses = financeEntries
    .filter((entry) => entry.type === "expense")
    .reduce((sum, entry) => sum + entry.amount, 0);

  $("financeIncome").textContent = formatMoney(income);
  $("financeExpenses").textContent = formatMoney(expenses);
  $("financeBalance").textContent = formatMoney(income - expenses);

  const list = $("financeList");
  list.innerHTML = "";

  financeEntries.slice(0, 20).forEach((entry) => {
    const row = document.createElement("div");
    row.className = `finance-item ${entry.type}`;

    const content = document.createElement("div");

    const title = document.createElement("strong");
    title.textContent = entry.description;

    const meta = document.createElement("span");
    meta.className = "task-meta";
    meta.textContent = `${entry.workspace} · ${entry.type}`;

    content.append(title, meta);

    const amount = document.createElement("strong");
    amount.textContent = formatMoney(entry.amount);

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.textContent = "✕";

    deleteButton.addEventListener("click", () => {
      financeEntries = financeEntries.filter((item) => item.id !== entry.id);
      saveJSON(STORAGE.finance, financeEntries);
      renderFinance();
      renderActivityTimeline();
      renderWorkspacesHub();
      showToast("Finance entry deleted");
    });

    row.append(content, amount, deleteButton);
    list.appendChild(row);
  });

  $("emptyFinance").style.display = financeEntries.length ? "none" : "block";
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;

  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  const digits = size >= 10 ? 0 : 1;
  return `${size.toFixed(digits)} ${units[unitIndex]}`;
}

function getDocumentTypeLabel(documentItem) {
  const name = String(documentItem.name || "");
  const extension = name.includes(".")
    ? name.split(".").pop().toUpperCase().slice(0, 4)
    : "FILE";

  if ((documentItem.mime_type || "").startsWith("image/")) return "IMG";
  return extension || "FILE";
}

function formatDocumentDate(timestamp) {
  if (!timestamp) return "Unknown date";

  return new Date(timestamp).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function parseDocumentExpiryDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function getDocumentTags(documentItem) {
  const source = Array.isArray(documentItem.tags)
    ? documentItem.tags
    : String(documentItem.tags || "").split(",");
  const seen = new Set();
  return source
    .map((tag) => String(tag || "").trim().replace(/\s+/g, " ").slice(0, 40))
    .filter((tag) => {
      if (!tag) return false;
      const key = tag.toLocaleLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 20);
}

function getDocumentCompliance(documentItem) {
  const expiry = parseDocumentExpiryDate(documentItem.expiry_date);
  const reminderValue = Number(documentItem.reminder_days ?? 30);
  const reminderDays = Number.isFinite(reminderValue) ? Math.max(0, reminderValue) : 30;
  if (!expiry) return { key: "no-expiry", label: "No expiry date", days: null, expiry: null, reminderDays };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((expiry.getTime() - today.getTime()) / 86400000);
  if (days < 0) return { key: "expired", label: `Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago`, days, expiry, reminderDays };
  if (days <= reminderDays) {
    const label = days === 0 ? "Expires today" : `Expires in ${days} day${days === 1 ? "" : "s"}`;
    return { key: "expiring", label, days, expiry, reminderDays };
  }
  return { key: "active", label: "Active", days, expiry, reminderDays };
}

function formatDocumentExpiryDate(value) {
  const date = parseDocumentExpiryDate(value);
  if (!date) return "Not set";
  return date.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

function normalizeDocumentTagInput(value) {
  return getDocumentTags({ tags: value });
}

function normalizeDocumentLinkIds(value) {
  const raw = Array.isArray(value) ? value : [];
  const seen = new Set();
  return raw
    .map((item) => String(item ?? "").trim())
    .filter((item) => {
      if (!item || seen.has(item)) return false;
      seen.add(item);
      return true;
    });
}

function getDocumentLinkedTaskIds(documentItem) {
  return normalizeDocumentLinkIds(documentItem?.linked_task_ids);
}

function getDocumentLinkedEventIds(documentItem) {
  return normalizeDocumentLinkIds(documentItem?.linked_event_ids);
}

function getLinkedDocuments(type, itemId) {
  const id = String(itemId);
  return documents.filter((documentItem) => {
    if (documentItem.deleted_at) return false;
    const ids = type === "task"
      ? getDocumentLinkedTaskIds(documentItem)
      : getDocumentLinkedEventIds(documentItem);
    return ids.includes(id);
  });
}

function openDocumentsForLinkedItem(type, item) {
  activeDocumentLinkFilter = {
    type,
    id: String(item.id),
    label: type === "task" ? item.text : item.title
  };
  activeDocumentFolder = "all";
  documentSearchTerm = "";
  documentComplianceFilter = "all";
  if ($("documentSearch")) $("documentSearch").value = "";
  if ($("documentComplianceFilter")) $("documentComplianceFilter").value = "all";
  openApp("documents");
  renderDocuments();
}

function clearDocumentLinkFilter() {
  activeDocumentLinkFilter = null;
  renderDocuments();
}

function getSelectedOptionValues(selectElement) {
  return Array.from(selectElement?.selectedOptions || []).map((option) => option.value);
}

function populateDocumentLinkSelectors(documentItem) {
  const taskSelect = $("documentDetailsTaskLinks");
  const eventSelect = $("documentDetailsEventLinks");
  if (!taskSelect || !eventSelect) return;

  const linkedTaskIds = new Set(getDocumentLinkedTaskIds(documentItem));
  const linkedEventIds = new Set(getDocumentLinkedEventIds(documentItem));

  taskSelect.innerHTML = "";
  [...tasks]
    .sort((first, second) => Number(first.completed) - Number(second.completed) || String(first.text).localeCompare(String(second.text)))
    .forEach((task) => {
      const option = document.createElement("option");
      option.value = String(task.id);
      option.textContent = `${task.completed ? "✓" : "○"} ${task.text} · ${task.workspace}`;
      option.selected = linkedTaskIds.has(option.value);
      taskSelect.appendChild(option);
    });

  eventSelect.innerHTML = "";
  [...events]
    .sort((first, second) => String(first.date).localeCompare(String(second.date)))
    .forEach((event) => {
      const option = document.createElement("option");
      option.value = String(event.id);
      option.textContent = `${formatEventDate(event.date)} · ${event.title}`;
      option.selected = linkedEventIds.has(option.value);
      eventSelect.appendChild(option);
    });

  if (!tasks.length) {
    const option = document.createElement("option");
    option.disabled = true;
    option.textContent = "No tasks available";
    taskSelect.appendChild(option);
  }

  if (!events.length) {
    const option = document.createElement("option");
    option.disabled = true;
    option.textContent = "No calendar events available";
    eventSelect.appendChild(option);
  }
}

function renderDocumentLinkFilterBanner() {
  const banner = $("documentLinkFilterBanner");
  if (!banner) return;
  banner.classList.toggle("hidden", !activeDocumentLinkFilter);
  if (activeDocumentLinkFilter) {
    const typeLabel = activeDocumentLinkFilter.type === "task" ? "task" : "event";
    $("documentLinkFilterText").textContent = `Showing documents linked to ${typeLabel}: ${activeDocumentLinkFilter.label}`;
  }
}

function buildDocumentRelatedItems(documentItem, container, { interactive = true } = {}) {
  container.innerHTML = "";
  const taskIds = new Set(getDocumentLinkedTaskIds(documentItem));
  const eventIds = new Set(getDocumentLinkedEventIds(documentItem));
  const linkedTasks = tasks.filter((task) => taskIds.has(String(task.id)));
  const linkedEvents = events.filter((event) => eventIds.has(String(event.id)));

  if (!linkedTasks.length && !linkedEvents.length) {
    const empty = document.createElement("em");
    empty.textContent = "No linked tasks or events.";
    container.appendChild(empty);
    return;
  }

  linkedTasks.forEach((task) => {
    const chip = document.createElement(interactive ? "button" : "span");
    if (interactive) chip.type = "button";
    chip.className = "document-related-chip task-link";
    chip.textContent = `Task · ${task.text}`;
    if (interactive) chip.addEventListener("click", () => {
      closeDocumentPreview();
      activeFilter = "all";
      activeWorkspaceFilter = "all";
      document.querySelectorAll(".filter").forEach((button) => {
        button.classList.toggle("active", button.dataset.filter === "all");
      });
      $("workspaceFilter").value = "all";
      openApp("tasks");
      searchTerm = task.text;
      $("globalSearch").value = task.text;
      renderTasks();
    });
    container.appendChild(chip);
  });

  linkedEvents.forEach((eventItem) => {
    const chip = document.createElement(interactive ? "button" : "span");
    if (interactive) chip.type = "button";
    chip.className = "document-related-chip event-link";
    chip.textContent = `Event · ${eventItem.title}`;
    if (interactive) chip.addEventListener("click", () => {
      closeDocumentPreview();
      shownMonth = new Date(`${eventItem.date}T00:00:00`).getMonth();
      shownYear = new Date(`${eventItem.date}T00:00:00`).getFullYear();
      openApp("calendar");
      renderCalendar();
    });
    container.appendChild(chip);
  });
}

function normalizeFolderName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ");
}

function getCustomDocumentFolderNames() {
  return documentFolders
    .map((folder) => normalizeFolderName(folder.name))
    .filter(Boolean)
    .sort((first, second) =>
      first.localeCompare(second, undefined, { sensitivity: "base" })
    );
}

function getAllDocumentFolderNames() {
  const names = [...DEFAULT_DOCUMENT_FOLDERS, ...getCustomDocumentFolderNames()];
  const seen = new Set();

  return names.filter((name) => {
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getFolderIcon(folderName) {
  const defaultIcons = {
    FDA: "F",
    PhilHealth: "P",
    Suppliers: "S",
    SK: "K",
    HR: "H",
    Finance: "₱",
    Legal: "§",
    Personal: "L"
  };

  return defaultIcons[folderName] || normalizeFolderName(folderName).charAt(0).toUpperCase() || "◆";
}

function selectDocumentFolder(folderName) {
  activeDocumentFolder = folderName;
  activeDocumentLinkFilter = null;
  renderDocuments();
}

function renderDocumentFolderControls() {
  const list = $("documentFolderList");
  const select = $("documentUploadFolder");
  if (!list || !select) return;

  const previousSelection = select.value;
  const folderNames = getAllDocumentFolderNames();

  list.innerHTML = "";
  folderNames.forEach((folderName) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "document-folder";
    button.dataset.documentFolder = folderName;

    const icon = document.createElement("span");
    icon.textContent = getFolderIcon(folderName);

    const label = document.createElement("strong");
    label.textContent = folderName;

    const count = document.createElement("small");
    count.dataset.documentCount = folderName;
    count.textContent = documents.filter(
      (documentItem) => !documentItem.deleted_at && documentItem.folder === folderName
    ).length;

    button.append(icon, label, count);
    button.addEventListener("click", () => selectDocumentFolder(folderName));
    list.appendChild(button);
  });

  select.innerHTML = "";
  folderNames.forEach((folderName) => {
    const option = document.createElement("option");
    option.value = folderName;
    option.textContent = folderName;
    select.appendChild(option);
  });

  const preferredSelection = folderNames.includes(previousSelection)
    ? previousSelection
    : folderNames.includes(activeDocumentFolder)
      ? activeDocumentFolder
      : folderNames.includes("Personal")
        ? "Personal"
        : folderNames[0] || "";

  select.value = preferredSelection;
}

function getVisibleDocuments() {
  const normalizedSearch = documentSearchTerm.toLocaleLowerCase();

  const filtered = documents.filter((documentItem) => {
    const isDeleted = Boolean(documentItem.deleted_at);
    const matchesFolder = activeDocumentFolder === "trash"
      ? isDeleted
      : !isDeleted && (
          activeDocumentFolder === "all" ||
          (activeDocumentFolder === "favorites" && documentItem.is_favorite) ||
          documentItem.folder === activeDocumentFolder
        );

    const searchableText = [
      documentItem.name,
      documentItem.folder,
      documentItem.details,
      ...getDocumentTags(documentItem)
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase();

    const compliance = getDocumentCompliance(documentItem);
    const matchesCompliance = documentComplianceFilter === "all" ||
      compliance.key === documentComplianceFilter ||
      (documentComplianceFilter === "attention" && ["expiring", "expired"].includes(compliance.key));

    const linkedIds = activeDocumentLinkFilter?.type === "task"
      ? getDocumentLinkedTaskIds(documentItem)
      : getDocumentLinkedEventIds(documentItem);
    const matchesLinkedItem = !activeDocumentLinkFilter || linkedIds.includes(activeDocumentLinkFilter.id);

    return matchesFolder && matchesCompliance && matchesLinkedItem && searchableText.includes(normalizedSearch);
  });

  const sortMode = $("documentSort")?.value || "newest";

  return [...filtered].sort((first, second) => {
    if (sortMode === "oldest") {
      return String(first.created_at).localeCompare(String(second.created_at));
    }

    if (sortMode === "name") {
      return String(first.name).localeCompare(String(second.name), undefined, {
        sensitivity: "base"
      });
    }

    if (sortMode === "size") {
      return Number(second.size_bytes || 0) - Number(first.size_bytes || 0);
    }

    if (sortMode === "expirySoon" || sortMode === "expiryLatest") {
      const firstTime = parseDocumentExpiryDate(first.expiry_date)?.getTime();
      const secondTime = parseDocumentExpiryDate(second.expiry_date)?.getTime();
      if (firstTime == null && secondTime == null) return String(first.name).localeCompare(String(second.name));
      if (firstTime == null) return 1;
      if (secondTime == null) return -1;
      return sortMode === "expirySoon" ? firstTime - secondTime : secondTime - firstTime;
    }

    return String(second.created_at).localeCompare(String(first.created_at));
  });
}

function setDocumentUploadStatus(message = "", type = "") {
  const element = $("documentUploadStatus");
  if (!element) return;

  element.textContent = message;
  element.className = `document-upload-status ${type}`.trim();
}


function initializeFileDrop() {
  const panel = document.createElement("details");
  panel.id = "fileDropPanel";
  panel.innerHTML = `<summary>10-minute File Drop</summary>
    <p>Drop files here or choose them from your device. Download them within 10 minutes on any device signed in to your account. Up to 25 MB per file.</p>
    <input type="file" multiple hidden>
    <button type="button" class="secondary-button" data-pick>Choose files</button>
    <button type="button" class="secondary-button" data-refresh>Refresh</button>
    <p role="status" data-status></p><div data-transfers></div>`;
  document.querySelector(".documents-hero").after(panel);
  const input = panel.querySelector("input");
  const pick = panel.querySelector("[data-pick]");
  const status = panel.querySelector("[data-status]");
  const list = panel.querySelector("[data-transfers]");
  function addShortcut(host, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "file-drop-shortcut " + className;
    button.textContent = "File Drop";
    button.addEventListener("click", () => {
      openApp("documents");
      panel.open = true;
      requestAnimationFrame(() => {
        panel.scrollIntoView({block:"start", behavior:"instant"});
        panel.querySelector("summary").focus({preventScroll:true});
      });
    });
    host.append(button);
  }
  addShortcut(document.querySelector(".desktop-welcome"), "desktop-drop-shortcut");
  addShortcut(document.querySelector(".dashboard-command-hero"), "phone-drop-shortcut");
  let revision = 0;
  let sending = false;
  let expiryTimer;
  const previews = new Map();
  function prunePreviews(livePaths = new Set()) {
    for (const [path, item] of previews) {
      if (livePaths.has(path)) continue;
      previews.delete(path);
      if (item.url) URL.revokeObjectURL(item.url);
    }
  }

  async function loadPreview(image) {
    const path = image.dataset.previewPath;
    let item = previews.get(path);
    if (!item) {
      item = {};
      previews.set(path, item);
      item.pending = (async () => {
        const original = await window.BoxCloud.downloadDrop(path);
        if (previews.get(path) !== item) return;
        const thumb = await createMemoryFrameThumbnail(original);
        if (previews.get(path) === item) item.url = URL.createObjectURL(thumb || original);
      })().catch(() => { if (previews.get(path) === item) previews.delete(path); });
    }
    await item.pending;
    if (!image.isConnected) return;
    if (previews.get(path) !== item || !item.url) { image.alt = "Preview unavailable"; return; }
    image.src = item.url;
  }
  function active() {
    return panel.open && !document.hidden && isAppWindowOpen("documents");
  }
  async function refresh() {
    if (!active()) return;
    const token = ++revision;
    const started = Date.now();
    if (!window.BoxCloud?.isReady()) {
      prunePreviews();
      list.replaceChildren();
      status.textContent = "Sign in to send and receive files.";
      return;
    }
    try {
      const rows = await window.BoxCloud.listDrops();
      if (token !== revision) return;
      clearTimeout(expiryTimer);
      prunePreviews(new Set(rows.filter(entry => started + entry.remaining_seconds * 1000 > Date.now()).map(entry => entry.path)));
      list.replaceChildren();
      let earliest = Infinity;
      for (const entry of rows) {
        const expires = started + entry.remaining_seconds * 1000;
        if (expires <= Date.now()) continue;
        earliest = Math.min(earliest, expires);
        const row = document.createElement("div");
        const title = document.createElement("span");
        title.textContent = entry.filename;
        const time = document.createElement("small");
        time.dataset.expires = String(expires);
        updateCountdown(time);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary-button";
        button.textContent = "Download";
        button.addEventListener("click", async () => {
          const owner = currentDocumentUserId;
          button.disabled = true;
          try {
            const blob = await window.BoxCloud.downloadDrop(entry.path);
            if (owner !== currentDocumentUserId) return;
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = entry.filename;
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
          } catch {
            status.textContent = "Download unavailable. The transfer may have expired.";
            void refresh();
          } finally { button.disabled = false; }
        });
        row.append(title, time, button);
        list.append(row);
        if (entry.mime_type?.startsWith("image/") || /\.(?:jpe?g|jfif|png|webp|gif|avif|bmp|heic|heif|tiff?)$/i.test(entry.filename)) {
          const image = document.createElement("img");
          image.className = "file-drop-thumb";
          image.alt = "Loading photo";
          image.addEventListener("error", () => { image.alt = "Preview unavailable"; }, {once:true});
          image.dataset.previewPath = entry.path;
          image.addEventListener("load", () => image.classList.add("ready"), {once:true});
          row.prepend(image);
          if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(entry.thumbnail || "")) image.src = entry.thumbnail;
          else void loadPreview(image);
        }
      }
      if (!list.childElementCount) list.textContent = "No active transfers.";
      if (Number.isFinite(earliest)) expiryTimer = setTimeout(() => {
        prunePreviews(new Set(rows.filter(entry => started + entry.remaining_seconds * 1000 > Date.now()).map(entry => entry.path)));
        list.replaceChildren();
        void refresh();
      }, Math.max(0, earliest - Date.now()));
    } catch {
      if (token === revision) status.textContent = "Could not refresh transfers. Try Refresh.";
    }
  }
  async function send(files) {
    if (!files.length || sending) return;
    if (!window.BoxCloud?.isReady()) { openAuthOverlay(); return; }
    const owner = currentDocumentUserId;
    sending = true;
    pick.disabled = true;
    let uploaded = 0;
    let failed = 0;
    for (const file of files) {
      if (owner !== currentDocumentUserId) break;
      status.textContent = "Uploading " + file.name;
      try {
        let thumbnail = null;
        if (file.size <= 25 * 1024 * 1024 && (file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|avif)$/i.test(file.name))) {
          const preview = await createMemoryFrameThumbnail(file, 72);
          if (preview && preview.size < 6000) {
            thumbnail = await new Promise(resolve => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(preview);
            });
          }
        }
        if (owner !== currentDocumentUserId) break;
        await window.BoxCloud.uploadDrop(file, thumbnail);
        uploaded++;
      }
      catch { failed++; }
    }
    sending = false;
    pick.disabled = false;
    if (owner !== currentDocumentUserId) return;
    status.textContent = uploaded + " uploaded." + (failed ? " " + failed + " failed. Check the 25 MB limit and your connection." : "");
    await refresh();
  }
  pick.addEventListener("click", () => window.BoxCloud?.isReady() ? input.click() : openAuthOverlay());
  input.addEventListener("change", () => { const files = Array.from(input.files); input.value = ""; void send(files); });
  panel.addEventListener("dragover", e => {
    if (!Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = sending ? "none" : "copy";
    panel.classList.add("drag-over");
  });
  panel.addEventListener("dragleave", e => {
    if (!panel.contains(e.relatedTarget)) panel.classList.remove("drag-over");
  });
  panel.addEventListener("drop", e => {
    e.preventDefault();
    panel.classList.remove("drag-over");
    panel.open = true;
    void send(Array.from(e.dataTransfer.files));
  });
  panel.querySelector("[data-refresh]").addEventListener("click", refresh);
  panel.addEventListener("toggle", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("focus", refresh);
  let account = currentDocumentUserId;
  window.addEventListener("boxcloudstatus", event => {
    const next = event.detail?.session?.user?.id || null;
    if (account === next) return;
    account = next;
    prunePreviews();
    revision++;
    clearTimeout(expiryTimer);
    list.replaceChildren();
    status.textContent = "";
    void refresh();
  });
  function updateCountdown(label) {
    const seconds = Math.max(0, Math.ceil((Number(label.dataset.expires) - Date.now()) / 1000));
    label.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") + " left";
  }
  setInterval(() => {
    if (active()) list.querySelectorAll("[data-expires]").forEach(updateCountdown);
  }, 1000);
  setInterval(refresh, 30000);
  return refresh;
}

function updateDocumentAccessUI() {
  const ready = Boolean(window.BoxCloud?.isReady());
  const notice = $("documentAuthNotice");
  if (!notice) return;

  notice.classList.toggle("hidden", ready);

  [
    "chooseDocumentFilesButton",
    "documentUploadFolder",
    "documentUploadDetails",
    "documentUploadExpiryDate",
    "documentUploadReminderDays",
    "documentUploadTags",
    "documentComplianceFilter",
    "refreshDocumentsButton",
    "addDocumentFolderButton"
  ].forEach((id) => {
    const element = $(id);
    if (element) element.disabled = !ready || documentsLoading;
  });

  const uploadButton = $("uploadDocumentsButton");
  const selectedFiles = $("documentFiles")?.files?.length || 0;
  if (uploadButton) {
    uploadButton.disabled = !ready || documentsLoading || selectedFiles === 0;
  }
}

function renderDocumentCounts() {
  const activeDocuments = documents.filter((documentItem) => !documentItem.deleted_at);
  const trashedDocuments = documents.filter((documentItem) => documentItem.deleted_at);
  const totalSize = activeDocuments.reduce(
    (sum, documentItem) => sum + Number(documentItem.size_bytes || 0),
    0
  );
  const favorites = activeDocuments.filter((documentItem) => documentItem.is_favorite).length;

  $("documentTotalCount").textContent = activeDocuments.length;
  $("documentFavoriteCount").textContent = favorites;
  $("documentStorageUsed").textContent = formatBytes(totalSize);

  if ($("documentLatestUpload")) {
    const latest = [...activeDocuments].sort((a, b) =>
      String(b.updated_at || b.created_at || "").localeCompare(
        String(a.updated_at || a.created_at || "")
      )
    )[0];

    if (!latest) {
      $("documentLatestUpload").textContent = "—";
      $("documentLatestUpload").title = "No active files";
    } else {
      const latestDate = new Date(latest.updated_at || latest.created_at);
      const today = new Date();
      const sameDay =
        latestDate.getFullYear() === today.getFullYear() &&
        latestDate.getMonth() === today.getMonth() &&
        latestDate.getDate() === today.getDate();

      $("documentLatestUpload").textContent = sameDay
        ? "Today"
        : latestDate.toLocaleDateString("en-PH", {
            month: "short",
            day: "numeric"
          });
      $("documentLatestUpload").title = latest.name || "Latest active file";
    }
  }

  $("documentAllFolderCount").textContent = activeDocuments.length;
  $("documentFavoritesFolderCount").textContent = favorites;
  $("documentTrashFolderCount").textContent = trashedDocuments.length;

  const complianceItems = activeDocuments.map((documentItem) => ({
    documentItem,
    compliance: getDocumentCompliance(documentItem)
  }));
  const tracked = complianceItems.filter((item) => item.compliance.expiry).length;
  const expiring = complianceItems.filter((item) => item.compliance.key === "expiring").length;
  const expired = complianceItems.filter((item) => item.compliance.key === "expired").length;
  $("documentTrackedExpiryCount").textContent = tracked;
  $("documentExpiringCount").textContent = expiring;
  $("documentExpiredCount").textContent = expired;

  const notice = $("documentComplianceNotice");
  const noticeText = $("documentComplianceNoticeText");
  const attention = expiring + expired;
  notice.classList.toggle("hidden", attention === 0 || !window.BoxCloud?.isReady());
  if (attention) {
    const parts = [];
    if (expired) parts.push(`${expired} expired`);
    if (expiring) parts.push(`${expiring} expiring soon`);
    noticeText.textContent = `${parts.join(" and ")} document${attention === 1 ? "" : "s"} need attention.`;
    if (!complianceReminderShown && !documentsLoading) {
      complianceReminderShown = true;
      setTimeout(() => showToast(`${attention} document deadline${attention === 1 ? "" : "s"} need attention`), 250);
    }
  }

  document.querySelectorAll("[data-document-count]").forEach((element) => {
    const folder = element.dataset.documentCount;
    element.textContent = activeDocuments.filter(
      (documentItem) => documentItem.folder === folder
    ).length;
  });
}

function openDocumentFolderModal() {
  if (!window.BoxCloud?.isReady()) {
    openAuthOverlay();
    return;
  }

  $("documentFolderName").value = "";
  $("documentFolderModal").classList.add("open");
  $("documentFolderModal").setAttribute("aria-hidden", "false");
  setTimeout(() => $("documentFolderName").focus(), 40);
}

function closeDocumentFolderModal() {
  $("documentFolderModal").classList.remove("open");
  $("documentFolderModal").setAttribute("aria-hidden", "true");
}

function updateDocumentDetailsCharacterCount() {
  const value = $("documentDetailsInput")?.value || "";
  $("documentDetailsCharacterCount").textContent = value.length;
}

function openDocumentDetailsModal(documentItem) {
  $("documentDetailsId").value = documentItem.id;
  $("documentDetailsFileName").textContent = documentItem.name;
  $("documentDetailsInput").value = documentItem.details || "";
  $("documentDetailsExpiryDate").value = documentItem.expiry_date || "";
  $("documentDetailsReminderDays").value = String(documentItem.reminder_days ?? 30);
  $("documentDetailsTags").value = getDocumentTags(documentItem).join(", ");
  populateDocumentLinkSelectors(documentItem);
  updateDocumentDetailsCharacterCount();
  $("documentDetailsModal").classList.add("open");
  $("documentDetailsModal").setAttribute("aria-hidden", "false");
  setTimeout(() => $("documentDetailsInput").focus(), 40);
}

function closeDocumentDetailsModal() {
  $("documentDetailsModal").classList.remove("open");
  $("documentDetailsModal").setAttribute("aria-hidden", "true");
}



function getSmartDocumentExtension(documentItem) {
  const name = String(documentItem?.name || "").toLocaleLowerCase();
  const lastDot = name.lastIndexOf(".");
  return lastDot >= 0 ? name.slice(lastDot + 1) : "";
}

function getSmartDocumentSupport(documentItem) {
  const extension = getSmartDocumentExtension(documentItem);
  const mime = String(documentItem?.mime_type || "").toLocaleLowerCase();

  if (extension === "pdf" || mime === "application/pdf") {
    return { key: "pdf", label: "PDF text extraction", supported: true };
  }
  if (extension === "docx") return { key: "docx", label: "Word DOCX text extraction", supported: true };
  if (extension === "pptx") return { key: "pptx", label: "PowerPoint PPTX text extraction", supported: true };
  if (extension === "xlsx") return { key: "xlsx", label: "Excel XLSX text extraction", supported: true };
  if (extension === "odt") return { key: "odt", label: "OpenDocument text extraction", supported: true };
  if (extension === "rtf") return { key: "rtf", label: "RTF text extraction", supported: true };

  const textExtensions = new Set([
    "txt", "md", "markdown", "csv", "tsv", "json", "html", "htm", "xml",
    "log", "eml", "ini", "yaml", "yml", "css", "js", "mjs", "sql"
  ]);

  if (mime.startsWith("text/") || textExtensions.has(extension)) {
    return { key: "text", label: "Plain-text extraction", supported: true };
  }

  return {
    key: "unsupported",
    label: "Text extraction unavailable for this file type",
    supported: false
  };
}

function getSmartDocumentCacheKey(documentItem) {
  const version = Math.max(1, Number(documentItem?.current_version || 1));
  return `${String(documentItem?.id || "unknown")}:v${version}`;
}

function openSmartTextDatabase() {
  if (!window.indexedDB) return Promise.resolve(null);
  if (smartTextDatabasePromise) return smartTextDatabasePromise;

  smartTextDatabasePromise = new Promise((resolve) => {
    const request = indexedDB.open(SMART_TEXT_DB_NAME, SMART_TEXT_DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SMART_TEXT_STORE)) {
        const store = database.createObjectStore(SMART_TEXT_STORE, { keyPath: "key" });
        store.createIndex("documentId", "documentId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      console.warn("Smart text cache is unavailable:", request.error);
      resolve(null);
    };
  });

  return smartTextDatabasePromise;
}

async function getCachedSmartDocumentText(documentItem) {
  const database = await openSmartTextDatabase();
  if (!database) return null;
  const key = getSmartDocumentCacheKey(documentItem);

  return new Promise((resolve) => {
    const transaction = database.transaction(SMART_TEXT_STORE, "readonly");
    const request = transaction.objectStore(SMART_TEXT_STORE).get(key);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => resolve(null);
  });
}

async function saveCachedSmartDocumentText(documentItem, record) {
  const database = await openSmartTextDatabase();
  if (!database) return false;

  const payload = {
    ...record,
    key: getSmartDocumentCacheKey(documentItem),
    documentId: String(documentItem.id),
    version: Math.max(1, Number(documentItem.current_version || 1)),
    name: documentItem.name,
    savedAt: new Date().toISOString()
  };

  return new Promise((resolve) => {
    const transaction = database.transaction(SMART_TEXT_STORE, "readwrite");
    transaction.objectStore(SMART_TEXT_STORE).put(payload);
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => resolve(false);
  });
}

async function deleteCachedSmartDocumentText(documentItem) {
  const database = await openSmartTextDatabase();
  if (!database) return false;
  const key = getSmartDocumentCacheKey(documentItem);

  return new Promise((resolve) => {
    const transaction = database.transaction(SMART_TEXT_STORE, "readwrite");
    transaction.objectStore(SMART_TEXT_STORE).delete(key);
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => resolve(false);
  });
}

function normalizeSmartExtractedText(value) {
  return String(value || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\t ]+\n/g, "\n")
    .replace(/\n[\t ]+/g, "\n")
    .replace(/[\t ]{3,}/g, "  ")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

function setSmartDocumentStatus(message, type = "") {
  const element = $("documentSmartStatus");
  if (!element) return;
  element.textContent = message;
  element.className = `document-smart-status ${type}`.trim();
}

function setSmartDocumentBusy(busy) {
  smartDocumentExtractionBusy = busy;
  const support = getSmartDocumentSupport(smartDocumentItem);
  const extractButton = $("extractDocumentTextButton");
  const refreshButton = $("refreshDocumentTextButton");
  const clearButton = $("clearDocumentTextCacheButton");

  if (extractButton) {
    extractButton.disabled = busy || !support.supported;
    extractButton.textContent = busy ? "Extracting…" : (smartDocumentRecord ? "Use saved text" : "Extract text");
  }
  if (refreshButton) refreshButton.disabled = busy || !support.supported || !smartDocumentRecord;
  if (clearButton) clearButton.disabled = busy || !smartDocumentRecord;
}

function countSmartWords(text) {
  const matches = String(text || "").trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

function getSmartSelectedText({ fallbackToAll = false } = {}) {
  const textarea = $("documentSmartText");
  if (!textarea) return "";
  const start = textarea.selectionStart || 0;
  const end = textarea.selectionEnd || 0;
  const selected = start !== end ? textarea.value.slice(start, end).trim() : "";
  if (selected) return selected;
  return fallbackToAll ? textarea.value.trim() : "";
}

function updateSmartSelectionStats() {
  const selection = getSmartSelectedText();
  const element = $("documentSmartSelectionStats");
  if (!element) return;
  element.textContent = selection
    ? `${selection.length.toLocaleString("en-PH")} selected characters`
    : "No passage selected";
}

function updateSmartActionButtons() {
  const hasText = Boolean(smartDocumentRecord?.text);
  [
    "copySelectedDocumentTextButton",
    "createTaskFromDocumentTextButton",
    "createEventFromDocumentTextButton",
    "copyAllDocumentTextButton",
    "exportDocumentTextReportButton",
    "copyDocumentForChatGPTButton"
  ].forEach((id) => {
    const button = $(id);
    if (button) button.disabled = !hasText || smartDocumentExtractionBusy;
  });
  if ($("documentSmartSearch")) $("documentSmartSearch").disabled = !hasText;
}

function renderSmartDocumentRecord(record, { fromCache = false } = {}) {
  smartDocumentRecord = record;
  const text = String(record?.text || "");
  $("documentSmartText").value = text;
  $("documentSmartSearch").value = "";
  smartDocumentSearchMatches = [];
  smartDocumentSearchIndex = -1;
  $("documentSmartMatchCount").textContent = "0 matches";
  $("documentSmartPreviousMatch").disabled = true;
  $("documentSmartNextMatch").disabled = true;

  if (text) {
    const words = countSmartWords(text);
    const details = [
      `${text.length.toLocaleString("en-PH")} characters`,
      `${words.toLocaleString("en-PH")} words`
    ];
    if (record.pages) details.push(`${record.pages} page${record.pages === 1 ? "" : "s"}`);
    if (record.sheets) details.push(`${record.sheets} sheet${record.sheets === 1 ? "" : "s"}`);
    if (record.slides) details.push(`${record.slides} slide${record.slides === 1 ? "" : "s"}`);
    if (record.truncated) details.push("text limit reached");
    $("documentSmartTextStats").textContent = details.join(" · ");
    setSmartDocumentStatus(
      fromCache
        ? `Loaded locally saved text from ${formatDocumentDate(record.savedAt)}.`
        : "Text extracted and saved locally on this device.",
      "success"
    );
  } else {
    $("documentSmartTextStats").textContent = "No readable text found";
  }

  updateSmartSelectionStats();
  updateSmartActionButtons();
  setSmartDocumentBusy(false);
}

function resetSmartDocumentReader() {
  smartDocumentRecord = null;
  smartDocumentSearchMatches = [];
  smartDocumentSearchIndex = -1;
  $("documentSmartText").value = "";
  $("documentSmartSearch").value = "";
  $("documentSmartSearch").disabled = true;
  $("documentSmartMatchCount").textContent = "0 matches";
  $("documentSmartPreviousMatch").disabled = true;
  $("documentSmartNextMatch").disabled = true;
  $("documentSmartTextStats").textContent = "No local text saved";
  $("documentSmartSelectionStats").textContent = "No passage selected";
  updateSmartActionButtons();
}

async function openDocumentSmartTools(documentItem) {
  if (!documentItem) return;
  smartDocumentItem = documentItem;
  resetSmartDocumentReader();

  const support = getSmartDocumentSupport(documentItem);
  $("documentSmartToolsFileName").textContent = documentItem.name;
  $("documentSmartSupportLabel").textContent = support.label;
  $("documentSmartSupportHelp").textContent = support.supported
    ? "Text is extracted locally in your browser and saved only on this device for faster reuse."
    : "This file can still be previewed or downloaded, but local text extraction is not available.";

  $("documentSmartToolsModal").classList.add("open");
  $("documentSmartToolsModal").setAttribute("aria-hidden", "false");
  setSmartDocumentStatus(
    support.supported
      ? "Checking this device for previously extracted text…"
      : "Supported formats include PDF, DOCX, PPTX, XLSX, ODT, RTF, and common text files.",
    support.supported ? "" : "warning"
  );
  setSmartDocumentBusy(false);

  if (!support.supported) return;
  const cached = await getCachedSmartDocumentText(documentItem);
  if (smartDocumentItem?.id !== documentItem.id) return;

  if (cached?.text) {
    renderSmartDocumentRecord(cached, { fromCache: true });
  } else {
    setSmartDocumentStatus("No local text is saved yet. Tap Extract text to process this document.");
    setSmartDocumentBusy(false);
  }
}

function closeDocumentSmartTools() {
  $("documentSmartToolsModal").classList.remove("open");
  $("documentSmartToolsModal").setAttribute("aria-hidden", "true");
  smartDocumentItem = null;
  smartDocumentRecord = null;
  smartDocumentSearchMatches = [];
  smartDocumentSearchIndex = -1;
}

async function getPdfJsModule() {
  if (!smartPdfModulePromise) {
    smartPdfModulePromise = import(PDFJS_MODULE_URL).then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
      return pdfjs;
    }).catch((error) => {
      smartPdfModulePromise = null;
      throw error;
    });
  }
  return smartPdfModulePromise;
}

async function extractPdfText(arrayBuffer, onProgress) {
  const pdfjs = await getPdfJsModule();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: PDFJS_CMAP_URL,
    cMapPacked: true,
    standardFontDataUrl: PDFJS_STANDARD_FONT_URL,
    useWorkerFetch: true
  });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const pageLimit = Math.min(totalPages, SMART_PDF_MAX_PAGES);
  const pageTexts = [];
  let totalCharacters = 0;
  let truncated = totalPages > pageLimit;

  try {
    for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
      onProgress?.(`Reading PDF page ${pageNumber} of ${pageLimit}…`);
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent({ disableNormalization: false });
      const parts = [];
      content.items.forEach((item) => {
        if (typeof item.str !== "string") return;
        parts.push(item.str);
        parts.push(item.hasEOL ? "\n" : " ");
      });
      const pageText = normalizeSmartExtractedText(parts.join(""));
      if (pageText) pageTexts.push(`--- Page ${pageNumber} ---\n${pageText}`);
      totalCharacters += pageText.length;
      if (totalCharacters >= SMART_TEXT_MAX_CHARACTERS) {
        truncated = true;
        break;
      }
      page.cleanup?.();
    }
  } finally {
    await pdf.destroy();
  }

  let text = normalizeSmartExtractedText(pageTexts.join("\n\n"));
  if (text.length > SMART_TEXT_MAX_CHARACTERS) {
    text = text.slice(0, SMART_TEXT_MAX_CHARACTERS);
    truncated = true;
  }
  if (text.replace(/--- Page \d+ ---/g, "").trim().length < 10) {
    throw new Error("No readable PDF text was found. This may be a scanned image-only PDF, which needs OCR.");
  }
  return { text, pages: totalPages, truncated, sourceType: "pdf" };
}

function findZipEndOfCentralDirectory(view) {
  const minimum = Math.max(0, view.byteLength - 65557);
  for (let offset = view.byteLength - 22; offset >= minimum; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset;
  }
  return -1;
}

async function inflateZipEntry(bytes, method) {
  if (method === 0) return bytes;
  if (method !== 8) throw new Error(`Unsupported ZIP compression method ${method}.`);
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot decompress Office documents locally.");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readSelectedZipEntries(arrayBuffer, selector) {
  const view = new DataView(arrayBuffer);
  const eocdOffset = findZipEndOfCentralDirectory(view);
  if (eocdOffset < 0) throw new Error("The document ZIP structure could not be read.");

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cursor = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder("utf-8");
  const result = new Map();

  for (let entryIndex = 0; entryIndex < totalEntries; entryIndex += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error("The Office document directory is invalid.");
    }

    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const fileNameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const fileNameBytes = new Uint8Array(arrayBuffer, cursor + 46, fileNameLength);
    const fileName = decoder.decode(fileNameBytes);

    if (selector(fileName)) {
      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new Error("A document file entry is invalid.");
      }
      const localNameLength = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
      const dataOffset = localHeaderOffset + 30 + localNameLength + localExtraLength;
      const compressedBytes = new Uint8Array(arrayBuffer, dataOffset, compressedSize);
      const inflated = await inflateZipEntry(compressedBytes, compressionMethod);
      result.set(fileName, inflated);
    }

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return result;
}

function parseXmlDocument(xmlText, label = "document") {
  const xml = new DOMParser().parseFromString(xmlText, "application/xml");
  if (xml.querySelector("parsererror")) {
    throw new Error(`The ${label} XML could not be read.`);
  }
  return xml;
}

function walkOfficeXmlText(node, output, mode = "word") {
  if (node.nodeType === 3) {
    if (mode === "odt") output.push(node.nodeValue || "");
    return;
  }
  if (node.nodeType !== 1) {
    Array.from(node.childNodes || []).forEach((child) => walkOfficeXmlText(child, output, mode));
    return;
  }

  const localName = String(node.localName || node.nodeName || "").split(":").pop();
  const textNames = mode === "odt" ? new Set(["span"]) : new Set(["t"]);

  if (textNames.has(localName)) {
    output.push(node.textContent || "");
    return;
  }
  if (["tab"].includes(localName)) {
    output.push("\t");
    return;
  }
  if (["br", "cr", "line-break"].includes(localName)) {
    output.push("\n");
    return;
  }

  Array.from(node.childNodes || []).forEach((child) => walkOfficeXmlText(child, output, mode));

  if (["p", "h"].includes(localName)) output.push("\n");
  if (["tc", "table-cell"].includes(localName)) output.push("\t");
  if (["tr", "table-row"].includes(localName)) output.push("\n");
}

function extractOfficeXmlText(xmlText, mode = "word") {
  const xml = parseXmlDocument(xmlText, mode);
  const output = [];
  walkOfficeXmlText(xml.documentElement, output, mode);
  return normalizeSmartExtractedText(output.join(""));
}

function sortNumberedOfficeFiles(first, second) {
  const firstNumber = Number((first.match(/(\d+)(?=\.xml$)/i) || [])[1] || 0);
  const secondNumber = Number((second.match(/(\d+)(?=\.xml$)/i) || [])[1] || 0);
  return firstNumber - secondNumber || first.localeCompare(second);
}

async function extractDocxText(arrayBuffer) {
  const entries = await readSelectedZipEntries(arrayBuffer, (name) =>
    /^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/i.test(name)
  );
  if (!entries.has("word/document.xml")) throw new Error("The DOCX main document could not be found.");

  const decoder = new TextDecoder("utf-8");
  const names = [...entries.keys()].sort((first, second) => {
    if (first === "word/document.xml") return -1;
    if (second === "word/document.xml") return 1;
    return sortNumberedOfficeFiles(first, second);
  });
  const sections = names.map((name) => extractOfficeXmlText(decoder.decode(entries.get(name)), "word")).filter(Boolean);
  return { text: normalizeSmartExtractedText(sections.join("\n\n")), sourceType: "docx" };
}

async function extractPptxText(arrayBuffer) {
  const entries = await readSelectedZipEntries(arrayBuffer, (name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name));
  const decoder = new TextDecoder("utf-8");
  const names = [...entries.keys()].sort(sortNumberedOfficeFiles);
  const slides = names.map((name, index) => {
    const text = extractOfficeXmlText(decoder.decode(entries.get(name)), "word");
    return text ? `--- Slide ${index + 1} ---\n${text}` : "";
  }).filter(Boolean);
  if (!slides.length) throw new Error("No readable PowerPoint slide text was found.");
  return { text: normalizeSmartExtractedText(slides.join("\n\n")), slides: names.length, sourceType: "pptx" };
}

function elementsByLocalName(root, localName) {
  return Array.from(root.getElementsByTagName("*")).filter((element) => element.localName === localName);
}

function getCellColumnIndex(reference) {
  const letters = String(reference || "").match(/^[A-Z]+/i)?.[0]?.toUpperCase() || "A";
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return Math.max(0, index - 1);
}

async function extractXlsxText(arrayBuffer) {
  const entries = await readSelectedZipEntries(arrayBuffer, (name) =>
    name === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)
  );
  const decoder = new TextDecoder("utf-8");
  const sharedStrings = [];

  if (entries.has("xl/sharedStrings.xml")) {
    const xml = parseXmlDocument(decoder.decode(entries.get("xl/sharedStrings.xml")), "shared strings");
    elementsByLocalName(xml, "si").forEach((item) => {
      const value = elementsByLocalName(item, "t").map((node) => node.textContent || "").join("");
      sharedStrings.push(value);
    });
  }

  const sheetNames = [...entries.keys()].filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)).sort(sortNumberedOfficeFiles);
  const sheetTexts = [];

  sheetNames.forEach((name, sheetIndex) => {
    const xml = parseXmlDocument(decoder.decode(entries.get(name)), `worksheet ${sheetIndex + 1}`);
    const rows = [];
    elementsByLocalName(xml, "row").forEach((row) => {
      const values = [];
      elementsByLocalName(row, "c").forEach((cell) => {
        const column = getCellColumnIndex(cell.getAttribute("r"));
        while (values.length < column) values.push("");
        const type = cell.getAttribute("t") || "";
        let value = "";
        if (type === "inlineStr") {
          value = elementsByLocalName(cell, "t").map((node) => node.textContent || "").join("");
        } else {
          const raw = elementsByLocalName(cell, "v")[0]?.textContent || "";
          if (type === "s") value = sharedStrings[Number(raw)] ?? raw;
          else if (type === "b") value = raw === "1" ? "TRUE" : "FALSE";
          else value = raw;
        }
        values[column] = value;
      });
      rows.push(values.join("\t").replace(/\t+$/g, ""));
    });
    const body = rows.filter((row) => row.trim()).join("\n");
    if (body) sheetTexts.push(`--- Sheet ${sheetIndex + 1} ---\n${body}`);
  });

  if (!sheetTexts.length) throw new Error("No readable spreadsheet cell text was found.");
  return { text: normalizeSmartExtractedText(sheetTexts.join("\n\n")), sheets: sheetNames.length, sourceType: "xlsx" };
}

async function extractOdtText(arrayBuffer) {
  const entries = await readSelectedZipEntries(arrayBuffer, (name) => name === "content.xml");
  if (!entries.has("content.xml")) throw new Error("The ODT content file could not be found.");
  const text = extractOfficeXmlText(new TextDecoder("utf-8").decode(entries.get("content.xml")), "odt");
  if (!text) throw new Error("No readable ODT text was found.");
  return { text, sourceType: "odt" };
}

function extractRtfText(rawText) {
  const decodedHex = String(rawText || "").replace(/\\'([0-9a-fA-F]{2})/g, (_match, value) =>
    String.fromCharCode(parseInt(value, 16))
  );
  return normalizeSmartExtractedText(
    decodedHex
      .replace(/\\par[d]?\b/g, "\n")
      .replace(/\\line\b/g, "\n")
      .replace(/\\tab\b/g, "\t")
      .replace(/\\u(-?\d+)\??/g, (_match, value) => String.fromCharCode(Number(value) < 0 ? Number(value) + 65536 : Number(value)))
      .replace(/\\[a-zA-Z]+-?\d* ?/g, "")
      .replace(/[{}]/g, "")
      .replace(/\\([\\{}])/g, "$1")
  );
}

async function extractPlainFileText(blob, documentItem) {
  const extension = getSmartDocumentExtension(documentItem);
  let text = await blob.text();

  if (extension === "json") {
    try { text = JSON.stringify(JSON.parse(text), null, 2); } catch (_error) { /* keep raw text */ }
  } else if (["html", "htm"].includes(extension)) {
    const parsed = new DOMParser().parseFromString(text, "text/html");
    text = parsed.body?.innerText || parsed.body?.textContent || text;
  } else if (extension === "xml") {
    const parsed = new DOMParser().parseFromString(text, "application/xml");
    if (!parsed.querySelector("parsererror")) text = parsed.documentElement?.textContent || text;
  } else if (extension === "rtf") {
    text = extractRtfText(text);
  }

  text = normalizeSmartExtractedText(text);
  if (!text) throw new Error("No readable text was found in this file.");
  return { text, sourceType: extension || "text" };
}

async function extractSmartTextFromBlob(blob, documentItem, onProgress) {
  const support = getSmartDocumentSupport(documentItem);
  if (!support.supported) throw new Error("This file type is not supported for local text extraction.");

  if (support.key === "text" || support.key === "rtf") {
    onProgress?.("Reading text file…");
    return extractPlainFileText(blob, documentItem);
  }

  const arrayBuffer = await blob.arrayBuffer();
  if (support.key === "pdf") return extractPdfText(arrayBuffer, onProgress);
  if (support.key === "docx") return extractDocxText(arrayBuffer);
  if (support.key === "pptx") return extractPptxText(arrayBuffer);
  if (support.key === "xlsx") return extractXlsxText(arrayBuffer);
  if (support.key === "odt") return extractOdtText(arrayBuffer);
  throw new Error("This file type is not supported for local text extraction.");
}

async function extractCurrentSmartDocument({ force = false } = {}) {
  if (!smartDocumentItem || smartDocumentExtractionBusy) return;
  const documentItem = smartDocumentItem;
  const support = getSmartDocumentSupport(documentItem);
  if (!support.supported) return;

  if (!force) {
    const cached = await getCachedSmartDocumentText(documentItem);
    if (cached?.text) {
      renderSmartDocumentRecord(cached, { fromCache: true });
      return;
    }
  }

  setSmartDocumentBusy(true);
  setSmartDocumentStatus("Downloading the private document for local processing…");

  try {
    const result = await window.BoxCloud.downloadDocument(documentItem.storage_path);
    if (result.error || !result.data) throw result.error || new Error("The document could not be downloaded.");
    if (smartDocumentItem?.id !== documentItem.id) return;

    const extracted = await extractSmartTextFromBlob(result.data, documentItem, (message) => {
      if (smartDocumentItem?.id === documentItem.id) setSmartDocumentStatus(message);
    });

    let text = normalizeSmartExtractedText(extracted.text);
    let truncated = Boolean(extracted.truncated);
    if (text.length > SMART_TEXT_MAX_CHARACTERS) {
      text = text.slice(0, SMART_TEXT_MAX_CHARACTERS);
      truncated = true;
    }
    if (!text) throw new Error("No readable text was found in this document.");

    const record = { ...extracted, text, truncated, extractedAt: new Date().toISOString() };
    await saveCachedSmartDocumentText(documentItem, record);
    if (smartDocumentItem?.id === documentItem.id) renderSmartDocumentRecord(record);
  } catch (error) {
    console.error("Smart document extraction failed:", error);
    setSmartDocumentStatus(error?.message || "The document text could not be extracted.", "error");
    setSmartDocumentBusy(false);
    updateSmartActionButtons();
  }
}

function updateSmartDocumentSearch({ keepIndex = false } = {}) {
  const query = $("documentSmartSearch").value.trim().toLocaleLowerCase();
  const text = $("documentSmartText").value;
  smartDocumentSearchMatches = [];

  if (query && text) {
    const haystack = text.toLocaleLowerCase();
    let position = 0;
    while (position < haystack.length && smartDocumentSearchMatches.length < 5000) {
      const match = haystack.indexOf(query, position);
      if (match < 0) break;
      smartDocumentSearchMatches.push({ start: match, end: match + query.length });
      position = match + Math.max(1, query.length);
    }
  }

  if (!keepIndex || smartDocumentSearchIndex >= smartDocumentSearchMatches.length) {
    smartDocumentSearchIndex = smartDocumentSearchMatches.length ? 0 : -1;
  }
  $("documentSmartPreviousMatch").disabled = !smartDocumentSearchMatches.length;
  $("documentSmartNextMatch").disabled = !smartDocumentSearchMatches.length;
  $("documentSmartMatchCount").textContent = smartDocumentSearchMatches.length
    ? `${smartDocumentSearchIndex + 1} of ${smartDocumentSearchMatches.length}`
    : "0 matches";

  if (smartDocumentSearchIndex >= 0) showSmartDocumentSearchMatch(0);
}

function showSmartDocumentSearchMatch(direction) {
  if (!smartDocumentSearchMatches.length) return;
  smartDocumentSearchIndex = (smartDocumentSearchIndex + direction + smartDocumentSearchMatches.length) % smartDocumentSearchMatches.length;
  const match = smartDocumentSearchMatches[smartDocumentSearchIndex];
  const textarea = $("documentSmartText");
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(match.start, match.end);
  const ratio = match.start / Math.max(1, textarea.value.length);
  textarea.scrollTop = Math.max(0, ratio * (textarea.scrollHeight - textarea.clientHeight));
  $("documentSmartMatchCount").textContent = `${smartDocumentSearchIndex + 1} of ${smartDocumentSearchMatches.length}`;
  updateSmartSelectionStats();
}

async function copyTextToClipboard(text) {
  const value = String(text || "");
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch (_error) {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  }
}

function getSmartSourceText({ selectedFirst = true } = {}) {
  if (!smartDocumentRecord?.text) return "";
  const selected = selectedFirst ? getSmartSelectedText() : "";
  return selected || smartDocumentRecord.text;
}

function firstUsefulLine(text, maximum = 180) {
  const line = String(text || "").split(/\n+/).map((item) => item.trim()).find(Boolean) || "Document follow-up";
  return line.slice(0, maximum);
}

function workspaceForDocument(documentItem) {
  const folder = String(documentItem?.folder || "").toLocaleLowerCase();
  if (folder === "sk") return "sk";
  if (["fda", "philhealth", "suppliers"].includes(folder)) return "pharmacy";
  if (["hr"].includes(folder)) return "clinic";
  return "personal";
}

function buildSmartDocumentMetadata(documentItem) {
  const compliance = getDocumentCompliance(documentItem);
  const taskIds = new Set(getDocumentLinkedTaskIds(documentItem));
  const eventIds = new Set(getDocumentLinkedEventIds(documentItem));
  const linkedTasks = tasks.filter((task) => taskIds.has(String(task.id))).map((task) => task.text);
  const linkedEvents = events.filter((event) => eventIds.has(String(event.id))).map((event) => `${formatEventDate(event.date)} — ${event.title}`);

  return [
    `Document: ${documentItem.name}`,
    `Folder: ${documentItem.folder || "Personal"}`,
    `File type: ${documentItem.mime_type || getDocumentTypeLabel(documentItem)}`,
    `File size: ${formatBytes(documentItem.size_bytes)}`,
    `Uploaded: ${formatDocumentDate(documentItem.created_at)}`,
    `Current version: ${Math.max(1, Number(documentItem.current_version || 1))}`,
    `Expiry date: ${formatDocumentExpiryDate(documentItem.expiry_date)}`,
    `Compliance status: ${compliance.label}`,
    `Reminder: ${documentItem.expiry_date ? `${Number(documentItem.reminder_days ?? 30)} days before` : "Not applicable"}`,
    `Tags: ${getDocumentTags(documentItem).join(", ") || "None"}`,
    `Details: ${String(documentItem.details || "").trim() || "None"}`,
    `Linked tasks: ${linkedTasks.join("; ") || "None"}`,
    `Linked calendar events: ${linkedEvents.join("; ") || "None"}`
  ].join("\n");
}

async function copySelectedSmartText() {
  const text = getSmartSelectedText();
  if (!text) {
    showToast("Select a passage first");
    return;
  }
  const copied = await copyTextToClipboard(text);
  showToast(copied ? "Selected text copied" : "Could not copy text");
}

async function copyAllSmartText() {
  const copied = await copyTextToClipboard(smartDocumentRecord?.text || "");
  showToast(copied ? "Document text copied" : "Could not copy text");
}

function createTaskFromSmartText() {
  const source = getSmartSourceText();
  if (!source || !smartDocumentItem) return;
  const documentItem = smartDocumentItem;
  const title = firstUsefulLine(source, 180);
  const details = `Source document: ${documentItem.name}\n\n${source}`.slice(0, 4000);
  const workspace = workspaceForDocument(documentItem);
  const dueDate = documentItem.expiry_date || "";
  closeDocumentSmartTools();
  closeDocumentPreview();
  openTaskModal({ text: title, details, workspace, priority: "normal", dueDate });
}

function prepareEventFromSmartText() {
  const source = getSmartSourceText();
  if (!source || !smartDocumentItem) return;
  const title = firstUsefulLine(source, 180);
  const date = smartDocumentItem.expiry_date || new Date().toISOString().slice(0, 10);
  const workspace = workspaceForDocument(smartDocumentItem);
  closeDocumentSmartTools();
  closeDocumentPreview();
  openApp("calendar");
  $("eventTitle").value = title;
  $("eventDate").value = date;
  $("eventWorkspace").value = workspace;
  setTimeout(() => $("eventTitle").focus(), 50);
  showToast("Review the event date, then tap Save event");
}

async function copySmartPromptForChatGPT() {
  if (!smartDocumentItem || !smartDocumentRecord?.text) return;
  const instruction = $("documentSmartChatGPTInstruction").value.trim() || "Summarize this document.";
  const source = getSmartSourceText();
  const maximum = 120000;
  const limited = source.length > maximum ? source.slice(0, maximum) : source;
  const prompt = [
    instruction,
    "",
    "DOCUMENT INFORMATION",
    buildSmartDocumentMetadata(smartDocumentItem),
    "",
    "IMPORTANT:",
    "- Base the response only on the document text below.",
    "- Preserve the document's terminology.",
    "- Do not invent missing details.",
    source.length > maximum ? `- The copied text was limited to the first ${maximum.toLocaleString("en-PH")} characters.` : "",
    "",
    "BEGIN DOCUMENT TEXT",
    limited,
    "END DOCUMENT TEXT"
  ].filter((line) => line !== "").join("\n");
  const copied = await copyTextToClipboard(prompt);
  showToast(copied ? "Prompt copied for ChatGPT" : "Could not copy prompt");
}

function exportSmartDocumentReport() {
  if (!smartDocumentItem || !smartDocumentRecord?.text) return;
  const report = [
    "THE BOX OS — DOCUMENT REPORT",
    `Generated: ${new Date().toLocaleString("en-PH")}`,
    "",
    buildSmartDocumentMetadata(smartDocumentItem),
    "",
    "EXTRACTED TEXT",
    smartDocumentRecord.text
  ].join("\n");
  const fileName = `${cleanFileNameSegment(smartDocumentItem.name.replace(/\.[^.]+$/, ""))}-document-report.txt`;
  downloadTextFile(fileName, report, "text/plain");
  showToast("Document report downloaded");
}

async function clearCurrentSmartDocumentCache() {
  if (!smartDocumentItem) return;
  await deleteCachedSmartDocumentText(smartDocumentItem);
  resetSmartDocumentReader();
  setSmartDocumentStatus("Local extracted text cleared. The cloud document was not changed.", "success");
  setSmartDocumentBusy(false);
}


async function openDocumentPreview(documentItem) {
  if (!window.BoxCloud?.isReady()) {
    openAuthOverlay();
    return;
  }

  previewDocumentItem = documentItem;
  previewDocumentSignedUrl = "";
  $("documentPreviewHeading").textContent = documentItem.name;
  $("documentPreviewFileName").textContent = documentItem.name;
  $("documentPreviewType").textContent = getDocumentTypeLabel(documentItem);
  $("documentPreviewFolder").textContent = documentItem.folder || "Personal";
  $("documentPreviewMime").textContent = documentItem.mime_type || "Unknown file type";
  $("documentPreviewSize").textContent = formatBytes(documentItem.size_bytes);
  $("documentPreviewUploaded").textContent = formatDocumentDate(documentItem.created_at);
  const compliance = getDocumentCompliance(documentItem);
  $("documentPreviewExpiry").textContent = formatDocumentExpiryDate(documentItem.expiry_date);
  $("documentPreviewStatus").textContent = compliance.label;
  $("documentPreviewStatus").className = `document-preview-status ${compliance.key}`;
  $("documentPreviewReminder").textContent = documentItem.expiry_date
    ? `${compliance.reminderDays} day${compliance.reminderDays === 1 ? "" : "s"} before`
    : "Not applicable";
  $("documentPreviewVersion").textContent = `Version ${Math.max(1, Number(documentItem.current_version || 1))}`;
  buildDocumentRelatedItems(documentItem, $("documentPreviewRelated"));
  const previewTags = $("documentPreviewTags");
  previewTags.innerHTML = "";
  const tags = getDocumentTags(documentItem);
  if (tags.length) {
    tags.forEach((tag) => {
      const chip = document.createElement("span");
      chip.textContent = tag;
      previewTags.appendChild(chip);
    });
  } else {
    const empty = document.createElement("em");
    empty.textContent = "No tags added.";
    previewTags.appendChild(empty);
  }
  $("documentPreviewDetails").textContent = String(documentItem.details || "").trim() || "No details added.";
  $("documentPreviewStage").innerHTML = '<div class="document-preview-loading">Preparing private preview…</div>';
  $("documentPreviewModal").classList.add("open");
  $("documentPreviewModal").setAttribute("aria-hidden", "false");

  const result = await window.BoxCloud.createDocumentUrl(documentItem.storage_path, 600);
  const signedUrl = result.data?.signedUrl || result.data?.signedURL;

  if (result.error || !signedUrl) {
    $("documentPreviewStage").innerHTML = '<div class="document-preview-empty"><strong>Preview unavailable</strong><span>The private file link could not be created.</span></div>';
    setDocumentUploadStatus(result.error?.message || "Could not preview this document.", "error");
    return;
  }

  previewDocumentSignedUrl = signedUrl;
  const stage = $("documentPreviewStage");
  stage.innerHTML = "";
  const mime = String(documentItem.mime_type || "").toLowerCase();
  const name = String(documentItem.name || "").toLowerCase();
  const isImage = mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(name);
  const isPdf = mime === "application/pdf" || name.endsWith(".pdf");

  if (isImage) {
    const image = document.createElement("img");
    image.className = "document-preview-image";
    image.src = signedUrl;
    image.alt = documentItem.name;
    stage.appendChild(image);
  } else if (isPdf) {
    const frame = document.createElement("iframe");
    frame.className = "document-preview-frame";
    frame.src = signedUrl;
    frame.title = `Preview of ${documentItem.name}`;
    stage.appendChild(frame);
  } else {
    const empty = document.createElement("div");
    empty.className = "document-preview-empty";
    empty.innerHTML = `<strong>${getDocumentTypeLabel(documentItem)} file</strong><span>Built-in preview is available for PDFs and images. Use Open separately or Download for this file.</span>`;
    stage.appendChild(empty);
  }
}

function closeDocumentPreview() {
  $("documentPreviewModal").classList.remove("open");
  $("documentPreviewModal").setAttribute("aria-hidden", "true");
  $("documentPreviewStage").innerHTML = "";
  previewDocumentItem = null;
  previewDocumentSignedUrl = "";
}

function updateVersionDocumentFromCloud(updatedDocument) {
  if (!updatedDocument?.id) return;
  const index = documents.findIndex((item) => String(item.id) === String(updatedDocument.id));
  if (index >= 0) documents[index] = { ...documents[index], ...updatedDocument };
  if (versionDocumentItem && String(versionDocumentItem.id) === String(updatedDocument.id)) {
    versionDocumentItem = documents[index] || updatedDocument;
  }
  if (previewDocumentItem && String(previewDocumentItem.id) === String(updatedDocument.id)) {
    previewDocumentItem = documents[index] || updatedDocument;
  }
}

function openDocumentVersionModal(documentItem) {
  if (!window.BoxCloud?.isReady()) {
    openAuthOverlay();
    return;
  }

  versionDocumentItem = documentItem;
  documentVersions = [];
  $("documentVersionHeading").textContent = "Document versions";
  $("documentVersionFileName").textContent = documentItem.name;
  $("documentVersionFile").value = "";
  $("documentVersionNote").value = "";
  $("documentVersionSelection").textContent = "Choose one replacement file, up to 25 MB.";
  $("uploadDocumentVersionButton").disabled = true;
  $("documentVersionModal").classList.add("open");
  $("documentVersionModal").setAttribute("aria-hidden", "false");
  renderDocumentVersions();
  loadDocumentVersions();
}

function closeDocumentVersionModal() {
  $("documentVersionModal").classList.remove("open");
  $("documentVersionModal").setAttribute("aria-hidden", "true");
  $("documentVersionFile").value = "";
  versionDocumentItem = null;
  documentVersions = [];
  documentVersionsLoading = false;
}

async function loadDocumentVersions() {
  if (!versionDocumentItem || documentVersionsLoading) return;
  documentVersionsLoading = true;
  renderDocumentVersions();
  const result = await window.BoxCloud.listDocumentVersions(versionDocumentItem.id);
  documentVersionsLoading = false;
  if (result.error) {
    setDocumentUploadStatus(result.error.message, "error");
    documentVersions = [];
  } else {
    documentVersions = result.data || [];
  }
  renderDocumentVersions();
}

function renderDocumentVersions() {
  const list = $("documentVersionList");
  if (!list || !versionDocumentItem) return;

  const currentVersion = Math.max(1, Number(versionDocumentItem.current_version || 1));
  $("documentCurrentVersionLabel").textContent = `Version ${currentVersion}`;
  $("documentCurrentVersionMeta").textContent = `${versionDocumentItem.name} · ${formatBytes(versionDocumentItem.size_bytes)} · Updated ${formatDocumentDate(versionDocumentItem.updated_at || versionDocumentItem.created_at)}${versionDocumentItem.current_version_note ? ` · ${versionDocumentItem.current_version_note}` : ""}`;
  list.innerHTML = "";

  if (documentVersionsLoading) {
    const loading = document.createElement("div");
    loading.className = "document-version-loading";
    loading.textContent = "Loading version history…";
    list.appendChild(loading);
    $("emptyDocumentVersions").style.display = "none";
    return;
  }

  documentVersions.forEach((versionItem) => {
    const row = document.createElement("article");
    row.className = "document-version-item";

    const number = document.createElement("div");
    number.className = "document-version-number";
    number.textContent = `v${versionItem.version_number}`;

    const content = document.createElement("div");
    content.className = "document-version-content";
    const title = document.createElement("strong");
    title.textContent = versionItem.name;
    const meta = document.createElement("span");
    meta.textContent = `${formatBytes(versionItem.size_bytes)} · ${formatDocumentDate(versionItem.created_at)}`;
    content.append(title, meta);
    if (versionItem.notes) {
      const note = document.createElement("p");
      note.textContent = versionItem.notes;
      content.appendChild(note);
    }

    const actions = document.createElement("div");
    actions.className = "document-version-actions";

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.textContent = "Open";
    openButton.addEventListener("click", async () => {
      openButton.disabled = true;
      const result = await window.BoxCloud.createDocumentUrl(versionItem.storage_path, 600);
      openButton.disabled = false;
      const signedUrl = result.data?.signedUrl || result.data?.signedURL;
      if (signedUrl) window.open(signedUrl, "_blank", "noopener");
      else setDocumentUploadStatus(result.error?.message || "Could not open this version.", "error");
    });

    const downloadButton = document.createElement("button");
    downloadButton.type = "button";
    downloadButton.textContent = "Download";
    downloadButton.addEventListener("click", () => downloadStoredDocument({
      storage_path: versionItem.storage_path,
      name: versionItem.name
    }, downloadButton));

    const restoreButton = document.createElement("button");
    restoreButton.type = "button";
    restoreButton.className = "document-version-restore";
    restoreButton.textContent = "Restore as latest";
    restoreButton.addEventListener("click", async () => {
      const confirmed = window.confirm(`Restore version ${versionItem.version_number} as the newest version of “${versionDocumentItem.name}”? The current file will be preserved in history.`);
      if (!confirmed) return;
      restoreButton.disabled = true;
      restoreButton.textContent = "Restoring…";
      const result = await window.BoxCloud.restoreDocumentVersion(versionDocumentItem, versionItem);
      restoreButton.disabled = false;
      restoreButton.textContent = "Restore as latest";
      if (result.error) {
        setDocumentUploadStatus(result.error.message, "error");
        return;
      }
      updateVersionDocumentFromCloud(result.data.document);
      setDocumentUploadStatus("Previous version restored as the latest file.", "success");
      showToast("Version restored");
      await loadDocumentVersions();
      renderTasks();
      renderEvents();
      renderDocuments();
    });

    actions.append(openButton, downloadButton, restoreButton);
    row.append(number, content, actions);
    list.appendChild(row);
  });

  $("emptyDocumentVersions").style.display = documentVersions.length ? "none" : "block";
}

async function uploadNewDocumentVersion() {
  const file = $("documentVersionFile").files?.[0];
  if (!versionDocumentItem || !file) return;
  if (file.size > 25 * 1024 * 1024) {
    setDocumentUploadStatus(`${file.name} is larger than the 25 MB limit.`, "error");
    return;
  }

  const button = $("uploadDocumentVersionButton");
  button.disabled = true;
  button.textContent = "Uploading…";
  const result = await window.BoxCloud.createDocumentVersion(
    versionDocumentItem,
    file,
    $("documentVersionNote").value.trim()
  );
  button.textContent = "Upload new version";

  if (result.error) {
    button.disabled = false;
    setDocumentUploadStatus(result.error.message, "error");
    return;
  }

  updateVersionDocumentFromCloud(result.data.document);
  $("documentVersionFile").value = "";
  $("documentVersionNote").value = "";
  $("documentVersionSelection").textContent = "Choose one replacement file, up to 25 MB.";
  button.disabled = true;
  $("documentVersionFileName").textContent = versionDocumentItem.name;
  setDocumentUploadStatus("New document version uploaded.", "success");
  showToast("New version uploaded");
  await loadDocumentVersions();
  renderTasks();
  renderEvents();
  renderDocuments();
}

async function downloadStoredDocument(documentItem, button) {
  button.disabled = true;
  const previousText = button.textContent;
  button.textContent = "Loading…";

  const result = await window.BoxCloud.downloadDocument(documentItem.storage_path);

  button.disabled = false;
  button.textContent = previousText;

  if (result.error || !result.data) {
    setDocumentUploadStatus(
      result.error?.message || "Could not download this document.",
      "error"
    );
    return;
  }

  const objectUrl = URL.createObjectURL(result.data);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = documentItem.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
}

async function toggleDocumentFavorite(documentItem, button) {
  button.disabled = true;
  const nextValue = !documentItem.is_favorite;
  const result = await window.BoxCloud.setDocumentFavorite(
    documentItem.id,
    nextValue
  );
  button.disabled = false;

  if (result.error) {
    setDocumentUploadStatus(result.error.message, "error");
    return;
  }

  documentItem.is_favorite = nextValue;
  documentItem.updated_at = result.data?.updated_at || new Date().toISOString();
  renderDocuments();
  showToast(nextValue ? "Added to favorites" : "Removed from favorites");
}

async function moveStoredDocumentToTrash(documentItem, button) {
  const confirmed = window.confirm(`Move “${documentItem.name}” to the Recycle Bin?`);
  if (!confirmed) return;

  button.disabled = true;
  const result = await window.BoxCloud.moveDocumentToTrash(documentItem.id);
  button.disabled = false;

  if (result.error) {
    setDocumentUploadStatus(result.error.message, "error");
    return;
  }

  documentItem.deleted_at = result.data?.deleted_at || new Date().toISOString();
  documentItem.updated_at = result.data?.updated_at || documentItem.deleted_at;
  renderTasks();
  renderEvents();
  renderDocuments();
  showToast("Moved to Recycle Bin");
}

async function restoreStoredDocument(documentItem, button) {
  button.disabled = true;
  const result = await window.BoxCloud.restoreDocument(documentItem.id);
  button.disabled = false;

  if (result.error) {
    setDocumentUploadStatus(result.error.message, "error");
    return;
  }

  documentItem.deleted_at = null;
  documentItem.updated_at = result.data?.updated_at || new Date().toISOString();
  renderTasks();
  renderEvents();
  renderDocuments();
  showToast("Document restored");
}

async function permanentlyDeleteStoredDocument(documentItem, button) {
  const confirmed = window.confirm(`Permanently delete “${documentItem.name}”? This cannot be undone.`);
  if (!confirmed) return;

  button.disabled = true;
  const result = await window.BoxCloud.permanentlyDeleteDocument(
    documentItem.id,
    documentItem.storage_path
  );

  if (result.error) {
    button.disabled = false;
    setDocumentUploadStatus(result.error.message, "error");
    return;
  }

  documents = documents.filter((item) => item.id !== documentItem.id);
  renderTasks();
  renderEvents();
  renderDocuments();
  showToast("Document permanently deleted");
}

function buildDocumentCard(documentItem) {
  const card = document.createElement("article");
  const isDeleted = Boolean(documentItem.deleted_at);
  card.className = `document-card ${isDeleted ? "document-card-trashed" : ""}`.trim();
  card.addEventListener("dblclick", () => openDocumentPreview(documentItem));

  const top = document.createElement("div");
  top.className = "document-card-top";

  const icon = document.createElement("div");
  icon.className = "document-type-icon";
  icon.textContent = getDocumentTypeLabel(documentItem);

  const titleBlock = document.createElement("div");
  titleBlock.className = "document-card-title";

  const title = document.createElement("strong");
  title.textContent = documentItem.name;
  title.title = documentItem.name;

  const date = document.createElement("span");
  date.textContent = isDeleted
    ? `Deleted ${formatDocumentDate(documentItem.deleted_at)}`
    : `Uploaded ${formatDocumentDate(documentItem.created_at)}`;

  titleBlock.append(title, date);

  const favoriteButton = document.createElement("button");
  favoriteButton.type = "button";
  favoriteButton.className = `document-favorite-button ${documentItem.is_favorite ? "active" : ""}`;
  favoriteButton.textContent = documentItem.is_favorite ? "★" : "☆";
  favoriteButton.title = documentItem.is_favorite ? "Remove from favorites" : "Add to favorites";
  favoriteButton.disabled = isDeleted;
  favoriteButton.addEventListener("click", () => toggleDocumentFavorite(documentItem, favoriteButton));

  top.append(icon, titleBlock, favoriteButton);

  const meta = document.createElement("div");
  meta.className = "document-card-meta";
  [documentItem.folder || "Personal", getDocumentTypeLabel(documentItem), formatBytes(documentItem.size_bytes)].forEach((value) => {
    const chip = document.createElement("span");
    chip.className = "document-chip";
    chip.textContent = value;
    meta.appendChild(chip);
  });

  const compliance = getDocumentCompliance(documentItem);
  const statusChip = document.createElement("span");
  statusChip.className = `document-compliance-badge ${compliance.key}`;
  statusChip.textContent = compliance.label;
  meta.appendChild(statusChip);

  if (documentItem.expiry_date) {
    const expiryChip = document.createElement("span");
    expiryChip.className = "document-chip document-expiry-chip";
    expiryChip.textContent = formatDocumentExpiryDate(documentItem.expiry_date);
    meta.appendChild(expiryChip);
  }

  const versionChip = document.createElement("span");
  versionChip.className = "document-chip document-version-chip";
  versionChip.textContent = `v${Math.max(1, Number(documentItem.current_version || 1))}`;
  meta.appendChild(versionChip);

  const linkedTaskIdSet = new Set(getDocumentLinkedTaskIds(documentItem));
  const linkedEventIdSet = new Set(getDocumentLinkedEventIds(documentItem));
  const taskLinkCount = tasks.filter((task) => linkedTaskIdSet.has(String(task.id))).length;
  const eventLinkCount = events.filter((eventItem) => linkedEventIdSet.has(String(eventItem.id))).length;
  if (taskLinkCount) {
    const chip = document.createElement("span");
    chip.className = "document-chip document-link-chip";
    chip.textContent = `${taskLinkCount} task${taskLinkCount === 1 ? "" : "s"}`;
    meta.appendChild(chip);
  }
  if (eventLinkCount) {
    const chip = document.createElement("span");
    chip.className = "document-chip document-link-chip";
    chip.textContent = `${eventLinkCount} event${eventLinkCount === 1 ? "" : "s"}`;
    meta.appendChild(chip);
  }

  const tags = getDocumentTags(documentItem);
  let tagsBlock = null;
  if (tags.length) {
    tagsBlock = document.createElement("div");
    tagsBlock.className = "document-card-tags";
    tags.forEach((tag) => {
      const tagChip = document.createElement("span");
      tagChip.textContent = tag;
      tagsBlock.appendChild(tagChip);
    });
  }

  const details = String(documentItem.details || "").trim();
  let detailsBlock = null;
  if (details) {
    detailsBlock = document.createElement("p");
    detailsBlock.className = "document-card-details";
    detailsBlock.textContent = details;
    detailsBlock.title = details;
  }

  const actions = document.createElement("div");
  actions.className = "document-card-actions";

  if (isDeleted) {
    const restoreButton = document.createElement("button");
    restoreButton.type = "button";
    restoreButton.textContent = "Restore";
    restoreButton.addEventListener("click", () => restoreStoredDocument(documentItem, restoreButton));

    const deleteForeverButton = document.createElement("button");
    deleteForeverButton.type = "button";
    deleteForeverButton.className = "document-delete-forever-button";
    deleteForeverButton.textContent = "Delete forever";
    deleteForeverButton.addEventListener("click", () => permanentlyDeleteStoredDocument(documentItem, deleteForeverButton));

    actions.append(restoreButton, deleteForeverButton);
  } else {
    const previewButton = document.createElement("button");
    previewButton.type = "button";
    previewButton.textContent = "Preview";
    previewButton.addEventListener("click", () => openDocumentPreview(documentItem));

    const downloadButton = document.createElement("button");
    downloadButton.type = "button";
    downloadButton.textContent = "Download";
    downloadButton.addEventListener("click", () => downloadStoredDocument(documentItem, downloadButton));

    const versionButton = document.createElement("button");
    versionButton.type = "button";
    versionButton.textContent = `Versions · ${Math.max(1, Number(documentItem.current_version || 1))}`;
    versionButton.addEventListener("click", () => openDocumentVersionModal(documentItem));

    const detailsButton = document.createElement("button");
    detailsButton.type = "button";
    detailsButton.textContent = "Edit info";
    detailsButton.addEventListener("click", () => openDocumentDetailsModal(documentItem));

    const trashButton = document.createElement("button");
    trashButton.type = "button";
    trashButton.className = "document-delete-button";
    trashButton.textContent = "♲";
    trashButton.title = "Move to Recycle Bin";
    trashButton.setAttribute("aria-label", `Move ${documentItem.name} to Recycle Bin`);
    trashButton.addEventListener("click", () => moveStoredDocumentToTrash(documentItem, trashButton));

    actions.append(previewButton, downloadButton, versionButton, detailsButton, trashButton);
  }

  card.append(top, meta);
  if (tagsBlock) card.appendChild(tagsBlock);
  if (detailsBlock) card.appendChild(detailsBlock);
  card.appendChild(actions);
  return card;
}

function renderDocuments() {
  const list = $("documentList");
  if (!list) return;

  renderDocumentFolderControls();
  updateDocumentAccessUI();
  renderDocumentCounts();
  renderDocumentLinkFilterBanner();

  document.querySelectorAll(".document-folder").forEach((button) => {
    button.classList.toggle(
      "active",
      button.dataset.documentFolder === activeDocumentFolder
    );
  });

  const folderTitle =
    activeDocumentFolder === "all"
      ? "All files"
      : activeDocumentFolder === "favorites"
        ? "Favorites"
        : activeDocumentFolder === "trash"
          ? "Recycle Bin"
          : activeDocumentFolder;

  $("documentFolderTitle").textContent = folderTitle;
  $("documentFolderEyebrow").textContent = folderTitle.toUpperCase();

  list.innerHTML = "";
  list.classList.toggle("document-list-view", documentViewMode === "list");
  $("documentGridViewButton").classList.toggle("active", documentViewMode === "grid");
  $("documentListViewButton").classList.toggle("active", documentViewMode === "list");

  if (documentsLoading) {
    const loading = document.createElement("div");
    loading.className = "document-loading";
    loading.textContent = "Loading your private documents…";
    list.appendChild(loading);
    $("emptyDocuments").style.display = "none";
    $("documentResultCount").textContent = "Loading";
    return;
  }

  if (!window.BoxCloud?.isReady()) {
    $("emptyDocuments").textContent = "Sign in to view and upload private documents.";
    $("emptyDocuments").style.display = "block";
    $("documentResultCount").textContent = "0 documents";
    return;
  }

  const visibleDocuments = getVisibleDocuments();
  visibleDocuments.forEach((documentItem) => {
    list.appendChild(buildDocumentCard(documentItem));
  });

  $("emptyDocuments").textContent = activeDocumentFolder === "trash"
    ? "The Recycle Bin is empty."
    : "No documents found in this view.";
  $("emptyDocuments").style.display = visibleDocuments.length ? "none" : "block";
  $("documentResultCount").textContent =
    `${visibleDocuments.length} document${visibleDocuments.length === 1 ? "" : "s"}`;
}

async function loadDocuments({ silent = false } = {}) {
  if (!window.BoxCloud?.isReady() || documentsLoading) {
    renderIfAppOpen("documents", renderDocuments);
    return;
  }

  documentsLoading = true;
  if (!silent) setDocumentUploadStatus("Loading documents and folders…");
  renderIfAppOpen("documents", renderDocuments);

  const [documentResult, folderResult] = await Promise.all([
    window.BoxCloud.listDocuments(),
    window.BoxCloud.listDocumentFolders()
  ]);
  documentsLoading = false;

  const firstError = documentResult.error || folderResult.error;
  if (firstError) {
    documents = [];
    documentFolders = [];
    setDocumentUploadStatus(
      `Document Vault unavailable: ${firstError.message}. Run the Phase 6B.3 Supabase migration SQL before using document links and version history.`,
      "error"
    );
    renderIfAppOpen("tasks", renderTasks);
    renderIfAppOpen("calendar", renderEvents);
    renderIfAppOpen("documents", renderDocuments);
    return;
  }

  documents = documentResult.data || [];
  documentFolders = folderResult.data || [];
  if (!silent) setDocumentUploadStatus("Vault is up to date.", "success");
  renderDashboard();
  renderIfAppOpen("tasks", renderTasks);
  renderIfAppOpen("calendar", renderEvents);
  renderIfAppOpen("documents", renderDocuments);
  renderIfAppOpen("favorites", renderFavoritesHub);
  renderIfAppOpen("projects", renderProjectsHub);
  renderIfAppOpen("routines", renderRoutinesHub);
  renderIfAppOpen("insights", renderInsights);
  renderIfAppOpen("activity", renderActivityTimeline);
  renderIfAppOpen("workspaces", renderWorkspacesHub);
  renderIfAppOpen("weeklyreview", renderWeeklyReview);
  renderIfAppOpen("today", renderTodayPlanner);
  renderIfAppOpen("agenda", renderAgenda);
  if (isCommandPaletteOpen()) renderCommandPalette();
}

async function uploadSelectedDocuments() {
  const input = $("documentFiles");
  const files = Array.from(input.files || []);

  if (!window.BoxCloud?.isReady()) {
    openAuthOverlay();
    return;
  }

  if (!files.length) {
    input.click();
    return;
  }

  const oversizedFile = files.find((file) => file.size > 25 * 1024 * 1024);
  if (oversizedFile) {
    setDocumentUploadStatus(
      `${oversizedFile.name} is larger than the 25 MB limit.`,
      "error"
    );
    return;
  }

  const folder = $("documentUploadFolder").value;
  const details = $("documentUploadDetails").value.trim();
  const compliance = {
    expiryDate: $("documentUploadExpiryDate").value,
    reminderDays: Number($("documentUploadReminderDays").value || 30),
    tags: normalizeDocumentTagInput($("documentUploadTags").value)
  };
  const uploadButton = $("uploadDocumentsButton");
  uploadButton.disabled = true;
  $("chooseDocumentFilesButton").disabled = true;

  let uploaded = 0;

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    setDocumentUploadStatus(
      `Uploading ${index + 1} of ${files.length}: ${file.name}`
    );

    const result = await window.BoxCloud.uploadDocument(file, folder, details, compliance);

    if (result.error) {
      setDocumentUploadStatus(
        `Upload stopped at ${file.name}: ${result.error.message}`,
        "error"
      );
      break;
    }

    documents.unshift(result.data);
    uploaded += 1;
  }

  input.value = "";
  $("documentUploadDetails").value = "";
  $("documentUploadExpiryDate").value = "";
  $("documentUploadReminderDays").value = "30";
  $("documentUploadTags").value = "";
  $("documentFileSelection").textContent =
    "Choose one or more files, up to 25 MB each.";
  $("chooseDocumentFilesButton").disabled = false;
  updateDocumentAccessUI();
  renderDocuments();
  renderDashboard();
  renderFavoritesHub();
  renderActivityTimeline();

  if (uploaded) {
    setDocumentUploadStatus(
      `${uploaded} file${uploaded === 1 ? "" : "s"} uploaded to ${folder}.`,
      "success"
    );
    showToast(`${uploaded} document${uploaded === 1 ? "" : "s"} uploaded`);
  }
}




function getJournalEditorSnapshot() {
  if (!$('journalEntryDate')) return null;
  return {
    selectedId: selectedJournalEntryId,
    entry_date: $('journalEntryDate').value || new Date().toISOString().slice(0, 10),
    entry_time: "",
    title: $('journalEntryTitle').value || "",
    content: $('journalEntryContent').value || "",
    mood: "",
    tags: normalizeJournalTags($('journalEntryTags').value || ""),
    favorite: $('journalEntryFavorite').checked,
    savedAt: new Date().toISOString()
  };
}

function saveJournalDraft() {
  const draft = getJournalEditorSnapshot();
  if (!draft) return;
  const hasWriting = draft.title.trim() || draft.content.trim() || draft.tags.length || draft.favorite;
  if (!hasWriting && !draft.selectedId) {
    localStorage.removeItem(STORAGE.journalDraft);
  } else {
    localStorage.setItem(STORAGE.journalDraft, JSON.stringify(draft));
  }
  $('journalDraftStatus').textContent = 'Draft saved locally';
}

function clearJournalDraft() {
  localStorage.removeItem(STORAGE.journalDraft);
  journalEditorDirty = false;
  if ($('journalDraftStatus')) $('journalDraftStatus').textContent = 'Saved';
}

function readJournalDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(STORAGE.journalDraft) || 'null');
    return draft && typeof draft === 'object' ? draft : null;
  } catch (error) {
    console.error('Could not read journal draft:', error);
    return null;
  }
}

function getJournalToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getJournalCurrentTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getJournalWordCount(value = $('journalEntryContent')?.value || '') {
  const words = String(value).trim().match(/\S+/g);
  return words ? words.length : 0;
}

function updateJournalWordCount() {
  if (!$('journalWordCount')) return;
  const count = getJournalWordCount();
  $('journalWordCount').textContent = `${count} word${count === 1 ? '' : 's'}`;
}

function formatJournalDate(value) {
  if (!value) return 'No date';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatJournalTime(value) {
  if (!value) return '';
  const match = String(value).match(/^(\d{2}):(\d{2})/);
  if (!match) return value;
  const date = new Date();
  date.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return date.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
}

function getJournalMoodIcon(mood) {
  return ({ Great: '☀', Good: '◉', Okay: '○', Low: '☂', Stressed: '⚡' })[mood] || '·';
}

function compareJournalEntries(a, b) {
  const dateCompare = String(b.entry_date).localeCompare(String(a.entry_date));
  if (dateCompare) return dateCompare;
  return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
}

function getFilteredJournalEntries() {
  const query = journalSearchTerm.toLocaleLowerCase();
  return journalEntries
    .filter((entry) => {
      if (journalFavoritesOnly && !entry.favorite) return false;
      if (journalDateFrom && entry.entry_date < journalDateFrom) return false;
      if (journalDateTo && entry.entry_date > journalDateTo) return false;
      if (!query) return true;
      const haystack = [entry.title, entry.content, ...entry.tags].join(' ').toLocaleLowerCase();
      return haystack.includes(query);
    })
    .sort(compareJournalEntries);
}

function canLeaveJournalEditor() {
  if (!journalEditorDirty) return true;
  return window.confirm('You have unsaved journal changes. A local draft has been saved. Continue without saving the entry?');
}

function populateJournalEditor(values = {}, { mode = 'new', draftRestored = false } = {}) {
  if (!$('journalEntryDate')) return;
  selectedJournalEntryId = values.id || values.selectedId || null;
  $('journalEntryDate').value = normalizeJournalDate(values.entry_date || getJournalToday());
    $('journalEntryTitle').value = values.title || '';
  $('journalEntryContent').value = values.content || '';
    $('journalEntryTags').value = normalizeJournalTags(values.tags).join(', ');
  $('journalEntryFavorite').checked = Boolean(values.favorite);

  journalEditorInitialized = true;
  journalEditorDirty = Boolean(draftRestored);
  $('journalEditorModeLabel').textContent = selectedJournalEntryId ? 'EDIT ENTRY' : 'NEW ENTRY';
  $('journalEditorHeading').textContent = selectedJournalEntryId
    ? (values.title || 'Untitled entry')
    : "Write today's entry";
  $('deleteJournalEntryButton').disabled = !selectedJournalEntryId;
  $('exportJournalEntryButton').disabled = !selectedJournalEntryId;
  $('journalDraftStatus').textContent = draftRestored ? 'Local draft restored' : (selectedJournalEntryId ? 'Saved entry' : 'Draft ready');
  updateJournalWordCount();
}

function initializeJournalEditor() {
  if (journalEditorInitialized || !$('journalEntryDate')) return;
  const draft = readJournalDraft();
  if (draft) {
    populateJournalEditor(draft, { mode: draft.selectedId ? 'edit' : 'new', draftRestored: true });
    return;
  }
  populateJournalEditor({ entry_date: getJournalToday() }, { mode: 'new' });
}

function newJournalEntry() {
  if (!canLeaveJournalEditor()) return;
  selectedJournalEntryId = null;
  localStorage.removeItem(STORAGE.journalDraft);
  populateJournalEditor({ entry_date: getJournalToday() }, { mode: 'new' });
  renderJournalCenter();
  $('journalEntryTitle').focus();
}

function selectJournalEntry(entryId, { bypassDirtyCheck = false } = {}) {
  if (!bypassDirtyCheck && !canLeaveJournalEditor()) return;
  const entry = journalEntries.find((item) => item.id === entryId);
  if (!entry) return;
  localStorage.removeItem(STORAGE.journalDraft);
  populateJournalEditor(entry, { mode: 'edit' });
  renderJournalCenter();
}

function renderJournalEntryList() {
  const list = $('journalEntryList');
  if (!list) return;
  const entries = getFilteredJournalEntries();
  $('journalEntryCount').textContent = String(entries.length);
  $('journalEmptyState').hidden = entries.length > 0;

  list.innerHTML = entries.map((entry) => {
    const preview = String(entry.content || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return `
      <button class="journal-entry-card ${entry.id === selectedJournalEntryId ? 'active' : ''}"
        type="button" data-journal-entry-id="${escapeHtml(entry.id)}">
        <div class="journal-entry-card-top">
          <span>${escapeHtml(formatJournalDate(entry.entry_date))}</span>
          <span class="journal-entry-card-icons">${entry.favorite ? '★' : ''}</span>
        </div>
        <strong>${escapeHtml(entry.title || 'Untitled entry')}</strong>
        <p>${escapeHtml(preview || 'No entry text yet.')}</p>
        <div class="journal-entry-card-tags">
          ${entry.tags.slice(0, 3).map((tag) => `<span>#${escapeHtml(tag)}</span>`).join('')}
        </div>
      </button>`;
  }).join('');

  list.querySelectorAll('[data-journal-entry-id]').forEach((button) => {
    button.addEventListener('click', () => selectJournalEntry(button.dataset.journalEntryId));
  });
}

function updateJournalNavigation() {
  if (!$('previousJournalEntryButton')) return;
  const entries = getFilteredJournalEntries();
  const index = entries.findIndex((entry) => entry.id === selectedJournalEntryId);
  $('previousJournalEntryButton').disabled = index < 0 || index >= entries.length - 1;
  $('nextJournalEntryButton').disabled = index <= 0;
}

function formatCompactCount(value) {
  const count = Number(value) || 0;
  if (count >= 1000000) return `${(count / 1000000).toFixed(count >= 10000000 ? 0 : 1)}m`;
  if (count >= 1000) return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k`;
  return String(count);
}

function renderJournalOverview() {
  if (!$('journalOverviewTotal')) return;

  const now = new Date();
  const monthKey =
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const monthEntries = journalEntries.filter((entry) =>
    String(entry.entry_date || '').startsWith(monthKey)
  );
  const favorites = journalEntries.filter((entry) => entry.favorite);
  const totalWords = journalEntries.reduce((sum, entry) => {
    const content = String(entry.content || '').trim();
    if (!content) return sum;
    return sum + content.split(/\s+/).filter(Boolean).length;
  }, 0);

  $('journalOverviewTotal').textContent = String(journalEntries.length);
  $('journalOverviewMonth').textContent = String(monthEntries.length);
  $('journalOverviewFavorites').textContent = String(favorites.length);
  $('journalOverviewWords').textContent = formatCompactCount(totalWords);
}

function renderJournalCenter() {
  if (!$('journalEntryList')) return;
  initializeJournalEditor();
  $('journalSearchInput').value = journalSearchTerm;
  $('journalFavoritesOnly').checked = journalFavoritesOnly;
  $('journalDateFrom').value = journalDateFrom;
  $('journalDateTo').value = journalDateTo;
  renderJournalOverview();
  renderJournalEntryList();
  updateJournalNavigation();
  updateJournalWordCount();
  renderFavoritesHub();
  renderActivityTimeline();
}

async function saveJournalEntryFromEditor() {
  const snapshot = getJournalEditorSnapshot();
  if (!snapshot) return;
  if (!snapshot.entry_date) {
    showToast('Choose a journal date');
    $('journalEntryDate').focus();
    return;
  }
  if (!snapshot.title.trim() && !snapshot.content.trim()) {
    showToast('Add a title or write something before saving');
    $('journalEntryContent').focus();
    return;
  }

  const now = new Date().toISOString();
  const existing = selectedJournalEntryId
    ? journalEntries.find((entry) => entry.id === selectedJournalEntryId)
    : null;

  const entry = normalizeJournalEntry({
    id: existing?.id || createJournalEntryId(),
    entry_date: snapshot.entry_date,
    entry_time: snapshot.entry_time,
    title: snapshot.title,
    content: snapshot.content,
    mood: snapshot.mood,
    tags: snapshot.tags,
    favorite: snapshot.favorite,
    created_at: existing?.created_at || now,
    updated_at: now
  });

  const index = journalEntries.findIndex((item) => item.id === entry.id);
  if (index >= 0) journalEntries[index] = entry;
  else journalEntries.unshift(entry);

  persistJournalEntries({ pendingCloudSync: !window.BoxCloud?.isReady() });
  selectedJournalEntryId = entry.id;
  clearJournalDraft();
  populateJournalEditor(entry, { mode: 'edit' });
  renderJournalCenter();

  if (window.BoxCloud?.isReady() && window.BoxCloud.saveJournalEntry) {
    $('journalDraftStatus').textContent = 'Syncing…';
    const result = await window.BoxCloud.saveJournalEntry(entry);
    if (result.error) {
      localStorage.setItem(STORAGE.journalPendingSync, '1');
      $('journalDraftStatus').textContent = 'Saved locally · cloud sync pending';
      showToast('Journal saved locally; cloud sync failed');
      return;
    }
    localStorage.removeItem(STORAGE.journalPendingSync);
    $('journalDraftStatus').textContent = 'Saved & synced';
  }
  showToast('Journal entry saved');
}

async function deleteSelectedJournalEntry() {
  if (!selectedJournalEntryId) return;
  const entry = journalEntries.find((item) => item.id === selectedJournalEntryId);
  if (!entry) return;
  if (!window.confirm(`Delete “${entry.title || 'this journal entry'}”?`)) return;

  const deletedId = entry.id;
  journalEntries = journalEntries.filter((item) => item.id !== deletedId);
  persistJournalEntries({ pendingCloudSync: !window.BoxCloud?.isReady() });
  localStorage.removeItem(STORAGE.journalDraft);
  selectedJournalEntryId = null;
  journalEditorInitialized = false;

  if (window.BoxCloud?.isReady() && window.BoxCloud.deleteJournalEntry) {
    const result = await window.BoxCloud.deleteJournalEntry(deletedId);
    if (result.error) {
      localStorage.setItem(STORAGE.journalPendingSync, '1');
      showToast('Deleted locally; cloud delete is pending');
    }
  }

  initializeJournalEditor();
  renderJournalCenter();
  showToast('Journal entry deleted');
}

function journalEntryToText(entry) {
  const lines = [
    entry.title || 'Untitled entry',
    formatJournalDate(entry.entry_date),
    entry.tags.length ? `Tags: ${entry.tags.join(', ')}` : '',
    entry.favorite ? 'Favorite: Yes' : '',
    '',
    entry.content || ''
  ].filter((line, index) => line || index >= 4);
  return lines.join('\n');
}

function exportSelectedJournalEntry() {
  const entry = journalEntries.find((item) => item.id === selectedJournalEntryId);
  if (!entry) return;
  const name = cleanFileNameSegment(entry.title || `journal-${entry.entry_date}`);
  downloadTextFile(`${entry.entry_date}-${name}.txt`, journalEntryToText(entry), 'text/plain');
  showToast('Journal entry exported');
}

function exportFilteredJournalEntries() {
  const entries = getFilteredJournalEntries();
  if (!entries.length) {
    showToast('No journal entries match the current filters');
    return;
  }
  const text = entries.map((entry) => journalEntryToText(entry)).join(`\n\n${'='.repeat(72)}\n\n`);
  const range = journalDateFrom || journalDateTo
    ? `${journalDateFrom || 'start'}-to-${journalDateTo || 'latest'}`
    : 'filtered';
  downloadTextFile(`the-box-journal-${cleanFileNameSegment(range)}.txt`, text, 'text/plain');
  showToast(`${entries.length} journal ${entries.length === 1 ? 'entry' : 'entries'} exported`);
}

function showJournalToday() {
  const today = getJournalToday();
  journalDateFrom = today;
  journalDateTo = today;
  renderJournalCenter();
  const todayEntry = getFilteredJournalEntries()[0];
  if (todayEntry && canLeaveJournalEditor()) selectJournalEntry(todayEntry.id, { bypassDirtyCheck: true });
}

function clearJournalFilters() {
  journalSearchTerm = '';
  journalFavoritesOnly = false;
  journalDateFrom = '';
  journalDateTo = '';
  renderJournalCenter();
}

function navigateJournalEntry(direction) {
  if (!canLeaveJournalEditor()) return;
  const entries = getFilteredJournalEntries();
  const index = entries.findIndex((entry) => entry.id === selectedJournalEntryId);
  const targetIndex = direction === 'previous' ? index + 1 : index - 1;
  const target = entries[targetIndex];
  if (target) selectJournalEntry(target.id, { bypassDirtyCheck: true });
}


function setJournalFocusMode(enabled) {
  const journalWindow = document.querySelector('[data-app-window="journal"]');
  const button = $('journalFocusModeButton');
  if (!journalWindow || !button) return;

  journalFocusMode = Boolean(enabled);
  journalWindow.classList.toggle('journal-focus-mode', journalFocusMode);

  if (journalFocusMode) {
    journalFocusAutoMaximized =
      !isCompactWindowMode() && !journalWindow.classList.contains('maximized');
    if (journalFocusAutoMaximized) toggleMaximize(journalWindow);
    button.textContent = '✕ Exit focus';
    button.title = 'Exit focus writing mode';
    requestAnimationFrame(() => $('journalEntryContent')?.focus());
  } else {
    if (journalFocusAutoMaximized && journalWindow.classList.contains('maximized')) {
      toggleMaximize(journalWindow);
    }
    journalFocusAutoMaximized = false;
    button.textContent = '⛶ Focus';
    button.title = 'Maximize writing area';
  }
}

function toggleJournalFocusMode() {
  setJournalFocusMode(!journalFocusMode);
}

function exitJournalFocusMode() {
  if (journalFocusMode) setJournalFocusMode(false);
}

function markJournalEditorDirty() {
  journalEditorDirty = true;
  $('journalDraftStatus').textContent = 'Saving local draft…';
  updateJournalWordCount();
  saveJournalDraft();
}

async function syncPendingJournalIfNeeded() {
  if (!window.BoxCloud?.isReady() || !window.BoxCloud.replaceJournalEntries) return;
  if (localStorage.getItem(STORAGE.journalPendingSync) !== '1') return;
  const result = await window.BoxCloud.replaceJournalEntries(journalEntries);
  if (!result.error) {
    localStorage.removeItem(STORAGE.journalPendingSync);
    if ($('journalDraftStatus') && !journalEditorDirty) $('journalDraftStatus').textContent = 'Saved & synced';
  }
}


function getOurSpaceToday() {
  return new Date().toISOString().slice(0, 10);
}

function formatOurSpaceDate(value) {
  if (!value) return "No date yet";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function formatOurSpaceMoney(value) {
  if (value === null || value === undefined || value === "") return "";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "";
  return amount.toLocaleString("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2
  });
}

function getOurSpaceStatusLabel(status) {
  return {
    idea: "Idea",
    planning: "Planning",
    scheduled: "Scheduled",
    someday: "Someday",
    done: "Memory"
  }[status] || "Idea";
}

function getOurSpaceCategoryIcon(category) {
  return {
    "Date": "♥",
    "Travel": "✈",
    "Food / Café": "☕",
    "Movie / Series": "▶",
    "Activity": "✦",
    "Gift idea": "🎁",
    "Future purchase": "◇",
    "Milestone": "★",
    "Bucket list": "✓",
    "Other": "•"
  }[category] || "•";
}

function sortOurSpacePlans(plans) {
  const statusRank = { scheduled: 0, planning: 1, idea: 2, someday: 3, done: 4 };
  return [...plans].sort((a, b) => {
    if (a.status === "done" && b.status === "done") {
      const aDone = a.actual_date || a.target_date || "0000-00-00";
      const bDone = b.actual_date || b.target_date || "0000-00-00";
      return bDone.localeCompare(aDone);
    }
    if (a.status === "done") return 1;
    if (b.status === "done") return -1;

    const aDate = a.target_date || "9999-12-31";
    const bDate = b.target_date || "9999-12-31";
    if (aDate !== bDate) return aDate.localeCompare(bDate);

    const statusDiff = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
    if (statusDiff) return statusDiff;
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    return String(b.created_at).localeCompare(String(a.created_at));
  });
}

function getFilteredOurSpacePlans() {
  const query = ourSpaceSearchTerm.toLocaleLowerCase();
  return sortOurSpacePlans(ourSpacePlans.filter((plan) => {
    if (ourSpaceCategoryFilter !== "all" && plan.category !== ourSpaceCategoryFilter) return false;
    if (ourSpaceStatusFilter === "all" && plan.status === "done") return false;
    if (ourSpaceStatusFilter !== "all" && plan.status !== ourSpaceStatusFilter) return false;
    if (ourSpaceFavoritesOnly && !plan.favorite) return false;

    if (!query) return true;
    const haystack = [
      plan.title,
      plan.category,
      getOurSpaceStatusLabel(plan.status),
      plan.place,
      plan.notes,
      plan.favorite_memory,
      ...plan.checklist.map((item) => item.text),
      ...plan.links.flatMap((item) => [item.label, item.url]),
      ...plan.attachments.map((item) => item.name)
    ].join(" ").toLocaleLowerCase();
    return haystack.includes(query);
  }));
}

function getOurSpaceSummary() {
  const today = getOurSpaceToday();
  return {
    upcoming: ourSpacePlans.filter((plan) => plan.status !== "done" && plan.target_date && plan.target_date >= today).length,
    bucket: ourSpacePlans.filter((plan) => ["idea", "someday"].includes(plan.status)).length,
    planning: ourSpacePlans.filter((plan) => ["planning", "scheduled"].includes(plan.status)).length,
    archive: ourSpacePlans.filter((plan) => plan.status === "done").length
  };
}

function renderOurSpaceSummary() {
  if (!$("ourSpaceUpcomingCount")) return;
  const summary = getOurSpaceSummary();
  $("ourSpaceUpcomingCount").textContent = String(summary.upcoming);
  $("ourSpaceBucketCount").textContent = String(summary.bucket);
  $("ourSpacePlanningCount").textContent = String(summary.planning);
  $("ourSpaceMemoryCount").textContent = String(summary.archive);
}

function renderOurSpacePlanList() {
  const list = $("ourSpacePlanList");
  if (!list) return;
  const plans = getFilteredOurSpacePlans();
  $("ourSpacePlanCount").textContent = String(plans.length);
  $("ourSpaceEmptyState").hidden = plans.length > 0;

  list.innerHTML = plans.map((plan) => {
    const checklistDone = plan.checklist.filter((item) => item.completed).length;
    const budget = formatOurSpaceMoney(plan.estimated_budget);
    const date = plan.status === "done"
      ? (plan.actual_date || plan.target_date)
      : plan.target_date;
    return `
      <button class="our-space-plan-card ${plan.id === selectedOurSpacePlanId ? "active" : ""} ${plan.status === "done" ? "memory" : ""}"
        type="button" data-our-space-plan-id="${escapeHtml(plan.id)}">
        <span class="our-space-plan-icon">${escapeHtml(getOurSpaceCategoryIcon(plan.category))}</span>
        <span class="our-space-plan-card-body">
          <span class="our-space-plan-card-top">
            <strong>${escapeHtml(plan.title || "Untitled plan")}</strong>
            <span>${plan.favorite ? "♥" : ""}</span>
          </span>
          <small>${escapeHtml(plan.category)} · ${plan.status === "done" ? "Archived" : escapeHtml(getOurSpaceStatusLabel(plan.status))}</small>
          <span class="our-space-plan-card-meta">
            ${date ? `<em>${escapeHtml(formatOurSpaceDate(date))}</em>` : ""}
            ${plan.place ? `<em>${escapeHtml(plan.place)}</em>` : ""}
            ${budget ? `<em>${escapeHtml(budget)}</em>` : ""}
            ${plan.checklist.length ? `<em>${checklistDone}/${plan.checklist.length} checklist</em>` : ""}
          </span>
        </span>
      </button>
    `;
  }).join("");

  list.querySelectorAll("[data-our-space-plan-id]").forEach((button) => {
    button.addEventListener("click", () => selectOurSpacePlan(button.dataset.ourSpacePlanId));
  });
}

function renderOurSpaceChecklist() {
  const list = $("ourSpaceChecklistList");
  if (!list) return;
  $("ourSpaceChecklistEmpty").hidden = ourSpaceDraftChecklist.length > 0;
  list.innerHTML = "";

  ourSpaceDraftChecklist.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "our-space-checklist-item";
    row.dataset.itemId = item.id;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = item.completed;
    checkbox.addEventListener("change", () => {
      item.completed = checkbox.checked;
    });

    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 240;
    input.placeholder = "Checklist item";
    input.value = item.text;
    input.addEventListener("input", () => { item.text = input.value; });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      addOurSpaceChecklistItem(index + 1);
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "our-space-small-danger";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      ourSpaceDraftChecklist = ourSpaceDraftChecklist.filter((entry) => entry.id !== item.id);
      renderOurSpaceChecklist();
    });

    row.append(checkbox, input, remove);
    list.appendChild(row);
  });
}

function addOurSpaceChecklistItem(insertAt = ourSpaceDraftChecklist.length) {
  const item = { id: createOurSpaceId(), text: "", completed: false };
  ourSpaceDraftChecklist.splice(insertAt, 0, item);
  renderOurSpaceChecklist();
  setTimeout(() => {
    const input = $("ourSpaceChecklistList")
      ?.querySelector(`[data-item-id="${item.id}"] input[type="text"]`);
    input?.focus();
  }, 0);
}

function renderOurSpaceLinks() {
  const list = $("ourSpaceLinkList");
  if (!list) return;
  $("ourSpaceLinkEmpty").hidden = ourSpaceDraftLinks.length > 0;
  list.innerHTML = "";

  ourSpaceDraftLinks.forEach((link) => {
    const row = document.createElement("div");
    row.className = "our-space-link-item";
    row.dataset.linkId = link.id;

    const label = document.createElement("input");
    label.type = "text";
    label.maxLength = 120;
    label.placeholder = "Label";
    label.value = link.label;
    label.addEventListener("input", () => { link.label = label.value; });

    const url = document.createElement("input");
    url.type = "url";
    url.maxLength = 2000;
    url.placeholder = "https://...";
    url.value = link.url;
    url.addEventListener("input", () => { link.url = url.value; });

    const open = document.createElement("button");
    open.type = "button";
    open.className = "secondary-button";
    open.textContent = "Open";
    open.disabled = !link.url;
    open.addEventListener("click", () => {
      const value = link.url.trim();
      if (!value) return;
      const href = /^https?:\/\//i.test(value) ? value : `https://${value}`;
      window.open(href, "_blank", "noopener,noreferrer");
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "our-space-small-danger";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      ourSpaceDraftLinks = ourSpaceDraftLinks.filter((entry) => entry.id !== link.id);
      renderOurSpaceLinks();
    });

    row.append(label, url, open, remove);
    list.appendChild(row);
  });
}

function addOurSpaceLink() {
  const link = { id: createOurSpaceId(), label: "", url: "" };
  ourSpaceDraftLinks.push(link);
  renderOurSpaceLinks();
  setTimeout(() => {
    $("ourSpaceLinkList")
      ?.querySelector(`[data-link-id="${link.id}"] input`)
      ?.focus();
  }, 0);
}

function renderOurSpaceDocumentPicker() {
  const select = $("ourSpaceDocumentPicker");
  if (!select) return;
  const activeDocuments = documents
    .filter((item) => !item.deleted_at)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));

  const current = select.value;
  select.innerHTML = '<option value="">Choose a Vault file</option>' +
    activeDocuments.map((item) => `
      <option value="${escapeHtml(item.id)}">${escapeHtml(item.name)} · ${escapeHtml(item.folder || "Documents")}</option>
    `).join("");

  if (activeDocuments.some((item) => String(item.id) === current)) select.value = current;
}

function isOurSpaceImageAttachment(attachment = {}) {
  const mime = String(attachment.mimeType || "").toLowerCase();
  const name = String(attachment.name || "").toLowerCase();
  return (
    mime.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif|avif)$/.test(name)
  );
}

function getOurSpaceAttachmentDocument(attachment = {}) {
  return documents.find(
    (item) => String(item.id) === String(attachment.documentId)
  ) || null;
}

function getOurSpaceAttachmentStoragePath(attachment = {}) {
  const documentItem = getOurSpaceAttachmentDocument(attachment);
  return String(
    documentItem?.storage_path ||
    attachment.storagePath ||
    ""
  );
}

function setOurSpaceImagePreview(image, signedUrl) {
  if (!image?.isConnected || !signedUrl) return;
  const shell = image.closest(".our-space-media-canvas");
  image.onload = () => {
    image.hidden = false;
    shell?.classList.add("loaded");
  };
  image.onerror = () => {
    image.hidden = true;
    shell?.classList.add("error");
    const message = shell?.querySelector(".our-space-media-loading");
    if (message) message.textContent = "Preview unavailable";
  };
  image.src = signedUrl;
}

async function hydrateOurSpaceAttachmentPreviews() {
  const list = $("ourSpaceAttachmentList");
  if (!list) return;

  const images = Array.from(
    list.querySelectorAll("img[data-our-space-image-document-id]")
  );
  if (!images.length) return;

  if (!window.BoxCloud?.isReady()) {
    images.forEach((image) => {
      const shell = image.closest(".our-space-media-canvas");
      const message = shell?.querySelector(".our-space-media-loading");
      if (message) message.textContent = "Sign in to show photo";
    });
    return;
  }

  await Promise.all(images.map(async (image) => {
    const documentId = image.dataset.ourSpaceImageDocumentId;
    const attachment = ourSpaceDraftAttachments.find(
      (item) => item.documentId === documentId
    );
    if (!attachment || !image.isConnected) return;

    const cached = ourSpaceAttachmentPreviewCache.get(documentId);
    if (cached?.url && cached.expiresAt > Date.now() + 60_000) {
      setOurSpaceImagePreview(image, cached.url);
      return;
    }

    const storagePath = getOurSpaceAttachmentStoragePath(attachment);
    if (!storagePath) {
      const shell = image.closest(".our-space-media-canvas");
      const message = shell?.querySelector(".our-space-media-loading");
      if (message) message.textContent = "Photo is loading from Vault…";
      return;
    }

    const result = await window.BoxCloud.createDocumentUrl(storagePath, 1800);
    const signedUrl = result.data?.signedUrl || result.data?.signedURL || "";
    if (result.error || !signedUrl || !image.isConnected) {
      const shell = image.closest(".our-space-media-canvas");
      const message = shell?.querySelector(".our-space-media-loading");
      if (message) message.textContent = "Preview unavailable";
      return;
    }

    ourSpaceAttachmentPreviewCache.set(documentId, {
      url: signedUrl,
      expiresAt: Date.now() + 28 * 60 * 1000
    });
    setOurSpaceImagePreview(image, signedUrl);
  }));
}

function renderOurSpaceAttachments() {
  const list = $("ourSpaceAttachmentList");
  if (!list) return;

  $("ourSpaceAttachmentEmpty").hidden = ourSpaceDraftAttachments.length > 0;
  list.classList.toggle(
    "has-images",
    ourSpaceDraftAttachments.some(isOurSpaceImageAttachment)
  );

  list.innerHTML = ourSpaceDraftAttachments.map((attachment) => {
    const documentId = escapeHtml(attachment.documentId);
    const name = escapeHtml(attachment.name);
    const folder = escapeHtml(attachment.folder || "Documents");
    const size = attachment.sizeBytes ? escapeHtml(formatBytes(attachment.sizeBytes)) : "";

    if (isOurSpaceImageAttachment(attachment)) {
      return `
        <article class="our-space-media-card our-space-media-card-image" data-attachment-id="${documentId}">
          <button class="our-space-media-open" type="button" data-attachment-open="${documentId}" aria-label="Open ${name}">
            <span class="our-space-media-canvas">
              <span class="our-space-media-loading">Loading private photo…</span>
              <img
                data-our-space-image-document-id="${documentId}"
                alt="${name}"
                loading="lazy"
                hidden
              >
            </span>
          </button>
          <div class="our-space-media-caption">
            <div>
              <strong title="${name}">${name}</strong>
              <small>${folder}${size ? ` · ${size}` : ""}</small>
            </div>
            <button class="our-space-media-remove" type="button" data-attachment-remove="${documentId}" aria-label="Remove ${name}">✕</button>
          </div>
        </article>
      `;
    }

    return `
      <article class="our-space-media-card our-space-media-card-file" data-attachment-id="${documentId}">
        <button class="our-space-file-open" type="button" data-attachment-open="${documentId}">
          <span class="our-space-file-icon">▣</span>
          <span class="our-space-file-copy">
            <strong>${name}</strong>
            <small>${folder}${size ? ` · ${size}` : ""}</small>
          </span>
          <span class="our-space-file-action">Open</span>
        </button>
        <button class="our-space-media-remove our-space-file-remove" type="button" data-attachment-remove="${documentId}">Remove</button>
      </article>
    `;
  }).join("");

  list.querySelectorAll("[data-attachment-open]").forEach((button) => {
    button.addEventListener("click", () => {
      openOurSpaceAttachment(button.dataset.attachmentOpen);
    });
  });

  list.querySelectorAll("[data-attachment-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      const documentId = button.dataset.attachmentRemove;
      ourSpaceDraftAttachments = ourSpaceDraftAttachments.filter(
        (item) => item.documentId !== documentId
      );
      ourSpaceAttachmentPreviewCache.delete(documentId);
      renderOurSpaceAttachments();
    });
  });

  hydrateOurSpaceAttachmentPreviews();
}

function setOurSpaceDirectUploadStatus(message = "", type = "") {
  const element = $("ourSpaceDirectUploadStatus");
  if (!element) return;
  element.textContent = message;
  element.className = `our-space-direct-upload-status ${type}`.trim();
}

async function uploadOurSpaceFilesFromDevice() {
  if (!window.BoxCloud?.isReady()) {
    setOurSpaceDirectUploadStatus("Sign in before attaching private files.", "error");
    openAuthOverlay();
    return;
  }

  const input = $("ourSpaceDeviceFileInput");
  const files = Array.from(input?.files || []);
  if (!files.length) {
    input?.click();
    return;
  }

  const oversized = files.find((file) => file.size > 25 * 1024 * 1024);
  if (oversized) {
    setOurSpaceDirectUploadStatus(
      `${oversized.name} is larger than the 25 MB limit.`,
      "error"
    );
    input.value = "";
    return;
  }

  const button = $("ourSpaceChooseDeviceFilesButton");
  button.disabled = true;

  let uploaded = 0;
  const planTitle = $("ourSpaceTitle")?.value.trim() || "Our Space";
  const attachmentDetails = `Our Space attachment: ${planTitle}`;

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    button.textContent = `Uploading ${index + 1}/${files.length}…`;
    setOurSpaceDirectUploadStatus(`Uploading ${file.name}…`);

    const result = await window.BoxCloud.uploadDocument(
      file,
      "Personal",
      attachmentDetails,
      { tags: ["our-space"] }
    );

    if (result.error) {
      setOurSpaceDirectUploadStatus(
        `Upload stopped at ${file.name}: ${result.error.message}`,
        "error"
      );
      break;
    }

    documents = [
      result.data,
      ...documents.filter((item) => String(item.id) !== String(result.data.id))
    ];

    const attachment = {
      documentId: String(result.data.id),
      name: result.data.name || file.name || "Attached file",
      folder: result.data.folder || "Personal",
      mimeType: result.data.mime_type || file.type || "",
      sizeBytes: Number(result.data.size_bytes) || file.size || 0,
      storagePath: result.data.storage_path || ""
    };

    if (!ourSpaceDraftAttachments.some(
      (item) => item.documentId === attachment.documentId
    )) {
      ourSpaceDraftAttachments.push(attachment);
    }

    uploaded += 1;
  }

  input.value = "";
  button.disabled = false;
  button.textContent = "＋ Add photos / files from device";

  renderOurSpaceAttachments();
  renderOurSpaceDocumentPicker();
  renderDocuments();

  if (uploaded) {
    setOurSpaceDirectUploadStatus(
      `${uploaded} file${uploaded === 1 ? "" : "s"} uploaded privately and attached.`,
      "success"
    );
    showToast(`${uploaded} file${uploaded === 1 ? "" : "s"} attached to Our Space`);
  }
}

function attachSelectedOurSpaceDocument() {
  const documentId = $("ourSpaceDocumentPicker").value;
  if (!documentId) {
    showToast("Choose a Document Vault file first");
    return;
  }
  const documentItem = documents.find((item) => String(item.id) === String(documentId));
  if (!documentItem) {
    showToast("That Vault file is not currently available");
    return;
  }
  if (ourSpaceDraftAttachments.some((item) => item.documentId === String(documentId))) {
    showToast("That file is already attached");
    return;
  }

  ourSpaceDraftAttachments.push({
    documentId: String(documentItem.id),
    name: documentItem.name || "Attached file",
    folder: documentItem.folder || "Documents",
    mimeType: documentItem.mime_type || "",
    sizeBytes: Number(documentItem.size_bytes) || 0,
    storagePath: documentItem.storage_path || ""
  });
  renderOurSpaceAttachments();
  $("ourSpaceDocumentPicker").value = "";
  showToast("Vault file attached");
}

async function openOurSpaceAttachment(documentId) {
  const documentItem = documents.find((item) => String(item.id) === String(documentId));
  if (!documentItem) {
    showToast("Open Documents to find this file");
    openApp("documents");
    return;
  }
  if (typeof openDocumentPreview === "function") {
    openDocumentPreview(documentItem);
    return;
  }
  openApp("documents");
}


function updateOurSpaceArchiveButton() {
  const button = $("ourSpaceArchiveButton");
  if (!button) return;

  const savedPlan = ourSpacePlans.find((item) => item.id === selectedOurSpacePlanId);
  if (!savedPlan) {
    button.disabled = true;
    button.textContent = "✓ Mark done & archive";
    button.classList.remove("restore");
    return;
  }

  button.disabled = false;
  const archived = savedPlan.status === "done";
  button.textContent = archived ? "↩ Restore plan" : "✓ Mark done & archive";
  button.classList.toggle("restore", archived);
}

async function markSelectedOurSpacePlanDone() {
  const plan = ourSpacePlans.find((item) => item.id === selectedOurSpacePlanId);
  if (!plan) {
    showToast("Save the plan first");
    return;
  }

  if (plan.status === "done") {
    const confirmed = window.confirm(
      `Restore “${plan.title || "this plan"}” from the archive and move it back to Planning?`
    );
    if (!confirmed) return;

    $("ourSpaceStatus").value = "planning";
    updateOurSpaceMemoryVisibility();
    await saveOurSpacePlanFromEditor();
    showToast("Plan restored from archive");
    return;
  }

  const confirmed = window.confirm(
    `Mark “${plan.title || "this plan"}” as done and move it to the Our Space archive?`
  );
  if (!confirmed) return;

  $("ourSpaceStatus").value = "done";
  if (!$("ourSpaceActualDate").value) {
    $("ourSpaceActualDate").value = $("ourSpaceTargetDate").value || getOurSpaceToday();
  }
  updateOurSpaceMemoryVisibility();
  await saveOurSpacePlanFromEditor();

  // Keep active plans clean after archiving.
  ourSpaceStatusFilter = "all";
  renderOurSpaceCenter();
  showToast("Plan marked done and moved to Archive ♥");
}

function updateOurSpaceSidebarHeading() {
  const eyebrow = $("ourSpaceSidebarEyebrow");
  const title = $("ourSpaceSidebarTitle");
  if (!eyebrow || !title) return;

  if (ourSpaceStatusFilter === "done") {
    eyebrow.textContent = "ARCHIVE";
    title.textContent = "Completed plans";
  } else {
    eyebrow.textContent = "OUR PLANS";
    title.textContent = ourSpaceStatusFilter === "all"
      ? "Active plans"
      : `${getOurSpaceStatusLabel(ourSpaceStatusFilter)} plans`;
  }
}

function updateOurSpaceMemoryVisibility() {
  const isDone = $("ourSpaceStatus")?.value === "done";
  $("ourSpaceMemorySection")?.classList.toggle("hidden", !isDone);
  if (isDone && !$("ourSpaceActualDate").value) {
    $("ourSpaceActualDate").value = $("ourSpaceTargetDate").value || getOurSpaceToday();
  }
}

function resetOurSpaceEditor() {
  selectedOurSpacePlanId = null;
  ourSpaceDraftChecklist = [];
  ourSpaceDraftLinks = [];
  ourSpaceDraftAttachments = [];

  $("ourSpaceTitle").value = "";
  $("ourSpaceCategory").value = "Date";
  $("ourSpaceStatus").value = "idea";
  $("ourSpacePriority").value = "medium";
  $("ourSpaceTargetDate").value = "";
  $("ourSpacePlace").value = "";
  $("ourSpaceEstimatedBudget").value = "";
  $("ourSpaceNotes").value = "";
  $("ourSpaceFavorite").checked = false;
  $("ourSpaceActualDate").value = "";
  $("ourSpaceActualBudget").value = "";
  $("ourSpaceRating").value = "";
  $("ourSpaceFavoriteMemory").value = "";
  $("ourSpaceDeviceFileInput").value = "";
  setOurSpaceDirectUploadStatus(
    "Photos appear here as a private visual gallery. Other files remain available as file cards."
  );

  $("ourSpaceEditorModeLabel").textContent = "NEW PLAN";
  $("ourSpaceEditorHeading").textContent = "Plan something together";
  $("deleteOurSpacePlanButton").disabled = true;
  $("ourSpaceCreateTaskButton").disabled = true;
  $("ourSpaceAddCalendarButton").disabled = true;
  $("ourSpaceArchiveButton").disabled = true;
  $("ourSpaceArchiveButton").textContent = "✓ Mark done & archive";
  $("ourSpaceArchiveButton").classList.remove("restore");

  renderOurSpaceChecklist();
  renderOurSpaceLinks();
  renderOurSpaceAttachments();
  renderOurSpaceDocumentPicker();
  updateOurSpaceMemoryVisibility();
}

function populateOurSpaceEditor(plan) {
  if (!plan) return resetOurSpaceEditor();

  selectedOurSpacePlanId = plan.id;
  ourSpaceDraftChecklist = normalizeOurSpaceChecklist(plan.checklist);
  ourSpaceDraftLinks = normalizeOurSpaceLinks(plan.links);
  ourSpaceDraftAttachments = normalizeOurSpaceAttachments(plan.attachments);

  $("ourSpaceTitle").value = plan.title;
  $("ourSpaceCategory").value = plan.category;
  $("ourSpaceStatus").value = plan.status;
  $("ourSpacePriority").value = plan.priority;
  $("ourSpaceTargetDate").value = plan.target_date;
  $("ourSpacePlace").value = plan.place;
  $("ourSpaceEstimatedBudget").value = plan.estimated_budget ?? "";
  $("ourSpaceNotes").value = plan.notes;
  $("ourSpaceFavorite").checked = plan.favorite;
  $("ourSpaceActualDate").value = plan.actual_date;
  $("ourSpaceActualBudget").value = plan.actual_budget ?? "";
  $("ourSpaceRating").value = plan.rating ?? "";
  $("ourSpaceFavoriteMemory").value = plan.favorite_memory;

  $("ourSpaceEditorModeLabel").textContent = plan.status === "done" ? "ARCHIVED MEMORY" : "EDIT PLAN";
  $("ourSpaceEditorHeading").textContent = plan.title || "Edit plan";
  $("deleteOurSpacePlanButton").disabled = false;
  $("ourSpaceCreateTaskButton").disabled = false;
  $("ourSpaceAddCalendarButton").disabled = !plan.target_date;
  updateOurSpaceArchiveButton();

  renderOurSpaceChecklist();
  renderOurSpaceLinks();
  renderOurSpaceAttachments();
  renderOurSpaceDocumentPicker();
  updateOurSpaceMemoryVisibility();
}

function selectOurSpacePlan(planId) {
  const plan = ourSpacePlans.find((item) => item.id === planId);
  if (!plan) return;
  populateOurSpaceEditor(plan);
  renderOurSpacePlanList();
}

function renderOurSpaceHeroHighlight() {
  if (!$("ourSpaceHeroNextTitle")) return;

  const today = getOurSpaceToday();
  const nextPlan = [...ourSpacePlans]
    .filter((plan) =>
      plan.status !== "done" &&
      plan.target_date &&
      plan.target_date >= today
    )
    .sort((a, b) => {
      if (a.target_date !== b.target_date) {
        return a.target_date.localeCompare(b.target_date);
      }
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
    })[0];

  if (!nextPlan) {
    $("ourSpaceHeroNextTitle").textContent = "Nothing scheduled yet";
    $("ourSpaceHeroNextMeta").textContent =
      "Add a date to a plan and it will appear here.";
    $("ourSpaceHeroNext").classList.remove("has-plan");
    $("ourSpaceHeroNext").dataset.planId = "";
    return;
  }

  const meta = [
    formatOurSpaceDate(nextPlan.target_date),
    nextPlan.place || "",
    getOurSpaceStatusLabel(nextPlan.status)
  ].filter(Boolean);

  $("ourSpaceHeroNextTitle").textContent =
    nextPlan.title || "Untitled plan";
  $("ourSpaceHeroNextMeta").textContent = meta.join(" · ");
  $("ourSpaceHeroNext").classList.add("has-plan");
  $("ourSpaceHeroNext").dataset.planId = nextPlan.id;
}

function renderOurSpaceCenter() {
  if (!$("ourSpacePlanList")) return;
  $("ourSpaceSearchInput").value = ourSpaceSearchTerm;
  $("ourSpaceCategoryFilter").value = ourSpaceCategoryFilter;
  $("ourSpaceStatusFilter").value = ourSpaceStatusFilter;
  $("ourSpaceFavoritesOnly").checked = ourSpaceFavoritesOnly;

  renderOurSpaceHeroHighlight();
  renderOurSpaceSummary();
  updateOurSpaceSidebarHeading();
  renderOurSpacePlanList();
  renderOurSpaceDocumentPicker();
  updateOurSpaceArchiveButton();

  if (!selectedOurSpacePlanId && !$("ourSpaceTitle").value && !$("ourSpaceEditorModeLabel").textContent.includes("NEW")) {
    resetOurSpaceEditor();
  }
  renderDashboard();
  renderFavoritesHub();
  renderActivityTimeline();
}

function collectOurSpaceEditorPlan() {
  const estimated = $("ourSpaceEstimatedBudget").value;
  const actual = $("ourSpaceActualBudget").value;
  return normalizeOurSpacePlan({
    id: selectedOurSpacePlanId || createOurSpaceId(),
    title: $("ourSpaceTitle").value,
    category: $("ourSpaceCategory").value,
    status: $("ourSpaceStatus").value,
    priority: $("ourSpacePriority").value,
    target_date: $("ourSpaceTargetDate").value,
    place: $("ourSpacePlace").value,
    estimated_budget: estimated === "" ? null : Number(estimated),
    notes: $("ourSpaceNotes").value,
    checklist: ourSpaceDraftChecklist.filter((item) => item.text.trim()),
    links: ourSpaceDraftLinks.filter((item) => item.url.trim()),
    attachments: ourSpaceDraftAttachments,
    favorite: $("ourSpaceFavorite").checked,
    actual_date: $("ourSpaceActualDate").value,
    actual_budget: actual === "" ? null : Number(actual),
    rating: $("ourSpaceRating").value ? Number($("ourSpaceRating").value) : null,
    favorite_memory: $("ourSpaceFavoriteMemory").value,
    created_at: ourSpacePlans.find((item) => item.id === selectedOurSpacePlanId)?.created_at,
    updated_at: new Date().toISOString()
  });
}

async function saveOurSpacePlanFromEditor() {
  const plan = collectOurSpaceEditorPlan();
  if (!plan.title.trim()) {
    showToast("Give this plan a title first");
    $("ourSpaceTitle").focus();
    return;
  }

  const existingIndex = ourSpacePlans.findIndex((item) => item.id === plan.id);
  if (existingIndex >= 0) ourSpacePlans[existingIndex] = plan;
  else ourSpacePlans.unshift(plan);

  persistOurSpacePlans({ pendingCloudSync: !window.BoxCloud?.isReady() });
  selectedOurSpacePlanId = plan.id;
  populateOurSpaceEditor(plan);
  renderOurSpaceCenter();

  if (window.BoxCloud?.isReady() && window.BoxCloud.saveOurSpacePlan) {
    const result = await window.BoxCloud.saveOurSpacePlan(plan);
    if (result.error) {
      localStorage.setItem(STORAGE.ourSpacePendingSync, "1");
      showToast("Plan saved locally; cloud sync pending");
      return;
    }
    localStorage.removeItem(STORAGE.ourSpacePendingSync);
  }

  showToast(plan.status === "done" ? "Archived memory saved ♥" : "Plan saved");
}

async function deleteSelectedOurSpacePlan() {
  if (!selectedOurSpacePlanId) return;
  const plan = ourSpacePlans.find((item) => item.id === selectedOurSpacePlanId);
  if (!plan) return;
  if (!window.confirm(`Delete “${plan.title || "this plan"}”?`)) return;

  const planId = plan.id;
  ourSpacePlans = ourSpacePlans.filter((item) => item.id !== planId);
  persistOurSpacePlans({ pendingCloudSync: !window.BoxCloud?.isReady() });

  if (window.BoxCloud?.isReady() && window.BoxCloud.deleteOurSpacePlan) {
    const result = await window.BoxCloud.deleteOurSpacePlan(planId);
    if (result.error) {
      localStorage.setItem(STORAGE.ourSpacePendingSync, "1");
      showToast("Deleted locally; cloud delete pending");
    }
  }

  resetOurSpaceEditor();
  renderOurSpaceCenter();
  showToast("Plan deleted");
}

function clearOurSpaceFilters() {
  ourSpaceSearchTerm = "";
  ourSpaceCategoryFilter = "all";
  ourSpaceStatusFilter = "all";
  ourSpaceFavoritesOnly = false;
  renderOurSpaceCenter();
}

function applyOurSpaceQuickFilter(mode) {
  ourSpaceSearchTerm = "";
  ourSpaceCategoryFilter = "all";
  ourSpaceFavoritesOnly = false;

  if (mode === "archive") {
    ourSpaceStatusFilter = "done";
  } else if (mode === "bucket") {
    ourSpaceStatusFilter = "someday";
  } else if (mode === "active") {
    ourSpaceStatusFilter = "planning";
  } else {
    ourSpaceStatusFilter = "all";
  }

  renderOurSpaceCenter();

  if (mode === "upcoming") {
    const today = getOurSpaceToday();
    const upcoming = sortOurSpacePlans(
      ourSpacePlans.filter((plan) => plan.status !== "done" && plan.target_date && plan.target_date >= today)
    );
    $("ourSpacePlanList").innerHTML = upcoming.map((plan) => `
      <button class="our-space-plan-card ${plan.id === selectedOurSpacePlanId ? "active" : ""}"
        type="button" data-our-space-plan-id="${escapeHtml(plan.id)}">
        <span class="our-space-plan-icon">${escapeHtml(getOurSpaceCategoryIcon(plan.category))}</span>
        <span class="our-space-plan-card-body">
          <span class="our-space-plan-card-top"><strong>${escapeHtml(plan.title)}</strong><span>${plan.favorite ? "♥" : ""}</span></span>
          <small>${escapeHtml(plan.category)} · ${escapeHtml(formatOurSpaceDate(plan.target_date))}</small>
        </span>
      </button>
    `).join("");
    $("ourSpacePlanCount").textContent = String(upcoming.length);
    $("ourSpaceEmptyState").hidden = upcoming.length > 0;
    $("ourSpacePlanList").querySelectorAll("[data-our-space-plan-id]").forEach((button) => {
      button.addEventListener("click", () => selectOurSpacePlan(button.dataset.ourSpacePlanId));
    });
  }
}

function createTaskFromOurSpacePlan() {
  const plan = ourSpacePlans.find((item) => item.id === selectedOurSpacePlanId);
  if (!plan) return;
  const now = new Date().toISOString();
  const task = normalizeTask({
    id: Date.now() + Math.random(),
    text: plan.title,
    details: [
      "Our Space plan",
      plan.place ? `Place: ${plan.place}` : "",
      plan.notes || ""
    ].filter(Boolean).join("\n"),
    dueDate: plan.target_date || "",
    workspace: "personal",
    priority: plan.priority === "high" ? "high" : "normal",
    status: "todo",
    tags: ["our-space", plan.category],
    subtasks: plan.checklist.map((item) => ({
      id: `our-space-${item.id}`,
      text: item.text,
      details: "",
      completed: item.completed,
      attachments: []
    })),
    recurrence: { type: "none", days: [] },
    createdAt: now,
    updatedAt: now
  });
  tasks.unshift(task);
  saveJSON(STORAGE.tasks, tasks);
  renderAll();
  showToast("Task created from Our Space");
}

function addOurSpacePlanToCalendar() {
  const plan = ourSpacePlans.find((item) => item.id === selectedOurSpacePlanId);
  if (!plan) return;
  if (!plan.target_date) {
    showToast("Add a target date first");
    return;
  }

  const event = {
    id: Date.now() + Math.random(),
    title: `♥ ${plan.title}`,
    date: plan.target_date,
    workspace: "personal"
  };
  events.unshift(event);
  saveJSON(STORAGE.events, events);
  renderAll();
  showToast("Added to Calendar");
}

async function syncPendingOurSpaceIfNeeded() {
  if (!window.BoxCloud?.isReady() || !window.BoxCloud.replaceOurSpacePlans) return;
  if (localStorage.getItem(STORAGE.ourSpacePendingSync) !== "1") return;
  const result = await window.BoxCloud.replaceOurSpacePlans(ourSpacePlans);
  if (!result.error) localStorage.removeItem(STORAGE.ourSpacePendingSync);
}

function getAllTemplates() {
  return [
    ...BUILT_IN_TEMPLATES.map((template) => ({ ...template, builtIn: true })),
    ...customTemplates.map((template) => ({ ...template, builtIn: false }))
  ];
}

function getSelectedTemplate() {
  return getAllTemplates().find((template) => template.id === selectedTemplateId)
    || getAllTemplates()[0]
    || null;
}

function persistCustomTemplates() {
  customTemplates = normalizeCustomTemplates(customTemplates);
  localStorage.setItem(STORAGE.customTemplates, JSON.stringify(customTemplates));
}

async function loadCustomTemplatesFromCloud({ mergeLocal = false } = {}) {
  if (!window.BoxCloud?.isReady() || templatesCloudLoading) return;
  templatesCloudLoading = true;

  try {
    const result = await window.BoxCloud.listCustomTemplates();
    if (result.error) throw result.error;

    const cloudTemplates = normalizeCustomTemplates(result.data || []);
    if (mergeLocal && customTemplates.length) {
      const merged = new Map();
      [...cloudTemplates, ...customTemplates].forEach((template) => {
        const current = merged.get(template.id);
        if (!current || new Date(template.updatedAt) >= new Date(current.updatedAt)) {
          merged.set(template.id, template);
        }
      });
      customTemplates = Array.from(merged.values());
      persistCustomTemplates();
      await window.BoxCloud.replaceCustomTemplates(customTemplates);
    } else {
      customTemplates = cloudTemplates;
      persistCustomTemplates();
    }

    if (!getSelectedTemplate()) {
      selectedTemplateId = BUILT_IN_TEMPLATES[0]?.id || customTemplates[0]?.id || "";
    }
    renderTemplateCenter();
  } catch (error) {
    console.error("Could not load custom templates:", error);
    showToast("Templates are available locally");
  } finally {
    templatesCloudLoading = false;
  }
}

function resolveTemplateDynamicFields(content) {
  const now = new Date();
  const today = now.toLocaleDateString("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });

  return String(content || "")
    .replaceAll("{{today}}", today)
    .replaceAll("{{current_date}}", today)
    .replaceAll("{{year}}", String(now.getFullYear()));
}

function getTemplateCategories() {
  return Array.from(new Set(
    getAllTemplates()
      .map((template) => template.category)
      .filter(Boolean)
  )).sort((a, b) => a.localeCompare(b));
}

function renderTemplateCategoryFilter() {
  const select = $("templateCategoryFilter");
  if (!select) return;

  const current = templateCategoryFilter;
  select.innerHTML = `<option value="all">All categories</option>` +
    getTemplateCategories()
      .map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`)
      .join("");

  select.value = getTemplateCategories().includes(current) ? current : "all";
  templateCategoryFilter = select.value;
}

function renderTemplateLibrary() {
  const list = $("templateList");
  if (!list) return;

  const query = templateSearchTerm.toLocaleLowerCase();
  const filtered = getAllTemplates().filter((template) => {
    const categoryMatch = templateCategoryFilter === "all"
      || template.category === templateCategoryFilter;
    const searchMatch = !query
      || template.title.toLocaleLowerCase().includes(query)
      || template.category.toLocaleLowerCase().includes(query)
      || template.content.toLocaleLowerCase().includes(query);
    return categoryMatch && searchMatch;
  });

  $("templateLibraryCount").textContent = String(getAllTemplates().length);
  $("templateEmptyState").hidden = filtered.length > 0;

  list.innerHTML = filtered.map((template) => `
    <button class="template-list-item ${template.id === selectedTemplateId ? "active" : ""}"
      type="button" data-template-id="${escapeHtml(template.id)}">
      <span class="template-list-icon">${template.builtIn ? "▤" : "✎"}</span>
      <span>
        <strong>${escapeHtml(template.title)}</strong>
        <small>${escapeHtml(template.category)} · ${template.builtIn ? "Built-in" : "Custom"}</small>
      </span>
    </button>
  `).join("");

  list.querySelectorAll("[data-template-id]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedTemplateId = button.dataset.templateId;
      renderTemplateCenter();
    });
  });
}

function populateTemplateEditor() {
  const template = getSelectedTemplate();
  if (!template || !$("templateEditorTitle")) return;

  $("templateEditorTitle").value = template.title;
  $("templateEditorCategory").value = template.category;
  $("templateEditorContent").value = template.content;

  $("templateEditorBadge").textContent = template.builtIn ? "Built-in" : "Custom";
  $("templateEditorBadge").className = `template-editor-badge ${template.builtIn ? "built-in" : "custom"}`;
  $("saveTemplateButton").textContent = template.builtIn ? "Save as custom copy" : "Save changes";
  $("deleteTemplateButton").disabled = template.builtIn;
  $("resetTemplateButton").disabled = !template.builtIn;
}

function renderComplianceReportFolderOptions() {
  const select = $("complianceReportFolder");
  if (!select) return;

  const current = select.value || "all";
  const folders = Array.from(new Set([
    ...DEFAULT_DOCUMENT_FOLDERS,
    ...documentFolders.map((folder) => folder.name),
    ...documents.map((documentItem) => documentItem.folder)
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b));

  select.innerHTML = `<option value="all">All folders</option>` +
    folders.map((folder) => `<option value="${escapeHtml(folder)}">${escapeHtml(folder)}</option>`).join("");
  select.value = folders.includes(current) ? current : "all";
}

function renderTemplateCenter() {
  if (!$("templateList")) return;
  renderTemplateCategoryFilter();
  renderTemplateLibrary();
  populateTemplateEditor();
  renderComplianceReportFolderOptions();
  if (generatedComplianceReport) renderComplianceReport(generatedComplianceReport);
}

function createNewCustomTemplate() {
  const now = new Date().toISOString();
  const template = normalizeCustomTemplate({
    id: createLocalTemplateId(),
    title: "Untitled template",
    category: "General",
    content: "TITLE\n\nWrite your reusable content here.",
    createdAt: now,
    updatedAt: now
  });

  customTemplates.unshift(template);
  persistCustomTemplates();
  selectedTemplateId = template.id;
  renderTemplateCenter();
  $("templateEditorTitle").focus();

  if (window.BoxCloud?.isReady()) {
    window.BoxCloud.saveCustomTemplate(template).catch(console.error);
  }
}

async function saveTemplateEditor() {
  const source = getSelectedTemplate();
  if (!source) return;

  const title = $("templateEditorTitle").value.trim();
  const category = $("templateEditorCategory").value.trim() || "General";
  const content = $("templateEditorContent").value;

  if (!title) {
    showToast("Enter a template title");
    $("templateEditorTitle").focus();
    return;
  }
  if (!content.trim()) {
    showToast("Template content cannot be empty");
    $("templateEditorContent").focus();
    return;
  }

  const now = new Date().toISOString();
  let savedTemplate;

  if (source.builtIn) {
    savedTemplate = normalizeCustomTemplate({
      id: createLocalTemplateId(),
      title,
      category,
      content,
      createdAt: now,
      updatedAt: now
    });
    customTemplates.unshift(savedTemplate);
  } else {
    const index = customTemplates.findIndex((template) => template.id === source.id);
    if (index < 0) return;
    savedTemplate = normalizeCustomTemplate({
      ...customTemplates[index],
      title,
      category,
      content,
      updatedAt: now
    });
    customTemplates[index] = savedTemplate;
  }

  persistCustomTemplates();
  selectedTemplateId = savedTemplate.id;
  renderTemplateCenter();

  if (window.BoxCloud?.isReady()) {
    const result = await window.BoxCloud.saveCustomTemplate(savedTemplate);
    if (result.error) {
      showToast("Saved locally; cloud sync failed");
      return;
    }
  }
  showToast(source.builtIn ? "Custom template created" : "Template saved");
}

async function duplicateSelectedTemplate() {
  const source = getSelectedTemplate();
  if (!source) return;
  const now = new Date().toISOString();
  const copy = normalizeCustomTemplate({
    id: createLocalTemplateId(),
    title: `${source.title} — Copy`,
    category: source.category,
    content: $("templateEditorContent").value || source.content,
    createdAt: now,
    updatedAt: now
  });

  customTemplates.unshift(copy);
  persistCustomTemplates();
  selectedTemplateId = copy.id;
  renderTemplateCenter();

  if (window.BoxCloud?.isReady()) {
    await window.BoxCloud.saveCustomTemplate(copy);
  }
  showToast("Template duplicated");
}

async function deleteSelectedTemplate() {
  const source = getSelectedTemplate();
  if (!source || source.builtIn) return;
  if (!window.confirm(`Delete “${source.title}”?`)) return;

  customTemplates = customTemplates.filter((template) => template.id !== source.id);
  persistCustomTemplates();
  selectedTemplateId = BUILT_IN_TEMPLATES[0]?.id || customTemplates[0]?.id || "";
  renderTemplateCenter();

  if (window.BoxCloud?.isReady()) {
    const result = await window.BoxCloud.deleteCustomTemplate(source.id);
    if (result.error) showToast("Deleted locally; cloud delete failed");
  }
  showToast("Template deleted");
}

function resetBuiltInTemplateEditor() {
  const source = getSelectedTemplate();
  if (!source?.builtIn) return;
  populateTemplateEditor();
  showToast("Built-in template restored");
}

function getEditorTemplateOutput() {
  return resolveTemplateDynamicFields($("templateEditorContent")?.value || "");
}

async function copySelectedTemplate() {
  const output = getEditorTemplateOutput();
  if (!output.trim()) return;
  await copyTextToClipboard(output);
  showToast("Template copied");
}

function downloadSelectedTemplate() {
  const title = $("templateEditorTitle").value.trim() || "template";
  downloadTextFile(
    `${cleanFileNameSegment(title)}.txt`,
    getEditorTemplateOutput(),
    "text/plain"
  );
  showToast("Template downloaded");
}

function insertTemplatePlaceholder(value) {
  const textarea = $("templateEditorContent");
  if (!textarea) return;

  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? start;
  textarea.setRangeText(value, start, end, "end");
  textarea.focus();
}

function escapeCsvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function getComplianceReportRows() {
  const reportType = $("complianceReportType").value;
  const folder = $("complianceReportFolder").value;
  const status = $("complianceReportStatus").value;
  const month = $("complianceReportMonth").value;

  return documents
    .filter((documentItem) => !documentItem.deleted_at)
    .map((documentItem) => {
      const compliance = getDocumentCompliance(documentItem);
      return {
        documentItem,
        compliance,
        name: documentItem.name || "Untitled document",
        folder: documentItem.folder || "Unfiled",
        status: compliance.key,
        statusLabel: compliance.label,
        expiryDate: documentItem.expiry_date || "",
        reminderDays: compliance.reminderDays,
        tags: getDocumentTags(documentItem),
        details: documentItem.details || "",
        version: Number(documentItem.current_version || 1),
        uploadedAt: documentItem.created_at || ""
      };
    })
    .filter((row) => {
      if (folder !== "all" && row.folder !== folder) return false;
      if (status !== "all" && row.status !== status) return false;
      if (month && !row.expiryDate.startsWith(month)) return false;
      if (reportType === "expiry" && !row.expiryDate) return false;
      if (reportType === "attention" && !["expiring", "expired"].includes(row.status)) return false;
      return true;
    })
    .sort((a, b) => {
      const aDate = a.expiryDate || "9999-12-31";
      const bDate = b.expiryDate || "9999-12-31";
      return aDate.localeCompare(bDate) || a.name.localeCompare(b.name);
    });
}

function buildComplianceReport() {
  const rows = getComplianceReportRows();
  const reportType = $("complianceReportType").value;
  const now = new Date();
  const summary = {
    total: rows.length,
    active: rows.filter((row) => row.status === "active").length,
    expiring: rows.filter((row) => row.status === "expiring").length,
    expired: rows.filter((row) => row.status === "expired").length,
    noExpiry: rows.filter((row) => row.status === "no-expiry").length
  };

  const titleMap = {
    inventory: "Document Inventory",
    expiry: "Document Expiry Report",
    attention: "Documents Requiring Attention",
    "folder-summary": "Document Folder Summary"
  };

  const folderGroups = rows.reduce((groups, row) => {
    groups[row.folder] = groups[row.folder] || [];
    groups[row.folder].push(row);
    return groups;
  }, {});

  let text = `${titleMap[reportType] || "Compliance Report"}\n`;
  text += `Generated: ${now.toLocaleString("en-PH")}\n`;
  text += `Included: ${summary.total} | Active: ${summary.active} | Expiring: ${summary.expiring} | Expired: ${summary.expired} | No expiry: ${summary.noExpiry}\n`;
  text += `${"=".repeat(78)}\n\n`;

  if (!rows.length) {
    text += "No documents matched the selected filters.\n";
  } else if (reportType === "folder-summary") {
    Object.entries(folderGroups)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([folderName, folderRows]) => {
        const folderExpired = folderRows.filter((row) => row.status === "expired").length;
        const folderExpiring = folderRows.filter((row) => row.status === "expiring").length;
        text += `${folderName}: ${folderRows.length} document(s), ${folderExpiring} expiring, ${folderExpired} expired\n`;
      });
  } else {
    rows.forEach((row, index) => {
      text += `${index + 1}. ${row.name}\n`;
      text += `   Folder: ${row.folder}\n`;
      text += `   Status: ${row.statusLabel}\n`;
      text += `   Expiry: ${row.expiryDate ? formatDocumentExpiryDate(row.expiryDate) : "Not set"}\n`;
      text += `   Tags: ${row.tags.length ? row.tags.join(", ") : "None"}\n`;
      if (row.details) text += `   Details: ${row.details}\n`;
      text += "\n";
    });
  }

  const csvRows = [
    ["Name", "Folder", "Status", "Expiry Date", "Reminder Days", "Tags", "Details", "Version", "Uploaded At"],
    ...rows.map((row) => [
      row.name,
      row.folder,
      row.statusLabel,
      row.expiryDate,
      row.reminderDays,
      row.tags.join(", "),
      row.details,
      row.version,
      row.uploadedAt
    ])
  ];

  return {
    generatedAt: now.toISOString(),
    reportType,
    title: titleMap[reportType] || "Compliance Report",
    rows,
    summary,
    text,
    csv: csvRows.map((row) => row.map(escapeCsvCell).join(",")).join("\n")
  };
}

function renderComplianceReport(report) {
  if (!report || !$("complianceReportPreview")) return;
  $("complianceReportIncludedCount").textContent = String(report.summary.total);
  $("complianceReportActiveCount").textContent = String(report.summary.active);
  $("complianceReportExpiringCount").textContent = String(report.summary.expiring);
  $("complianceReportExpiredCount").textContent = String(report.summary.expired);
  $("complianceReportPreview").textContent = report.text;
  $("downloadComplianceCsvButton").disabled = false;
  $("downloadComplianceTextButton").disabled = false;
  $("printComplianceReportButton").disabled = false;
}

function generateComplianceReport() {
  generatedComplianceReport = buildComplianceReport();
  renderComplianceReport(generatedComplianceReport);
  showToast("Compliance report generated");
}

function downloadComplianceCsv() {
  if (!generatedComplianceReport) return;
  downloadTextFile(
    `the-box-${cleanFileNameSegment(generatedComplianceReport.title)}.csv`,
    generatedComplianceReport.csv,
    "text/csv"
  );
}

function downloadComplianceText() {
  if (!generatedComplianceReport) return;
  downloadTextFile(
    `the-box-${cleanFileNameSegment(generatedComplianceReport.title)}.txt`,
    generatedComplianceReport.text,
    "text/plain"
  );
}

function printComplianceReport() {
  if (!generatedComplianceReport) return;
  const report = generatedComplianceReport;
  const printable = window.open("", "_blank", "noopener,noreferrer");
  if (!printable) {
    showToast("Allow pop-ups to print the report");
    return;
  }

  const rows = report.rows.map((row) => `
    <tr>
      <td>${escapeHtml(row.name)}</td>
      <td>${escapeHtml(row.folder)}</td>
      <td>${escapeHtml(row.statusLabel)}</td>
      <td>${escapeHtml(row.expiryDate ? formatDocumentExpiryDate(row.expiryDate) : "Not set")}</td>
      <td>${escapeHtml(row.tags.join(", ") || "None")}</td>
    </tr>
  `).join("");

  printable.document.write(`<!doctype html>
    <html><head><title>${escapeHtml(report.title)}</title>
    <style>
      body{font-family:Arial,sans-serif;padding:24px;color:#111}
      h1{margin-bottom:6px}
      p{color:#444}
      table{width:100%;border-collapse:collapse;margin-top:20px}
      th,td{border:1px solid #bbb;padding:8px;text-align:left;vertical-align:top}
      th{background:#eee}
      .summary{display:flex;gap:16px;flex-wrap:wrap;margin:18px 0}
      .summary span{border:1px solid #ccc;padding:8px 12px;border-radius:8px}
    </style></head><body>
      <h1>${escapeHtml(report.title)}</h1>
      <p>Generated ${escapeHtml(new Date(report.generatedAt).toLocaleString("en-PH"))}</p>
      <div class="summary">
        <span>Included: ${report.summary.total}</span>
        <span>Active: ${report.summary.active}</span>
        <span>Expiring: ${report.summary.expiring}</span>
        <span>Expired: ${report.summary.expired}</span>
      </div>
      <table>
        <thead><tr><th>Document</th><th>Folder</th><th>Status</th><th>Expiry</th><th>Tags</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">No matching documents.</td></tr>'}</tbody>
      </table>
      <script>window.addEventListener("load",()=>{window.print();});<\/script>
    </body></html>`);
  printable.document.close();
}



function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function daysFromToday(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ""))) return null;
  const today = new Date(`${getLocalDateKey()}T00:00:00`);
  const target = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target - today) / 86400000);
}

function formatReminderDate(dateKey) {
  if (!dateKey) return "No date";
  const date = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("en-PH", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function loadDismissedReminderMap() {
  const value = loadJSON(STORAGE.dismissedReminders, {});
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function saveReminderSettings() {
  reminderSettings = {
    dailySummary: Boolean(reminderSettings.dailySummary),
    browserNotifications: Boolean(reminderSettings.browserNotifications),
    taskLeadDays: Math.min(30, Math.max(0, Number(reminderSettings.taskLeadDays) || 3)),
    eventLeadDays: Math.min(30, Math.max(0, Number(reminderSettings.eventLeadDays) || 3))
  };
  localStorage.setItem(STORAGE.reminderSettings, JSON.stringify(reminderSettings));
}

function dismissReminderForToday(reminderId) {
  const today = getLocalDateKey();
  const dismissed = loadDismissedReminderMap();
  dismissed[reminderId] = today;

  Object.keys(dismissed).forEach((key) => {
    if (dismissed[key] !== today) delete dismissed[key];
  });

  localStorage.setItem(STORAGE.dismissedReminders, JSON.stringify(dismissed));
  renderReminderCenter();
  renderJournalCenter();
}

function dismissAllRemindersForToday() {
  const today = getLocalDateKey();
  const dismissed = loadDismissedReminderMap();
  getRawReminderItems().forEach((item) => {
    dismissed[item.id] = today;
  });
  localStorage.setItem(STORAGE.dismissedReminders, JSON.stringify(dismissed));
  renderReminderCenter();
  showToast("Reminders dismissed for today");
}

function getTaskReminderItems() {
  const leadDays = Number(reminderSettings.taskLeadDays) || 3;

  return tasks
    .filter((task) => !task.completed && getTaskActionDate(task))
    .map((task) => {
      const days = daysFromToday(getTaskActionDate(task));
      if (days === null || days > leadDays) return null;

      let severity = "upcoming";
      let label = `${days} days remaining`;

      if (days < 0) {
        severity = "critical";
        label = `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} overdue`;
      } else if (days === 0) {
        severity = "today";
        label = "Due today";
      } else if (days === 1) {
        severity = "upcoming";
        label = "Due tomorrow";
      }

      return {
        id: `task-${task.id}-${getTaskActionDate(task)}`,
        type: "task",
        severity,
        title: (task.status === "waiting" ? "Follow up: " : "") + (task.text || "Untitled task"),
        meta: `${label} · ${formatReminderDate(getTaskActionDate(task))}`,
        dateKey: getTaskActionDate(task),
        workspace: task.workspace || "personal",
        entityId: task.id
      };
    })
    .filter(Boolean);
}

function getEventReminderItems() {
  const leadDays = Number(reminderSettings.eventLeadDays) || 3;

  return events
    .map((eventItem) => {
      const days = daysFromToday(eventItem.date);
      if (days === null || days < 0 || days > leadDays) return null;

      let severity = "upcoming";
      let label = `In ${days} days`;

      if (days === 0) {
        severity = "today";
        label = "Today";
      } else if (days === 1) {
        label = "Tomorrow";
      }

      return {
        id: `event-${eventItem.id}-${eventItem.date}`,
        type: "event",
        severity,
        title: eventItem.title || "Untitled event",
        meta: `${label} · ${formatReminderDate(eventItem.date)}`,
        dateKey: eventItem.date,
        workspace: eventItem.workspace || "personal",
        entityId: eventItem.id
      };
    })
    .filter(Boolean);
}

function getDocumentReminderItems() {
  return documents
    .filter((documentItem) => !documentItem.deleted_at && documentItem.expiry_date)
    .map((documentItem) => {
      const days = daysFromToday(documentItem.expiry_date);
      if (days === null) return null;

      const reminderDays = Math.max(0, Number(documentItem.reminder_days) || 30);
      if (days > reminderDays) return null;

      let severity = "upcoming";
      let label = `${days} days remaining`;

      if (days < 0) {
        severity = "critical";
        label = `Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago`;
      } else if (days === 0) {
        severity = "today";
        label = "Expires today";
      } else if (days === 1) {
        label = "Expires tomorrow";
      }

      return {
        id: `document-${documentItem.id}-${documentItem.expiry_date}`,
        type: "document",
        severity,
        title: documentItem.name || "Untitled document",
        meta: `${label} · ${formatReminderDate(documentItem.expiry_date)}`,
        dateKey: documentItem.expiry_date,
        workspace: documentItem.folder || "Documents",
        entityId: documentItem.id
      };
    })
    .filter(Boolean);
}

function getRawReminderItems() {
  const severityOrder = { critical: 0, today: 1, upcoming: 2 };

  return [
    ...getTaskReminderItems(),
    ...getEventReminderItems(),
    ...getDocumentReminderItems()
  ].sort((a, b) => {
    return (severityOrder[a.severity] - severityOrder[b.severity])
      || String(a.dateKey).localeCompare(String(b.dateKey))
      || a.title.localeCompare(b.title);
  });
}

function getVisibleReminderItems() {
  const today = getLocalDateKey();
  const dismissed = loadDismissedReminderMap();
  return getRawReminderItems().filter((item) => dismissed[item.id] !== today);
}

function getReminderSummary(items = currentReminderItems) {
  return {
    attention: items.filter((item) => item.severity === "critical").length,
    today: items.filter((item) => item.severity === "today").length,
    upcoming: items.filter((item) => item.severity === "upcoming").length,
    total: items.length
  };
}

function getReminderTypeLabel(type) {
  if (type === "task") return "Task";
  if (type === "event") return "Event";
  return "Document";
}

function openReminderSource(item) {
  if (item.type === "task") openApp("tasks");
  else if (item.type === "event") openApp("calendar");
  else openApp("documents");
}

function updateReminderBadges(summary) {
  const count = summary.attention + summary.today;
  const topBadge = $("notificationBadge");
  const dockMoreBadge = $("dockMoreBadge");
  const mobileMoreBadge = $("mobileMoreBadge");

  [topBadge, dockMoreBadge, mobileMoreBadge].forEach((badge) => {
    if (!badge) return;
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.classList.toggle("hidden", count === 0);
  });
}

function updateBrowserNotificationStatus() {
  const badge = $("browserNotificationStatus");
  const toggle = $("browserReminderToggle");
  if (!badge || !toggle) return;

  if (!("Notification" in window)) {
    badge.textContent = "Not supported";
    badge.className = "reminder-permission-badge unavailable";
    toggle.disabled = true;
    toggle.checked = false;
    return;
  }

  const permission = Notification.permission;
  const labelMap = {
    granted: "Permission granted",
    denied: "Permission blocked",
    default: "Permission not requested"
  };

  badge.textContent = labelMap[permission] || permission;
  badge.className = `reminder-permission-badge ${permission}`;
  toggle.disabled = permission === "denied";
  toggle.checked = Boolean(reminderSettings.browserNotifications && permission === "granted");
}

function renderReminderCenter() {
  currentReminderItems = getVisibleReminderItems();
  const summary = getReminderSummary(currentReminderItems);
  updateReminderBadges(summary);

  if (!$("reminderList")) return;

  $("reminderAttentionCount").textContent = String(summary.attention);
  $("reminderTodayCount").textContent = String(summary.today);
  $("reminderUpcomingCount").textContent = String(summary.upcoming);
  $("reminderTotalCount").textContent = String(summary.total);

  $("dailySummaryToggle").checked = Boolean(reminderSettings.dailySummary);
  $("taskReminderLeadDays").value = String(reminderSettings.taskLeadDays);
  $("eventReminderLeadDays").value = String(reminderSettings.eventLeadDays);
  updateBrowserNotificationStatus();

  $("emptyReminders").hidden = currentReminderItems.length > 0;
  $("dismissAllRemindersButton").disabled = currentReminderItems.length === 0;

  $("reminderList").innerHTML = currentReminderItems.map((item) => `
    <article class="reminder-item ${escapeHtml(item.severity)}">
      <span class="reminder-item-icon" aria-hidden="true">${
        item.type === "task" ? "✓" : item.type === "event" ? "◫" : "▣"
      }</span>
      <div class="reminder-item-body">
        <div class="reminder-item-heading">
          <span>${escapeHtml(getReminderTypeLabel(item.type))}</span>
          <small>${escapeHtml(item.workspace)}</small>
        </div>
        <strong>${escapeHtml(item.title)}</strong>
        <p>${escapeHtml(item.meta)}</p>
      </div>
      <div class="reminder-item-actions">
        <button class="secondary-button" type="button" data-reminder-open="${escapeHtml(item.id)}">Open</button>
        <button class="reminder-dismiss-button" type="button" data-reminder-dismiss="${escapeHtml(item.id)}">Dismiss today</button>
      </div>
    </article>
  `).join("");

  $("reminderList").querySelectorAll("[data-reminder-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = currentReminderItems.find((entry) => entry.id === button.dataset.reminderOpen);
      if (item) openReminderSource(item);
    });
  });

  $("reminderList").querySelectorAll("[data-reminder-dismiss]").forEach((button) => {
    button.addEventListener("click", () => {
      dismissReminderForToday(button.dataset.reminderDismiss);
    });
  });
}

async function requestBrowserNotificationAccess() {
  if (!("Notification" in window)) {
    showToast("Browser notifications are not supported");
    return false;
  }

  if (Notification.permission === "denied") {
    showToast("Enable notifications in your browser site settings");
    return false;
  }

  const permission = Notification.permission === "granted"
    ? "granted"
    : await Notification.requestPermission();

  reminderSettings.browserNotifications = permission === "granted";
  saveReminderSettings();
  updateBrowserNotificationStatus();

  if (permission === "granted") {
    showToast("Browser reminders enabled");
    return true
  }

  showToast("Notification permission was not granted");
  return false;
}

async function showBrowserReminderNotification(items) {
  if (!reminderSettings.browserNotifications || !items.length) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const urgent = items.filter((item) => ["critical", "today"].includes(item.severity));
  if (!urgent.length) return;

  const signature = `${getLocalDateKey()}|${urgent.map((item) => item.id).join(",")}`;
  if (localStorage.getItem(STORAGE.lastBrowserReminderSignature) === signature) return;

  const summary = getReminderSummary(items);
  const bodyParts = [];
  if (summary.attention) bodyParts.push(`${summary.attention} overdue or expired`);
  if (summary.today) bodyParts.push(`${summary.today} due today`);

  const options = {
    body: bodyParts.join(" · "),
    icon: "./icons/icon-192.png",
    badge: "./icons/icon-192.png",
    tag: "the-box-reminder-summary",
    renotify: false
  };

  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification("The Box OS reminders", options);
    } else {
      new Notification("The Box OS reminders", options);
    }
    localStorage.setItem(STORAGE.lastBrowserReminderSignature, signature);
  } catch (error) {
    console.error("Browser notification failed:", error);
  }
}

function showDailyReminderSummary() {
  if (!reminderSettings.dailySummary) return;

  const today = getLocalDateKey();
  if (localStorage.getItem(STORAGE.lastDailyReminderSummary) === today) return;

  const items = getVisibleReminderItems();
  localStorage.setItem(STORAGE.lastDailyReminderSummary, today);

  if (!items.length) {
    showToast("Reminder check complete — nothing urgent today");
    return;
  }

  const summary = getReminderSummary(items);
  const parts = [];
  if (summary.attention) parts.push(`${summary.attention} overdue or expired`);
  if (summary.today) parts.push(`${summary.today} due today`);
  if (summary.upcoming) parts.push(`${summary.upcoming} upcoming`);

  showToast(`Reminder summary: ${parts.join(" · ")}`);
  showBrowserReminderNotification(items);
}

function checkReminders({ manual = false } = {}) {
  renderReminderCenter();
  const summary = getReminderSummary(currentReminderItems);

  if (manual) {
    const message = summary.total
      ? `${summary.total} reminder${summary.total === 1 ? "" : "s"} found`
      : "Nothing needs your attention";
    showToast(message);
  }

  showBrowserReminderNotification(currentReminderItems);
}

function scheduleReminderChecks() {
  clearInterval(reminderCheckTimer);
  reminderCheckTimer = setInterval(() => checkReminders(), 15 * 60 * 1000);
}

function updateReminderSettingFromControls() {
  reminderSettings.dailySummary = $("dailySummaryToggle").checked;
  reminderSettings.taskLeadDays = Number($("taskReminderLeadDays").value) || 3;
  reminderSettings.eventLeadDays = Number($("eventReminderLeadDays").value) || 3;
  saveReminderSettings();
  renderReminderCenter();
  renderJournalCenter();
  renderOurSpaceCenter();
}


const BACKUP_FORMAT = "the-box-os-backup";
const BACKUP_FORMAT_VERSION = 1;
const BACKUP_APP_VERSION = "7O.18.6-Notes-Save-Reliability";
const MAX_BACKUP_IMPORT_SIZE = 12 * 1024 * 1024;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function cleanFileNameSegment(value) {
  return String(value || "backup")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "backup";
}

function downloadTextFile(fileName, text, type = "application/json") {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function sha256Text(text) {
  if (!window.crypto?.subtle || typeof TextEncoder === "undefined") return null;
  const bytes = new TextEncoder().encode(text);
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function buildLocalBackupData() {
  return {
    tasks: tasks.map((task) => ({ ...task })),
    goals: goals.map((goal) => ({ ...goal, linkedProjects: [...goal.linkedProjects], linkedTaskIds: [...goal.linkedTaskIds], milestones: goal.milestones.map((item) => ({ ...item })) })),
    routines: routines.map((routine) => ({ ...routine, days: [...routine.days] })),
    events: events.map((event) => ({ ...event })),
    journalEntries: journalEntries.map((entry) => ({ ...entry, tags: [...entry.tags] })),
    ourSpacePlans: ourSpacePlans.map((plan) => ({
      ...plan,
      checklist: plan.checklist.map((item) => ({ ...item })),
      links: plan.links.map((item) => ({ ...item })),
      attachments: plan.attachments.map((item) => ({ ...item }))
    })),
    financeEntries: financeEntries.map((entry) => ({ ...entry })),
    notes: serializeNotesPayload(),
    customTemplates: customTemplates.map((template) => ({ ...template })),
    preferences: {
      theme: localStorage.getItem(STORAGE.theme) || "dark",
      backgroundMode: normalizeBackgroundMode(localStorage.getItem(STORAGE.backgroundMode) || "live"),
      clockFormat: localStorage.getItem(STORAGE.clockFormat) === "24" ? "24" : "12",
      clockShowSeconds: localStorage.getItem(STORAGE.clockShowSeconds) !== "0",
      clockShowDate: localStorage.getItem(STORAGE.clockShowDate) !== "0",
      timerMinutes: Number(localStorage.getItem(STORAGE.timerMinutes) || 25),
      focusTotal: Number(localStorage.getItem(STORAGE.focusTotal) || 0),
      windowLayouts: readWindowLayouts(),
      documentView: localStorage.getItem(STORAGE.documentView) || "grid",
      reminderSettings: { ...reminderSettings }
    }
  };
}

async function createBackupPackage({ includeCloudInventory = true } = {}) {
  let cloudInventory = null;
  let cloudInventoryError = null;

  if (includeCloudInventory && window.BoxCloud?.isReady()) {
    const result = await window.BoxCloud.createBackupSnapshot();
    if (result.error) {
      cloudInventoryError = result.error.message || "Cloud inventory could not be loaded.";
    } else {
      cloudInventory = result.data;
    }
  }

  const packageWithoutIntegrity = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: BACKUP_APP_VERSION,
    createdAt: new Date().toISOString(),
    source: {
      host: window.location.host || "local",
      cloudConnected: Boolean(window.BoxCloud?.isReady()),
      cloudInventoryRequested: Boolean(includeCloudInventory),
      cloudInventoryIncluded: Boolean(cloudInventory),
      cloudInventoryError
    },
    data: {
      ...buildLocalBackupData(),
      documentInventory: cloudInventory
    }
  };

  const payloadText = JSON.stringify(packageWithoutIntegrity);
  const checksum = await sha256Text(payloadText);

  return {
    ...packageWithoutIntegrity,
    integrity: checksum
      ? { algorithm: "SHA-256", value: checksum }
      : null
  };
}

function formatBackupTime(value) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function setBackupStatus(message, state = "neutral") {
  const notice = $("backupStatusNotice");
  if (!notice) return;
  notice.textContent = message;
  notice.className = `backup-status-notice ${state}`;
}

function updateBackupCloudControls() {
  const connected = Boolean(window.BoxCloud?.isReady());
  const includeCloud = $("backupIncludeCloudInventory");
  const restoreCloud = $("restoreBackupCloudSync");
  const badge = $("backupCloudBadge");

  if (includeCloud) {
    includeCloud.disabled = !connected;
    if (!connected) includeCloud.checked = false;
  }
  if (restoreCloud) {
    restoreCloud.disabled = !connected;
    if (!connected) restoreCloud.checked = false;
  }

  if ($("backupCloudInventoryHint")) {
    $("backupCloudInventoryHint").textContent = connected
      ? "Includes folders, metadata, links, expiry data, and version records."
      : "Sign in to include folders, metadata, and version records.";
  }
  if ($("restoreCloudSyncHint")) {
    $("restoreCloudSyncHint").textContent = connected
      ? "Restored tasks, events, finance entries, and notes will be synced."
      : "Sign in to enable cloud sync after restore.";
  }
  if (badge) {
    badge.textContent = connected ? "Cloud connected" : "Local backup";
    badge.className = `backup-cloud-badge ${connected ? "connected" : "local"}`;
  }
}

function renderBackupCenter() {
  if (!$("backupTaskCount")) return;

  $("backupTaskCount").textContent = String(tasks.length);
  $("backupGoalCount").textContent = String(goals.length);
  $("backupRoutineCount").textContent = String(routines.length);
  $("backupEventCount").textContent = String(events.length);
  $("backupJournalCount").textContent = String(journalEntries.length);
  $("backupOurSpaceCount").textContent = String(ourSpacePlans.length);
  $("backupDocumentCount").textContent = String(documents.filter((item) => !item.deleted_at).length);
  $("backupLastExport").textContent = formatBackupTime(localStorage.getItem(STORAGE.lastBackupAt));

  const safetyText = localStorage.getItem(STORAGE.safetyBackup);
  $("downloadSafetyBackupButton").disabled = !safetyText;
  updateBackupCloudControls();
}

async function downloadWorkspaceBackup() {
  if (backupBusy) return;
  backupBusy = true;
  const button = $("downloadBackupButton");
  button.disabled = true;
  button.textContent = "Preparing…";
  setBackupStatus("Preparing your workspace backup…", "working");

  try {
    const backup = await createBackupPackage({
      includeCloudInventory: $("backupIncludeCloudInventory").checked
    });
    const formatted = JSON.stringify(backup, null, 2);
    const date = new Date();
    const stamp = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
      String(date.getHours()).padStart(2, "0") + String(date.getMinutes()).padStart(2, "0")
    ].join("-");

    downloadTextFile(`the-box-backup-${cleanFileNameSegment(stamp)}.json`, formatted);
    localStorage.setItem(STORAGE.lastBackupAt, backup.createdAt);
    renderBackupCenter();

    const cloudNote = backup.data.documentInventory
      ? ` Cloud inventory: ${backup.data.documentInventory.documents.length} document records.`
      : backup.source.cloudInventoryError
        ? ` Local data exported; cloud inventory was unavailable: ${backup.source.cloudInventoryError}`
        : " Local workspace data exported.";

    setBackupStatus(`Backup downloaded successfully.${cloudNote}`, "success");
    showToast("Backup downloaded");
  } catch (error) {
    console.error(error);
    setBackupStatus(error.message || "Backup could not be created.", "error");
  } finally {
    backupBusy = false;
    button.disabled = false;
    button.textContent = "Download backup";
  }
}

function validateBackupShape(backup) {
  if (!backup || typeof backup !== "object") {
    throw new Error("This file does not contain a valid backup object.");
  }
  if (backup.format !== BACKUP_FORMAT) {
    throw new Error("This is not a The Box OS backup file.");
  }
  if (Number(backup.formatVersion) !== BACKUP_FORMAT_VERSION) {
    throw new Error(`Backup format ${backup.formatVersion} is not supported by this app version.`);
  }
  if (!backup.data || typeof backup.data !== "object") {
    throw new Error("The backup data section is missing.");
  }

  const arrayFields = ["tasks", "events", "financeEntries"];
  arrayFields.forEach((field) => {
    if (!Array.isArray(backup.data[field])) {
      throw new Error(`The backup is missing a valid ${field} list.`);
    }
  });
  if (typeof backup.data.notes !== "string") {
    throw new Error("The backup notes field is invalid.");
  }
  return backup;
}

async function verifyBackupIntegrity(backup) {
  if (!backup.integrity?.value) return { verified: false, reason: "No checksum" };
  if (backup.integrity.algorithm !== "SHA-256") {
    return { verified: false, reason: "Unsupported checksum" };
  }

  const { integrity, ...payload } = backup;
  const calculated = await sha256Text(JSON.stringify(payload));
  if (!calculated) return { verified: false, reason: "Checksum unavailable" };
  if (calculated !== integrity.value) {
    throw new Error("Backup integrity check failed. The file may be incomplete or modified.");
  }
  return { verified: true, reason: "Checksum verified" };
}

function renderBackupImportPreview(backup, integrityResult) {
  const preview = $("backupImportPreview");
  const inventory = backup.data.documentInventory;
  const created = formatBackupTime(backup.createdAt);
  const integrityLabel = integrityResult.verified ? "Verified" : integrityResult.reason;

  preview.className = "backup-import-preview ready";
  preview.innerHTML = `
    <strong>Backup ready</strong>
    <span>${created} · App ${escapeHtml(backup.appVersion || "Unknown")}</span>
    <div class="backup-preview-counts">
      <small>${backup.data.tasks.length} tasks</small>
      <small>${backup.data.goals?.length || 0} goals</small>
      <small>${backup.data.routines?.length || 0} routines</small>
      <small>${backup.data.events.length} events</small>
      <small>${backup.data.journalEntries?.length || 0} journal entries</small>
      <small>${backup.data.ourSpacePlans?.length || 0} Our Space plans</small>
      <small>${backup.data.financeEntries.length} finance entries</small>
      <small>${inventory?.documents?.length || 0} document records</small>
      <small>${backup.data.customTemplates?.length || 0} custom templates</small>
    </div>
    <em>${escapeHtml(integrityLabel)}</em>
  `;
}

async function loadBackupImportFile(file) {
  pendingBackupImport = null;
  $("restoreBackupButton").disabled = true;

  if (!(file instanceof File)) return;
  if (file.size > MAX_BACKUP_IMPORT_SIZE) {
    setBackupStatus("The selected backup is larger than 12 MB.", "error");
    return;
  }

  setBackupStatus("Reading and validating the backup…", "working");
  try {
    const parsed = validateBackupShape(JSON.parse(await file.text()));
    const integrityResult = await verifyBackupIntegrity(parsed);
    const hasGoals = Array.isArray(parsed.data.goals);
    const hasRoutines = Array.isArray(parsed.data.routines);
    $("restoreBackupGoals").disabled = !hasGoals;
    $("restoreBackupGoals").checked = hasGoals;
    $("restoreBackupRoutines").disabled = !hasRoutines;
    $("restoreBackupRoutines").checked = hasRoutines;
    pendingBackupImport = parsed;
    renderBackupImportPreview(parsed, integrityResult);
    $("restoreBackupButton").disabled = false;
    setBackupStatus("Backup validated. Choose what to restore.", "success");
  } catch (error) {
    console.error(error);
    $("backupImportPreview").className = "backup-import-preview error";
    $("backupImportPreview").innerHTML = `<strong>Backup not accepted</strong><span>${escapeHtml(error.message)}</span>`;
    setBackupStatus(error.message || "The backup could not be read.", "error");
  }
}

function normalizeBackupEvents(value) {
  return value.map((event, index) => ({
    id: event.id || Date.now() + index + Math.random(),
    title: String(event.title || "Untitled event").slice(0, 300),
    date: /^\d{4}-\d{2}-\d{2}$/.test(event.date || "")
      ? event.date
      : new Date().toISOString().slice(0, 10),
    workspace: event.workspace || "personal"
  }));
}

function normalizeBackupFinance(value) {
  return value.map((entry, index) => ({
    id: entry.id || Date.now() + index + Math.random(),
    description: String(entry.description || "Untitled entry").slice(0, 300),
    amount: Number(entry.amount) || 0,
    type: entry.type === "income" ? "income" : "expense",
    workspace: entry.workspace || "personal",
    createdAt: entry.createdAt || new Date().toISOString()
  }));
}

function restoreBackupPreferences(preferences = {}) {
  const theme = preferences.theme === "light" ? "light" : "dark";
  localStorage.setItem(STORAGE.theme, theme);

  const backgroundMode = normalizeBackgroundMode(preferences.backgroundMode || "live");
  localStorage.setItem(STORAGE.backgroundMode, backgroundMode);

  deskClockFormat = preferences.clockFormat === "24" ? "24" : "12";
  deskClockShowSeconds = preferences.clockShowSeconds !== false;
  deskClockShowDate = preferences.clockShowDate !== false;
  localStorage.setItem(STORAGE.clockFormat, deskClockFormat);
  localStorage.setItem(STORAGE.clockShowSeconds, deskClockShowSeconds ? "1" : "0");
  localStorage.setItem(STORAGE.clockShowDate, deskClockShowDate ? "1" : "0");

  const minutes = Math.min(180, Math.max(1, Number(preferences.timerMinutes) || 25));
  localStorage.setItem(STORAGE.timerMinutes, String(minutes));
  selectedTimerMinutes = minutes;
  timerSeconds = minutes * 60;

  const focusTotal = Math.max(0, Number(preferences.focusTotal) || 0);
  localStorage.setItem(STORAGE.focusTotal, String(focusTotal));

  if (preferences.windowLayouts && typeof preferences.windowLayouts === "object" && !Array.isArray(preferences.windowLayouts)) {
    localStorage.setItem(STORAGE.windowLayouts, JSON.stringify(preferences.windowLayouts));
  }

  const view = preferences.documentView === "list" ? "list" : "grid";
  localStorage.setItem(STORAGE.documentView, view);
  documentViewMode = view;

  reminderSettings = {
    ...DEFAULT_REMINDER_SETTINGS,
    ...(preferences.reminderSettings || {})
  };
  saveReminderSettings();

  document.body.classList.toggle("light-theme", theme === "light");
  $("themeButton").textContent = theme === "light" ? "☀" : "☾";
  applyBackgroundMode(backgroundMode);
  updateDeskClockControls();
  updateDeskClock();
  updateTimerDisplay();
}

async function restoreSelectedBackup() {
  if (!pendingBackupImport || backupBusy) return;

  const selected = {
    tasks: $("restoreBackupTasks").checked,
    goals: $("restoreBackupGoals").checked,
    routines: $("restoreBackupRoutines").checked,
    events: $("restoreBackupEvents").checked,
    journal: $("restoreBackupJournal").checked,
    ourSpace: $("restoreBackupOurSpace").checked,
    finance: $("restoreBackupFinance").checked,
    notes: $("restoreBackupNotes").checked,
    preferences: $("restoreBackupPreferences").checked,
    templates: $("restoreBackupTemplates").checked
  };

  if (!Object.values(selected).some(Boolean)) {
    setBackupStatus("Select at least one data category to restore.", "error");
    return;
  }

  const shouldSync = $("restoreBackupCloudSync").checked && window.BoxCloud?.isReady();
  const warning = shouldSync
    ? "This will replace the selected local data and then sync the restored workspace to Supabase. Continue?"
    : "This will replace the selected local data on this device. Continue?";
  if (!window.confirm(warning)) return;

  backupBusy = true;
  const button = $("restoreBackupButton");
  button.disabled = true;
  button.textContent = "Restoring…";
  setBackupStatus("Creating a safety copy of the current workspace…", "working");

  try {
    const safetyBackup = await createBackupPackage({ includeCloudInventory: false });
    localStorage.setItem(STORAGE.safetyBackup, JSON.stringify(safetyBackup, null, 2));

    const data = pendingBackupImport.data;
    if (selected.tasks) {
      tasks = data.tasks.map(normalizeTask);
    }
    if (selected.goals) {
      goals = normalizeGoals(data.goals || []);
      selectedGoalId = null;
      goalDraftMilestones = [];
      goalDraftLinkedProjects = [];
      goalDraftLinkedTaskIds = [];
    }
    if (selected.routines) {
      routines = normalizeRoutines(data.routines || []);
      selectedRoutineId = null;
    }
    if (selected.tasks || selected.goals || selected.routines) {
      writeTaskGoalLocalRecords();
    }
    if (selected.events) {
      events = normalizeBackupEvents(data.events);
      localStorage.setItem(STORAGE.events, JSON.stringify(events));
    }
    if (selected.journal) {
      journalEntries = normalizeJournalEntries(data.journalEntries || []);
      persistJournalEntries({ pendingCloudSync: shouldSync });
      selectedJournalEntryId = null;
      journalEditorInitialized = false;
      localStorage.removeItem(STORAGE.journalDraft);
    }
    if (selected.ourSpace) {
      ourSpacePlans = normalizeOurSpacePlans(data.ourSpacePlans || []);
      persistOurSpacePlans({ pendingCloudSync: shouldSync });
      selectedOurSpacePlanId = null;
      resetOurSpaceEditor();
    }
    if (selected.finance) {
      financeEntries = normalizeBackupFinance(data.financeEntries);
      localStorage.setItem(STORAGE.finance, JSON.stringify(financeEntries));
    }
    if (selected.notes) {
      const notesPayload = String(data.notes || "").slice(0, 4000000);
      localStorage.setItem(STORAGE.notes, notesPayload);
      initializeNoteItems(notesPayload);
      renderNotesCenter();
    }
    if (selected.preferences) {
      restoreBackupPreferences(data.preferences || {});
    }
    if (selected.templates) {
      customTemplates = normalizeCustomTemplates(data.customTemplates || []);
      persistCustomTemplates();
      selectedTemplateId = BUILT_IN_TEMPLATES[0]?.id || customTemplates[0]?.id || "";
    }

    renderAll();

    if (shouldSync) {
      setBackupStatus("Local restore complete. Syncing restored data to cloud…", "working");
      if (selected.templates && window.BoxCloud?.replaceCustomTemplates) {
        const templateSyncResult = await window.BoxCloud.replaceCustomTemplates(customTemplates);
        if (templateSyncResult.error) throw templateSyncResult.error;
      }
      if (selected.ourSpace && window.BoxCloud?.replaceOurSpacePlans) {
        const ourSpaceSyncResult = await window.BoxCloud.replaceOurSpacePlans(ourSpacePlans);
        if (ourSpaceSyncResult.error) throw ourSpaceSyncResult.error;
      }
      const syncResult = await window.BoxCloud.syncNow();
      if (syncResult.error) throw syncResult.error;
    }

    renderBackupCenter();
    setBackupStatus(
      shouldSync
        ? "Restore complete and synced. A safety backup of the previous local data is available."
        : "Restore complete. A safety backup of the previous local data is available.",
      "success"
    );
    showToast("Backup restored");
  } catch (error) {
    console.error(error);
    setBackupStatus(error.message || "Restore failed.", "error");
  } finally {
    backupBusy = false;
    button.disabled = !pendingBackupImport;
    button.textContent = "Restore selected data";
  }
}

function downloadSafetyBackup() {
  const safetyText = localStorage.getItem(STORAGE.safetyBackup);
  if (!safetyText) {
    setBackupStatus("No safety backup is available yet.", "error");
    return;
  }
  downloadTextFile(`the-box-safety-backup-${Date.now()}.json`, safetyText);
  setBackupStatus("Safety backup downloaded.", "success");
}

function resetSavedWindowLayouts() {
  if (!window.confirm("Reset all saved window sizes and positions? Your data will not be deleted.")) return;
  localStorage.removeItem(STORAGE.windowLayouts);
  setBackupStatus("Window layouts reset. Reloading the app…", "success");
  setTimeout(() => window.location.reload(), 500);
}

async function refreshAppFiles() {
  const button = $("refreshAppFilesButton");
  button.disabled = true;
  button.textContent = "Checking…";
  setBackupStatus("Checking the service worker for updated app files…", "working");

  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.update()));
    }
    setBackupStatus("Update check complete. Reloading the app…", "success");
    setTimeout(() => window.location.reload(), 700);
  } catch (error) {
    console.error(error);
    setBackupStatus(error.message || "The app update check failed.", "error");
    button.disabled = false;
    button.textContent = "Check for app update";
  }
}








function getAgendaDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function getAgendaItems() {
  const items = [];

  tasks
    .filter((task) => !task.completed && task.dueDate)
    .forEach((task) => {
      items.push({
        kind: "task",
        id: String(task.id),
        date: task.dueDate,
        icon: task.priority === "urgent" ? "!" : "✓",
        title: task.text || "Untitled task",
        meta: [
          task.workspace || "personal",
          task.project ? `◆ ${task.project}` : "",
          task.priority || "normal"
        ].filter(Boolean).join(" · "),
        workspace: task.workspace || "personal",
        searchText: `${task.text || ""} ${task.details || ""} ${task.project || ""} ${(task.tags || []).join(" ")}`
      });
    });

  events
    .filter((eventItem) => eventItem.date)
    .forEach((eventItem) => {
      items.push({
        kind: "event",
        id: String(eventItem.id),
        date: eventItem.date,
        icon: "◫",
        title: eventItem.title || "Untitled event",
        meta: eventItem.workspace || "personal",
        workspace: eventItem.workspace || "personal",
        searchText: `${eventItem.title || ""} ${eventItem.workspace || ""}`
      });
    });

  routines
    .filter((routine) => routine.state === "active")
    .forEach((routine) => {
      const nextDate = getNextRoutineDate(routine, { afterToday: true, maxDays: 120 });
      if (!nextDate) return;
      items.push({
        kind: "routine",
        id: String(routine.id),
        date: nextDate,
        icon: "↻",
        title: routine.title || "Untitled routine",
        meta: [
          routine.workspace || "personal",
          getRoutineScheduleLabel(routine),
          routine.preferredTime ? `Preferred ${routine.preferredTime}` : ""
        ].filter(Boolean).join(" · "),
        workspace: routine.workspace || "personal",
        searchText: `${routine.title || ""} ${routine.details || ""} ${routine.project || ""} ${getRoutineScheduleLabel(routine)}`
      });
    });


  ourSpacePlans
    .filter((plan) => plan.status !== "done" && plan.target_date)
    .forEach((plan) => {
      items.push({
        kind: "ourspace",
        id: String(plan.id),
        date: plan.target_date,
        icon: getOurSpaceCategoryIcon(plan.category),
        title: plan.title || "Untitled plan",
        meta: [
          plan.category || "Other",
          plan.place || "",
          getOurSpaceStatusLabel(plan.status)
        ].filter(Boolean).join(" · "),
        workspace: "",
        searchText: `${plan.title || ""} ${plan.notes || ""} ${plan.place || ""} ${plan.category || ""}`
      });
    });

  documents
    .filter((documentItem) => !documentItem.deleted_at && documentItem.expiry_date)
    .forEach((documentItem) => {
      const compliance = getDocumentCompliance(documentItem);
      items.push({
        kind: "document",
        id: String(documentItem.id),
        date: documentItem.expiry_date,
        icon: compliance.key === "expired" ? "!" : "⌛",
        title: documentItem.name || "Untitled file",
        meta: [
          documentItem.folder || "Documents",
          compliance.label
        ].filter(Boolean).join(" · "),
        workspace: "",
        searchText: `${documentItem.name || ""} ${documentItem.folder || ""} ${documentItem.details || ""} ${(getDocumentTags(documentItem) || []).join(" ")}`,
        complianceKey: compliance.key
      });
    });

  return items.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const rank = { task: 0, routine: 1, goal: 2, event: 3, ourspace: 4, document: 5 };
    return (rank[a.kind] ?? 9) - (rank[b.kind] ?? 9);
  });
}

function getFilteredAgendaItems() {
  const today = getLocalDateKey();
  const end = new Date(`${today}T00:00:00`);
  end.setDate(end.getDate() + Number(agendaRangeDays || 14));
  const endKey = getAgendaDateKey(end);
  const query = agendaSearchTerm.toLocaleLowerCase();

  return getAgendaItems().filter((item) => {
    const withinDateRange =
      item.date < today ||
      (item.date >= today && item.date <= endKey);
    if (!withinDateRange) return false;

    if (agendaTypeFilter !== "all" && item.kind !== agendaTypeFilter) return false;

    if (agendaWorkspaceFilter !== "all") {
      if (!["task", "event", "goal", "routine"].includes(item.kind)) return false;
      if (item.workspace !== agendaWorkspaceFilter) return false;
    }

    if (query) {
      const haystack = `${item.title} ${item.meta || ""} ${item.searchText || ""}`
        .toLocaleLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

function getAgendaGroupKey(item) {
  const today = getLocalDateKey();
  if (item.date < today) return "overdue";
  return item.date;
}

function getAgendaGroupLabel(groupKey) {
  if (groupKey === "overdue") return "Overdue";

  const today = getLocalDateKey();
  if (groupKey === today) return "Today";

  const tomorrow = new Date(`${today}T00:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = getAgendaDateKey(tomorrow);
  if (groupKey === tomorrowKey) return "Tomorrow";

  const date = new Date(`${groupKey}T00:00:00`);
  return date.toLocaleDateString("en-PH", {
    weekday: "long",
    month: "short",
    day: "numeric"
  });
}

function getAgendaKindLabel(kind) {
  return {
    task: "Task",
    event: "Event",
    ourspace: "Our Space",
    document: "Vault"
  }[kind] || "Item";
}

function getAgendaDateMeta(item) {
  const today = getLocalDateKey();
  if (item.date < today) {
    if (item.kind === "document") {
      return getDocumentCompliance(
        documents.find((documentItem) => String(documentItem.id) === String(item.id)) || {}
      ).label;
    }
    return getDueDateInfo(
      tasks.find((task) => String(task.id) === String(item.id)) || { dueDate: item.date }
    )?.label || formatTaskDate(item.date);
  }

  if (item.date === today) return "Today";
  return formatTaskDate(item.date);
}

function openAgendaItem(kind, id) {
  if (kind === "task") {
    const task = tasks.find((item) => String(item.id) === String(id));
    if (!task) return;
    openApp("tasks");
    openTaskModal(task, "tasks", task.id);
    return;
  }

  if (kind === "routine") {
    openApp("routines");
    selectRoutine(id);
    return;
  }

  if (kind === "goal") {
    openApp("goals");
    selectGoal(id);
    return;
  }

  if (kind === "event") {
    const eventItem = events.find((item) => String(item.id) === String(id));
    if (!eventItem) return;
    const date = new Date(`${eventItem.date}T00:00:00`);
    shownMonth = date.getMonth();
    shownYear = date.getFullYear();
    openApp("calendar");
    renderCalendar();
    renderEvents();
    return;
  }

  if (kind === "ourspace") {
    openApp("ourspace");
    selectOurSpacePlan(id);
    return;
  }

  if (kind === "document") {
    const documentItem = documents.find((item) => String(item.id) === String(id));
    openApp("documents");
    if (documentItem) openDocumentPreview(documentItem);
  }
}

function renderAgenda() {
  if (!$("agendaTimeline")) return;

  const all = getAgendaItems();
  const visible = getFilteredAgendaItems();
  const today = getLocalDateKey();

  const sevenDaysOut = new Date(`${today}T00:00:00`);
  sevenDaysOut.setDate(sevenDaysOut.getDate() + 7);
  const sevenDaysOutKey = getAgendaDateKey(sevenDaysOut);

  $("agendaOverdueCount").textContent = String(
    all.filter((item) => item.date < today).length
  );
  $("agendaTodayCount").textContent = String(
    all.filter((item) => item.date === today).length
  );
  $("agendaNextWeekCount").textContent = String(
    all.filter((item) => item.date > today && item.date <= sevenDaysOutKey).length
  );
  $("agendaComplianceCount").textContent = String(
    all.filter((item) =>
      item.kind === "document" &&
      ["expired", "expiring"].includes(item.complianceKey)
    ).length
  );

  $("agendaSearchInput").value = agendaSearchTerm;
  $("agendaTypeFilter").value = agendaTypeFilter;
  $("agendaWorkspaceFilter").value = agendaWorkspaceFilter;
  $("agendaRangeFilter").value = String(agendaRangeDays);

  const rangeText = `Overdue + next ${agendaRangeDays} days`;
  $("agendaRangeLabel").textContent = rangeText;
  $("agendaHeading").textContent = rangeText;
  $("agendaEyebrow").textContent =
    agendaTypeFilter === "all"
      ? "TIMELINE"
      : `${getAgendaKindLabel(agendaTypeFilter).toUpperCase()} AGENDA`;
  $("agendaResultCount").textContent =
    `${visible.length} item${visible.length === 1 ? "" : "s"}`;
  $("agendaEmptyState").hidden = visible.length > 0;

  const grouped = new Map();
  visible.forEach((item) => {
    const key = getAgendaGroupKey(item);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  });

  const orderedKeys = Array.from(grouped.keys()).sort((a, b) => {
    if (a === "overdue") return -1;
    if (b === "overdue") return 1;
    return a.localeCompare(b);
  });

  $("agendaTimeline").innerHTML = orderedKeys.map((key) => {
    const items = grouped.get(key);
    return `
      <section class="agenda-day-group ${key === "overdue" ? "overdue" : ""}"
        data-agenda-group="${escapeHtml(key)}">
        <header class="agenda-day-heading">
          <div>
            <small>${key === "overdue" ? "NEEDS ATTENTION" : escapeHtml(formatTaskDate(key))}</small>
            <strong>${escapeHtml(getAgendaGroupLabel(key))}</strong>
          </div>
          <span>${items.length} item${items.length === 1 ? "" : "s"}</span>
        </header>

        <div class="agenda-day-list">
          ${items.map((item) => `
            <button class="agenda-item ${escapeHtml(item.kind)} ${item.complianceKey ? escapeHtml(item.complianceKey) : ""}"
              type="button"
              data-agenda-kind="${escapeHtml(item.kind)}"
              data-agenda-id="${escapeHtml(item.id)}">
              <span class="agenda-item-icon">${escapeHtml(item.icon)}</span>
              <span class="agenda-item-copy">
                <small>${escapeHtml(getAgendaKindLabel(item.kind))}</small>
                <strong>${escapeHtml(item.title)}</strong>
                <p>${escapeHtml(item.meta || "Open item")}</p>
              </span>
              <span class="agenda-item-date">${escapeHtml(getAgendaDateMeta(item))}</span>
            </button>
          `).join("")}
        </div>
      </section>
    `;
  }).join("");

  $("agendaTimeline").querySelectorAll("[data-agenda-kind]").forEach((button) => {
    button.addEventListener("click", () =>
      openAgendaItem(button.dataset.agendaKind, button.dataset.agendaId)
    );
  });
}

function isTimestampToday(value) {
  const timestamp = getActivityTimestamp(value);
  if (!timestamp) return false;
  const date = new Date(timestamp);
  return getWeeklyReviewDateKey(date) === getLocalDateKey();
}

function getTodayPriorityTasks() {
  const today = getLocalDateKey();
  const rank = { urgent: 0, important: 1, normal: 2 };

  return tasks
    .filter((task) => isTaskActionable(task, today))
    .sort((a, b) => {
      const aOverdue = getTaskActionDate(a) && getTaskActionDate(a) < today ? 0 : 1;
      const bOverdue = getTaskActionDate(b) && getTaskActionDate(b) < today ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;

      const aToday = getTaskActionDate(a) === today ? 0 : 1;
      const bToday = getTaskActionDate(b) === today ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;

      const priorityDiff = (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3);
      if (priorityDiff) return priorityDiff;

      if (getTaskActionDate(a) && getTaskActionDate(b)) return getTaskActionDate(a).localeCompare(getTaskActionDate(b));
      if (getTaskActionDate(a)) return -1;
      if (getTaskActionDate(b)) return 1;

      return String(b.updatedAt || b.createdAt || "")
        .localeCompare(String(a.updatedAt || a.createdAt || ""));
    })
    .slice(0, 5);
}

function getTodayScheduleItems() {
  const today = getLocalDateKey();

  const eventItems = events
    .filter((eventItem) => eventItem.date === today)
    .map((eventItem) => ({
      kind: "event",
      id: String(eventItem.id),
      title: eventItem.title || "Untitled event",
      meta: eventItem.workspace || "personal",
      icon: "◫"
    }));

  const taskItems = tasks
    .filter((task) => !task.completed && task.dueDate === today)
    .map((task) => ({
      kind: "task",
      id: String(task.id),
      title: task.text || "Untitled task",
      meta: [
        task.workspace || "personal",
        task.project ? `◆ ${task.project}` : "",
        task.priority || "normal"
      ].filter(Boolean).join(" · "),
      icon: "✓"
    }));

  const planItems = ourSpacePlans
    .filter((plan) => plan.status !== "done" && plan.target_date === today)
    .map((plan) => ({
      kind: "ourspace",
      id: String(plan.id),
      title: plan.title || "Untitled plan",
      meta: [
        plan.category || "Other",
        plan.place || ""
      ].filter(Boolean).join(" · "),
      icon: getOurSpaceCategoryIcon(plan.category)
    }));

  return [...eventItems, ...taskItems, ...planItems];
}

function getTodayNextItems() {
  const today = new Date(`${getLocalDateKey()}T00:00:00`);
  const end = new Date(today);
  end.setDate(end.getDate() + 4);
  const todayKey = getLocalDateKey();

  const taskItems = tasks
    .filter((task) => {
      if (task.completed || !task.dueDate || task.dueDate <= todayKey) return false;
      const date = new Date(`${task.dueDate}T00:00:00`);
      return date <= end;
    })
    .map((task) => ({
      kind: "task",
      id: String(task.id),
      date: task.dueDate,
      title: task.text || "Untitled task",
      meta: task.workspace || "personal"
    }));

  const eventItems = events
    .filter((eventItem) => {
      if (!eventItem.date || eventItem.date <= todayKey) return false;
      const date = new Date(`${eventItem.date}T00:00:00`);
      return date <= end;
    })
    .map((eventItem) => ({
      kind: "event",
      id: String(eventItem.id),
      date: eventItem.date,
      title: eventItem.title || "Untitled event",
      meta: eventItem.workspace || "personal"
    }));

  return [...taskItems, ...eventItems]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 7);
}

function openTodayItem(kind, id) {
  if (kind === "task") {
    const task = tasks.find((item) => String(item.id) === String(id));
    if (!task) return;
    openApp("tasks");
    openTaskModal(task, "tasks", task.id);
    return;
  }

  if (kind === "event") {
    const eventItem = events.find((item) => String(item.id) === String(id));
    if (!eventItem) return;
    const date = new Date(`${eventItem.date}T00:00:00`);
    shownMonth = date.getMonth();
    shownYear = date.getFullYear();
    openApp("calendar");
    renderCalendar();
    renderEvents();
    return;
  }

  if (kind === "ourspace") {
    openApp("ourspace");
    selectOurSpacePlan(id);
  }
}

function renderTodayPlanner() {
  if (!$("todayPriorityList")) return;

  const now = new Date();
  const today = getLocalDateKey();

  $("todayPlannerGreeting").textContent = getDashboardGreeting();
  $("todayPlannerDate").textContent = now.toLocaleDateString("en-PH", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });

  const openTasks = tasks.filter((task) => isTaskActionable(task, today));
  const overdue = openTasks.filter((task) => getTaskActionDate(task) && getTaskActionDate(task) < today);
  const dueToday = openTasks.filter((task) => getTaskActionDate(task) === today);
  const urgent = openTasks.filter((task) => task.priority === "urgent");
  const todayEvents = events.filter((eventItem) => eventItem.date === today);

  const todayFinance = financeEntries.filter((entry) => isTimestampToday(entry.createdAt));
  const todayIncome = todayFinance
    .filter((entry) => entry.type === "income")
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const todayExpenses = todayFinance
    .filter((entry) => entry.type === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);

  $("todayOverdueCount").textContent = String(overdue.length);
  $("todayDueCount").textContent = String(dueToday.length);
  $("todayEventCount").textContent = String(todayEvents.length);
  $("todayUrgentCount").textContent = String(urgent.length);
  $("todayFinanceNet").textContent = formatMoney(todayIncome - todayExpenses);

  const priorities = getTodayPriorityTasks();
  $("todayPriorityEmpty").hidden = priorities.length > 0;
  $("todayPriorityList").innerHTML = priorities.map((task) => `
    <button class="today-list-item task ${escapeHtml(task.priority || "normal")}" type="button"
      data-today-kind="task" data-today-id="${escapeHtml(String(task.id))}">
      <span class="today-item-icon">${task.priority === "urgent" ? "!" : "✓"}</span>
      <span class="today-item-copy">
        <strong>${escapeHtml(task.text || "Untitled task")}</strong>
        <small>
          ${escapeHtml(task.workspace || "personal")}
          ${task.project ? ` · ◆ ${escapeHtml(task.project)}` : ""}
        </small>
      </span>
      <span class="today-item-meta">${escapeHtml(getDashboardTaskDueLabel(task) || getTaskStatusLabel(task.status))}</span>
    </button>
  `).join("");

  const schedule = getTodayScheduleItems();
  $("todayScheduleEmpty").hidden = schedule.length > 0;
  $("todayScheduleList").innerHTML = schedule.map((item) => `
    <button class="today-list-item schedule ${escapeHtml(item.kind)}" type="button"
      data-today-kind="${escapeHtml(item.kind)}" data-today-id="${escapeHtml(item.id)}">
      <span class="today-item-icon">${escapeHtml(item.icon)}</span>
      <span class="today-item-copy">
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.meta || "")}</small>
      </span>
      <span class="today-item-meta">Today</span>
    </button>
  `).join("");

  const overdueVisible = [...overdue]
    .sort((a, b) => {
      if (getTaskActionDate(a) !== getTaskActionDate(b)) return String(getTaskActionDate(a)).localeCompare(String(getTaskActionDate(b)));
      return a.priority === "urgent" ? -1 : 1;
    })
    .slice(0, 6);

  $("todayOverdueEmpty").hidden = overdueVisible.length > 0;
  $("todayOverdueList").innerHTML = overdueVisible.map((task) => `
    <button class="today-list-item overdue" type="button"
      data-today-kind="task" data-today-id="${escapeHtml(String(task.id))}">
      <span class="today-item-icon">!</span>
      <span class="today-item-copy">
        <strong>${escapeHtml(task.text || "Untitled task")}</strong>
        <small>${escapeHtml(task.workspace || "personal")}${task.project ? ` · ◆ ${escapeHtml(task.project)}` : ""}</small>
      </span>
      <span class="today-item-meta">${escapeHtml(getDueDateInfo(task)?.label || "Overdue")}</span>
    </button>
  `).join("");

  document.querySelectorAll("#todayPriorityList [data-today-kind], #todayScheduleList [data-today-kind], #todayOverdueList [data-today-kind]")
    .forEach((button) => {
      button.addEventListener("click", () =>
        openTodayItem(button.dataset.todayKind, button.dataset.todayId)
      );
    });

  const weeklyRoutinePulse = routines
    .filter((routine) => routine.state === "active")
    .map((routine) => ({
      routine,
      stats: getWeeklyRoutineStats(routine)
    }))
    .sort((a, b) => {
      const aRate = a.stats.scheduled ? a.stats.completed / a.stats.scheduled : 1;
      const bRate = b.stats.scheduled ? b.stats.completed / b.stats.scheduled : 1;
      if (aRate !== bRate) return aRate - bRate;
      return a.routine.title.localeCompare(b.routine.title);
    })
    .slice(0, 6);

  $("weeklyReviewRoutinesEmpty").hidden = weeklyRoutinePulse.length > 0;
  $("weeklyReviewRoutineList").innerHTML = weeklyRoutinePulse.map(({ routine, stats }) => {
    const rate = stats.scheduled
      ? Math.round((stats.completed / stats.scheduled) * 100)
      : 100;
    return `
      <button class="weekly-review-item routine" type="button"
        data-weekly-review-routine="${escapeHtml(routine.id)}">
        <span class="weekly-review-item-icon">↻</span>
        <span class="weekly-review-item-copy">
          <strong>${escapeHtml(routine.title)}</strong>
          <small>${escapeHtml(routine.workspace)} · ${stats.completed}/${stats.scheduled} scheduled days</small>
        </span>
        <span class="weekly-review-item-meta">${rate}%</span>
      </button>
    `;
  }).join("");

  $("weeklyReviewRoutineList").querySelectorAll("[data-weekly-review-routine]").forEach((button) => {
    button.addEventListener("click", () => {
      openApp("routines");
      selectRoutine(button.dataset.weeklyReviewRoutine);
    });
  });

  const workspaceRows = WORKSPACE_HUB_DEFINITIONS.map((definition) => ({
    definition,
    data: getWorkspaceHubData(definition.key)
  }));

  $("todayWorkspaceList").innerHTML = workspaceRows.map(({ definition, data }) => `
    <button class="today-workspace-row" type="button"
      data-today-workspace="${escapeHtml(definition.key)}">
      <span class="today-workspace-icon">${escapeHtml(definition.icon)}</span>
      <span class="today-workspace-copy">
        <strong>${escapeHtml(definition.label)}</strong>
        <small>${data.openTasks.length} open · ${data.urgentTasks.length} urgent · ${data.upcomingEvents.length} upcoming</small>
      </span>
      <span class="today-workspace-count">${data.openTasks.length}</span>
    </button>
  `).join("");

  $("todayWorkspaceList").querySelectorAll("[data-today-workspace]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedWorkspaceHub = button.dataset.todayWorkspace;
      openApp("workspaces");
      renderWorkspacesHub();
    });
  });

  const todayJournal = journalEntries.find((entry) => entry.entry_date === today);
  $("todayJournalStatus").textContent = todayJournal
    ? (todayJournal.title || "Journal entry saved")
    : "No entry yet";
  $("todayJournalPreview").textContent = todayJournal
    ? String(todayJournal.content || "Entry saved.").replace(/\s+/g, " ").trim().slice(0, 130)
    : "Write something about today.";

  const todayPlans = ourSpacePlans.filter(
    (plan) => plan.status !== "done" && plan.target_date === today
  );
  const firstPlan = todayPlans[0];
  $("todayOurSpaceStatus").textContent = firstPlan
    ? (firstPlan.title || "Plan scheduled today")
    : "Nothing scheduled today";
  $("todayOurSpacePreview").textContent = firstPlan
    ? [
        firstPlan.category || "Other",
        firstPlan.place || "",
        todayPlans.length > 1 ? `+${todayPlans.length - 1} more` : ""
      ].filter(Boolean).join(" · ")
    : "Plans with today's target date will appear here.";
  $("todayOurSpaceCard").dataset.planId = firstPlan?.id || "";

  const todayRoutines = routines
    .filter((routine) => isRoutineScheduledOnDate(routine, today))
    .sort((a, b) => (a.preferredTime || "99:99").localeCompare(b.preferredTime || "99:99"));

  $("todayRoutineEmpty").hidden = todayRoutines.length > 0;
  $("todayRoutineList").innerHTML = todayRoutines.map((routine) => {
    const task = getRoutineTaskForDate(routine, today);
    return `
      <div class="today-routine-row ${task?.completed ? "done" : "open"}">
        <button type="button" data-today-routine="${escapeHtml(routine.id)}">
          <span class="today-routine-icon">↻</span>
          <span class="today-routine-copy">
            <strong>${escapeHtml(routine.title)}</strong>
            <small>${escapeHtml(routine.workspace)}${routine.preferredTime ? ` · ${escapeHtml(routine.preferredTime)}` : ""} · ${getRoutineCurrentStreak(routine)}d streak</small>
          </span>
        </button>
        <button class="today-routine-complete" type="button"
          data-today-routine-complete="${escapeHtml(routine.id)}"
          ${task?.completed ? "disabled" : ""}>
          ${task?.completed ? "Done" : "Complete"}
        </button>
      </div>
    `;
  }).join("");

  $("todayRoutineList").querySelectorAll("[data-today-routine]").forEach((button) => {
    button.addEventListener("click", () => {
      openApp("routines");
      selectRoutine(button.dataset.todayRoutine);
    });
  });

  $("todayRoutineList").querySelectorAll("[data-today-routine-complete]").forEach((button) => {
    button.addEventListener("click", () => {
      const routine = routines.find((item) => item.id === button.dataset.todayRoutineComplete);
      if (!routine) return;
      let task = getRoutineTaskForDate(routine, today);
      if (!task) task = createRoutineTaskForDate(routine, today);
      if (task && !task.completed) setTaskStatus(task, "done");
    });
  });

  const goalFocus = getGoalFocusCandidate();
  if (goalFocus) {
    const status = getGoalDerivedStatus(goalFocus);
    const progress = getGoalProgress(goalFocus);
    $("todayGoalCard").dataset.goalId = goalFocus.id;
    $("todayGoalStatus").textContent = getGoalStatusLabel(status).toUpperCase();
    $("todayGoalTitle").textContent = goalFocus.title;
    $("todayGoalMeta").textContent = [
      `${progress}% complete`,
      goalFocus.targetDate ? formatGoalTargetDate(goalFocus.targetDate) : "",
      goalFocus.workspace
    ].filter(Boolean).join(" · ");
    $("todayGoalProgress").textContent = `${progress}%`;
    $("todayGoalCard").className = `today-goal-card ${status}`;
  } else {
    $("todayGoalCard").dataset.goalId = "";
    $("todayGoalStatus").textContent = "NO ACTIVE GOAL";
    $("todayGoalTitle").textContent = "Set a goal to connect today’s work to a bigger outcome.";
    $("todayGoalMeta").textContent = "Open Goals to get started.";
    $("todayGoalProgress").textContent = "0%";
    $("todayGoalCard").className = "today-goal-card";
  }

  const completedToday = tasks.filter(
    (task) => task.completed && isTimestampToday(task.updatedAt || task.createdAt)
  );
  const activityToday = getActivityItems().filter((item) =>
    isTimestampToday(item.timestamp)
  );

  $("todayCompletedCount").textContent = String(completedToday.length);
  $("todayActivityCount").textContent = String(activityToday.length);
  $("todayFocusMinutes").textContent = String(
    Number(localStorage.getItem(STORAGE.focusTotal) || 0)
  );

  const nextItems = getTodayNextItems();
  $("todayNextEmpty").hidden = nextItems.length > 0;
  $("todayNextList").innerHTML = nextItems.map((item) => `
    <button class="today-list-item next ${escapeHtml(item.kind)}" type="button"
      data-today-next-kind="${escapeHtml(item.kind)}"
      data-today-next-id="${escapeHtml(item.id)}">
      <span class="today-item-icon">${item.kind === "task" ? "✓" : "◫"}</span>
      <span class="today-item-copy">
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.meta || "")}</small>
      </span>
      <span class="today-item-meta">${escapeHtml(formatTaskDate(item.date))}</span>
    </button>
  `).join("");

  $("todayNextList").querySelectorAll("[data-today-next-kind]").forEach((button) => {
    button.addEventListener("click", () =>
      openTodayItem(button.dataset.todayNextKind, button.dataset.todayNextId)
    );
  });
}

function getWeeklyReviewBounds() {
  const now = new Date();
  const start = new Date(now);
  const day = start.getDay();
  const daysFromMonday = day === 0 ? 6 : day - 1;
  start.setDate(start.getDate() - daysFromMonday);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

function getWeeklyReviewDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function isTimestampInCurrentReviewWeek(value) {
  const timestamp = getActivityTimestamp(value);
  if (!timestamp) return false;
  const { start, end } = getWeeklyReviewBounds();
  return timestamp >= start.getTime() && timestamp <= end.getTime();
}

function isDateKeyInCurrentReviewWeek(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ""))) return false;
  const date = new Date(`${dateKey}T00:00:00`);
  const { start, end } = getWeeklyReviewBounds();
  return date >= start && date <= end;
}

function getWeeklyReviewUpcomingItems() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(today);
  end.setDate(end.getDate() + 7);
  end.setHours(23, 59, 59, 999);

  const taskItems = tasks
    .filter((task) => {
      if (task.completed || !task.dueDate) return false;
      const due = new Date(`${task.dueDate}T00:00:00`);
      return due >= today && due <= end;
    })
    .map((task) => ({
      kind: "task",
      id: String(task.id),
      date: task.dueDate,
      title: task.text || "Untitled task",
      meta: [
        task.workspace || "personal",
        task.project ? `◆ ${task.project}` : "",
        task.priority || "normal"
      ].filter(Boolean).join(" · ")
    }));

  const eventItems = events
    .filter((eventItem) => {
      if (!eventItem.date) return false;
      const date = new Date(`${eventItem.date}T00:00:00`);
      return date >= today && date <= end;
    })
    .map((eventItem) => ({
      kind: "event",
      id: String(eventItem.id),
      date: eventItem.date,
      title: eventItem.title || "Untitled event",
      meta: eventItem.workspace || "personal"
    }));

  return [...taskItems, ...eventItems]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 10);
}

function getWeeklyReviewAttentionTasks() {
  const today = getLocalDateKey();
  return tasks
    .filter((task) => !task.completed)
    .filter((task) =>
      (task.dueDate && task.dueDate < today) ||
      task.priority === "urgent"
    )
    .sort((a, b) => {
      const aOverdue = a.dueDate && a.dueDate < today ? 0 : 1;
      const bOverdue = b.dueDate && b.dueDate < today ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;
      if (a.priority !== b.priority) return a.priority === "urgent" ? -1 : 1;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    })
    .slice(0, 8);
}

function getWeeklyReviewComplianceItems() {
  return documents
    .filter((documentItem) => !documentItem.deleted_at)
    .map((documentItem) => ({
      documentItem,
      compliance: getDocumentCompliance(documentItem)
    }))
    .filter(({ compliance }) =>
      ["expired", "expiring"].includes(compliance.key)
    )
    .sort((a, b) => {
      const aDays = a.compliance.days ?? 999999;
      const bDays = b.compliance.days ?? 999999;
      return aDays - bDays;
    })
    .slice(0, 6);
}

function openWeeklyReviewTask(taskId) {
  const task = tasks.find((item) => String(item.id) === String(taskId));
  if (!task) return;
  openApp("tasks");
  openTaskModal(task, "tasks", task.id);
}

function openWeeklyReviewUpcomingItem(kind, id) {
  if (kind === "task") {
    openWeeklyReviewTask(id);
    return;
  }

  const eventItem = events.find((item) => String(item.id) === String(id));
  if (!eventItem) return;
  const date = new Date(`${eventItem.date}T00:00:00`);
  shownMonth = date.getMonth();
  shownYear = date.getFullYear();
  openApp("calendar");
  renderCalendar();
  renderEvents();
}

function renderWeeklyReview() {
  if (!$("weeklyReviewWinsList")) return;

  const { start, end } = getWeeklyReviewBounds();
  const rangeFormatter = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric"
  });

  $("weeklyReviewRange").textContent =
    `${rangeFormatter.format(start)} – ${rangeFormatter.format(end)}`;

  const doneThisWeek = tasks
    .filter((task) =>
      task.completed && isTimestampInCurrentReviewWeek(task.updatedAt || task.createdAt)
    )
    .sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    )
    .slice(0, 8);

  const attention = getWeeklyReviewAttentionTasks();
  const weekEvents = events.filter((eventItem) =>
    isDateKeyInCurrentReviewWeek(eventItem.date)
  );
  const activeProjects = getProjectRecords().filter((project) => project.open > 0);
  const activeGoals = SLIM_MODE ? [] : getSortedGoals(goals.filter((goal) => !["completed", "paused"].includes(getGoalDerivedStatus(goal))));
  const upcoming = getWeeklyReviewUpcomingItems();

  const weekFinance = SLIM_MODE
    ? []
    : financeEntries.filter((entry) =>
        isTimestampInCurrentReviewWeek(entry.createdAt)
      );
  const weekIncome = weekFinance
    .filter((entry) => entry.type === "income")
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const weekExpenses = weekFinance
    .filter((entry) => entry.type === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const weekNet = weekIncome - weekExpenses;

  $("weeklyReviewDoneCount").textContent = String(doneThisWeek.length);
  $("weeklyReviewOverdueCount").textContent = String(
    tasks.filter((task) =>
      !task.completed && task.dueDate && task.dueDate < getLocalDateKey()
    ).length
  );
  $("weeklyReviewEventCount").textContent = String(weekEvents.length);
  $("weeklyReviewFinanceNet").textContent = formatMoney(weekNet);
  $("weeklyReviewProjectCount").textContent = String(activeProjects.length);
  $("weeklyReviewGoalCount").textContent = String(activeGoals.length);

  $("weeklyReviewIncome").textContent = formatMoney(weekIncome);
  $("weeklyReviewExpenses").textContent = formatMoney(weekExpenses);
  $("weeklyReviewNet").textContent = formatMoney(weekNet);

  $("weeklyReviewWinsEmpty").hidden = doneThisWeek.length > 0;
  $("weeklyReviewWinsList").innerHTML = doneThisWeek.map((task) => `
    <button class="weekly-review-item win" type="button"
      data-weekly-review-task="${escapeHtml(String(task.id))}">
      <span class="weekly-review-item-icon">✓</span>
      <span class="weekly-review-item-copy">
        <strong>${escapeHtml(task.text || "Untitled task")}</strong>
        <small>
          ${escapeHtml(task.workspace || "personal")}
          ${task.project ? ` · ◆ ${escapeHtml(task.project)}` : ""}
        </small>
      </span>
      <span class="weekly-review-item-meta">${escapeHtml(formatTaskTimestamp(task.updatedAt || task.createdAt))}</span>
    </button>
  `).join("");

  $("weeklyReviewWinsList").querySelectorAll("[data-weekly-review-task]").forEach((button) => {
    button.addEventListener("click", () => openWeeklyReviewTask(button.dataset.weeklyReviewTask));
  });

  $("weeklyReviewAttentionEmpty").hidden = attention.length > 0;
  $("weeklyReviewAttentionList").innerHTML = attention.map((task) => {
    const due = getDueDateInfo(task);
    return `
      <button class="weekly-review-item attention" type="button"
        data-weekly-review-attention="${escapeHtml(String(task.id))}">
        <span class="weekly-review-item-icon">${task.priority === "urgent" ? "!" : "○"}</span>
        <span class="weekly-review-item-copy">
          <strong>${escapeHtml(task.text || "Untitled task")}</strong>
          <small>
            ${escapeHtml(task.workspace || "personal")}
            ${task.project ? ` · ◆ ${escapeHtml(task.project)}` : ""}
          </small>
        </span>
        <span class="weekly-review-item-meta">${escapeHtml(due?.label || "Urgent")}</span>
      </button>
    `;
  }).join("");

  $("weeklyReviewAttentionList").querySelectorAll("[data-weekly-review-attention]").forEach((button) => {
    button.addEventListener("click", () => openWeeklyReviewTask(button.dataset.weeklyReviewAttention));
  });

  $("weeklyReviewUpcomingEmpty").hidden = upcoming.length > 0;
  $("weeklyReviewUpcomingList").innerHTML = upcoming.map((item) => `
    <button class="weekly-review-item upcoming ${escapeHtml(item.kind)}" type="button"
      data-weekly-review-kind="${escapeHtml(item.kind)}"
      data-weekly-review-upcoming="${escapeHtml(item.id)}">
      <span class="weekly-review-item-icon">${item.kind === "task" ? "✓" : "◫"}</span>
      <span class="weekly-review-item-copy">
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.meta || "")}</small>
      </span>
      <span class="weekly-review-item-meta">${escapeHtml(formatTaskDate(item.date))}</span>
    </button>
  `).join("");

  $("weeklyReviewUpcomingList").querySelectorAll("[data-weekly-review-upcoming]").forEach((button) => {
    button.addEventListener("click", () =>
      openWeeklyReviewUpcomingItem(
        button.dataset.weeklyReviewKind,
        button.dataset.weeklyReviewUpcoming
      )
    );
  });

  const projectPulse = [...activeProjects]
    .sort((a, b) => {
      if (a.urgent !== b.urgent) return b.urgent - a.urgent;
      if (a.open !== b.open) return b.open - a.open;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 6);

  $("weeklyReviewProjectsEmpty").hidden = projectPulse.length > 0;
  $("weeklyReviewProjectList").innerHTML = projectPulse.map((project) => `
    <button class="weekly-review-item project" type="button"
      data-weekly-review-project="${escapeHtml(project.name)}">
      <span class="weekly-review-item-icon">◆</span>
      <span class="weekly-review-item-copy">
        <strong>${escapeHtml(project.name)}</strong>
        <small>${project.open} open · ${project.done} done${project.urgent ? ` · ${project.urgent} urgent` : ""}</small>
      </span>
      <span class="weekly-review-item-meta">${project.progress}%</span>
    </button>
  `).join("");

  $("weeklyReviewProjectList").querySelectorAll("[data-weekly-review-project]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedProjectName = button.dataset.weeklyReviewProject;
      openApp("projects");
      renderProjectsHub();
    });
  });

  const weeklyGoalPulse = activeGoals.slice(0, 6);
  $("weeklyReviewGoalsEmpty").hidden = weeklyGoalPulse.length > 0;
  $("weeklyReviewGoalList").innerHTML = weeklyGoalPulse.map((goal) => {
    const status = getGoalDerivedStatus(goal);
    const progress = getGoalProgress(goal);
    return `
      <button class="weekly-review-item goal ${escapeHtml(status)}" type="button"
        data-weekly-review-goal="${escapeHtml(goal.id)}">
        <span class="weekly-review-item-icon">◎</span>
        <span class="weekly-review-item-copy">
          <strong>${escapeHtml(goal.title)}</strong>
          <small>${escapeHtml(goal.workspace)} · ${escapeHtml(getGoalStatusLabel(status))}${goal.targetDate ? ` · ${escapeHtml(formatGoalTargetDate(goal.targetDate))}` : ""}</small>
        </span>
        <span class="weekly-review-item-meta">${progress}%</span>
      </button>
    `;
  }).join("");

  $("weeklyReviewGoalList").querySelectorAll("[data-weekly-review-goal]").forEach((button) => {
    button.addEventListener("click", () => {
      openApp("goals");
      selectGoal(button.dataset.weeklyReviewGoal);
    });
  });

  const workspaceRows = WORKSPACE_HUB_DEFINITIONS.map((definition) => ({
    definition,
    data: getWorkspaceHubData(definition.key)
  }));

  $("weeklyReviewWorkspaceList").innerHTML = workspaceRows.map(({ definition, data }) => `
    <button class="weekly-review-item workspace" type="button"
      data-weekly-review-workspace="${escapeHtml(definition.key)}">
      <span class="weekly-review-item-icon">${escapeHtml(definition.icon)}</span>
      <span class="weekly-review-item-copy">
        <strong>${escapeHtml(definition.label)}</strong>
        <small>${data.openTasks.length} open · ${data.urgentTasks.length} urgent · ${data.upcomingEvents.length} upcoming</small>
      </span>
      <span class="weekly-review-item-meta">${escapeHtml(formatMoney(data.balance))}</span>
    </button>
  `).join("");

  $("weeklyReviewWorkspaceList").querySelectorAll("[data-weekly-review-workspace]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedWorkspaceHub = button.dataset.weeklyReviewWorkspace;
      openApp("workspaces");
      renderWorkspacesHub();
    });
  });

  const complianceItems = getWeeklyReviewComplianceItems();
  $("weeklyReviewComplianceEmpty").hidden = complianceItems.length > 0;
  $("weeklyReviewComplianceList").innerHTML = complianceItems.map(({ documentItem, compliance }) => `
    <button class="weekly-review-item compliance ${escapeHtml(compliance.key)}" type="button"
      data-weekly-review-document="${escapeHtml(String(documentItem.id))}">
      <span class="weekly-review-item-icon">${compliance.key === "expired" ? "!" : "⌛"}</span>
      <span class="weekly-review-item-copy">
        <strong>${escapeHtml(documentItem.name || "Untitled file")}</strong>
        <small>${escapeHtml(documentItem.folder || "Documents")}</small>
      </span>
      <span class="weekly-review-item-meta">${escapeHtml(compliance.label)}</span>
    </button>
  `).join("");

  $("weeklyReviewComplianceList").querySelectorAll("[data-weekly-review-document]").forEach((button) => {
    button.addEventListener("click", () => {
      const documentItem = documents.find(
        (item) => String(item.id) === button.dataset.weeklyReviewDocument
      );
      if (!documentItem) return;
      openApp("documents");
      openDocumentPreview(documentItem);
    });
  });
}

const WORKSPACE_HUB_DEFINITIONS = [
  {
    key: "personal",
    label: "Personal",
    icon: "◇",
    description: "Personal Tasks, Events, Projects, and Routines in one focused context."
  }
];

function getWorkspaceHubDefinition(workspaceKey) {
  return WORKSPACE_HUB_DEFINITIONS.find((item) => item.key === workspaceKey)
    || WORKSPACE_HUB_DEFINITIONS[0];
}

function getWorkspaceHubData(workspaceKey) {
  const workspaceTasks = tasks.filter((task) => task.workspace === workspaceKey);
  const openTasks = workspaceTasks.filter((task) => !task.completed);
  const urgentTasks = openTasks.filter((task) => task.priority === "urgent");

  const upcomingEvents = getUpcomingEvents()
    .filter((eventItem) => eventItem.workspace === workspaceKey);

  const projects = getProjectRecords()
    .filter((project) => project.workspaces.includes(workspaceKey));

  const activeProjects = projects.filter((project) => project.tasks.some(
    (task) => task.workspace === workspaceKey && !task.completed
  ));

  const workspaceGoals = [];
  const activeGoals = [];

  const workspaceRoutines = routines.filter((routine) => routine.workspace === workspaceKey);
  const activeRoutines = workspaceRoutines.filter((routine) => routine.state === "active");

  const finance = [];
  const income = 0;
  const expenses = 0;

  return {
    workspaceKey,
    tasks: workspaceTasks,
    openTasks,
    urgentTasks,
    upcomingEvents,
    projects,
    activeProjects,
    goals: workspaceGoals,
    activeGoals,
    routines: workspaceRoutines,
    activeRoutines,
    finance,
    balance: income - expenses
  };
}

function getWorkspaceTaskQueue(workspaceKey) {
  const data = getWorkspaceHubData(workspaceKey);
  const today = getLocalDateKey();
  const priorityRank = { urgent: 0, important: 1, normal: 2 };

  return [...data.openTasks]
    .sort((a, b) => {
      const aOverdue = a.dueDate && a.dueDate < today ? 0 : 1;
      const bOverdue = b.dueDate && b.dueDate < today ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;

      const aToday = a.dueDate === today ? 0 : 1;
      const bToday = b.dueDate === today ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;

      const priorityDiff =
        (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3);
      if (priorityDiff) return priorityDiff;

      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;

      return String(b.updatedAt || b.createdAt || "")
        .localeCompare(String(a.updatedAt || a.createdAt || ""));
    })
    .slice(0, 6);
}

function getWorkspaceProjectRecords(workspaceKey) {
  return getProjectRecords()
    .filter((project) => project.workspaces.includes(workspaceKey))
    .map((project) => {
      const workspaceTasks = project.tasks.filter(
        (task) => task.workspace === workspaceKey
      );
      const total = workspaceTasks.length;
      const done = workspaceTasks.filter((task) => task.completed).length;
      const open = total - done;
      return {
        ...project,
        workspaceTotal: total,
        workspaceDone: done,
        workspaceOpen: open,
        workspaceProgress: total ? Math.round((done / total) * 100) : 0
      };
    })
    .filter((project) => project.workspaceTotal > 0)
    .sort((a, b) => {
      if (a.workspaceOpen !== b.workspaceOpen) return b.workspaceOpen - a.workspaceOpen;
      return a.name.localeCompare(b.name);
    });
}

function selectWorkspaceHub(workspaceKey) {
  const valid = WORKSPACE_HUB_DEFINITIONS.some((item) => item.key === workspaceKey);
  selectedWorkspaceHub = valid ? workspaceKey : "personal";
  renderWorkspacesHub();
}

function openWorkspaceTasks(workspaceKey = selectedWorkspaceHub) {
  activeFilter = "all";
  activeWorkspaceFilter = workspaceKey;
  activeTaskProjectFilter = "all";
  document.querySelectorAll(".filter").forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === "all");
  });
  $("workspaceFilter").value = workspaceKey;
  openApp("tasks");
  renderTasks();
}

function createWorkspaceTask(workspaceKey = selectedWorkspaceHub) {
  openApp("tasks");
  openTaskModal({
    text: "",
    workspace: workspaceKey,
    priority: "normal",
    status: "todo"
  }, "workspace");
}

function createWorkspaceEvent(workspaceKey = selectedWorkspaceHub) {
  openApp("calendar");
  $("eventWorkspace").value = workspaceKey;
  $("eventTitle").value = "";
  $("eventDate").value = "";
  $("eventTitle").focus();
  showToast(`New ${getWorkspaceHubDefinition(workspaceKey).label} event`);
}

function openWorkspaceFinance(workspaceKey = selectedWorkspaceHub) {
  openApp("finance");
  $("financeWorkspace").value = workspaceKey;
}

function renderWorkspacesHub() {
  if (!$("workspaceHubCards")) return;

  const allData = WORKSPACE_HUB_DEFINITIONS.map((definition) => ({
    definition,
    data: getWorkspaceHubData(definition.key)
  }));

  const totalOpen = allData.reduce((sum, item) => sum + item.data.openTasks.length, 0);
  const totalUrgent = allData.reduce((sum, item) => sum + item.data.urgentTasks.length, 0);
  const totalUpcoming = allData.reduce((sum, item) => sum + item.data.upcomingEvents.length, 0);
  const totalProjects = getProjectRecords().filter((project) => project.open > 0).length;

  $("workspacesOpenTaskCount").textContent = String(totalOpen);
  $("workspacesUrgentCount").textContent = String(totalUrgent);
  $("workspacesUpcomingCount").textContent = String(totalUpcoming);
  $("workspacesProjectCount").textContent = String(totalProjects);

  if (!WORKSPACE_HUB_DEFINITIONS.some((item) => item.key === selectedWorkspaceHub)) {
    selectedWorkspaceHub = "personal";
  }

  $("workspaceHubCards").innerHTML = allData.map(({ definition, data }) => `
    <button class="workspace-hub-card ${definition.key === selectedWorkspaceHub ? "active" : ""}"
      type="button" data-workspace-hub="${escapeHtml(definition.key)}">
      <span class="workspace-hub-icon">${escapeHtml(definition.icon)}</span>
      <span class="workspace-hub-copy">
        <strong>${escapeHtml(definition.label)}</strong>
        <small>${data.openTasks.length} open · ${data.upcomingEvents.length} upcoming · ${data.activeRoutines.length} routines</small>
      </span>
      <span class="workspace-hub-badges">
        ${data.urgentTasks.length ? `<b>${data.urgentTasks.length} urgent</b>` : ""}
        <em>${formatMoney(data.balance)}</em>
      </span>
    </button>
  `).join("");

  $("workspaceHubCards").querySelectorAll("[data-workspace-hub]").forEach((button) => {
    button.addEventListener("click", () => selectWorkspaceHub(button.dataset.workspaceHub));
  });

  const definition = getWorkspaceHubDefinition(selectedWorkspaceHub);
  const data = getWorkspaceHubData(selectedWorkspaceHub);
  const taskQueue = getWorkspaceTaskQueue(selectedWorkspaceHub);
  const projects = getWorkspaceProjectRecords(selectedWorkspaceHub).slice(0, 5);
  const eventsForWorkspace = data.upcomingEvents.slice(0, 5);
  const financeForWorkspace = data.finance.slice(0, 5);

  $("workspaceDetailIcon").textContent = definition.icon;
  $("workspaceDetailEyebrow").textContent = `${definition.label.toUpperCase()} WORKSPACE`;
  $("workspaceDetailTitle").textContent = definition.label;
  $("workspaceDetailSubtitle").textContent = definition.description;
  $("workspaceDetailOpenTasks").textContent = String(data.openTasks.length);
  $("workspaceDetailUrgentTasks").textContent = String(data.urgentTasks.length);
  $("workspaceDetailUpcomingEvents").textContent = String(data.upcomingEvents.length);
  $("workspaceDetailActiveProjects").textContent = String(data.activeProjects.length);
  $("workspaceDetailActiveGoals").textContent = String(data.activeGoals.length);
  $("workspaceDetailBalance").textContent = formatMoney(data.balance);

  $("workspaceTaskEmpty").hidden = taskQueue.length > 0;
  $("workspaceTaskList").innerHTML = taskQueue.map((task) => `
    <button class="workspace-list-item task ${escapeHtml(task.priority || "normal")}"
      type="button" data-workspace-task-id="${escapeHtml(String(task.id))}">
      <span class="workspace-item-mark">${task.priority === "urgent" ? "!" : "✓"}</span>
      <span class="workspace-item-copy">
        <strong>${escapeHtml(task.text || "Untitled task")}</strong>
        <small>
          ${escapeHtml(getTaskStatusLabel(task.status))}
          ${task.project ? ` · ◆ ${escapeHtml(task.project)}` : ""}
          ${task.dueDate ? ` · ${escapeHtml(getDashboardTaskDueLabel(task))}` : ""}
        </small>
      </span>
      <span aria-hidden="true">→</span>
    </button>
  `).join("");

  $("workspaceTaskList").querySelectorAll("[data-workspace-task-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const task = tasks.find((item) => String(item.id) === button.dataset.workspaceTaskId);
      if (!task) return;
      openApp("tasks");
      openTaskModal(task, "tasks", task.id);
    });
  });

  $("workspaceEventEmpty").hidden = eventsForWorkspace.length > 0;
  $("workspaceEventList").innerHTML = eventsForWorkspace.map((eventItem) => `
    <button class="workspace-list-item event" type="button"
      data-workspace-event-id="${escapeHtml(String(eventItem.id))}">
      <span class="workspace-item-mark">◫</span>
      <span class="workspace-item-copy">
        <strong>${escapeHtml(eventItem.title || "Untitled event")}</strong>
        <small>${escapeHtml(formatTaskDate(eventItem.date))}</small>
      </span>
      <span aria-hidden="true">→</span>
    </button>
  `).join("");

  $("workspaceEventList").querySelectorAll("[data-workspace-event-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const eventItem = events.find(
        (item) => String(item.id) === button.dataset.workspaceEventId
      );
      if (!eventItem) return;
      const date = new Date(`${eventItem.date}T00:00:00`);
      shownMonth = date.getMonth();
      shownYear = date.getFullYear();
      openApp("calendar");
      renderCalendar();
      renderEvents();
    });
  });

  $("workspaceProjectEmpty").hidden = projects.length > 0;
  $("workspaceProjectList").innerHTML = projects.map((project) => `
    <button class="workspace-list-item project" type="button"
      data-workspace-project="${escapeHtml(project.name)}">
      <span class="workspace-item-mark">◆</span>
      <span class="workspace-item-copy">
        <strong>${escapeHtml(project.name)}</strong>
        <small>${project.workspaceOpen} open · ${project.workspaceProgress}% complete</small>
      </span>
      <span class="workspace-item-progress">${project.workspaceProgress}%</span>
    </button>
  `).join("");

  $("workspaceProjectList").querySelectorAll("[data-workspace-project]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedProjectName = button.dataset.workspaceProject;
      openApp("projects");
      renderProjectsHub();
    });
  });

  const goalsForWorkspace = getSortedGoals(data.activeGoals).slice(0, 5);
  $("workspaceGoalEmpty").hidden = goalsForWorkspace.length > 0;
  $("workspaceGoalList").innerHTML = goalsForWorkspace.map((goal) => {
    const status = getGoalDerivedStatus(goal);
    return `
      <button class="workspace-list-item goal ${escapeHtml(status)}" type="button"
        data-workspace-goal="${escapeHtml(goal.id)}">
        <span class="workspace-item-mark">◎</span>
        <span class="workspace-item-copy">
          <strong>${escapeHtml(goal.title)}</strong>
          <small>${escapeHtml(getGoalStatusLabel(status))} · ${getGoalProgress(goal)}%${goal.targetDate ? ` · ${escapeHtml(formatGoalTargetDate(goal.targetDate))}` : ""}</small>
        </span>
        <span class="workspace-item-progress">${getGoalProgress(goal)}%</span>
      </button>
    `;
  }).join("");

  $("workspaceGoalList").querySelectorAll("[data-workspace-goal]").forEach((button) => {
    button.addEventListener("click", () => {
      openApp("goals");
      selectGoal(button.dataset.workspaceGoal);
    });
  });

  const routinesForWorkspace = data.activeRoutines
    .sort((a, b) => a.title.localeCompare(b.title))
    .slice(0, 5);
  $("workspaceRoutineEmpty").hidden = routinesForWorkspace.length > 0;
  $("workspaceRoutineList").innerHTML = routinesForWorkspace.map((routine) => {
    const dueToday = isRoutineScheduledOnDate(routine, getLocalDateKey());
    const todayTask = dueToday ? getRoutineTaskForDate(routine, getLocalDateKey()) : null;
    return `
      <button class="workspace-list-item routine ${todayTask?.completed ? "done" : dueToday ? "due" : ""}" type="button"
        data-workspace-routine="${escapeHtml(routine.id)}">
        <span class="workspace-item-mark">↻</span>
        <span class="workspace-item-copy">
          <strong>${escapeHtml(routine.title)}</strong>
          <small>${escapeHtml(getRoutineScheduleLabel(routine))}${dueToday ? todayTask?.completed ? " · Done today" : " · Due today" : ""}</small>
        </span>
        <span class="workspace-item-progress">${getRoutineCurrentStreak(routine)}d</span>
      </button>
    `;
  }).join("");

  $("workspaceRoutineList").querySelectorAll("[data-workspace-routine]").forEach((button) => {
    button.addEventListener("click", () => {
      openApp("routines");
      selectRoutine(button.dataset.workspaceRoutine);
    });
  });

  $("workspaceFinanceEmpty").hidden = financeForWorkspace.length > 0;
  $("workspaceFinanceList").innerHTML = financeForWorkspace.map((entry) => `
    <button class="workspace-list-item finance ${escapeHtml(entry.type || "expense")}"
      type="button" data-workspace-finance-id="${escapeHtml(String(entry.id))}">
      <span class="workspace-item-mark">${entry.type === "income" ? "＋" : "−"}</span>
      <span class="workspace-item-copy">
        <strong>${escapeHtml(entry.description || "Finance entry")}</strong>
        <small>${escapeHtml(formatActivityTime(entry.createdAt))}</small>
      </span>
      <span class="workspace-item-amount">${escapeHtml(formatMoney(entry.amount))}</span>
    </button>
  `).join("");

  $("workspaceFinanceList").querySelectorAll("[data-workspace-finance-id]").forEach((button) => {
    button.addEventListener("click", () => openWorkspaceFinance(selectedWorkspaceHub));
  });
}

function getActivityTimestamp(value) {
  const date = new Date(value || 0);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function getActivityItems() {
  const items = [];

  tasks.forEach((task) => {
    items.push({
      type: "tasks",
      id: String(task.id),
      icon: task.completed ? "✓" : "○",
      title: task.text || "Untitled task",
      action: task.updatedAt !== task.createdAt ? "Task updated" : "Task created",
      meta: [
        task.project ? `◆ ${task.project}` : "",
        task.workspace || "personal",
        task.priority || "normal"
      ].filter(Boolean).join(" · "),
      timestamp: task.updatedAt || task.createdAt || "",
      searchText: `${task.text || ""} ${task.details || ""} ${task.project || ""} ${(task.tags || []).join(" ")}`
    });
  });

  routines.forEach((routine) => {
    items.push({
      type: "routines",
      id: String(routine.id),
      icon: "↻",
      title: routine.title || "Untitled routine",
      action: routine.updatedAt !== routine.createdAt ? "Routine updated" : "Routine created",
      meta: [
        routine.workspace || "personal",
        getRoutineScheduleLabel(routine),
        routine.state
      ].filter(Boolean).join(" · "),
      timestamp: routine.updatedAt || routine.createdAt || "",
      searchText: `${routine.title || ""} ${routine.details || ""} ${routine.project || ""} ${getRoutineScheduleLabel(routine)}`
    });
  });


  noteItems.forEach((note) => {
    items.push({
      type: "notes",
      id: String(note.id),
      icon: note.sticky ? "★" : "✎",
      title: note.title || "Untitled note",
      action: note.updatedAt !== note.createdAt ? "Note updated" : "Note created",
      meta: note.sticky ? "Sticky Note" : "Note",
      timestamp: note.updatedAt || note.createdAt || "",
      searchText: `${note.title || ""} ${note.content || ""}`
    });
  });

  journalEntries.forEach((entry) => {
    items.push({
      type: "journal",
      id: String(entry.id),
      icon: entry.favorite ? "★" : "☷",
      title: entry.title || "Untitled journal entry",
      action: entry.updated_at !== entry.created_at ? "Journal updated" : "Journal created",
      meta: [formatJournalDate(entry.entry_date), entry.favorite ? "Favorite" : ""]
        .filter(Boolean).join(" · "),
      timestamp: entry.updated_at || entry.created_at || "",
      searchText: `${entry.title || ""} ${entry.content || ""} ${(entry.tags || []).join(" ")}`
    });
  });

  ourSpacePlans.forEach((plan) => {
    items.push({
      type: "ourspace",
      id: String(plan.id),
      icon: getOurSpaceCategoryIcon(plan.category),
      title: plan.title || "Untitled plan",
      action: plan.status === "done"
        ? "Memory updated"
        : (plan.updated_at !== plan.created_at ? "Plan updated" : "Plan created"),
      meta: [plan.category || "Other", getOurSpaceStatusLabel(plan.status), plan.place || ""]
        .filter(Boolean).join(" · "),
      timestamp: plan.updated_at || plan.created_at || "",
      searchText: `${plan.title || ""} ${plan.notes || ""} ${plan.favorite_memory || ""} ${plan.place || ""}`
    });
  });

  documents
    .filter((documentItem) => !documentItem.deleted_at)
    .forEach((documentItem) => {
      items.push({
        type: "files",
        id: String(documentItem.id),
        icon: getDocumentTypeLabel(documentItem),
        title: documentItem.name || "Untitled file",
        action: documentItem.updated_at && documentItem.created_at &&
          documentItem.updated_at !== documentItem.created_at
          ? "File details updated"
          : "File added",
        meta: [
          documentItem.folder || "Documents",
          formatBytes(Number(documentItem.size_bytes || 0))
        ].filter(Boolean).join(" · "),
        timestamp: documentItem.updated_at || documentItem.created_at || "",
        searchText: `${documentItem.name || ""} ${documentItem.folder || ""} ${documentItem.details || ""} ${(getDocumentTags(documentItem) || []).join(" ")}`
      });
    });


  return items
    .filter((item) => getActivityTimestamp(item.timestamp) > 0)
    .sort((a, b) => getActivityTimestamp(b.timestamp) - getActivityTimestamp(a.timestamp));
}

function getFilteredActivityItems() {
  const now = Date.now();
  const query = activitySearchTerm.toLocaleLowerCase();

  return getActivityItems().filter((item) => {
    if (activityTypeFilter !== "all" && item.type !== activityTypeFilter) return false;

    if (activityRangeFilter !== "all") {
      const days = Number(activityRangeFilter) || 30;
      if (now - getActivityTimestamp(item.timestamp) > days * 86400000) return false;
    }

    if (query) {
      const haystack = `${item.title} ${item.action} ${item.meta} ${item.searchText}`
        .toLocaleLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

function getActivityDayKey(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "unknown";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function getActivityDayLabel(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "Unknown date";

  const today = getLocalDateKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = [
    yesterdayDate.getFullYear(),
    String(yesterdayDate.getMonth() + 1).padStart(2, "0"),
    String(yesterdayDate.getDate()).padStart(2, "0")
  ].join("-");

  const key = getActivityDayKey(timestamp);
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";

  return date.toLocaleDateString("en-PH", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric"
  });
}

function formatActivityTime(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  });
}

function getActivityTypeLabel(type) {
  return {
    tasks: "Task",
    goals: "Goal",
    routines: "Routine",
    notes: "Note",
    journal: "Journal",
    ourspace: "Our Space",
    files: "File",
    finance: "Finance"
  }[type] || "Activity";
}

function openActivityItem(type, id) {
  if (type === "tasks") {
    const task = tasks.find((item) => String(item.id) === String(id));
    openApp("tasks");
    if (task) openTaskModal(task, "tasks", task.id);
    return;
  }

  if (type === "routines") {
    openApp("routines");
    selectRoutine(id);
    return;
  }

  if (type === "goals") {
    openApp("goals");
    selectGoal(id);
    return;
  }

  if (type === "notes") {
    openApp("notes");
    selectNoteItem(id);
    return;
  }

  if (type === "journal") {
    openApp("journal");
    selectJournalEntry(id, { bypassDirtyCheck: true });
    return;
  }

  if (type === "ourspace") {
    openApp("ourspace");
    selectOurSpacePlan(id);
    return;
  }

  if (type === "files") {
    const documentItem = documents.find((item) => String(item.id) === String(id));
    openApp("documents");
    if (documentItem) openDocumentPreview(documentItem);
    return;
  }

  if (type === "finance") {
    openApp("finance");
  }
}

function renderActivityTimeline() {
  if (!$("activityTimeline")) return;

  const all = getActivityItems();
  const visible = getFilteredActivityItems();
  const now = Date.now();
  const todayKey = getLocalDateKey();

  $("activityTotalCount").textContent = String(all.length);
  $("activityTodayCount").textContent = String(
    all.filter((item) => getActivityDayKey(item.timestamp) === todayKey).length
  );
  $("activityWeekCount").textContent = String(
    all.filter((item) => now - getActivityTimestamp(item.timestamp) <= 7 * 86400000).length
  );
  $("activityMonthCount").textContent = String(
    all.filter((item) => now - getActivityTimestamp(item.timestamp) <= 30 * 86400000).length
  );

  $("activitySearchInput").value = activitySearchTerm;
  $("activityTypeFilter").value = activityTypeFilter;
  $("activityRangeFilter").value = activityRangeFilter;
  $("activityResultCount").textContent =
    `${visible.length} item${visible.length === 1 ? "" : "s"}`;

  $("activityHeading").textContent =
    activityRangeFilter === "all" ? "All activity" : `Last ${activityRangeFilter} days`;
  $("activityEyebrow").textContent =
    activityTypeFilter === "all"
      ? "RECENT ACTIVITY"
      : `${getActivityTypeLabel(activityTypeFilter).toUpperCase()} ACTIVITY`;

  $("activityEmptyState").hidden = visible.length > 0;

  const grouped = new Map();
  visible.forEach((item) => {
    const key = getActivityDayKey(item.timestamp);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  });

  $("activityTimeline").innerHTML = Array.from(grouped.values()).map((items) => {
    const first = items[0];
    return `
      <section class="activity-day-group">
        <header class="activity-day-heading">
          <strong>${escapeHtml(getActivityDayLabel(first.timestamp))}</strong>
          <span>${items.length} item${items.length === 1 ? "" : "s"}</span>
        </header>

        <div class="activity-day-list">
          ${items.map((item) => `
            <button class="activity-item ${escapeHtml(item.type)}" type="button"
              data-activity-type="${escapeHtml(item.type)}"
              data-activity-id="${escapeHtml(item.id)}">
              <span class="activity-item-icon">${escapeHtml(item.icon)}</span>
              <span class="activity-item-copy">
                <small>${escapeHtml(item.action)} · ${escapeHtml(getActivityTypeLabel(item.type))}</small>
                <strong>${escapeHtml(item.title)}</strong>
                <p>${escapeHtml(item.meta || "Open item")}</p>
              </span>
              <span class="activity-item-time">${escapeHtml(formatActivityTime(item.timestamp))}</span>
            </button>
          `).join("")}
        </div>
      </section>
    `;
  }).join("");

  $("activityTimeline").querySelectorAll("[data-activity-type]").forEach((button) => {
    button.addEventListener("click", () => {
      openActivityItem(button.dataset.activityType, button.dataset.activityId);
    });
  });
}

function getProjectRecords() {
  const grouped = new Map();

  tasks.forEach((task) => {
    const name = String(task.project || "").trim();
    if (!name) return;

    const key = name.toLocaleLowerCase();
    if (!grouped.has(key)) grouped.set(key, { key, name, tasks: [] });
    grouped.get(key).tasks.push(task);
  });

  return Array.from(grouped.values()).map((project) => {
    const total = project.tasks.length;
    const done = project.tasks.filter((task) => task.completed).length;
    const open = total - done;
    const urgent = project.tasks.filter(
      (task) => !task.completed && task.priority === "urgent"
    ).length;
    const workspaces = Array.from(new Set(
      project.tasks.map((task) => task.workspace || "personal")
    ));
    const dueTasks = project.tasks
      .filter((task) => !task.completed && task.dueDate)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const updatedValues = project.tasks
      .map((task) => task.updatedAt || task.createdAt || "")
      .sort();

    return {
      ...project,
      total,
      done,
      open,
      urgent,
      progress: total ? Math.round((done / total) * 100) : 0,
      workspaces,
      nextDue: dueTasks[0]?.dueDate || "",
      updatedAt: updatedValues.length ? updatedValues[updatedValues.length - 1] : ""
    };
  }).sort((a, b) => {
    if (a.open !== b.open) return b.open - a.open;
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
}

function getFilteredProjectRecords() {
  const query = projectsSearchTerm.toLocaleLowerCase();
  return getProjectRecords().filter((project) => {
    const matchesWorkspace =
      projectsWorkspaceFilter === "all" ||
      project.workspaces.includes(projectsWorkspaceFilter);
    const matchesSearch =
      !query ||
      project.name.toLocaleLowerCase().includes(query) ||
      project.tasks.some((task) =>
        `${task.text} ${task.details || ""}`.toLocaleLowerCase().includes(query)
      );
    return matchesWorkspace && matchesSearch;
  });
}

function getProjectRecordByName(name) {
  return getProjectRecords().find((project) => project.name === name) || null;
}

function ensureSelectedProject(projects) {
  if (selectedProjectName && projects.some((project) => project.name === selectedProjectName)) return;
  selectedProjectName = projects[0]?.name || "";
}

function renderProjectDetail() {
  const empty = $("projectDetailEmpty");
  const content = $("projectDetailContent");
  if (!empty || !content) return;

  const project = getProjectRecordByName(selectedProjectName);
  empty.classList.toggle("hidden", Boolean(project));
  content.classList.toggle("hidden", !project);
  if (!project) return;

  $("projectDetailTitle").textContent = project.name;
  $("projectDetailMeta").textContent =
    `${project.total} task${project.total === 1 ? "" : "s"} · ` +
    project.workspaces.map((item) => item.charAt(0).toUpperCase() + item.slice(1)).join(", ");

  $("projectProgressLabel").textContent = `${project.progress}% complete`;
  $("projectProgressTaskLabel").textContent = `${project.done} of ${project.total} tasks complete`;
  $("projectProgressBar").style.width = `${project.progress}%`;

  $("projectDetailOpen").textContent = String(project.open);
  $("projectDetailUrgent").textContent = String(project.urgent);
  $("projectDetailDue").textContent = project.nextDue ? formatTaskDate(project.nextDue) : "—";
  $("projectDetailWorkspace").textContent =
    project.workspaces.length === 1
      ? project.workspaces[0].charAt(0).toUpperCase() + project.workspaces[0].slice(1)
      : "Mixed";

  const ordered = [...project.tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const rank = { urgent: 0, important: 1, normal: 2 };
    const priorityDifference = (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3);
    if (priorityDifference) return priorityDifference;
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
  });

  $("projectTasksEmpty").hidden = ordered.length > 0;
  $("projectTaskList").innerHTML = ordered.map((task) => {
    const due = getDueDateInfo(task);
    return `
      <button class="project-task-row ${task.completed ? "done" : ""} ${escapeHtml(task.priority || "normal")}"
        type="button" data-project-task-id="${escapeHtml(String(task.id))}">
        <span class="project-task-check">${task.completed ? "✓" : "○"}</span>
        <span class="project-task-copy">
          <strong>${escapeHtml(task.text || "Untitled task")}</strong>
          <span>
            ${escapeHtml(getTaskStatusLabel(task.status))}
            <em>·</em>${escapeHtml(task.workspace || "personal")}
            ${due ? `<em>·</em><b>${escapeHtml(due.label)}</b>` : ""}
          </span>
        </span>
        <span aria-hidden="true">→</span>
      </button>
    `;
  }).join("");

  $("projectTaskList").querySelectorAll("[data-project-task-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const task = tasks.find((item) => String(item.id) === button.dataset.projectTaskId);
      if (!task) return;
      openApp("tasks");
      openTaskModal(task, "tasks", task.id);
    });
  });
}

function renderProjectsHub() {
  if (!$("projectsList")) return;

  const all = getProjectRecords();
  const visible = getFilteredProjectRecords();
  ensureSelectedProject(visible);

  const openTasks = all.reduce((sum, project) => sum + project.open, 0);
  const totalTasks = all.reduce((sum, project) => sum + project.total, 0);
  const doneTasks = all.reduce((sum, project) => sum + project.done, 0);

  $("projectsTotalCount").textContent = String(all.length);
  $("projectsActiveCount").textContent = String(all.filter((project) => project.open > 0).length);
  $("projectsOpenTaskCount").textContent = String(openTasks);
  $("projectsProgressCount").textContent =
    `${totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0}%`;
  $("projectsVisibleCount").textContent = String(visible.length);
  $("projectsSearchInput").value = projectsSearchTerm;
  $("projectsWorkspaceFilter").value = projectsWorkspaceFilter;
  $("projectsEmptyState").hidden = visible.length > 0;

  $("projectsList").innerHTML = visible.map((project) => `
    <button class="project-card ${project.name === selectedProjectName ? "active" : ""}"
      type="button" data-project-name="${escapeHtml(project.name)}">
      <span class="project-card-icon">◆</span>
      <span class="project-card-copy">
        <strong>${escapeHtml(project.name)}</strong>
        <small>${project.open} open · ${project.total} total</small>
        <span class="project-card-progress"><i style="width:${project.progress}%"></i></span>
      </span>
      <span class="project-card-percent">${project.progress}%</span>
    </button>
  `).join("");

  $("projectsList").querySelectorAll("[data-project-name]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedProjectName = button.dataset.projectName;
      renderProjectsHub();
    });
  });

  renderProjectDetail();
}

function startProjectWithFirstTask(name, workspace = "personal") {
  const cleanName = String(name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (!cleanName) {
    showToast("Enter a project name");
    $("projectCreateName")?.focus();
    return;
  }

  openTaskModal({
    text: "",
    workspace,
    priority: "normal",
    project: cleanName,
    status: "todo"
  }, "project");

  showToast(`Add the first task for ${cleanName}`);
}

function renameSelectedProject() {
  const project = getProjectRecordByName(selectedProjectName);
  if (!project) return;

  const nextName = window.prompt("Rename project", project.name);
  if (nextName === null) return;

  const cleanName = String(nextName).trim().replace(/\s+/g, " ").slice(0, 80);
  if (!cleanName || cleanName === project.name) return;

  tasks.forEach((task) => {
    if (task.project === project.name) {
      task.project = cleanName;
      task.updatedAt = new Date().toISOString();
    }
  });

  goals.forEach((goal) => {
    if (!goal.linkedProjects.includes(project.name)) return;
    goal.linkedProjects = goal.linkedProjects.map((name) =>
      name === project.name ? cleanName : name
    );
    goal.updatedAt = new Date().toISOString();
  });

  selectedProjectName = cleanName;
  persistGoals();
  renderAll();
  showToast("Project renamed");
}

function clearSelectedProject() {
  const project = getProjectRecordByName(selectedProjectName);
  if (!project) return;

  if (!window.confirm(
    `Remove the project “${project.name}” from its ${project.total} task${project.total === 1 ? "" : "s"}? The tasks will not be deleted.`
  )) return;

  tasks.forEach((task) => {
    if (task.project === project.name) {
      task.project = "";
      task.updatedAt = new Date().toISOString();
    }
  });

  goals.forEach((goal) => {
    if (!goal.linkedProjects.includes(project.name)) return;
    goal.linkedProjects = goal.linkedProjects.filter((name) => name !== project.name);
    goal.updatedAt = new Date().toISOString();
  });

  selectedProjectName = "";
  persistGoals();
  renderAll();
  showToast("Project cleared; tasks were kept");
}

function getFavoriteHubItems() {
  const items = [];

  tasks
    .filter((task) =>
      !task.completed &&
      (task.priority === "urgent" || task.priority === "important")
    )
    .forEach((task) => {
      items.push({
        type: "tasks",
        id: String(task.id),
        icon: task.priority === "urgent" ? "!" : "✓",
        title: task.text || "Untitled task",
        preview: [
          task.priority === "urgent" ? "Urgent" : "Important",
          task.workspace || "Personal",
          task.dueDate ? getDashboardTaskDueLabel(task) : ""
        ].filter(Boolean).join(" · "),
        updatedAt: task.updatedAt || task.createdAt || "",
        accent: task.priority === "urgent" ? "danger" : "warning"
      });
    });

  noteItems
    .filter((note) => note.sticky)
    .forEach((note) => {
      items.push({
        type: "notes",
        id: String(note.id),
        icon: "✎",
        title: note.title || "Untitled note",
        preview: getNotePreview(note, 180),
        updatedAt: note.updatedAt || note.createdAt || "",
        accent: "warning"
      });
    });

  journalEntries
    .filter((entry) => entry.favorite)
    .forEach((entry) => {
      items.push({
        type: "journal",
        id: String(entry.id),
        icon: "☷",
        title: entry.title || "Untitled entry",
        preview: [
          formatJournalDate(entry.entry_date),
          String(entry.content || "").replace(/\s+/g, " ").trim().slice(0, 150)
        ].filter(Boolean).join(" · "),
        updatedAt: entry.updated_at || entry.created_at || "",
        accent: "accent"
      });
    });

  ourSpacePlans
    .filter((plan) => plan.favorite)
    .forEach((plan) => {
      const meta = [
        plan.category,
        plan.status === "done" ? "Archived memory" : getOurSpaceStatusLabel(plan.status),
        plan.target_date ? formatOurSpaceDate(plan.target_date) : ""
      ].filter(Boolean).join(" · ");

      items.push({
        type: "ourspace",
        id: String(plan.id),
        icon: getOurSpaceCategoryIcon(plan.category),
        title: plan.title || "Untitled plan",
        preview: meta,
        updatedAt: plan.updated_at || plan.created_at || "",
        accent: "love"
      });
    });

  documents
    .filter((documentItem) => !documentItem.deleted_at && documentItem.is_favorite)
    .forEach((documentItem) => {
      items.push({
        type: "files",
        id: String(documentItem.id),
        icon: getDocumentTypeLabel(documentItem),
        title: documentItem.name || "Untitled file",
        preview: [
          documentItem.folder || "Documents",
          formatBytes(Number(documentItem.size_bytes || 0)),
          getDocumentCompliance(documentItem).label
        ].filter(Boolean).join(" · "),
        updatedAt: documentItem.updated_at || documentItem.created_at || "",
        accent: "accent"
      });
    });

  return items.sort((a, b) =>
    String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
  );
}

function getFilteredFavoriteHubItems() {
  const query = favoritesSearchTerm.toLocaleLowerCase();
  return getFavoriteHubItems().filter((item) => {
    if (favoritesFilter !== "all" && item.type !== favoritesFilter) return false;
    if (!query) return true;
    return `${item.title} ${item.preview}`.toLocaleLowerCase().includes(query);
  });
}

function getFavoritesFilterLabel(filter) {
  return {
    all: "ALL FAVORITES",
    tasks: "IMPORTANT TASKS",
    notes: "STICKY NOTES",
    journal: "FAVORITE JOURNAL",
    ourspace: "OUR SPACE FAVORITES",
    files: "FAVORITE FILES"
  }[filter] || "FAVORITES";
}

function getFavoritesHeading(filter) {
  return {
    all: "Pinned across The Box",
    tasks: "Important work",
    notes: "Sticky notes",
    journal: "Journal favorites",
    ourspace: "Plans worth keeping close",
    files: "Favorite Vault files"
  }[filter] || "Favorites";
}

function openFavoriteHubItem(type, id) {
  if (type === "tasks") {
    const task = tasks.find((item) => String(item.id) === String(id));
    openApp("tasks");
    if (task) openTaskModal(task, "tasks", task.id);
    return;
  }

  if (type === "notes") {
    openApp("notes");
    selectNoteItem(id);
    return;
  }

  if (type === "journal") {
    openApp("journal");
    selectJournalEntry(id, { bypassDirtyCheck: true });
    return;
  }

  if (type === "ourspace") {
    openApp("ourspace");
    selectOurSpacePlan(id);
    return;
  }

  if (type === "files") {
    const documentItem = documents.find((item) => String(item.id) === String(id));
    openApp("documents");
    if (documentItem) openDocumentPreview(documentItem);
  }
}

function renderFavoritesHub() {
  const list = $("favoritesList");
  if (!list) return;

  const all = getFavoriteHubItems();
  const visible = getFilteredFavoriteHubItems();

  const notesCount = all.filter((item) => item.type === "notes").length;
  const journalCount = all.filter((item) => item.type === "journal").length;
  const ourSpaceCount = all.filter((item) => item.type === "ourspace").length;
  const filesCount = all.filter((item) => item.type === "files").length;

  $("favoritesTotalCount").textContent = String(all.length);
  $("favoritesNotesCount").textContent = String(notesCount);
  $("favoritesJournalCount").textContent = String(journalCount);
  $("favoritesOurSpaceCount").textContent = String(ourSpaceCount);
  $("favoritesFilesCount").textContent = String(filesCount);

  $("favoritesSearchInput").value = favoritesSearchTerm;
  $("favoritesEyebrow").textContent = getFavoritesFilterLabel(favoritesFilter);
  $("favoritesHeading").textContent = getFavoritesHeading(favoritesFilter);
  $("favoritesResultCount").textContent =
    `${visible.length} item${visible.length === 1 ? "" : "s"}`;
  $("favoritesEmptyState").hidden = visible.length > 0;

  document.querySelectorAll("[data-favorites-filter]").forEach((button) => {
    const active = button.dataset.favoritesFilter === favoritesFilter;
    button.classList.toggle("active", active);
  });

  list.innerHTML = visible.map((item) => `
    <button class="favorite-hub-card ${escapeHtml(item.type)} ${escapeHtml(item.accent)}"
      type="button"
      data-favorite-type="${escapeHtml(item.type)}"
      data-favorite-id="${escapeHtml(item.id)}">
      <span class="favorite-hub-icon">${escapeHtml(item.icon)}</span>
      <span class="favorite-hub-copy">
        <small>${escapeHtml(getFavoritesFilterLabel(item.type).replace(/S$/, ""))}</small>
        <strong>${escapeHtml(item.title)}</strong>
        <p>${escapeHtml(item.preview || "Open item")}</p>
      </span>
      <span class="favorite-hub-arrow" aria-hidden="true">→</span>
    </button>
  `).join("");

  list.querySelectorAll("[data-favorite-type]").forEach((button) => {
    button.addEventListener("click", () => {
      openFavoriteHubItem(
        button.dataset.favoriteType,
        button.dataset.favoriteId
      );
    });
  });
}

function renderAll() {
  renderDashboard();
  renderDesktopStickyNotes();
  renderMemoryFrameDesktop();

  renderIfAppOpen("memoryframe", renderMemoryFrameManager);
  renderIfAppOpen("tasks", renderTasks);

  if (isAppWindowOpen("calendar")) {
    renderCalendar();
    renderEvents();
  }

  renderIfAppOpen("documents", renderDocuments);
  renderIfAppOpen("backup", renderBackupCenter);
  renderIfAppOpen("reminders", renderReminderCenter);
  renderIfAppOpen("notes", renderNotesCenter);
  renderIfAppOpen("favorites", renderFavoritesHub);
  renderIfAppOpen("projects", renderProjectsHub);
  renderIfAppOpen("routines", renderRoutinesHub);
  renderIfAppOpen("insights", renderInsights);
  renderIfAppOpen("activity", renderActivityTimeline);
  renderIfAppOpen("workspaces", renderWorkspacesHub);
  renderIfAppOpen("weeklyreview", renderWeeklyReview);
  renderIfAppOpen("today", renderTodayPlanner);
  renderIfAppOpen("agenda", renderAgenda);

  if (isCommandPaletteOpen()) renderCommandPalette();
}

async function loadWeather() {
  const url =
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${DAVAO.latitude}` +
    `&longitude=${DAVAO.longitude}` +
    "&current=temperature_2m,weather_code" +
    "&timezone=Asia%2FManila";

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Weather error: ${response.status}`);

    const data = await response.json();
    const current = data.current;
    const weather = WEATHER_CODES[current.weather_code] || ["Weather", "☁"];

    $("dashboardWeather").textContent = `${Math.round(current.temperature_2m)}°`;
    $("dashboardWeatherText").textContent = weather[0];
  } catch (error) {
    console.error(error);
    $("dashboardWeatherText").textContent = "Unavailable";
  }
}

function restoreTheme() {
  document.body.classList.toggle("light-theme", localStorage.getItem(STORAGE.theme) === "light");
  $("themeButton").textContent =
    document.body.classList.contains("light-theme") ? "☀" : "☾";
}

const BACKGROUND_MODES = ["live", "minimal", "static"];

function normalizeBackgroundMode(value) {
  return BACKGROUND_MODES.includes(value) ? value : "live";
}

function updateBackgroundModeUI(mode = "live") {
  const normalized = normalizeBackgroundMode(mode);
  const labels = {
    live: "Live",
    minimal: "Minimal",
    static: "Static"
  };

  document.querySelectorAll("[data-background-mode]").forEach((button) => {
    const active = button.dataset.backgroundMode === normalized;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  if ($("backgroundModeCurrent")) {
    $("backgroundModeCurrent").textContent = labels[normalized];
  }

  if ($("backgroundModeHelp")) {
    $("backgroundModeHelp").textContent =
      document.body.classList.contains("light-theme")
        ? "Crimson Silk is shown in dark mode. Your selected motion level is saved."
        : normalized === "live"
          ? "Live uses a slow drift. It pauses automatically when Edge is in the background."
          : normalized === "minimal"
            ? "Minimal keeps the silk folds moving gently."
            : "Static keeps the Crimson Silk look without continuous animation.";
  }
}

function applyBackgroundMode(mode, { persist = false, notify = false } = {}) {
  const normalized = normalizeBackgroundMode(mode);
  document.body.classList.remove(
    "background-live",
    "background-minimal",
    "background-static"
  );
  document.body.classList.add(`background-${normalized}`);

  if (persist) {
    localStorage.setItem(STORAGE.backgroundMode, normalized);
  }

  updateBackgroundModeUI(normalized);

  if (notify) {
    const labels = {
      live: "Live Crimson Silk",
      minimal: "Minimal Crimson Silk",
      static: "Static Crimson Silk"
    };
    showToast(`${labels[normalized]} enabled`);
  }
}

function restoreBackgroundMode() {
  applyBackgroundMode(
    normalizeBackgroundMode(localStorage.getItem(STORAGE.backgroundMode) || "live")
  );
}

function updateBackgroundVisibilityState() {
  document.body.classList.toggle("background-paused", document.hidden);
}

document.addEventListener("visibilitychange", updateBackgroundVisibilityState);
updateBackgroundVisibilityState();


let deskClockFormat = localStorage.getItem(STORAGE.clockFormat) === "24" ? "24" : "12";
let deskClockShowSeconds = localStorage.getItem(STORAGE.clockShowSeconds) !== "0";
let deskClockShowDate = localStorage.getItem(STORAGE.clockShowDate) !== "0";
let deskClockDeskModeActive = false;
let deskClockWakeLock = null;
let deskClockWakeRequested = true;
let deskClockLastMinuteKey = "";

function formatDeskClockTime(now = new Date()) {
  const hour24 = now.getHours();
  const minute = String(now.getMinutes()).padStart(2, "0");
  const second = String(now.getSeconds()).padStart(2, "0");

  if (deskClockFormat === "24") {
    return {
      main: `${String(hour24).padStart(2, "0")}:${minute}`,
      seconds: second,
      period: ""
    };
  }

  return {
    main: `${hour24 % 12 || 12}:${minute}`,
    seconds: second,
    period: hour24 >= 12 ? "PM" : "AM"
  };
}

function updateDeskClockBurnInShift(now = new Date()) {
  if (!deskClockDeskModeActive) return;
  const minuteKey = `${now.getHours()}:${now.getMinutes()}`;
  if (minuteKey === deskClockLastMinuteKey) return;
  deskClockLastMinuteKey = minuteKey;

  const shifts = [
    [-4, -3], [0, -4], [4, -3],
    [-5, 0], [0, 0], [5, 0],
    [-4, 3], [0, 4], [4, 3]
  ];
  const [x, y] = shifts[(now.getHours() * 60 + now.getMinutes()) % shifts.length];
  document.documentElement.style.setProperty("--desk-clock-shift-x", `${x}px`);
  document.documentElement.style.setProperty("--desk-clock-shift-y", `${y}px`);
}

function updateDeskClock() {
  if (!$("deskClockHoursMinutes")) return;

  const now = new Date();
  const value = formatDeskClockTime(now);
  $("deskClockHoursMinutes").textContent = value.main;
  $("deskClockSeconds").textContent = value.seconds;
  $("deskClockPeriod").textContent = value.period;
  $("deskClockSeconds").hidden = !deskClockShowSeconds;
  $("deskClockPeriod").hidden = deskClockFormat === "24";
  $("deskClockDate").hidden = !deskClockShowDate;
  $("deskClockDate").textContent = now.toLocaleDateString("en-PH", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });

  updateDeskClockBurnInShift(now);
}

function updateDeskClockControls() {
  document.querySelectorAll("[data-clock-format]").forEach((button) => {
    const active = button.dataset.clockFormat === deskClockFormat;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  $("deskClockSecondsToggle").checked = deskClockShowSeconds;
  $("deskClockDateToggle").checked = deskClockShowDate;

  const wakeButton = $("deskClockWakeButton");
  const supported = "wakeLock" in navigator;
  wakeButton.disabled = !supported;
  wakeButton.classList.toggle("active", Boolean(deskClockWakeLock));
  wakeButton.innerHTML = supported
    ? `${deskClockWakeLock ? "☀" : "○"} <span>${deskClockWakeLock ? "Awake" : "Keep awake"}</span>`
    : `○ <span>Wake lock unavailable</span>`;
}

async function releaseDeskClockWakeLock() {
  if (!deskClockWakeLock) return;
  const lock = deskClockWakeLock;
  deskClockWakeLock = null;
  try {
    await lock.release();
  } catch (error) {
    // The browser may already have released it.
  }
  updateDeskClockControls();
}

async function requestDeskClockWakeLock({ notify = false } = {}) {
  deskClockWakeRequested = true;

  if (!("wakeLock" in navigator)) {
    updateDeskClockControls();
    if (notify) showToast("Screen Wake Lock is unavailable in this browser");
    return false;
  }

  if (document.visibilityState !== "visible") return false;

  try {
    await releaseDeskClockWakeLock();
    deskClockWakeLock = await navigator.wakeLock.request("screen");
    deskClockWakeLock.addEventListener("release", () => {
      deskClockWakeLock = null;
      updateDeskClockControls();
    });
    updateDeskClockControls();
    if (notify) showToast("Screen will stay awake while Desk mode is active");
    return true;
  } catch (error) {
    deskClockWakeLock = null;
    updateDeskClockControls();
    if (notify) showToast("Edge did not allow Screen Wake Lock");
    return false;
  }
}

function setDeskClockFormat(format) {
  deskClockFormat = format === "24" ? "24" : "12";
  localStorage.setItem(STORAGE.clockFormat, deskClockFormat);
  updateDeskClockControls();
  updateDeskClock();
}

function setDeskClockShowSeconds(show) {
  deskClockShowSeconds = Boolean(show);
  localStorage.setItem(STORAGE.clockShowSeconds, deskClockShowSeconds ? "1" : "0");
  updateDeskClock();
}

function setDeskClockShowDate(show) {
  deskClockShowDate = Boolean(show);
  localStorage.setItem(STORAGE.clockShowDate, deskClockShowDate ? "1" : "0");
  updateDeskClock();
}

async function enterDeskClockMode() {
  if (deskClockDeskModeActive) return;

  openApp("clock");
  deskClockDeskModeActive = true;
  deskClockWakeRequested = true;
  document.documentElement.classList.add("desk-clock-mode");
  document.body.classList.add("desk-clock-mode");
  $("activeAppLabel").textContent = "Desk Clock";
  updateDeskClock();
  updateDeskClockControls();

  await requestDeskClockWakeLock();

  if (!isFullscreenActive()) {
    await enterBoxFullscreen();
  }
}

async function exitDeskClockMode({ exitFullscreen = true } = {}) {
  if (!deskClockDeskModeActive) return;

  deskClockDeskModeActive = false;
  deskClockWakeRequested = false;
  document.documentElement.classList.remove("desk-clock-mode");
  document.body.classList.remove("desk-clock-mode");
  document.documentElement.style.removeProperty("--desk-clock-shift-x");
  document.documentElement.style.removeProperty("--desk-clock-shift-y");
  deskClockLastMinuteKey = "";
  await releaseDeskClockWakeLock();

  if (exitFullscreen && isFullscreenActive()) {
    await exitBoxFullscreen();
  }

  $("activeAppLabel").textContent = "Desk Clock";
}

async function toggleDeskClockWakeLock() {
  if (!("wakeLock" in navigator)) {
    showToast("Screen Wake Lock is unavailable in this browser");
    return;
  }

  if (deskClockWakeLock) {
    deskClockWakeRequested = false;
    await releaseDeskClockWakeLock();
    showToast("Screen Wake Lock turned off");
    return;
  }

  deskClockWakeRequested = true;
  await requestDeskClockWakeLock({ notify: true });
}

function handleDeskClockVisibilityChange() {
  if (
    deskClockDeskModeActive &&
    deskClockWakeRequested &&
    document.visibilityState === "visible" &&
    !deskClockWakeLock
  ) {
    requestDeskClockWakeLock();
  }
}

document.addEventListener("visibilitychange", handleDeskClockVisibilityChange);

function setTimer(minutes) {
  clearInterval(timerInterval);
  timerInterval = null;
  timerRunning = false;
  selectedTimerMinutes = minutes;
  timerSeconds = minutes * 60;
  localStorage.setItem(STORAGE.timerMinutes, String(minutes));
  $("timerStartButton").textContent = "Start";
  $("timerStatus").textContent = "Ready when you are.";
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const minutes = Math.floor(timerSeconds / 60);
  const seconds = timerSeconds % 60;
  $("timerDisplay").textContent =
    `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function toggleTimer() {
  if (timerRunning) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerRunning = false;
    $("timerStartButton").textContent = "Resume";
    $("timerStatus").textContent = "Paused.";
    return;
  }

  timerRunning = true;
  $("timerStartButton").textContent = "Pause";
  $("timerStatus").textContent = "Focus session in progress.";

  timerInterval = setInterval(() => {
    timerSeconds -= 1;
    updateTimerDisplay();

    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      timerRunning = false;
      $("timerStartButton").textContent = "Start";
      $("timerStatus").textContent = "Session complete.";

      if (selectedTimerMinutes >= 20) {
        const total =
          Number(localStorage.getItem(STORAGE.focusTotal) || 0) +
          selectedTimerMinutes;
        localStorage.setItem(STORAGE.focusTotal, String(total));
      }

      timerSeconds = selectedTimerMinutes * 60;
      updateTimerDisplay();
      renderDashboard();
      renderInsights();
      showToast("Focus session complete");
    }
  }, 1000);
}

function runAssistant(action) {
  const response = $("assistantResponse");
  const open = tasks.filter((task) => !task.completed);
  const urgent = open.filter((task) => task.priority === "urgent");

  if (action === "summary") {
    const nextEvent = getUpcomingEvents()[0];
    response.textContent =
      `You have ${open.length} open task${open.length === 1 ? "" : "s"}, ` +
      `${urgent.length} urgent, and ${tasks.filter((task) => task.completed).length} completed.\n\n` +
      `Next event: ${nextEvent ? `${nextEvent.title} on ${nextEvent.date}` : "Nothing scheduled."}`;
  }

  if (action === "urgent") {
    response.textContent = urgent.length
      ? `Urgent tasks:\n${urgent.map((task) => `• ${task.text} — ${task.workspace}`).join("\n")}`
      : "You have no urgent open tasks.";
  }

  if (action === "workspace") {
    const lines = ["pharmacy", "clinic", "sk", "personal"].map((workspace) => {
      const workspaceOpen = open.filter((task) => task.workspace === workspace).length;
      return `• ${workspace}: ${workspaceOpen} open`;
    });

    response.textContent = `Workspace overview:\n${lines.join("\n")}`;
  }

  if (action === "notes") {
    const lines = getSelectedNoteLinesForTasks();

    if (!lines.length) {
      response.textContent = "Open a note and write one possible task per line, then try again.";
      return;
    }

    let added = 0;

    lines.forEach((line) => {
      const duplicate = tasks.some(
        (task) => task.text.toLowerCase() === line.toLowerCase()
      );

      if (!duplicate) {
        const timestamp = new Date().toISOString();
        tasks.unshift({
          id: Date.now() + Math.random(),
          text: line,
          details: "",
          dueDate: "",
          workspace: "personal",
          priority: "normal",
          completed: false,
          createdAt: timestamp,
          updatedAt: timestamp
        });
        added += 1;
      }
    });

    saveJSON(STORAGE.tasks, tasks);
    renderAll();
    response.textContent = added
      ? `Created ${added} task${added === 1 ? "" : "s"} from your notes.`
      : "Those note lines already exist as tasks.";
  }
}

document.querySelectorAll("[data-open-app]").forEach((button) => {
  button.addEventListener("click", () => openApp(button.dataset.openApp));
});

document.querySelectorAll("[data-favorites-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    favoritesFilter = button.dataset.favoritesFilter || "all";
    renderFavoritesHub();
  });
});

$("favoritesSearchInput").addEventListener("input", (event) => {
  favoritesSearchTerm = event.target.value.trim();
  renderFavoritesHub();
});

$("projectsSearchInput").addEventListener("input", (event) => {
  projectsSearchTerm = event.target.value.trim();
  renderProjectsHub();
});

$("projectsWorkspaceFilter").addEventListener("change", (event) => {
  projectsWorkspaceFilter = event.target.value;
  renderProjectsHub();
});

$("activitySearchInput").addEventListener("input", (event) => {
  activitySearchTerm = event.target.value.trim();
  renderActivityTimeline();
});

$("activityTypeFilter").addEventListener("change", (event) => {
  activityTypeFilter = event.target.value;
  renderActivityTimeline();
});

$("activityRangeFilter").addEventListener("change", (event) => {
  activityRangeFilter = event.target.value;
  renderActivityTimeline();
});

$("workspaceNewTaskButton").addEventListener("click", () => {
  createWorkspaceTask(selectedWorkspaceHub);
});

$("workspaceNewEventButton").addEventListener("click", () => {
  createWorkspaceEvent(selectedWorkspaceHub);
});

$("workspaceOpenTasksButton").addEventListener("click", () => {
  openWorkspaceTasks(selectedWorkspaceHub);
});

$("workspaceViewAllTasksButton").addEventListener("click", () => {
  openWorkspaceTasks(selectedWorkspaceHub);
});

$("workspaceOpenFinanceButton").addEventListener("click", () => {
  openWorkspaceFinance(selectedWorkspaceHub);
});

$("workspaceViewFinanceButton").addEventListener("click", () => {
  openWorkspaceFinance(selectedWorkspaceHub);
});

$("workspaceViewCalendarButton").addEventListener("click", () => {
  openApp("calendar");
});

$("workspaceViewProjectsButton").addEventListener("click", () => {
  projectsWorkspaceFilter = selectedWorkspaceHub;
  openApp("projects");
  renderProjectsHub();
});

$("weeklyReviewOpenTasksButton").addEventListener("click", () => openApp("tasks"));
$("weeklyReviewOpenCalendarButton").addEventListener("click", () => openApp("calendar"));
$("weeklyReviewOpenInsightsButton").addEventListener("click", () => openApp("insights"));
$("weeklyReviewQuickCaptureButton").addEventListener("click", () => openQuickCapture());
$("weeklyReviewOpenActivityButton").addEventListener("click", () => openApp("activity"));

$("weeklyReviewViewDoneTasksButton").addEventListener("click", () => {
  activeFilter = "done";
  document.querySelectorAll(".filter").forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === "done");
  });
  openApp("tasks");
  renderTasks();
});

$("weeklyReviewViewAttentionButton").addEventListener("click", () => {
  activeFilter = "open";
  document.querySelectorAll(".filter").forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === "open");
  });
  openApp("tasks");
  renderTasks();
});

$("weeklyReviewViewCalendarButton").addEventListener("click", () => openApp("calendar"));
$("weeklyReviewViewProjectsButton").addEventListener("click", () => openApp("projects"));
$("weeklyReviewViewWorkspacesButton").addEventListener("click", () => openApp("workspaces"));
$("weeklyReviewViewFinanceButton").addEventListener("click", () => openApp("finance"));
$("weeklyReviewViewVaultButton").addEventListener("click", () => openApp("documents"));

$("todayQuickCaptureButton").addEventListener("click", () => openQuickCapture());

$("todayNewTaskButton").addEventListener("click", () => {
  openApp("tasks");
  openTaskModal({
    text: "",
    workspace: "personal",
    priority: "normal",
    dueDate: getLocalDateKey(),
    status: "todo"
  }, "today");
});

$("todayNewEventButton").addEventListener("click", () => {
  openApp("calendar");
  selectCalendarDate(getLocalDateKey());
});

$("todayFocusButton").addEventListener("click", () => openApp("focus"));
$("todayOpenTasksButton").addEventListener("click", () => openApp("tasks"));
$("todayOpenCalendarButton").addEventListener("click", () => openApp("calendar"));

$("todayOpenOverdueButton").addEventListener("click", () => {
  activeFilter = "open";
  document.querySelectorAll(".filter").forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === "open");
  });
  openApp("tasks");
  renderTasks();
});

$("todayOpenWorkspacesButton").addEventListener("click", () => openApp("workspaces"));
$("todayOpenActivityButton").addEventListener("click", () => openApp("activity"));
$("todayOpenWeeklyReviewButton").addEventListener("click", () => openApp("weeklyreview"));

$("todayJournalButton").addEventListener("click", () => {
  openApp("journal");
  showJournalToday();
});

$("todayJournalCard").addEventListener("click", () => {
  openApp("journal");
  showJournalToday();
});

$("todayOurSpaceButton").addEventListener("click", () => openApp("ourspace"));

$("todayOurSpaceCard").addEventListener("click", () => {
  const planId = $("todayOurSpaceCard").dataset.planId;
  openApp("ourspace");
  if (planId) selectOurSpacePlan(planId);
});

$("agendaSearchInput").addEventListener("input", (event) => {
  agendaSearchTerm = event.target.value.trim();
  renderAgenda();
});

$("agendaTypeFilter").addEventListener("change", (event) => {
  agendaTypeFilter = event.target.value;
  renderAgenda();
});

$("agendaWorkspaceFilter").addEventListener("change", (event) => {
  agendaWorkspaceFilter = event.target.value;
  renderAgenda();
});

$("agendaRangeFilter").addEventListener("change", (event) => {
  agendaRangeDays = Number(event.target.value) || 14;
  renderAgenda();
});

$("agendaTodayButton").addEventListener("click", () => {
  agendaTypeFilter = "all";
  agendaWorkspaceFilter = "all";
  agendaSearchTerm = "";
  renderAgenda();
  const todayGroup = document.querySelector(`[data-agenda-group="${getLocalDateKey()}"]`);
  if (todayGroup) {
    todayGroup.scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    showToast("No dated items today");
  }
});

$("agendaQuickCaptureButton").addEventListener("click", () => openQuickCapture());
$("agendaCalendarButton").addEventListener("click", () => openApp("calendar"));

$("insightsRangeFilter").addEventListener("change", (event) => {
  insightsRangeDays = Number(event.target.value) || 30;
  renderInsights();
});

$("insightsWorkspaceFilter").addEventListener("change", (event) => {
  insightsWorkspaceFilter = event.target.value;
  renderInsights();
});

$("insightsWeeklyReviewButton").addEventListener("click", () => openApp("weeklyreview"));
$("insightsActivityButton").addEventListener("click", () => openApp("activity"));
$("insightsOpenWorkspacesButton").addEventListener("click", () => openApp("workspaces"));
$("insightsOpenGoalsButton").addEventListener("click", () => openApp("goals"));
$("insightsOpenRoutinesButton").addEventListener("click", () => openApp("routines"));
$("insightsOpenProjectsButton").addEventListener("click", () => openApp("projects"));
$("insightsOpenActivityButton").addEventListener("click", () => openApp("activity"));
$("insightsOpenFinanceButton").addEventListener("click", () => openApp("finance"));
$("insightsOpenAgendaButton").addEventListener("click", () => openApp("agenda"));


$("routinesSearchInput").addEventListener("input", (event) => {
  routineSearchTerm = event.target.value.trim();
  renderRoutinesList();
});

$("routinesWorkspaceFilter").addEventListener("change", (event) => {
  routineWorkspaceFilter = event.target.value;
  renderRoutinesList();
});

$("routinesStateFilter").addEventListener("change", (event) => {
  routineStateFilter = event.target.value;
  renderRoutinesList();
});

$("newRoutineButton").addEventListener("click", resetRoutineEditor);
$("resetRoutineButton").addEventListener("click", resetRoutineEditor);
$("deleteRoutineButton").addEventListener("click", deleteSelectedRoutine);

$("routineScheduleType").addEventListener("change", (event) => {
  const currentDays = getRoutineDayControlValues();
  setRoutineDayControls(event.target.value, currentDays);
});

document.querySelectorAll("[data-routine-day]").forEach((input) => {
  input.addEventListener("change", () => {
    if ($("routineScheduleType").value === "weekly" && input.checked) {
      document.querySelectorAll("[data-routine-day]").forEach((other) => {
        if (other !== input) other.checked = false;
      });
    }
  });
});

$("routineForm").addEventListener("submit", (event) => {
  event.preventDefault();
  saveRoutineFromEditor();
});

$("refreshRoutinesTodayButton").addEventListener("click", () => {
  ensureScheduledRoutineTasks({ silent: false });
  renderAll();
});

$("routineOpenTodayTaskButton").addEventListener("click", openSelectedRoutineTodayTask);
$("routineCompleteTodayButton").addEventListener("click", completeSelectedRoutineToday);

$("todayOpenRoutinesButton").addEventListener("click", () => openApp("routines"));
$("weeklyReviewViewRoutinesButton").addEventListener("click", () => openApp("routines"));

$("workspaceViewRoutinesButton").addEventListener("click", () => {
  routineWorkspaceFilter = selectedWorkspaceHub;
  openApp("routines");
  renderRoutinesHub();
});

$("goalsSearchInput").addEventListener("input", (event) => {
  goalSearchTerm = event.target.value.trim();
  renderGoalsList();
});

$("goalsWorkspaceFilter").addEventListener("change", (event) => {
  goalWorkspaceFilter = event.target.value;
  renderGoalsList();
});

$("goalsStatusFilter").addEventListener("change", (event) => {
  goalStatusFilter = event.target.value;
  renderGoalsList();
});

$("newGoalButton").addEventListener("click", resetGoalEditor);
$("resetGoalButton").addEventListener("click", resetGoalEditor);
$("deleteGoalButton").addEventListener("click", deleteSelectedGoal);

$("goalTaskSearchInput").addEventListener("input", (event) => {
  goalTaskPickerSearch = event.target.value.trim();
  renderGoalTaskPicker();
});

["goalWorkspace", "goalTargetDate", "goalBaseStatus", "goalPriority"].forEach((id) => {
  $(id).addEventListener("change", renderGoalEditorProgress);
});
["goalTitle", "goalDescription"].forEach((id) => {
  $(id).addEventListener("input", renderGoalEditorProgress);
});

$("addGoalMilestoneButton").addEventListener("click", addGoalMilestoneFromControls);
$("goalMilestoneText").addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  addGoalMilestoneFromControls();
});

$("goalForm").addEventListener("submit", (event) => {
  event.preventDefault();
  saveGoalFromEditor();
});

$("todayOpenGoalsButton").addEventListener("click", () => openApp("goals"));
$("todayGoalCard").addEventListener("click", () => {
  const goalId = $("todayGoalCard").dataset.goalId;
  openApp("goals");
  if (goalId) selectGoal(goalId);
});

$("weeklyReviewViewGoalsButton").addEventListener("click", () => openApp("goals"));

$("workspaceViewGoalsButton").addEventListener("click", () => {
  goalWorkspaceFilter = selectedWorkspaceHub;
  openApp("goals");
  renderGoalsHub();
});

$("projectCreateForm").addEventListener("submit", (event) => {
  event.preventDefault();
  startProjectWithFirstTask(
    $("projectCreateName").value,
    $("projectCreateWorkspace").value
  );
});

$("projectAddTaskButton").addEventListener("click", () => {
  const project = getProjectRecordByName(selectedProjectName);
  if (!project) return;
  startProjectWithFirstTask(project.name, project.workspaces[0] || "personal");
});

$("projectRenameButton").addEventListener("click", renameSelectedProject);
$("projectRemoveButton").addEventListener("click", clearSelectedProject);

$("projectOpenTasksButton").addEventListener("click", () => {
  if (!selectedProjectName) return;
  activeTaskProjectFilter = selectedProjectName;
  openApp("tasks");
  renderTasks();
});

$("launcherButton").addEventListener("click", toggleMobileMoreMenu);
$("mobileMoreButton").addEventListener("click", toggleMobileMoreMenu);
$("dockMoreButton").addEventListener("click", toggleMobileMoreMenu);
updateMobileNavigation(mobileActiveApp);
updateDockNavigation(mobileActiveApp);

$("closeLauncherButton").addEventListener("click", closeLauncher);

document.querySelectorAll("[data-view-mode-option]").forEach((button) => {
  button.addEventListener("click", () => {
    setViewModePreference(button.dataset.viewModeOption);
  });
});

document.querySelectorAll("[data-background-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    applyBackgroundMode(button.dataset.backgroundMode, {
      persist: true,
      notify: true
    });
  });
});

$("fullscreenButton").addEventListener("click", toggleBoxFullscreen);
$("launcherFullscreenButton").addEventListener("click", toggleBoxFullscreen);
$("fullscreenFallbackExitButton").addEventListener("click", exitBoxFullscreen);

document.addEventListener("fullscreenchange", handleFullscreenChange);
document.addEventListener("webkitfullscreenchange", handleFullscreenChange);

document.querySelectorAll("[data-clock-format]").forEach((button) => {
  button.addEventListener("click", () => setDeskClockFormat(button.dataset.clockFormat));
});

$("deskClockSecondsToggle").addEventListener("change", (event) => {
  setDeskClockShowSeconds(event.currentTarget.checked);
});

$("deskClockDateToggle").addEventListener("change", (event) => {
  setDeskClockShowDate(event.currentTarget.checked);
});

$("deskClockDeskModeButton").addEventListener("click", enterDeskClockMode);
$("deskClockExitButton").addEventListener("click", () => exitDeskClockMode());
$("deskClockWakeButton").addEventListener("click", toggleDeskClockWakeLock);

$("workspaceSettings").addEventListener("click", () => {
  $("prefTheme").value = document.body.classList.contains("light-theme") ? "light" : "dark";
  $("prefLayout").value = getViewModePreference();
  $("prefMotion").value = normalizeBackgroundMode(localStorage.getItem(STORAGE.backgroundMode) || "live");
  $("workspacePreferences").showModal();
});

$("prefTheme").addEventListener("change", event => {
  localStorage.setItem(STORAGE.theme, event.target.value);
  restoreTheme();
  restoreBackgroundMode();
});
$("prefLayout").addEventListener("change", event => setViewModePreference(event.target.value));
$("prefMotion").addEventListener("change", event => applyBackgroundMode(event.target.value, {persist: true}));

$("workspaceRefresh").addEventListener("click", async event => {
  const button = event.currentTarget;
  if (button.disabled) return;
  if (!window.BoxCloud?.isReady()) {
    showToast("Sign in to refresh tasks and notes from your other devices.");
    return;
  }
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    const result = await window.BoxCloud.refreshTasksAndNotes();
    if (result.error) throw result.error;
    showToast(result.pending ? "Tasks or notes still waiting to sync." : "Tasks and notes are up to date.");
  } catch {
    showToast("Couldn’t refresh tasks and notes. Check your connection and try again.");
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
});

$("themeButton").addEventListener("click", () => {
  document.body.classList.toggle("light-theme");
  localStorage.setItem(
    STORAGE.theme,
    document.body.classList.contains("light-theme") ? "light" : "dark"
  );
  restoreTheme();
  restoreBackgroundMode();
});

$("mobileCommandButton").addEventListener("click", () => openCommandPalette());
$("closeCommandPaletteButton").addEventListener("click", closeCommandPalette);

$("commandPaletteInput").addEventListener("input", () => {
  commandPaletteActiveIndex = 0;
  renderCommandPalette();
});

$("commandPaletteOverlay").addEventListener("pointerdown", (event) => {
  if (event.target === $("commandPaletteOverlay")) closeCommandPalette();
});

$("quickCaptureButton").addEventListener("click", () => openQuickCapture());
$("mobileQuickCaptureButton").addEventListener("click", () => openQuickCapture());
$("closeQuickCaptureButton").addEventListener("click", closeQuickCapture);
$("cancelQuickCaptureButton").addEventListener("click", closeQuickCapture);

document.querySelectorAll("[data-capture-destination]").forEach((button) => {
  button.addEventListener("click", () => {
    setQuickCaptureDestination(button.dataset.captureDestination);
  });
});

$("quickCaptureText").addEventListener("input", () =>
  updateQuickAdd("quickCaptureText", "quickCaptureTaskDate", "quickCaptureTaskPreview"));
$("quickCaptureTaskDate").addEventListener("input", () =>
  updateQuickAdd("quickCaptureText", "quickCaptureTaskDate", "quickCaptureTaskPreview", "date"));
$("quickCaptureTaskDetails").addEventListener("click", () => {
  const values = quickAddTaskFields("quickCaptureText", "quickCaptureTaskDate", "quickCaptureWorkspace",
    "quickCapturePriority", "quickCaptureProject");
  if (!values.text) { $("quickCaptureText").focus(); return; }
  closeQuickCapture();
  openTaskModal({ ...values, tags: ["quick-capture"] }, "quick-capture");
});

$("quickCaptureForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("saveQuickCaptureButton").disabled = true;
  try {
    const saved = await saveQuickCapture();
    if (saved) closeQuickCapture();
  } finally {
    $("saveQuickCaptureButton").disabled = false;
  }
});

$("quickCaptureOverlay").addEventListener("pointerdown", (event) => {
  if (event.target === $("quickCaptureOverlay")) closeQuickCapture();
});

document.addEventListener("keydown", (event) => {
  const commandShortcut =
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    event.key.toLocaleLowerCase() === "k";

  if (commandShortcut) {
    event.preventDefault();
    if (isCommandPaletteOpen()) closeCommandPalette();
    else openCommandPalette();
    return;
  }

  if (isCommandPaletteOpen()) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveCommandPaletteSelection(1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveCommandPaletteSelection(-1);
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      runCommandPaletteItem();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeCommandPalette();
      return;
    }
  }

  const shortcut =
    (event.ctrlKey || event.metaKey) &&
    event.shiftKey &&
    event.code === "Space";

  if (shortcut) {
    event.preventDefault();
    if ($("quickCaptureOverlay").classList.contains("open")) {
      closeQuickCapture();
    } else {
      openQuickCapture();
    }
    return;
  }

  if (
    event.key === "Escape" &&
    $("quickCaptureOverlay").classList.contains("open")
  ) {
    event.preventDefault();
    closeQuickCapture();
  }
});

bindQuickAddForm("quickTaskForm", "quickTaskInput", "quickTaskDate", "quickTaskPreview",
  "quickTaskWorkspace", "quickTaskPriority", "quickTaskDetails", "quick");
bindQuickAddForm("taskForm", "taskInput", "taskQuickDate", "taskQuickPreview",
  "taskWorkspace", "taskPriority", "taskQuickDetails", "tasks");

document.querySelectorAll("[data-template-task]").forEach((button) => {
  button.addEventListener("click", () => {
    openTaskModal({
      text: button.dataset.templateTask,
      workspace: button.dataset.templateWorkspace,
      priority: "important"
    }, "template");
  });
});

$("addTaskChecklistItemButton").addEventListener("click", addTaskModalChecklistItem);
$("closeTaskChecklistFileModalButton").addEventListener("click", closeTaskChecklistFileModal);
$("cancelTaskChecklistFileButton").addEventListener("click", closeTaskChecklistFileModal);
$("refreshTaskChecklistFilesButton").addEventListener("click", async () => {
  await loadDocuments({ silent: true });
  populateTaskChecklistUploadFolders();
  renderTaskChecklistFilePicker();
});
$("taskChecklistFileSearch").addEventListener("input", (event) => {
  taskChecklistFileSearchTerm = event.target.value.trim();
  renderTaskChecklistFilePicker();
});
$("uploadTaskChecklistFileButton").addEventListener("click", uploadTaskChecklistFile);
$("taskChecklistFileModal").addEventListener("pointerdown", (event) => {
  if (event.target === $("taskChecklistFileModal")) closeTaskChecklistFileModal();
});

$("taskModalStatus").addEventListener("change", updateTaskFollowUpControls);

$("taskModalForm").addEventListener("submit", (event) => {
  event.preventDefault();

  const recurrenceType = $("taskModalRecurrence").value;
  const recurrenceDays = getTaskModalCustomDays();
  if (recurrenceType === "custom" && !recurrenceDays.length) {
    showToast("Select at least one repeat day");
    return;
  }

  const existingTask = editingTaskId === null
    ? null
    : tasks.find((task) => String(task.id) === String(editingTaskId));

  if ($("taskModalStatus").value === "waiting" && existingTask?.status !== "waiting" &&
      !normalizeTaskFollowUpDate($("taskModalFollowUpDate").value)) {
    showToast("Choose a follow-up date for this task");
    $("taskModalFollowUpDate").focus();
    return;
  }

  const values = {
    text: $("taskModalTitle").value,
    details: $("taskModalDetails").value,
    dueDate: $("taskModalDueDate").value,
    workspace: $("taskModalWorkspace").value,
    priority: $("taskModalPriority").value,
    project: $("taskModalProject").value,
    status: $("taskModalStatus").value,
    followUpDate: $("taskModalFollowUpDate").value,
    tags: normalizeTaskTags($("taskModalTags").value),
    subtasks: normalizeTaskSubtasks(taskDraftSubtasks),
    recurrence: { type: recurrenceType, days: recurrenceDays }
  };

  const wasEditing = editingTaskId !== null;
  const saved = wasEditing
    ? updateTask(editingTaskId, values)
    : createTask(values);

  if (!saved) return;

  if (!wasEditing && pendingTaskSource === "quick") {
    $("quickTaskInput").value = "";
    updateQuickAdd("quickTaskInput", "quickTaskDate", "quickTaskPreview", "reset");
  }

  if (!wasEditing && pendingTaskSource === "tasks") {
    $("taskInput").value = "";
    updateQuickAdd("taskInput", "taskQuickDate", "taskQuickPreview", "reset");
  }

  if (!wasEditing && pendingTaskSource === "project") {
    selectedProjectName = String(values.project || "").trim();
    if ($("projectCreateName")) $("projectCreateName").value = "";
  }

  closeTaskModal();
  if (!wasEditing && selectedProjectName) renderProjectsHub();
  showToast(wasEditing ? "Task updated" : "Task added");
});

$("closeTaskModalButton").addEventListener("click", closeTaskModal);
$("cancelTaskModalButton").addEventListener("click", closeTaskModal);

$("taskModal").addEventListener("pointerdown", (event) => {
  if (event.target === $("taskModal")) closeTaskModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;

  if ($("taskChecklistFileModal").classList.contains("open")) {
    closeTaskChecklistFileModal();
    return;
  }

  if ($("taskModal").classList.contains("open")) {
    closeTaskModal();
    return;
  }

  if (boxFullscreenFallbackActive) {
    exitBoxFullscreen();
  }
});

document.querySelectorAll(".filter").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    activeFilter = button.dataset.filter;
    renderTasks();
  });
});

$("workspaceFilter").addEventListener("change", (event) => {
  activeWorkspaceFilter = event.target.value;
  renderTasks();
});

$("taskTagFilter").addEventListener("change", (event) => {
  activeTaskTagFilter = event.target.value;
  renderTasks();
});

$("taskProjectFilter").addEventListener("change", (event) => {
  activeTaskProjectFilter = event.target.value;
  renderTasks();
});

$("taskListViewButton").addEventListener("click", () => setTaskViewMode("list"));
$("taskKanbanViewButton").addEventListener("click", () => setTaskViewMode("kanban"));
$("taskModalRecurrence").addEventListener("change", updateTaskRecurrenceControls);

$("globalSearch").addEventListener("focus", (event) => {
  const initialQuery = event.target.value.trim();
  openCommandPalette(initialQuery);
  event.target.blur();
});

$("globalSearch").addEventListener("click", (event) => {
  openCommandPalette(event.target.value.trim());
});

$("calendarTodayButton").addEventListener("click", () => {
  const today = new Date();
  shownMonth = today.getMonth();
  shownYear = today.getFullYear();
  renderCalendar();
  selectCalendarDate(getLocalDateKey());
});

$("previousMonth").addEventListener("click", () => {
  shownMonth -= 1;
  if (shownMonth < 0) {
    shownMonth = 11;
    shownYear -= 1;
  }
  renderCalendar();
});

$("nextMonth").addEventListener("click", () => {
  shownMonth += 1;
  if (shownMonth > 11) {
    shownMonth = 0;
    shownYear += 1;
  }
  renderCalendar();
});

$("eventForm").addEventListener("submit", (event) => {
  event.preventDefault();

  events.push({
    id: Date.now() + Math.random(),
    title: $("eventTitle").value.trim(),
    date: $("eventDate").value,
    workspace: $("eventWorkspace").value
  });

  saveJSON(STORAGE.events, events);
  $("eventTitle").value = "";
  $("eventDate").value = "";
  renderAll();
  showToast("Event saved");
});

initializeNoteItems();
initializeNotesListCollapse();
window.addEventListener("boxcloudnotesaved", (event) => {
  const data = event.detail || {};
  const owner = String(data.userId || "");
  const known = localStorage.getItem(STORAGE.notesAccountId) || "";
  if (owner && (!known || known === owner) &&
      data.content === localStorage.getItem(STORAGE.notes)) {
    if (!known) localStorage.setItem(STORAGE.notesAccountId, owner);
    localStorage.removeItem(STORAGE.notesPendingSync);
    updateNotesSaveStatus();
  }
});

$("dashboardStickyNote").addEventListener("click", () => {
  const noteId = $("dashboardStickyNote").dataset.noteId;
  openApp("notes");
  if (noteId) selectNoteItem(noteId);
});

$("dashboardOurSpacePlan").addEventListener("click", () => {
  const planId = $("dashboardOurSpacePlan").dataset.planId;
  openApp("ourspace");
  if (planId) selectOurSpacePlan(planId);
});

$("notesLibraryView").addEventListener("change", (event) => {
  notesLibraryView = event.target.value;
  selectedNoteId = null;
  renderNotesCenter();
});
$("notesFolderFilter").addEventListener("change", (event) => {
  selectedNotesFolderId = event.target.value;
  selectedNoteId = null;
  renderNotesCenter();
});
$("notesAddFolderButton").addEventListener("click", createNotesFolder);
$("notesRenameFolderButton").addEventListener("click", renameNotesFolder);
$("notesRemoveFolderButton").addEventListener("click", removeNotesFolder);
$("noteFolderAssign").addEventListener("change", (event) => changeSelectedNoteFolder(event.target.value));
$("notePinButton").addEventListener("click", toggleNotePin);
$("noteArchiveButton").addEventListener("click", toggleNoteArchive);
$("noteRestoreButton").addEventListener("click", restoreNoteFromTrash);
$("notesAttachmentUploadButton").addEventListener("click", uploadNotesAttachments);
$("notesVaultAttachButton").addEventListener("click", linkExistingNotesVaultFile);
$("notesVaultRefreshButton").addEventListener("click", () => loadNotesVaultCatalog({ force: true }));
window.addEventListener("boxcloudstatus", (event) => {
  const owner = event.detail?.session?.user?.id || "";
  if (owner !== notesVaultCatalogOwner) {
    notesVaultCatalogOwner = owner;
    notesVaultCatalog = [];
    notesVaultCatalogAt = 0;
    renderNotesAttachmentPicker();
  }
  if (isAppWindowOpen("notes")) renderNotesProAttachments();
});
$("notesSidebarToggle").addEventListener("click", () => setNotesListCollapsed(true));
$("notesSidebarRestore").addEventListener("click", () => setNotesListCollapsed(false));
$("newNoteButton").addEventListener("click", createNewNoteItem);
$("resetStickyLayoutButton").addEventListener("click", resetStickyNoteLayoutsForCurrentMode);
$("notesSearchInput").addEventListener("input", (event) => {
  notesSearchTerm = event.target.value.trim();
  renderNotesList();
});
["noteTitle", "noteContent"].forEach((id) => {
  $(id).addEventListener("input", updateSelectedNoteFromEditor);
});
$("noteSticky").addEventListener("change", updateSelectedNoteFromEditor);
$("deleteNoteButton").addEventListener("click", deleteSelectedNoteItem);
document.querySelectorAll("#noteFormattingToolbar [data-note-format]").forEach((button) => {
  button.addEventListener("click", () => applyNoteFormatting(button.dataset.noteFormat));
});
$("notePreviewToggle").addEventListener("click", () => {
  if (!getSelectedNoteItem()) return;
  notePreviewActive = !notePreviewActive;
  updateNotePreviewVisibility();
  renderNotesInlineChecklist();
});
$("noteMarkdownPreview").addEventListener("change", updateNoteChecklistFromPreview);
$("noteContent").addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    const key = event.key.toLowerCase();
    if (key === "b" || key === "i") {
      event.preventDefault();
      applyNoteFormatting(key === "b" ? "bold" : "italic");
      return;
    }
  }
  handleNoteListEnter(event);
});

renderNotesCenter();

$("financeForm").addEventListener("submit", (event) => {
  event.preventDefault();

  financeEntries.unshift({
    id: Date.now() + Math.random(),
    description: $("financeDescription").value.trim(),
    amount: Number($("financeAmount").value),
    type: $("financeType").value,
    workspace: $("financeWorkspace").value,
    createdAt: new Date().toISOString()
  });

  saveJSON(STORAGE.finance, financeEntries);
  $("financeDescription").value = "";
  $("financeAmount").value = "";
  renderFinance();
  renderActivityTimeline();
  renderWorkspacesHub();
  showToast("Finance entry saved");
});

document.querySelectorAll(".preset").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".preset").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    setTimer(Number(button.dataset.minutes));
  });
});

$("timerStartButton").addEventListener("click", toggleTimer);
$("timerResetButton").addEventListener("click", () => setTimer(selectedTimerMinutes));

document.querySelectorAll("[data-assistant-action]").forEach((button) => {
  button.addEventListener("click", () => runAssistant(button.dataset.assistantAction));
});


document.querySelectorAll(".document-sidebar > .document-folder").forEach((button) => {
  button.addEventListener("click", () => {
    selectDocumentFolder(button.dataset.documentFolder);
  });
});

$("addDocumentFolderButton").addEventListener("click", openDocumentFolderModal);
$("closeDocumentFolderModalButton").addEventListener("click", closeDocumentFolderModal);
$("cancelDocumentFolderButton").addEventListener("click", closeDocumentFolderModal);

$("documentFolderModal").addEventListener("pointerdown", (event) => {
  if (event.target === $("documentFolderModal")) closeDocumentFolderModal();
});

$("documentFolderForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const folderName = normalizeFolderName($("documentFolderName").value);
  const saveButton = $("saveDocumentFolderButton");
  const duplicate = getAllDocumentFolderNames().some(
    (name) => name.toLocaleLowerCase() === folderName.toLocaleLowerCase()
  );

  if (!folderName) {
    setDocumentUploadStatus("Enter a folder name.", "error");
    $("documentFolderName").focus();
    return;
  }

  if (duplicate) {
    setDocumentUploadStatus(`A folder named “${folderName}” already exists.`, "error");
    $("documentFolderName").focus();
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = "Creating…";
  const result = await window.BoxCloud.createDocumentFolder(folderName);
  saveButton.disabled = false;
  saveButton.textContent = "Create folder";

  if (result.error) {
    setDocumentUploadStatus(result.error.message, "error");
    return;
  }

  documentFolders.push(result.data);
  activeDocumentFolder = result.data.name;
  closeDocumentFolderModal();
  renderDocuments();
  $("documentUploadFolder").value = result.data.name;
  setDocumentUploadStatus(`Folder “${result.data.name}” created.`, "success");
  showToast("Folder created");
});

$("closeDocumentDetailsModalButton").addEventListener("click", closeDocumentDetailsModal);
$("cancelDocumentDetailsButton").addEventListener("click", closeDocumentDetailsModal);

$("documentDetailsModal").addEventListener("pointerdown", (event) => {
  if (event.target === $("documentDetailsModal")) closeDocumentDetailsModal();
});

$("documentDetailsInput").addEventListener("input", updateDocumentDetailsCharacterCount);

$("documentDetailsForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const documentId = $("documentDetailsId").value;
  const documentItem = documents.find((item) => String(item.id) === String(documentId));
  if (!documentItem) {
    closeDocumentDetailsModal();
    setDocumentUploadStatus("The selected document could not be found.", "error");
    return;
  }

  const metadata = {
    details: $("documentDetailsInput").value.trim(),
    expiryDate: $("documentDetailsExpiryDate").value,
    reminderDays: Number($("documentDetailsReminderDays").value || 30),
    tags: normalizeDocumentTagInput($("documentDetailsTags").value),
    linkedTaskIds: getSelectedOptionValues($("documentDetailsTaskLinks")),
    linkedEventIds: getSelectedOptionValues($("documentDetailsEventLinks"))
  };
  const saveButton = $("saveDocumentDetailsButton");
  saveButton.disabled = true;
  saveButton.textContent = "Saving…";

  const result = await window.BoxCloud.updateDocumentMetadata(documentId, metadata);

  saveButton.disabled = false;
  saveButton.textContent = "Save changes";

  if (result.error) {
    setDocumentUploadStatus(result.error.message, "error");
    return;
  }

  documentItem.details = result.data?.details || "";
  documentItem.expiry_date = result.data?.expiry_date || null;
  documentItem.reminder_days = result.data?.reminder_days ?? 30;
  documentItem.tags = result.data?.tags || [];
  documentItem.linked_task_ids = result.data?.linked_task_ids || [];
  documentItem.linked_event_ids = result.data?.linked_event_ids || [];
  documentItem.updated_at = result.data?.updated_at || new Date().toISOString();
  closeDocumentDetailsModal();
  renderTasks();
  renderEvents();
  renderDocuments();
  setDocumentUploadStatus("Document information saved.", "success");
  showToast("Document information saved");
});

$("closeDocumentPreviewButton").addEventListener("click", closeDocumentPreview);
$("documentPreviewModal").addEventListener("pointerdown", (event) => {
  if (event.target === $("documentPreviewModal")) closeDocumentPreview();
});
$("openDocumentExternallyButton").addEventListener("click", async () => {
  if (!previewDocumentItem) return;
  if (!previewDocumentSignedUrl) {
    const result = await window.BoxCloud.createDocumentUrl(previewDocumentItem.storage_path, 600);
    previewDocumentSignedUrl = result.data?.signedUrl || result.data?.signedURL || "";
  }
  if (previewDocumentSignedUrl) window.open(previewDocumentSignedUrl, "_blank", "noopener");
});
$("downloadPreviewDocumentButton").addEventListener("click", () => {
  if (previewDocumentItem) {
    downloadStoredDocument(previewDocumentItem, $("downloadPreviewDocumentButton"));
  }
});
$("previewDocumentVersionsButton").addEventListener("click", () => {
  if (previewDocumentItem) {
    const documentItem = previewDocumentItem;
    closeDocumentPreview();
    openDocumentVersionModal(documentItem);
  }
});
$("openDocumentSmartToolsButton").addEventListener("click", () => {
  if (previewDocumentItem) openDocumentSmartTools(previewDocumentItem);
});
$("closeDocumentSmartToolsButton").addEventListener("click", closeDocumentSmartTools);
$("documentSmartToolsModal").addEventListener("pointerdown", (event) => {
  if (event.target === $("documentSmartToolsModal")) closeDocumentSmartTools();
});
$("extractDocumentTextButton").addEventListener("click", () => extractCurrentSmartDocument());
$("refreshDocumentTextButton").addEventListener("click", () => extractCurrentSmartDocument({ force: true }));
$("clearDocumentTextCacheButton").addEventListener("click", clearCurrentSmartDocumentCache);
$("documentSmartSearch").addEventListener("input", () => updateSmartDocumentSearch());
$("documentSmartPreviousMatch").addEventListener("click", () => showSmartDocumentSearchMatch(-1));
$("documentSmartNextMatch").addEventListener("click", () => showSmartDocumentSearchMatch(1));
$("documentSmartText").addEventListener("select", updateSmartSelectionStats);
$("documentSmartText").addEventListener("pointerup", updateSmartSelectionStats);
$("documentSmartText").addEventListener("keyup", updateSmartSelectionStats);
$("copySelectedDocumentTextButton").addEventListener("click", copySelectedSmartText);
$("copyAllDocumentTextButton").addEventListener("click", copyAllSmartText);
$("createTaskFromDocumentTextButton").addEventListener("click", createTaskFromSmartText);
$("createEventFromDocumentTextButton").addEventListener("click", prepareEventFromSmartText);
$("copyDocumentForChatGPTButton").addEventListener("click", copySmartPromptForChatGPT);
$("exportDocumentTextReportButton").addEventListener("click", exportSmartDocumentReport);
$("clearDocumentLinkFilterButton").addEventListener("click", clearDocumentLinkFilter);

$("closeDocumentVersionModalButton").addEventListener("click", closeDocumentVersionModal);
$("documentVersionModal").addEventListener("pointerdown", (event) => {
  if (event.target === $("documentVersionModal")) closeDocumentVersionModal();
});
$("chooseDocumentVersionButton").addEventListener("click", () => $("documentVersionFile").click());
$("documentVersionFile").addEventListener("change", () => {
  const file = $("documentVersionFile").files?.[0];
  $("documentVersionSelection").textContent = file
    ? `${file.name} · ${formatBytes(file.size)}`
    : "Choose one replacement file, up to 25 MB.";
  $("uploadDocumentVersionButton").disabled = !file;
});
$("documentVersionUploadForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await uploadNewDocumentVersion();
});
$("refreshDocumentVersionsButton").addEventListener("click", loadDocumentVersions);
$("previewCurrentVersionButton").addEventListener("click", () => {
  if (versionDocumentItem) {
    const documentItem = versionDocumentItem;
    closeDocumentVersionModal();
    openDocumentPreview(documentItem);
  }
});
$("documentGridViewButton").addEventListener("click", () => {
  documentViewMode = "grid";
  localStorage.setItem(STORAGE.documentView, documentViewMode);
  renderDocuments();
});
$("documentListViewButton").addEventListener("click", () => {
  documentViewMode = "list";
  localStorage.setItem(STORAGE.documentView, documentViewMode);
  renderDocuments();
});

$("documentSearch").addEventListener("input", (event) => {
  documentSearchTerm = event.target.value.trim();
  renderDocuments();
});

$("documentSort").addEventListener("change", renderDocuments);
$("documentComplianceFilter").addEventListener("change", (event) => {
  documentComplianceFilter = event.target.value;
  renderDocuments();
});
$("showAttentionDocumentsButton").addEventListener("click", () => {
  documentComplianceFilter = "attention";
  $("documentComplianceFilter").value = "attention";
  activeDocumentFolder = "all";
  renderDocuments();
});

$("refreshDocumentsButton").addEventListener("click", () => {
  loadDocuments();
});

$("documentSignInButton").addEventListener("click", openAuthOverlay);

$("chooseDocumentFilesButton").addEventListener("click", () => {
  if (!window.BoxCloud?.isReady()) {
    openAuthOverlay();
    return;
  }

  $("documentFiles").click();
});

$("documentFiles").addEventListener("change", () => {
  const files = Array.from($("documentFiles").files || []);
  const label = files.length
    ? files.length === 1
      ? `${files[0].name} · ${formatBytes(files[0].size)}`
      : `${files.length} files selected · ${formatBytes(
          files.reduce((sum, file) => sum + file.size, 0)
        )}`
    : "Choose one or more files, up to 25 MB each.";

  $("documentFileSelection").textContent = label;
  updateDocumentAccessUI();
});

$("documentUploadForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await uploadSelectedDocuments();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;

  if ($("documentSmartToolsModal").classList.contains("open")) {
    closeDocumentSmartTools();
  } else if ($("documentVersionModal").classList.contains("open")) {
    closeDocumentVersionModal();
  } else if ($("documentPreviewModal").classList.contains("open")) {
    closeDocumentPreview();
  } else if ($("documentDetailsModal").classList.contains("open")) {
    closeDocumentDetailsModal();
  } else if ($("documentFolderModal").classList.contains("open")) {
    closeDocumentFolderModal();
  }
});





$("ourSpaceHeroNext").addEventListener("click", () => {
  const planId = $("ourSpaceHeroNext").dataset.planId;
  if (planId) selectOurSpacePlan(planId);
});

$("newOurSpacePlanButton").addEventListener("click", () => {
  resetOurSpaceEditor();
  $("ourSpaceTitle").focus();
});
$("saveOurSpacePlanButton").addEventListener("click", saveOurSpacePlanFromEditor);
$("deleteOurSpacePlanButton").addEventListener("click", deleteSelectedOurSpacePlan);
$("addOurSpaceChecklistButton").addEventListener("click", () => addOurSpaceChecklistItem());
$("addOurSpaceLinkButton").addEventListener("click", addOurSpaceLink);
$("attachOurSpaceDocumentButton").addEventListener("click", attachSelectedOurSpaceDocument);
$("ourSpaceChooseDeviceFilesButton").addEventListener("click", () => {
  if (!window.BoxCloud?.isReady()) {
    setOurSpaceDirectUploadStatus("Sign in before attaching private files.", "error");
    openAuthOverlay();
    return;
  }
  $("ourSpaceDeviceFileInput").click();
});
$("ourSpaceDeviceFileInput").addEventListener("change", uploadOurSpaceFilesFromDevice);
$("ourSpaceStatus").addEventListener("change", updateOurSpaceMemoryVisibility);
$("ourSpaceCreateTaskButton").addEventListener("click", createTaskFromOurSpacePlan);
$("ourSpaceAddCalendarButton").addEventListener("click", addOurSpacePlanToCalendar);
$("ourSpaceArchiveButton").addEventListener("click", markSelectedOurSpacePlanDone);
$("ourSpaceSearchInput").addEventListener("input", (event) => {
  ourSpaceSearchTerm = event.target.value.trim();
  renderOurSpacePlanList();
});
$("ourSpaceCategoryFilter").addEventListener("change", (event) => {
  ourSpaceCategoryFilter = event.target.value;
  renderOurSpacePlanList();
});
$("ourSpaceStatusFilter").addEventListener("change", (event) => {
  ourSpaceStatusFilter = event.target.value;
  updateOurSpaceSidebarHeading();
  renderOurSpacePlanList();
});
$("ourSpaceFavoritesOnly").addEventListener("change", (event) => {
  ourSpaceFavoritesOnly = event.target.checked;
  renderOurSpacePlanList();
});
$("clearOurSpaceFiltersButton").addEventListener("click", clearOurSpaceFilters);
document.querySelectorAll("[data-our-space-quick-filter]").forEach((button) => {
  button.addEventListener("click", () => applyOurSpaceQuickFilter(button.dataset.ourSpaceQuickFilter));
});

$('newJournalEntryButton').addEventListener('click', newJournalEntry);
$('journalTodayButton').addEventListener('click', showJournalToday);
$('clearJournalFiltersButton').addEventListener('click', clearJournalFilters);
$('exportJournalRangeButton').addEventListener('click', exportFilteredJournalEntries);
$('saveJournalEntryButton').addEventListener('click', saveJournalEntryFromEditor);
$('deleteJournalEntryButton').addEventListener('click', deleteSelectedJournalEntry);
$('exportJournalEntryButton').addEventListener('click', exportSelectedJournalEntry);
$('previousJournalEntryButton').addEventListener('click', () => navigateJournalEntry('previous'));
$('nextJournalEntryButton').addEventListener('click', () => navigateJournalEntry('next'));
$('journalFocusModeButton').addEventListener('click', toggleJournalFocusMode);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && journalFocusMode) {
    event.preventDefault();
    exitJournalFocusMode();
  }
});
$('journalSearchInput').addEventListener('input', (event) => {
  journalSearchTerm = event.target.value.trim();
  renderJournalEntryList();
  updateJournalNavigation();
});
$('journalFavoritesOnly').addEventListener('change', (event) => {
  journalFavoritesOnly = event.target.checked;
  renderJournalEntryList();
  updateJournalNavigation();
});
$('journalDateFrom').addEventListener('change', (event) => {
  journalDateFrom = event.target.value;
  renderJournalEntryList();
  updateJournalNavigation();
});
$('journalDateTo').addEventListener('change', (event) => {
  journalDateTo = event.target.value;
  renderJournalEntryList();
  updateJournalNavigation();
});
['journalEntryDate', 'journalEntryTitle', 'journalEntryContent', 'journalEntryTags']
  .forEach((id) => $(id).addEventListener('input', markJournalEditorDirty));
$('journalEntryFavorite').addEventListener('change', markJournalEditorDirty);
document.querySelector('[data-app-window="journal"] .close-button')
  ?.addEventListener('click', exitJournalFocusMode);


$("newTemplateButton").addEventListener("click", createNewCustomTemplate);
$("templateSearch").addEventListener("input", (event) => {
  templateSearchTerm = event.target.value.trim();
  renderTemplateLibrary();
});
$("templateCategoryFilter").addEventListener("change", (event) => {
  templateCategoryFilter = event.target.value;
  renderTemplateLibrary();
});
$("saveTemplateButton").addEventListener("click", saveTemplateEditor);
$("duplicateTemplateButton").addEventListener("click", duplicateSelectedTemplate);
$("deleteTemplateButton").addEventListener("click", deleteSelectedTemplate);
$("resetTemplateButton").addEventListener("click", resetBuiltInTemplateEditor);
$("copyTemplateButton").addEventListener("click", copySelectedTemplate);
$("downloadTemplateButton").addEventListener("click", downloadSelectedTemplate);
document.querySelectorAll("[data-template-placeholder]").forEach((button) => {
  button.addEventListener("click", () => {
    insertTemplatePlaceholder(button.dataset.templatePlaceholder);
  });
});
$("generateComplianceReportButton").addEventListener("click", generateComplianceReport);
$("downloadComplianceCsvButton").addEventListener("click", downloadComplianceCsv);
$("downloadComplianceTextButton").addEventListener("click", downloadComplianceText);
$("printComplianceReportButton").addEventListener("click", printComplianceReport);
["complianceReportType", "complianceReportFolder", "complianceReportStatus", "complianceReportMonth"]
  .forEach((id) => {
    $(id).addEventListener("change", () => {
      generatedComplianceReport = null;
      $("downloadComplianceCsvButton").disabled = true;
      $("downloadComplianceTextButton").disabled = true;
      $("printComplianceReportButton").disabled = true;
      $("complianceReportPreview").textContent = "Filters changed. Generate the report again.";
    });
  });


$("notificationButton").addEventListener("click", () => openApp("reminders"));
$("checkRemindersButton").addEventListener("click", () => checkReminders({ manual: true }));
$("dismissAllRemindersButton").addEventListener("click", dismissAllRemindersForToday);
$("dailySummaryToggle").addEventListener("change", updateReminderSettingFromControls);
$("taskReminderLeadDays").addEventListener("change", updateReminderSettingFromControls);
$("eventReminderLeadDays").addEventListener("change", updateReminderSettingFromControls);
$("browserReminderToggle").addEventListener("change", async (event) => {
  if (event.target.checked) {
    const allowed = await requestBrowserNotificationAccess();
    if (!allowed) event.target.checked = false;
  } else {
    reminderSettings.browserNotifications = false;
    saveReminderSettings();
    updateBrowserNotificationStatus();
    showToast("Browser reminders disabled");
  }
});

$("downloadBackupButton").addEventListener("click", downloadWorkspaceBackup);
$("chooseBackupFileButton").addEventListener("click", () => $("backupFileInput").click());
$("backupFileInput").addEventListener("change", async () => {
  const file = $("backupFileInput").files?.[0];
  await loadBackupImportFile(file);
});
$("restoreBackupButton").addEventListener("click", restoreSelectedBackup);
$("downloadSafetyBackupButton").addEventListener("click", downloadSafetyBackup);
$("resetWindowLayoutsButton").addEventListener("click", resetSavedWindowLayouts);
$("refreshAppFilesButton").addEventListener("click", refreshAppFiles);


function setCloudStatus(state, label) {
  const element = $("cloudStatus");
  element.className = `cloud-status ${state}`;
  element.querySelector("strong").textContent = label;
}

function openAuthOverlay() {
  $("authOverlay").classList.add("open");
}

function closeAuthOverlay() {
  $("authOverlay").classList.remove("open");
}

function updateAuthUI(session) {
  const signedIn = Boolean(session?.user);

  $("authForm").classList.toggle("hidden", signedIn);
  $("signUpButton").classList.toggle("hidden", signedIn);
  $("continueLocalButton").classList.toggle("hidden", signedIn);
  $("signedInPanel").classList.toggle("hidden", !signedIn);

  if (signedIn) {
    $("signedInEmail").textContent = session.user.email || "Supabase user";
  }
}

window.BoxOSCloudHydrate = function cloudHydrate(data) {
  if (Array.isArray(data.tasks)) {
    const cloudGoalRecords = data.tasks.filter(isGoalCloudRecord);
    const cloudRoutineRecords = data.tasks.filter(isRoutineCloudRecord);
    const cloudTaskRecords = data.tasks.filter(
      (item) => !isGoalCloudRecord(item) && !isRoutineCloudRecord(item)
    );
    tasks = cloudTaskRecords.map(normalizeTask);
    goals = normalizeGoals(cloudGoalRecords.map(extractGoalFromCloudRecord));
    routines = normalizeRoutines(cloudRoutineRecords.map(extractRoutineFromCloudRecord));
    selectedGoalId = null;
    selectedRoutineId = null;
  }
  if (Array.isArray(data.events)) events = data.events;
  if (Array.isArray(data.finance_entries)) financeEntries = data.finance_entries;

  if (typeof data.notes === "string") {
    const localRaw = localStorage.getItem(STORAGE.notes) || "";
    const cloudUserId = String(data.notesUserId || "");
    const previousUserId = localStorage.getItem(STORAGE.notesAccountId) || "";
    const pending = localStorage.getItem(STORAGE.notesPendingSync) === "1";
    const sameAccount = !previousUserId || previousUserId === cloudUserId;
    if (localRaw && localRaw !== data.notes) {
      try { localStorage.setItem(STORAGE.notesHydrateBackup, localRaw); } catch (_) {}
    }
    const shouldMerge = pending && localRaw && sameAccount && cloudUserId;
    const payload = shouldMerge ? mergePendingNotesPayload(localRaw, data.notes) : data.notes;
    localStorage.setItem(STORAGE.notes, payload);
    if (cloudUserId) localStorage.setItem(STORAGE.notesAccountId, cloudUserId);
    initializeNoteItems(payload);
    if (shouldMerge) persistNoteItems();
    else localStorage.removeItem(STORAGE.notesPendingSync);
    renderNotesCenter();
  } else if (data.notesUserId) {
    const owner = localStorage.getItem(STORAGE.notesAccountId) || "";
    const differentAccount = Boolean(owner && owner !== data.notesUserId);
    if (differentAccount) {
      const localRaw = localStorage.getItem(STORAGE.notes) || "";
      if (localRaw) {
        try { localStorage.setItem(STORAGE.notesHydrateBackup, localRaw); } catch (_) {}
      }
      localStorage.setItem(STORAGE.notes, "");
      localStorage.removeItem(STORAGE.notesPendingSync);
      initializeNoteItems("");
      renderNotesCenter();
    } else if (localStorage.getItem(STORAGE.notesPendingSync) === "1" &&
               window.BoxCloud?.isReady() && localStorage.getItem(STORAGE.notes)) {
      window.BoxCloud.queueNoteSync(localStorage.getItem(STORAGE.notes));
    }
    localStorage.setItem(STORAGE.notesAccountId, String(data.notesUserId));
  }

  if (Array.isArray(data.custom_templates)) {
    customTemplates = normalizeCustomTemplates(data.custom_templates);
    persistCustomTemplates();
    if (!getSelectedTemplate()) {
      selectedTemplateId = BUILT_IN_TEMPLATES[0]?.id || customTemplates[0]?.id || "";
    }
  }

  if (Array.isArray(data.journal_entries)) {
    const cloudJournal = normalizeJournalEntries(data.journal_entries);
    const hasPendingLocalJournal = localStorage.getItem(STORAGE.journalPendingSync) === "1";
    if (hasPendingLocalJournal && journalEntries.length && window.BoxCloud?.replaceJournalEntries) {
      const merged = new Map(cloudJournal.map((entry) => [entry.id, entry]));
      journalEntries.forEach((entry) => {
        const remote = merged.get(entry.id);
        if (!remote || String(entry.updated_at) > String(remote.updated_at)) merged.set(entry.id, entry);
      });
      journalEntries = normalizeJournalEntries(Array.from(merged.values()));
      persistJournalEntries({ pendingCloudSync: true });
      window.BoxCloud.replaceJournalEntries(journalEntries).then((result) => {
        if (!result.error) localStorage.removeItem(STORAGE.journalPendingSync);
      });
    } else {
      journalEntries = cloudJournal;
      persistJournalEntries();
    }
    selectedJournalEntryId = null;
    journalEditorInitialized = false;
  }

  if (Array.isArray(data.our_space_plans)) {
    const cloudPlans = normalizeOurSpacePlans(data.our_space_plans);
    const hasPendingLocalPlans = localStorage.getItem(STORAGE.ourSpacePendingSync) === "1";

    if (hasPendingLocalPlans && ourSpacePlans.length && window.BoxCloud?.replaceOurSpacePlans) {
      const merged = new Map(cloudPlans.map((plan) => [plan.id, plan]));
      ourSpacePlans.forEach((plan) => {
        const remote = merged.get(plan.id);
        if (!remote || String(plan.updated_at) > String(remote.updated_at)) merged.set(plan.id, plan);
      });
      ourSpacePlans = normalizeOurSpacePlans(Array.from(merged.values()));
      persistOurSpacePlans({ pendingCloudSync: true });
      window.BoxCloud.replaceOurSpacePlans(ourSpacePlans).then((result) => {
        if (!result.error) localStorage.removeItem(STORAGE.ourSpacePendingSync);
      });
    } else {
      ourSpacePlans = cloudPlans;
      persistOurSpacePlans();
    }
    selectedOurSpacePlanId = null;
    if ($("ourSpaceTitle")) resetOurSpaceEditor();
  }

  ensureScheduledRoutineTasks({ silent: true });
  writeTaskGoalLocalRecords();
  localStorage.setItem(STORAGE.events, JSON.stringify(events));
  localStorage.setItem(STORAGE.finance, JSON.stringify(financeEntries));
  renderAll();
};

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!$("authOverlay").classList.contains("open")) return;

  event.preventDefault();
  closeAuthOverlay();
});

$("accountButton").addEventListener("click", openAuthOverlay);
$("authBackButton").addEventListener("click", closeAuthOverlay);
$("continueLocalButton").addEventListener("click", closeAuthOverlay);
$("returnToAppButton").addEventListener("click", closeAuthOverlay);

$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!window.BoxCloud?.isConfigured()) {
    $("authMessage").textContent =
      "Supabase is not configured yet. Add your project URL and publishable/anon key to config.js.";
    return;
  }

  $("signInButton").disabled = true;
  $("authMessage").textContent = "Signing in…";

  const result = await window.BoxCloud.signIn(
    $("authEmail").value.trim(),
    $("authPassword").value
  );

  $("signInButton").disabled = false;

  if (result.error) {
    $("authMessage").textContent = result.error.message;
    return;
  }

  $("authMessage").textContent = "Signed in. Loading your cloud workspace…";
  closeAuthOverlay();
});

$("signUpButton").addEventListener("click", async () => {
  if (!window.BoxCloud?.isConfigured()) {
    $("authMessage").textContent =
      "Configure config.js first, then create your account.";
    return;
  }

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;

  if (!email || password.length < 6) {
    $("authMessage").textContent =
      "Enter a valid email and a password with at least 6 characters.";
    return;
  }

  $("authMessage").textContent = "Creating account…";
  const result = await window.BoxCloud.signUp(email, password);

  $("authMessage").textContent = result.error
    ? result.error.message
    : "Account created. Check your email if confirmation is enabled, then sign in.";
});

$("syncNowButton").addEventListener("click", async () => {
  const button = $("syncNowButton");
  button.disabled = true;
  button.textContent = "Syncing…";
  $("authMessage").textContent = "Syncing your workspace…";

  const result = await window.BoxCloud.syncNow();

  button.disabled = false;
  button.textContent = "Sync now";

  if (result.error) {
    $("authMessage").textContent = result.error.message;
    return;
  }

  $("authMessage").textContent =
    "Cloud sync complete. You can return to The Box without refreshing.";
  showToast("Cloud sync complete");
});

$("signOutButton").addEventListener("click", async () => {
  await window.BoxCloud.signOut();
  closeAuthOverlay();
});

window.addEventListener("boxcloudstatus", (event) => {
  const detail = event.detail || {};
  const nextUserId = detail.session?.user?.id || null;
  setFrameOwner(nextUserId);

  setCloudStatus(detail.state || "offline", detail.label || "Local");
  updateAuthUI(detail.session || null);

  if (nextUserId !== currentDocumentUserId) {
    currentDocumentUserId = nextUserId;
    documents = [];
    documentFolders = [];
    activeDocumentLinkFilter = null;
    setDocumentUploadStatus("");

    if (nextUserId) {
      loadDocuments();
    } else {
      renderTasks();
      renderEvents();
      renderDocuments();
    }
  } else {
    updateDocumentAccessUI();
  }

  renderBackupCenter();
  renderReminderCenter();
  renderJournalCenter();
  if (nextUserId) syncPendingJournalIfNeeded();
});


if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./service-worker.js")
      .catch((error) => console.error("Service worker registration failed:", error));
  });
}

normalizeData();
ensureScheduledRoutineTasks({ silent: true });
initializeWindowControls();
restoreTheme();
restoreBackgroundMode();
updateDeskClockControls();
updateDeskClock();
const refreshFileDrop = initializeFileDrop();
initializeWindowsHome();
initializeMemoryFrame();
updateFullscreenUi();
updateClock();
let lastTaskPlannerDate = getLocalDateKey();
function refreshTaskPlannerOnNewDay() {
  const today = getLocalDateKey();
  if (today === lastTaskPlannerDate) return;
  lastTaskPlannerDate = today;
  renderDashboard();
  renderTodayPlanner();
  renderTaskOverview();
}
setInterval(refreshTaskPlannerOnNewDay, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshTaskPlannerOnNewDay();
});
setInterval(updateClock, 1000);
renderAll();
loadWeather();
updateTimerDisplay();
if (getEffectiveViewMode() === "mobile") openApp("dashboard");
scheduleReminderChecks();
setTimeout(showDailyReminderSummary, 2200);


if (window.BoxCloud) {
  window.BoxCloud.start().then((result) => {
    if (!window.BoxCloud.isConfigured()) {
      setCloudStatus("offline", "Local");
      $("authMessage").textContent =
        "Supabase is not configured. The app is working locally. Complete the Phase 5 setup when you are ready for cloud sync.";
      return;
    }

    if (!result.session) {
      openAuthOverlay();
    }
  });
}