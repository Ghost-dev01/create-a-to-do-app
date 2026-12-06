import {
  THEME_STORAGE_KEY,
  createTodoStore,
  getDueDateState,
} from './store.js';

const storage = typeof window !== 'undefined' ? window.localStorage : null;
const store = createTodoStore(storage);

const state = {
  status: 'all',
  priority: 'all',
  category: 'all',
  search: '',
  sort: 'manual',
  editingId: null,
  draggedId: null,
};

let lastDeleted = null;
let toastTimer = null;

const el = {
  form: document.getElementById('task-form'),
  titleInput: document.getElementById('task-title'),
  priorityInput: document.getElementById('task-priority'),
  dueInput: document.getElementById('task-due'),
  categoryInput: document.getElementById('task-category'),
  notesInput: document.getElementById('task-notes'),
  formError: document.getElementById('form-error'),
  taskList: document.getElementById('task-list'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyCopy: document.getElementById('empty-copy'),
  statsSummary: document.getElementById('stats-summary'),
  statsPercent: document.getElementById('stats-percent'),
  progressFill: document.getElementById('progress-fill'),
  progressBarWrap: document.getElementById('progress-bar-wrap'),
  tabs: document.querySelectorAll('.tab[data-status]'),
  searchInput: document.getElementById('search-input'),
  filterPriority: document.getElementById('filter-priority'),
  filterCategory: document.getElementById('filter-category'),
  sortSelect: document.getElementById('sort-select'),
  toggleAllBtn: document.getElementById('toggle-all-btn'),
  clearCompletedBtn: document.getElementById('clear-completed-btn'),
  dragHint: document.getElementById('drag-hint'),
  themeToggle: document.getElementById('theme-toggle'),
  themeIcon: document.getElementById('theme-icon'),
  exportBtn: document.getElementById('export-btn'),
  importInput: document.getElementById('import-input'),
  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toast-message'),
  toastUndo: document.getElementById('toast-undo'),
};

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  el.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  el.themeToggle.setAttribute(
    'aria-label',
    theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );
  if (storage) {
    try {
      storage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures.
    }
  }
}

function initTheme() {
  let saved = null;
  if (storage) {
    try {
      saved = storage.getItem(THEME_STORAGE_KEY);
    } catch {
      saved = null;
    }
  }
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  applyTheme(saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light');
}

function showToast(message, { undoable = false } = {}) {
  clearTimeout(toastTimer);
  el.toastMessage.textContent = message;
  el.toastUndo.hidden = !undoable;
  el.toast.hidden = false;

  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
    lastDeleted = null;
  }, 5000);
}

function formatDateLabel(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function syncCategoryFilterOptions() {
  const categories = store.getCategories();
  const previous = state.category;
  el.filterCategory.innerHTML = '';

  const allOption = document.createElement('option');
  allOption.value = 'all';
  allOption.textContent = 'All categories';
  el.filterCategory.appendChild(allOption);

  for (const category of categories) {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    el.filterCategory.appendChild(option);
  }

  if (previous !== 'all' && !categories.includes(previous)) {
    state.category = 'all';
  }
  el.filterCategory.value = state.category;
}

function createEditView(task) {
  const form = document.createElement('form');
  form.className = 'edit-form';

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.value = task.title;
  titleInput.maxLength = 200;
  titleInput.required = true;
  titleInput.setAttribute('aria-label', 'Edit task title');

  const notesInput = document.createElement('input');
  notesInput.type = 'text';
  notesInput.value = task.notes;
  notesInput.maxLength = 500;
  notesInput.placeholder = 'Optional notes...';
  notesInput.setAttribute('aria-label', 'Edit task notes');

  const grid = document.createElement('div');
  grid.className = 'edit-grid';

  const prioritySelect = document.createElement('select');
  prioritySelect.setAttribute('aria-label', 'Edit task priority');
  for (const level of ['low', 'medium', 'high']) {
    const opt = document.createElement('option');
    opt.value = level;
    opt.textContent = `${capitalize(level)} priority`;
    if (task.priority === level) opt.selected = true;
    prioritySelect.appendChild(opt);
  }

  const dueInput = document.createElement('input');
  dueInput.type = 'date';
  dueInput.value = task.dueDate;
  dueInput.setAttribute('aria-label', 'Edit task due date');

  const categoryInput = document.createElement('input');
  categoryInput.type = 'text';
  categoryInput.value = task.category;
  categoryInput.maxLength = 32;
  categoryInput.placeholder = 'Category';
  categoryInput.setAttribute('aria-label', 'Edit task category');

  grid.append(prioritySelect, dueInput, categoryInput);

  const actions = document.createElement('div');
  actions.className = 'edit-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-ghost btn-sm';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => {
    state.editingId = null;
    render();
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'btn btn-primary btn-sm';
  saveBtn.textContent = 'Save';

  actions.append(cancelBtn, saveBtn);
  form.append(titleInput, notesInput, grid, actions);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const trimmed = titleInput.value.trim();
    if (!trimmed) {
      titleInput.focus();
      return;
    }
    store.updateTask(task.id, {
      title: trimmed,
      notes: notesInput.value,
      priority: prioritySelect.value,
      dueDate: dueInput.value,
      category: categoryInput.value,
    });
    state.editingId = null;
    render();
  });

  queueMicrotask(() => titleInput.focus());
  return form;
}

