"use strict";

const seedLeads = window.LEADS;
let leads = seedLeads;
const categories = {
  furniture: "Кухни и мебель", houses: "Строительство домов", renovation: "Ремонт квартир",
  ceilings: "Натяжные потолки", dental: "Стоматологии", auto: "Автосервисы",
  coffee: "Кофейни", beauty: "Салоны красоты", barber: "Барбершопы"
};
const sharedManualCategories = ["furniture", "houses", "renovation", "ceilings", "dental", "auto"];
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
const catalogKey = "krasnoyarsk.lead-desk.catalog";
const roomKey = "krasnoyarsk.lead-desk.room";
const syncUrl = "https://krasnoyarsk-lead-desk-sync.velvetwombat16.chatgpt.site/journal";
const invitationPattern = /^[A-Za-z0-9_-]{43}$/;
const pageSize = 12;
const byId = id => document.getElementById(id);
const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const seedIndex = new Map(seedLeads.map(lead => [lead.id, lead]));
const emptyEntry = {status:"new", notes:"", callback:"", events:[]};
const dialog = byId("lead-dialog");
let activeLead;
let activeBase;
let page = 1;
let scoreDescending = true;
let journal = {};
let catalog = {custom:{}, deleted:{}};
let roomToken = "";
let roomVersion = -1;
let refreshing = false;
let writing = false;

function feedback(id, message) {
  const field = byId(id);
  field.textContent = message;
  field.hidden = !message;
}

function showMessage(message) {
  feedback("message", message);
}

function validCallback(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value + ":00+07:00"));
}

function cleanJournal(data, custom = catalog.custom) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid journal");
  return Object.fromEntries(Object.entries(data).filter(([id, entry]) =>
    (seedIndex.has(id) || Object.hasOwn(custom, id)) && entry && Object.hasOwn(statuses, entry.status)
  ).map(([id, entry]) => [id, {
    status: entry.status,
    callback: entry.status === "later" && validCallback(entry.callback) ? entry.callback : "",
    notes: typeof entry.notes === "string" ? entry.notes.slice(0, 4000) : "",
    events: Array.isArray(entry.events) ? entry.events.filter(event => event &&
      Object.hasOwn(statuses, event.status) && Number.isFinite(Date.parse(event.at))).slice(0, 100) : []
  }]));
}

function normalizeVk(value) {
  if (!value) return "";
  const url = new URL(value);
  if (url.protocol !== "https:" || !/^(?:www\.)?vk\.(?:com|ru)$/.test(url.host)
      || url.username || url.password || !/^\/[a-z\d_.-]+\/?$/i.test(url.pathname)) throw new Error();
  return url.origin + url.pathname.replace(/\/$/, "");
}

function cleanCatalog(data) {
  const custom = {};
  const deleted = {};
  for (const [id, lead] of Object.entries(data.custom ?? {}).slice(0, 250)) {
    if (!/^custom-[0-9a-f-]{36}$/.test(id) || typeof lead?.name !== "string"
        || !lead.name.trim() || !Object.hasOwn(categories, lead.category) || !/^\+7\d{10}$/.test(lead.phones?.[0])) continue;
    let vk = "";
    try { vk = normalizeVk(lead.vk); } catch { continue; }
    custom[id] = {id, name:lead.name.slice(0,160), category:lead.category, phones:[lead.phones[0]], vk,
      address:String(lead.address ?? "").slice(0,250), signal:String(lead.signal ?? "").slice(0,600), question:"", assessment:{}};
  }
  for (const [id, hidden] of Object.entries(data.deleted ?? {}).slice(0, 500)) {
    if (hidden === true && (seedIndex.has(id) || /^custom-[0-9a-f-]{36}$/.test(id))) deleted[id] = true;
  }
  return {custom, deleted};
}

function applyState(data) {
  catalog = cleanCatalog(data);
  journal = cleanJournal(data.entries, catalog.custom);
  leads = [...seedLeads, ...Object.values(catalog.custom)].filter(lead => !Object.hasOwn(catalog.deleted, lead.id));
}

