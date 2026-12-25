import { explicitAcquisition } from "../auth/landing.js";
import { getSupabase, isConfigured, logout } from "../auth/supabase.js";
import { toast } from "../auth/ui.js";
import { NAV_GROUPS, canonicalTab, navLabel, readLanguage, writeLanguage } from "./client-nav.mjs";
import { delayError } from "./studio-ops-model.js";
import { practiceDelaySeconds } from "./setter-delay.js";
import { switchesText } from "./dashboard-switches.js";
import { gateSetter, localTry, renderCalendar, renderDashboardHome, renderGrokAgent, renderInstagramConnect, renderModelKey, renderSetter, text as agentText } from "./client-pages.js";
import { loadController, loadOutreacher, normalizeHandle, outreacherCopy, outreacherPhase, readOutreachCheckoutStatus, renderOutreacher } from "./outreacher-page.js";
import { createStore, saveWorkflow, setControl, validateWorkflow } from "./outreacher-workflow.js";
import { COMMENT_SLOT, commentSlotView } from "./comment-slot.js";
import { renderVoiceDesk } from "./voice-desk.js";
import { storageContentType, VOICE_MAX_BYTES, VOICE_MAX_MS, voiceError } from "./voice-audio.js";
import { splitReply } from "./split-reply.js";
import { activateTrial, blankTrial, trialBelongsTo, trialHistory, trialIsLive } from "./trial-thread.js";
import { bookingLinkFor, businessBookingLink, promptVersionLabel, resolveOutgoing, voiceCatalog, voiceToken } from "./prompt-tokens.js";
import { keyHint, previewKeys } from "./model-key.js";
import { STANDING_RULES, draftBrief, transcriptsForModel } from "./winning-conversations.js";
import { clampVoice, voiceFooter } from "./setter-voice.js";
import { clampDmCap } from "./auto-dm.js";
import { hashLoginToken, heartbeatFresh, LOGIN_TTL_MS, loginExpiry, mintLoginToken, panelLoginHash } from "./dm-login.js";
import { promptFromSections, roleflowSections } from "./setter-sections.js";
import { advanceStatus, intakeBundle, normalizeDraft } from "./onboarding-build.js";
import { parseBulkThreads } from "./winning-conversations.js";
import { localSopReview } from "./sop-page.js";
import { previewOnboarding } from "./onboarding-panel.js";
import { bindAssistant } from "./assistant.js";
import { sectionText } from "./section-copy.js";
import { bindOps, paintChrome } from "./studio-ops.js";
import { joinRole, mergeTesterBusinesses, panelAbilities, panelRole, shouldOpenOwnWorkspace, testerTab } from "./team-access.js";
import { businessReady, businessSwitching, endBusinessSwitch, markBusinessLoaded, markPromptLoaded, promptReady, promptSaveTarget, resetPromptState, startBusinessSwitch, stillOn } from "./prompt-scope.js";
import { bindSidebar } from "./dock.js";
import { closeOffice } from "./office.js";
import { callSetterEngine, renderEngine } from "./engine-ui.js";
import { businessSync, queueSyncNotice } from "./sync-state.js";
import {
  mountNav,
  pageHeader,
  renderIntro,
  renderConfiguration,
  renderDashboard,
  renderInbound,
  renderOutbound,
  renderPerformance,
  renderStats,
  renderTeam
} from "./home.js";
import { renderBusiness, renderCrm, renderSalesLinks } from "./studio.js";
import { renderCtaPage } from "./cta-page.js";
import { MAX_CHARS, charCount, collectLeads } from "./studio-model.js";
import { THREAD_PAGE, senderLabel } from "./studio-flow-model.js";
import { prepareOwnerFile } from "./clip-file.js";
import { scorePrompt } from "./workforce-model.js";
import { aggregateFromLeads, emptySummary, mergeSummary } from "./chat-summary.js";
import { renderChats, renderCtas } from "./studio-flow.js";
import { FOLLOW_TABS, followDesk, renderFollowupsPage } from "./followups-page.js";
import { suggestedLadder } from "./followup-ladder.js";
import {
  ENGINE_HINT,
  JOURNEY,
  LEAD_STATUSES,
  ROLES,
  SLOTS,
  STAGE_LABELS,
  attributedCents,
  dropOffs,
  funnel,
  money,
  percent,
  pickVoiceNote,
  shareCents,
  showUpRate,
  voiceRates
} from "./model.js";

const app = document.getElementById("app");
const sub = document.getElementById("page-sub");
const pick = document.getElementById("biz-pick");
const logoutBtn = document.getElementById("nav-logout");
const panelLogout = document.getElementById("panel-logout");
const AUDIO_TYPES = new Set(["audio/webm", "audio/mpeg", "audio/mp3", "audio/mp4", "audio/wav", "audio/ogg", "audio/x-m4a", "audio/m4a", "audio/aac", "audio/wave"]);
const MAX_BYTES = 20 * 1024 * 1024;
const TABS = ["dashboard", "agents", "overview", "inbox", "pipeline", "voice", "reports", "integrations", "billing", "prompts", "controls", "onboarding", "settings", "links", "content", "outbound", "inbound", "stats", "performance", "configuration", "team", "brief", "followups", "reminders", "ctas"];
const ENGINE_TABS = new Set(["inbox", "prompts", "integrations", "billing", "onboarding"]);

const state = {
  supabase: null,
  user: null,
  canEdit: false,
  canEditPrompt: false,
  canManageTeam: false,
  testerMode: false,
  team: null,
  businesses: [],
  businessId: "",
  settings: null,
  workforce: [],
  targets: [],
  outreach: [],
  steps: [],
  bookings: [],
  deals: [],
  reports: [],
  exceptions: [],
  activity: [],
  voices: [],
  performance: [],
  stats: null,
  leads: [],
  threads: [],
  messages: [],
  ig: null,
  google: null,
  workers: [],
  dnc: [],
  prompts: [],
  members: [],
  isAdmin: false,
  issuedKey: "",
  setterLink: null,
  contacts: [],
  conversations: [],
  engineMessages: [],
  messageCount: 0,
  outbox: [],
  connectRequests: [],
  openThread: "",
  promptRole: "qualification",
  tab: "dashboard",
  stageFilter: "all",
  openId: "",
  leadFilter: "all",
  configKey: "reply",
  rangeDays: 7,
  memberRows: [],
  memberProfiles: [],
  brief: null,
  briefVersions: [],
  agentCards: [],
  leadNotes: [],
  messageQueue: [],
  offerLinks: [],
  scheduleEndpoints: [],
  valueAssets: [],
  followupSteps: [],
  welcomeSteps: [],
  manualFollowups: [],
  manualSteps: [],
  followupSends: [],
  followDrafts: {},
  chatHumanFollowup: null,
  reminders: [],
  commentCtas: [],
  storyCtas: [],
  stateRules: [],
  tagRules: [],
  webhooks: [],
  apiKeys: [],
  invites: [],
  notifications: [],
  origins: [],
  revealedKey: "",
  highlight: "",
  funnelMode: "all",
  flow: null,
  chatDraft: "",
  studio: null,
  studioScore: null,
  agentPrompts: [],
  setterPrompts: [],
  setterCurrentId: "",
  agentTools: [],
  setterOutbox: [],
  openDeskRequest: null,
  agentRoutines: [],
  agentRuns: [],
  agentActions: [],
  agentSettings: [],
  agentPromptScore: null,
  refreshTimer: 0,
  agentSwitches: [],
  setterPrompt: "",
  winningConversations: [],
  promptDraft: null,
  promptLoadedFor: "",
  setterTestedAt: null,
  followupPolicy: null,
  language: "en"
};

logoutBtn.addEventListener("click", () => logout());
if (panelLogout) panelLogout.addEventListener("click", () => logout());
bindProfile();
bindShell();
const sidebar = bindSidebar();
document.getElementById("nav-toggle").addEventListener("click", () => sidebar.setDrawer(!document.body.classList.contains("panel-open")));
document.getElementById("how-close").addEventListener("click", () => { document.getElementById("how-modal").hidden = true; });
document.getElementById("accounts-close").addEventListener("click", () => { document.getElementById("accounts-modal").hidden = true; });
document.getElementById("acq-nav").addEventListener("click", (event) => {
  const link = event.target.closest("a[data-tab]");
  if (!link) return;
  event.preventDefault();
  go(link.dataset.tab);
});
bindAssistant(() => ({
  supabase: state.supabase,
  businessId: state.businessId,
  applyProposal,
  onOpen() {
    state.assistantOpen = true;
    if (state.tab === "assistant" && state.assistantExpanded) return;
    revealAssistantModal();
  },
  onClose() {
    state.assistantOpen = false;
    state.assistantExpanded = false;
    if (state.tab === "assistant") go("dashboard");
    else parkAssistant();
  },
  onExpand() {
    state.assistantOpen = false;
    state.assistantExpanded = true;
    go("assistant");
  },
  language
}));
bindOps({ state, paint });
pick.addEventListener("change", () => {
  const url = new URL(location.href);
  url.searchParams.set("business", pick.value);
  history.replaceState(null, "", url.pathname + url.search + url.hash);
  bootBusiness(pick.value);
});
window.addEventListener("hashchange", () => {
  state.tab = tabFromHash();
  markTab();
  paint();
});

let outreachCheckoutStatus = Promise.resolve();

boot();

