import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  createTodoStore,
  getDueDateState,
  normalizeTask,
} from '../src/store.js';

function createMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

test('addTask creates a normalized task and persists it to storage', () => {
  const storage = createMemoryStorage();
  const store = createTodoStore(storage);

  const created = store.addTask({
    title: '  Buy groceries  ',
    notes: '  Milk and eggs  ',
    priority: 'high',
    dueDate: '2026-12-10',
    category: '  Errands  ',
  });

  assert.equal(created.title, 'Buy groceries');
  assert.equal(created.notes, 'Milk and eggs');
  assert.equal(created.priority, 'high');
  assert.equal(created.dueDate, '2026-12-10');
  assert.equal(created.category, 'Errands');
  assert.equal(created.completed, false);

  const reloaded = createTodoStore(storage);
  assert.equal(reloaded.getTasks().length, 1);
  assert.equal(reloaded.getTasks()[0].id, created.id);
});

test('addTask and updateTask reject empty titles', () => {
  const store = createTodoStore();
  assert.throws(() => store.addTask({ title: '   ' }), /cannot be empty/i);

  const task = store.addTask({ title: 'Valid task' });
  assert.throws(() => store.updateTask(task.id, { title: '  ' }), /cannot be empty/i);
});

test('toggleTask, updateTask, deleteTask, and restoreTask work properly', () => {
  const store = createTodoStore();
  const first = store.addTask({ title: 'First', priority: 'low' });
  const second = store.addTask({ title: 'Second', priority: 'medium' });

  const toggled = store.toggleTask(first.id);
  assert.equal(toggled.completed, true);

  const updated = store.updateTask(second.id, {
    title: 'Second updated',
    priority: 'high',
    category: 'Work',
  });
  assert.equal(updated.title, 'Second updated');
  assert.equal(updated.priority, 'high');
  assert.equal(updated.category, 'Work');

  const deleted = store.deleteTask(first.id);
  assert.equal(deleted.task.id, first.id);
  assert.equal(store.getTasks().length, 1);

  const restored = store.restoreTask(deleted.task, deleted.index);
  assert.equal(restored.id, first.id);
  assert.equal(store.getTasks().length, 2);
  assert.equal(store.getTasks()[deleted.index].id, first.id);
});

test('toggleAll, clearCompleted, and getStats compute accurate counts', () => {
  const store = createTodoStore();
  store.addTask({ title: 'One' });
  store.addTask({ title: 'Two' });
  const third = store.addTask({ title: 'Three' });
  store.toggleTask(third.id);

  assert.deepEqual(store.getStats(), {
    total: 3,
    active: 2,
    completed: 1,
    completionRate: 33,
  });

  store.toggleAll(true);
  assert.deepEqual(store.getStats(), {
    total: 3,
    active: 0,
    completed: 3,
    completionRate: 100,
  });

  const removed = store.clearCompleted();
  assert.equal(removed.length, 3);
  assert.deepEqual(store.getStats(), {
    total: 0,
    active: 0,
    completed: 0,
    completionRate: 0,
  });
});

test('queryTasks filters by status, priority, category, search, and sorts accurately', () => {
  const store = createTodoStore();
  const a = store.addTask({
    title: 'Write unit tests',
    priority: 'high',
    category: 'Work',
    dueDate: '2026-12-08',
  });
  const b = store.addTask({
    title: 'Book flight',
    priority: 'low',
    category: 'Travel',
    dueDate: '2026-12-07',
  });
  const c = store.addTask({
    title: 'Finish report',
    priority: 'medium',
    category: 'Work',
    notes: 'Include quarterly metrics',
  });
  store.toggleTask(c.id);

  assert.deepEqual(
    store.queryTasks({ status: 'active', category: 'Work' }).map((t) => t.id),
    [a.id],
  );
  assert.deepEqual(
    store.queryTasks({ search: 'quarterly' }).map((t) => t.id),
    [c.id],
  );
  assert.deepEqual(
    store.queryTasks({ sort: 'priority' }).map((t) => t.id),
    [a.id, c.id, b.id],
  );
  assert.deepEqual(
    store.queryTasks({ sort: 'dueDate' }).map((t) => t.id),
    [b.id, a.id, c.id],
  );
  assert.deepEqual(store.getCategories(), ['Travel', 'Work']);
});

test('reorderTask updates manual order', () => {
  const store = createTodoStore();
  const t1 = store.addTask({ title: 'Task 1' });
  const t2 = store.addTask({ title: 'Task 2' });
  const t3 = store.addTask({ title: 'Task 3' });

  // Order starts newest-first: [t3, t2, t1]
  assert.equal(store.reorderTask(t1.id, t3.id), true);
  assert.deepEqual(
    store.getTasks().map((t) => t.id),
    [t1.id, t3.id, t2.id],
  );
});

test('exportJson and importJson support backup and merge without duplicates', () => {
  const store = createTodoStore();
  const existing = store.addTask({ title: 'Existing task' });
  const payload = JSON.stringify({
    version: 1,
    tasks: [
      { id: existing.id, title: 'Duplicate ID should be skipped in merge' },
      { id: 'imported-1', title: 'Imported task', priority: 'high' },
      { title: '   ' }, // invalid task ignored
    ],
  });

  const importedCount = store.importJson(payload, { merge: true });
  assert.equal(importedCount, 1);
  assert.equal(store.getTasks().length, 2);
  assert.ok(store.getTasks().some((t) => t.id === 'imported-1' && t.priority === 'high'));

  const exported = JSON.parse(store.exportJson());
  assert.equal(exported.tasks.length, 2);
  assert.throws(() => store.importJson('{bad json'), /Invalid JSON/i);
});

test('handles corrupt localStorage gracefully and validates due date states', () => {
  const storage = createMemoryStorage({ [STORAGE_KEY]: 'not-valid-json' });
  const store = createTodoStore(storage);
  assert.deepEqual(store.getTasks(), []);

  assert.equal(normalizeTask(null), null);
  assert.equal(normalizeTask({ title: 'Ok', priority: 'invalid', dueDate: 'bad' }).priority, 'medium');
  assert.equal(normalizeTask({ title: 'Ok', dueDate: 'bad' }).dueDate, '');

  assert.equal(getDueDateState('2026-12-05', false, '2026-12-06'), 'overdue');
  assert.equal(getDueDateState('2026-12-06', false, '2026-12-06'), 'today');
  assert.equal(getDueDateState('2026-12-07', false, '2026-12-06'), 'upcoming');
  assert.equal(getDueDateState('2026-12-05', true, '2026-12-06'), 'none');
});