function readLocal() {
  const original = JSON.parse(localStorage.getItem(storageKey) || "{}");
  const stored = JSON.parse(localStorage.getItem(catalogKey) || "{}");
  return {...stored, entries:stored.entries ?? original};
}

function loadLocal() {
  try {
    applyState(readLocal());
  } catch {
    showMessage("Журнал не удалось прочитать. Можно восстановить его из резервной копии.");
    applyState({entries:{}});
  }
}

function persist(data) {
  applyState(data);
  try {
    localStorage.setItem(catalogKey, JSON.stringify({...catalog, entries:journal}));
    showMessage("Журнал сохранён в этом браузере.");
  } catch {
    showMessage("Браузер не сохранил журнал. Скачайте резервную копию перед закрытием страницы.");
  }
}

function copyOfState() {
  return {entries:{...journal}, custom:{...catalog.custom}, deleted:{...catalog.deleted}};
}

function setRoomMode(state, label) {
  byId("sync-mode").textContent = label;
  byId("sync-mode").dataset.connected = String(state === "shared");
  byId("share-room").textContent = roomToken ? "Пригласить друга" : "Подключить общий журнал";
  byId("leave-room").hidden = !roomToken;
  byId("transfer").hidden = state !== "shared";
}

async function requestRoom(token, action) {
  const headers = {Authorization:"Bearer " + token};
  if (action) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(syncUrl, {
      method:action ? "POST" : "GET",
      headers,
      body:action ? JSON.stringify(action) : undefined,
      cache:"no-store",
      signal:AbortSignal.timeout(12000)
    });
  } catch {
    throw new Error("Связь с общим журналом прервалась. Повторите попытку.");
  }
  let data;
  try { data = await response.json(); } catch { throw new Error("Общий журнал временно недоступен."); }
  if (!response.ok) {
    const error = new Error(data.error ?? "Не удалось сохранить изменения.");
    error.remote = data;
    throw error;
  }
  if (!Number.isSafeInteger(data.version) || !data.snapshot) throw new Error("Общий журнал временно недоступен.");
  return data;
}

function acceptRoom(data) {
  if (!data?.snapshot || data.version <= roomVersion) return;
  applyState(data.snapshot);
  roomVersion = data.version;
  render();
}

async function connectRoom(token) {
  if (!invitationPattern.test(token)) throw new Error("Вставьте полную ссылку-приглашение.");
  if (writing) throw new Error("Дождитесь сохранения текущих изменений.");
  writing = true;
  syncControls();
  setRoomMode("loading", "Подключаем общий журнал…");
  try {
    const data = await requestRoom(token);
    roomToken = token;
    roomVersion = -1;
    try { localStorage.setItem(roomKey, token); } catch { /* Понадобится снова открыть приглашение. */ }
    acceptRoom(data);
    setRoomMode("shared", "Общий журнал · синхронизирован");
    showMessage("");
  } catch (error) {
    setRoomMode("offline", roomToken ? "Общий журнал · нет связи" : "Личный журнал · в этом браузере");
    throw error;
  } finally {
    writing = false;
    syncControls();
  }
}

async function refreshRoom() {
  if (!roomToken || refreshing || writing || document.hidden) return;
  const token = roomToken;
  refreshing = true;
  try {
    const data = await requestRoom(token);
    if (token !== roomToken) return;
    acceptRoom(data);
    setRoomMode("shared", "Общий журнал · синхронизирован");
  } catch {
    if (token === roomToken) setRoomMode("offline", "Общий журнал · нет связи");
  } finally {
    refreshing = false;
  }
}

function syncControls() {
  for (const selector of document.querySelectorAll(".status, #add-company, #share-room, #leave-room, #transfer, #delete-company, form [type=submit]")) {
    selector.disabled = writing;
  }
}