async function boot() {
  state.language = readLanguage(safeStorage());
  state.outreachCheckoutAvailable = false;
  outreachCheckoutStatus = loadOutreachCheckoutStatus();
  const preview = readPreview();
  if (preview) {
    Object.assign(state, preview, { tab: tabFromHash(), preview: true });
    const requested = new URLSearchParams(location.search).get("lang");
    if (requested === "es" || requested === "en") {
      state.language = requested;
      writeLanguage(safeStorage(), requested);
    }
    state.canEdit = preview.canEdit === true;
    state.canEditPrompt = state.canEdit;
    state.canManageTeam = state.canEdit;
    const previewRole = new URLSearchParams(location.search).get("role");
    if (previewRole === "tester" || previewRole === "prompt_editor") {
      Object.assign(state, panelAbilities(previewRole));
      state.tab = testerTab();
    }
    if (state.canManageTeam && new URLSearchParams(location.search).get("team") === "1") state.team = previewTeam();
    markTesterChrome();
    state.setterPromptSaved = Boolean(String(state.setterPrompt || "").trim());
    state.canManageKeys = state.canEdit === true;
    state.setterVoice = clampVoice(preview.settings && preview.settings.setter_voice);
    if (preview.promptDraft) {
      state.setterDraft = preview.promptDraft.body;
      state.setterDesk = {
        businessId: preview.businessId,
        mode: "prompts",
        editing: true,
        format: "text",
        showPreview: false,
        panel: "",
        simCollapsed: false,
        sender: "lead",
        leadState: "discovering",
        followupNumber: 1,
        search: "",
        stateFilter: "all",
        quality: null,
        aiInstruction: "",
        settingsOpen: false
      };
    }
    const seed = await import("./setter-seed.js");
    state.setterPrompts = [{ id: "preview-v1", role: "inbound_manager", version: 1, sections: seed.sections, created_at: "2026-10-23T06:00:00Z" }];
    state.setterCurrentId = "preview-v1";
    if (new URLSearchParams(location.search).get("headings") === "1") {
      const titles = {
        exclusion: "Highest Priority Rule (Exclusion)",
        non_negotiables: "Non-Negotiables",
        role: "The Role",
        guardrails: "The Guardrails",
        knowledge: "Context and Knowledge",
        workflow: "Workflow Logic",
        objections: "Objection Handling"
      };
      const headed = {};
      Object.entries(seed.sections).forEach(([key, value]) => {
        const head = titles[key] ? "# " + titles[key] : "";
        const body = String(value || "").trim();
        headed[key] = !head || body === head || body.startsWith(head + "\n") ? body : head + "\n\n" + body;
      });
      state.setterPrompts[0].sections = headed;
    }
    state.agentTools = [
      { id: "tool-voice", agent_role: "inbound_manager", kind: "media", name: "Gap building", config: { media_type: "voice" } },
      { id: "tool-book", agent_role: "inbound_manager", kind: "booking", name: "Calendar", config: { calendar_link: "" } }
    ];
    if (new URLSearchParams(location.search).get("cta") === "add") state.ctaDesk = { tab: "posts", dialog: true, editing: "" };
    if (new URLSearchParams(location.search).get("sheet") === "1" && state.contacts && state.contacts[0]) {
      state.studio = { view: "board", page: 1, query: {}, open: "contact:" + state.contacts[0].id, schedule: "calendly", sim: { as: "lead", state: "open", version: "", lines: [] }, proposal: null, edit: "" };
    }
    if (new URLSearchParams(location.search).get("built") === "1") {
      state.sopReview = localSopReview(state.sopWorkflow, state.winningConversations || []);
    }
    armEditorRequest();
    fillPicker();
    hideBoot();
    sub.textContent = "Preview of the owner dashboard. Sign in to load a live business.";
    captureInstagramNotice();
    await outreachCheckoutStatus;
    paint();
    settleInstagramNotice();
    if (new URLSearchParams(location.search).get("add") === "1") {
      const adder = await import("./add-business.js");
      adder.openAddBusiness({ supabase: null, preview: true });
    }
    return;
  }
  if (!isConfigured()) {
    showMessage("Accounts unavailable", "Supabase is not configured in this build.");
    return;
  }
  state.supabase = getSupabase();
  const { data } = await state.supabase.auth.getSession();
  if (!data.session) {
    const next = location.pathname + location.search + location.hash;
    location.replace("/login/?next=" + encodeURIComponent(next || "/account/acquisition/"));
    return;
  }
  state.user = data.session.user;
  if (!explicitAcquisition(location.href)) {
    location.replace("/businesses/");
    return;
  }
  const accountProfile = await state.supabase.from("profiles").select("id, email, full_name").eq("id", state.user.id).maybeSingle();
  if (!accountProfile.error && accountProfile.data) state.accountProfile = accountProfile.data;
  paintProfile();
  logoutBtn.hidden = true;
  if (panelLogout) panelLogout.hidden = true;
  const inviteToken = new URLSearchParams(location.search).get("invite");
  if (inviteToken) {
    const accepted = await state.supabase.rpc("acq_accept_invite", { p_token: inviteToken });
    if (accepted.error) toast(accepted.error.message, "bad");
    else if (accepted.data && accepted.data.business_id) {
      const url = new URL(location.href);
      url.searchParams.delete("invite");
      url.searchParams.set("business", accepted.data.business_id);
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }
  captureInstagramNotice();
  if (new URLSearchParams(location.search).get("onboarding") === "1" && !location.hash) {
    history.replaceState(null, "", location.pathname + location.search + "#onboarding");
  }
  const adminRes = await state.supabase.from("admins").select("user_id").eq("user_id", state.user.id).maybeSingle();
  state.isAdmin = Boolean(adminRes.data);
  let listed = await state.supabase.from("acq_workspaces").select("id, name, owner_id, join_code, engine_business_id").order("created_at", { ascending: true });
  if (listed.error && missing(listed.error)) {
    showMessage("Pipeline is not ready", "Apply the acquisition migrations, then refresh.");
    return;
  }
  if (listed.error) {
    showMessage("Could not load businesses", listed.error.message);
    return;
  }
  const testerRes = await state.supabase.rpc("acq_my_tester_businesses");
  const testerRows = testerRes.error ? [] : testerRes.data || [];
  const visible = mergeTesterBusinesses(listed.data || [], testerRows);
  if (shouldOpenOwnWorkspace(visible, state.user.id)) {
    const opened = await state.supabase.rpc("acq_open_workspace", { p_name: "Acquisition" });
    if (opened.error) {
      showMessage("Could not open a workspace", opened.error.message);
      return;
    }
    listed = await state.supabase.from("acq_workspaces").select("id, name, owner_id, join_code, engine_business_id").order("created_at", { ascending: true });
  }
  state.businesses = mergeTesterBusinesses(listed.data || [], testerRows).map((row) => ({ ...row, agent_name: row.name || "Acquisition" }));
  if (!state.businesses.length) {
    showMessage("No business yet", "Create an account workspace, or join one with its code from Setup.");
    return;
  }
  fillPicker();
  const requested = new URLSearchParams(location.search).get("business");
  let initial = findBusiness(state.businesses, requested);
  if (requested && !initial && /^[0-9a-f-]{36}$/i.test(requested)) {
    const again = await state.supabase.from("acq_workspaces").select("id, name, owner_id, join_code, engine_business_id").or("id.eq." + requested + ",engine_business_id.eq." + requested).maybeSingle();
    if (again.data && again.data.id) {
      state.businesses = state.businesses.concat([{ ...again.data, agent_name: again.data.name || "Acquisition" }]);
      fillPicker();
      initial = state.businesses.find((row) => row.id === requested);
    }
  }
  if (requested && !initial) {
    showMessage("That business is not on this account", "Choose a business from the list. Instagram connect stays on the business you pick.");
    return;
  }
  const owned = state.businesses.find((row) => row.owner_id === state.user.id);
  initial = initial || owned || state.businesses[0];
  if (initial && requested && initial.id !== requested) {
    const url = new URL(location.href);
    url.searchParams.set("business", initial.id);
    history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
  await bootBusiness(initial.id);
}

let bootToken = 0;

async function bootBusiness(id, options) {
  const token = ++bootToken;
  const quiet = Boolean(options && options.quiet);
  if (state.businessId && state.businessId !== id) {
    state.studio = null;
    state.studioScore = null;
    state.setterDesk = null;
    state.simConversations = null;
    state.simConversationsWorkspaceId = "";
    state.flow = null;
    state.chatDraft = "";
    state.openThread = "";
    state.messages = [];
    state.ig = null;
    state.connectError = "";
    // The prompt editor, its draft, and the version list belong to the old
    // business. Clear them so nothing from it can show or be saved here.
    resetPromptState(state);
  }
  // A new business: nothing saves until it has loaded, and the header shows
  // its name right away instead of the previous business's.
  if (state.businessId !== id || state.businessLoadedFor !== id) startBusinessSwitch(state, id);
  const activated = activateTrial(id, state.setterTrial, state.trialByWorkspace);
  state.setterTrial = activated.trial;
  state.trialByWorkspace = activated.store;
  state.businessId = id;
  pick.value = id;
  paintBusinessName();
  if (!quiet) {
    hideBoot();
    if (state.tab === "chats") {
      app.innerHTML = '<div class="chat-skel" role="status" aria-busy="true"><span class="skel"></span><span class="skel"></span><span class="skel"></span><span class="skel"></span><span class="skel"></span><span class="skel"></span></div>';
    } else {
      app.innerHTML = '<div class="state" role="status"><span class="skel"></span><p>Loading this business…</p></div>';
    }
  }
  try {
    const business = state.businesses.find((row) => row.id === id);
    const members = state.user
      ? await state.supabase.from("acq_members").select("business_id, user_id, role, status, created_at, scopes").eq("business_id", id)
      : { data: [] };
    if (token !== bootToken) return;
    state.memberRows = members.error ? [] : members.data || [];
    state.members = state.memberRows.filter((row) => row.status === "active");
    const profileIds = state.memberRows.map((row) => row.user_id).filter(Boolean);
    if (profileIds.length) {
      const profiles = await state.supabase.from("profiles").select("id, email, full_name").in("id", profileIds);
      if (token !== bootToken) return;
      state.memberProfiles = profiles.error ? [] : profiles.data || [];
    } else state.memberProfiles = [];
    const mine = state.members.find((row) => state.user && row.user_id === state.user.id);
    state.canEdit = state.isAdmin || Boolean(business && state.user && business.owner_id === state.user.id) || Boolean(mine && (mine.role === "owner" || mine.role === "editor"));
    state.canManageKeys = state.isAdmin || Boolean(business && state.user && business.owner_id === state.user.id) || Boolean(mine && mine.role === "owner");
    const abilities = panelAbilities(panelRole({ isAdmin: state.isAdmin, userId: state.user && state.user.id, business, member: mine }));
    state.testerMode = abilities.testerMode;
    state.canEditPrompt = state.canEdit || abilities.canEditPrompt;
    state.canManageTeam = abilities.canManageTeam || Boolean(mine && mine.role === "owner");
    state.team = null;
    markTesterChrome();
    if (state.testerMode) {
      state.canEdit = false;
      state.canManageKeys = false;
      const opened = await loadTester(id);
      if (token !== bootToken || !opened) return;
      markBusinessLoaded(state, id);
      state.tab = testerTab();
      if (location.hash.replace("#", "").split("/")[0] !== state.tab) history.replaceState(null, "", location.pathname + location.search + "#" + state.tab);
      state.chatsPending = false;
      paint();
      return;
    }
    state.chatsPending = !quiet && state.tab === "chats";
    const ensured = await state.supabase.rpc("acq_ensure", { p_agent: id });
    if (token !== bootToken) return;
    if (ensured.error && !/not allowed/i.test(ensured.error.message || "")) {
      showMessage("Pipeline is not ready", missing(ensured.error) ? "Apply the acquisition migrations, then refresh." : ensured.error.message);
      return;
    }
    const loaded = await loadAll(id, token);
    if (token !== bootToken) return;
    if (state.openThread && state.supabase) {
      const messages = await state.supabase.from("ig_messages").select("id, thread_id, direction, body, kind, created_at").eq("thread_id", state.openThread).eq("business_id", id).order("created_at", { ascending: true });
      state.messages = messages.error ? [] : messages.data || [];
    }
    if (loaded) {
      state.tab = tabFromHash();
      const adminHome = document.getElementById("nav-admin-home");
      if (adminHome) adminHome.hidden = !state.isAdmin;
      armEditorRequest();
      state.chatsPending = false;
      await outreachCheckoutStatus;
      if (token !== bootToken) return;
      markBusinessLoaded(state, id);
      paint();
      settleInstagramNotice();
    }
  } catch (error) {
    if (token !== bootToken) return;
    showMessage("Could not load this business", (error && error.message) || "Refresh and try again.");
  } finally {
    if (token === bootToken) endBusinessSwitch(state, id);
  }
}

let editorArmed = false;

function armEditorRequest() {
  if (editorArmed) return;
  const params = new URLSearchParams(location.search);
  if (params.get("editor") !== "1" && params.get("desk") !== "manager") return;
  editorArmed = true;
  state.openDeskRequest = { kind: "inbound", key: "manager" };
  if (state.tab !== "inbound") state.tab = "inbound";
}

async function loadAll(id, token) {
  const live = () => token == null || token === bootToken;
  const q = state.supabase;
  // Every read for this business starts now and runs at the same time. They
  // used to run one after another (about 25 round trips), which kept
  // "Loading this business…" on screen for 15 to 25 seconds. Results are still
  // applied in the same order, with the same checks, as before.
  const llmSince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const replyQuery = (cols) => q.from("acq_messages").select(cols).eq("business_id", id).eq("role", "assistant").gte("sent_at", llmSince).order("sent_at", { ascending: false }).limit(20);
  const later = {
    voiceSends: Promise.resolve(q.from("acq_voice_sends").select("voice_note_id, result, target_id, notes").eq("agent_id", id).order("sent_at", { ascending: false }).limit(500)),
    clips: Promise.resolve(q.from("acq_owner_clips").select("id, label, when_to_use, kind, mime_type, byte_size, active, storage_path, speech_provider, created_at").eq("business_id", id).order("created_at", { ascending: false })),
    hints: Promise.resolve(q.rpc("acq_llm_key_hints", { p_business: id })),
    llmNote: Promise.resolve(q.from("acq_llm_errors").select("message").eq("business_id", id).eq("provider", "anthropic").order("created_at", { ascending: false }).limit(1)),
    llmErrors: Promise.resolve(q.from("acq_llm_errors").select("provider, model, message, fell_back, created_at").eq("business_id", id).gte("created_at", llmSince).order("created_at", { ascending: false }).limit(5)),
    gatewayIg: Promise.resolve(q.from("ig_gateway_accounts").select("status, username").eq("business_id", id).maybeSingle()),
    assistantReplies: Promise.resolve(replyQuery("role, sender, delivery_status, sent_at")),
    dmControls: Promise.resolve(q.from("acq_dm_controls").select("enabled, killed, daily_cap, paused_reason, ig_handle, session_ready").eq("business_id", id).maybeSingle()),
    dmLoginBeat: Promise.resolve(q.from("acq_dm_login_service").select("seen_at").eq("id", 1).maybeSingle()),
    dmCampaigns: Promise.resolve(q.from("acq_dm_campaigns").select("id, name, template, handles, exclusions, enabled").eq("business_id", id).order("created_at", { ascending: false }).limit(20)),
    outreachRow: loadOutreacher(q, id),
    recentMessages: Promise.resolve(q.from("acq_messages").select("conversation_id, body, sent_at, sender").eq("business_id", id).order("sent_at", { ascending: false }).limit(300)),
    stageEvents: Promise.resolve(q.from("acq_stage_events").select("contact_id, target_id, from_state, to_state, actor, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(400)),
    commentSettings: Promise.resolve(q.from("acq_comment_settings").select("auto_reply, dm_without_keyword, public_replies").eq("business_id", id).maybeSingle()),
    syncLogs: Promise.resolve(q.from("acq_sync_log").select("id, direction, action, result, detail, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(20)),
    winning: Promise.resolve(q.from("acq_winning_conversations").select("id, title, raw_text, messages, outcome, notes, created_at, updated_at").eq("business_id", id).order("created_at", { ascending: false }).limit(30)),
    b_brief: Promise.all([
      q.from("acq_business_briefs").select("business_id, fields, updated_at").eq("business_id", id).maybeSingle(),
      q.from("acq_brief_versions").select("id, fields, cards, char_count, note, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(30),
      q.from("acq_agent_cards").select("id, role, name, instructions, delegations, updated_at").eq("business_id", id),
      q.from("acq_lead_notes").select("id, contact_id, target_id, body, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(200),
      q.from("acq_message_queue").select("id, contact_id, target_id, body, status, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(200),
      q.from("acq_offer_links").select("id, name, body, url, coupon, average_ticket_cents, send_instructions, send_as_button, button_label, agent_roles").eq("business_id", id).order("created_at", { ascending: false }),
      q.from("acq_schedule_endpoints").select("id, provider, name, availability_url, booking_url, condition, has_api_key").eq("business_id", id).order("created_at", { ascending: false }),
      q.from("acq_value_assets").select("id, kind, title, url, label, storage_path, send_instructions, placement, agent_roles").eq("business_id", id).order("created_at", { ascending: false })
    ]),
    b_followups: Promise.all([
      q.from("acq_followup_steps").select("id, hours, mode, body, crm_state, asset_id, voice_note_id, state_prompts, enabled").eq("business_id", id).order("hours", { ascending: true }),
      q.from("acq_welcome_steps").select("id, position, delay_hours, mode, body").eq("business_id", id).order("position", { ascending: true }),
      q.from("acq_manual_followups").select("id, contact_id, target_id, body, status, created_at, step_id, sent_via").eq("business_id", id).order("created_at", { ascending: false }).limit(100),
      q.from("acq_reminders").select("id, contact_id, target_id, kind, source, title, due_at, status, created_at").eq("business_id", id).order("due_at", { ascending: true }).limit(200),
      q.from("acq_comment_ctas").select("id, keyword, match_mode, dm_text, button_label, button_url, agent_role, reply_to_comments, dm_anyone, public_replies, scope, publication_ref, reply_kind, voice_path, voice_mime").eq("business_id", id).order("created_at", { ascending: false }),
      q.from("acq_story_ctas").select("id, keyword, agent_role, extra_instructions").eq("business_id", id).order("created_at", { ascending: false })
    ]),
    b_manualSteps: Promise.all([
      q.from("acq_manual_followup_steps").select("id, wait_half_days, mode, body, asset_id").eq("business_id", id).order("wait_half_days", { ascending: true }),
      q.from("acq_followup_sends").select("id, track, step_id, contact_id, target_id, status, reason, replied, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(500)
    ]),
    b_stateRules: Promise.all([
      q.from("acq_state_rules").select("crm_state, condition").eq("business_id", id),
      q.from("acq_tag_rules").select("id, name, rule_kind, rule_text, notify_email").eq("business_id", id).order("created_at", { ascending: false }),
      q.from("acq_webhooks").select("id, url, events, paused, has_secret").eq("business_id", id).order("created_at", { ascending: false }),
      q.from("acq_api_keys").select("id, label, prefix, created_at, revoked_at").eq("business_id", id).order("created_at", { ascending: false }),
      q.from("acq_invites").select("id, email, scopes, token, accepted_at").eq("business_id", id).order("created_at", { ascending: false }).limit(30),
      q.from("acq_notifications").select("id, title, body, created_at, read_at").eq("business_id", id).order("created_at", { ascending: false }).limit(30),
      q.from("acq_origins").select("id, name, keyword").eq("business_id", id).order("created_at", { ascending: false })
    ]),
    b_agentPrompts: Promise.all([
      q.from("agent_prompts").select("id, agent_role, body, note, char_count, score, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(80),
      q.from("agent_routines").select("id, agent_role, name, cron, timezone, enabled, instructions, last_run_at").eq("business_id", id).order("created_at", { ascending: false }),
      q.from("agent_runs").select("id, agent_role, routine_id, started_at, ended_at, status, summary, error").eq("business_id", id).order("started_at", { ascending: false }).limit(40),
      q.from("agent_actions").select("id, agent_role, run_id, type, target, status, approved_by, error, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(40),
      q.from("agent_settings").select("agent_role, auto_approve").eq("business_id", id)
    ]),
    b_setterPrompts: Promise.all([
      q.from("acq_prompt_versions").select("id, role, version, sections, created_at").eq("business_id", id).eq("role", "inbound_manager").order("version", { ascending: false }).limit(20),
      q.from("acq_prompt_current").select("version_id").eq("business_id", id).eq("role", "inbound_manager").maybeSingle(),
      q.from("acq_agent_tools").select("id, agent_role, kind, name, config, created_at").eq("business_id", id).order("created_at", { ascending: false }),
      q.from("engine_outbox").select("id, kind, status, created_at, error, result_agent_id").eq("business_id", id).order("created_at", { ascending: false }).limit(40)
    ]),
    b_switches: Promise.all([
      q.from("acq_agent_switches").select("agent_key, enabled").eq("business_id", id),
      q.from("acq_agent_prompts").select("body, tested_at").eq("business_id", id).eq("agent_key", "setter").maybeSingle(),
      q.from("acq_followup_policy").select("*").eq("business_id", id).maybeSingle(),
      state.user ? q.from("acq_user_prefs").select("language").eq("user_id", state.user.id).maybeSingle() : Promise.resolve({ data: null, error: null })
    ]),
    b_intake: Promise.all([
      q.from("acq_onboarding").select("offer, price, ideal, booking_link, criteria, disqualifiers, status, sources, draft").eq("business_id", id).maybeSingle(),
      q.from("acq_onboarding_materials").select("id, name, kind, body, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(20),
      q.from("acq_onboarding_links").select("id, expires_at, revoked_at, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(10)
    ]),
    b_promptVersions: Promise.all([
      q.from("acq_agent_prompt_versions").select("id, version, body, created_at, created_by, setter_voice").eq("business_id", id).order("version", { ascending: false }).limit(30),
      q.from("acq_comment_voice_rules").select("id, keywords, intent, message, clip_id, position").eq("business_id", id).order("position", { ascending: true }),
      q.from("acq_comment_voice_settings").select("daily_cap").eq("business_id", id).maybeSingle(),
      q.from("acq_comment_voice_log").select("id, comment_text, commenter_username, matched, queued, reason, clip_id, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(40),
      q.from("acq_comment_slots").select("when_to_send, voice_note_id").eq("business_id", id).maybeSingle()
    ])
  };
  Object.values(later).forEach((pending) => pending.catch(() => {}));
  const [settings, workforce, targets, outreach, steps, bookings, deals, reports, exceptions, activity, voices, performance, threads, ig, google, workers, dnc, setterLink, contacts, messages, conversations, outbox, connectRequests] = await Promise.all([
    q.from("acq_settings").select("*").eq("agent_id", id).maybeSingle(),
    q.from("business_workforce").select("role, status, parameters, daily_count, daily_count_on, last_run_at, last_error").eq("agent_id", id),
    q.from("acq_targets").select("id, handle, stage, peak_stage, lead_status, icp_score, source, source_detail, created_at, updated_at, bio, cta_detected, score_summary, score_model, budget, timeline, fit, qual_score, decision_maker, owner_notes, tt_category, followups, crm_state, ai_enabled, assigned_agent, tags, follower_count, is_verified, we_follow, they_follow, message_count").eq("agent_id", id).order("updated_at", { ascending: false }).limit(500),
    q.from("acq_outreach").select("*").eq("agent_id", id).limit(500),
    q.from("acq_warmup_steps").select("id, target_id, day_number, action, status, scheduled_for, action_count").eq("agent_id", id).limit(1000),
    q.from("acq_bookings").select("*").eq("agent_id", id),
    q.from("acq_deals").select("*").eq("agent_id", id).order("closed_on", { ascending: false }),
    q.from("acq_reports").select("*").eq("agent_id", id).order("period_start", { ascending: false }).limit(24),
    q.from("acq_exceptions").select("*").eq("agent_id", id).is("resolved_at", null).order("created_at", { ascending: false }),
    q.from("acq_activity").select("*").eq("agent_id", id).order("created_at", { ascending: false }).limit(80),
    q.from("acq_voice_library").select("*").eq("agent_id", id).order("updated_at", { ascending: false }),
    q.from("acq_voice_performance").select("*").eq("agent_id", id),
    q.from("ig_threads").select("id, igsid, username, state, lead_status, score, last_user_message_at, human_locked, followup_count, meet_link, updated_at").eq("business_id", id).order("updated_at", { ascending: false }).limit(100),
    q.from("ig_connections").select("business_id, username, expires_at, status, last_error, connected_at").eq("business_id", id).maybeSingle(),
    q.from("google_connections").select("business_id, email, calendar_id, expires_at, status, last_error, connected_at").eq("business_id", id).maybeSingle(),
    q.from("acq_workers").select("id, label, key_prefix, enabled, status, last_heartbeat_at, pause_reason").eq("business_id", id).order("created_at", { ascending: false }),
    q.from("acq_dnc").select("handle, reason, created_at").eq("business_id", id).order("created_at", { ascending: false }),
    q.from("acq_setter_links").select("business_id, provider, agent_hint, external_agent_id, requested_handle, status, last_tested_at, last_test_ok, last_test_error, last_synced_at, last_sync_error, last_sync_counts, webhook_seen_at").eq("business_id", id).maybeSingle(),
    q.from("acq_contacts").select("id, name, ig_handle, target_id, lead_status, last_message_at, attributes, detail_source, contact, is_converted, followups, source_detail, category, crm_state, ai_enabled, assigned_agent, tags, follower_count, is_verified, we_follow, they_follow, message_count, unread_count, automated, sales_link_id").eq("business_id", id).order("last_message_at", { ascending: false, nullsFirst: false }).limit(1000),
    q.from("acq_messages").select("id", { count: "exact", head: true }).eq("business_id", id),
    q.from("acq_conversations").select("id, contact_id").eq("business_id", id).limit(1000),
    q.from("engine_outbox").select("id, kind, status, created_at, error, result_agent_id").eq("business_id", id).order("created_at", { ascending: false }).limit(40),
    q.from("acq_channel_connect_requests").select("id, workspace_id, channel, username, status, notes, requested_by, created_at, updated_at").eq("workspace_id", id).order("created_at", { ascending: false }).limit(10)
  ]);
  if (!live()) return false;
  const firstError = [settings, workforce, targets, voices].find((res) => res.error);
  if (firstError) {
    showMessage("Could not read the pipeline", missing(firstError.error) ? "Apply the acquisition migration, then refresh." : firstError.error.message);
    return false;
  }
  state.settings = settings.data;
  state.workforce = workforce.data || [];
  state.targets = targets.data || [];
  state.outreach = outreach.error ? [] : outreach.data || [];
  state.steps = steps.error ? [] : steps.data || [];
  state.bookings = bookings.error ? [] : bookings.data || [];
  state.deals = deals.error ? [] : deals.data || [];
  state.reports = reports.error ? [] : reports.data || [];
  state.exceptions = exceptions.error ? [] : exceptions.data || [];
  state.activity = activity.error ? [] : activity.data || [];
  state.voices = voices.error ? [] : voices.data || [];
  const voiceSends = await later.voiceSends;
  state.voiceSends = voiceSends.error ? [] : voiceSends.data || [];
  const clips = await later.clips;
  if (!live()) return false;
  state.ownerClips = clips.error ? [] : clips.data || [];
  const hints = await later.hints;
  if (!live()) return false;
  state.llmKeys = hints.error || !Array.isArray(hints.data) ? [] : hints.data;
  const llmNote = await later.llmNote;
  const note = !llmNote.error && llmNote.data && llmNote.data[0] ? String(llmNote.data[0].message || "") : "";
  state.claudeNotice = /Claude API key was rejected/.test(note) ? note : "";
  const llmErrors = await later.llmErrors;
  const gatewayIg = await later.gatewayIg;
  if (!live()) return false;
  state.llmErrors = llmErrors.error ? [] : llmErrors.data || [];
  state.gatewayIg = gatewayIg.error ? null : gatewayIg.data || null;
  let assistantReplies = await later.assistantReplies;
  if (assistantReplies.error) assistantReplies = await replyQuery("role, sender, sent_at");
  if (!live()) return false;
  state.assistantReplies = assistantReplies.error ? [] : assistantReplies.data || [];
  state.performance = performance.error ? [] : performance.data || [];
  state.stats = null;
  state.leads = [];
  state.threads = threads.error ? [] : threads.data || [];
  state.ig = ig.error ? null : ig.data;
  state.google = google.error ? null : google.data;
  state.workers = workers.error ? [] : workers.data || [];
  state.dnc = dnc.error ? [] : dnc.data || [];
  state.setterLink = setterLink.error ? null : setterLink.data;
  let dmControls = await later.dmControls;
  if (dmControls.error) dmControls = await q.from("acq_dm_controls").select("enabled, killed, daily_cap, paused_reason").eq("business_id", id).maybeSingle();
  const dmLoginBeat = await later.dmLoginBeat;
  const dmCampaigns = await later.dmCampaigns;
  if (!live()) return false;
  if (!dmControls.error && dmControls.data) {
    state.autoDm = {
      enabled: dmControls.data.enabled === true,
      killed: dmControls.data.killed === true,
      cap: dmControls.data.daily_cap,
      paused: dmControls.data.paused_reason || "",
      igHandle: dmControls.data.ig_handle || "",
      sessionReady: dmControls.data.session_ready === true,
      loginLive: !dmLoginBeat.error && dmLoginBeat.data ? heartbeatFresh(dmLoginBeat.data.seen_at, new Date()) : false,
      name: "",
      handles: "",
      template: "",
      exclusions: ""
    };
  } else if (!dmControls.error) {
    state.autoDm = null;
  }
  state.dmCampaigns = dmCampaigns.error ? [] : dmCampaigns.data || [];
  const outreachRow = await later.outreachRow;
  if (!live()) return false;
  if (!outreachRow.unavailable) {
    state.machine = outreachRow.machine;
    state.outreacherConfig = outreachRow.config;
  }
  const controllerRow = await loadController(q, id);
  if (!live()) return false;
  if (controllerRow.unavailable) state.controllerUnavailable = true;
  else {
    state.controllerUnavailable = false;
    state.controller = controllerRow.state;
    state.controllerProfile = controllerRow.profile;
    state.controllerWorkflow = controllerRow.workflow;
    state.controllerActivity = controllerRow.activity;
    state.controllerCommand = controllerRow.command;
  }
  state.contacts = contacts.error ? [] : contacts.data || [];
  state.messageCount = messages.error ? 0 : messages.count || 0;
  state.conversations = conversations.error ? [] : conversations.data || [];
  const recentMessages = await later.recentMessages;
  state.recentMessages = recentMessages.error ? [] : recentMessages.data || [];
  const stageEvents = await later.stageEvents;
  state.stageEvents = stageEvents.error ? [] : stageEvents.data || [];
  state.engineMessages = [];
  state.threadMore = false;
  state.outbox = outbox.error ? [] : outbox.data || [];
  state.connectRequests = connectRequests.error ? [] : connectRequests.data || [];
  const [brief, versions, cards, notes, queue, links, schedules, assets] = await later.b_brief;
  if (!live()) return false;
  state.brief = brief.error ? null : brief.data;
  state.briefVersions = versions.error ? [] : versions.data || [];
  state.agentCards = cards.error ? [] : cards.data || [];
  state.leadNotes = notes.error ? [] : notes.data || [];
  state.messageQueue = queue.error ? [] : queue.data || [];
  state.offerLinks = links.error ? [] : links.data || [];
  state.scheduleEndpoints = schedules.error ? [] : schedules.data || [];
  state.valueAssets = assets.error ? [] : assets.data || [];
  const [followups, welcomes, manuals, reminders, commentCtas, storyCtas] = await later.b_followups;
  if (!live()) return false;
  state.followupSteps = followups.error ? [] : followups.data || [];
  if (followups.error) {
    const plainSteps = await q.from("acq_followup_steps").select("id, hours, mode, body, crm_state, asset_id").eq("business_id", id).order("hours", { ascending: true });
    state.followupSteps = plainSteps.error ? [] : plainSteps.data || [];
  }
  const [manualSteps, followSends] = await later.b_manualSteps;
  state.manualSteps = manualSteps.error ? [] : manualSteps.data || [];
  state.followupSends = followSends.error ? [] : followSends.data || [];
  state.welcomeSteps = welcomes.error ? [] : welcomes.data || [];
  state.manualFollowups = manuals.error ? [] : manuals.data || [];
  if (manuals.error) {
    const plainManual = await q.from("acq_manual_followups").select("id, contact_id, target_id, body, status, created_at").eq("business_id", id).order("created_at", { ascending: false }).limit(100);
    state.manualFollowups = plainManual.error ? [] : plainManual.data || [];
  }
  state.reminders = reminders.error ? [] : reminders.data || [];
  state.commentCtas = commentCtas.error ? [] : commentCtas.data || [];
  state.storyCtas = storyCtas.error ? [] : storyCtas.data || [];
  if (commentCtas.error) {
    const plainCtas = await q.from("acq_comment_ctas").select("id, keyword, match_mode, dm_text, button_label, button_url, agent_role, reply_to_comments, dm_anyone, public_replies").eq("business_id", id).order("created_at", { ascending: false });
    state.commentCtas = plainCtas.error ? [] : plainCtas.data || [];
  }
  const commentSettings = await later.commentSettings;
  state.commentSettings = commentSettings.error || !commentSettings.data ? { auto_reply: false, dm_without_keyword: false, public_replies: [] } : commentSettings.data;
  const [stateRules, tagRules, webhooks, apiKeys, invites, notifications, origins] = await later.b_stateRules;
  if (!live()) return false;
  state.stateRules = stateRules.error ? [] : stateRules.data || [];
  state.tagRules = tagRules.error ? [] : tagRules.data || [];
  state.webhooks = webhooks.error ? [] : webhooks.data || [];
  state.apiKeys = apiKeys.error ? [] : apiKeys.data || [];
  state.invites = invites.error ? [] : invites.data || [];
  state.notifications = notifications.error ? [] : notifications.data || [];
  state.origins = origins.error ? [] : origins.data || [];
  state.sectionErrors = {
    performance: Boolean(origins.error),
    chats: Boolean(contacts.error || targets.error),
    opportunities: Boolean(contacts.error || targets.error),
    calendar: Boolean(bookings.error),
    sops: Boolean(brief.error),
    content: Boolean(assets.error)
  };
  const syncLogs = await later.syncLogs;
  if (!live()) return false;
  state.syncLogs = syncLogs.error ? [] : syncLogs.data || [];
  const [agentPrompts, agentRoutines, agentRuns, agentActions, agentSettings] = await later.b_agentPrompts;
  if (!live()) return false;
  state.agentPrompts = agentPrompts.error ? [] : agentPrompts.data || [];
  state.agentRoutines = agentRoutines.error ? [] : agentRoutines.data || [];
  state.agentRuns = agentRuns.error ? [] : agentRuns.data || [];
  state.agentActions = agentActions.error ? [] : agentActions.data || [];
  state.agentSettings = agentSettings.error ? [] : agentSettings.data || [];
  const [setterPrompts, setterCurrent, agentTools, setterOutbox] = await later.b_setterPrompts;
  if (!live()) return false;
  state.setterPrompts = setterPrompts.error ? [] : (setterPrompts.data || []).map((row) => ({ ...row, sections: roleflowSections(row.sections) }));
  state.setterCurrentId = setterCurrent.error || !setterCurrent.data ? "" : setterCurrent.data.version_id;
  state.agentTools = agentTools.error ? [] : agentTools.data || [];
  state.setterOutbox = setterOutbox.error ? [] : setterOutbox.data || [];
  const [switches, setterPrompt, followPolicy, prefs] = await later.b_switches;
  if (!live()) return false;
  state.agentSwitches = switches.error ? [] : switches.data || [];
  state.setterPromptSaved = Boolean(setterPrompt.data && String(setterPrompt.data.body || "").trim());
  const promptWasLoaded = state.promptLoadedFor === id;
  state.setterPrompt = setterPrompt.error || !setterPrompt.data ? (promptWasLoaded ? (state.setterPrompt || "") : "") : setterPrompt.data.body || "";
  if (!state.setterPromptSaved) {
    const currentSections = state.setterPrompts.find((row) => row.id === state.setterCurrentId) || state.setterPrompts[0];
    const drafted = promptFromSections(currentSections && currentSections.sections);
    if (drafted) state.setterPrompt = drafted;
  }
  state.setterTestedAt = setterPrompt.error || !setterPrompt.data ? null : setterPrompt.data.tested_at;
  const winning = await later.winning;
  if (!live()) return false;
  state.winningConversations = winning.error ? [] : winning.data || [];
  state.sectionErrors.winning = Boolean(winning.error);
  const [intake, intakeFiles, intakeLinks] = await later.b_intake;
  if (!live()) return false;
  state.onboarding = intake.error || !intake.data ? (state.onboarding || null) : intake.data;
  state.onboardingMaterials = intakeFiles.error ? [] : intakeFiles.data || [];
  const storedSop = (state.onboardingMaterials || []).find((item) => item.name === "SOP workflow" && item.body);
  if (storedSop) state.sopWorkflow = storedSop.body;
  state.onboardingLinks = intakeLinks.error ? [] : intakeLinks.data || [];
  state.onboardingDraft = intake.data && intake.data.draft && intake.data.draft.prompt ? intake.data.draft : state.onboardingDraft;
  state.bookingLink = bookingLinkFor(state.settings && state.settings.booking_fallback_url);
  const [promptVersions, voiceRules, voiceSettings, voiceLog, commentSlot] = await later.b_promptVersions;
  if (!live()) return false;
  if (promptVersions.error) {
    const plainVersions = await q.from("acq_agent_prompt_versions").select("id, version, body, created_at, created_by").eq("business_id", id).order("version", { ascending: false }).limit(30);
    state.promptVersions = plainVersions.error ? (state.promptVersions || []) : plainVersions.data || [];
  } else state.promptVersions = promptVersions.data || [];
  // Save turns on only once this business's own prompt has loaded.
  if (!setterPrompt.error) markPromptLoaded(state, id);
  if (state.settings && state.settings.setter_voice != null) state.setterVoice = clampVoice(state.settings.setter_voice);
  state.commentVoiceRules = voiceRules.error ? [] : voiceRules.data || [];
  state.commentVoiceCap = voiceSettings.error || !voiceSettings.data ? 30 : voiceSettings.data.daily_cap;
  state.commentVoiceLog = voiceLog.error ? [] : voiceLog.data || [];
  state.commentSlot = commentSlot.error ? null : commentSlot.data;
  state.followupPolicy = followPolicy.error ? null : followPolicy.data;
  if (!prefs.error && prefs.data && (prefs.data.language === "en" || prefs.data.language === "es")) {
    state.language = writeLanguage(safeStorage(), prefs.data.language);
  }
  const selected = state.flow && state.flow.chat && state.flow.chat.startsWith("contact:") ? state.flow.chat.slice("contact:".length) : "";
  const openConversation = selected ? (state.conversations || []).find((row) => row.contact_id === selected) : null;
  if (openConversation) await loadThread(openConversation.id, "newest");
  if (!live()) return false;
  return true;
}

async function loadThread(conversationId, mode) {
  if (!state.supabase || !conversationId) {
    state.engineMessages = [];
    state.threadMore = false;
    state.threadConversationId = "";
    return;
  }
  const offset = mode === "earlier" ? (state.engineMessages || []).length : 0;
  const query = (columns) => state.supabase.from("acq_messages")
    .select(columns)
    .eq("conversation_id", conversationId)
    .eq("business_id", state.businessId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + THREAD_PAGE - 1);
  let result = await query("id, conversation_id, role, sender, body, sent_at, created_at, metadata, delivery_status");
  if (result.error) result = await query("id, conversation_id, role, sender, body, sent_at, created_at, metadata");
  const page = result.error ? [] : result.data || [];
  const chronological = page.slice().reverse();
  for (const row of chronological) {
    const path = row.metadata && row.metadata.media_path;
    if (!path) continue;
    const bucket = row.metadata.bucket || "owner-clips";
    const signed = await state.supabase.storage.from(bucket).createSignedUrl(path, 3600);
    row.playbackUrl = signed.data && signed.data.signedUrl ? signed.data.signedUrl : "";
    row.mediaKind = row.metadata.media_kind || "audio";
  }
  state.engineMessages = mode === "earlier" ? chronological.concat(state.engineMessages || []) : chronological;
  state.threadMore = page.length === THREAD_PAGE;
  state.threadConversationId = conversationId;
}

async function openChat(lead) {
  if (!state.flow) state.flow = { chat: "", chatQuery: "", chatState: "all", chatTag: "", chatAi: "all", chatUnread: "all", reminderFilter: "open", ctaPreview: "" };
  state.flow.chat = lead ? lead.kind + ":" + lead.id : "";
  const conversation = lead && lead.kind === "contact"
    ? (state.conversations || []).find((row) => row.contact_id === lead.id)
    : null;
  if (!state.supabase) {
    paint();
    return;
  }
  if (conversation) await loadThread(conversation.id, "newest");
  else {
    state.engineMessages = [];
    state.threadMore = false;
    state.threadConversationId = "";
  }
  if (lead && lead.kind === "contact" && Number(lead.unread) > 0) {
    await state.supabase.from("acq_contacts").update({ unread_count: 0 }).eq("id", lead.id).eq("business_id", state.businessId);
    const row = (state.contacts || []).find((item) => item.id === lead.id);
    if (row) row.unread_count = 0;
  }
  paint();
}

async function loadEarlier() {
  if (!state.threadConversationId) return;
  await loadThread(state.threadConversationId, "earlier");
  paint();
}

function setterTrainingLink() {
  const es = language() === "es";
  const block = el("section", { class: "agent", id: "setter-training" });
  block.append(el("h3", { text: es ? "Entrenar el setter" : "Train the Agentic Setter" }));
  block.append(el("p", { text: es
    ? "El editor del setter es el mismo en cada negocio. Ábrelo para revisar el prompt y guardarlo."
    : "The setter editor is the same on every business. Open it to review the prompt and save it." }));
  block.append(el("a", { class: "btn sm", href: "#setter" }, [es ? "Abrir el setter" : "Open the setter"]));
  return block;
}

function paint() {
  // Mid-switch, the old business's settings and panels are still in state.
  // Show the loading screen (with the new name in the header) until it loads.
  if (businessSwitching(state)) {
    markTab();
    app.innerHTML = '<div class="state" role="status" id="business-loading"><span class="skel"></span><p>Loading this business…</p></div>';
    return;
  }
  if (state.testerMode) hideBoot();
  if (state.testerMode) {
    paintTester();
    return;
  }
  parkAssistant();
  hideBoot();
  if (state.tab !== "assistant") state.assistantExpanded = false;
  markTab();
  app.innerHTML = "";
  const root = el("div", { class: "acq" });
  state.statsEmbedded = false;
  state.embedSetter = false;
  if (state.settings && state.settings.ig_paused) {
    const banner = el("div", { class: "banner", role: "status" });
    banner.append(el("p", { text: "The outreach worker is paused (" + (state.settings.ig_pause_reason || "warning") + "). Official Instagram DMs keep running. " + (state.settings.ig_pause_notes || "") }));
    if (state.canEdit) banner.append(button("Resume", resumeInstagram));
    root.append(banner);
  }
  const ui = pageUi();
  if (state.tab === "dashboard") root.append(renderDashboardHome(ui));
  if (state.tab === "performance") {
    state.statsEmbedded = true;
    root.append(renderPerformance(ui));
    root.append(renderStats(ui));
  }
  if (state.tab === "assistant") root.append(dockAssistant(ui));
  if (state.tab === "chats") root.append(renderChats(ui));
  if (state.tab === "opportunities") root.append(renderCrm(ui));
  if (state.tab === "calendar") root.append(renderCalendar(ui));
  if (state.tab === "sops") root.append(renderBusiness(ui));
  if (state.tab === "ctas") root.append(renderCtaPage(ui));
  if (state.tab === "voice") root.append(voiceLibrary());
  if (state.tab === "warmer") root.append(renderGrokAgent(ui, "warmer"));
  if (state.tab === "outreacher") root.append(renderOutreacher(ui));
  if (state.tab === "setter") root.append(renderSetter(ui));
  if (state.tab === "followup") root.append(renderFollowupsPage(ui));
  if (state.tab === "settings") {
    root.append(renderModelKey(ui));
    root.append(renderInstagramConnect(ui));
    if (!state.setterPromptSaved || new URLSearchParams(location.search).get("connect") === "1") root.append(setterTrainingLink());
    root.append(renderConfiguration(ui));
    root.append(renderSalesLinks(ui));
    root.append(renderTeam(ui));
    if (state.canManageTeam && !state.team && !state.preview) loadTeam();
  }
  if (ENGINE_TABS.has(state.tab) && state.tab !== "inbox" && state.tab !== "billing") {
    const host = el("div");
    root.append(host);
    renderEngine(state.tab, host, engineCtx());
  }
  app.append(root);
  paintChrome(pageUi());
  armOutreachPoll();
  if (state.tab !== "assistant" && state.assistantOpen && !state.assistantExpanded) revealAssistantModal();
  if (state.tab === "settings" && state.settingsFocus === "model") {
    const keyCard = document.getElementById("model-key");
    if (keyCard) keyCard.scrollIntoView({ block: "start" });
  }
  const connectCard = document.getElementById("instagram-connect") || document.getElementById("connect-instagram");
  const connectFocus = state.configKey === "connect" || new URLSearchParams(location.search).get("connect") === "1";
  if (connectCard && connectFocus) connectCard.scrollIntoView({ block: "start" });
  if (new URLSearchParams(location.search).get("menu") === "1") {
    const panel = document.getElementById("profile-panel");
    const open = document.getElementById("profile-open");
    if (panel && open) {
      panel.hidden = false;
      open.setAttribute("aria-expanded", "true");
    }
  }
  armRefresh();
  watchChats();
  watchOpportunities();
}

function watchChats() {
  if (state.chatTimer) return;
  state.chatTimer = setInterval(() => {
    if (state.tab !== "chats" || !state.supabase || !state.threadConversationId) return;
    refreshOpenThread();
  }, 4000);
  if (state.supabase && state.businessId && state.businessId !== "preview" && !state.chatChannel) {
    state.chatChannel = state.supabase.channel("chats-" + state.businessId)
      .on("postgres_changes", { event: "*", schema: "public", table: "acq_messages", filter: "business_id=eq." + state.businessId }, () => refreshOpenThread())
      .subscribe();
  }
}

async function refreshOpenThread() {
  if (!state.threadConversationId || state.chatRefreshing) return;
  state.chatRefreshing = true;
  const before = (state.engineMessages || []).map((row) => row.id + ":" + (row.delivery_status || "")).join(",");
  await loadThread(state.threadConversationId, "newest");
  const after = (state.engineMessages || []).map((row) => row.id + ":" + (row.delivery_status || "")).join(",");
  state.chatRefreshing = false;
  if (before !== after && state.tab === "chats") paint();
}

function engineCtx() {
  return {
    state,
    el,
    button,
    field,
    toast,
    bootBusiness,
    go,
    when,
    money,
    shareCents,
    uploadVoice: storeVoice,
    recordGrowth
  };
}

function dashboard() {
  return renderDashboard(pageUi());
}

function pageUi() {
  return {
    state,
    el,
    button,
    field,
    go,
    paint,
    toast,
    bootBusiness,
    leadSnapshot,
    instagramLine,
    setterLinkText,
    countToday,
    roleRow,
    roleSwitch,
    setterSwitch,
    when,
    setterPending: () => usesEngine() && (!(state.setterLink) || state.setterLink.status !== "connected"),
    businessSync: currentSync,
    icpAgentCard,
    warmupAgentCard,
    setterAgentCard,
    voiceLibrary,
    renderEngine: (tab, host) => renderEngine(tab, host, engineCtx()),
    mountInstagram: () => renderInstagramConnect(pageUi()),
    mountModelKey: () => renderModelKey(pageUi()),
    roleParams,
    mergeParams,
    enqueueEngine,
    usesEngine,
    patchSettings,
    saveLlm,
    saveShowStatus,
    recordBooking,
    testLlm,
    saveOwnerClip,
    deleteOwnerClip,
    signClip,
    shortTime,
    runChief,
    attributedCents,
    shareCents,
    money,
    percent,
    tabGroup,
    pageHeader,
    startOutreachCheckout,
    scheduleOutreachCancel,
    openOutreachBrowser,
    saveOutreachPause,
    saveControllerWorkflow,
    saveControllerPause,
    stopController,
    signAudio,
    targetDetail: leadDetail,
    saveBrief,
    saveAgent,
    restoreBrief,
    studioScore: scoreWithModel,
    studioFix: fixWithModel,
    studioEdit: editWithModel,
    studioSimulate: simulateThread,
    saveLead,
    moveOpportunity,
    addLeadNote,
    queueMessage,
    cancelQueued,
    saveOfferLink,
    saveSchedule,
    saveAsset,
    deleteRow,
    collectLeads,
    mountEngineInbox: (host) => renderEngine("inbox", host, engineCtx()),
    saveFollowupOptions,
    saveFollowupStep,
    toggleFollowupStep,
    createSuggestedLadder,
    saveManualStep,
    markManualSent,
    sendManualFromDesk,
    saveWelcomeStep,
    saveManualFollowup,
    markFollowupSent,
    draftManualFollowup,
    saveReminder,
    finishReminder,
    saveCommentCta,
    saveCommentSettings,
    storeCtaVoice,
    saveStoryCta,
    deleteFlowRow,
    draftReply,
    sendInboxReply,
    loadChatSummary,
    ignoreHandles,
    importDnc,
    openChat,
    loadEarlier,
    saveStateRule,
    saveTagRule,
    saveWebhook,
    testWebhook,
    createApiKey,
    revokeApiKey,
    cloneBusiness,
    regenerateJoin,
    disableJoin,
    teamInvite,
    teamRemove,
    saveOrigin,
    markNotification,
    syncSetter,
    saveAgentPrompt,
    restoreAgentPrompt,
    scoreAgentPrompt,
    saveRoutine,
    setRoutineEnabled,
    setAutoApprove,
    approveAction,
    rejectAction,
    language,
    setAgent,
    setSending,
    saveSetterPrompt,
    promptReady: () => promptReady(state),
    businessReady: () => businessReady(state),
    saveAutoDm,
    startDmLogin,
    disconnectDm,
    restoreSetterPrompt,
    saveBookingLink,
    saveReplyDelay,
    saveVoice,
    saveReplySplit,
    analyzePrompt,
    editPrompt,
    saveWinning,
    deleteWinning,
    buildWinningPrompt,
    checkClaude,
    saveOnboarding,
    createOnboardingLink,
    revokeOnboardingLink,
    buildOnboarding,
    approveOnboarding,
    saveSopWorkflow,
    saveBulkConversations,
    buildSop,
    applySopPrompt,
    reviewOnboardingPrompt,
    saveCommentSlot,
    sendTrial,
    transcribeTrial,
    startTrial,
    restartTrial,
    addCommentRule,
    saveCommentVoice,
    trySetter
  };
}

function language() {
  return state.language === "es" ? "es" : "en";
}

function safeStorage() {
  try { return localStorage; } catch (_error) { return null; }
}

function parkAssistant() {
  const panel = document.getElementById("assistant-panel");
  const fab = document.getElementById("assistant-open");
  if (panel && panel.parentElement !== document.body) document.body.append(panel);
  if (panel) {
    panel.classList.remove("is-docked", "is-modal");
    panel.hidden = true;
  }
  if (fab) {
    fab.hidden = false;
    fab.setAttribute("aria-expanded", "false");
  }
  document.body.classList.remove("assistant-page", "assistant-modal");
}

function revealAssistantModal() {
  const panel = document.getElementById("assistant-panel");
  const fab = document.getElementById("assistant-open");
  if (panel && panel.parentElement !== document.body) document.body.append(panel);
  if (panel) {
    panel.hidden = false;
    panel.classList.remove("is-docked");
    panel.classList.add("is-modal");
  }
  if (fab) {
    fab.hidden = false;
    fab.setAttribute("aria-expanded", "true");
  }
  document.body.classList.remove("assistant-page");
  document.body.classList.add("assistant-modal");
  paintAssistantFace();
}

function dockAssistant(ui) {
  const lang = language();
  const wrap = ui.el("div", { class: "assistant-dock" });
  wrap.append(ui.pageHeader(ui, sectionText(lang, "assistantTitle"), sectionText(lang, "assistantBody"), "assistant", "clipboard"));
  const panel = document.getElementById("assistant-panel");
  const fab = document.getElementById("assistant-open");
  if (panel) {
    panel.hidden = false;
    panel.classList.remove("is-modal");
    panel.classList.add("is-docked");
    wrap.append(panel);
  }
  if (fab) fab.hidden = true;
  document.body.classList.remove("assistant-modal");
  document.body.classList.add("assistant-page");
  paintAssistantFace();
  return wrap;
}

function paintAssistantFace() {
  const lang = language();
  const es = lang === "es";
  const ready = document.getElementById("assistant-ready");
  const hi = document.getElementById("assistant-hi");
  const hint = document.getElementById("assistant-hint");
  const note = document.getElementById("assistant-disclaimer");
  const guide = document.getElementById("assistant-guide-label");
  if (ready) ready.textContent = es ? "Listo para ayudar" : "Ready to help";
  if (hi) hi.textContent = es ? "Hola, ¿qué hacemos hoy?" : "Hi, what are we doing today?";
  if (hint) hint.textContent = es ? "Enter para enviar" : "Enter to send";
  if (note) note.textContent = es ? "El asistente de Roleflow puede equivocarse. Revisa un cambio antes de guardarlo." : "Roleflow Assistant can be wrong. Check a change before you save it.";
  if (guide) guide.textContent = es ? "Guía automática" : "Auto guide";
  const chips = [
    ["ask", es ? "Responder preguntas" : "Answer questions"],
    ["leads", es ? "Gestionar leads" : "Manage leads"],
    ["ai", es ? "Editar mi IA" : "Edit my AI"],
    ["report", es ? "Informe" : "Report"]
  ];
  chips.forEach(([mode, label]) => {
    const button = document.querySelector('#assistant-chips button[data-mode="' + mode + '"]');
    if (button) button.textContent = label;
  });
  const prompts = es
    ? ["¿Cómo conecto Instagram?", "¿Qué leads necesitan seguimiento?", "Ayúdame a ajustar el prompt del setter.", "Resume este negocio esta semana."]
    : ["How do I connect Instagram?", "Which leads need a follow-up?", "Help me tighten the setter prompt.", "Summarize this business this week."];
  document.querySelectorAll("#assistant-prompts button").forEach((button, index) => {
    const text = prompts[index];
    if (!text) return;
    button.dataset.fill = text;
    button.textContent = text + " →";
  });
  const empty = document.getElementById("assistant-empty");
  const log = document.getElementById("assistant-log");
  if (empty && log) empty.hidden = log.childElementCount > 0;
}

function bindProfile() {
  const open = document.getElementById("profile-open");
  const panel = document.getElementById("profile-panel");
  const settings = document.getElementById("profile-settings");
  const signOut = document.getElementById("profile-logout");
  if (!open || !panel) return;
  const items = () => [...panel.querySelectorAll("[role='menuitem'], [role='menuitemradio']")];
  const closeMenu = (focusOpener) => {
    panel.hidden = true;
    open.setAttribute("aria-expanded", "false");
    if (focusOpener) open.focus();
  };
  const openMenu = () => {
    panel.hidden = false;
    open.setAttribute("aria-expanded", "true");
    const first = items()[0];
    if (first) first.focus();
  };
  open.addEventListener("click", (event) => {
    event.stopPropagation();
    if (panel.hidden) openMenu();
    else closeMenu(false);
  });
  open.addEventListener("keydown", (event) => {
    if ((event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") && panel.hidden) {
      event.preventDefault();
      openMenu();
    }
  });
  document.addEventListener("click", (event) => {
    if (panel.hidden) return;
    if (panel.contains(event.target) || open.contains(event.target)) return;
    closeMenu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (panel.hidden || event.key !== "Escape") return;
    event.preventDefault();
    closeMenu(true);
  });
  panel.addEventListener("keydown", (event) => {
    const list = items();
    const index = list.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      if (!list.length) return;
      if (event.key === "Home") list[0].focus();
      else if (event.key === "End") list[list.length - 1].focus();
      else if (event.key === "ArrowDown") list[(index + 1 + list.length) % list.length].focus();
      else list[(index - 1 + list.length) % list.length].focus();
    }
  });
  panel.querySelectorAll(".lang-flag").forEach((button) => {
    button.addEventListener("click", () => saveLanguage(button.dataset.lang));
  });
  if (settings) settings.addEventListener("click", () => { closeMenu(false); go("settings"); });
  if (signOut) signOut.addEventListener("click", () => logout());
}

function bindShell() {
  const theme = document.getElementById("theme-toggle");
  if (theme) theme.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("roleflow.theme", next); } catch (_error) { /* private mode */ }
    theme.setAttribute("aria-label", next === "dark" ? "Switch to light" : "Switch to dark");
  });
  const launch = document.getElementById("command-launch");
  if (launch) launch.addEventListener("click", () => {
    const modal = document.getElementById("command-modal");
    const input = document.getElementById("command-input");
    if (!modal || !input) return;
    modal.hidden = false;
    input.value = "";
    input.dispatchEvent(new Event("input"));
    input.focus();
  });
}

function renderPanelHome(ui) {
  const lang = language();
  const es = lang === "es";
  const wrap = el("div", { class: "start-home" });
  wrap.append(el("h2", { class: "start-title", text: es ? "Configura tu setter de IA para vender por ti 24/7 en menos de 30 minutos" : "Set up your AI setter to sell for you 24/7 in under 30 minutes" }));
  wrap.append(el("p", { class: "start-sub", text: es ? "Conecta Instagram, revisa el negocio y prueba el chat. Los resultados varían." : "Connect Instagram, review the business, and test the chat. Results vary." }));
  const split = el("div", { class: "start-split" });
  const player = el("div", { class: "start-video" });
  const frame = document.createElement("iframe");
  frame.src = "https://share.descript.com/embed/XJIQMjM0Q1N";
  frame.title = es ? "Recorrido de Roleflow" : "Roleflow walkthrough";
  frame.loading = "lazy";
  frame.allow = "fullscreen; picture-in-picture";
  frame.setAttribute("allowfullscreen", "");
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  player.append(frame);
  const fallback = el("p", { class: "mute" });
  fallback.append(el("a", { href: "https://share.descript.com/view/XJIQMjM0Q1N", target: "_blank", rel: "noopener" }, [es ? "Abrir el vídeo" : "Open the video"]));
  player.append(fallback);
  split.append(player, firstSteps(lang));
  wrap.append(split);
  return wrap;
}

function firstSteps(lang) {
  const es = lang === "es";
  const ig = state.ig;
  const igDone = Boolean(ig && ig.status === "connected" && (!ig.business_id || ig.business_id === state.businessId));
  const reviewed = Boolean(state.settings && state.settings.onboarding_step === "live");
  const promptDone = Boolean(String(state.setterPrompt || "").trim());
  const tested = Boolean(state.setterTestedAt);
  const steps = [
    { id: "instagram", done: igDone, title: es ? "Conectar Instagram" : "Connect Instagram", action: es ? "Conectar" : "Connect", go: "instagram" },
    { id: "review", done: reviewed, title: es ? "Revisar tu negocio" : "Review your business", action: es ? "Revisar" : "Review", go: "sops" },
    { id: "prompt", done: promptDone, title: es ? "Configurar prompt y SOP" : "Set up prompt/SOP", action: es ? "Abrir" : "Open", go: "sops" },
    { id: "test", done: tested, title: es ? "Probar el chat" : "Test chat", action: es ? "Probar" : "Test", go: "setter" }
  ];
  const doneCount = steps.filter((step) => step.done).length;
  const active = steps.find((step) => !step.done) || null;
  const card = el("section", { class: "steps-card" });
  card.append(el("h3", { text: es ? "Primeros pasos" : "First steps" }));
  const bar = el("div", { class: "steps-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(steps.length), "aria-valuenow": String(doneCount) });
  const fill = el("span");
  fill.style.width = Math.round((doneCount / steps.length) * 100) + "%";
  bar.append(fill);
  card.append(bar);
  steps.forEach((step, index) => {
    const row = el("div", { class: "step" + (step.done ? " done" : "") + (active && active.id === step.id ? " active" : "") });
    row.append(el("span", { class: "step-mark", text: step.done ? "✓" : String(index + 1) }));
    const copy = el("div", { class: "step-copy" });
    copy.append(el("strong", { text: step.title }));
    if (active && active.id === step.id) copy.append(button(step.action, () => go(step.go)));
    row.append(copy);
    card.append(row);
  });
  return card;
}

function nextStepCard() {
  try { if (localStorage.getItem("roleflow.nextstep") === "hide") return null; } catch (_error) { /* private mode */ }
  const lang = language();
  const ig = state.ig;
  const connected = Boolean(ig && ig.status === "connected" && (!ig.business_id || ig.business_id === state.businessId));
  const step = state.settings && state.settings.onboarding_step;
  const needsBrief = Boolean(step && step !== "live");
  if (connected && !needsBrief) return null;
  const card = el("aside", { class: "next-card", id: "next-card" });
  const copy = el("div");
  copy.append(
    el("strong", { text: sectionText(lang, connected ? "nextBriefTitle" : "nextIgTitle") }),
    el("p", { text: sectionText(lang, connected ? "nextBriefBody" : "nextIgBody") })
  );
  const goNext = button(sectionText(lang, connected ? "nextBriefCta" : "nextIgCta"), () => go(connected ? "sops" : "instagram"));
  const hide = button(sectionText(lang, "nextHide"), () => {
    try { localStorage.setItem("roleflow.nextstep", "hide"); } catch (_error) { /* private mode */ }
    const node = document.getElementById("next-card");
    if (node) node.remove();
  });
  hide.classList.add("ghost");
  card.append(copy, el("div", { class: "filters" }, [goNext, hide]));
  return card;
}

function accountIdentity() {
  const profile = state.accountProfile;
  const member = (state.memberProfiles || []).find((row) => state.user && row.id === state.user.id);
  const meta = state.user && state.user.user_metadata;
  const email = (profile && profile.email) || (member && member.email) || (state.user && state.user.email) || "";
  const name = (profile && profile.full_name) || (member && member.full_name) || (meta && (meta.full_name || meta.name)) || email;
  return { name: String(name || "").trim(), email: String(email || "").trim() };
}

function paintProfile() {
  const open = document.getElementById("profile-open");
  const es = language() === "es";
  const identity = accountIdentity();
  const shown = identity.name || identity.email;
  const letter = (shown || "R").trim().charAt(0).toUpperCase() || "R";
  const avatar = document.getElementById("profile-avatar");
  const name = document.getElementById("profile-name");
  const email = document.getElementById("profile-email");
  if (avatar) avatar.textContent = letter;
  if (name) name.textContent = shown || (es ? "Cuenta" : "Account");
  if (email) email.textContent = identity.email;
  if (open) open.setAttribute("aria-label", (es ? "Menú de la cuenta" : "Account menu") + (shown ? " " + shown : ""));
  const settings = document.getElementById("profile-settings");
  const support = document.getElementById("profile-support");
  const signOut = document.getElementById("profile-logout");
  if (settings) settings.textContent = es ? "Ajustes" : "Settings";
  if (support) support.textContent = es ? "Soporte" : "Support";
  if (signOut) signOut.textContent = es ? "Cerrar sesión" : "Sign out";
  document.querySelectorAll(".lang-flag").forEach((button) => {
    const on = button.dataset.lang === language();
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-checked", on ? "true" : "false");
  });
  const group = document.querySelector(".profile-lang");
  if (group) group.setAttribute("aria-label", es ? "Idioma" : "Language");
}

async function saveLanguage(value) {
  state.language = writeLanguage(safeStorage(), value);
  paint();
  if (!state.supabase || !state.user) return;
  try {
    await dashboardCall({ action: "save_language", language: state.language });
  } catch (error) {
    const saved = await state.supabase.from("acq_user_prefs").upsert({
      user_id: state.user.id,
      language: state.language,
      updated_at: new Date().toISOString()
    });
    if (saved.error && !missing(saved.error)) toast(error.message || saved.error.message, "bad");
  }
}

async function dashboardCall(body) {
  const { data, error } = await state.supabase.functions.invoke("client-dashboard", {
    body: { business_id: state.businessId, ...body }
  });
  if (error) throw new Error(error.message || "The dashboard could not save.");
  if (data && data.ok === false) throw new Error(data.error || "The dashboard could not save.");
  return data || {};
}

async function setAgent(key, enabled) {
  if (waitForBusiness()) return;
  if (!state.canEdit) {
    toast("You can't edit this business.", "bad");
    return;
  }
  if (enabled && (key === "warmer" || key === "outreacher")) {
    toast(language() === "es" ? "Próximamente. Este agente no se puede activar." : "Coming soon. This agent cannot be turned on.", "bad");
    return;
  }
  if (enabled && key === "setter") {
    const gate = gateSetter(state);
    if (!gate.ok) {
      toast(gate.error, "bad");
      return;
    }
  }
  if (enabled && !window.confirm(agentText(language()).confirm)) return;
  const next = (state.agentSwitches || []).filter((row) => row.agent_key !== key).concat([{ agent_key: key, enabled: enabled === true }]);
  if (!state.supabase) {
    state.agentSwitches = next;
    paint();
    return;
  }
  try {
    if (key === "setter" && enabled === true) {
      const status = advanceStatus(state.onboarding && state.onboarding.status, "live");
      state.onboarding = Object.assign({}, state.onboarding || {}, { status });
      await state.supabase.from("acq_onboarding").update({ status, updated_at: new Date().toISOString() }).eq("business_id", state.businessId);
    }
    const saved = await dashboardCall({ action: "set_agent", agent_key: key, enabled: enabled === true });
    state.agentSwitches = next.map((row) => row.agent_key === key ? { agent_key: key, enabled: saved.enabled === true } : row);
    paint();
  } catch (error) {
    toast(error.message, "bad");
  }
}

function rememberPrompt(body, version, testedAt) {
  state.setterPrompt = body;
  state.setterDraft = body;
  if (testedAt !== undefined) state.setterTestedAt = testedAt;
  if (version) {
    state.promptVersions = [version].concat((state.promptVersions || []).filter((row) => row.id !== version.id && Number(row.version) !== Number(version.version)));
    if (version.setter_voice != null) state.setterVoice = clampVoice(version.setter_voice);
  }
}

let dmLoginWatch = 0;

async function startDmLogin() {
  if (!state.supabase || state.businessId === "preview" || !state.autoDm || state.autoDm.loginLive !== true) return;
  const token = mintLoginToken();
  const url = panelLoginHash(token);
  if (!url) return;
  const tokenHash = await hashLoginToken(token);
  const saved = await state.supabase.from("acq_dm_login_links").insert({
    business_id: state.businessId,
    token_hash: tokenHash,
    purpose: "login",
    expires_at: loginExpiry(new Date())
  });
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  const popup = window.open(url, "roleflow-ig-login", "popup,width=480,height=860");
  if (!popup) {
    toast(language() === "es" ? "Permite la ventana de acceso." : "Allow the login window.", "bad");
    return;
  }
  state.autoDm = Object.assign({}, state.autoDm, { loginError: "" });
  watchDmLogin(++dmLoginWatch, state.businessId);
}

async function watchDmLogin(generation, businessId) {
  const started = Date.now();
  while (generation === dmLoginWatch && Date.now() - started < LOGIN_TTL_MS) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    if (generation !== dmLoginWatch || state.businessId !== businessId || !state.supabase) return;
    const row = await state.supabase.from("acq_dm_controls").select("ig_handle, session_ready").eq("business_id", businessId).maybeSingle();
    if (!row || row.error || !row.data || row.data.session_ready !== true || !row.data.ig_handle) continue;
    state.autoDm = Object.assign({}, state.autoDm, {
      igHandle: row.data.ig_handle,
      sessionReady: true,
      loginError: "",
      enabled: state.autoDm.enabled === true
    });
    paint();
    return;
  }
}

async function disconnectDm() {
  if (!state.supabase || state.businessId === "preview") {
    state.autoDm = Object.assign({}, state.autoDm, { sessionReady: false, igHandle: "" });
    paint();
    return;
  }
  const token = mintLoginToken();
  const tokenHash = await hashLoginToken(token);
  const saved = await state.supabase.from("acq_dm_login_links").insert({
    business_id: state.businessId,
    token_hash: tokenHash,
    purpose: "disconnect",
    expires_at: loginExpiry(new Date())
  });
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  const started = Date.now();
  while (Date.now() - started < 20000) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const row = await state.supabase.from("acq_dm_controls").select("ig_handle, session_ready").eq("business_id", state.businessId).maybeSingle();
    if (row && !row.error && row.data && row.data.session_ready !== true) {
      state.autoDm = Object.assign({}, state.autoDm, { sessionReady: false, igHandle: "", enabled: state.autoDm.enabled === true });
      paint();
      return;
    }
  }
  toast(language() === "es" ? "No se pudo desconectar." : "Could not disconnect.", "bad");
}

async function setSending(enabled) {
  if (!state.canEdit) {
    toast(language() === "es" ? "No puedes editar este negocio." : "You can't edit this business.", "bad");
    return;
  }
  const current = state.autoDm || {};
  if (current.killed === true) {
    toast(switchesText(language()).sendingStopped, "bad");
    return;
  }
  if (enabled === true && !window.confirm(switchesText(language()).confirmSending)) return;
  const next = Object.assign({}, current, { enabled: enabled === true });
  if (!state.supabase || state.businessId === "preview") {
    state.autoDm = next;
    paint();
    return;
  }
  const saved = await state.supabase.from("acq_dm_controls").upsert({
    business_id: state.businessId,
    enabled: enabled === true,
    updated_at: new Date().toISOString()
  }, { onConflict: "business_id" }).select("enabled, killed").maybeSingle();
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  state.autoDm = Object.assign({}, next, saved.data ? { enabled: saved.data.enabled === true, killed: saved.data.killed === true } : {});
  toast(agentText(language()).saved);
  paint();
}

async function saveAutoDm(draft) {
  const previous = state.autoDm || {};
  const next = Object.assign({}, previous, draft || {});
  state.autoDm = next;
  if (!state.supabase || state.businessId === "preview") {
    toast(language() === "es" ? "Guardado. No se envía nada mientras esté apagado." : "Saved. Nothing sends while this is off.");
    paint();
    return;
  }
  const controls = await state.supabase.from("acq_dm_controls").upsert({
    business_id: state.businessId,
    enabled: next.enabled === true,
    killed: next.killed === true,
    daily_cap: clampDmCap(next.cap),
    updated_at: new Date().toISOString()
  });
  if (controls.error) {
    toast(controls.error.message, "bad");
    return;
  }
  if (String(next.name || "").trim() || String(next.template || "").trim()) {
    const saved = await state.supabase.from("acq_dm_campaigns").insert({
      business_id: state.businessId,
      name: String(next.name || "Campaign").slice(0, 80),
      template: String(next.template || "").slice(0, 1000),
      handles: String(next.handles || "").slice(0, 8000),
      exclusions: String(next.exclusions || "").slice(0, 8000),
      enabled: next.enabled === true && next.killed !== true
    }).select("id, name, template, handles, exclusions, enabled").single();
    if (saved.error) {
      toast(saved.error.message, "bad");
      return;
    }
    state.dmCampaigns = [saved.data].concat(state.dmCampaigns || []);
  }
  toast(language() === "es" ? "Guardado. El setter no se enciende con esto." : "Saved. This does not turn the setter on.");
  paint();
}

async function saveSetterPrompt(value) {
  if (!state.canEdit && !state.canEditPrompt) {
    toast("You can't edit this business.", "bad");
    return false;
  }
  const target = promptSaveTarget(state);
  if (!target) {
    toast(language() === "es" ? "Espera a que cargue el prompt de este negocio." : "Wait for this business's prompt to load.", "bad");
    return false;
  }
  const body = String(value || "").trim();
  if (!state.supabase) {
    const versions = state.promptVersions || [];
    const latest = versions.reduce((max, row) => Math.max(max, Number(row.version) || 0), 0);
    const current = versions.find((row) => Number(row.version) === latest);
    if (!current || current.body !== body) {
      const version = { id: "local-" + (latest + 1), version: latest + 1, body, created_at: new Date().toISOString(), created_by: state.user && state.user.id };
      state.promptVersions = [version].concat(versions);
      state.setterTestedAt = null;
    }
    state.setterPrompt = body;
    state.promptDraft = null;
    toast(agentText(language()).saved);
    paint();
    return true;
  }
  try {
    const saved = await dashboardCall({ action: "save_prompt", business_id: target, prompt: body, voice: state.testerMode ? undefined : clampVoice(state.setterVoice) });
    if (!stillOn(state, target)) return false;
    rememberPrompt(saved.prompt || body, saved.version, saved.tested_at);
    toast(agentText(language()).saved);
    state.promptDraft = null;
    paint();
    return true;
  } catch (error) {
    toast(error.message, "bad");
    return false;
  }
}

async function saveWinning(input) {
  if (!state.canEdit) {
    toast("You can't edit this business.", "bad");
    return;
  }
  const raw = String(input && input.raw_text || "").trim();
  if (!raw) {
    toast(language() === "es" ? "Pega una conversación." : "Paste a conversation.", "bad");
    return;
  }
  const row = {
    id: input.id || "",
    title: String(input.title || raw.split("\n")[0]).slice(0, 80),
    raw_text: raw.slice(0, 20000),
    messages: Array.isArray(input.messages) ? input.messages : [],
    outcome: input.outcome === "booked" || input.outcome === "closed" ? input.outcome : "",
    notes: String(input.notes || "").slice(0, 1000)
  };
  if (!state.supabase) {
    const saved = { ...row, id: row.id || "win-" + Date.now(), created_at: new Date().toISOString() };
    state.winningConversations = [saved].concat((state.winningConversations || []).filter((item) => item.id !== saved.id));
    state.winningEdit = null;
    state.winningRaw = "";
    toast(agentText(language()).saved);
    paint();
    return;
  }
  const payload = {
    business_id: state.businessId,
    title: row.title,
    raw_text: row.raw_text,
    messages: row.messages,
    outcome: row.outcome,
    notes: row.notes,
    updated_at: new Date().toISOString(),
    updated_by: state.user && state.user.id
  };
  const query = row.id
    ? state.supabase.from("acq_winning_conversations").update(payload).eq("id", row.id).eq("business_id", state.businessId).select("id, title, raw_text, messages, outcome, notes, created_at, updated_at").single()
    : state.supabase.from("acq_winning_conversations").insert(payload).select("id, title, raw_text, messages, outcome, notes, created_at, updated_at").single();
  const saved = await query;
  if (saved.error) {
    toast(saved.error.message || "The conversation was not saved.", "bad");
    return;
  }
  state.winningConversations = [saved.data].concat((state.winningConversations || []).filter((item) => item.id !== saved.data.id));
  state.winningEdit = null;
  state.winningRaw = "";
  toast(agentText(language()).saved);
  paint();
}

async function deleteWinning(row) {
  if (!state.canEdit || !row) return;
  if (!state.supabase) {
    state.winningConversations = (state.winningConversations || []).filter((item) => item.id !== row.id);
    if (state.winningEdit && state.winningEdit.id === row.id) state.winningEdit = null;
    paint();
    return;
  }
  const removed = await state.supabase.from("acq_winning_conversations").delete().eq("id", row.id).eq("business_id", state.businessId);
  if (removed.error) {
    toast(removed.error.message || "The conversation was not deleted.", "bad");
    return;
  }
  state.winningConversations = (state.winningConversations || []).filter((item) => item.id !== row.id);
  paint();
}

function openPromptDraft(body) {
  const next = String(body || "").trim();
  if (!next) return;
  state.promptDraft = { body: next, base: state.setterPrompt || "" };
  state.setterDraft = next;
  state.setterDesk = Object.assign({}, state.setterDesk || {}, {
    businessId: state.businessId,
    mode: "prompts",
    editing: true,
    showDiff: true,
    format: "text",
    showPreview: false,
    panel: ""
  });
  go("setter");
}

async function buildWinningPrompt() {
  const rows = state.winningConversations || [];
  if (!rows.length && !String(state.winningRaw || "").trim()) {
    toast(language() === "es" ? "Pega una conversación." : "Paste a conversation.", "bad");
    return;
  }
  if (!state.supabase) {
    const conversations = rows.length ? rows : [{ raw_text: state.winningRaw, messages: state.winningParse && state.winningParse.messages, outcome: "", notes: "" }];
    const examples = transcriptsForModel(conversations).flatMap((row) => row.lines).slice(0, 8).join("\n");
    openPromptDraft([
      "You are the setter for this business. Match the winning conversations: short lines, the same casing, and one question at a time.",
      "Business:\n" + (draftBrief(state.brief && state.brief.fields) || "needs input"),
      STANDING_RULES.join("\n"),
      "Examples:\n" + (examples || "needs input")
    ].join("\n\n"));
    return;
  }
  const target = state.businessId;
  try {
    const saved = await dashboardCall({ action: "build_setter_prompt", business_id: target });
    if (!stillOn(state, target)) return;
    openPromptDraft(saved.reply || "");
    if (saved.provider_label) toast(saved.provider_label + (saved.model ? " · " + saved.model : ""));
  } catch (error) {
    toast(error.message, "bad");
  }
}

function readIntakeForm(values) {
  return {
    offer: String(values.offer || "").trim(),
    price: String(values.price || "").trim(),
    ideal: String(values.ideal || "").trim(),
    booking_link: String(values.booking_link || "").trim(),
    criteria: String(values.criteria || "").trim(),
    disqualifiers: String(values.disqualifiers || "").trim()
  };
}

async function persistOnboarding(patch) {
  const next = Object.assign({}, state.onboarding || {}, patch);
  state.onboarding = next;
  if (!state.supabase) return true;
  const saved = await state.supabase.from("acq_onboarding").upsert({
    business_id: state.businessId,
    offer: next.offer || "",
    price: next.price || "",
    ideal: next.ideal || "",
    booking_link: next.booking_link || "",
    criteria: next.criteria || "",
    disqualifiers: next.disqualifiers || "",
    status: next.status || "",
    sources: next.sources || {},
    draft: state.onboardingDraft || next.draft || {},
    updated_at: new Date().toISOString(),
    updated_by: state.user && state.user.id
  });
  if (saved.error) {
    toast(saved.error.message || "Onboarding was not saved.", "bad");
    return false;
  }
  return true;
}

async function saveOnboarding(values, docs, transcript) {
  if (!state.canEdit) return;
  const form = readIntakeForm(values);
  state.onboarding = Object.assign({}, state.onboarding || {}, form, { status: advanceStatus(state.onboarding && state.onboarding.status, "materials") });
  if (!state.supabase) {
    if (String(docs || "").trim()) state.onboardingMaterials = [{ id: "local-doc", name: "Pasted notes", kind: "text" }].concat(state.onboardingMaterials || []);
    if (String(transcript || "").trim()) {
      state.winningConversations = [{ id: "local-win", raw_text: transcript, messages: [], outcome: "", notes: "" }].concat(state.winningConversations || []);
    }
    toast(agentText(language()).saved);
    paint();
    return;
  }
  const ok = await persistOnboarding(state.onboarding);
  if (!ok) return;
  if (String(docs || "").trim()) {
    await state.supabase.from("acq_onboarding_materials").insert({ business_id: state.businessId, kind: "text", name: "Pasted notes", body: String(docs).slice(0, 80000) });
  }
  if (String(transcript || "").trim()) await saveWinning({ raw_text: transcript, messages: [], outcome: "", notes: "" });
  toast(agentText(language()).saved);
  paint();
}

async function createOnboardingLink() {
  if (!state.canEdit) return;
  if (!state.supabase) {
    state.onboardingShare = location.origin + "/account/onboarding/?preview=1";
    paint();
    return;
  }
  try {
    const created = await dashboardCall({ action: "create_onboarding_link" });
    state.onboardingShare = location.origin + created.path;
    state.onboardingLinks = [{ id: created.link_id, expires_at: created.expires_at, revoked_at: null }].concat(state.onboardingLinks || []);
    paint();
  } catch (error) {
    toast(error.message, "bad");
  }
}

async function revokeOnboardingLink(link) {
  if (!state.canEdit || !link) return;
  if (!state.supabase) {
    state.onboardingLinks = (state.onboardingLinks || []).map((item) => item.id === link.id ? { ...item, revoked_at: new Date().toISOString() } : item);
    paint();
    return;
  }
  try {
    await dashboardCall({ action: "revoke_onboarding_link", link_id: link.id });
    state.onboardingLinks = (state.onboardingLinks || []).map((item) => item.id === link.id ? { ...item, revoked_at: new Date().toISOString() } : item);
    paint();
  } catch (error) {
    toast(error.message, "bad");
  }
}

async function buildOnboarding(values) {
  const form = readIntakeForm(values || state.onboarding || {});
  if (!state.supabase) {
    const draft = normalizeDraft(null, intakeBundle({
      form,
      materials: [{ text: "A bilingual growth system for real estate agents." }],
      conversations: state.winningConversations || []
    }));
    state.onboardingDraft = draft;
    state.onboarding = Object.assign({}, state.onboarding || {}, form, { status: advanceStatus(state.onboarding && state.onboarding.status, "drafted"), sources: draft.sources });
    state.promptDraft = { body: draft.prompt, base: state.setterPrompt || "" };
    toast(language() === "es" ? "Borrador listo. Nada se activó." : "Draft ready. Nothing was turned on.");
    paint();
    return;
  }
  try {
    const saved = await dashboardCall({ action: "build_onboarding" });
    const details = saved.prompt ? JSON.parse(saved.prompt) : {};
    state.onboardingDraft = { fields: details.fields || {}, sources: details.sources || {}, missing: details.missing || [], prompt: saved.reply || "" };
    state.onboarding = Object.assign({}, state.onboarding || {}, { status: advanceStatus(state.onboarding && state.onboarding.status, "drafted") });
    state.promptDraft = { body: saved.reply || "", base: state.setterPrompt || "" };
    paint();
  } catch (error) {
    toast(error.message, "bad");
    paint();
  }
}

async function saveSopWorkflow(text) {
  const body = String(text || "").trim();
  if (!body && !(document.getElementById("sop-file") && document.getElementById("sop-file").files[0])) {
    toast(language() === "es" ? "Pega el SOP." : "Paste the SOP.", "bad");
    return;
  }
  if (!state.onboardingMaterials) state.onboardingMaterials = [];
  if (body) {
    state.onboardingMaterials = [{ id: "sop-text", name: "SOP workflow", kind: "text" }].concat(state.onboardingMaterials.filter((item) => item.name !== "SOP workflow"));
    state.sopWorkflow = body;
  }
  if (!state.onboarding) state.onboarding = {};
  state.onboarding.status = advanceStatus(state.onboarding.status, "materials");
  if (!state.supabase) {
    toast(agentText(language()).saved);
    paint();
    return;
  }
  const saved = await state.supabase.from("acq_onboarding_materials").insert({
    business_id: state.businessId,
    kind: "text",
    name: "SOP workflow",
    body: body.slice(0, 80000)
  });
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  const file = document.getElementById("sop-file") && document.getElementById("sop-file").files[0];
  if (file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    bytes.forEach((part) => { binary += String.fromCharCode(part); });
    await dashboardCall({ action: "upload_onboarding", name: file.name, data: btoa(binary) });
  }
  toast(agentText(language()).saved);
  paint();
}

async function saveBulkConversations(text) {
  const threads = parseBulkThreads(text);
  if (!threads.length) {
    toast(language() === "es" ? "Pega al menos una conversación." : "Paste at least one conversation.", "bad");
    return;
  }
  if (!state.supabase) {
    const rows = threads.map((thread, index) => ({
      id: "bulk-" + index + "-" + Date.now(),
      title: thread.label,
      raw_text: thread.raw_text,
      messages: thread.messages,
      outcome: thread.outcome,
      notes: thread.notes,
      created_at: new Date().toISOString()
    }));
    state.winningConversations = rows.concat(state.winningConversations || []);
    toast(agentText(language()).saved);
    paint();
    return;
  }
  for (const thread of threads) {
    await saveWinning({ raw_text: thread.raw_text, messages: thread.messages, outcome: thread.outcome, notes: thread.notes, title: thread.label });
  }
}

async function buildSop(workflow, threads) {
  state.sopError = "";
  const pending = String(threads || "").trim() ? parseBulkThreads(threads) : [];
  try {
    if (!state.supabase) {
      const extra = pending.map((thread, index) => ({
        id: "bulk-build-" + index,
        outcome: thread.outcome,
        raw_text: thread.raw_text
      }));
      state.sopReview = localSopReview(workflow || state.sopWorkflow, extra.concat(state.winningConversations || []));
      if (!state.onboarding) state.onboarding = {};
      state.onboarding.status = advanceStatus(state.onboarding.status, "drafted");
      paint();
      return;
    }
    if (String(workflow || "").trim()) await saveSopWorkflow(workflow);
    for (const thread of pending) {
      await saveWinning({ raw_text: thread.raw_text, messages: thread.messages, outcome: thread.outcome, notes: thread.notes, title: thread.label });
    }
    const saved = await dashboardCall({ action: "build_onboarding" });
    const details = saved.prompt ? JSON.parse(saved.prompt) : {};
    state.sopReview = {
      playbook: details.playbook || {},
      missing: details.missing || [],
      prompt: saved.reply || ""
    };
    state.onboarding = Object.assign({}, state.onboarding || {}, { status: advanceStatus(state.onboarding && state.onboarding.status, "drafted") });
    paint();
  } catch (error) {
    state.sopError = error.message || "The setter was not built.";
    paint();
  }
}

async function applySopPrompt(prompt) {
  const saved = await saveSetterPrompt(prompt);
  if (saved === false) {
    state.sopError = language() === "es" ? "El prompt no se guardó." : "The prompt was not saved.";
    paint();
    return;
  }
  state.sopReview = null;
  if (state.setterDesk) state.setterDesk.mode = "prompts";
  go("setter");
}

function reviewOnboardingPrompt() {
  const draft = state.onboardingDraft;
  if (!draft || !draft.prompt) return;
  openPromptDraft(draft.prompt);
}

async function approveOnboarding() {
  const draft = state.onboardingDraft;
  if (!state.canEdit || !draft) return;
  const versions = state.promptVersions || [];
  const latest = versions.reduce((max, row) => Math.max(max, Number(row.version) || 0), 0);
  if (!state.supabase) {
    state.brief = { fields: Object.assign({}, (state.brief && state.brief.fields) || {}, draft.fields || {}) };
    state.setterPrompt = draft.prompt;
    state.setterDraft = draft.prompt;
    state.promptVersions = [{ id: "local-" + (latest + 1), version: latest + 1, body: draft.prompt, created_at: new Date().toISOString(), created_by: state.user && state.user.id }].concat(versions);
    state.onboarding = Object.assign({}, state.onboarding || {}, { status: advanceStatus(state.onboarding && state.onboarding.status, "approved") });
    state.promptDraft = { body: draft.prompt, base: state.setterPrompt };
    toast(language() === "es" ? "Borradores aprobados. El setter sigue apagado." : "Drafts approved. The setter stays off.");
    paint();
    return;
  }
  await saveBrief(draft.fields || {}, state.agentCards || [], "Onboarding");
  await saveSetterPrompt(draft.prompt);
  state.onboarding = Object.assign({}, state.onboarding || {}, { status: advanceStatus(state.onboarding && state.onboarding.status, "approved"), sources: draft.sources || {} });
  await persistOnboarding(state.onboarding);
  paint();
}

async function checkClaude() {
  if (!state.supabase) {
    const health = new URLSearchParams(location.search).get("health");
    if (health === "fail") return { ok: false, provider: "anthropic", model: "claude-sonnet-5-5", key_present: true, key_kind: "usr", status: 401, error: "The platform key was rejected." };
    return { ok: true, provider: "anthropic", model: "claude-sonnet-5-5", key_present: true, key_kind: "usr", status: 200, error: "" };
  }
  return dashboardCall({ action: "claude_health" });
}

async function restoreSetterPrompt(version) {
  if ((!state.canEdit && !state.canEditPrompt) || !version) return;
  if (!state.supabase) {
    await saveSetterPrompt(version.body);
    return;
  }
  const target = promptSaveTarget(state);
  if (!target) {
    toast(language() === "es" ? "Espera a que cargue el prompt de este negocio." : "Wait for this business's prompt to load.", "bad");
    return;
  }
  if (!(state.promptVersions || []).some((row) => row.id === version.id)) {
    toast(language() === "es" ? "Esa versión no es de este negocio." : "That version is not from this business.", "bad");
    return;
  }
  try {
    const saved = await dashboardCall({ action: "restore_prompt", business_id: target, version_id: version.id });
    if (!stillOn(state, target)) return;
    if (saved.voice != null) state.setterVoice = clampVoice(saved.voice);
    rememberPrompt(saved.prompt || version.body, saved.version, saved.tested_at);
    toast(agentText(language()).saved);
    paint();
  } catch (error) {
    toast(error.message, "bad");
  }
}

async function saveReplyDelay(min, max) {
  const problem = delayError(min, max);
  if (problem) {
    toast(problem, "bad");
    return;
  }
  const patch = {
    reply_delay_seconds: Number(min),
    reply_delay_max_seconds: Number(max)
  };
  if (!state.supabase) {
    state.settings = Object.assign({}, state.settings, patch);
    toast(agentText(language()).saved);
    return;
  }
  await patchSettings(patch);
}

async function saveReplySplit(value) {
  const words = Math.max(0, Math.min(80, Math.round(Number(value) || 0)));
  const patch = { reply_split_words: words };
  if (!state.supabase) {
    state.settings = Object.assign({}, state.settings, patch);
    toast(agentText(language()).saved);
    paint();
    return;
  }
  await patchSettings(patch);
}

async function saveBookingLink(value) {
  if (!state.canEdit) {
    toast("You can't edit this business.", "bad");
    return;
  }
  const link = String(value || "").trim();
  state.bookingLink = bookingLinkFor(link);
  if (state.settings) state.settings.booking_fallback_url = link;
  if (!state.supabase) {
    toast(agentText(language()).saved);
    return;
  }
  try {
    const saved = await dashboardCall({ action: "save_booking_link", booking_link: link });
    state.bookingLink = saved.booking_link || state.bookingLink;
    if (state.settings) state.settings.booking_fallback_url = link;
    toast(agentText(language()).saved);
  } catch (error) {
    toast(error.message, "bad");
  }
}

function previewToneUrl() {
  const rate = 8000;
  const count = 3200;
  const bytes = new Uint8Array(44 + count);
  const view = new DataView(bytes.buffer);
  bytes.set([82, 73, 70, 70], 0);
  view.setUint32(4, 36 + count, true);
  bytes.set([87, 65, 86, 69, 102, 109, 116, 32], 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  bytes.set([100, 97, 116, 97], 36);
  view.setUint32(40, count, true);
  for (let i = 0; i < count; i += 1) bytes[44 + i] = 128 + Math.round(28 * Math.sin((2 * Math.PI * 440 * i) / rate));
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}

function ensureTrial() {
  if (!trialBelongsTo(state.setterTrial, state.businessId)) {
    const activated = activateTrial(state.businessId, state.setterTrial, state.trialByWorkspace);
    state.setterTrial = activated.trial;
    state.trialByWorkspace = activated.store;
  }
  return state.setterTrial;
}

function startTrial(scenario) {
  const previous = state.setterTrial;
  const epoch = ((previous && previous.epoch) || 0) + 1;
  if (previous) previous.epoch = epoch;
  state.setterTrial = blankTrial(state.businessId, { scenario: scenario || "follower", epoch });
  paint();
}

function restartTrial() {
  const trial = ensureTrial();
  const epoch = (trial.epoch || 0) + 1;
  trial.epoch = epoch;
  state.setterTrial = blankTrial(state.businessId, { scenario: trial.scenario || "follower", epoch });
  paint();
}

function bytesToBase64(bytes) {
  const list = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  let binary = "";
  const size = 0x2000;
  for (let index = 0; index < list.length; index += size) {
    binary += String.fromCharCode.apply(null, list.subarray(index, index + size));
  }
  return btoa(binary);
}

async function transcribeTrial(bytes, mime) {
  if (!state.supabase) return { ok: false, reason: "signed_out" };
  const workspaceId = state.businessId;
  try {
    const { data, error } = await state.supabase.functions.invoke("client-dashboard", {
      body: {
        business_id: workspaceId,
        action: "transcribe_trial",
        audio: bytesToBase64(bytes),
        mime: mime || ""
      }
    });
    if (state.businessId !== workspaceId) return { ok: false, reason: "stale" };
    if (error) return { ok: false, reason: "transcribe" };
    if (!data || data.ok === false) return { ok: false, reason: (data && data.reason) || "transcribe" };
    return { ok: true, transcript: data.transcript || "", language: data.language || "", duration: Number(data.duration) || 0 };
  } catch (_error) {
    return { ok: false, reason: "transcribe" };
  }
}

async function sendTrial(prompt, message, options) {
  const voice = options && options.voice;
  const sample = String((voice && voice.transcript) || message || "").trim();
  const body = String(prompt || "");
  const followup = options && Number(options.followup);
  const asBusiness = Boolean(options && options.sender === "business");
  if (!followup && !sample) return;
  if (!promptReady(state)) {
    toast(language() === "es" ? "Espera a que cargue el prompt de este negocio." : "Wait for this business's prompt to load.", "bad");
    return;
  }
  state.setterDraft = body;
  state.setterPane = "chat";
  const delayMin = document.getElementById("reply-delay-min");
  const delayMax = document.getElementById("reply-delay-max");
  const minValue = delayMin ? delayMin.value : (state.settings && state.settings.reply_delay_seconds);
  const maxValue = delayMax ? delayMax.value : (state.settings && state.settings.reply_delay_max_seconds);
  const trial = ensureTrial();
  const epoch = trial.epoch || 0;
  const history = trialHistory(trial.messages);
  const still = () => state.setterTrial === trial && trialIsLive(trial, state.businessId, epoch);
  if (asBusiness) {
    trial.messages = (trial.messages || []).concat([{ role: "assistant", text: sample, business: true }]);
    paint();
    return;
  }
  if (!followup) {
    const entry = { role: "user", text: sample };
    if (voice && voice.transcript) {
      entry.voice = {
        transcript: sample,
        language: voice.language || "",
        duration: Number(voice.duration) || 0,
        mime: voice.mime || "",
        playbackUrl: voice.playbackUrl || ""
      };
    }
    trial.messages = (trial.messages || []).concat([entry]);
  }
  paint();
  let result;
  if (!state.supabase) {
    result = previewPracticeReply({
      prompt: body,
      history,
      inbound: sample,
      voices: state.voices || [],
      bookingLink: businessBookingLink({ prompt: body, settingsLink: state.bookingLink }),
      versions: state.promptVersions,
      testedAt: state.setterTestedAt,
      savedPrompt: state.setterPrompt,
      voice: clampVoice(state.setterVoice)
    });
  } else {
    try {
      const request = {
        action: "preview_setter",
        prompt: body,
        message: followup ? "" : sample,
        messages: history,
        scenario: trial.scenario,
        followup: followup || 0,
        lead_state: (options && options.leadState) || (trial.leadState || ""),
        comment_when: commentWhenForTrial(),
        voice: clampVoice(state.setterVoice),
        voice_note: Boolean(voice && voice.transcript),
        voice_language: (voice && voice.language) || ""
      };
      // A tester has no copy of the business settings, so let the server use
      // the saved voice and comment rules instead of panel defaults.
      if (state.testerMode) {
        delete request.comment_when;
        delete request.voice;
      }
      result = await dashboardCall(request);
    } catch (error) {
      result = { ok: false, error: error.message };
    }
  }
  if (!still()) return;
  if (!result.ok) {
    const error = safeTrialError(result.error);
    trial.messages = trial.messages.concat([{ role: "assistant", error }]);
    toast(error, "bad");
    paint();
    return;
  }
  if (result.tested_at && body.trim() === String(state.setterPrompt || "").trim()) state.setterTestedAt = result.tested_at;
  if (result.notice) {
    state.claudeNotice = result.notice;
    toast(result.notice, "bad");
  }
  const voices = [];
  for (const note of result.voices || []) {
    let playbackUrl = "";
    if (state.supabase && note.path) {
      const signed = await state.supabase.storage.from("acq-voice").createSignedUrl(note.path, 3600);
      playbackUrl = signed.data && signed.data.signedUrl ? signed.data.signedUrl : "";
    } else if (!state.supabase) {
      playbackUrl = previewToneUrl();
    }
    voices.push({ ...note, playbackUrl });
  }
  const label = result.version && result.version.draft
    ? "Unsaved draft" + (result.version.version ? ", after version " + result.version.version : "")
    : "Version " + ((result.version && result.version.version) || 1);
  if (!still()) return;
  const waited = practiceDelaySeconds(minValue, maxValue, state.practiceSimulateDelay === true, Math.random);
  if (waited > 0) await new Promise((resolve) => setTimeout(resolve, waited * 1000));
  if (!still()) return;
  if (result.provider) state.onboarding = Object.assign({}, state.onboarding || {}, { status: advanceStatus(state.onboarding && state.onboarding.status, "tested") });
  const parts = splitReply(result.reply || "", state.settings && state.settings.reply_split_words != null ? state.settings.reply_split_words : 15);
  for (let index = 0; index < parts.length; index += 1) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, 700));
    if (!still()) return;
    trial.messages = trial.messages.concat([{
      role: "assistant",
      text: parts[index],
      voices: index === 0 ? voices : [],
      preview: index === 0 && result.preview === true,
      modelLine: index === 0 && result.model ? trialModelLine(result) : "",
      providerLabel: result.provider_label || "",
      model: result.model || "",
      versionLabel: index === 0 ? label : "",
      prompt: result.prompt || body,
      followup: Boolean(followup),
      delayLine: index === parts.length - 1 ? (waited > 0 ? "Waited " + waited + " seconds." : "Delay skipped.") : "Next message"
    }]);
    paint();
  }
}

function commentWhenForTrial() {
  const field = document.getElementById("comment-when");
  if (field) return field.value;
  return commentSlotView(state.commentSlot, state.commentVoiceRules).when;
}

function previewPracticeReply(input) {
  const body = String(input.prompt || "");
  if (!body.trim()) return { ok: false, error: "Save a system prompt first." };
  const catalog = voiceCatalog(input.voices || []);
  const prior = (input.history || []).filter((item) => item.role === "user").length;
  const voice = (body.match(/\{\{\s*voice\s*:\s*[a-z0-9_-]+\s*\}\}/i) || [""])[0];
  const booking = /\{\{\s*booking_link\s*\}\}/i.test(body) ? "{{booking_link}}" : "";
  let text = "Hey. What are you working on right now?";
  if (new URLSearchParams(location.search).get("split") === "1" && prior === 0) {
    text = "Thanks for the note. I can walk through the first part with you. Then I can ask what you want to change next.";
  }
  if (prior === 1) text = "That helps. What do you want to change first?";
  if (prior >= 2) text = ["We can look at that together.", voice, booking].filter(Boolean).join(" ");
  const resolved = resolveOutgoing(text, { voices: catalog, bookingLink: input.bookingLink });
  return {
    ok: true,
    reply: previewVoiceReply(input.voice, resolved.text, prior),
    voices: resolved.voices,
    provider: new URLSearchParams(location.search).get("reply") === "claude" ? "anthropic" : "gemini",
    provider_label: new URLSearchParams(location.search).get("reply") === "claude" ? "Anthropic" : "Google Gemini",
    model: new URLSearchParams(location.search).get("reply") === "claude" ? "claude-sonnet-5-5" : "gemini-3-flash-preview",
    key_source: "platform",
    voice: clampVoice(input.voice),
    preview: new URLSearchParams(location.search).get("reply") !== "claude",
    version: promptVersionLabel(input.versions, body),
    prompt: body,
    sent: false,
    tested_at: body === input.savedPrompt ? new Date().toISOString() : input.testedAt
  };
}

function previewVoiceReply(voice, fallback, prior) {
  if (prior) return fallback;
  const value = clampVoice(voice);
  if (value <= 12) return "hey, whatre you working on rn?";
  if (value >= 88) return "What are you working on right now?";
  return fallback;
}

function trialModelLine(result) {
  if (!result || !result.model) return "";
  const provider = result.provider_label || result.provider || "Model";
  const key = result.key_source === "business" ? "Business key" : "Platform key";
  const mark = result.voice == null ? "" : " · " + voiceFooter(result.voice, language());
  const usage = result.usage ? " · " + result.usage.input + " in · " + result.usage.output + " out" : "";
  return provider + " · " + result.model + " · " + key + mark + usage;
}

async function saveVoice(value) {
  const voice = clampVoice(value);
  state.setterVoice = voice;
  if (!state.settings) state.settings = {};
  state.settings.setter_voice = voice;
  if (!state.supabase) return;
  await patchSettings({ setter_voice: voice });
}

function safeTrialError(message) {
  const text = String(message || "")
    .replace(/sk-[A-Za-z0-9_-]{6,}/g, "")
    .replace(/xai-[A-Za-z0-9_-]{6,}/g, "")
    .replace(/Bearer\s+\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return text || "The model did not answer.";
}

function addCommentRule() {
  state.commentVoiceRules = (state.commentVoiceRules || []).concat([{ id: "new-" + Date.now(), keywords: [], intent: "", message: "", clip_id: "" }]);
  paint();
}

async function saveCommentVoice(input) {
  if (!state.canEdit) {
    toast("You can't edit this business.", "bad");
    return;
  }
  const dailyCap = Number(input && input.dailyCap) || 30;
  const rules = input && input.rules || [];
  if (!state.supabase) {
    state.commentVoiceCap = dailyCap;
    state.commentVoiceRules = rules;
    toast(agentText(language()).saved);
    paint();
    return;
  }
  try {
    const saved = await dashboardCall({ action: "save_comment_voice", daily_cap: dailyCap, rules });
    state.commentVoiceCap = saved.daily_cap || dailyCap;
    state.commentVoiceRules = saved.rules || [];
    toast(agentText(language()).saved);
    paint();
  } catch (error) {
    toast(error.message, "bad");
  }
}

async function trySetter(prompt, message, logEl) {
  const body = String(prompt || "").trim();
  const sample = String(message || "").trim();
  if (logEl && sample) logEl.append(el("p", { class: "me", text: sample }));
  let result;
  if (!state.supabase) result = localTry(body, sample);
  else {
    try {
      result = await dashboardCall({ action: "preview_setter", prompt: body, message: sample });
    } catch (error) {
      result = { ok: false, error: error.message };
    }
  }
  if (!result.ok) {
    toast(result.error || "The tryout did not run.", "bad");
    if (logEl && result.error) logEl.append(el("p", { text: result.error }));
    return;
  }
  state.setterPrompt = body;
  state.setterTestedAt = result.tested_at || new Date().toISOString();
  if (logEl) logEl.append(el("p", { text: result.reply }));
  toast("Tried. Nothing was sent.");
}

function armRefresh() {
  if (state.refreshTimer) {
    clearInterval(state.refreshTimer);
    state.refreshTimer = 0;
  }
  if (state.tab !== "opportunities" || !state.supabase || !state.businessId || state.businessId === "preview") return;
  state.refreshTimer = setInterval(() => {
    if (skipOpportunityRefresh()) return;
    bootBusiness(state.businessId, { quiet: true });
  }, 22000);
}

function skipOpportunityRefresh() {
  if (document.hidden || state.tab !== "opportunities" || state.pipeDragging || state.pipeSaving) return true;
  if (document.querySelector(".crm-filters[data-dirty='1']")) return true;
  if (state.studio && state.studio.open) return true;
  const active = document.activeElement;
  return Boolean(active && active.closest && active.closest("#app input, #app textarea, #app select"));
}

function watchOpportunities() {
  if (!state.supabase || !state.businessId || state.businessId === "preview" || state.pipeChannel) return;
  const refresh = () => {
    if (skipOpportunityRefresh()) return;
    bootBusiness(state.businessId, { quiet: true });
  };
  state.pipeChannel = state.supabase.channel("pipe-" + state.businessId)
    .on("postgres_changes", { event: "*", schema: "public", table: "acq_contacts", filter: "business_id=eq." + state.businessId }, refresh)
    .on("postgres_changes", { event: "*", schema: "public", table: "acq_targets", filter: "agent_id=eq." + state.businessId }, refresh)
    .on("postgres_changes", { event: "*", schema: "public", table: "acq_stage_events", filter: "business_id=eq." + state.businessId }, refresh)
    .subscribe();
}

function readyToSave() {
  return Boolean(state.supabase && state.businessId && state.businessId !== "preview");
}

async function saveBrief(fields, cards, note) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  if (waitForBusiness()) return;
  const count = charCount(fields, cards);
  if (count > MAX_CHARS) return toast("Shorten the text before saving.", "bad");
  const brief = await state.supabase.from("acq_business_briefs").upsert({
    business_id: state.businessId,
    fields,
    updated_at: new Date().toISOString(),
    updated_by: state.user && state.user.id
  });
  if (brief.error) return toast(brief.error.message, "bad");
  const keep = new Set((cards || []).map((card) => card.role));
  for (const card of state.agentCards || []) {
    if (!keep.has(card.role)) {
      const removed = await state.supabase.from("acq_agent_cards").delete().eq("id", card.id).eq("business_id", state.businessId);
      if (removed.error) return toast(removed.error.message, "bad");
    }
  }
  if (cards && cards.length) {
    const saved = await state.supabase.from("acq_agent_cards").upsert(cards.map((card) => ({
      business_id: state.businessId,
      role: card.role,
      name: card.name || "",
      instructions: card.instructions || "",
      delegations: card.delegations || [],
      updated_at: new Date().toISOString()
    })), { onConflict: "business_id,role" });
    if (saved.error) return toast(saved.error.message, "bad");
  }
  const version = await state.supabase.from("acq_brief_versions").insert({
    business_id: state.businessId,
    fields,
    cards: cards || [],
    char_count: count,
    note: note || "Saved",
    created_by: state.user && state.user.id
  });
  if (version.error) return toast(version.error.message, "bad");
  toast("Business saved.");
  state.studioScore = null;
  if (state.studio) state.studio.proposal = null;
  await bootBusiness(state.businessId, { quiet: true });
  await requestSetterSync("push");
}

async function saveAgent(card) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  if (waitForBusiness()) return;
  const saved = await state.supabase.from("acq_agent_cards").upsert({
    business_id: state.businessId,
    role: card.role,
    name: card.name || "",
    instructions: card.instructions || "",
    delegations: card.delegations || [],
    updated_at: new Date().toISOString()
  }, { onConflict: "business_id,role" });
  if (saved.error) return toast(saved.error.message, "bad");
  const fields = (state.brief && state.brief.fields) || {};
  const next = (state.agentCards || []).filter((item) => item.role !== card.role).concat([card]);
  const version = await state.supabase.from("acq_brief_versions").insert({
    business_id: state.businessId,
    fields,
    cards: next,
    char_count: charCount(fields, next),
    note: "Agent settings",
    created_by: state.user && state.user.id
  });
  if (version.error) return toast(version.error.message, "bad");
  toast("Agent saved.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function restoreBrief(id) {
  const version = (state.briefVersions || []).find((row) => row.id === id);
  if (!version) return toast("That version is not loaded.", "bad");
  await saveBrief(version.fields || {}, Array.isArray(version.cards) ? version.cards : [], "Restored");
}

async function callStudio(action, extra, options) {
  const quiet = Boolean(options && options.quiet);
  const fail = (message) => {
    if (quiet) return { error: message };
    toast(message, "bad");
    return null;
  };
  if (!readyToSave()) return fail("Sign in to use the model.");
  const invoked = await state.supabase.functions.invoke("roleflow-studio", {
    body: { action, business_id: state.businessId, ...extra }
  });
  if (invoked.error) {
    let message = invoked.error.message || "The model did not answer.";
    if (invoked.error.context && typeof invoked.error.context.json === "function") {
      const body = await invoked.error.context.json().catch(() => null);
      if (body && body.error) message = String(body.error);
    }
    return fail(message);
  }
  if (invoked.data && invoked.data.error) return fail(String(invoked.data.error));
  return invoked.data;
}

async function analyzePrompt(prompt) {
  if (!state.supabase) return { score: 7, items: ["Split replies that run past 15 words.", "Keep one question in each message."] };
  const data = await callStudio("score", { prompt, fields: (state.brief && state.brief.fields) || {} });
  if (!data || data.score == null) return { error: "Analysis did not run." };
  return { score: Number(data.score), items: Array.isArray(data.items) ? data.items : [] };
}

async function editPrompt(prompt, instruction) {
  if (!state.supabase) {
    return { prompt: String(prompt || "").trim() + "\n\n" + String(instruction || "").trim() };
  }
  // Only this business's prompt goes out, and the answer is dropped if the
  // owner switched business while the AI was working.
  const target = state.businessId;
  const data = await callStudio("edit", { prompt, instruction }, { quiet: true });
  if (!stillOn(state, target)) return { error: "", stale: true };
  if (!data) return { error: "The edit did not run." };
  if (data.error || !data.prompt) return { error: String(data.error || "The edit did not run.") };
  return { prompt: String(data.prompt), summary: String(data.summary || ""), edits: Number(data.edits) || 0 };
}

async function scoreWithModel(fields) {
  const data = await callStudio("score", { fields });
  if (!data) return;
  state.studioScore = { score: Number(data.score), items: Array.isArray(data.items) ? data.items : [] };
  paint();
}

async function fixWithModel(fields, items) {
  const data = await callStudio("fix", { fields, items });
  if (!data || !data.fields) return;
  if (!state.studio) state.studio = {};
  state.studio.proposal = { fields: data.fields };
  paint();
}

async function editWithModel(fields, instruction) {
  const data = await callStudio("edit", { fields, instruction });
  if (!data || !data.fields) return;
  if (!state.studio) state.studio = {};
  state.studio.proposal = { fields: data.fields };
  paint();
}

async function simulateThread(sim) {
  const version = (state.briefVersions || []).find((row) => row.id === sim.version);
  const fields = version && version.fields ? version.fields : ((state.brief && state.brief.fields) || {});
  const data = await callStudio("simulate", {
    fields,
    as: sim.as,
    lead_state: sim.state,
    lines: (sim.lines || []).slice(-12)
  });
  if (data && data.reply) sim.lines.push({ role: "assistant", text: String(data.reply) });
  paint();
}

async function moveOpportunity(lead, toState) {
  if (!lead || !toState || lead.state === toState) return;
  const rows = lead.kind === "contact" ? state.contacts : state.targets;
  const row = (rows || []).find((item) => item.id === lead.id);
  if (!row) return;
  const previous = row.crm_state;
  row.crm_state = toState;
  const localEvent = {
    contact_id: lead.kind === "contact" ? lead.id : null,
    target_id: lead.kind === "target" ? lead.id : null,
    from_state: previous || lead.state,
    to_state: toState,
    actor: "human",
    created_at: new Date().toISOString()
  };
  state.stageEvents = [localEvent].concat(state.stageEvents || []);
  paint();
  if (!state.canEdit) {
    row.crm_state = previous;
    state.stageEvents = (state.stageEvents || []).filter((event) => event !== localEvent);
    toast("You can't edit this business.", "bad");
    paint();
    return;
  }
  if (!state.supabase || state.businessId === "preview") return;
  state.pipeSaving = true;
  const saved = lead.kind === "contact"
    ? await state.supabase.from("acq_contacts").update({ crm_state: toState }).eq("id", lead.id).eq("business_id", state.businessId).select("id")
    : await state.supabase.from("acq_targets").update({ crm_state: toState }).eq("id", lead.id).eq("agent_id", state.businessId).select("id");
  state.pipeSaving = false;
  if (saved.error || !(saved.data || []).length) {
    row.crm_state = previous;
    state.stageEvents = (state.stageEvents || []).filter((event) => event !== localEvent);
    toast((saved.error && saved.error.message) || "The stage was not saved.", "bad");
    paint();
    return;
  }
  const events = await state.supabase.from("acq_stage_events").select("contact_id, target_id, from_state, to_state, actor, created_at").eq("business_id", state.businessId).order("created_at", { ascending: false }).limit(400);
  if (!events.error) state.stageEvents = events.data || [];
  paint();
}

async function saveLead(lead, patch) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const table = lead.kind === "contact" ? "acq_contacts" : "acq_targets";
  const saved = await state.supabase.from(table).update({
    crm_state: patch.crm_state,
    assigned_agent: patch.assigned_agent || "",
    ai_enabled: patch.ai_enabled !== false,
    tags: patch.tags || []
  }).eq("id", lead.id);
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Lead saved.");
    await bootBusiness(state.businessId, { quiet: true });
    await requestSetterSync("push");
  }
}

async function addLeadNote(lead, body) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const text = String(body || "").trim();
  if (!text) return toast("Write a note first.", "bad");
  const saved = await state.supabase.from("acq_lead_notes").insert({
    business_id: state.businessId,
    contact_id: lead.kind === "contact" ? lead.id : null,
    target_id: lead.kind === "target" ? lead.id : null,
    body: text,
    created_by: state.user && state.user.id
  });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Note saved.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function queueMessage(lead, body, sendAt) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const text = String(body || "").trim();
  if (!text) return toast("Write the message first.", "bad");
  const saved = await state.supabase.from("acq_message_queue").insert({
    business_id: state.businessId,
    contact_id: lead.kind === "contact" ? lead.id : null,
    target_id: lead.kind === "target" ? lead.id : null,
    body: text,
    status: "pending",
    send_at: sendAt || null
  });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Queued. Nothing is sent.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function cancelQueued(id) {
  if (!readyToSave()) return;
  const saved = await state.supabase.from("acq_message_queue").update({ status: "cancelled" }).eq("id", id).eq("business_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId, { quiet: true });
}

async function saveOfferLink(row) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const saved = await state.supabase.from("acq_offer_links").insert({ ...row, business_id: state.businessId });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Link saved.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function saveSchedule(row) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const apiKey = String(row.apiKey || "");
  const saved = await state.supabase.from("acq_schedule_endpoints").insert({
    business_id: state.businessId,
    provider: row.provider,
    name: row.name || "",
    availability_url: row.availability_url || "",
    booking_url: row.booking_url || "",
    condition: row.condition || ""
  }).select("id").single();
  if (saved.error) return toast(saved.error.message, "bad");
  if (apiKey.trim()) {
    const secret = await state.supabase.rpc("acq_set_schedule_secret", { p_endpoint: saved.data.id, p_key: apiKey.trim() });
    if (secret.error) return toast(secret.error.message, "bad");
  }
  toast("Endpoint saved.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function saveAsset(row) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  let storagePath = "";
  if (row.file) {
    const safe = String(row.file.name || "file").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
    storagePath = state.businessId + "/" + crypto.randomUUID() + "/" + safe;
    const uploaded = await state.supabase.storage.from("acq-value").upload(storagePath, row.file, { upsert: false });
    if (uploaded.error) return toast(uploaded.error.message, "bad");
  }
  const saved = await state.supabase.from("acq_value_assets").insert({
    business_id: state.businessId,
    kind: row.kind,
    title: row.title || "",
    url: row.url || "",
    label: row.label || "",
    storage_path: storagePath,
    send_instructions: row.send_instructions || "",
    placement: row.placement || "ai",
    agent_roles: row.agent_roles || []
  });
  if (saved.error) {
    if (storagePath) await state.supabase.storage.from("acq-value").remove([storagePath]);
    return toast(saved.error.message, "bad");
  }
  toast("Content saved.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function saveFollowupOptions(patch) {
  await patchSettings(patch);
}

function followText() {
  const es = language() === "es";
  return {
    preview: es ? "Esta vista previa no guarda." : "This preview does not save.",
    step: es ? "Paso guardado. No se envía nada." : "Step saved. Nothing is sent.",
    ladder: es ? "Escalera sugerida creada. Los pasos están apagados." : "Suggested ladder added. The steps are off.",
    welcome: es ? "Paso de bienvenida guardado." : "Welcome step saved.",
    manual: es ? "Paso manual guardado." : "Manual step saved.",
    marked: es ? "Marcado como enviado desde Instagram. Roleflow no escribió al lead." : "Marked as sent from Instagram. Roleflow did not message the lead.",
    loaded: es ? "Mensaje cargado en Chats. Revísalo y pulsa Enviar." : "Message loaded in Chats. Review it and press Send.",
    write: es ? "Escribe el mensaje primero." : "Write the message first."
  };
}

async function saveFollowupStep(row) {
  if (!readyToSave()) return toast(followText().preview, "bad");
  const payload = {
    hours: row.hours,
    mode: row.mode,
    body: row.body || "",
    crm_state: row.crm_state || null,
    asset_id: row.asset_id || null,
    voice_note_id: row.voice_note_id || null,
    state_prompts: row.state_prompts || {},
    enabled: row.enabled !== false,
    updated_at: new Date().toISOString()
  };
  const saved = row.id
    ? await state.supabase.from("acq_followup_steps").update(payload).eq("id", row.id).eq("business_id", state.businessId)
    : await state.supabase.from("acq_followup_steps").insert({ ...payload, business_id: state.businessId });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast(followText().step);
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function toggleFollowupStep(id, enabled) {
  if (!readyToSave()) {
    state.followupSteps = (state.followupSteps || []).map((row) => row.id === id ? { ...row, enabled } : row);
    paint();
    return;
  }
  const saved = await state.supabase.from("acq_followup_steps").update({ enabled: enabled === true, updated_at: new Date().toISOString() }).eq("id", id).eq("business_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId, { quiet: true });
}

async function createSuggestedLadder() {
  const rows = suggestedLadder();
  if (!readyToSave()) {
    state.followupSteps = rows.map((row, index) => ({ ...row, id: "preview-step-" + (index + 1) }));
    toast(followText().ladder);
    paint();
    return;
  }
  const saved = await state.supabase.from("acq_followup_steps").insert(rows.map((row) => ({ ...row, business_id: state.businessId })));
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast(followText().ladder);
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function saveWelcomeStep(row) {
  if (!readyToSave()) return toast(followText().preview, "bad");
  const payload = { position: row.position, delay_hours: row.delay_hours, body: row.body, mode: "text" };
  const saved = row.id
    ? await state.supabase.from("acq_welcome_steps").update(payload).eq("id", row.id).eq("business_id", state.businessId)
    : await state.supabase.from("acq_welcome_steps").insert({ ...payload, business_id: state.businessId });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast(followText().welcome);
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function saveManualStep(row) {
  if (!readyToSave()) return toast(followText().preview, "bad");
  const payload = { wait_half_days: row.wait_half_days, mode: row.mode, body: row.body || "", asset_id: row.asset_id || null, updated_at: new Date().toISOString() };
  const saved = row.id
    ? await state.supabase.from("acq_manual_followup_steps").update(payload).eq("id", row.id).eq("business_id", state.businessId)
    : await state.supabase.from("acq_manual_followup_steps").insert({ ...payload, business_id: state.businessId });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast(followText().manual);
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function saveManualFollowup(row) {
  if (!readyToSave()) return toast(followText().preview, "bad");
  const saved = await state.supabase.from("acq_manual_followups").insert({
    business_id: state.businessId,
    body: row.body,
    status: "pending"
  });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Draft saved. Nothing is sent.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function markManualSent(lead, step, body) {
  if (!readyToSave()) return toast(followText().preview, "bad");
  const saved = await state.supabase.from("acq_manual_followups").insert({
    business_id: state.businessId,
    contact_id: lead.id,
    step_id: step.id,
    body: String(body || "").trim() || "(sent from Instagram)",
    status: "sent_by_human",
    sent_via: "instagram",
    sent_at: new Date().toISOString()
  });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast(followText().marked);
    await bootBusiness(state.businessId, { quiet: true });
  }
}

// Loads the draft into the Chats desk. Nothing is sent until a person presses
// Send there; only that click may use the 7-day human tag.
function sendManualFromDesk(lead, step, body) {
  const text = String(body || "").trim();
  if (!text) return toast(followText().write, "bad");
  state.chatDraft = text;
  state.chatHumanFollowup = { contactId: lead.id, stepId: step.id };
  go("chats");
  openChat({ kind: "contact", id: lead.id });
  toast(followText().loaded);
}

async function markFollowupSent(id) {
  if (!readyToSave()) return;
  const saved = await state.supabase.from("acq_manual_followups").update({ status: "sent_by_human" }).eq("id", id).eq("business_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Marked sent by you. The lead was not messaged from here.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function draftManualFollowup(context) {
  const lead = context && context.lead;
  const step = context && context.step;
  const brief = step && step.mode === "ai" && step.body ? " Instructions: " + step.body : "";
  const who = lead ? " The lead is @" + (lead.ig_handle || lead.name || "lead") + ", marked Lost, quiet for a few days." : "";
  const data = await callStudio("draft", {
    fields: (state.brief && state.brief.fields) || {},
    lines: [{ role: "user", text: "Draft a short, non-promotional follow-up a person will send within 7 days." + who + brief }]
  });
  if (data && data.reply) return String(data.reply);
  return "";
}

async function saveReminder(row) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const saved = await state.supabase.from("acq_reminders").insert({ ...row, business_id: state.businessId, status: "open" });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Reminder saved.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function finishReminder(id) {
  if (!readyToSave()) return;
  const saved = await state.supabase.from("acq_reminders").update({ status: "done" }).eq("id", id).eq("business_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId, { quiet: true });
}

async function saveCommentCta(row) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const payload = {
    keyword: row.keyword,
    match_mode: row.match_mode === "equals" ? "equals" : "contains",
    dm_text: row.dm_text || "",
    button_label: String(row.button_label || "").slice(0, 20),
    button_url: row.button_url || "",
    agent_role: row.agent_role || "",
    reply_to_comments: row.reply_to_comments === true,
    dm_anyone: row.dm_anyone === true,
    public_replies: Array.isArray(row.public_replies) ? row.public_replies : [],
    scope: row.scope === "post" ? "post" : "any",
    publication_ref: row.publication_ref || "",
    reply_kind: row.reply_kind === "voice" ? "voice" : "text",
    voice_path: row.voice_path || "",
    voice_mime: row.voice_mime || "",
    voice_note_id: row.voice_note_id || null
  };
  const saved = row.id
    ? await state.supabase.from("acq_comment_ctas").update(payload).eq("id", row.id).eq("business_id", state.businessId)
    : await state.supabase.from("acq_comment_ctas").insert({ ...payload, business_id: state.businessId });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Keyword saved.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function saveCommentSettings(row) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const saved = await state.supabase.from("acq_comment_settings").upsert({
    business_id: state.businessId,
    auto_reply: row.auto_reply === true,
    dm_without_keyword: row.dm_without_keyword === true,
    public_replies: Array.isArray(row.public_replies) ? row.public_replies : [],
    updated_at: new Date().toISOString()
  });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Comment settings saved.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function storeCtaVoice(file) {
  if (!file) return null;
  if (file.size > 20 * 1024 * 1024) {
    toast("Audio is 20 MB at most.", "bad");
    return null;
  }
  if (!readyToSave()) {
    toast("This preview does not save the recording.", "bad");
    return null;
  }
  const mime = file.type || "audio/webm";
  const ext = mime.includes("mpeg") || mime.includes("mp3") ? "mp3" : mime.includes("mp4") || mime.includes("m4a") ? "m4a" : mime.includes("wav") ? "wav" : mime.includes("ogg") ? "ogg" : "webm";
  const path = state.businessId + "/cta-" + crypto.randomUUID() + "." + ext;
  const uploaded = await state.supabase.storage.from("acq-voice").upload(path, file, { contentType: mime, upsert: false });
  if (uploaded.error) {
    toast(uploaded.error.message, "bad");
    return null;
  }
  return { path, mime };
}

async function saveStoryCta(row) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const saved = await state.supabase.from("acq_story_ctas").insert({ ...row, business_id: state.businessId });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Story keyword saved.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function deleteFlowRow(table, id) {
  const allowed = new Set(["acq_followup_steps", "acq_welcome_steps", "acq_manual_followup_steps", "acq_comment_ctas", "acq_story_ctas"]);
  if (!allowed.has(table) || !readyToSave()) return;
  const saved = await state.supabase.from(table).delete().eq("id", id).eq("business_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId, { quiet: true });
}

async function sendInboxReply(lead, text, messageId) {
  const body = String(text || "").trim();
  if (!body) return toast("Write a reply first.", "bad");
  if (!lead || lead.kind !== "contact") return toast("This chat has no Instagram thread yet.", "bad");
  if (!readyToSave()) {
    state.chatDraft = body;
    state.chatSend = { contactId: lead.id, body, status: "failed", messageId: messageId || "" };
    toast("Preview only. Nothing was sent.", "bad");
    paint();
    return;
  }
  state.chatSend = { contactId: lead.id, body, status: "sending", messageId: messageId || "" };
  state.chatDraft = "";
  paint();
  const humanFollowup = Boolean(state.chatHumanFollowup && state.chatHumanFollowup.contactId === lead.id);
  const invoked = await state.supabase.functions.invoke("inbox-reply", {
    body: { business_id: state.businessId, contact_id: lead.id, text: body, message_id: messageId || "", human_followup: humanFollowup, followup_step_id: humanFollowup ? state.chatHumanFollowup.stepId : null }
  });
  if (humanFollowup) state.chatHumanFollowup = null;
  const payload = invoked.data || {};
  if (invoked.error || payload.ok !== true) {
    state.chatSend = { contactId: lead.id, body, status: "failed", messageId: payload.message_id || messageId || "" };
    toast(payload.error || "The reply was not sent.", "bad");
    paint();
    return;
  }
  state.chatSend = null;
  toast("Reply sent.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function loadChatSummary(lead, regenerate) {
  const leads = collectLeads(state.contacts, state.targets);
  const local = emptySummary(leads);
  if (!state.supabase || state.businessId === "preview") {
    state.chatSummary = local;
    paint();
    return;
  }
  const days = state.flow && state.flow.summaryDays ? state.flow.summaryDays : 7;
  const invoked = await state.supabase.functions.invoke("conversation-summary", {
    body: {
      business_id: state.businessId,
      contact_id: lead && lead.kind === "contact" ? lead.id : "",
      days,
      regenerate: regenerate === true
    }
  });
  const payload = invoked.data || {};
  if (invoked.error || payload.ok === false) {
    state.chatSummary = local;
    toast(payload.error || "The summary was not generated.", "bad");
    paint();
    return;
  }
  state.chatSummary = mergeSummary(local, payload.summary || payload);
  paint();
}

async function draftReply(lead, messages) {
  const data = await callStudio("draft", {
    fields: (state.brief && state.brief.fields) || {},
    lines: messages || [],
    lead_state: lead && lead.state
  });
  if (data && data.reply) {
    state.chatDraft = String(data.reply);
    paint();
  }
}

async function deleteRow(table, id) {
  if (!readyToSave()) return;
  if (table !== "acq_offer_links" && table !== "acq_value_assets") return;
  if (table === "acq_value_assets") {
    const asset = (state.valueAssets || []).find((row) => row.id === id);
    if (asset && asset.storage_path) await state.supabase.storage.from("acq-value").remove([asset.storage_path]);
  }
  const saved = await state.supabase.from(table).delete().eq("id", id).eq("business_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Removed.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

async function saveAgentPrompt(role, body, note) {
  if (!readyToSave()) {
    toast("This preview does not save.", "bad");
    return false;
  }
  const text = String(body || "");
  if (!text.trim()) {
    toast("Write a prompt before saving.", "bad");
    return false;
  }
  if (text.length > MAX_CHARS) {
    toast("Shorten the prompt before saving.", "bad");
    return false;
  }
  const saved = await state.supabase.from("agent_prompts").insert({
    business_id: state.businessId,
    agent_role: role,
    body: text,
    note: note || "",
    char_count: text.length,
    score: scorePrompt(text).score
  });
  if (saved.error) {
    toast(saved.error.message, "bad");
    return false;
  }
  toast("Prompt saved.");
  await bootBusiness(state.businessId, { quiet: true });
  return true;
}

async function restoreAgentPrompt(role, body) {
  return saveAgentPrompt(role, body, "Restored");
}

async function scoreAgentPrompt(role, text) {
  const data = await callStudio("score", { fields: {}, prompt: text });
  if (!data) return;
  state.agentPromptScore = Object.assign({}, state.agentPromptScore, {
    [role]: { score: Number(data.score), items: Array.isArray(data.items) ? data.items : [] }
  });
  paint();
}

async function saveRoutine(row) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const payload = {
    business_id: state.businessId,
    agent_role: row.agent_role,
    name: String(row.name || "").trim(),
    cron: String(row.cron || "").trim(),
    timezone: String(row.timezone || "").trim(),
    enabled: row.enabled !== false,
    instructions: String(row.instructions || ""),
    updated_at: new Date().toISOString()
  };
  const saved = row.id
    ? await state.supabase.from("agent_routines").update(payload).eq("id", row.id).eq("business_id", state.businessId)
    : await state.supabase.from("agent_routines").insert(payload);
  if (saved.error) {
    toast(saved.error.message, "bad");
    return false;
  }
  toast("Routine saved.");
  await bootBusiness(state.businessId, { quiet: true });
  return true;
}

async function setRoutineEnabled(row, enabled) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const saved = await state.supabase.from("agent_routines").update({ enabled: Boolean(enabled), updated_at: new Date().toISOString() }).eq("id", row.id).eq("business_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId, { quiet: true });
}

async function setAutoApprove(role, enabled) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const saved = await state.supabase.from("agent_settings").upsert({
    business_id: state.businessId,
    agent_role: role,
    auto_approve: Boolean(enabled),
    updated_at: new Date().toISOString()
  }, { onConflict: "business_id,agent_role" });
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId, { quiet: true });
}

async function approveAction(row) {
  return decideAction(row, "approved");
}

async function rejectAction(row) {
  return decideAction(row, "rejected");
}

async function decideAction(row, status) {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const saved = await state.supabase.from("agent_actions").update({ status }).eq("id", row.id).eq("business_id", state.businessId).eq("status", "proposed");
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId, { quiet: true });
}

async function requestSetterSync(direction) {
  if (!state.settings || state.settings.studio_setter_sync !== true || !readyToSave()) return;
  const invoked = await state.supabase.functions.invoke("roleflow-setter-sync", {
    body: { action: direction || "push", business_id: state.businessId }
  });
  if (invoked.error) toast("Sync did not finish.", "bad");
}

async function syncSetter() {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const pushed = await state.supabase.functions.invoke("roleflow-setter-sync", {
    body: { action: "push", business_id: state.businessId }
  });
  const pulled = await state.supabase.functions.invoke("roleflow-setter-sync", {
    body: { action: "pull", business_id: state.businessId }
  });
  if (pushed.error || pulled.error) toast("Sync did not finish.", "bad");
  else if ((pushed.data && pushed.data.result) === "skipped") toast("Sync is off. Nothing was sent.");
  else toast("Sync finished.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function saveLlm(patch, secrets) {
  const checked = previewKeys(state.llmKeys, secrets);
  if (!checked.ok) return toast(checked.error, "bad");
  if (!readyToSave()) {
    state.llmKeys = checked.hints;
    if (patch) state.settings = { ...(state.settings || {}), ...patch };
    toast("Saved. Only the last 4 characters stay on this page.");
    paint();
    return;
  }
  const saved = await state.supabase.from("acq_settings").update(patch).eq("agent_id", state.businessId);
  if (saved.error) return toast(saved.error.message, "bad");
  for (const secret of secrets || []) {
    if (!secret) continue;
    if (secret.clear) {
      const cleared = await state.supabase.rpc("acq_llm_clear_key", { p_business: state.businessId, p_provider: secret.provider });
      if (cleared.error) return toast("The key was not removed.", "bad");
      continue;
    }
    if (!secret.apiKey) continue;
    const stored = await state.supabase.rpc("acq_llm_save_key", {
      p_business: state.businessId,
      p_provider: secret.provider,
      p_key: secret.apiKey,
      p_base_url: secret.baseUrl || ""
    });
    if (stored.error || !stored.data || stored.data.ok !== true) return toast("The key was not saved.", "bad");
    state.llmKeySavedAt = Object.assign({}, state.llmKeySavedAt || {}, { [state.businessId]: new Date().toISOString() });
  }
  toast("Saved.");
  await bootBusiness(state.businessId);
}

async function testLlm(body) {
  const typed = String(body && body.api_key || "").trim();
  if (typed && (typed.length < 8 || typed.length > 400)) return failLlm("That key is not a usable length.");
  if (!state.supabase) {
    const claude = new URLSearchParams(location.search).get("claude");
    if (claude === "ok") return "OK · 8 in · 1 out";
    if (claude === "bad") return "That Claude API key was rejected.";
    if (!typed && !keyHint(state.llmKeys, body && body.provider)) return failLlm("No key is saved for that provider.");
    return failLlm("This preview does not call a model.");
  }
  const invoked = await state.supabase.functions.invoke("llm-check", {
    body: { ...body, business_id: state.businessId }
  });
  const data = invoked.data || {};
  if (invoked.error || data.ok === false) return failLlm(data.error || "The connection did not answer.");
  toast("OK");
  if (data.usage) return "OK · " + data.usage.input + " in · " + data.usage.output + " out";
  return "OK";
}

function failLlm(message) {
  toast(message, "bad");
  return message;
}

async function saveOwnerClip(file, meta) {
  if (!readyToSave()) return;
  if (!file) return toast("Choose a file.", "bad");
  let prepared;
  try {
    prepared = await prepareOwnerFile(file);
  } catch (error) {
    return toast(error.message || "This file could not be prepared.", "bad");
  }
  if (prepared.blob.size > 4500000) return toast("Keep the recording under 4.5 MB so it can be sent.", "bad");
  const id = crypto.randomUUID();
  const ext = prepared.mime.includes("wav") ? "wav" : prepared.mime.includes("png") ? "png" : prepared.mime.includes("jpeg") ? "jpg" : prepared.kind === "video" ? "mp4" : "m4a";
  const path = state.businessId + "/" + id + "." + ext;
  const uploaded = await state.supabase.storage.from("owner-clips").upload(path, prepared.blob, { contentType: prepared.mime, upsert: false });
  if (uploaded.error) return toast(uploaded.error.message, "bad");
  const saved = await state.supabase.from("acq_owner_clips").insert({
    id,
    business_id: state.businessId,
    label: String(meta.label || "").trim().slice(0, 120),
    when_to_use: String(meta.when || "").trim().slice(0, 500),
    kind: prepared.kind,
    storage_path: path,
    mime_type: prepared.mime,
    delivery_path: path,
    delivery_mime: prepared.mime,
    byte_size: prepared.blob.size,
    active: true,
    speech_provider: "recording",
    created_by: state.user.id
  });
  if (saved.error) {
    await state.supabase.storage.from("owner-clips").remove([path]);
    return toast(saved.error.message, "bad");
  }
  toast(prepared.converted ? "Recording saved as a voice note Instagram can play." : "Recording saved.");
  await bootBusiness(state.businessId);
}

async function deleteOwnerClip(clip) {
  if (!clip) return;
  await state.supabase.storage.from("owner-clips").remove([clip.storage_path]);
  const saved = await state.supabase.from("acq_owner_clips").delete().eq("id", clip.id).eq("business_id", state.businessId);
  if (saved.error) return toast(saved.error.message, "bad");
  toast("Recording removed.");
  await bootBusiness(state.businessId);
}

async function signClip(path) {
  if (!state.supabase || !path) return "";
  const signed = await state.supabase.storage.from("owner-clips").createSignedUrl(path, 3600);
  return signed.data && signed.data.signedUrl ? signed.data.signedUrl : "";
}

async function patchSettings(patch, enginePayload) {
  if (waitForBusiness()) return;
  const saved = await state.supabase.from("acq_settings").update(patch).eq("agent_id", state.businessId);
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  try {
    if (usesEngine() && Object.prototype.hasOwnProperty.call(patch, "system_enabled")) {
      await enqueueEngine(patch.system_enabled ? "resume_agent" : "pause_agent", {
        scope: "setter",
        system_enabled: patch.system_enabled === true
      });
      toast("Syncing");
    } else if (enginePayload && usesEngine()) {
      await enqueueEngine("update_settings", enginePayload);
      toast("Syncing…");
    } else toast("Saved.");
  } catch (error) {
    toast(error.message, "bad");
  }
  await bootBusiness(state.businessId);
}

async function importDnc() {
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  const invoked = await state.supabase.functions.invoke("roleflow-setter-sync", {
    body: { action: "import_dnc", business_id: state.businessId }
  });
  if (invoked.error || !invoked.data || invoked.data.ok === false) return toast("The do-not-contact list did not import.", "bad");
  if (invoked.data.result === "skipped") return toast(invoked.data.detail || "Nothing was imported.");
  toast((invoked.data.imported || 0) + " handles imported.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function ignoreHandles(handles) {
  if (!readyToSave()) return;
  const existing = new Set((state.dnc || []).map((row) => row.handle));
  const rows = handles.filter((handle) => !existing.has(handle)).map((handle) => ({ business_id: state.businessId, handle, reason: "Ignored in configuration" }));
  const saved = rows.length ? await state.supabase.from("acq_dnc").insert(rows) : { error: null };
  if (saved.error) toast(saved.error.message, "bad");
  else toast("Saved.");
  await bootBusiness(state.businessId);
}

async function saveStateRule(row) {
  if (!readyToSave()) return;
  const saved = await state.supabase.from("acq_state_rules").upsert({
    business_id: state.businessId,
    crm_state: row.crm_state,
    condition: row.condition || ""
  }, { onConflict: "business_id,crm_state" });
  if (saved.error) toast(saved.error.message, "bad");
  else toast("Saved.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function saveTagRule(row) {
  if (!readyToSave()) return;
  const saved = await state.supabase.from("acq_tag_rules").insert({
    business_id: state.businessId,
    name: row.name.trim(),
    rule_kind: row.rule_kind,
    rule_text: String(row.rule_text || "").slice(0, 400),
    notify_email: row.notify_email || ""
  });
  if (saved.error) toast(saved.error.message, "bad");
  else toast("Tag saved.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function saveWebhook(row) {
  if (!readyToSave()) return;
  if (row.id) {
    const saved = await state.supabase.from("acq_webhooks").update({ paused: row.paused }).eq("id", row.id).eq("business_id", state.businessId);
    if (saved.error) toast(saved.error.message, "bad");
    else toast(row.paused ? "Paused." : "Resumed.");
    await bootBusiness(state.businessId, { quiet: true });
    return;
  }
  const saved = await state.supabase.from("acq_webhooks").insert({
    business_id: state.businessId,
    url: row.url,
    events: row.events
  }).select("id").single();
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  if (row.secret) {
    const secret = await state.supabase.rpc("acq_set_webhook_secret", { p_webhook: saved.data.id, p_secret: row.secret });
    if (secret.error) toast(secret.error.message, "bad");
  }
  toast("Webhook saved.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function testWebhook(id) {
  if (!readyToSave()) return;
  const { data, error } = await state.supabase.functions.invoke("roleflow-hooks", { body: { action: "test", webhook_id: id } });
  if (error) toast(error.message, "bad");
  else if (data && data.error) toast(String(data.error), "bad");
  else toast("Test sent" + (data && data.status ? " · " + data.status : "") + ".");
}

async function createApiKey(label) {
  if (!readyToSave()) return;
  const saved = await state.supabase.rpc("acq_create_api_key", { p_business: state.businessId, p_label: label });
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  const token = saved.data && saved.data.token ? saved.data.token : "";
  toast("Key created. Copy it now.");
  await bootBusiness(state.businessId, { quiet: true });
  state.revealedKey = token;
  paint();
}

async function revokeApiKey(id) {
  if (!readyToSave()) return;
  const saved = await state.supabase.from("acq_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("business_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else toast("Key revoked.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function cloneBusiness(name) {
  if (!readyToSave()) return;
  const saved = await state.supabase.rpc("acq_clone_business", { p_source: state.businessId, p_name: name });
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  const id = saved.data && saved.data.business_id;
  toast("Business cloned. The AI is off on the copy.");
  if (id) {
    const url = new URL(location.href);
    url.searchParams.set("business", id);
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    await boot();
  }
}

// Tester access: the server (client-dashboard) returns only the setter prompt.
// Nothing else about the business is loaded or shown.
function markTesterChrome() {
  if (typeof document === "undefined" || !document.body) return;
  document.body.classList.toggle("is-tester", state.testerMode === true);
}

async function loadTester(id) {
  resetPromptState(state);
  state.settings = null;
  state.agentSwitches = [];
  state.agentCards = [];
  state.promptVersions = [];
  state.setterPrompts = [];
  state.setterCurrentId = "";
  state.voices = [];
  state.brief = null;
  state.llmKeys = [];
  state.llmErrors = [];
  state.claudeNotice = "";
  state.notifications = [];
  state.invites = [];
  state.memberRows = [];
  state.members = [];
  state.contacts = [];
  state.targets = [];
  state.conversations = [];
  state.recentMessages = [];
  state.threads = [];
  state.ig = null;
  state.bookingLink = bookingLinkFor("");
  try {
    const data = await dashboardCall({ action: "load", business_id: id });
    if (!stillOn(state, id)) return false;
    state.setterPrompt = String(data.prompt || "");
    state.setterPromptSaved = Boolean(state.setterPrompt.trim());
    state.setterTestedAt = data.tested_at || null;
    state.setterDraft = null;
    markPromptLoaded(state, id);
    if (data.access) state.canEditPrompt = data.access.can_edit_prompt === true;
    if (data.language === "es" || data.language === "en") state.language = writeLanguage(safeStorage(), data.language);
    hideBoot();
    return true;
  } catch (error) {
    showMessage(language() === "es" ? "No se pudo abrir este negocio" : "Could not open this business", error.message);
    return false;
  }
}

function paintTester() {
  state.tab = testerTab();
  if (location.hash.replace("#", "").split("/")[0] !== state.tab) history.replaceState(null, "", location.pathname + location.search + "#" + state.tab);
  markTab();
  app.innerHTML = "";
  const root = el("div", { class: "acq" });
  const es = language() === "es";
  const note = el("p", { class: "tester-note", id: "tester-note", role: "note" });
  note.append(el("strong", { text: es ? "Acceso de tester. " : "Tester access. " }));
  note.append(document.createTextNode(state.canEditPrompt
    ? (es ? "Puedes editar el prompt y probarlo en el chat de práctica. Guardar cambia el setter en vivo. El chat de práctica no envía nada a Instagram." : "You can edit the prompt and try it in the practice chat. Saving changes the live setter. The practice chat never sends anything to Instagram.")
    : (es ? "Puedes leer el prompt y probarlo en el chat de práctica. El chat de práctica no envía nada a Instagram." : "You can read the prompt and try it in the practice chat. The practice chat never sends anything to Instagram.")));
  root.append(note);
  root.append(renderSetter(pageUi()));
  app.append(root);
}

async function loadTeam() {
  if (!state.supabase || !state.canManageTeam || state.teamLoading) return;
  state.teamLoading = true;
  try {
    const data = await dashboardCall({ action: "team_list" });
    state.team = { people: data.people || [], invites: data.invites || [], error: "" };
  } catch (error) {
    state.team = { people: [], invites: [], error: error.message };
  }
  try {
    const link = await state.supabase.from("acq_join_links").select("code, role, created_at").eq("business_id", state.businessId).maybeSingle();
    state.team.joinLink = link.error ? null : link.data || null;
    state.team.joinError = link.error ? (language() === "es" ? "No se pudo cargar el enlace de equipo." : "The team link could not be loaded.") : "";
  } catch (_error) {
    state.team.joinLink = null;
  }
  state.teamLoading = false;
  if (state.tab === "settings") paint();
}

async function teamInvite(row) {
  if (!state.canManageTeam) return toast("Only the business owner can manage access.", "bad");
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  // One request at a time: repeated clicks used to create duplicate invites.
  if (state.teamSaving) return;
  state.teamSaving = true;
  try {
    const saved = await dashboardCall({ action: "team_invite", email: row.email, role: row.role });
    state.teamLastLink = saved.added ? "" : String(saved.link || "");
    const es = language() === "es";
    if (saved.added) toast(saved.emailed ? (es ? "Acceso añadido. Le enviamos un email." : "Access added. They got an email.") : (es ? "Acceso añadido. Ya puede iniciar sesión." : "Access added. They can log in now."));
    else if (saved.reused) toast(saved.emailed ? (es ? "Ya tenía una invitación. La actualizamos y la reenviamos." : "They already had an invite. It was updated and emailed again.") : (es ? "Ya tenía una invitación. La actualizamos. Comparte el enlace." : "They already had an invite. It was updated. Share the link."));
    else toast(saved.emailed ? (es ? "Invitación enviada por email." : "Invite emailed.") : (es ? "Invitación creada. Comparte el enlace." : "Invite created. Share the link."));
    state.team = null;
    await loadTeam();
  } catch (error) {
    toast(error.message, "bad");
  } finally {
    state.teamSaving = false;
  }
}

async function teamRemove(row) {
  if (!state.canManageTeam) return toast("Only the business owner can manage access.", "bad");
  if (!readyToSave()) return toast("This preview does not save.", "bad");
  try {
    await dashboardCall(row.invite_id ? { action: "team_remove", invite_id: row.invite_id } : { action: "team_remove", user_id: row.user_id });
    toast(language() === "es" ? "Acceso quitado." : "Access removed.");
    state.teamLastLink = "";
    state.team = null;
    await loadTeam();
  } catch (error) {
    toast(error.message, "bad");
  }
}

function previewTeam() {
  return {
    people: [
      { user_id: "owner", email: "owner@example.com", name: "Owner", role: "owner", role_label: "Owner", removable: false },
      { user_id: "t1", email: "maria.tester.with.a.long.address@example.com", name: "Maria", role: "tester", role_label: "Tester", removable: true },
      { user_id: "t2", email: "sam@example.com", name: "Sam", role: "prompt_editor", role_label: "Tester + prompt edits", removable: true }
    ],
    invites: [
      { id: "i1", email: "new.person@example.com", role: "tester", role_label: "Tester", link: location.origin + "/signup/?invite=preview" }
    ],
    joinLink: { code: "0123456789abcdef01234567", role: "tester" },
    error: ""
  };
}

async function regenerateJoin(role) {
  if (!state.canManageTeam) return toast("Only the business owner can manage access.", "bad");
  if (!readyToSave()) return;
  const saved = await state.supabase.rpc("acq_regenerate_join_code", { p_business: state.businessId, p_role: joinRole(role) });
  if (saved.error) return toast(saved.error.message, "bad");
  toast(language() === "es" ? "Enlace de equipo creado. El anterior ya no funciona." : "Team link created. Any older link no longer works.");
  state.team = null;
  await loadTeam();
}

async function disableJoin() {
  if (!state.canManageTeam) return toast("Only the business owner can manage access.", "bad");
  if (!readyToSave()) return;
  const removed = await state.supabase.from("acq_join_links").delete().eq("business_id", state.businessId);
  if (removed.error) return toast(removed.error.message, "bad");
  toast(language() === "es" ? "Enlace de equipo desactivado." : "Team link turned off.");
  state.team = null;
  await loadTeam();
}

async function saveOrigin(row) {
  if (!readyToSave()) return;
  const name = String(row.name || "").trim();
  const keyword = String(row.keyword || "").trim();
  if (!name || !keyword || name.length > 40 || keyword.length > 40) {
    toast("Name and keyword stay within 40 characters.", "bad");
    return;
  }
  const saved = await state.supabase.from("acq_origins").insert({ business_id: state.businessId, name, keyword });
  if (saved.error) toast(saved.error.message, "bad");
  else toast("Origin saved.");
  await bootBusiness(state.businessId, { quiet: true });
}

async function markNotification(id) {
  if (!state.supabase || !state.businessId) return;
  await state.supabase.from("acq_notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("business_id", state.businessId);
  const row = (state.notifications || []).find((item) => item.id === id);
  if (row) row.read_at = new Date().toISOString();
  paintChrome(pageUi());
}

async function applyProposal(proposal) {
  if (!proposal || !readyToSave()) return;
  if (proposal.type === "setting") {
    await patchSettings(proposal.patch);
    return;
  }
  if (proposal.type === "lead") {
    const contact = (state.contacts || []).find((row) => String(row.ig_handle || "").replace(/^@/, "").toLowerCase() === proposal.handle);
    const target = (state.targets || []).find((row) => String(row.handle || "") === proposal.handle);
    const table = contact ? "acq_contacts" : "acq_targets";
    const id = contact ? contact.id : target && target.id;
    if (!id) {
      toast("No lead with that handle is stored here.", "bad");
      return;
    }
    const column = "crm_state";
    const saved = await state.supabase.from(table).update({ [column]: proposal.crm_state.toLowerCase() }).eq("id", id);
    if (saved.error) toast(saved.error.message, "bad");
    else toast("Lead updated.");
    await bootBusiness(state.businessId, { quiet: true });
  }
}

function agentsHome() {
  const wrap = el("div", { class: "acq" });
  wrap.append(el("p", { class: "roster-note", text: "These are the agents this business is running. Status, today's count, and the last activity come from this workspace." }));
  wrap.append(implementedAgents());
  return wrap;
}

function settingsHome() {
  const wrap = el("div", { class: "acq" });
  wrap.append(el("p", { class: "roster-note", text: "Instagram, the setter link, the worker key, and billing for this business." }));
  const integrations = el("div");
  const billing = el("div");
  wrap.append(integrations, billing);
  renderEngine("integrations", integrations, engineCtx());
  renderEngine("billing", billing, engineCtx());
  const more = el("div", { class: "filters" });
  more.append(el("a", { class: "btn sm", href: "#controls" }, ["Daily cap and rules"]));
  more.append(el("a", { class: "btn sm ghost", href: "#voice" }, ["Voice notes"]));
  more.append(el("a", { class: "btn sm ghost", href: "#prompts" }, ["Setter prompts"]));
  wrap.append(more);
  return wrap;
}

function leadSnapshot() {
  const counts = { cold: 0, warm: 0, hot: 0, converted: 0 };
  const contacts = state.contacts || [];
  const rows = contacts.length ? contacts : state.targets;
  rows.forEach((row) => {
    if (row.is_converted === true || row.lead_status === "converted") counts.converted += 1;
    else if (counts[row.lead_status] != null) counts[row.lead_status] += 1;
  });
  return counts;
}

function overview() {
  const wrap = el("div", { class: "acq" });
  const revenue = attributedCents(state.deals);
  const share = shareCents(revenue, state.settings && state.settings.share_bps);
  const show = showUpRate(state.bookings);
  const steps = dropOffs(funnel(state.targets));
  const kpis = el("div", { class: "kpis" });
  [
    ["System", state.settings && state.settings.system_enabled ? "On" : "Off", state.settings && state.settings.daily_cap ? "Daily cap " + state.settings.daily_cap : "Daily cap not set"],
    ["Targets", String(state.targets.length), state.targets.filter((row) => row.stage === "warmup").length + " in warm-up"],
    ["Booked calls", String(state.bookings.length), show.rate == null ? "No show-up data yet" : "Show-up " + percent(show.rate)],
    ["Attributed growth", money(revenue), "Roleflow share " + money(share)]
  ].forEach(([label, value, note]) => {
    const card = el("article", { class: "kpi" });
    card.append(el("span", { text: label }), el("strong", { text: value }), el("em", { text: note }));
    kpis.append(card);
  });
  wrap.append(kpis);
  if (state.settings && state.settings.onboarding_step !== "live") {
    const setup = el("section", { class: "agent" });
    setup.append(el("h3", { text: "Finish setup" }));
    setup.append(el("p", { text: "Add the ICP, offer, Instagram connection, worker key, and voice notes. The CRM stays empty until a worker posts a profile or a setter syncs a lead." }));
    setup.append(el("a", { class: "btn sm", href: "#onboarding" }, ["Open setup"]));
    wrap.append(setup);
  }
  if (!state.targets.length) {
    const empty = el("section", { class: "agent" });
    empty.append(el("h3", { text: "No contacts in the CRM yet" }));
    empty.append(el("p", { text: "Qualified profiles land here at stage Target after Grok scores them. Replies from the Instagram DM engine show on the same contact." }));
    empty.append(el("a", { class: "btn sm", href: "#onboarding" }, ["Set up this business"]));
    wrap.append(empty);
  }

  wrap.append(implementedAgents());

  if (steps.some((step) => step.count > 0)) {
    const funnelBlock = el("section", { class: "agent" });
    funnelBlock.append(el("h3", { text: "Funnel" }));
    const chart = el("div", { class: "funnel" });
    const max = Math.max(1, ...steps.map((step) => step.count));
    steps.forEach((step) => {
      const line = el("div", { class: "funnel-row" });
      line.append(el("span", { text: STAGE_LABELS[step.stage] }));
      const bar = el("div", { class: "bar" });
      const fill = el("i");
      fill.style.width = Math.round((step.count / max) * 100) + "%";
      bar.append(fill);
      line.append(bar, el("span", { text: step.count + (step.dropped ? " · −" + step.dropped : "") }));
      chart.append(line);
    });
    funnelBlock.append(chart);
    wrap.append(funnelBlock);
  }

  const latestSummary = state.reports.find((item) => item.kind === "daily" && item.summary);
  if (latestSummary) {
    const summary = el("section", { class: "agent" });
    summary.append(el("h3", { text: "Daily summary" }));
    summary.append(el("p", { text: latestSummary.summary }));
    summary.append(el("a", { class: "btn sm", href: "#reports" }, ["Open reports"]));
    wrap.append(summary);
  }

  if (state.exceptions.length) {
    const flags = el("section", { class: "agent" });
    flags.append(el("h3", { text: "Exceptions for you" }));
    state.exceptions.forEach((item) => {
      const row = el("p", { text: item.message });
      if (state.canEdit) {
        const resolve = button("Resolve", () => resolveException(item.id));
        resolve.classList.add("sm");
        row.append(" ", resolve);
      }
      flags.append(row);
    });
    wrap.append(flags);
  }

  if (state.activity.length) wrap.append(activityList(state.activity.slice(0, 8), "Latest activity"));
  return wrap;
}

function pipeline() {
  const wrap = el("div", { class: "acq" });
  const leads = el("div", { class: "filters", role: "toolbar", "aria-label": "Lead status" });
  ["all", "cold", "warm", "hot", "converted", "dead"].forEach((status) => {
    const chip = el("button", { type: "button", "aria-pressed": state.leadFilter === status ? "true" : "false" }, [status === "all" ? "All" : status.toUpperCase()]);
    chip.addEventListener("click", () => {
      state.leadFilter = status;
      paint();
    });
    leads.append(chip);
  });
  wrap.append(leads);
  const filters = el("div", { class: "filters", role: "toolbar", "aria-label": "Stage" });
  ["all", ...JOURNEY, "dead", "skipped"].forEach((stage) => {
    const chip = el("button", { type: "button", "aria-pressed": state.stageFilter === stage ? "true" : "false" }, [stage === "all" ? "All" : STAGE_LABELS[stage]]);
    chip.addEventListener("click", () => {
      state.stageFilter = stage;
      paint();
    });
    filters.append(chip);
  });
  wrap.append(filters);
  const rows = state.targets.filter((row) => (state.stageFilter === "all" || row.stage === state.stageFilter) && (state.leadFilter === "all" || row.lead_status === state.leadFilter));
  const tableWrap = el("div", { class: "table-wrap" });
  const table = el("table", { class: "leads" });
  const head = el("tr");
  ["Handle", "Stage", "Status", "ICP", "Source", "Updated"].forEach((label) => head.append(el("th", { text: label })));
  table.append(el("thead", {}, [head]));
  const body = el("tbody");
  if (!rows.length) {
    const empty = el("td", { colspan: "6" });
    empty.append(document.createTextNode("No contacts in this stage yet. "));
    empty.append(el("a", { href: "#onboarding" }, ["Finish setup"]));
    body.append(el("tr", {}, [empty]));
  }
  rows.forEach((row) => {
    const tr = el("tr");
    tr.append(
      el("td", { text: "@" + row.handle }),
      el("td", { text: STAGE_LABELS[row.stage] || row.stage }),
      el("td", { text: row.lead_status }),
      el("td", { text: row.icp_score == null ? "—" : String(row.icp_score) }),
      el("td", { text: row.source }),
      el("td", { text: when(row.updated_at) })
    );
    tr.addEventListener("click", () => {
      state.openId = state.openId === row.id ? "" : row.id;
      paint();
    });
    body.append(tr);
  });
  table.append(body);
  tableWrap.append(table);
  wrap.append(tableWrap);
  const open = rows.find((row) => row.id === state.openId) || state.targets.find((row) => row.id === state.openId);
  if (open) wrap.append(leadDetail(open));
  return wrap;
}

function leadDetail(target) {
  const outreach = state.outreach.find((row) => row.target_id === target.id);
  const booking = state.bookings.find((row) => row.target_id === target.id);
  const deals = state.deals.filter((row) => row.target_id === target.id);
  const steps = state.steps.filter((row) => row.target_id === target.id);
  const box = el("section", { class: "detail" });
  box.append(el("h2", { text: "@" + target.handle }));
  const chips = el("div", { class: "chips" });
  JOURNEY.forEach((stage) => {
    const rank = JOURNEY.indexOf(stage);
    const current = Math.max(JOURNEY.indexOf(target.stage), JOURNEY.indexOf(target.peak_stage));
    chips.append(el("span", { class: "chip" + (rank <= current && current >= 0 ? " on" : ""), text: STAGE_LABELS[stage] }));
  });
  box.append(chips);
  box.append(el("p", { class: "mute", text: (target.bio || "No bio stored") + (target.cta_detected ? " · CTA detected" : "") }));
  if (steps.length) {
    box.append(el("p", { text: "Warm-up: " + steps.map((step) => "D" + step.day_number + " " + step.action + " " + step.status).join(" · ") }));
  }
  if (target.score_summary) box.append(el("p", { text: "ICP: " + target.score_summary + (target.score_model ? " · " + target.score_model : "") }));
  if (outreach) box.append(el("p", { text: "Outreach " + outreach.decision + (outreach.sent_result ? " · " + outreach.sent_result : "") + (outreach.opener ? " — " + outreach.opener : "") }));
  if (outreach && outreach.handed_off_at) box.append(el("p", { text: "Replies continue with the setter provider." }));
  const contact = (state.contacts || []).find((row) => row.target_id === target.id || (row.ig_handle && String(row.ig_handle).toLowerCase().replace(/^@/, "") === target.handle));
  const conversationIds = (state.conversations || []).filter((row) => contact && row.contact_id === contact.id).map((row) => row.id);
  const thread = (state.engineMessages || []).filter((row) => conversationIds.includes(row.conversation_id));
  box.append(setterDetail(contact, target, thread));
  if (thread.length) {
    const talk = el("div", { class: "audit" });
    talk.append(el("h3", { text: "Conversation" }));
    thread.forEach((message) => {
      const item = el("article");
      item.append(el("strong", { text: senderLabel(message) }), el("span", { class: "mute", text: " · " + when(message.sent_at || message.created_at) }));
      item.append(el("p", { text: message.body }));
      talk.append(item);
    });
    box.append(talk);
  }

  const form = el("form", { class: "grid-2" });
  const budget = field("Budget", target.budget || "");
  const timeline = field("Timeline", target.timeline || "");
  const fit = field("Fit", target.fit || "");
  const score = field("Score", target.qual_score == null ? "" : String(target.qual_score), "number");
  const status = el("select", { "aria-label": "Lead status" });
  LEAD_STATUSES.forEach((item) => status.append(el("option", { value: item, text: item })));
  status.value = target.lead_status;
  const maker = el("label", { class: "switch", text: " Decision-maker" });
  const makerInput = el("input", { type: "checkbox" });
  makerInput.checked = target.decision_maker === true;
  maker.prepend(makerInput);
  form.append(budget.label, timeline.label, fit.label, score.label, status, maker);
  if (state.canEdit) form.append(button("Save qualification", (event) => saveQualification(event, target.id, { budget, timeline, fit, score, status, makerInput })));
  box.append(form);

  const show = el("label", { text: "Show-up" });
  const showSelect = el("select", { "aria-label": "Show-up" });
  ["scheduled", "showed", "no_show", "cancelled"].forEach((item) => showSelect.append(el("option", { value: item, text: item })));
  showSelect.value = booking ? booking.show_status : "scheduled";
  show.append(showSelect);
  if (state.canEdit) {
    const saveShow = button("Save show-up", () => saveShowStatus(target, booking, showSelect.value));
    box.append(el("div", { class: "grid-2" }, [show, saveShow]));
  }

  const dealForm = el("form", { class: "grid-2" });
  const amount = field("Closed revenue (USD)", "");
  const note = field("Deal note", "");
  dealForm.append(amount.label, note.label);
  if (state.canEdit) dealForm.append(button("Record attributed revenue", (event) => saveDeal(event, target.id, amount, note)));
  box.append(dealForm);
  if (deals.length) {
    const recorded = deals.reduce((sum, deal) => sum + (Number(deal.amount_cents) || 0), 0);
    box.append(el("p", { text: "Recorded: " + deals.map((deal) => money(deal.amount_cents, deal.currency)).join(", ") + ". Roleflow share " + money(shareCents(recorded, state.settings && state.settings.share_bps)) + "." }));
  }
  const notes = field("Notes", target.owner_notes || "");
  if (state.canEdit) {
    box.append(notes.label, button("Save note", async () => {
      const saved = await state.supabase.from("acq_targets").update({ owner_notes: notes.input.value.trim() }).eq("id", target.id);
      if (saved.error) toast(saved.error.message, "bad");
      else {
        toast("Note saved.");
        await bootBusiness(state.businessId);
      }
    }));
  } else if (target.owner_notes) {
    box.append(el("p", { text: target.owner_notes }));
  }

  const sends = state.activity.filter((row) => row.target_id === target.id);
  if (sends.length) box.append(activityList(sends, "Audit trail"));
  return box;
}

const PULL_HINT = ENGINE_HINT;

const ATTR_LABELS = [
  ["budget", "Budget"],
  ["timeline", "Timeline"],
  ["decision_maker", "Decision-maker"],
  ["fit", "Fit"],
  ["ig_handle", "Instagram"],
  ["offer", "Offer"],
  ["monthly_revenue", "Monthly revenue"],
  ["niche", "Niche"],
  ["offer_price", "Offer price"],
  ["dm_volume", "DM volume"],
  ["current_dm_handling", "Current DM handling"],
  ["gap", "Gap"],
  ["objections", "Objections"],
  ["time_zone", "Time zone"],
  ["booking_email", "Booking email"],
  ["booking_date", "Booking date"],
  ["voice_note_slot", "Voice note slot"]
];

function setterDetail(contact, target, thread) {
  const wrap = el("div");
  const webhook = contact && contact.detail_source === "webhook";
  if (!webhook) {
    wrap.append(el("p", { class: "mute", text: PULL_HINT }));
    const status = (contact && contact.lead_status) || target.lead_status || "cold";
    const category = (contact && contact.category) || target.tt_category || "no category";
    const followups = contact && contact.followups != null ? contact.followups : (target.followups || 0);
    const source = (contact && contact.source_detail) || target.source_detail || target.source || "";
    const converted = contact && contact.is_converted === true ? " · converted" : "";
    wrap.append(el("p", { text: "Status " + status + " · " + category + " · follow-ups " + followups + (source ? " · " + source : "") + converted }));
    return wrap;
  }
  wrap.append(el("p", { class: "mute", text: "Full history and extracted attributes from the Instagram DM engine." }));
  const attrs = contact.attributes || {};
  if (attrs.chat_summary) wrap.append(el("p", { text: attrs.chat_summary }));
  const lines = ATTR_LABELS.filter(([key]) => attrs[key]).map(([key, label]) => label + ": " + attrs[key]);
  if (lines.length) wrap.append(el("p", { text: lines.join(" · ") }));
  if (!thread.length) wrap.append(el("p", { class: "mute", text: "No chat messages stored for this lead yet." }));
  return wrap;
}

function voiceQueue() {
  const section = el("section", { class: "agent" });
  section.append(el("h3", { text: "Voice notes to record and send" }));
  section.append(el("p", { class: "mute", text: PULL_HINT }));
  const waiting = (state.contacts || []).filter((row) => row.attributes && row.attributes.voice_note_slot);
  if (!waiting.length) {
    section.append(el("p", { text: "No voice notes are waiting. A slot shows up here when the engine sends voice_note_slot." }));
    return section;
  }
  waiting.slice(0, 40).forEach((row) => {
    const raw = String(row.attributes.voice_note_slot);
    const slot = SLOTS.find((item) => item.id === raw || item.label.toLowerCase() === raw.toLowerCase());
    const note = pickVoiceNote(state.voices, slot ? slot.id : raw, row.attributes.niche || "", "");
    const handle = String(row.ig_handle || row.name || "lead").replace(/^@/, "");
    const label = slot ? slot.label : raw;
    const ready = note ? "Recording ready: " + note.title : "Record this note";
    section.append(el("p", { text: "@" + handle + " · " + label + " · " + ready }));
  });
  return section;
}

function voiceLibrary() {
  const wrap = renderVoiceDesk({
    state, el, button, field, toast, paint, language, collectLeads, signAudio, pageHeader, go,
    businessSync: currentSync,
    saveLibraryNote, renameVoice, rerecordVoice, deleteVoice
  });
  wrap.append(commentSlotCard());
  wrap.append(voiceQueue());
  return wrap;
}

function voiceForm() {
  const form = el("form", { class: "agent" });
  form.append(el("h3", { text: "Add a recording" }));
  const slot = el("select", { "aria-label": "Script slot", required: true });
  SLOTS.forEach((item) => slot.append(el("option", { value: item.id, text: item.label })));
  const title = field("Title", "");
  const niche = field("Niche (optional)", "");
  const variant = field("Variant (optional)", "");
  const hint = field("What you say", "");
  const file = el("input", { type: "file", accept: "audio/*", "aria-label": "Audio file" });
  const record = button("Record", null, "button");
  let recorder = null;
  let stream = null;
  record.addEventListener("click", async () => {
    if (recorder && recorder.state === "recording") {
      recorder.stop();
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast("The microphone is not available.", "bad");
      return;
    }
    const chunks = [];
    const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size) chunks.push(event.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunks, { type: "audio/webm" });
      const named = new File([blob], "voice-note.webm", { type: "audio/webm" });
      await storeVoice(named, { slot: slot.value, title: title.input.value, niche: niche.input.value, variant: variant.input.value, hint: hint.input.value });
    };
    recorder.start();
    record.textContent = "Stop";
  });
  form.append(slot, title.label, niche.label, variant.label, hint.label, file, record);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const chosen = file.files && file.files[0];
    if (!chosen) {
      toast("Choose a file or record one.", "bad");
      return;
    }
    await storeVoice(chosen, { slot: slot.value, title: title.input.value, niche: niche.input.value, variant: variant.input.value, hint: hint.input.value });
  });
  form.append(button("Upload", null, "submit"));
  return form;
}

function reports() {
  const wrap = el("div", { class: "acq" });
  if (state.canEdit) {
    const actions = el("div", { class: "filters" });
    actions.append(button("Run daily summary", runChief));
    wrap.append(actions);
  }
  if (!state.reports.length) {
    const empty = el("section", { class: "agent" });
    empty.append(el("h3", { text: "No report yet" }));
    empty.append(el("p", { text: "A daily summary runs each morning: the cap, new targets, warm-up queued, pending openers, and the 10% share." }));
    wrap.append(empty);
  }
  state.reports.forEach((report) => {
    const card = el("article", { class: "report" });
    card.append(el("h3", { text: (report.kind === "weekly" ? "Weekly" : "Daily") + " · " + report.period_start }));
    card.append(el("p", { text: report.summary }));
    card.append(el("pre", { text: JSON.stringify(report.body || {}, null, 2) }));
    wrap.append(card);
  });
  return wrap;
}

function setterSummary() {
  const contacts = state.contacts || [];
  if (!contacts.length && !(state.messageCount > 0) && !state.bookings.some((row) => row.source === "engine")) return "";
  const count = (status) => contacts.filter((row) => row.lead_status === status).length;
  const bookings = state.bookings.filter((row) => row.source === "engine").length;
  const converted = contacts.filter((row) => row.is_converted === true || row.lead_status === "converted").length;
  return count("cold") + " cold · " + count("warm") + " warm · " + count("hot") + " hot · " + (state.messageCount || 0) + " messages · " + bookings + " bookings · " + converted + " converted";
}

function implementedAgents() {
  const agents = el("div", { class: "agents" });
  agents.append(icpAgentCard(), warmupAgentCard(), setterAgentCard());
  return agents;
}

function icpAgentCard() {
  const row = roleRow("icp_acquisition");
  const provisioned = state.workforce.some((item) => item.role === "icp_acquisition");
  const card = el("article", { class: "agent" });
  const head = el("header");
  head.append(el("h3", { text: "ICP Target Acquisition" }));
  if (provisioned) head.append(roleSwitch("icp_acquisition", "ICP Target Acquisition"));
  card.append(head);
  card.append(el("p", { text: "The browser worker finds profiles. Grok scores them into the CRM." }));
  card.append(el("p", { text: capLine(row) }));
  card.append(el("p", { text: activityLine([row.last_run_at].concat((state.workers || []).map((item) => item.last_heartbeat_at))) }));
  card.append(el("p", { text: instagramLine() }));
  card.append(el("p", { text: workerLine() }));
  if (provisioned) card.append(el("p", { text: "Profiles found today: " + countToday(row) }));
  else card.append(el("p", { text: "Not provisioned" }));
  return card;
}

function warmupAgentCard() {
  const warmup = roleRow("engagement_warmup");
  const outreach = roleRow("personalised_outreach");
  const card = el("article", { class: "agent" });
  card.append(el("h3", { text: "Warm-up and outreach" }));
  card.append(el("p", { text: "The same browser worker warms the profile, then sends or skips a personal opener." }));
  card.append(roleSwitchRow("engagement_warmup", "Engagement warm-up"));
  card.append(el("p", { text: "Warm-up today " + countToday(warmup) + " · " + activityLine([warmup.last_run_at]) }));
  card.append(roleSwitchRow("personalised_outreach", "Personalised outreach"));
  const pending = state.outreach.filter((item) => item.decision === "pending" && item.opener).length;
  card.append(el("p", { text: "Outreach today " + countToday(outreach) + " · " + activityLine([outreach.last_run_at]) }));
  if (pending) card.append(el("p", { text: pending + " pending openers" }));
  if (!state.workforce.some((item) => item.role === "engagement_warmup" || item.role === "personalised_outreach")) {
    card.append(el("p", { text: "Not provisioned" }));
  }
  return card;
}

const SETTER_ROLES = ["comment_to_dm", "qualification", "conversation_recovery", "appointment_booking"];

function setterAgentCard() {
  const rows = SETTER_ROLES.map((role) => roleRow(role));
  const provisioned = SETTER_ROLES.filter((role) => state.workforce.some((item) => item.role === role));
  const card = el("article", { class: "agent" });
  const head = el("header");
  head.append(el("h3", { text: "Roleflow Setter Engine" }));
  head.append(setterSwitch(provisioned));
  card.append(head);
  card.append(el("p", { text: "Instagram DM engine. Qualification, comment and story DMs, follow-ups, and booking through the calendar link." }));
  const pendingEngine = usesEngine() && (!(state.setterLink) || state.setterLink.status !== "connected");
  card.append(el("p", { text: pendingEngine ? "Pending activation" : setterBundleLabel(provisioned) }));
  card.append(el("p", { text: setterLinkText() }));
  card.append(el("p", { text: activityLine(rows.map((row) => row.last_run_at).concat([
    state.setterLink && state.setterLink.last_synced_at,
    state.setterLink && state.setterLink.webhook_seen_at
  ])) }));
  const summary = setterSummary();
  if (summary) card.append(el("p", { text: summary }));
  if ((state.outbox || []).some((row) => row.status === "pending")) card.append(el("p", { text: "Syncing…" }));
  if (usesEngine()) card.append(el("p", { class: "mute", text: "Pausing sends the pause to the Instagram DM engine. Roleflow stops applying updates while the setter is off." }));
  return card;
}

function roleSwitchRow(roleId, label) {
  const row = el("div", { class: "roster-head" });
  row.append(el("span", { text: label }), roleSwitch(roleId, label));
  return row;
}

function roleSwitch(roleId, label) {
  const row = roleRow(roleId);
  const provisioned = state.workforce.some((item) => item.role === roleId);
  const toggle = el("label", { class: "switch" });
  const input = el("input", { type: "checkbox", "aria-label": "Turn " + label + " on" });
  input.checked = provisioned && row.status === "active";
  input.disabled = !state.canEdit || !state.supabase || !provisioned;
  input.addEventListener("change", () => setRole(roleId, input.checked));
  toggle.append(input, document.createTextNode(!provisioned ? "Not provisioned" : input.checked ? "On" : "Off"));
  return toggle;
}

function setterSwitch(provisioned) {
  const activeCount = provisioned.filter((role) => roleRow(role).status === "active").length;
  const allOn = provisioned.length > 0 && activeCount === provisioned.length;
  const mixed = activeCount > 0 && activeCount < provisioned.length;
  const toggle = el("label", { class: "switch" });
  const input = el("input", { type: "checkbox", "aria-label": "Turn the Roleflow Setter Engine on" });
  input.checked = allOn;
  input.indeterminate = mixed;
  input.disabled = !state.canEdit || !state.supabase || !provisioned.length;
  input.addEventListener("change", () => setSetterBundle(input.checked));
  toggle.append(input, document.createTextNode(!provisioned.length ? "Not provisioned" : mixed ? "Mixed" : allOn ? "On" : "Off"));
  return toggle;
}

function setterBundleLabel(provisioned) {
  if (!provisioned.length) return "Not provisioned";
  const activeCount = provisioned.filter((role) => roleRow(role).status === "active").length;
  if (activeCount === provisioned.length) return "Active";
  if (activeCount === 0) return "Paused";
  return "Mixed";
}

function roleRow(roleId) {
  return state.workforce.find((item) => item.role === roleId) || { status: "paused", daily_count: 0, daily_count_on: null, last_run_at: null };
}

function countToday(row) {
  if (!row || row.daily_count_on == null) return 0;
  return String(row.daily_count_on).slice(0, 10) === localToday(state.settings && state.settings.timezone) ? Number(row.daily_count) || 0 : 0;
}

function capLine(row) {
  const cap = state.settings && state.settings.daily_cap;
  if (!cap) return "Daily cap not set";
  return "Today " + countToday(row) + " / " + cap;
}

function activityLine(values) {
  const times = (values || []).filter(Boolean).map((value) => new Date(value).getTime()).filter((time) => !Number.isNaN(time));
  if (!times.length) return "No activity yet";
  return "Last activity " + when(new Date(Math.max(...times)).toISOString());
}

function instagramLine() {
  const ig = state.ig;
  if (ig && ig.username && ig.status === "connected") return "Instagram: @" + String(ig.username).replace(/^@/, "");
  return "Instagram: not connected";
}

function workerLine() {
  const workers = state.workers || [];
  if (!workers.length) return "No worker key yet";
  const live = workers.find((row) => row.enabled) || workers[0];
  const beat = live.last_heartbeat_at ? "Last heartbeat " + when(live.last_heartbeat_at) : "No heartbeat yet";
  if (!live.enabled || live.status === "paused") return "Worker paused · " + beat;
  return "Worker " + (live.status || "offline") + " · " + beat;
}

function setterLinkText() {
  const link = state.setterLink;
  if (!link) return "Setter link: Not linked";
  if (link.status === "pending") return "Setter link: Pending activation";
  if (link.status === "connected") return "Setter link: Connected";
  if (link.status === "error") return "Setter link: Needs attention";
  return "Setter link: Not linked";
}

function localToday(timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
}

function usesEngine() {
  return Boolean(state.settings && state.settings.setter_provider === "engine");
}

function currentSync(options) {
  const full = Boolean(options && options.full);
  return businessSync({
    engine: full || usesEngine(),
    previewSync: state.previewSync || "",
    previewError: state.previewError || "",
    outbox: state.outbox || [],
    igStatus: state.ig && state.ig.status,
    systemEnabled: Boolean(state.settings && state.settings.system_enabled),
    externalAgentId: state.setterLink && state.setterLink.external_agent_id
  });
}


async function enqueueEngine(kind, payload) {
  const saved = await state.supabase.rpc("acq_engine_enqueue", {
    p_business: state.businessId,
    p_kind: kind,
    p_payload: payload || {}
  });
  if (saved.error) throw new Error(saved.error.message);
  queueSyncNotice(state.supabase, state.businessId);
}

function controls() {
  const settings = state.settings || {};
  const form = el("form", { class: "agent" });
  form.append(el("h3", { text: "System" }));
  const providerWrap = el("label", { text: "Setter" });
  const provider = el("select", { "aria-label": "Setter provider" });
  [["roleflow_meta", "Roleflow Meta engine"], ["engine", "Roleflow Setter Engine"]].forEach(([value, label]) => {
    const option = el("option", { value, text: label });
    if ((settings.setter_provider || "roleflow_meta") === value) option.setAttribute("selected", "");
    provider.append(option);
  });
  provider.disabled = !state.canEdit;
  providerWrap.append(provider);
  form.append(providerWrap, el("p", { class: "mute", text: "The Roleflow Setter Engine handles qualification, comment and story DMs, follow-ups, and booking from the calendar link. Connect Instagram on Integrations or Setup. Switching back to the Meta engine keeps the engine link until an admin disconnects it. Pausing the setter sends that pause to the engine." }));
  const enabled = el("label", { class: "switch", text: " System on" });
  const enabledInput = el("input", { type: "checkbox" });
  enabledInput.checked = settings.system_enabled === true;
  enabledInput.disabled = !state.canEdit;
  enabled.prepend(enabledInput);
  const cap = field("Daily cap (20–30)", settings.daily_cap || 30, "number");
  const tz = field("Timezone", settings.timezone || "Europe/Madrid");
  const quietStart = field("Quiet hours start", shortTime(settings.quiet_start, "22:00"), "time");
  const quietEnd = field("Quiet hours end", shortTime(settings.quiet_end, "08:00"), "time");
  const likes = field("Warm-up likes per post step (1–2)", settings.warmup_like_count || 2, "number");
  const spacing = field("Days between warm-up steps", settings.warmup_spacing_days || 1, "number");
  const delay = field("Reply delay seconds (0–300)", settings.reply_delay_seconds == null ? 60 : settings.reply_delay_seconds, "number");
  const followHours = field("Hours between recovery follow-ups", settings.followup_hours || 6, "number");
  const followCount = field("Recovery follow-ups inside 24h", settings.followup_count || 3, "number");
  const fallback = field("Booking link for this business", settings.booking_fallback_url || "");
  const publicReplies = el("label", { class: "switch", text: " Public comment replies" });
  const publicInput = el("input", { type: "checkbox" });
  publicInput.checked = settings.public_comment_replies === true;
  publicInput.disabled = !state.canEdit;
  publicReplies.prepend(publicInput);
  const comment = roleParams("comment_to_dm");
  const qual = roleParams("qualification");
  const keywords = field("Comment trigger keywords", comment.trigger_keywords || "");
  const triggerMessage = field("Comment-to-DM message", comment.trigger_message || "");
  const budgetRule = field("Budget rule", qual.budget_rule || "");
  const timelineRule = field("Timeline rule", qual.timeline_rule || "");
  const makerRule = field("Decision-maker rule", qual.decision_maker_rule || "");
  const fitRule = field("Fit rule", qual.fit_rule || "");
  const statuses = field("Lead statuses", qual.lead_statuses || LEAD_STATUSES.join(", "));
  form.append(enabled, cap.label, tz.label, quietStart.label, quietEnd.label, likes.label, spacing.label, delay.label, followHours.label, followCount.label, fallback.label, publicReplies, keywords.label, triggerMessage.label, budgetRule.label, timelineRule.label, makerRule.label, fitRule.label, statuses.label);
  form.append(el("p", { class: "mute", text: "Voice-note slots are the recordings on the Voice tab: " + SLOTS.map((slot) => slot.label).join(", ") + "." }));
  if (state.canEdit) form.append(button("Save controls", (event) => saveControls(event, { enabledInput, cap, tz, quietStart, quietEnd, likes, spacing, delay, followHours, followCount, fallback, publicInput, provider, keywords, triggerMessage, budgetRule, timelineRule, makerRule, fitRule, statuses })));
  const chief = state.workforce.find((row) => row.role === "chief_of_staff");
  const stuck = field("Days before a stage is stuck", (chief && chief.parameters && chief.parameters.stuck_days) || 3, "number");
  const hint = field("Reel comment hint", (state.workforce.find((row) => row.role === "engagement_warmup") || {}).parameters?.comment_hint || "");
  const minScore = field("Outreach minimum ICP score", (state.workforce.find((row) => row.role === "personalised_outreach") || {}).parameters?.min_score || 70, "number");
  const extra = el("div", { class: "grid-2" });
  extra.append(stuck.label, hint.label, minScore.label);
  form.append(extra);
  if (state.canEdit) form.append(button("Save agent parameters", (event) => saveParams(event, { stuck, hint, minScore })));
  return form;
}

function activityList(rows, title) {
  const block = el("section", { class: "agent" });
  block.append(el("h3", { text: title }));
  const list = el("div", { class: "audit" });
  rows.forEach((row) => {
    const item = el("article");
    item.append(el("strong", { text: row.action }), el("span", { class: "mute", text: " · " + (row.result || "") + " · " + row.actor + " · " + when(row.created_at) }));
    if (row.notes) item.append(el("p", { text: row.notes }));
    list.append(item);
  });
  block.append(list);
  return block;
}

function roleParams(role) {
  const row = state.workforce.find((item) => item.role === role);
  return (row && row.parameters) || {};
}

async function setSetterBundle(on) {
  const saved = await state.supabase.from("business_workforce").update({
    status: on ? "active" : "paused",
    updated_at: new Date().toISOString()
  }).eq("agent_id", state.businessId).in("role", SETTER_ROLES);
  if (saved.error) {
    toast(saved.error.message, "bad");
    await bootBusiness(state.businessId);
    return;
  }
  if (usesEngine()) {
    try {
      await enqueueEngine(on ? "resume_agent" : "pause_agent", {
        roles: SETTER_ROLES,
        status: on ? "active" : "paused"
      });
      toast("Syncing…");
    } catch (error) {
      toast(error.message, "bad");
    }
  } else toast(on ? "Setter on." : "Setter off.");
  await bootBusiness(state.businessId);
}

async function setRole(role, on) {
  const saved = await state.supabase.from("business_workforce").update({ status: on ? "active" : "paused", updated_at: new Date().toISOString() }).eq("agent_id", state.businessId).eq("role", role);
  if (saved.error) {
    toast(saved.error.message, "bad");
    await bootBusiness(state.businessId);
    return;
  }
  if (usesEngine() && SETTER_ROLES.includes(role)) {
    try {
      await enqueueEngine(on ? "resume_agent" : "pause_agent", { role, status: on ? "active" : "paused" });
      toast("Syncing…");
    } catch (error) {
      toast(error.message, "bad");
    }
  } else toast(on ? "Agent on." : "Agent off.");
  await bootBusiness(state.businessId);
}

async function saveControls(event, fields) {
  event.preventDefault();
  const cap = Number(fields.cap.input.value);
  if (cap < 20 || cap > 30) {
    toast("Daily cap stays between 20 and 30.", "bad");
    return;
  }
  const saved = await state.supabase.from("acq_settings").update({
    system_enabled: fields.enabledInput.checked,
    daily_cap: cap,
    timezone: fields.tz.input.value.trim() || "Europe/Madrid",
    quiet_start: fields.quietStart.input.value || "22:00",
    quiet_end: fields.quietEnd.input.value || "08:00",
    warmup_like_count: Math.min(2, Math.max(1, Number(fields.likes.input.value) || 2)),
    warmup_spacing_days: Math.min(3, Math.max(1, Number(fields.spacing.input.value) || 1)),
    reply_delay_seconds: Math.min(300, Math.max(0, Number(fields.delay.input.value) || 0)),
    followup_hours: Math.min(23, Math.max(1, Number(fields.followHours.input.value) || 6)),
    followup_count: Math.min(5, Math.max(1, Number(fields.followCount.input.value) || 3)),
    booking_fallback_url: fields.fallback.input.value.trim(),
    public_comment_replies: fields.publicInput.checked,
    setter_provider: fields.provider.value === "engine" ? "engine" : "roleflow_meta"
  }).eq("agent_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Controls saved.");
    if (fields.provider.value === "engine") {
      try {
        const nextOn = fields.enabledInput.checked === true;
        const prevOn = Boolean(state.settings && state.settings.system_enabled);
        if (nextOn !== prevOn) {
          await enqueueEngine(nextOn ? "resume_agent" : "pause_agent", { scope: "setter", system_enabled: nextOn });
        }
        await mergeParams("comment_to_dm", {
          trigger_keywords: fields.keywords.input.value.trim(),
          trigger_message: fields.triggerMessage.input.value.trim()
        });
        await mergeParams("qualification", {
          budget_rule: fields.budgetRule.input.value.trim(),
          timeline_rule: fields.timelineRule.input.value.trim(),
          decision_maker_rule: fields.makerRule.input.value.trim(),
          fit_rule: fields.fitRule.input.value.trim(),
          lead_statuses: fields.statuses.input.value.trim() || LEAD_STATUSES.join(", ")
        });
        await enqueueEngine("update_settings", {
          timezone: fields.tz.input.value.trim() || "Europe/Madrid",
          reply_delay_seconds: Math.min(300, Math.max(0, Number(fields.delay.input.value) || 0)),
          followup_hours: Math.min(23, Math.max(1, Number(fields.followHours.input.value) || 6)),
          followup_count: Math.min(5, Math.max(1, Number(fields.followCount.input.value) || 3)),
          booking_link: fields.fallback.input.value.trim(),
          trigger_keywords: fields.keywords.input.value.trim(),
          trigger_message: fields.triggerMessage.input.value.trim(),
          budget_rule: fields.budgetRule.input.value.trim(),
          timeline_rule: fields.timelineRule.input.value.trim(),
          decision_maker_rule: fields.makerRule.input.value.trim(),
          fit_rule: fields.fitRule.input.value.trim(),
          lead_statuses: fields.statuses.input.value.trim() || LEAD_STATUSES.join(", "),
          voice_note_slots: SLOTS.map((slot) => slot.id)
        });
        toast("Syncing…");
      } catch (error) {
        toast(error.message, "bad");
      }
    }
    await bootBusiness(state.businessId);
  }
}

async function saveParams(event, fields) {
  event.preventDefault();
  await mergeParams("chief_of_staff", { stuck_days: Number(fields.stuck.input.value) || 3 });
  await mergeParams("engagement_warmup", { comment_hint: fields.hint.input.value.trim() });
  await mergeParams("personalised_outreach", { min_score: Number(fields.minScore.input.value) || 70 });
  toast("Agent parameters saved.");
  await bootBusiness(state.businessId);
}

async function mergeParams(role, patch) {
  const current = state.workforce.find((row) => row.role === role);
  const parameters = { ...(current && current.parameters ? current.parameters : {}), ...patch };
  await state.supabase.from("business_workforce").update({ parameters, updated_at: new Date().toISOString() }).eq("agent_id", state.businessId).eq("role", role);
}

async function saveQualification(event, id, fields) {
  event.preventDefault();
  const qual = fields.score.input.value === "" ? null : Number(fields.score.input.value);
  const saved = await state.supabase.from("acq_targets").update({
    budget: fields.budget.input.value.trim() || null,
    timeline: fields.timeline.input.value.trim() || null,
    fit: fields.fit.input.value.trim() || null,
    qual_score: Number.isFinite(qual) ? qual : null,
    lead_status: fields.status.value,
    decision_maker: fields.makerInput.checked
  }).eq("id", id);
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Qualification saved.");
    if (usesEngine()) {
      try {
        await enqueueEngine("update_settings", {
          target_id: id,
          budget: fields.budget.input.value.trim(),
          timeline: fields.timeline.input.value.trim(),
          fit: fields.fit.input.value.trim(),
          qual_score: Number.isFinite(qual) ? qual : null,
          lead_status: fields.status.value,
          decision_maker: fields.makerInput.checked
        });
        toast("Syncing…");
      } catch (error) {
        toast(error.message, "bad");
      }
    }
    await bootBusiness(state.businessId);
  }
}

function bookingHandle(value) {
  return String(value || "").trim().replace(/^@+/, "").toLowerCase();
}

async function recordBooking(handle) {
  if (!state.canEdit) return toast("You can't edit this business.", "bad");
  if (!state.supabase) return toast("This preview does not save.", "bad");
  const name = bookingHandle(handle);
  if (!/^[a-z0-9._]{1,30}$/.test(name)) return toast("Use an Instagram handle: letters, numbers, dots, or underscores.", "bad");
  const existing = (state.targets || []).find((row) => row.handle === name);
  let targetId = existing && existing.id;
  if (!targetId) {
    const inserted = await state.supabase.from("acq_targets").insert({
      agent_id: state.businessId,
      handle: name,
      source: "manual",
      stage: "booked",
      peak_stage: "booked",
      lead_status: "hot"
    }).select("id").single();
    if (inserted.error) return toast(inserted.error.message, "bad");
    targetId = inserted.data.id;
  }
  const already = (state.bookings || []).find((row) => row.target_id === targetId);
  if (!already) {
    const saved = await state.supabase.from("acq_bookings").insert({
      agent_id: state.businessId,
      target_id: targetId,
      show_status: "scheduled",
      source: "manual",
      scheduled_at: new Date().toISOString()
    });
    if (saved.error) return toast(saved.error.message, "bad");
  }
  toast("Booking recorded.");
  await bootBusiness(state.businessId);
}

async function saveShowStatus(target, booking, showStatus) {
  const saved = booking
    ? await state.supabase.from("acq_bookings").update({ show_status: showStatus }).eq("id", booking.id)
    : await state.supabase.from("acq_bookings").insert({ agent_id: state.businessId, target_id: target.id, show_status: showStatus, source: "owner" });
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Show-up saved.");
    if (usesEngine() && (showStatus === "scheduled" || showStatus === "showed")) {
      try {
        await callSetterEngine(engineCtx(), "mark_booked", { target_id: target.id });
        toast("The Instagram DM engine marked this lead booked.");
      } catch (error) {
        toast(error.message, "bad");
      }
    }
    await bootBusiness(state.businessId);
  }
}

async function recordGrowth(dollars, note) {
  if (!state.canEdit) return toast("You can't edit this business.", "bad");
  if (!state.supabase) return toast("This preview does not save.", "bad");
  const amount = Number(dollars);
  if (!Number.isFinite(amount) || amount < 0) return toast("Enter the cash collected.", "bad");
  const saved = await state.supabase.from("acq_deals").insert({
    agent_id: state.businessId,
    amount_cents: Math.round(amount * 100),
    currency: "USD",
    notes: String(note || "").trim().slice(0, 500),
    attributed: true,
    entered_by: state.user && state.user.id
  });
  if (saved.error) return toast(saved.error.message, "bad");
  toast("Revenue recorded. The 10% share updates with it.");
  await bootBusiness(state.businessId);
}

async function saveDeal(event, targetId, amount, note) {
  event.preventDefault();
  const dollars = Number(amount.input.value);
  if (!Number.isFinite(dollars) || dollars < 0) {
    toast("Enter the cash collected.", "bad");
    return;
  }
  const saved = await state.supabase.from("acq_deals").insert({
    agent_id: state.businessId,
    target_id: targetId,
    amount_cents: Math.round(dollars * 100),
    currency: "USD",
    notes: note.input.value.trim(),
    attributed: true,
    entered_by: state.user.id
  }).select("id").single();
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Revenue recorded. The 10% share updates with it.");
    if (usesEngine()) {
      try {
        await callSetterEngine(engineCtx(), "mark_won", { deal_id: saved.data.id });
        toast("The Instagram DM engine marked this lead converted.");
      } catch (error) {
        toast(error.message, "bad");
      }
    }
    await bootBusiness(state.businessId);
  }
}

function commentSlotCard() {
  const es = language() === "es";
  const view = commentSlotView(state.commentSlot, state.commentVoiceRules);
  const note = (state.voices || []).find((row) => row.slot === COMMENT_SLOT && row.active !== false);
  const card = el("section", { class: "agent comment-slot", id: "comment-slot" });
  card.append(el("h3", { text: es ? "Comentario" : "Comment" }));
  card.append(el("p", { text: es
    ? "Una grabación para cuando alguien comenta. Escribe cuándo debe enviarla el setter."
    : "One recording for when someone comments. Write when the setter should send it." }));
  const when = el("textarea", { id: "comment-when", rows: "3", maxlength: "1000", "aria-label": es ? "Cuándo enviarla" : "When to send it" });
  when.value = view.when;
  card.append(el("label", { text: es ? "Cuándo enviarla" : "When to send it" }, [when]));
  if (view.source === "rules") {
    card.append(el("p", { class: "mute", text: es
      ? "Este texto sale de las reglas de comentarios guardadas hasta que lo guardes aquí."
      : "This text comes from your saved comment rules until you save it here." }));
  }
  if (!note) card.append(el("p", { class: "mute", text: es ? "Todavía no hay una grabación de comentario." : "No comment recording yet." }));
  else {
    card.append(el("p", { text: (note.title || "Comment") + (note.active === false ? (es ? " · inactiva" : " · inactive") : "") }));
    if (note.id) card.append(el("p", { class: "mute", text: voiceToken(note.title || "comment") }));
    const audio = el("audio", { controls: true, preload: "none" });
    card.append(audio);
    if (state.supabase && note.storage_path) {
      signAudio(note.storage_path).then((url) => { if (url) audio.src = url; });
    } else if (!state.supabase) audio.src = previewToneUrl();
  }
  if (state.canEdit) {
    const file = el("input", { type: "file", accept: "audio/*", "aria-label": es ? "Archivo de audio" : "Audio file" });
    const record = button(es ? "Grabar" : "Record", null, "button");
    let recorder = null;
    let stream = null;
    record.addEventListener("click", async () => {
      if (recorder && recorder.state === "recording") {
        recorder.stop();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        toast(es ? "El micrófono no está disponible." : "The microphone is not available.", "bad");
        return;
      }
      const chunks = [];
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recorder.ondataavailable = (event) => { if (event.data && event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        const named = new File([blob], "comment.webm", { type: "audio/webm" });
        await storeVoice(named, { slot: COMMENT_SLOT, title: es ? "Comentario" : "Comment", hint: when.value });
      };
      recorder.start();
      record.textContent = es ? "Parar" : "Stop";
    });
    const row = el("div", { class: "filters" });
    row.append(file, record, button(es ? "Guardar" : "Save", async () => {
      const chosen = file.files && file.files[0];
      if (chosen) await storeVoice(chosen, { slot: COMMENT_SLOT, title: es ? "Comentario" : "Comment", hint: when.value });
      else await saveCommentSlot(when.value, note && note.id);
    }));
    card.append(row);
  }
  return card;
}

async function saveCommentSlot(when, voiceNoteId) {
  const text = String(when || "").trim().slice(0, 1000);
  const note = (state.voices || []).find((row) => row.slot === COMMENT_SLOT && (voiceNoteId ? row.id === voiceNoteId : row.active !== false));
  const id = (voiceNoteId || (note && note.id) || (state.commentSlot && state.commentSlot.voice_note_id) || "") || null;
  if (!state.supabase) {
    state.commentSlot = { when_to_send: text, voice_note_id: id };
    if (note) note.script_hint = text;
    toast(language() === "es" ? "Guardado en esta vista previa." : "Saved in this preview.");
    paint();
    return;
  }
  if (!state.canEdit) {
    toast("You can't edit this business.", "bad");
    return;
  }
  const saved = await state.supabase.from("acq_comment_slots").upsert({
    business_id: state.businessId,
    when_to_send: text,
    voice_note_id: id,
    updated_at: new Date().toISOString()
  });
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  if (note && note.id) {
    await state.supabase.from("acq_voice_library").update({ script_hint: text }).eq("id", note.id).eq("agent_id", state.businessId);
    note.script_hint = text;
  }
  state.commentSlot = { when_to_send: text, voice_note_id: id };
  toast(agentText(language()).saved);
  paint();
}

async function storeVoice(file, meta) {
  if (!file || file.size > MAX_BYTES) {
    toast("Keep the recording under 20 MB.", "bad");
    return;
  }
  const mime = mimeOf(file);
  if (!AUDIO_TYPES.has(mime)) {
    toast("Use mp3, m4a, wav, ogg, or webm.", "bad");
    return;
  }
  if (!state.supabase) {
    const id = "preview-" + Date.now();
    state.voices = (state.voices || []).filter((row) => meta.slot !== COMMENT_SLOT || row.slot !== COMMENT_SLOT).concat([{
      id,
      slot: meta.slot,
      title: (meta.title || "").trim() || "Voice note",
      niche: (meta.niche || "").trim() || null,
      variant: (meta.variant || "").trim() || null,
      active: true,
      script_hint: (meta.hint || "").trim(),
      storage_path: "",
      mime_type: mime,
      updated_at: new Date().toISOString()
    }]);
    if (meta.slot === COMMENT_SLOT) await saveCommentSlot(meta.hint || "", id);
    else {
      toast(language() === "es" ? "Guardado en esta vista previa." : "Saved in this preview.");
      paint();
    }
    return;
  }
  const id = crypto.randomUUID();
  const ext = mime.includes("webm") ? "webm" : mime.includes("wav") ? "wav" : mime.includes("ogg") ? "ogg" : mime.includes("mpeg") || mime.includes("mp3") ? "mp3" : "m4a";
  const path = state.businessId + "/" + id + "." + ext;
  const uploaded = await state.supabase.storage.from("acq-voice").upload(path, file, { contentType: mime, upsert: false });
  if (uploaded.error) {
    toast(uploaded.error.message, "bad");
    return;
  }
  const saved = await state.supabase.from("acq_voice_library").insert({
    id,
    agent_id: state.businessId,
    slot: meta.slot,
    title: (meta.title || "").trim() || "Voice note",
    niche: (meta.niche || "").trim() || null,
    variant: (meta.variant || "").trim() || null,
    script_hint: (meta.hint || "").trim(),
    storage_path: path,
    mime_type: mime,
    byte_size: file.size,
    active: true,
    created_by: state.user.id
  });
  if (saved.error) {
    await state.supabase.storage.from("acq-voice").remove([path]);
    toast(saved.error.message, "bad");
    return;
  }
  if (meta.slot === COMMENT_SLOT) {
    const linked = await state.supabase.from("acq_comment_slots").upsert({
      business_id: state.businessId,
      when_to_send: String(meta.hint || "").trim().slice(0, 1000),
      voice_note_id: id,
      updated_at: new Date().toISOString()
    });
    if (linked.error) toast(linked.error.message, "bad");
  }
  toast("Voice note saved.");
  await bootBusiness(state.businessId);
}

async function setVoiceActive(note, active) {
  const saved = await state.supabase.from("acq_voice_library").update({ active }).eq("id", note.id);
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId);
}

async function deleteVoice(note) {
  if (!note) return;
  if (!state.supabase) {
    note.deleted_at = new Date().toISOString();
    note.active = false;
    paint();
    return;
  }
  const saved = await state.supabase.from("acq_voice_library").update({
    deleted_at: new Date().toISOString(),
    active: false
  }).eq("id", note.id).eq("agent_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else {
    toast("Voice note deleted.");
    await bootBusiness(state.businessId);
  }
}

function rerecordVoice(note) {
  state.voiceReplace = note && note.id;
  toast(language() === "es" ? "Graba la nueva toma y guarda. El nombre se queda." : "Record the new take, then save. The name stays.");
  const form = document.getElementById("voice-recorder");
  if (form) form.scrollIntoView({ block: "start" });
}

async function renameVoice(note, title) {
  const name = String(title || "").trim();
  if (!name) return toast(language() === "es" ? "Ponle un nombre." : "Name the note.", "bad");
  if (!state.supabase) {
    note.title = name;
    paint();
    return;
  }
  const saved = await state.supabase.from("acq_voice_library").update({ title: name }).eq("id", note.id).eq("agent_id", state.businessId);
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId);
}

async function saveLibraryNote(file, meta) {
  const es = language() === "es";
  if (!file || file.size > VOICE_MAX_BYTES) return toast(voiceError("too_big", es), "bad");
  if (meta.duration_ms > VOICE_MAX_MS) return toast(voiceError("too_long", es), "bad");
  const mime = storageContentType(file);
  if (mime !== "audio/mp4" && mime !== "audio/aac" && mime !== "audio/wav") return toast(voiceError("unreadable", es), "bad");
  const row = {
    slot: "library",
    title: meta.title,
    assignment_kind: meta.assignment_kind === "step" || meta.assignment_kind === "person" ? meta.assignment_kind : "none",
    step_name: meta.step_name || "",
    lead_handle: String(meta.lead_handle || "").replace(/^@/, ""),
    duration_ms: meta.duration_ms || null,
    active: true,
    script_hint: ""
  };
  if (!state.supabase) {
    const id = meta.id || "preview-" + Date.now();
    const next = { ...row, id, mime_type: mime, storage_path: "", created_at: new Date().toISOString(), deleted_at: null };
    state.voices = (state.voices || []).filter((item) => item.id !== id).concat([next]);
    state.voiceReplace = "";
    toast(language() === "es" ? "Guardado en esta vista previa." : "Saved in this preview.");
    paint();
    return;
  }
  const id = meta.id || crypto.randomUUID();
  const ext = mime === "audio/wav" ? "wav" : mime === "audio/aac" ? "aac" : "m4a";
  const path = state.businessId + "/" + id + "." + ext;
  const uploaded = await state.supabase.storage.from("acq-voice").upload(path, file, { contentType: mime, upsert: Boolean(meta.id) });
  if (uploaded.error) return toast(uploaded.error.message, "bad");
  const saved = meta.id
    ? await state.supabase.from("acq_voice_library").update({ ...row, storage_path: path, mime_type: mime, byte_size: file.size }).eq("id", meta.id).eq("agent_id", state.businessId)
    : await state.supabase.from("acq_voice_library").insert({ ...row, id, agent_id: state.businessId, storage_path: path, mime_type: mime, byte_size: file.size, created_by: state.user && state.user.id });
  if (saved.error) return toast(saved.error.message, "bad");
  toast("Voice note saved.");
  await bootBusiness(state.businessId);
}

async function signAudio(path) {
  if (!state.supabase || !path) return "";
  const signed = await state.supabase.storage.from("acq-voice").createSignedUrl(path, 3600);
  return signed.data && signed.data.signedUrl ? signed.data.signedUrl : "";
}

let outreachPoll = 0;

function armOutreachPoll() {
  if (outreachPoll || state.preview) return;
  outreachPoll = setInterval(async () => {
    if (state.tab !== "outreacher" || !state.supabase || !state.businessId || document.hidden) return;
    const before = outreacherPhase(state);
    const loaded = await loadOutreacher(state.supabase, state.businessId);
    if (loaded.unavailable) return;
    state.machine = loaded.machine;
    state.outreacherConfig = loaded.config;
    const controllerRow = await loadController(state.supabase, state.businessId);
    if (!controllerRow.unavailable) {
      state.controllerUnavailable = false;
      state.controller = controllerRow.state;
      state.controllerProfile = controllerRow.profile;
      state.controllerWorkflow = controllerRow.workflow;
      state.controllerActivity = controllerRow.activity;
      state.controllerCommand = controllerRow.command;
    }
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#workflow-card");
    if (!typing && state.tab === "outreacher" && outreacherPhase(state) !== before) paint();
  }, 8000);
}

async function loadOutreachCheckoutStatus() {
  const status = await readOutreachCheckoutStatus(fetch, globalThis.ROLEFLOW_SUPABASE || {});
  state.outreachCheckoutAvailable = status.available === true;
}

async function startOutreachCheckout(accepted) {
  const copy = outreacherCopy(language());
  if (!accepted || state.outreachCheckoutAvailable !== true) return;
  if (state.preview) {
    toast(copy.checking);
    return;
  }
  const session = await state.supabase.auth.getSession();
  const token = session.data.session && session.data.session.access_token;
  const root = globalThis.ROLEFLOW_SUPABASE || {};
  const button = document.getElementById("outreach-checkout");
  if (button) button.disabled = true;
  try {
    const response = await fetch(String(root.SUPABASE_URL || "").replace(/\/$/, "") + "/functions/v1/outreach-checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (token || ""),
        apikey: root.SUPABASE_ANON_KEY || "",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ business_id: state.businessId })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.url) throw new Error(payload.error || copy.checkoutMissing);
    window.location.assign(payload.url);
  } catch (error) {
    state.outreachError = error.message || copy.checkoutMissing;
    if (button) button.disabled = false;
    paint();
  }
}

async function scheduleOutreachCancel() {
  const copy = outreacherCopy(language());
  if (state.outreachCheckoutAvailable !== true) return;
  if (!state.machine || !state.machine.minimum_term_ends_at || state.machine.subscription_cancel_at) return;
  if (state.preview) {
    state.machine.subscription_cancel_at = state.machine.minimum_term_ends_at;
    state.outreachError = "";
    paint();
    return;
  }
  const session = await state.supabase.auth.getSession();
  const token = session.data.session && session.data.session.access_token;
  const root = globalThis.ROLEFLOW_SUPABASE || {};
  const button = document.getElementById("outreach-cancel");
  if (button) button.disabled = true;
  try {
    const response = await fetch(String(root.SUPABASE_URL || "").replace(/\/$/, "") + "/functions/v1/outreach-checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (token || ""),
        apikey: root.SUPABASE_ANON_KEY || "",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ business_id: state.businessId, action: "cancel" })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok || !payload.cancel_at) throw new Error(payload.error || copy.cancelMissing);
    state.machine.subscription_cancel_at = payload.cancel_at;
    state.outreachError = "";
    paint();
  } catch (error) {
    state.outreachError = error.message || copy.cancelMissing;
    if (button) button.disabled = false;
    paint();
  }
}

async function openOutreachBrowser(handle) {
  const copy = outreacherCopy(language());
  const phase = outreacherPhase(state);
  const needsHandle = phase === "login" || phase === "reconnect" || (phase === "paused" && (!state.machine || state.machine.session_state !== "ok"));
  const clean = normalizeHandle(handle);
  if (needsHandle && !clean && !(state.outreacherConfig && state.outreacherConfig.ig_username)) {
    state.outreachError = copy.handleInvalid;
    paint();
    return;
  }
  state.outreachError = "";
  if (clean) {
    state.outreacherConfig = { ...(state.outreacherConfig || {}), ig_username: clean };
    if (state.machine) state.machine.ig_username = clean;
  }
  if (!state.preview && state.supabase && clean) {
    const saved = await state.supabase.from("acq_outreacher_config").upsert({
      business_id: state.businessId,
      ig_username: clean,
      paused: Boolean(state.outreacherConfig && state.outreacherConfig.paused)
    });
    if (saved.error) {
      state.outreachError = saved.error.message;
      paint();
      return;
    }
  }
  if (state.preview) {
    state.outreachOpen = true;
    state.outreachUrl = "";
    paint();
    return;
  }
  const session = await state.supabase.auth.getSession();
  const token = session.data.session && session.data.session.access_token;
  const root = globalThis.ROLEFLOW_SUPABASE || {};
  try {
    const response = await fetch(String(root.SUPABASE_URL || "").replace(/\/$/, "") + "/functions/v1/outreach-live", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (token || ""),
        apikey: root.SUPABASE_ANON_KEY || "",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ business_id: state.businessId })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.url) throw new Error(payload.error || copy.checkoutMissing);
    state.outreachOpen = true;
    state.outreachUrl = payload.url;
  } catch (error) {
    state.outreachError = error.message;
    state.outreachOpen = false;
  }
  paint();
}

async function saveOutreachPause(paused) {
  state.outreacherConfig = { ...(state.outreacherConfig || {}), paused: paused === true };
  if (state.preview) {
    paint();
    return;
  }
  const saved = await state.supabase.from("acq_outreacher_config").upsert({
    business_id: state.businessId,
    paused: paused === true,
    ig_username: (state.outreacherConfig && state.outreacherConfig.ig_username) || null
  });
  if (saved.error && state.tab === "outreacher") {
    state.outreachError = saved.error.message;
  }
  paint();
}

async function applyControllerPreview(result, notice) {
  const copy = outreacherCopy(language());
  if (!result.ok) {
    state.outreachError = result.reason === "killed" ? copy.stopped : copy.workflowInvalid;
    paint();
    return;
  }
  state.controllerStore = result.store;
  if (result.state) state.controller = result.state;
  state.controllerCommand = result.command;
  state.controllerActivity = result.store.activity.filter((row) => !row.test_only && ["prospect_seen", "draft_prepared", "duplicate_skipped", "qualification"].includes(row.kind));
  state.controllerUnavailable = false;
  state.controllerNotice = notice;
  state.outreachError = "";
  paint();
}

async function saveControllerWorkflow(documentFields) {
  const copy = outreacherCopy(language());
  const checked = validateWorkflow(documentFields);
  if (!checked.ok) {
    state.outreachError = copy.workflowInvalid;
    paint();
    return;
  }
  if (state.preview) {
    const result = await saveWorkflow(state.controllerStore || createStore(), {
      businessId: state.businessId,
      document: checked.workflow,
      now: new Date()
    });
    state.controllerWorkflow = checked.workflow;
    await applyControllerPreview(result, copy.previewSaved);
    return;
  }
  const saved = await state.supabase.rpc("outreacher_save_workflow", {
    p_business: state.businessId,
    p_document: checked.workflow
  });
  if (saved.error || !saved.data || saved.data.ok !== true) {
    state.outreachError = copy.workflowInvalid;
    paint();
    return;
  }
  state.controllerNotice = copy.savedWaiting;
  state.outreachError = "";
  const loaded = await loadController(state.supabase, state.businessId);
  if (!loaded.unavailable) {
    state.controllerUnavailable = false;
    state.controller = loaded.state;
    state.controllerProfile = loaded.profile;
    state.controllerWorkflow = loaded.workflow;
    state.controllerActivity = loaded.activity;
    state.controllerCommand = loaded.command;
  }
  paint();
}

async function saveControllerPause(paused) {
  const copy = outreacherCopy(language());
  const action = paused ? "pause" : "resume";
  if (state.preview) {
    const result = await setControl(state.controllerStore || createStore(), {
      businessId: state.businessId,
      action,
      now: new Date()
    });
    await applyControllerPreview(result, copy.previewSaved);
    return;
  }
  const saved = await state.supabase.rpc("outreacher_set_controller", { p_business: state.businessId, p_action: action });
  if (saved.error || !saved.data || saved.data.ok !== true) {
    state.outreachError = saved.data && saved.data.reason === "killed" ? copy.stopped : copy.workflowInvalid;
    paint();
    return;
  }
  const loaded = await loadController(state.supabase, state.businessId);
  if (!loaded.unavailable) {
    state.controller = loaded.state;
    state.controllerCommand = loaded.command;
    state.controllerActivity = loaded.activity;
  }
  paint();
}

async function stopController() {
  const copy = outreacherCopy(language());
  if (state.preview) {
    const result = await setControl(state.controllerStore || createStore(), {
      businessId: state.businessId,
      action: "kill",
      now: new Date()
    });
    await applyControllerPreview(result, copy.previewSaved);
    return;
  }
  const saved = await state.supabase.rpc("outreacher_set_controller", { p_business: state.businessId, p_action: "kill" });
  if (saved.error || !saved.data || saved.data.ok !== true) {
    state.outreachError = copy.workflowInvalid;
    paint();
    return;
  }
  const loaded = await loadController(state.supabase, state.businessId);
  if (!loaded.unavailable) {
    state.controller = loaded.state;
    state.controllerCommand = loaded.command;
  }
  state.controllerNotice = copy.stopped;
  paint();
}

async function resumeInstagram() {
  const saved = await state.supabase.from("acq_settings").update({
    ig_paused: false,
    ig_pause_reason: null,
    ig_pause_notes: null,
    ig_paused_at: null
  }).eq("agent_id", state.businessId);
  if (saved.error) {
    toast(saved.error.message, "bad");
    return;
  }
  await state.supabase.from("acq_exceptions").update({ resolved_at: new Date().toISOString() }).eq("agent_id", state.businessId).eq("kind", "instagram_pause").is("resolved_at", null);
  toast("Queue resumed.");
  await bootBusiness(state.businessId);
}

async function resolveException(id) {
  const saved = await state.supabase.from("acq_exceptions").update({ resolved_at: new Date().toISOString() }).eq("id", id);
  if (saved.error) toast(saved.error.message, "bad");
  else await bootBusiness(state.businessId);
}

async function runChief() {
  const session = await state.supabase.auth.getSession();
  const token = session.data.session && session.data.session.access_token;
  const root = globalThis.ROLEFLOW_SUPABASE || {};
  let payload = {};
  try {
    const response = await fetch(String(root.SUPABASE_URL || "").replace(/\/$/, "") + "/functions/v1/acquisition-bot", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (token || ""),
        apikey: root.SUPABASE_ANON_KEY || "",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ action: "chief", business_id: state.businessId })
    });
    payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "The daily summary did not run.");
  } catch (error) {
    toast(error.message, "bad");
    return;
  }
  if (payload.summary) toast(payload.summary);
  else toast("Daily summary saved.");
  await bootBusiness(state.businessId);
}

function fillPicker() {
  pick.hidden = false;
  pick.innerHTML = "";
  state.businesses.forEach((row) => pick.append(el("option", { value: row.id, text: row.agent_name || "Business" })));
}

function setPanel(open) {
  sidebar.setDrawer(open);
}

function go(tab) {
  closeOffice();
  const raw = String(tab || "").split("/")[0];
  const next = canonicalTab(tab);
  if (next === "settings" && (raw === "integrations" || raw === "instagram" || raw === "billing" || String(tab).includes("/connect"))) state.configKey = "connect";
  const url = new URL(location.href);
  url.hash = next;
  history.replaceState(null, "", url.pathname + url.search + url.hash);
  state.tab = next;
  markTab();
  paint();
  if (sidebar.isMobile()) setPanel(false);
}

function markTab() {
  mountNav(pageUi());
  paintProfile();
  const title = document.getElementById("page-title");
  const item = NAV_GROUPS.flatMap((group) => group.items).find((row) => row.tab === state.tab);
  const label = state.tab === "onboarding"
    ? (language() === "es" ? "Configuración" : "Setup")
    : (item ? navLabel(item, language()) : "Dashboard");
  if (title) title.textContent = label;
  const product = sectionText(language(), "productName");
  const footerName = document.getElementById("panel-footer-name");
  if (footerName) footerName.textContent = product;
  paintBusinessName();
  document.title = label + " · " + product;
}

// Header and sidebar name of the open business.
function paintBusinessName() {
  const business = (state.businesses || []).find((row) => row.id === state.businessId);
  const name = business && business.agent_name ? business.agent_name : "This business";
  if (sub) sub.textContent = name;
  const avatar = document.getElementById("biz-avatar");
  if (avatar) avatar.textContent = name.trim().charAt(0).toUpperCase() || "R";
  const pinned = document.getElementById("panel-biz-name");
  if (pinned) pinned.textContent = name;
}

// Writes to the open business wait until it has fully loaded.
function waitForBusiness() {
  if (businessReady(state)) return false;
  toast(language() === "es" ? "Espera a que cargue este negocio." : "Wait until this business has loaded.", "bad");
  return true;
}

function tabGroup(tab) {
  return canonicalTab(tab);
}

function captureInstagramNotice() {
  const url = new URL(location.href);
  const flag = url.searchParams.get("ig");
  const notice = url.searchParams.get("notice");
  if (flag !== "connected" && !notice) return;
  if (flag === "connected") state.connectFlag = "connected";
  if (notice) state.connectError = notice;
  url.searchParams.delete("ig");
  url.searchParams.delete("notice");
  history.replaceState(null, "", url.pathname + url.search + url.hash);
}

function settleInstagramNotice() {
  if (state.connectFlag === "connected") {
    const ig = state.ig;
    const mine = Boolean(ig && ig.status === "connected" && (!ig.business_id || ig.business_id === state.businessId));
    if (mine) {
      state.connectError = "";
      toast("Instagram connected.");
    } else {
      state.connectError = "Instagram didn't finish connecting for this business. You can try again.";
      toast(state.connectError, "bad");
    }
  } else if (state.connectError) toast(state.connectError, "bad");
  state.connectFlag = "";
}

function tabFromHash() {
  const parts = location.hash.replace("#", "").split("/");
  const raw = parts[0];
  if (raw === "commentvoice") {
    const url = new URL(location.href);
    url.hash = "voice";
    history.replaceState(null, "", url.pathname + url.search + "#voice");
  }
  const tab = canonicalTab(raw);
  if (tab === "followup") {
    const sub = raw === "reminders" ? "reminders" : parts[1];
    if (FOLLOW_TABS.includes(sub)) {
      const desk = followDesk({ state });
      desk.tab = sub;
    }
  }
  state.settingsFocus = tab === "settings" && parts[1] === "model" ? "model" : "";
  const connectQuery = new URLSearchParams(location.search).get("connect") === "1";
  if (tab === "settings" && (parts[1] === "connect" || raw === "integrations" || raw === "instagram" || raw === "billing" || connectQuery)) state.configKey = "connect";
  else if (tab === "settings" && (raw === "configuration" || raw === "settings" || raw === "controls")) state.configKey = state.configKey || "reply";
  return tab;
}

function field(label, value, type) {
  const wrap = el("label", { text: label });
  const input = el("input", { type: type || "text", value: value == null ? "" : String(value) });
  wrap.append(input);
  return { label: wrap, input };
}

function button(text, onClick, type) {
  const node = el("button", { type: type || "button", class: "btn sm" }, [text]);
  if (onClick && type !== "submit") node.addEventListener("click", onClick);
  return node;
}

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  });
  (children || []).forEach((child) => {
    if (child == null || child === false) return;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  });
  return node;
}

function when(value) {
  if (!value) return "never";
  const date = new Date(value);
  const time = date.getTime();
  if (Number.isNaN(time)) return "never";
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + " min ago";
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + " h ago";
  const days = Math.round(hours / 24);
  if (days < 14) return days + " d ago";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function shortTime(value, fallback) {
  return String(value || fallback || "22:00").slice(0, 5);
}

function mimeOf(file) {
  const raw = String(file.type || "").split(";")[0].trim().toLowerCase();
  if (raw && raw !== "application/octet-stream") return raw === "audio/mp3" ? "audio/mpeg" : raw;
  const ext = String(file.name || "").split(".").pop().toLowerCase();
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "m4a") return "audio/mp4";
  if (ext === "wav") return "audio/wav";
  if (ext === "ogg") return "audio/ogg";
  return "audio/webm";
}

function missing(error) {
  return error && /schema cache|does not exist|PGRST205|PGRST202|acq_/i.test(error.message || "");
}

function sourceLine(bySource) {
  if (!bySource || typeof bySource !== "object") return "not synced";
  return Object.entries(bySource).map(([key, count]) => key + " " + count).join(", ") || "none";
}

function statusLine(leads) {
  const counts = { cold: 0, warm: 0, hot: 0, converted: 0, dead: 0 };
  (leads || []).forEach((lead) => {
    const key = String(lead.stage || "").toLowerCase();
    if (counts[key] != null) counts[key] += 1;
  });
  return "Cold " + counts.cold + " · Warm " + counts.warm + " · Hot " + counts.hot + " · Converted " + counts.converted + " · Dead " + counts.dead;
}

function findBusiness(rows, requested) {
  if (!requested) return null;
  return (rows || []).find((row) => row.id === requested)
    || (rows || []).find((row) => row.engine_business_id === requested)
    || null;
}

function hideBoot() {
  const bootNode = document.getElementById("boot-state");
  if (bootNode) bootNode.remove();
}

function showMessage(title, text) {
  app.innerHTML = "";
  const box = el("div", { class: "state" });
  box.append(el("h2", { text: title }), el("p", { text }));
  if (/business/i.test(title)) box.append(el("a", { class: "btn", href: "/businesses/" }, ["Open businesses"]));
  app.append(box);
}

function previewCallAt() {
  const date = new Date();
  date.setHours(15, 0, 0, 0);
  return date.toISOString();
}

function previewSwitches(params, selected) {
  const mode = params.get("switches") || "";
  const live = mode === "live";
  const out = {
    agentSwitches: live ? [{ agent_key: "setter", enabled: true }, { agent_key: "followup", enabled: true }, { agent_key: "comment_voice", enabled: false }] : [],
    autoDm: mode ? { enabled: live, killed: mode === "killed", cap: 30, paused: "", igHandle: "", sessionReady: false, loginLive: false, name: "", handles: "", template: "", exclusions: "" } : null,
    gatewayIg: params.get("igstatus") === "error" || params.get("connect") === "1" ? null : { status: "connected", username: "previewcoach", business_id: selected },
    assistantReplies: params.get("aikey") === "fixed" ? [{ role: "assistant", sender: null, delivery_status: null, sent_at: new Date(Date.now() - 5 * 60 * 1000).toISOString() }] : [],
    llmErrors: params.get("aikey") === "bad" || params.get("aikey") === "fixed" ? [{ provider: "xai", model: "demo-model", message: "Incorrect API key provided.", fell_back: false, created_at: new Date(Date.now() - 20 * 60 * 1000).toISOString() }] : []
  };
  return out;
}

function previewMachine(phase) {
  const term = { minimum_term_ends_at: "2027-02-03T18:00:00.000Z" };
  if (phase === "setup") return { status: "provisioning", session_state: "unknown", sending_mode: "off", ...term };
  if (phase === "login") return { status: "awaiting_login", session_state: "unknown", sending_mode: "off", ...term };
  if (phase === "live" || phase === "connected" || phase === "paused") return { status: "running", session_state: "ok", sending_mode: "off", ig_username: "northstudio", ...term };
  if (phase === "reconnect") return { status: "running", session_state: "checkpoint", sending_mode: "off", ig_username: "northstudio", ...term };
  if (phase === "suspended") return { status: "suspended", session_state: "unknown", sending_mode: "off", ...term };
  if (phase === "attention") return { status: "error", session_state: "unknown", sending_mode: "off", ...term };
  return null;
}

function readPreview() {
  const host = location.hostname;
  if (host !== "localhost" && host !== "127.0.0.1" && !host.endsWith(".vercel.app")) return null;
  const params = new URLSearchParams(location.search);
  if (params.get("preview") !== "1") return null;
  const pending = params.get("pending") === "1";
  const connect = params.get("connect") === "1" || pending;
  const many = params.get("many") === "1";
  const selected = many && params.get("business") === "second" ? "second" : "preview";
  const igStatus = params.get("igstatus") || "";
  const ig = igStatus === "error"
    ? { business_id: selected, status: "error", username: "", last_error: "Instagram didn't finish connecting. You can try again." }
    : igStatus === "connected"
      ? { business_id: selected, status: "connected", username: params.get("handle") || "northstudio" }
      : connect
        ? { business_id: selected, status: "disconnected" }
        : { business_id: selected, status: "connected", username: "previewcoach" };
  return {
    preview: true,
    businessId: selected,
    businesses: many
      ? [{ id: "preview", agent_name: "First business", owner_id: "owner" }, { id: "second", agent_name: "North studio", owner_id: "owner" }]
      : [{ id: "preview", agent_name: "Preview coaching" }],
    canEdit: params.get("edit") === "1",
    machine: previewMachine(params.get("outreacher") || "start"),
    outreacherConfig: {
      paused: params.get("outreacher") === "paused",
      ig_username: ["connected", "live", "paused", "reconnect"].includes(params.get("outreacher") || "") ? "northstudio" : ""
    },
    outreachOpen: params.get("outreacher") === "live",
    outreachUrl: "",
    controllerUnavailable: false,
    controller: { paused: true, killed: false, desired_version: null, observed_version: null, controller_status: "needs_setup", last_error: "" },
    controllerProfile: null,
    controllerWorkflow: null,
    controllerActivity: [],
    controllerCommand: null,
    controllerNotice: "",
    controllerStore: null,
    previewSync: params.get("sync") || "",
    previewError: params.get("sync") === "failed" ? "The workflow was rejected." : "",
    settings: { system_enabled: params.get("sync") === "ready" ? false : true, daily_cap: 30, timezone: "Europe/Madrid", quiet_start: "22:00", quiet_end: "08:00", warmup_like_count: 2, warmup_spacing_days: 1, ig_paused: false, share_bps: 1000, ai_voice_future: false, onboarding_step: params.get("step") || "profile", studio_setter_sync: false, booking_fallback_url: "", reply_delay_seconds: 30, reply_delay_max_seconds: 120, setter_voice: params.get("voice") == null || params.get("voice") === "" ? 50 : clampVoice(params.get("voice")), setter_claude_mode: params.get("claude") === "saved" || params.get("claude") === "ok" || params.get("claude") === "bad" ? "own" : "default" },
    llmKeys: params.get("claude") === "saved" || params.get("claude") === "ok" || params.get("claude") === "bad" ? [{ provider: "anthropic", last4: "abcd" }] : [],
    claudeNotice: params.get("claude") === "bad" ? "This business's Claude API key was rejected." : "",
    setterLink: params.get("sync") === "ready" ? { status: "connected", external_agent_id: "preview-agent", provider: "engine" } : params.get("dm") === "1" ? { requested_handle: "roleflow.io", status: "disconnected" } : null,
    outbox: [],
    workforce: ROLES.map((role) => ({ role: role.id, status: role.id === "chief_of_staff" ? "active" : "paused", parameters: {}, daily_count: role.id === "icp_acquisition" ? 12 : 0, last_run_at: "2026-10-21T09:00:00Z" })),
    targets: params.get("chats") === "empty" ? [] : [
      { id: "t1", handle: "northstar", stage: "outreach", peak_stage: "outreach", lead_status: "warm", icp_score: 90, source: "competitor_followers", bio: "Coach. DM me to apply.", cta_detected: true, updated_at: "2026-10-21T09:00:00Z", budget: "", timeline: "", fit: "", qual_score: null, decision_maker: null },
      { id: "t2", handle: "slowreply", stage: "booked", peak_stage: "booked", lead_status: "hot", icp_score: 85, source: "keyword", bio: "Agency systems.", cta_detected: true, updated_at: "2026-10-20T09:00:00Z" }
    ],
    outreach: [{ id: "o1", target_id: "t1", decision: "send", opener: "Hey northstar — saw the CTA.", sent_result: null }],
    steps: [],
    bookings: [{ id: "b1", target_id: "t2", show_status: "scheduled", scheduled_at: previewCallAt() }],
    deals: [{ id: "d1", target_id: "t2", amount_cents: 1000000, currency: "USD", attributed: true }],
    reports: [{ id: "r1", kind: "daily", period_start: "2026-10-21", summary: "Cap 30. New targets today: 12.", body: { cap: 30 } }],
    exceptions: [{ id: "e1", message: "4 leads stuck in warmup for more than 3 days." }],
    activity: [{ id: "a1", target_id: "t1", action: "voice.sent", result: "sent", actor: "bot", notes: "Opener", created_at: "2026-10-21T09:05:00Z" }],
    voices: [
      { id: "v1", slot: "library", title: "Intro", assignment_kind: "step", step_name: "Intro", lead_handle: "", duration_ms: 12000, active: true, script_hint: "", storage_path: "", created_at: "2026-10-21T09:00:00Z", deleted_at: null },
      { id: "v-ada", slot: "library", title: "Ada follow-up", assignment_kind: "person", step_name: "", lead_handle: "adanorth", duration_ms: 8000, active: true, script_hint: "", storage_path: "", created_at: "2026-10-26T09:00:00Z", deleted_at: null },
      { id: "v-open", slot: "library", title: "Unused take", assignment_kind: "none", step_name: "", lead_handle: "", duration_ms: 4000, active: true, script_hint: "", storage_path: "", created_at: "2026-10-27T09:00:00Z", deleted_at: null }
    ],
    voiceSends: [{ voice_note_id: "v1", result: "sent" }],
    contacts: params.get("chats") === "empty" ? [] : [
      { id: "c-ada", name: "Ada North", ig_handle: "adanorth", crm_state: "discovering", ai_enabled: true, automated: true, is_verified: true, tags: ["warm"], unread_count: 1, message_count: 2, follower_count: 1200, they_follow: true, we_follow: false, last_message_at: "2026-10-25T18:00:00Z", attributes: { bio: "Coach in Austin.", summary: "Asked how the offer works." } },
      { id: "c-sam", name: "Sam Quiet", ig_handle: "samquiet", crm_state: "lost", ai_enabled: false, automated: false, tags: [], unread_count: 0, message_count: 1, last_message_at: "2026-10-21T12:00:00Z", attributes: { summary: "Went quiet after the first reply." } }
    ],
    conversations: params.get("chats") === "empty" ? [] : [{ id: "cv-ada", contact_id: "c-ada" }, { id: "cv-sam", contact_id: "c-sam" }],
    recentMessages: params.get("chats") === "empty" ? [] : [
      { conversation_id: "cv-ada", body: "How does the offer work?", sent_at: "2026-10-25T18:00:00Z", sender: "adanorth" },
      { conversation_id: "cv-sam", body: "Not now, thanks.", sent_at: "2026-10-21T12:00:00Z", sender: "samquiet" }
    ],
    stageEvents: params.get("chats") === "empty" ? [] : [
      { contact_id: "c-ada", target_id: null, from_state: "open", to_state: "discovering", actor: "ai", created_at: "2026-10-24T12:00:00Z" },
      { contact_id: null, target_id: "t2", from_state: "qualifying", to_state: "booked", actor: "human", created_at: "2026-10-20T09:00:00Z" }
    ],
    leadNotes: params.get("chats") === "empty" ? [] : [
      { id: "n1", contact_id: "c-ada", body: "Asked how the offer works.", created_at: "2026-10-25T18:10:00Z" }
    ],
    engineMessages: [
      { id: "m-ada-1", conversation_id: "cv-ada", role: "user", sender: "adanorth", body: "How does the offer work?", sent_at: "2026-10-25T18:00:00Z" },
      { id: "m-ada-2", conversation_id: "cv-ada", role: "assistant", sender: "ai", body: "Happy to walk you through it on a call.", sent_at: "2026-10-25T18:04:00Z", delivery_status: "sent" },
      { id: "m-ada-voice", conversation_id: "cv-ada", role: "assistant", sender: "ai", body: "Voice note: Intro", sent_at: "2026-10-25T18:05:00Z", delivery_status: "sent", playbackUrl: "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=" },
      { id: "m-ada-3", conversation_id: "cv-ada", role: "assistant", sender: "human", body: "I can take this one.", sent_at: "2026-10-25T18:06:00Z", delivery_status: "sent" }
    ],
    performance: [{ id: "v1", sends: 8, replies: 3, bookings: 1 }],
    stats: null,
    leads: [],
    threads: [{ id: "th1", igsid: "1", username: "northstar", state: "qualification", lead_status: "warm", human_locked: false, followup_count: 0, meet_link: "", updated_at: "2026-10-21T09:10:00Z" }],
    messages: [{ id: "m1", thread_id: "th1", direction: "in", body: "Are you a bot?", kind: "text", created_at: "2026-10-21T09:10:00Z" }],
    ig,
    connectRequests: pending ? [{ id: "preview-request", workspace_id: "preview", channel: "instagram", username: "previewcoach", status: "pending", notes: "Business account" }] : [],
    google: { status: "disconnected" },
    ...previewSwitches(params, selected),
    setterPrompt: "You are the setter for this business. Ask one question at a time. Do not promise a growth number.\nWhen they ask about the system, send {{voice:opener_coaching}} and share {{booking_link}}.",
    setterTestedAt: null,
    bookingLink: bookingLinkFor(""),
    promptVersions: [
      { id: "preview-prompt-1", version: 1, body: "You are the setter for this business. Ask one question at a time.", created_at: "2026-10-23T06:00:00Z", created_by: null },
      { id: "preview-prompt-2", version: 2, body: "You are the setter for this business. Ask one question at a time. Do not promise a growth number.\nWhen they ask about the system, send {{voice:opener_coaching}} and share {{booking_link}}.", created_at: "2026-10-26T08:00:00Z", created_by: null }
    ],
    setterTrial: params.get("reply") === "claude" ? {
      workspaceId: selected,
      scenario: "follower",
      leadState: "discovering",
      messages: [
        { role: "user", text: "Hey" },
        {
          role: "assistant",
          text: previewVoiceReply(params.get("voice"), "hey, what are you working on right now?", 0),
          providerLabel: "Anthropic",
          model: "claude-sonnet-5-5",
          modelLine: "Anthropic · claude-sonnet-5-5 · Platform key · " + voiceFooter(params.get("voice") == null || params.get("voice") === "" ? 50 : params.get("voice"), "en"),
          versionLabel: "Version 2",
          delayLine: "Delay skipped."
        }
      ]
    } : {
      workspaceId: selected,
      scenario: "follower",
      leadState: "discovering",
      messages: [
        { role: "user", text: "How does the offer work?" },
        { role: "assistant", text: "I can walk you through it. What are you working on right now?", preview: true, versionLabel: "Version 2", delayLine: "Delay skipped." }
      ]
    },
    promptDraft: params.get("draft") === "1" ? {
      body: "You are the setter for this business. Short lines, lowercase, one question at a time.\nDo not guarantee income or results.\nDo not invent results, clients, or numbers.\nStop when the person asks you to stop.\nShare the booking link only after the lead agrees to a call.\nLead: hey\nSetter: hey, what are you working on right now?",
      base: "You are the setter for this business. Ask one question at a time. Do not promise a growth number.\nWhen they ask about the system, send {{voice:opener_coaching}} and share {{booking_link}}."
    } : null,
    previewSimulations: [
      {
        id: "sim-saved",
        title: "Asked about the offer",
        leadState: "qualifying",
        messages: [
          { role: "user", text: "Do you work with coaches?" },
          { role: "assistant", text: "Yes. What kind of clients do you want more of?", preview: true, versionLabel: "Version 2" }
        ],
        updatedAt: "2026-10-26T08:00:00Z",
        versionLabel: "Version 2"
      }
    ],
    brief: { fields: { sell: "A coaching offer for founders who want a steadier calendar.", who: "Founders with an Instagram audience.", offer: "A done-with-you acquisition system.", pains: "Inconsistent calls.", guarantee: "You can pause the workspace any time." } },
    sopWorkflow: "Offer: a coaching system for founders. Qualify budget, then book a call. Tone: short and direct.",
    winningConversations: [
      { id: "w1", title: "March close", outcome: "closed", notes: "They asked first", raw_text: "Me: hey\nThem: let's book", created_at: "2026-10-20T09:00:00Z" }
    ],
    agentCards: [{ role: "qualification", name: "Setter", instructions: "Ask one question at a time.", delegations: [{ to: "appointment_booking", when: "they agree to a call" }] }],
    user: { id: "preview-user", email: "owner@example.com", user_metadata: { full_name: "Preview owner" } },
    accountProfile: { full_name: "Preview owner", email: "owner@example.com" },
    commentVoiceCap: 30,
    commentVoiceRules: [{ id: "rule-1", keywords: ["SYSTEM", "SYSTEMS", "SISTEM"], intent: "Someone asking how the system works", message: "Thanks for the comment.", clip_id: "v1" }],
    commentSettings: { auto_reply: true, dm_without_keyword: false, public_replies: ["On it.", "Sending that over."] },
    commentCtas: [
      { id: "cta-1", keyword: "INFO", match_mode: "equals", dm_text: "Send the guide in their words.", button_label: "Open guide", button_url: "https://roleflow.io", agent_role: "", scope: "any", publication_ref: "", reply_kind: "text", voice_path: "", public_replies: [] }
    ],
    storyCtas: [],
    commentVoiceLog: [{ id: "log-1", matched: false, queued: false, reason: "no_match", comment_text: "Nice post", commenter_username: "ada", created_at: "2026-10-26T09:00:00Z" }],
    followupPolicy: null,
    ...previewFollowups(params),
    workers: [{ id: "w1", label: "Outreach worker", key_prefix: "rfw_preview", enabled: true, status: "offline", last_heartbeat_at: null, pause_reason: null }],
    dnc: [{ handle: "donotcontact", reason: "asked to stop" }],
    prompts: [],
    members: [],
    isAdmin: params.get("admin") === "1",
    openThread: "th1",
    promptRole: "qualification",
    ...(params.get("inbox") === "1" ? inboxPreview() : {}),
    ...(params.get("empty") === "1" ? {
      targets: [],
      contacts: [],
      bookings: [],
      origins: [],
      valueAssets: [],
      brief: null,
      messageCount: 0,
      threads: [],
      messages: [],
      deals: [],
      outreach: [],
      recentMessages: [],
      stageEvents: [],
      leadNotes: []
    } : {}),
    ...previewOnboarding(params),
    ...(params.get("fail") === "1" ? {
      sectionErrors: {
        performance: true,
        chats: true,
        opportunities: true,
        calendar: true,
        sops: true,
        content: true
      }
    } : {})
  };
}

function previewFollowups(params) {
  if (params.get("followups") === "empty") {
    return { followupSteps: [], manualSteps: [], welcomeSteps: [], followupSends: [], previewNow: "2026-10-24T10:00:00Z" };
  }
  return {
    previewNow: "2026-10-24T10:00:00Z",
    valueAssets: [
      { id: "asset-case", kind: "link", title: "Client case study", url: "https://roleflow.io", label: "Case study", placement: "after", agent_roles: [] }
    ],
    followupSteps: [
      { id: "fs-3", hours: 3, mode: "ai", body: "Ask one light question about what they are working on.", crm_state: null, asset_id: null, voice_note_id: null, state_prompts: {}, enabled: true },
      { id: "fs-10", hours: 10, mode: "ai", body: "", crm_state: null, asset_id: "asset-case", voice_note_id: "v-open", state_prompts: { discovering: "Share the case study and ask if it fits.", qualifying: "Ask about budget in one line.", proposal: "Offer two call times." }, enabled: true },
      { id: "fs-22", hours: 22, mode: "text", body: "Still here if you want to pick this up.\nNo rush.", crm_state: null, asset_id: null, voice_note_id: null, state_prompts: {}, enabled: false }
    ],
    manualSteps: [
      { id: "ms-1", wait_half_days: 2, mode: "text", body: "Hey, circling back on this. Is it still on your list?", asset_id: null },
      { id: "ms-2", wait_half_days: 5, mode: "ai", body: "Mention one result from the case study, no pitch.", asset_id: "asset-case" }
    ],
    welcomeSteps: [
      { id: "ws-1", position: 1, delay_hours: 2, mode: "text", body: "Quick one: did my last message come through?" }
    ],
    reminders: [
      { id: "rem-a", contact_id: "c-ada", title: "Resume with Ada after her launch", due_at: "2026-10-24T15:00:00Z", status: "open", kind: "resume", source: "ai", created_at: "2026-10-22T09:00:00Z" },
      { id: "rem-b", contact_id: "c-sam", title: "Send Sam the pricing page", due_at: "2026-10-23T09:00:00Z", status: "open", kind: "task", source: "manual", created_at: "2026-10-20T09:00:00Z" },
      { id: "rem-c", contact_id: null, title: "Review the 22h step copy", due_at: "2026-10-27T09:00:00Z", status: "open", kind: "task", source: "manual", created_at: "2026-10-23T09:00:00Z" }
    ],
    followupSends: [
      { id: "fsd-1", track: "auto", step_id: "fs-3", status: "sent", replied: true, created_at: "2026-10-22T12:00:00Z" },
      { id: "fsd-2", track: "auto", step_id: "fs-10", status: "sent", replied: false, created_at: "2026-10-22T19:00:00Z" },
      { id: "fsd-3", track: "auto", step_id: "fs-3", status: "sent", replied: true, created_at: "2026-10-23T08:00:00Z" },
      { id: "fsd-4", track: "welcome", step_id: "ws-1", status: "sent", replied: false, created_at: "2026-10-23T09:00:00Z" }
    ]
  };
}

function inboxPreview() {
  return {
    messageCount: 4,
    contacts: [
      { id: "c-unread", name: "Ada North", ig_handle: "adanorth", crm_state: "qualifying", ai_enabled: true, tags: ["hot"], unread_count: 2, message_count: 4, last_message_at: "2026-10-22T18:00:00Z" },
      { id: "c-paused", name: "Sam Quiet", ig_handle: "samquiet", crm_state: "open", ai_enabled: false, tags: [], unread_count: 0, message_count: 1, last_message_at: "2026-10-21T12:00:00Z" }
    ],
    conversations: [
      { id: "cv-unread", contact_id: "c-unread", external_id: "thread-ada" },
      { id: "cv-paused", contact_id: "c-paused", external_id: "thread-sam" }
    ],
    engineMessages: [
      { id: "m-ada", conversation_id: "cv-unread", role: "user", sender: "adanorth", body: "What does the program include?", sent_at: "2026-10-22T18:00:00Z", created_at: "2026-10-22T18:00:00Z" }
    ],
    reminders: [
      { id: "rem-1", contact_id: "c-unread", title: "Send the calendar link", due_at: "2026-10-23T15:00:00Z", status: "open", kind: "task", source: "manual" }
    ],
    flow: { chat: "contact:c-unread", chatQuery: "", chatState: "all", chatTag: "", chatAi: "all", chatUnread: "all", reminderFilter: "open", ctaPreview: "" }
  };
}
