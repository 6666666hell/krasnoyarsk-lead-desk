"use strict";

const leads = window.LEADS;
const categories = {
  furniture: "Кухни и мебель", houses: "Строительство домов", renovation: "Ремонт квартир",
  ceilings: "Натяжные потолки", dental: "Стоматологии", auto: "Автосервисы"
};
const statuses = {
  new: "Не звонил", called: "Звонил", answered: "Ответили", busy: "Занято", later: "Перезвонить позже"
};
const criteria = {
  noSite: ["Сайт не найден после сверки",20], oldSite: ["Сайт устарел",15],
  social: ["Активные соцсети",20], expensive: ["Высокий средний чек",20],
  reviews: ["Свежие отзывы",15], friction: ["Неудобно оставить заявку",15],
  advertising: ["Признаки рекламы",10]
};
const scoreFor = lead => Object.entries(criteria).reduce((score,[key,[,points]]) =>
  score + (lead.assessment[key]?.state === "yes" ? points : 0), 0);
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Krasnoyarsk"
});
const dayFormat = new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Krasnoyarsk"});
const storageKey = "krasnoyarsk.lead-desk.v1";
const pageSize = 12;
const byId = id => document.getElementById(id);
const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const leadIndex = new Map(leads.map(lead => [lead.id, lead]));
const emptyEntry = {status:"new", notes:"", callback:"", events:[]};
const dialog = byId("lead-dialog");
let activeLead;
let page = 1;
let scoreDescending = true;
let journal = {};

function showMessage(message) {
  byId("message").textContent = message;
  byId("message").hidden = !message;
}

function validCallback(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value + ":00+07:00"));
}

function cleanJournal(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid journal");
  return Object.fromEntries(Object.entries(data).filter(([id, entry]) =>
    leadIndex.has(id) && entry && Object.hasOwn(statuses, entry.status)
  ).map(([id, entry]) => [id, {
    status: entry.status,
    callback: entry.status === "later" && validCallback(entry.callback) ? entry.callback : "",
    notes: typeof entry.notes === "string" ? entry.notes.slice(0, 4000) : "",
    events: Array.isArray(entry.events) ? entry.events.filter(event => event &&
      Object.hasOwn(statuses, event.status) && Number.isFinite(Date.parse(event.at))).slice(0, 100) : []
  }]));
}

try {
  journal = cleanJournal(JSON.parse(localStorage.getItem(storageKey) || "{}"));
} catch {
  showMessage("Журнал не удалось прочитать. Можно восстановить его из резервной копии.");
}

function persist(data) {
  journal = data;
  try {
    localStorage.setItem(storageKey, JSON.stringify(journal));
    showMessage("Журнал сохранён в этом браузере.");
  } catch {
    showMessage("Браузер не сохранил журнал. Скачайте резервную копию перед закрытием страницы.");
  }
}

const entryFor = lead => journal[lead.id] || emptyEntry;
const dueBy = (entry, today) => entry.status === "later" && entry.callback && entry.callback.slice(0,10) <= today;
const readableCallback = callback => dateFormat.format(new Date(callback + ":00+07:00"));

