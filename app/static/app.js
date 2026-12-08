const USERS = { CIARAN: 'Ciaran', MARY: 'Mary' };
const $ = (selector) => document.querySelector(selector);
let selectedUser = localStorage.getItem('little-house-user') || 'CIARAN';
if (!USERS[selectedUser]) selectedUser = 'CIARAN';
let weekStart = null;
let weekData = null;
let householdTimezone = 'Europe/Dublin';
let toastTimer;

function localDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}
function formatDate(value, options = { weekday: 'long', month: 'short', day: 'numeric' }) {
  return localDate(value).toLocaleDateString('en-IE', { ...options, timeZone: 'UTC' });
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function weekQuery() { return `?start=${encodeURIComponent(weekStart)}`; }
function householdTime(value) {
  return new Date(value).toLocaleTimeString('en-IE', { hour: 'numeric', minute: '2-digit', timeZone: householdTimezone });
}
function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}
function updateHeader() {
  const user = USERS[selectedUser];
  const hour = new Date().getHours();
  $('#greeting').textContent = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  $('#name').textContent = user;
  document.querySelectorAll('[data-user]').forEach((button) => {
    button.classList.toggle('active', button.dataset.user === selectedUser);
    button.setAttribute('aria-pressed', button.dataset.user === selectedUser ? 'true' : 'false');
  });
}
function renderSummary(data) {
  const mine = data.user_totals[selectedUser];
  const percent = mine.assigned ? Math.round((mine.completed / mine.assigned) * 100) : 0;
  $('#completed-count').textContent = mine.completed;
  $('#assigned-count').textContent = mine.assigned;
  $('#outstanding-count').textContent = `${Math.max(0, mine.assigned - mine.completed)} left to do`;
  $('#progress-percent').textContent = `${percent}%`;
  $('#progress-bar').setAttribute('aria-valuenow', percent);
  $('#progress-bar span').style.width = `${percent}%`;
  $('#cooking-count').textContent = mine.cooking;
  $('#cook-dots').querySelectorAll('span').forEach((dot, index) => dot.classList.toggle('filled', index < mine.cooking));
  $('#cooking-note').textContent = mine.cooking >= 3 ? 'Target reached' : mine.cooking === 0 ? 'Ready when you are' : `${3 - mine.cooking} to go`;
  const total = data.tasks.length;
  const done = data.tasks.filter((task) => task.completed_at).length;
  $('#household-total').textContent = total;
  $('#household-done').textContent = done;
}
function taskHtml(task, interactive = true) {
  const done = Boolean(task.completed_at);
  const assigned = task.assigned_to;
  const mine = assigned === selectedUser;
  const unassigned = !assigned;
  const canToggle = interactive && !unassigned && mine && !done;
  const toggle = canToggle
    ? `<button class="task-toggle" data-action="complete" data-id="${escapeHtml(task.id)}" aria-label="Complete ${escapeHtml(task.chore)}" title="Mark complete"></button>`
    : `<span class="task-toggle ${done ? 'checked' : ''}" aria-hidden="true">${done ? '<svg viewBox="0 0 16 16"><path d="m3 8 3.2 3.2L13 4.5"/></svg>' : ''}</span>`;
  const assignee = unassigned ? '<span class="unassigned-tag">Needs an owner</span>' : `<span class="assigned-tag ${mine ? 'mine' : ''}">${escapeHtml(USERS[assigned])}</span>`;
  const time = done ? householdTime(task.completed_at) : task.frequency;
  return `<div class="task-row ${done ? 'is-done' : ''}">${toggle}<div class="task-copy"><div class="task-name">${escapeHtml(task.chore)}</div><div class="task-meta">${done ? `Done at ${escapeHtml(time)}` : escapeHtml(time)}</div></div>${assignee}</div>`;
}
function renderToday(data) {
  const dayTasks = data.current_week ? data.today_tasks : data.tasks;
  const mine = dayTasks.filter((task) => task.assigned_to === selectedUser || !task.assigned_to);
  const container = $('#today-tasks');
  container.innerHTML = mine.map((task) => taskHtml(task, data.current_week)).join('');
  $('#today-heading').firstChild.textContent = data.current_week ? "Today's chores " : 'Chores that week ';
  $('#today-kicker').textContent = data.current_week ? 'THE DAY AHEAD' : 'WEEK IN REVIEW';
  $('#short-date').textContent = data.current_week ? formatDate(data.today, { day: 'numeric', month: 'short' }) : 'Selected week';
  $('#today-count').textContent = mine.length;
  $('#today-empty').hidden = mine.length !== 0;
  container.hidden = mine.length === 0;
  const completed = mine.filter((task) => task.completed_at).length;
  $('#today-note').textContent = mine.length ? `${completed} of ${mine.length} ${data.current_week ? 'wrapped up today' : 'completed this week'}` : '';
}
function renderActivity(data) {
  const completed = data.tasks.filter((task) => task.completed_at).sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at));
  $('#activity-total').textContent = `${completed.length} this week`;
  $('#activity-empty').hidden = completed.length > 0;
  $('#activity-list').hidden = completed.length === 0;
  $('#activity-list').innerHTML = completed.map((task) => {
    const time = householdTime(task.completed_at);
    const who = USERS[task.completed_by || task.assigned_to] || 'Someone';
    const isMine = task.completed_by === selectedUser;
    return `<div class="activity-item"><span class="activity-mark" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3 8 3.2 3.2L13 4.5"/></svg></span><div class="activity-main"><div class="activity-name">${escapeHtml(task.chore)}</div><div class="activity-desc">${escapeHtml(who)}${isMine ? ' · you' : ''} · ${escapeHtml(formatDate(task.scheduled_date, { weekday: 'short', day: 'numeric', month: 'short' }))}</div></div><time class="activity-time" datetime="${escapeHtml(task.completed_at)}">${escapeHtml(time)}</time></div>`;
  }).join('');
}
function renderBoard(data) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = localDate(data.week_start);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
  $('#week-board').innerHTML = days.map((day) => {
    const date = localDate(day);
    const tasks = data.tasks.filter((task) => task.scheduled_date === day);
    const isToday = day === data.today && data.current_week;
    const items = tasks.length ? tasks.map((task) => {
      const owner = task.assigned_to ? USERS[task.assigned_to] : null;
      const options = `<option value="" ${!owner ? 'selected' : ''}>Unassigned</option><option value="CIARAN" ${task.assigned_to === 'CIARAN' ? 'selected' : ''}>Ciaran</option><option value="MARY" ${task.assigned_to === 'MARY' ? 'selected' : ''}>Mary</option>`;
      const canToggle = data.current_week && task.assigned_to === selectedUser && !task.completed_at;
      const check = canToggle ? `<button class="board-check" data-action="complete" data-id="${escapeHtml(task.id)}" aria-label="Complete ${escapeHtml(task.chore)}">✓</button>` : '';
      return `<article class="board-task ${task.completed_at ? 'done' : ''}"><div class="board-name">${escapeHtml(task.chore)}</div><div class="board-bottom"><span class="board-assignee ${!owner ? 'unassigned' : task.assigned_to === selectedUser ? 'mine' : ''}">${escapeHtml(owner || 'No owner')}</span>${check}${task.completed_at ? '<span class="board-status">Done</span>' : ''}</div>${data.current_week ? `<select class="assign-select" data-id="${escapeHtml(task.id)}" aria-label="Assign ${escapeHtml(task.chore)} on ${escapeHtml(formatDate(day))}" ${task.completed_at ? 'disabled' : ''}>${options}</select>` : ''}</article>`;
    }).join('') : '<span class="board-assignee">Nothing planned</span>';
    return `<div class="day-column ${isToday ? 'today-column' : ''}"><div class="day-title"><span class="day-name">${date.toLocaleDateString('en-IE', { weekday: 'short', timeZone: 'UTC' })}</span><span class="day-number">${date.getUTCDate()}</span></div>${items}</div>`;
  }).join('');
}
function render(data) {
  weekData = data;
  householdTimezone = data.household_timezone;
  updateHeader();
  $('#today-label').textContent = data.current_week
    ? formatDate(data.today, { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()
    : `WEEK OF ${formatDate(data.week_start, { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}`;
  $('#short-date').textContent = formatDate(data.today, { day: 'numeric', month: 'short' });
  const thisWeek = data.current_week;
  $('#week-label').textContent = thisWeek ? 'This week' : `${formatDate(data.week_start, { day: 'numeric', month: 'short' })} – ${formatDate(data.week_end, { day: 'numeric', month: 'short' })}`;
  $('#previous-week').disabled = false;
  $('#next-week').disabled = thisWeek;
  $('#week-readonly').hidden = thisWeek;
  $('#schedule-hint').hidden = !thisWeek;
  renderSummary(data);
  renderToday(data);
  renderActivity(data);
  renderBoard(data);
  $('#timezone-label').textContent = data.household_timezone;
}
async function loadWeek(start = null) {
  if (start) weekStart = start;
  const query = weekStart ? `?start=${encodeURIComponent(weekStart)}` : '';
  const response = await fetch(`/api/week${query}`);
  if (!response.ok) throw new Error('Could not load this week. Please refresh.');
  const data = await response.json();
  weekStart = data.week_start;
  render(data);
}
async function changeWeek(offset) {
  const date = localDate(weekStart);
  date.setUTCDate(date.getUTCDate() + offset * 7);
  try { await loadWeek(date.toISOString().slice(0, 10)); }
  catch (error) { showToast(error.message); }
}
async function updateTask(id, action) {
  const response = await fetch(`/api/tasks/${encodeURIComponent(id)}/${action}${weekQuery()}`, { method: 'POST' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    showToast(body.detail || 'Could not update that chore.');
    return;
  }
  await loadWeek(weekStart);
  showToast('Chore marked complete');
}
async function assignTask(id, assignedTo) {
  const response = await fetch(`/api/tasks/${encodeURIComponent(id)}/assignment${weekQuery()}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assigned_to: assignedTo || null }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    showToast(body.detail || 'Could not update the assignment.');
    return;
  }
  await loadWeek(weekStart);
  showToast(assignedTo ? `Assigned to ${USERS[assignedTo]}` : 'Assignment cleared');
}

document.querySelectorAll('[data-user]').forEach((button) => button.addEventListener('click', () => {
  selectedUser = button.dataset.user;
  localStorage.setItem('little-house-user', selectedUser);
  if (weekData) render(weekData);
}));
$('#previous-week').addEventListener('click', () => changeWeek(-1));
$('#next-week').addEventListener('click', () => changeWeek(1));
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (button) updateTask(button.dataset.id, button.dataset.action);
});
document.addEventListener('change', (event) => {
  if (event.target.matches('.assign-select')) assignTask(event.target.dataset.id, event.target.value);
});
loadWeek().catch((error) => showToast(error.message));
