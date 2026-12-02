(() => {
  "use strict";

  const API_BASE = "/api";
  const subjectPalette = ["#8b6be2", "#e79a54", "#49a98a", "#e27380", "#5296c9", "#c477ac", "#8b9b4e", "#d27b54"];
  const state = { tasks: [], subjects: [], stats: null };
  let activeView = "all";
  let activeFilter = "all";
  let activePriority = "all";
  let activeSubject = "";
  let editingTaskId = null;
  let pendingDeleteTaskId = null;
  let toastTimer;

  const elements = {
    subjectList: document.getElementById("subjectList"),
    taskList: document.getElementById("taskList"),
    modal: document.getElementById("taskModal"),
    form: document.getElementById("taskForm"),
    subjectInput: document.getElementById("taskSubjectInput"),
    titleInput: document.getElementById("taskTitleInput"),
    dateInput: document.getElementById("taskDateInput"),
    priorityInput: document.getElementById("taskPriorityInput"),
    notesInput: document.getElementById("taskNotesInput"),
    subjectModal: document.getElementById("subjectModal"),
    subjectForm: document.getElementById("subjectForm"),
    subjectNameInput: document.getElementById("subjectNameInput"),
    confirmModal: document.getElementById("confirmModal"),
    confirmModalMessage: document.getElementById("confirmModalMessage"),
    confirmDeleteButton: document.getElementById("confirmDeleteButton"),
    searchInput: document.getElementById("searchInput"),
    clearSearchButton: document.getElementById("clearSearchButton"),
    priorityFilterSelect: document.getElementById("priorityFilterSelect"),
    sortSelect: document.getElementById("sortSelect"),
    toast: document.getElementById("toast")
  };

  function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function dateKey(value) {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function subjectId(subject) {
    return typeof subject === "string" ? subject : subject?._id || "";
  }

  function subjectName(subject) {
    if (typeof subject === "string") {
      return state.subjects.find(item => item._id === subject)?.name || "Unknown subject";
    }
    return subject?.name || "Unknown subject";
  }

  function colorForSubject(subject) {
    const id = subjectId(subject);
    const index = Math.max(0, state.subjects.findIndex(item => item._id === id));
    return subjectPalette[index % subjectPalette.length];
  }

  async function apiRequest(path, options = {}) {
    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method: options.method || "GET",
        headers: options.body ? { "Content-Type": "application/json" } : {},
        body: options.body ? JSON.stringify(options.body) : undefined
      });
    } catch (error) {
      throw new Error("Unable to reach StudyFlow. Check that the backend server is running.");
    }

    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await response.json() : null;
    if (!response.ok) {
      throw new Error(payload?.error || `The server returned HTTP ${response.status}.`);
    }
    return payload;
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { elements.toast.hidden = true; }, 3200);
  }

  async function refreshDashboard() {
    const [tasks, subjects, stats] = await Promise.all([
      apiRequest("/tasks"),
      apiRequest("/subjects"),
      apiRequest(`/dashboard/stats?date=${toDateKey(new Date())}`)
    ]);
    state.tasks = tasks;
    state.subjects = subjects;
    state.stats = stats;
    render();
  }

  function renderSubjects() {
    elements.subjectList.innerHTML = state.subjects.map(subject => `
      <button class="subject-item${activeSubject === subject._id ? " active" : ""}" type="button" data-subject="${escapeHtml(subject._id)}">
        <span class="subject-dot" style="background:${colorForSubject(subject._id)}"></span><span>${escapeHtml(subject.name)}</span>
      </button>`).join("");

    const currentSubject = elements.subjectInput.value;
    elements.subjectInput.innerHTML = state.subjects.map(subject =>
      `<option value="${escapeHtml(subject._id)}">${escapeHtml(subject.name)}</option>`).join("");
    if (state.subjects.some(subject => subject._id === currentSubject)) {
      elements.subjectInput.value = currentSubject;
    }
    elements.subjectInput.disabled = state.subjects.length === 0;
  }

  function renderStats() {
    const stats = state.stats || {
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      overdueTasks: 0,
      dueTodayTasks: 0,
      completionPercentage: 0
    };
    const pct = Math.min(100, Math.max(0, stats.completionPercentage || 0));

    document.getElementById("allCount").textContent = stats.totalTasks;
    document.getElementById("todayCount").textContent = stats.dueTodayTasks;

    document.getElementById("totalValue").textContent = stats.totalTasks;
    document.getElementById("pendingValue").textContent = stats.pendingTasks;
    document.getElementById("completedValue").textContent = stats.completedTasks;
    document.getElementById("dueTodayValue").textContent = stats.dueTodayTasks;

    const overdueTag = document.getElementById("overdueTag");
    if (stats.overdueTasks > 0) {
      overdueTag.textContent = `${stats.overdueTasks} overdue`;
      overdueTag.classList.add("has-overdue");
    } else {
      overdueTag.textContent = "Active";
      overdueTag.classList.remove("has-overdue");
    }

    document.getElementById("progressPercent").textContent = `${pct}%`;
    document.getElementById("progressBadge").textContent = `${pct}% done`;
    document.getElementById("progressRing").style.setProperty("--progress", `${pct}%`);
    document.getElementById("progressSummary").textContent = stats.totalTasks
      ? `${stats.completedTasks} of ${stats.totalTasks} tasks done`
      : "Ready when you are";
    document.getElementById("progressDetail").textContent = stats.totalTasks
      ? `${stats.pendingTasks} pending · ${stats.overdueTasks} overdue`
      : "Add a task to start your study plan";

    const progressBar = document.getElementById("progressBar");
    progressBar.setAttribute("aria-valuenow", String(pct));
    document.getElementById("progressBarFill").style.width = `${pct}%`;
    document.getElementById("progressBarLabel").textContent = `${stats.completedTasks} of ${stats.totalTasks} tasks completed`;
    document.getElementById("progressBarPercent").textContent = `${pct}%`;
  }

  function matchesView(task) {
    const dueDate = dateKey(task.dueDate);
    const isComplete = task.status === "completed";
    const today = toDateKey(new Date());
    if (activeView === "today") return !isComplete && dueDate === today;
    if (activeView === "upcoming") return !isComplete && dueDate > today;
    if (activeView === "completed") return isComplete;
    return true;
  }

  function baseFilteredTasks() {
    const query = elements.searchInput.value.trim().toLowerCase();
    return state.tasks.filter(task => {
      if (!matchesView(task)) return false;
      if (activeSubject && subjectId(task.subject) !== activeSubject) return false;
      if (activePriority !== "all" && task.priority !== activePriority) return false;
      return !query || `${task.title} ${subjectName(task.subject)} ${task.description || ""}`.toLowerCase().includes(query);
    });
  }

  function filteredTasks() {
    const base = baseFilteredTasks();
    const pendingCount = base.filter(task => task.status !== "completed").length;
    const completedCount = base.length - pendingCount;

    document.getElementById("filterAllCount").textContent = base.length;
    document.getElementById("filterPendingCount").textContent = pendingCount;
    document.getElementById("filterCompletedCount").textContent = completedCount;

    const tasks = base.filter(task => {
      const isComplete = task.status === "completed";
      if (activeFilter === "pending" && isComplete) return false;
      if (activeFilter === "completed" && !isComplete) return false;
      return true;
    });

    const priorityOrder = { high: 0, medium: 1, low: 2 };
    tasks.sort((a, b) => {
      if (elements.sortSelect.value === "priority") {
        return (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1) ||
          dateKey(a.dueDate).localeCompare(dateKey(b.dueDate));
      }
      if (elements.sortSelect.value === "created") {
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      }
      return dateKey(a.dueDate).localeCompare(dateKey(b.dueDate)) ||
        (b.createdAt || "").localeCompare(a.createdAt || "");
    });
    return tasks;
  }

  function formatDate(value) {
    const key = dateKey(value);
    if (!key) return "No due date";
    const date = new Date(`${key}T12:00:00`);
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function dueLabel(value) {
    const key = dateKey(value);
    const today = toDateKey(new Date());
    if (key === today) return "Today";
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (key === toDateKey(tomorrow)) return "Tomorrow";
    return formatDate(key);
  }

  function renderTasks() {
    const tasks = filteredTasks();
    const viewTitles = { all: "My tasks", today: "Today's tasks", upcoming: "Upcoming tasks", completed: "Completed tasks" };
    document.getElementById("tasksTitle").textContent = activeSubject
      ? state.subjects.find(subject => subject._id === activeSubject)?.name || viewTitles.all
      : viewTitles[activeView];
    document.getElementById("taskSummary").textContent =
      `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} ${activeSubject ? "in this subject" : "to keep you on track"}`;

    elements.clearSearchButton.hidden = !elements.searchInput.value;

    if (!tasks.length) {
      const hasFilters = activeSubject || activeView !== "all" || activeFilter !== "all" || activePriority !== "all" || elements.searchInput.value.trim();
      elements.taskList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none"><path d="M8 4.5h8A2.5 2.5 0 0 1 18.5 7v12h-13V7A2.5 2.5 0 0 1 8 4.5Z" stroke="currentColor" stroke-width="1.7"/><path d="M9 9h6m-6 4h6m-6 4h3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></div>
          <h3>${hasFilters ? "No tasks found" : "A fresh start"}</h3>
          <p>${hasFilters ? "Try changing your filters or search query, or add a new task." : "Your study plan starts with one small step."}</p>
          <button class="primary-button" type="button" data-action="add">
            <svg viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            Add a task
          </button>
        </div>`;
      return;
    }

    const today = toDateKey(new Date());
    elements.taskList.innerHTML = tasks.map(task => {
      const completed = task.status === "completed";
      const due = dateKey(task.dueDate);
      const overdue = !completed && due < today;
      const isDueToday = !completed && due === today;
      const dueClass = overdue ? " overdue" : isDueToday ? " due-today" : "";
      const notesHtml = task.description
        ? `<p class="task-notes" title="${escapeHtml(task.description)}">${escapeHtml(task.description)}</p>`
        : "";

      return `
        <article class="task-card priority-${escapeHtml(task.priority)}${completed ? " is-complete" : ""}" data-id="${escapeHtml(task._id)}">
          <button class="check-button${completed ? " checked" : ""}" type="button" data-action="toggle" aria-label="${completed ? "Mark pending" : "Mark completed"}" aria-pressed="${completed}">
            <svg viewBox="0 0 24 24" fill="none"><path d="m5 12 4.2 4.2L19 6.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <div class="task-main">
            <p class="task-title" title="${escapeHtml(task.title)}">${escapeHtml(task.title)}</p>
            ${notesHtml}
            <div class="task-meta">
              <span class="task-subject"><span class="subject-dot" style="background:${colorForSubject(task.subject)}"></span>${escapeHtml(subjectName(task.subject))}</span>
              <span class="meta-separator">•</span>
              <span class="task-due${dueClass}">${overdue ? "Overdue · " : ""}${escapeHtml(dueLabel(task.dueDate))}</span>
            </div>
          </div>
          <span class="priority ${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>
          <div class="task-actions">
            <button class="icon-button" type="button" data-action="edit" aria-label="Edit task" title="Edit task"><svg viewBox="0 0 24 24" fill="none"><path d="m14 5 5 5M4 20l4.3-.9L19 8.4 15.6 5 4.9 15.7 4 20Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            <button class="icon-button" type="button" data-action="delete" aria-label="Delete task" title="Delete task"><svg viewBox="0 0 24 24" fill="none"><path d="M4.5 7h15m-13.5 0 .8 13h10.4L18 7M9 7V4h6v3m-5 4v5m4-5v5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          </div>
        </article>`;
    }).join("");
  }

  function render() {
    renderSubjects();
    renderStats();
    renderTasks();
    document.querySelectorAll(".nav-item").forEach(button =>
      button.classList.toggle("active", button.dataset.view === activeView && !activeSubject));
    document.querySelectorAll(".filter-button").forEach(button =>
      button.classList.toggle("active", button.dataset.filter === activeFilter));
  }

  function openModal(task) {
    if (!state.subjects.length) {
      showToast("Add a subject before creating a task.");
      return;
    }
    editingTaskId = task ? task._id : null;
    renderSubjects();
    document.getElementById("modalTitle").textContent = task ? "Edit study task" : "Add a study task";
    document.getElementById("saveTaskButton").textContent = task ? "Save changes" : "Save task";
    elements.titleInput.value = task ? task.title : "";
    elements.subjectInput.value = task ? subjectId(task.subject) : (activeSubject || state.subjects[0]._id);
    elements.dateInput.value = task ? dateKey(task.dueDate) : toDateKey(new Date());
    elements.priorityInput.value = task ? task.priority : "medium";
    elements.notesInput.value = task ? task.description || "" : "";
    elements.modal.hidden = false;
    window.setTimeout(() => elements.titleInput.focus(), 0);
  }

  function closeModal() {
    elements.modal.hidden = true;
    elements.form.reset();
    editingTaskId = null;
  }

  function openSubjectModal() {
    elements.subjectForm.reset();
    elements.subjectModal.hidden = false;
    window.setTimeout(() => elements.subjectNameInput.focus(), 0);
  }

  function closeSubjectModal() {
    elements.subjectModal.hidden = true;
    elements.subjectForm.reset();
  }

  function openConfirmModal(task) {
    pendingDeleteTaskId = task._id;
    elements.confirmModalMessage.textContent = `Are you sure you want to delete "${task.title}"? This action cannot be undone.`;
    elements.confirmModal.hidden = false;
    window.setTimeout(() => elements.confirmDeleteButton.focus(), 0);
  }

  function closeConfirmModal() {
    elements.confirmModal.hidden = true;
    pendingDeleteTaskId = null;
  }

  async function runAction(action, successMessage) {
    try {
      await action();
      await refreshDashboard();
      if (successMessage) showToast(successMessage);
    } catch (error) {
      showToast(error.message);
    }
  }

  document.getElementById("todayLabel").textContent =
    new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const hour = new Date().getHours();
  document.getElementById("greeting").textContent =
    `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"} ✨`;

  refreshDashboard().catch(error => showToast(error.message));

  document.getElementById("mainNav").addEventListener("click", event => {
    const button = event.target.closest("[data-view]");
    if (!button) return;
    activeView = button.dataset.view;
    activeSubject = "";
    activeFilter = "all";
    render();
  });

  elements.subjectList.addEventListener("click", event => {
    const button = event.target.closest("[data-subject]");
    if (!button) return;
    activeSubject = activeSubject === button.dataset.subject ? "" : button.dataset.subject;
    activeView = "all";
    activeFilter = "all";
    render();
  });

  document.getElementById("filterRow").addEventListener("click", event => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    activeFilter = button.dataset.filter;
    render();
  });

  document.getElementById("addTaskButton").addEventListener("click", () => openModal());
  document.getElementById("addSubjectButton").addEventListener("click", openSubjectModal);

  document.getElementById("closeModalButton").addEventListener("click", closeModal);
  document.getElementById("cancelModalButton").addEventListener("click", closeModal);
  elements.modal.addEventListener("click", event => {
    if (event.target === elements.modal) closeModal();
  });

  document.getElementById("closeSubjectModalButton").addEventListener("click", closeSubjectModal);
  document.getElementById("cancelSubjectModalButton").addEventListener("click", closeSubjectModal);
  elements.subjectModal.addEventListener("click", event => {
    if (event.target === elements.subjectModal) closeSubjectModal();
  });

  document.getElementById("closeConfirmModalButton").addEventListener("click", closeConfirmModal);
  document.getElementById("cancelConfirmButton").addEventListener("click", closeConfirmModal);
  elements.confirmModal.addEventListener("click", event => {
    if (event.target === elements.confirmModal) closeConfirmModal();
  });

  elements.confirmDeleteButton.addEventListener("click", () => {
    if (!pendingDeleteTaskId) return;
    const id = pendingDeleteTaskId;
    closeConfirmModal();
    runAction(
      () => apiRequest(`/tasks/${encodeURIComponent(id)}`, { method: "DELETE" }),
      "Task deleted."
    );
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (!elements.modal.hidden) closeModal();
    else if (!elements.subjectModal.hidden) closeSubjectModal();
    else if (!elements.confirmModal.hidden) closeConfirmModal();
  });

  elements.form.addEventListener("submit", async event => {
    event.preventDefault();
    const title = elements.titleInput.value.trim();
    if (!title) {
      elements.titleInput.focus();
      return;
    }
    const existing = state.tasks.find(task => task._id === editingTaskId);
    const isEditing = Boolean(editingTaskId);
    const body = {
      title,
      description: elements.notesInput.value.trim(),
      subject: elements.subjectInput.value,
      dueDate: elements.dateInput.value,
      priority: elements.priorityInput.value,
      status: existing?.status || "pending"
    };
    const path = editingTaskId ? `/tasks/${encodeURIComponent(editingTaskId)}` : "/tasks";
    const method = editingTaskId ? "PUT" : "POST";
    try {
      await apiRequest(path, { method, body });
      closeModal();
      await refreshDashboard();
      showToast(isEditing ? "Task updated." : "Task added to your plan.");
    } catch (error) {
      showToast(error.message);
    }
  });

  elements.subjectForm.addEventListener("submit", async event => {
    event.preventDefault();
    const name = elements.subjectNameInput.value.trim();
    if (!name) {
      elements.subjectNameInput.focus();
      return;
    }
    try {
      await apiRequest("/subjects", { method: "POST", body: { name } });
      closeSubjectModal();
      await refreshDashboard();
      showToast(`${name} added.`);
    } catch (error) {
      showToast(error.message);
    }
  });

  elements.taskList.addEventListener("click", event => {
    if (event.target.closest('[data-action="add"]')) {
      openModal();
      return;
    }
    const actionButton = event.target.closest("[data-action]");
    const card = event.target.closest(".task-card");
    if (!actionButton || !card) return;
    const task = state.tasks.find(item => item._id === card.dataset.id);
    if (!task) return;

    if (actionButton.dataset.action === "edit") {
      openModal(task);
      return;
    }
    if (actionButton.dataset.action === "delete") {
      openConfirmModal(task);
      return;
    }
    if (actionButton.dataset.action === "toggle") {
      const nextStatus = task.status === "completed" ? "pending" : "completed";
      runAction(
        () => apiRequest(`/tasks/${encodeURIComponent(task._id)}`, {
          method: "PATCH",
          body: { status: nextStatus }
        }),
        nextStatus === "completed" ? "Nice work — task completed!" : "Task moved back to pending."
      );
    }
  });

  elements.searchInput.addEventListener("input", renderTasks);
  elements.clearSearchButton.addEventListener("click", () => {
    elements.searchInput.value = "";
    renderTasks();
    elements.searchInput.focus();
  });
  elements.priorityFilterSelect.addEventListener("change", () => {
    activePriority = elements.priorityFilterSelect.value;
    renderTasks();
  });
  elements.sortSelect.addEventListener("change", renderTasks);
})();