function formatPhone(phone) {
  return phone.replace(/^(\+7)(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3-$4-$5");
}

function link(text, href, className) {
  const element = make("a", text, className);
  element.href = href;
  if (href.startsWith("http")) {
    element.target = "_blank";
    element.rel = "noopener noreferrer";
  }
  return element;
}

function addOptions(select, options) {
  for (const [value, label] of Object.entries(options)) select.add(new Option(label, value));
}

function showCallback() {
  const later = byId("lead-status").value === "later";
  byId("callback-field").hidden = !later;
}

function openLead(lead, status) {
  activeLead = lead;
  const entry = entryFor(lead);
  byId("lead-title").textContent = lead.name;
  byId("lead-category").textContent = categories[lead.category];
  byId("lead-address").textContent = lead.address;
  byId("lead-address").hidden = !lead.address;
  byId("lead-signal").textContent = lead.signal;
  byId("lead-question").textContent = lead.question;
  byId("lead-assessment").open = false;
  byId("lead-score").textContent = scoreFor(lead) + " / 100 баллов · оценка по критериям";
  byId("lead-criteria").replaceChildren(...Object.entries(criteria).map(([key,[label,points]]) => {
    const item = make("li");
    const top = make("div", "", "criterion-top");
    const criterion = lead.assessment[key];
    const state = criterion?.state || "unknown";
    const marks = {yes:"+" + points, no:"0", unknown:"Нет данных"};
    top.append(make("strong", label), make("span", marks[state], "criterion-" + state));
    item.append(top);
    if (criterion?.why) item.append(make("p", criterion.why, "meta"));
    if (criterion?.source) item.append(link("Источник", criterion.source, "table-link"));
    return item;
  }));
  byId("lead-status").value = status || entry.status;
  byId("callback").value = entry.callback;
  byId("notes").value = entry.notes;
  const links = lead.phones.map(phone => link(formatPhone(phone), "tel:" + phone, "phone"));
  if (lead.vk) links.push(link("ВК", lead.vk));
  if (lead.website) links.push(link("Сайт", lead.website));
  links.push(link("Публичная карточка", lead.source));
  byId("lead-links").replaceChildren(...links);
  const profileDetails = byId("lead-profiles");
  profileDetails.hidden = !lead.verification;
  profileDetails.open = false;
  if (lead.verification) {
    byId("lead-site-note").textContent = lead.verification.note;
    byId("lead-profile-list").replaceChildren(...lead.verification.profiles.map(profile => {
      const item = make("li");
      item.append(link(profile.label, profile.url, "table-link"));
      if (profile.note) item.append(make("p", profile.note, "meta"));
      return item;
    }));
  }
  byId("history").hidden = !entry.events.length;
  byId("history-list").replaceChildren(...entry.events.map(event => make("li",
    dateFormat.format(new Date(event.at)) + " · " + statuses[event.status])));
  showCallback();
  dialog.showModal();
  if (status === "later") byId("callback").focus();
}

function updateEntry(lead, values) {
  const previous = entryFor(lead);
  const events = previous.status === values.status ? previous.events : [
    {status:values.status, at:new Date().toISOString()}, ...previous.events
  ].slice(0, 100);
  persist({...journal, [lead.id]: {...values, events}});
  render();
}

function buildRow(lead) {
  const entry = entryFor(lead);
  const row = make("tr");
  const company = make("td");
  const title = make("button", lead.name, "company");
  title.type = "button";
  title.addEventListener("click", () => openLead(lead));
  company.append(title, make("span", categories[lead.category], "meta tag"));
  if (lead.address) company.append(make("span", lead.address, "meta"));

  const contacts = make("td");
  contacts.append(link(formatPhone(lead.phones[0]), "tel:" + lead.phones[0], "phone"));
  const contactLinks = make("div", "", "links");
  if (lead.vk) contactLinks.append(link("ВК", lead.vk));
  else contactLinks.append(make("span", "ВК не найден", "meta"));
  contactLinks.append(link("Источник", lead.source));
  contacts.append(contactLinks);

  const hook = make("td", "", "hook");
  hook.append(make("strong", lead.signal), make("p", lead.question, "meta"));
  const scoreCell = make("td");
  const scoreButton = make("button", String(scoreFor(lead)), "score number");
  scoreButton.type = "button";
  scoreButton.setAttribute("aria-label", "Оценка " + lead.name + " · " + scoreFor(lead) + " из 100 баллов");
  scoreButton.addEventListener("click", () => {
    openLead(lead);
    byId("lead-assessment").open = true;
    byId("lead-score").focus();
  });
  scoreCell.append(scoreButton);

  const progress = make("td");
  const selector = make("select", "", "status");
  addOptions(selector, statuses);
  selector.value = entry.status;
  selector.dataset.status = entry.status;
  selector.setAttribute("aria-label", "Статус звонка · " + lead.name);
  selector.addEventListener("change", () => {
    const status = selector.value;
    if (status === "later") {
      selector.value = entry.status;
      openLead(lead, "later");
      return;
    }
    updateEntry(lead, {status, notes:entry.notes, callback:""});
    const replacement = Array.from(byId("rows").querySelectorAll(".status")).find(item =>
      item.getAttribute("aria-label") === selector.getAttribute("aria-label"));
    (replacement || byId("state")).focus({preventScroll:true});
  });
  progress.append(selector);
  if (entry.status === "later") {
    const callback = make("button", entry.callback ? readableCallback(entry.callback) : "Назначить время", "callback-button number");
    callback.type = "button";
    callback.addEventListener("click", () => openLead(lead, "later"));
    progress.append(callback);
  }
  if (entry.notes) progress.append(make("span", "Есть заметка", "meta"));
  row.append(company, contacts, hook, scoreCell, progress);
  return row;
}

function render() {
  const today = dayFormat.format(new Date());
  const search = byId("query").value.trim().toLocaleLowerCase("ru");
  const digits = search.replace(/\D/g, "");
  const category = byId("category").value;
  const status = byId("state").value;
  const onlyVk = byId("only-vk").checked;
  const websiteFilter = byId("website-filter").value;
  const entries = leads.map(entryFor);
  const fresh = entries.filter(entry => entry.status === "new").length;
  byId("total").textContent = leads.length;
  byId("fresh").textContent = fresh;
  byId("called").textContent = leads.length - fresh;
  byId("due").textContent = entries.filter(entry => dueBy(entry, today)).length;
  document.querySelectorAll("[data-view]").forEach(button =>
    button.setAttribute("aria-pressed", String(button.dataset.view === status)));

  const filtered = leads.filter(lead => {
    const entry = entryFor(lead);
    if (category && lead.category !== category || onlyVk && !lead.vk) return false;
    if (websiteFilter === "priority" && !(lead.verification?.state === "missing" && lead.verification.vkActive)) return false;
    if (websiteFilter && websiteFilter !== "priority" && (lead.verification?.state || "unknown") !== websiteFilter) return false;
    if (status === "due" && !dueBy(entry, today)) return false;
    if (status === "done" && entry.status === "new") return false;
    if (Object.hasOwn(statuses, status) && entry.status !== status) return false;
    const text = (lead.name + " " + lead.address + " " + lead.vk).toLocaleLowerCase("ru");
    return !search || text.includes(search) || digits.length >= 3 && lead.phones.some(phone => phone.includes(digits));
  });
  if (status === "later" || status === "due") filtered.sort((a, b) =>
    (entryFor(a).callback || "9999").localeCompare(entryFor(b).callback || "9999"));
  else filtered.sort((a,b) => (scoreDescending ? scoreFor(b) - scoreFor(a) : scoreFor(a) - scoreFor(b))
    || Number(Boolean(b.verification?.vkActive)) - Number(Boolean(a.verification?.vkActive))
    || Number(Boolean(b.vk)) - Number(Boolean(a.vk)) || a.name.localeCompare(b.name, "ru"));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  page = Math.min(page, pages);
  byId("count").textContent = "Показано " + filtered.length + " из " + leads.length;
  byId("rows").replaceChildren(...filtered.slice((page - 1) * pageSize, page * pageSize).map(buildRow));
  byId("empty").hidden = filtered.length > 0;
  byId("previous").disabled = page <= 1;
  byId("next").disabled = page >= pages;
  byId("page").textContent = page + " / " + pages;
}

addOptions(byId("category"), categories);
addOptions(byId("lead-status"), statuses);
byId("score-sort").addEventListener("click", () => {
  scoreDescending = !scoreDescending;
  const button = byId("score-sort");
  button.textContent = scoreDescending ? "Баллы ↓" : "Баллы ↑";
  button.closest("th").setAttribute("aria-sort", scoreDescending ? "descending" : "ascending");
  page = 1;
  render();
});
for (const id of ["query", "category", "state", "only-vk", "website-filter"]) {
  byId(id).addEventListener(id === "query" ? "input" : "change", () => {
    page = 1;
    render();
  });
}
for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => {
    byId("state").value = button.dataset.view;
    page = 1;
    render();
    byId("board-title").scrollIntoView({block:"nearest"});
  });
}
for (const [id, increment] of [["previous",-1],["next",1]]) {
  byId(id).addEventListener("click", () => {
    page += increment;
    render();
    byId("board-title").scrollIntoView({block:"start"});
  });
}
byId("lead-status").addEventListener("change", showCallback);
for (const id of ["close","cancel"]) byId(id).addEventListener("click", () => dialog.close());
byId("lead-form").addEventListener("submit", event => {
  event.preventDefault();
  const status = byId("lead-status").value;
  const callback = byId("callback").value;
  const lead = activeLead;
  dialog.close();
  updateEntry(lead, {status, notes:byId("notes").value, callback:status === "later" && validCallback(callback) ? callback : ""});
  const replacement = Array.from(byId("rows").querySelectorAll(".company")).find(item => item.textContent === lead.name);
  (replacement || byId("state")).focus({preventScroll:true});
});

