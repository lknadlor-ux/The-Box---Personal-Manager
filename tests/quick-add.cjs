const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const app = fs.readFileSync("app.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
function section(start, end) {
  const i = app.indexOf(start);
  assert.ok(i >= 0);
  const j = app.indexOf(end, i + 1);
  assert.ok(j > i);
  return app.slice(i, j);
}
const elements = Object.fromEntries(["text","date","preview","workspace","priority","project","form","details"].map(id =>
  [id, {value:"", textContent:"", handlers:{}, addEventListener(name, fn){ this.handlers[name] = fn; }, focus() {}}]));
const saved = [], details = [];
const ctx = vm.createContext({
  Date: class extends Date {
    constructor(...args) { super(...(args.length ? args : [2026, 11, 16, 12])); }
  },
  $: id => elements[id],
  createTask: task => (saved.push(task), true),
  showToast() {},
  openTaskModal: (task, source) => details.push([task, source])
});
vm.runInContext([
  section("function getQuickCaptureFirstLine(", "function getQuickCaptureAutoTitle("),
  section("function getLocalDateKey(", "function daysFromToday("),
  section("function normalizeTaskFollowUpDate(", "function getTaskActionDate(")
].join("\n"), ctx);
const get = (text, date = "2026-12-16") => vm.runInContext(
  `parseQuickAdd(${JSON.stringify(text)}, new Date("${date}T12:00:00"))`, ctx);
const sample = get("Follow up with MeedPharma Friday\nAsk about 100 mg stock.");
assert.equal(sample.dueDate, "2026-12-18");
assert.equal(sample.plainTitle, "Follow up with MeedPharma");
assert.equal(sample.details, "Ask about 100 mg stock.");
assert.equal(get("Confirm on Monday", "2026-12-20").dueDate, "2026-12-21");
assert.equal(get("Confirm next Friday").dueDate, "2026-12-25");
assert.equal(get("Confirm tomorrow", "2026-12-31").dueDate, "2027-01-01");
assert.equal(get("Confirm Friday", "2026-12-18").dueDate, "2026-12-18");
assert.equal(get("Confirm on 2027-01-07").dueDate, "2027-01-07");
assert.equal(get("Confirm on 2027-02-29").dueDate, "");
assert.equal(get("Confirm Friday meeting").dueDate, "");
assert.equal(get("Friday").plainTitle, "Friday");
const change = value => { elements.text.value = value; elements.text.handlers.input(); };
const setDate = value => { elements.date.value = value; elements.date.handlers.input(); };
const submit = () => elements.form.handlers.submit({preventDefault() {}});
vm.runInContext('bindQuickAddForm("form","text","date","preview","workspace","priority","details","tasks")', ctx);
elements.workspace.value = "pharmacy";
elements.priority.value = "important";
change("Follow up with MeedPharma Friday");
assert.equal(elements.date.value, "2026-12-18");
assert.match(elements.preview.textContent, /18/);
elements.details.handlers.click();
assert.equal(details[0][0].dueDate, "2026-12-18");
assert.equal(details[0][1], "tasks");
assert.equal(saved.length, 0);
setDate("2026-12-20");
change("Follow up on stock Friday");
submit();
assert.equal(saved[0].dueDate, "2026-12-20");
assert.equal(saved[0].text, "Follow up on stock");
assert.equal(saved[0].workspace, "pharmacy");
assert.equal(saved[0].priority, "important");
assert.equal(elements.date.value, "");
change("Buy gifts Friday");
setDate("");
submit();
assert.equal(saved[1].dueDate, "");
assert.equal(saved[1].text, "Buy gifts Friday");
submit();
assert.equal(saved.length, 2);
for (const id of ["quickCaptureTaskDate","quickCaptureTaskDetails","quickTaskDate","taskQuickDate"]) {
  assert.ok(html.includes(`id="${id}"`));
}
assert.ok(html.includes('data-capture-for="event journal ourspace"'));
console.log("Quick Add checks passed.");
