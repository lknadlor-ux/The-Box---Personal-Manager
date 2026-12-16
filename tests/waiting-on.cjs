const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const app = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const get = (start, end) => app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start)));
let today = '2026-12-16';
const widgets = {}, saved = [];
const ctx = vm.createContext({
  getLocalDateKey: () => today, formatTaskDate: x => x, formatEventDate: x => x,
  normalizeTaskTags: x => x || [], normalizeTaskSubtasks: x => x || [], normalizeTaskRecurrence: x => x,
  saveJSON: (_, tasks) => saved.push(JSON.parse(JSON.stringify(tasks))), STORAGE: {tasks:'tasks'},
  renderAll() {}, openTaskModal() {}, ensureNextRecurringTask() {},
  $: id => widgets[id], activeFilter:'waiting', activeWorkspaceFilter:'all',
  activeTaskTagFilter:'all', activeTaskProjectFilter:'all', searchTerm:'', tasks:[]
});
vm.runInContext([
  get('function normalizeTask(task', 'function normalizeData'),
  get('const TASK_STATUSES', 'function getTaskStatusLabel'),
  get('function setTaskStatus', 'function formatTaskDate'),
  get('function getDashboardTaskQueue', 'function renderDashboardTaskQueue'),
  get('function getVisibleTasks', 'function renderTaskTagFilter')
].join('\n'), ctx);
const run = x => vm.runInContext(x, ctx);
const ids = s => Array.from(run(s), x => x.id);
run(`tasks = [
  normalizeTask({id: 'future', text: 'Check FDA reply', status: 'waiting', dueDate: '2026-12-16', followUpDate: '2026-12-18', priority: 'urgent'}),
  normalizeTask({id: 'legacy', status: 'waiting', dueDate: '2026-12-15'}),
  normalizeTask({id: 'today', dueDate: '2026-12-16'})
]`);
assert.deepEqual(ids('getDashboardTaskQueue(tasks)'), ['today']);
assert.deepEqual(ids('getVisibleTasks()'), ['future', 'legacy']);
assert.equal(run('getTaskActionDate(tasks[0])'), '2026-12-18');
assert.equal(run('tasks[0].dueDate'), '2026-12-16');
assert.equal(run('normalizeTaskFollowUpDate("2026-02-30")'), '');
assert.equal(run('normalizeTask(JSON.parse(JSON.stringify(tasks[0]))).followUpDate'), '2026-12-18');
today = '2026-12-18';
assert.equal(ids('getDashboardTaskQueue(tasks)')[0], 'future');
today = '2026-12-19';
assert.ok(ids('getDashboardTaskQueue(tasks)').includes('future'));
run('setTaskStatus(tasks[0], "in-progress")');
assert.equal(saved.at(-1)[0].followUpDate, '');
assert.equal(saved.at(-1)[0].dueDate, '2026-12-16');
assert.equal(run('normalizeTask({status:"todo",followUpDate:"2026-12-18"}).followUpDate'), '');
assert.match(app, /if \(\$\("taskModalStatus"\)\.value === "waiting" && existingTask\?\.status !== "waiting"/);
assert.match(html, /data-filter="waiting"/);
assert.match(html, /id="taskModalFollowUpDate" type="date" disabled/);
assert.match(fs.readFileSync('cloud.js','utf8'), /const row = \{payload,/);
console.log('Waiting On regression checks passed.');
