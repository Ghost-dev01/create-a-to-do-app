# Taskflow — To-Do App

A clean, fast, accessible To-Do web application built with vanilla HTML, CSS, and ES modules, with zero external runtime dependencies.

## Features

- **Create & edit tasks** with title, optional notes, priority (`low`, `medium`, `high`), due date, and category.
- **Complete & manage** individual tasks, toggle all tasks, clear completed items, and undo accidental deletions.
- **Filter & search** by status (`All`, `Active`, `Completed`), priority, category, or keyword (`/` shortcut).
- **Sort & reorder** by custom drag-and-drop order, newest, oldest, due date, or priority.
- **Progress tracking** with active/completed counts and completion percentage bar.
- **Local persistence & backup** via `localStorage`, plus JSON export and import.
- **Light & dark themes** with automatic system preference detection and manual toggle.
- **Keyboard shortcuts**: `N` to focus new task input, `/` to search, `Esc` to cancel editing.

## Project Structure

- `index.html` — Semantic application layout
- `src/styles.css` — Responsive light/dark theme styling
- `src/store.js` — Task state management, filtering, sorting, and storage engine
- `src/app.js` — DOM rendering, drag-and-drop, shortcuts, and UI interactions
- `server.js` — Lightweight Node.js static server
- `tests/store.test.js` & `tests/server.test.js` — Automated unit and server tests

## Running Locally

Start the local server (requires Node.js):

```bash
npm start
```

Then open [http://127.0.0.1:3000](http://127.0.0.1:3000) in your browser. You can also open `index.html` via any static file host.

## Running Tests

```bash
npm test
```