function createTaskItem(task) {
  const li = document.createElement('li');
  li.className = `task-item${task.completed ? ' completed' : ''}`;
  li.dataset.id = task.id;

  const canDrag =
    state.sort === 'manual' &&
    state.status === 'all' &&
    state.priority === 'all' &&
    state.category === 'all' &&
    !state.search.trim() &&
    state.editingId !== task.id;

  li.draggable = canDrag;

  if (state.editingId === task.id) {
    li.appendChild(createEditView(task));
    return li;
  }

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'task-checkbox';
  checkbox.checked = task.completed;
  checkbox.setAttribute('aria-label', `Mark "${task.title}" as ${task.completed ? 'active' : 'completed'}`);
  checkbox.addEventListener('change', () => {
    store.toggleTask(task.id);
    render();
  });

  const body = document.createElement('div');
  body.className = 'task-body';

  const titleRow = document.createElement('div');
  titleRow.className = 'task-title-row';

  const titleEl = document.createElement('span');
  titleEl.className = 'task-title';
  titleEl.textContent = task.title;
  titleEl.title = 'Double-click to edit';
  titleEl.addEventListener('dblclick', () => {
    state.editingId = task.id;
    render();
  });

  titleRow.appendChild(titleEl);
  body.appendChild(titleRow);

  if (task.notes) {
    const notesEl = document.createElement('p');
    notesEl.className = 'task-notes';
    notesEl.textContent = task.notes;
    body.appendChild(notesEl);
  }

  const badges = document.createElement('div');
  badges.className = 'task-badges';

  const priorityBadge = document.createElement('span');
  priorityBadge.className = `badge badge-priority-${task.priority}`;
  priorityBadge.textContent = `${capitalize(task.priority)} priority`;
  badges.appendChild(priorityBadge);

  if (task.category) {
    const catBadge = document.createElement('span');
    catBadge.className = 'badge badge-category';
    catBadge.textContent = task.category;
    badges.appendChild(catBadge);
  }

  if (task.dueDate) {
    const dueState = getDueDateState(task.dueDate, task.completed);
    const dueBadge = document.createElement('span');
    dueBadge.className = `badge badge-due${
      dueState === 'overdue'
        ? ' badge-due-overdue'
        : dueState === 'today'
          ? ' badge-due-today'
          : ''
    }`;
    const prefix =
      dueState === 'overdue' ? 'Overdue · ' : dueState === 'today' ? 'Due today · ' : 'Due ';
    dueBadge.textContent = `${prefix}${formatDateLabel(task.dueDate)}`;
    badges.appendChild(dueBadge);
  }

  body.appendChild(badges);

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'icon-btn';
  editBtn.textContent = 'Edit';
  editBtn.setAttribute('aria-label', `Edit "${task.title}"`);
  editBtn.addEventListener('click', () => {
    state.editingId = task.id;
    render();
  });

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'icon-btn delete';
  deleteBtn.textContent = 'Delete';
  deleteBtn.setAttribute('aria-label', `Delete "${task.title}"`);
  deleteBtn.addEventListener('click', () => {
    const deleted = store.deleteTask(task.id);
    if (deleted) {
      lastDeleted = deleted;
      render();
      showToast(`Deleted "${deleted.task.title}"`, { undoable: true });
    }
  });

  actions.append(editBtn, deleteBtn);

  if (canDrag) {
    li.addEventListener('dragstart', () => {
      state.draggedId = task.id;
      li.classList.add('dragging');
    });
    li.addEventListener('dragend', () => {
      state.draggedId = null;
      li.classList.remove('dragging');
      document.querySelectorAll('.task-item.drag-over').forEach((node) => {
        node.classList.remove('drag-over');
      });
    });
    li.addEventListener('dragover', (event) => {
      event.preventDefault();
      if (state.draggedId && state.draggedId !== task.id) {
        li.classList.add('drag-over');
      }
    });
    li.addEventListener('dragleave', () => {
      li.classList.remove('drag-over');
    });
    li.addEventListener('drop', (event) => {
      event.preventDefault();
      li.classList.remove('drag-over');
      if (state.draggedId && state.draggedId !== task.id) {
        store.reorderTask(state.draggedId, task.id);
        render();
      }
    });
  }

  li.append(checkbox, body, actions);
  return li;
}