async function sendRoom(action) {
  if (writing) throw new Error("Дождитесь сохранения текущих изменений.");
  if (roomVersion < 0) throw new Error("Дождитесь подключения к общему журналу.");
  writing = true;
  syncControls();
  try {
    const data = await requestRoom(roomToken, action);
    acceptRoom(data);
    setRoomMode("shared", "Общий журнал · синхронизирован");
    showMessage("Изменения сохранены в общем журнале.");
  } catch (error) {
    acceptRoom(error.remote);
    if (!error.remote) setRoomMode("offline", "Общий журнал · нет связи");
    throw error;
  } finally {
    writing = false;
    syncControls();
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
  activeBase = entry;
  feedback("lead-error", "");
  byId("lead-title").textContent = lead.name;
  byId("lead-category").textContent = categories[lead.category];
  byId("lead-address").textContent = lead.address;
  byId("lead-address").hidden = !lead.address;
  byId("lead-signal").textContent = lead.signal;
  byId("lead-question").textContent = lead.question;
  byId("lead-assessment").open = false;
  byId("lead-score").textContent = lead.source ? scoreFor(lead) + " / 100 баллов · оценка по критериям" : "Оценка не заполнена";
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
  if (lead.offer) links.push(link("Предложение сайта", "./pages/" + lead.id + "/"));
  if (lead.vk) links.push(link("ВК", lead.vk));
  if (lead.website) links.push(link("Сайт", lead.website));
  if (lead.source) links.push(link("Публичная карточка", lead.source));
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

async function updateEntry(lead, values, base) {
  if (!leads.some(item => item.id === lead.id)) throw new Error("Компания уже удалена.");
  const patch = {};
  if (values.notes !== base.notes) patch.notes = values.notes;
  if (values.status !== base.status || values.callback !== base.callback) {
    patch.status = values.status;
    patch.callback = values.callback;
  }
  if (Object.keys(patch).length === 0) return;
  if (roomToken) {
    await sendRoom({type:"edit", id:lead.id, values:patch, base});
    return;
  }
  const previous = entryFor(lead);
  const next = {...previous, ...patch};
  const events = previous.status === next.status ? previous.events : [
    {status:next.status, at:new Date().toISOString()}, ...previous.events
  ].slice(0, 100);
  const data = copyOfState();
  data.entries[lead.id] = {...next, events};
  persist(data);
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
  else contactLinks.append(make("span", lead.source ? "ВК не найден" : "ВК не указан", "meta"));
  if (lead.source) contactLinks.append(link("Источник", lead.source));
  contacts.append(contactLinks);

  const hook = make("td", "", "hook");
  hook.append(make("strong", lead.signal), make("p", lead.question, "meta"));
  const scoreCell = make("td");
  const scoreButton = make("button", lead.source ? String(scoreFor(lead)) : "—", "score number");
  scoreButton.type = "button";
  scoreButton.setAttribute("aria-label", lead.name + " · " + (lead.source ? scoreFor(lead) + " из 100 баллов" : "оценка не заполнена"));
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
  selector.addEventListener("change", async () => {
    const status = selector.value;
    if (status === "later") {
      selector.value = entry.status;
      openLead(lead, "later");
      return;
    }
    try {
      await updateEntry(lead, {status, notes:entry.notes, callback:""}, entry);
    } catch (error) {
      selector.value = entryFor(lead).status;
      showMessage(error.message);
    }
    const replacement = Array.from(byId("rows").querySelectorAll(".status")).find(item =>
      item.getAttribute("aria-label") === selector.getAttribute("aria-label"));
    (replacement || byId("state")).focus({preventScroll:true});
  });
  progress.append(selector);
  selector.disabled = writing;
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
  const batch = byId("lead-batch").value;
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
    if (batch === "offer" && !lead.offer) return false;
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
for (const id of ["query", "category", "state", "only-vk", "website-filter", "lead-batch"]) {
  byId(id).addEventListener(id === "query" ? "input" : "change", () => {
    if (id === "lead-batch" && byId(id).value && !scoreDescending) byId("score-sort").click();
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
byId("lead-form").addEventListener("submit", async event => {
  event.preventDefault();
  const status = byId("lead-status").value;
  const callback = byId("callback").value;
  const lead = activeLead;
  const values = {status, notes:byId("notes").value, callback:status === "later" && validCallback(callback) ? callback : ""};
  feedback("lead-error", "");
  try {
    await updateEntry(lead, values, activeBase);
  } catch (error) {
    if (error.remote?.snapshot && leads.some(item => item.id === lead.id)) {
      const current = entryFor(lead);
      if (values.notes === activeBase.notes) byId("notes").value = current.notes;
      if (values.status === activeBase.status && values.callback === activeBase.callback) {
        byId("lead-status").value = current.status;
        byId("callback").value = current.callback;
        showCallback();
      }
      activeBase = current;
      feedback("lead-error", error.message + " Ваши правки остались в форме. Нажмите «Сохранить», если хотите применить их.");
      return;
    }
    feedback("lead-error", error.message);
    return;
  }
  dialog.close();
  const replacement = Array.from(byId("rows").querySelectorAll(".company")).find(item => item.textContent === lead.name);
  (replacement || byId("state")).focus({preventScroll:true});
});

const addDialog = byId("add-dialog");
byId("add-company").addEventListener("click", () => {
  byId("add-form").reset();
  const niche = byId("company-category");
  niche.replaceChildren();
  addOptions(niche, roomToken ? Object.fromEntries(sharedManualCategories.map(key => [key, categories[key]])) : categories);
  feedback("add-error", "");
  addDialog.showModal();
});
byId("add-close").addEventListener("click", () => addDialog.close());
let addId;
addDialog.addEventListener("close", () => { addId = undefined; });
byId("add-form").addEventListener("submit", async event => {
  event.preventDefault();
  const name = byId("company-name").value.trim();
  const digits = byId("company-phone").value.replace(/\D/g, "");
  if (!name || !/^[78]\d{10}$/.test(digits)) {
    feedback("add-error", "Введите название и российский номер из 11 цифр.");
    return;
  }
  let vk;
  try {
    vk = normalizeVk(byId("company-vk").value.trim());
  } catch {
    feedback("add-error", "Укажите прямую ссылку на сообщество ВК.");
    return;
  }
  const id = addId ??= "custom-" + crypto.randomUUID();
  const lead = {
    id, name, category:byId("company-category").value, phones:["+7" + digits.slice(1)], vk,
    address:byId("company-address").value.trim(), signal:byId("company-signal").value.trim(), question:"", assessment:{}
  };
  try {
    if (roomToken) await sendRoom({type:"add", id, lead});
    else {
      if (Object.keys(catalog.custom).length >= 250) throw new Error("Достигнут предел добавленных компаний.");
      const data = copyOfState();
      data.custom[id] = lead;
      persist(data);
    }
    byId("query").value = lead.name;
    byId("category").value = "";
    byId("state").value = "all";
    byId("only-vk").checked = false;
    byId("website-filter").value = "";
    byId("lead-batch").value = "";
    page = 1;
    render();
    addDialog.close();
    addId = undefined;
  } catch (error) {
    feedback("add-error", error.message);
  }
});

byId("delete-company").addEventListener("click", async () => {
  const lead = activeLead;
  const location = roomToken ? "из общего журнала у обоих участников" : "из личного журнала";
  if (!window.confirm("Удалить «" + lead.name + "» " + location + " вместе с заметкой и историей звонков?")) return;
  try {
    if (roomToken) await sendRoom({type:"delete", id:lead.id});
    else {
      const data = copyOfState();
      delete data.custom[lead.id];
      delete data.entries[lead.id];
      data.deleted[lead.id] = true;
      persist(data);
      render();
    }
    dialog.close();
    byId("query").focus();
  } catch (error) {
    feedback("lead-error", error.message);
  }
});

byId("export").addEventListener("click", () => {
  const backup = {version:2, journal, ...catalog};
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], {type:"application/json"}));
  const anchor = make("a");
  anchor.href = url;
  anchor.download = "zhurnal-obzvona-" + dayFormat.format(new Date()) + ".json";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  document.querySelector(".backup").open = false;
});
byId("import").addEventListener("click", () => byId("backup-file").click());
async function importState(data) {
  const imported = cleanCatalog(data);
  const entries = cleanJournal(data.entries, {...imported.custom, ...catalog.custom});
  if (roomToken) {
    await sendRoom({type:"import", data:{entries, custom:imported.custom}});
  } else {
    const deleted = {...imported.deleted, ...catalog.deleted};
    const custom = {...imported.custom, ...catalog.custom};
    const merged = {...entries, ...journal};
    for (const id of Object.keys(deleted)) {
      delete custom[id];
      delete merged[id];
    }
    persist({entries:merged, custom, deleted});
    render();
  }
}

byId("backup-file").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  let backup;
  try { backup = JSON.parse(await file.text()); } catch { /* Показываем ошибку формата ниже. */ }
  if (![1, 2].includes(backup?.version) || !backup.journal || Array.isArray(backup.journal)
      || typeof backup.journal !== "object") {
    showMessage("Файл не прочитан. Выберите резервную копию журнала в формате JSON.");
  } else {
    try { await importState({entries:backup.journal, custom:backup.custom, deleted:backup.deleted}); }
    catch (error) { showMessage(error.message); }
  }
  event.target.value = "";
  document.querySelector(".backup").open = false;
});
byId("transfer").addEventListener("click", async () => {
  if (!roomToken || !window.confirm("Добавить личные записи и компании в общий журнал? Их увидят участники. Текущие общие записи сохранятся.")) return;
  document.querySelector(".backup").open = false;
  try { await importState(readLocal()); }
  catch { showMessage("Не удалось перенести личные записи. Попробуйте ещё раз."); }
});

const roomDialog = byId("room-dialog");
function invitation(token) {
  const url = new URL(location.pathname, location.origin);
  url.hash = "room=" + token;
  return url.href;
}

byId("share-room").addEventListener("click", () => {
  const input = byId("room-link");
  input.value = roomToken ? invitation(roomToken) : "";
  input.readOnly = Boolean(roomToken);
  byId("room-submit").textContent = roomToken ? "Скопировать ссылку" : "Подключиться";
  feedback("room-error", roomToken ? "Откройте ссылку на другом устройстве или отправьте её другу." : "");
  roomDialog.showModal();
  if (roomToken) input.select();
});
byId("room-close").addEventListener("click", () => roomDialog.close());
byId("room-form").addEventListener("submit", async event => {
  event.preventDefault();
  const input = byId("room-link");
  if (roomToken) {
    try {
      await navigator.clipboard.writeText(input.value);
      feedback("room-error", "Приглашение скопировано.");
    } catch {
      input.select();
      feedback("room-error", "Ссылка выделена. Скопируйте её.");
    }
    return;
  }
  try {
    const url = new URL(input.value);
    const token = new URLSearchParams(url.hash.slice(1)).get("room") || "";
    await connectRoom(token);
    roomDialog.close();
  } catch (error) {
    feedback("room-error", error.message);
  }
});
byId("leave-room").addEventListener("click", () => {
  if (dialog.open || addDialog.open || writing) return;
  try { localStorage.removeItem(roomKey); } catch { /* Режим переключится в текущей вкладке. */ }
  roomToken = "";
  roomVersion = -1;
  showMessage("");
  loadLocal();
  setRoomMode("local", "Личный журнал · в этом браузере");
  render();
});

window.addEventListener("storage", event => {
  if (roomToken || ![storageKey, catalogKey].includes(event.key)) return;
  loadLocal();
  render();
});
const incomingToken = new URLSearchParams(location.hash.slice(1)).get("room");
if (incomingToken !== null) history.replaceState(null, "", location.pathname + location.search);
const selection = new URLSearchParams(location.search).get("leads");
if (selection === "vk") byId("lead-batch").value = "offer";
if (selection === "no-site") byId("website-filter").value = "missing";
try { roomToken = localStorage.getItem(roomKey) || ""; } catch { /* Приглашение действует в текущей вкладке. */ }
if (!invitationPattern.test(roomToken)) roomToken = "";
if (!roomToken) loadLocal();
setRoomMode("local", "Личный журнал · в этом браузере");
render();
if (incomingToken !== null || roomToken) {
  connectRoom(incomingToken ?? roomToken).catch(error => {
    showMessage(error.message);
    if (incomingToken !== null && roomToken) refreshRoom();
  });
}
window.addEventListener("focus", refreshRoom);
document.addEventListener("visibilitychange", refreshRoom);
window.setInterval(refreshRoom, 4000);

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
