const connDot = document.getElementById("connDot");
const authCard = document.getElementById("authCard");
const agentPanel = document.getElementById("agentPanel");
const backendUrlInput = document.getElementById("backendUrlInput");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");
const loginBtn = document.getElementById("loginBtn");
const authMsg = document.getElementById("authMsg");
const alwaysOnCheck = document.getElementById("alwaysOnCheck");
const isolatedTabCheck = document.getElementById("isolatedTabCheck");
const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const statusMsg = document.getElementById("statusMsg");
const hitlList = document.getElementById("hitlList");
const taskQueueList = document.getElementById("taskQueueList");
const stopAllBtn = document.getElementById("stopAllBtn");
const micToggleBtn = document.getElementById("micToggleBtn");
const openDashboardBtn = document.getElementById("openDashboardBtn");
const openOptionsBtn = document.getElementById("openOptionsBtn");

let backendUrl = "http://localhost:4000";
let token = "";
let socket = null;
let pendingApprovals = [];

async function api(path, options = {}) {
  const res = await fetch(`${backendUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

function connectExtensionSocket() {
  if (socket) socket.disconnect();
  socket = io(backendUrl, { auth: { token, clientType: "extension" } });

  socket.on("connect", () => {
    connDot.classList.add("online");
    statusMsg.textContent = "Connected to VoiceAgent backend";
  });

  socket.on("disconnect", () => {
    connDot.classList.remove("online");
    statusMsg.textContent = "Disconnected from backend";
  });

  // Backend requests DOM snapshot of a specific tabId.
  socket.on("extension:snapshot", async (payload, ack) => {
    const snapshot = await chrome.runtime.sendMessage({
      target: "background",
      action: "agent_snapshot",
      tabId: payload?.tabId
    });
    ack?.(snapshot);
  });

  // Backend dispatches an isolated LLM action to execute on a specific tabId.
  socket.on("extension:execute", async (instruction, ack) => {
    const result = await chrome.runtime.sendMessage({
      target: "background",
      action: "agent_execute",
      instruction
    });
    ack?.(result);
  });

  socket.on("hitl:sync", (items) => {
    pendingApprovals = Array.isArray(items) ? items : [];
    renderApprovals();
  });

  socket.on("hitl:pending", (item) => {
    pendingApprovals = [item, ...pendingApprovals.filter((p) => p.approvalId !== item.approvalId)];
    renderApprovals();
  });

  socket.on("hitl:resolved", (item) => {
    pendingApprovals = pendingApprovals.filter((p) => p.approvalId !== item.approvalId);
    renderApprovals();
  });

  socket.on("tasks:updated", (tasks) => {
    renderTasks(tasks || []);
  });
}

function renderApprovals() {
  hitlList.innerHTML = "";
  if (pendingApprovals.length === 0) {
    hitlList.innerHTML = '<p class="muted">No pending approvals.</p>';
    return;
  }

  for (const item of pendingApprovals) {
    const box = document.createElement("div");
    box.className = "item-box";
    box.innerHTML = `
      <div class="row-between"><strong>${item.actionName}</strong><span class="muted">${item.risk.toUpperCase()}</span></div>
      <div>${item.summary}</div>
      <div class="row-between">
        <button class="btn-primary" data-approve>Approve</button>
        <button class="btn-danger-sm" data-reject>Reject</button>
      </div>
    `;
    box.querySelector("[data-approve]").onclick = () => resolveApproval(item.approvalId, true);
    box.querySelector("[data-reject]").onclick = () => resolveApproval(item.approvalId, false);
    hitlList.appendChild(box);
  }
}

async function resolveApproval(approvalId, approved) {
  await api(`/tasks/approvals/${approvalId}`, {
    method: "POST",
    body: JSON.stringify({ approved })
  });
}

function renderTasks(tasks) {
  taskQueueList.innerHTML = "";
  if (tasks.length === 0) {
    taskQueueList.innerHTML = '<p class="muted">No tasks queued.</p>';
    return;
  }

  for (const task of tasks) {
    const box = document.createElement("div");
    box.className = "item-box";
    const canCancel = ["queued", "running", "awaiting_approval"].includes(task.status);
    box.innerHTML = `
      <div class="row-between"><strong>#${task.taskNumber} ${task.prompt}</strong><span class="muted">${task.status}</span></div>
      <div class="muted">${task.lastStep || ""}</div>
      ${canCancel ? '<button class="btn-danger-sm" style="align-self:flex-start;">Cancel</button>' : ""}
    `;
    const btn = box.querySelector("button");
    if (btn) {
      btn.onclick = () => api(`/tasks/${task.taskId}/cancel`, { method: "POST" });
    }
    taskQueueList.appendChild(box);
  }
}

async function submitPrompt(rawPrompt) {
  const prompt = rawPrompt.trim();
  if (!prompt) return;

  // Voice Interrupt fast path ("cancel task 2" / "stop all")
  if (/^stop all$/i.test(prompt)) {
    await api("/tasks/cancel-all", { method: "POST" });
    statusMsg.textContent = "Stopped all active tasks";
    return;
  }
  const cancelMatch = prompt.match(/^cancel task\s+(\d+)$/i);
  if (cancelMatch) {
    await api(`/tasks/${cancelMatch[1]}/cancel`, { method: "POST" });
    statusMsg.textContent = `Cancelled task #${cancelMatch[1]}`;
    return;
  }

  let tabId;
  if (isolatedTabCheck.checked) {
    const alloc = await chrome.runtime.sendMessage({ target: "background", action: "allocate_task_tab" });
    tabId = alloc?.tabId;
  }
  await api("/tasks", { method: "POST", body: JSON.stringify({ prompt, tabId }) });
  statusMsg.textContent = `Queued: "${prompt}"`;
}

