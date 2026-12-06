// Task Manager – talks directly to the Supabase REST API with fetch().

const form = document.getElementById('task-form');
const titleInput = document.getElementById('task-title');
const descriptionInput = document.getElementById('task-description');
const submitButton = document.getElementById('task-submit');
const cancelButton = document.getElementById('task-cancel');
const formHeading = document.getElementById('form-heading');
const taskList = document.getElementById('task-list');
const statusMessage = document.getElementById('status-message');
const categorySelect = document.getElementById('task-category');
const categoryForm = document.getElementById('category-form');
const categoryNameInput = document.getElementById('category-name');
const categoryList = document.getElementById('category-list');
const filterCategory = document.getElementById('filter-category');
const filterStatus = document.getElementById('filter-status');
let categories = [];

let config = null;
let editingTask = null; // the task currently being edited, or null when adding

// ---------- Helpers ----------

function showStatus(message, type = 'info') {
  statusMessage.textContent = message;
  statusMessage.className = type;
}

function apiUrl(table, query = '') {
  return `${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/${table}${query}`;
}

function headers(extra = {}) {
  const h = {
    apikey: config.supabasePublishableKey,
    'Content-Type': 'application/json',
    ...extra,
  };
  // Legacy "anon" keys are JWTs and also go in the Authorization header.
  // New sb_publishable_... keys only need the apikey header.
  if (config.supabasePublishableKey.startsWith('eyJ')) {
    h.Authorization = `Bearer ${config.supabasePublishableKey}`;
  }
  return h;
}

async function request(table, query, options = {}) {
  const response = await fetch(apiUrl(table, query), {
    ...options,
    headers: headers(options.headers),
  });
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = body.message || body.error || detail;
    } catch (_) { /* response had no JSON body */ }
    throw new Error(`${response.status} ${detail}`);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// ---------- REST API operations ----------

// GET /categories?select=*
function getCategories() {
  return request('categories', '?select=*&order=id.asc');
}

// POST /categories
async function createCategory(name) {
  const rows = await request('categories', '', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ name }),
  });
  return rows[0];
}

// GET /tasks?select=*,categories(name)
// plus optional filters: &category_id=eq.1  and/or  &completed=eq.false
function getAllTasks() {
  let query = '?select=*,categories(name)&order=id.asc';
  if (filterCategory.value) query += `&category_id=eq.${filterCategory.value}`;
  if (filterStatus.value) query += `&completed=eq.${filterStatus.value}`;
  return request('tasks', query);
}

// GET /tasks?id=eq.1&select=*
async function getTask(id) {
  const rows = await request('tasks', `?id=eq.${id}&select=*`);
  if (!rows || rows.length === 0) throw new Error(`Task ${id} not found`);
  return rows[0];
}

// POST /tasks
async function createTask(task) {
  const rows = await request('tasks', '', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(task),
  });
  return rows[0];
}