function render() {
  syncCategoryFilterOptions();

  const stats = store.getStats();
  el.statsSummary.textContent = `${stats.active} active · ${stats.completed} completed`;
  el.statsPercent.textContent = `${stats.completionRate}%`;
  el.progressFill.style.width = `${stats.completionRate}%`;
  el.progressBarWrap.setAttribute('aria-valuenow', String(stats.completionRate));

  const visibleTasks = store.queryTasks({
    status: state.status,
    priority: state.priority,
    category: state.category,
    search: state.search,
    sort: state.sort,
  });

  el.taskList.innerHTML = '';
  for (const task of visibleTasks) {
    el.taskList.appendChild(createTaskItem(task));
  }

  const hasAnyTasks = stats.total > 0;
  el.emptyState.hidden = visibleTasks.length > 0;
  if (visibleTasks.length === 0) {
    if (!hasAnyTasks) {
      el.emptyTitle.textContent = 'No tasks yet';
      el.emptyCopy.textContent = 'Add your first task above to get started.';
    } else {
      el.emptyTitle.textContent = 'No matching tasks';
      el.emptyCopy.textContent = 'Try adjusting your filters or search query.';
    }
  }

  const allCompleted = stats.total > 0 && stats.active === 0;
  el.toggleAllBtn.textContent = allCompleted ? 'Mark all active' : 'Mark all complete';
  el.toggleAllBtn.disabled = stats.total === 0;
  el.clearCompletedBtn.disabled = stats.completed === 0;

  const isCustomUnfiltered =
    state.sort === 'manual' &&
    state.status === 'all' &&
    state.priority === 'all' &&
    state.category === 'all' &&
    !state.search.trim();
  el.dragHint.hidden = !isCustomUnfiltered || visibleTasks.length < 2;
}

el.form.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = el.titleInput.value.trim();
  if (!title) {
    el.formError.textContent = 'Please enter a task title.';
    el.formError.hidden = false;
    el.titleInput.focus();
    return;
  }

  el.formError.hidden = true;
  store.addTask({
    title,
    notes: el.notesInput.value,
    priority: el.priorityInput.value,
    dueDate: el.dueInput.value,
    category: el.categoryInput.value,
  });

  el.titleInput.value = '';
  el.notesInput.value = '';
  el.dueInput.value = '';
  el.categoryInput.value = '';
  el.priorityInput.value = 'medium';
  el.titleInput.focus();
  render();
});

el.titleInput.addEventListener('input', () => {
  if (!el.formError.hidden && el.titleInput.value.trim()) {
    el.formError.hidden = true;
  }
});

el.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    state.status = tab.dataset.status;
    el.tabs.forEach((t) => {
      const isSelected = t === tab;
      t.classList.toggle('active', isSelected);
      t.setAttribute('aria-selected', String(isSelected));
    });
    render();
  });
});

el.searchInput.addEventListener('input', () => {
  state.search = el.searchInput.value;
  render();
});

el.filterPriority.addEventListener('change', () => {
  state.priority = el.filterPriority.value;
  render();
});

el.filterCategory.addEventListener('change', () => {
  state.category = el.filterCategory.value;
  render();
});

el.sortSelect.addEventListener('change', () => {
  state.sort = el.sortSelect.value;
  render();
});

el.toggleAllBtn.addEventListener('click', () => {
  const stats = store.getStats();
  const markComplete = stats.active > 0;
  store.toggleAll(markComplete);
  render();
});

el.clearCompletedBtn.addEventListener('click', () => {
  const removed = store.clearCompleted();
  if (removed.length > 0) {
    render();
    showToast(`Cleared ${removed.length} completed task${removed.length === 1 ? '' : 's'}`);
  }
});

el.toastUndo.addEventListener('click', () => {
  if (!lastDeleted) return;
  store.restoreTask(lastDeleted.task, lastDeleted.index);
  lastDeleted = null;
  el.toast.hidden = true;
  clearTimeout(toastTimer);
  render();
});

el.themeToggle.addEventListener('click', () => {
  const current = document.documentElement.dataset.theme;
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

el.exportBtn.addEventListener('click', () => {
  const json = store.exportJson();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `tasks-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast('Exported tasks to JSON');
});

el.importInput.addEventListener('change', async () => {
  const file = el.importInput.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const count = store.importJson(text, { merge: true });
    render();
    showToast(`Imported ${count} task${count === 1 ? '' : 's'}`);
  } catch (error) {
    showToast(error.message || 'Could not import JSON file');
  } finally {
    el.importInput.value = '';
  }
});

document.addEventListener('keydown', (event) => {
  const target = event.target;
  const isTyping =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement;

  if (event.key === 'Escape' && state.editingId) {
    state.editingId = null;
    render();
    return;
  }

  if (isTyping) return;

  if (event.key === '/') {
    event.preventDefault();
    el.searchInput.focus();
  } else if (event.key.toLowerCase() === 'n') {
    event.preventDefault();
    el.titleInput.focus();
  }
});

initTheme();
render();
