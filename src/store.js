export const STORAGE_KEY = 'todo_app_tasks_v1';
export const THEME_STORAGE_KEY = 'todo_app_theme_v1';

export const PRIORITIES = ['high', 'medium', 'low'];
export const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
export const FILTER_STATUSES = ['all', 'active', 'completed'];
export const SORT_OPTIONS = ['manual', 'newest', 'oldest', 'dueDate', 'priority'];

function generateId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `task_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizePriority(priority) {
  return PRIORITIES.includes(priority) ? priority : 'medium';
}

function normalizeDueDate(dueDate) {
  if (!dueDate || typeof dueDate !== 'string') return '';
  const trimmed = dueDate.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

function normalizeCategory(category) {
  if (!category || typeof category !== 'string') return '';
  return category.trim().slice(0, 32);
}

function normalizeNotes(notes) {
  if (!notes || typeof notes !== 'string') return '';
  return notes.trim().slice(0, 500);
}

export function normalizeTask(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;

  const now = new Date().toISOString();
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId(),
    title: title.slice(0, 200),
    notes: normalizeNotes(raw.notes),
    completed: Boolean(raw.completed),
    priority: normalizePriority(raw.priority),
    dueDate: normalizeDueDate(raw.dueDate),
    category: normalizeCategory(raw.category),
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now,
  };
}

export function getDueDateState(dueDate, completed = false, todayStr = null) {
  if (!dueDate || completed) return 'none';
  const today = todayStr || new Date().toISOString().slice(0, 10);
  if (dueDate < today) return 'overdue';
  if (dueDate === today) return 'today';
  return 'upcoming';
}

export function createTodoStore(storage = null) {
  let tasks = [];

  function load() {
    if (!storage) return [];
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) {
        tasks = [];
        return getTasks();
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        tasks = [];
        return getTasks();
      }
      tasks = parsed.map(normalizeTask).filter(Boolean);
      return getTasks();
    } catch {
      tasks = [];
      return [];
    }
  }

  function save() {
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // Ignore storage quota or private browsing errors gracefully.
    }
  }

  function getTasks() {
    return tasks.map((task) => ({ ...task }));
  }

  function addTask({ title, notes = '', priority = 'medium', dueDate = '', category = '' }) {
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!cleanTitle) {
      throw new Error('Task title cannot be empty');
    }

    const now = new Date().toISOString();
    const task = {
      id: generateId(),
      title: cleanTitle.slice(0, 200),
      notes: normalizeNotes(notes),
      completed: false,
      priority: normalizePriority(priority),
      dueDate: normalizeDueDate(dueDate),
      category: normalizeCategory(category),
      createdAt: now,
      updatedAt: now,
    };

    tasks = [task, ...tasks];
    save();
    return { ...task };
  }

  function updateTask(id, patch) {
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) return null;

    const current = tasks[index];
    const nextTitle =
      patch.title !== undefined
        ? (typeof patch.title === 'string' ? patch.title.trim() : '')
        : current.title;

    if (!nextTitle) {
      throw new Error('Task title cannot be empty');
    }

    const updated = {
      ...current,
      title: nextTitle.slice(0, 200),
      notes: patch.notes !== undefined ? normalizeNotes(patch.notes) : current.notes,
      completed: patch.completed !== undefined ? Boolean(patch.completed) : current.completed,
      priority: patch.priority !== undefined ? normalizePriority(patch.priority) : current.priority,
      dueDate: patch.dueDate !== undefined ? normalizeDueDate(patch.dueDate) : current.dueDate,
      category: patch.category !== undefined ? normalizeCategory(patch.category) : current.category,
      updatedAt: new Date().toISOString(),
    };

    tasks = tasks.map((t, i) => (i === index ? updated : t));
    save();
    return { ...updated };
  }

  function toggleTask(id) {
    const current = tasks.find((t) => t.id === id);
    if (!current) return null;
    return updateTask(id, { completed: !current.completed });
  }

  function deleteTask(id) {
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) return null;
    const removed = { ...tasks[index] };
    tasks = tasks.filter((t) => t.id !== id);
    save();
    return { task: removed, index };
  }

  function restoreTask(task, index = 0) {
    const normalized = normalizeTask(task);
    if (!normalized) return null;
    if (tasks.some((t) => t.id === normalized.id)) return null;
    const clampedIndex = Math.max(0, Math.min(index, tasks.length));
    tasks = [
      ...tasks.slice(0, clampedIndex),
      normalized,
      ...tasks.slice(clampedIndex),
    ];
    save();
    return { ...normalized };
  }

  function reorderTask(draggedId, targetId) {
    if (draggedId === targetId) return false;
    const fromIndex = tasks.findIndex((t) => t.id === draggedId);
    const toIndex = tasks.findIndex((t) => t.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return false;

    const next = [...tasks];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    tasks = next;
    save();
    return true;
  }

  function clearCompleted() {
    const removed = tasks.filter((t) => t.completed).map((t) => ({ ...t }));
    if (removed.length === 0) return [];
    tasks = tasks.filter((t) => !t.completed);
    save();
    return removed;
  }

  function toggleAll(completed) {
    const target = Boolean(completed);
    const now = new Date().toISOString();
    let changed = false;
    tasks = tasks.map((t) => {
      if (t.completed === target) return t;
      changed = true;
      return { ...t, completed: target, updatedAt: now };
    });
    if (changed) save();
    return changed;
  }

  function getStats() {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const active = total - completed;
    const completionRate = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, active, completed, completionRate };
  }

  function getCategories() {
    const set = new Set();
    for (const task of tasks) {
      if (task.category) set.add(task.category);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }

  function queryTasks({
    status = 'all',
    priority = 'all',
    category = 'all',
    search = '',
    sort = 'manual',
  } = {}) {
    const normalizedSearch = typeof search === 'string' ? search.trim().toLowerCase() : '';

    const filtered = tasks.filter((task) => {
      if (status === 'active' && task.completed) return false;
      if (status === 'completed' && !task.completed) return false;
      if (priority !== 'all' && task.priority !== priority) return false;
      if (category !== 'all' && task.category !== category) return false;
      if (normalizedSearch) {
        const haystack = `${task.title} ${task.notes} ${task.category}`.toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }
      return true;
    });

    if (sort === 'manual') {
      return filtered.map((t) => ({ ...t }));
    }

    const sorted = [...filtered].sort((a, b) => {
      if (sort === 'newest') {
        return b.createdAt.localeCompare(a.createdAt);
      }
      if (sort === 'oldest') {
        return a.createdAt.localeCompare(b.createdAt);
      }
      if (sort === 'priority') {
        const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        return rankDiff !== 0 ? rankDiff : b.createdAt.localeCompare(a.createdAt);
      }
      if (sort === 'dueDate') {
        if (!a.dueDate && !b.dueDate) return b.createdAt.localeCompare(a.createdAt);
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        const dateDiff = a.dueDate.localeCompare(b.dueDate);
        return dateDiff !== 0 ? dateDiff : PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      }
      return 0;
    });

    return sorted.map((t) => ({ ...t }));
  }

  function exportJson() {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        tasks,
      },
      null,
      2,
    );
  }

  function importJson(jsonString, { merge = false } = {}) {
    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      throw new Error('Invalid JSON file');
    }

    const rawList = Array.isArray(parsed) ? parsed : parsed?.tasks;
    if (!Array.isArray(rawList)) {
      throw new Error('JSON must contain a tasks array');
    }

    const seen = new Set();
    const imported = [];
    for (const item of rawList) {
      const normalized = normalizeTask(item);
      if (!normalized || seen.has(normalized.id)) continue;
      seen.add(normalized.id);
      imported.push(normalized);
    }

    let addedCount = imported.length;
    if (merge) {
      const existingIds = new Set(tasks.map((t) => t.id));
      const newOnes = imported.filter((t) => !existingIds.has(t.id));
      tasks = [...newOnes, ...tasks];
      addedCount = newOnes.length;
    } else {
      tasks = imported;
    }

    save();
    return addedCount;
  }

  load();

  return {
    load,
    getTasks,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    restoreTask,
    reorderTask,
    clearCompleted,
    toggleAll,
    getStats,
    getCategories,
    queryTasks,
    exportJson,
    importJson,
  };
}