byId("export").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({version:1, journal}, null, 2)], {type:"application/json"}));
  const anchor = make("a");
  anchor.href = url;
  anchor.download = "zhurnal-obzvona-" + dayFormat.format(new Date()) + ".json";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  document.querySelector(".backup").open = false;
});
byId("import").addEventListener("click", () => byId("backup-file").click());
byId("backup-file").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    if (backup.version !== 1) throw new Error("Invalid version");
    const imported = cleanJournal(backup.journal);
    persist({...imported, ...journal});
    render();
  } catch {
    showMessage("Файл не прочитан. Выберите резервную копию журнала в формате JSON.");
  }
  event.target.value = "";
  document.querySelector(".backup").open = false;
});
window.addEventListener("storage", event => {
  if (event.key !== storageKey) return;
  try {
    journal = cleanJournal(JSON.parse(event.newValue || "{}"));
    render();
  } catch {
    showMessage("Обновлённый журнал не удалось прочитать.");
  }
});
render();

const canvas = byId("signal");
const context = canvas.getContext("2d");
if (context) {
  const hero = document.querySelector(".hero");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let offset = [0, 0];
  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const resolution = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(width * resolution) || canvas.height !== Math.round(height * resolution)) {
      canvas.width = Math.round(width * resolution);
      canvas.height = Math.round(height * resolution);
    }
    context.setTransform(resolution,0,0,resolution,0,0);
    context.clearRect(0,0,width,height);
    const centerX = width * .62 + offset[0] * 30;
    const centerY = height * .48 + offset[1] * 19;
    const length = Math.min(width * .43, height * 1.02);
    context.save();
    context.translate(centerX, centerY);
    context.rotate(-.27);
    for (let ring = 1; ring <= 9; ring++) {
      const radius = length * ring / 9;
      context.beginPath();
      context.strokeStyle = "rgba(198,240,128," + (.25 - ring * .016) + ")";
      context.ellipse(0, 0, radius, radius * .44, 0, 0, Math.PI * 2);
      context.stroke();
    }
    for (let point = 0; point < 28; point++) {
      const angle = point * 2.4;
      const radius = length * (.3 + (point * 7 % 23) / 34);
      context.beginPath();
      context.fillStyle = point % 4 === 0 ? "#ddf990" : "#b9ed8070";
      context.arc(Math.cos(angle) * radius, Math.sin(angle) * radius * .44, point % 4 === 0 ? 2 : 1, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
  new ResizeObserver(draw).observe(canvas);
  hero.addEventListener("pointermove", event => {
    if (motion.matches) return;
    const bounds = hero.getBoundingClientRect();
    offset = [(event.clientX - bounds.left) / bounds.width - .5, (event.clientY - bounds.top) / bounds.height - .5];
    hero.style.setProperty("--glow-x", 78 + offset[0] * 18 + "%");
    hero.style.setProperty("--glow-y", 38 + offset[1] * 22 + "%");
    draw();
  });
  hero.addEventListener("pointerleave", () => {
    offset = [0, 0];
    hero.style.removeProperty("--glow-x");
    hero.style.removeProperty("--glow-y");
    draw();
  });
}