loginBtn.onclick = async () => {
  authMsg.textContent = "";
  backendUrl = backendUrlInput.value.trim().replace(/\/$/, "");
  try {
    const res = await api("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: loginEmail.value.trim(),
        password: loginPassword.value
      })
    });
    token = res.accessToken;
    await chrome.storage.local.set({ agentBackendUrl: backendUrl, agentToken: token });
    await showAgentPanel();
  } catch (err) {
    authMsg.textContent = err.message;
  }
};

async function showAgentPanel() {
  authCard.classList.add("hidden");
  agentPanel.classList.remove("hidden");
  connectExtensionSocket();
  const [tasks, approvals] = await Promise.all([
    api("/tasks"),
    api("/tasks/approvals/pending")
  ]);
  renderTasks(tasks);
  pendingApprovals = approvals;
  renderApprovals();
}

taskForm.onsubmit = async (e) => {
  e.preventDefault();
  const val = taskInput.value;
  taskInput.value = "";
  await submitPrompt(val);
};

stopAllBtn.onclick = () => api("/tasks/cancel-all", { method: "POST" });

alwaysOnCheck.onchange = async () => {
  await api("/auth/preferences", {
    method: "PATCH",
    body: JSON.stringify({ alwaysListenEnabled: alwaysOnCheck.checked })
  });
};

micToggleBtn.onclick = async () => {
  const status = await chrome.runtime.sendMessage({ target: "background", action: "get_listener_status" });
  if (status?.listening) {
    await chrome.runtime.sendMessage({ target: "background", action: "stop_listener" });
    micToggleBtn.textContent = "Start Background Mic";
  } else {
    await chrome.runtime.sendMessage({ target: "background", action: "start_listener" });
    micToggleBtn.textContent = "Stop Background Mic";
  }
};

openDashboardBtn.onclick = () => chrome.tabs.create({ url: "http://localhost:3000" });
openOptionsBtn.onclick = () => chrome.runtime.openOptionsPage();

(async function init() {
  const saved = await chrome.storage.local.get(["agentBackendUrl", "agentToken"]);
  if (saved.agentBackendUrl) {
    backendUrl = saved.agentBackendUrl;
    backendUrlInput.value = backendUrl;
  }
  if (saved.agentToken) {
    token = saved.agentToken;
    try {
      const user = await api("/auth/me");
      alwaysOnCheck.checked = Boolean(user.alwaysListenEnabled);
      await showAgentPanel();
    } catch {
      authCard.classList.remove("hidden");
    }
  }
})();