// PATCH /tasks?id=eq.1 – sends only the fields that change (incl. category_id)
async function updateTask(id, changes) {
  const rows = await request('tasks', `?id=eq.${id}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(changes),
  });
  return rows[0];
}

// DELETE /tasks?id=eq.1
function deleteTask(id) {
  return request('tasks', `?id=eq.${id}`, { method: 'DELETE' });
}

// ---------- Rendering ----------

function renderTasks(tasks) {
  taskList.innerHTML = '';
  if (tasks.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'No tasks yet. Add one above.';
    taskList.appendChild(empty);
    return;
  }

  for (const task of tasks) {
    const item = document.createElement('article');
    item.className = 'task-item' + (task.completed ? ' completed' : '');
    item.dataset.id = task.id;

    const title = document.createElement('h3');
    title.className = 'task-title';
    title.textContent = task.title;

    const description = document.createElement('p');
    description.className = 'task-description';
    description.textContent = task.description || '';

    const status = document.createElement('span');
    status.className = 'task-status';
    status.textContent = task.completed ? 'Completed' : 'Not completed';

    const category = document.createElement('span');
    category.className = 'task-category';
    category.textContent = task.categories ? task.categories.name : 'No category';

    const actions = document.createElement('div');
    actions.className = 'task-actions';
    actions.append(
      makeButton('toggle-task', task.completed ? 'Mark incomplete' : 'Mark complete'),
      makeButton('edit-task', 'Edit'),
      makeButton('delete-task', 'Delete'),
    );

    item.append(title, category, description, status, actions);;
    taskList.appendChild(item);
  }
}

function renderCategories() {
  const keepFilter = filterCategory.value;
  categorySelect.innerHTML = '';
  filterCategory.innerHTML = '<option value="">All categories</option>';
  categoryList.innerHTML = '';
  for (const c of categories) {
    categorySelect.add(new Option(c.name, c.id));
    filterCategory.add(new Option(c.name, c.id));
    const li = document.createElement('li');
    li.textContent = `${c.name} (id ${c.id})`;
    categoryList.appendChild(li);
  }
  filterCategory.value = keepFilter;
}

async function loadCategories() {
  try {
    categories = await getCategories();
    renderCategories();
  } catch (err) {
    showStatus(`Could not load categories: ${err.message}`, 'error');
  }
}

function makeButton(className, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  return button;
}

async function loadTasks() {
  try {
    const tasks = await getAllTasks();
    renderTasks(tasks);
    return tasks;
  } catch (err) {
    showStatus(`Could not load tasks: ${err.message}`, 'error');
    return [];
  }
}

// ---------- Form (create + edit) ----------

function resetForm() {
  editingTask = null;
  form.reset();
  formHeading.textContent = 'Add a task';
  submitButton.textContent = 'Add task';
  cancelButton.hidden = true;
}

function startEditing(task) {
  editingTask = task;
  titleInput.value = task.title;
  descriptionInput.value = task.description || '';
  categorySelect.value = task.category_id ?? '';
  formHeading.textContent = `Edit task #${task.id}`;
  submitButton.textContent = 'Save changes';
  cancelButton.hidden = false;
  titleInput.focus();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  const description = descriptionInput.value.trim();
  const category_id = Number(categorySelect.value) || null;
  if (!title) {
    showStatus('Title is required.', 'error');
    return;
  }

  submitButton.disabled = true;
  try {
    if (editingTask) {
      await updateTask(editingTask.id, { title, description, category_id });
      showStatus('Task updated.', 'success');
    } else {
      await createTask({ title, description, completed: false, category_id });
      showStatus('Task added.', 'success');
    }
    resetForm();
    await loadTasks();
  } catch (err) {
    showStatus(`Could not save task: ${err.message}`, 'error');
  } finally {
    submitButton.disabled = false;
  }
});

cancelButton.addEventListener('click', () => {
  resetForm();
  showStatus('');
});

// ---------- Task buttons (event delegation) ----------

taskList.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const item = button.closest('.task-item');
  const id = item.dataset.id;

  button.disabled = true;
  try {
    if (button.classList.contains('edit-task')) {
      startEditing(await getTask(id));
      showStatus(`Editing task #${id}.`);
    } else if (button.classList.contains('toggle-task')) {
      const task = await getTask(id);
      await updateTask(id, { completed: !task.completed });
      showStatus(task.completed ? 'Task marked incomplete.' : 'Task completed.', 'success');
      await loadTasks();
    } else if (button.classList.contains('delete-task')) {
      if (!confirm('Delete this task?')) return;
      await deleteTask(id);
      if (editingTask && String(editingTask.id) === id) resetForm();
      showStatus('Task deleted.', 'success');
      await loadTasks();
    }
  } catch (err) {
    showStatus(`Operation failed: ${err.message}`, 'error');
  } finally {
    button.disabled = false;
  }
});

categoryForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = categoryNameInput.value.trim();
  if (!name) return;
  try {
    await createCategory(name);
    categoryForm.reset();
    await loadCategories();
    showStatus(`Category "${name}" added.`, 'success');
  } catch (err) {
    showStatus(`Could not add category: ${err.message}`, 'error');
  }
});

filterCategory.addEventListener('change', loadTasks);
filterStatus.addEventListener('change', loadTasks);

// ---------- Start ----------

async function init() {
  try {
    const response = await fetch('config.json');
    if (!response.ok) throw new Error(`config.json returned ${response.status}`);
    config = await response.json();
  } catch (err) {
    showStatus(`Could not load configuration: ${err.message}`, 'error');
    return;
  }
  showStatus('Loading tasks…');
  await loadCategories();
  const tasks = await loadTasks();
  if (statusMessage.className !== 'error') {
    showStatus(`Loaded ${tasks.length} task(s).`);
  }
}

init();
