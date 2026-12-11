import {writeFileSync, mkdirSync, readFileSync, readdirSync, rmSync, existsSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const leadsSource = readFileSync(resolve(root, "../leads.js"), "utf8");
const additionalFile = process.argv[2] === "--add" ? process.argv[3] : null;
if (process.argv[2] && !additionalFile) throw new Error("Usage: node pages/build.mjs [--add path/to/leads.json]");
const leads = additionalFile
  ? JSON.parse(readFileSync(resolve(additionalFile), "utf8"))
  : JSON.parse(leadsSource.match(/^window\.LEADS\s*=\s*(\[[\s\S]*\]);\s*$/)[1]).filter(lead => lead.offer);
const generic = (label,title,form,intro,field,placeholder,section,rows) => ({
  label,title,form,intro,detail:field,placeholder,section,rows,
  description:"Адрес, контакты и форма для подготовки обращения.",
  fields:rows.map(([name])=>name)
});
const types = {
  furniture: generic("Кухни и мебель","Мебель на заказ в Красноярске","Запросить расчёт",
    "Укажите, какую мебель планируете заказать, и добавьте ориентировочные размеры.","Размеры и пожелания","Например, кухня вдоль стены 3 м","Мебель и расчёт",[
      ["Кухня на заказ","Размеры, планировка и материалы","Запросить расчёт"],
      ["Шкаф и хранение","Размеры ниши, количество секций и наполнение","Обсудить проект"],
      ["Замер","Желаемая дата и время выезда","Уточнить время"]
    ]),
  houses: generic("Строительство домов","Строительство домов в Красноярске","Обсудить проект",
    "Коротко опишите дом, участок и предполагаемые сроки.","Площадь и пожелания","Например, одноэтажный дом 100 м²","Проект и смета",[
      ["Проект дома","Площадь, этажность и состав помещений","Описать проект"],
      ["Смета","Материал, комплектация и стоимость","Запросить расчёт"],
      ["Участок","Расположение, подъезд и коммуникации","Уточнить детали"]
    ]),
  renovation: generic("Ремонт квартир","Ремонт и отделка в Красноярске","Запросить смету",
    "Укажите площадь, тип ремонта и удобное время для разговора.","Площадь и объём работ","Например, квартира 56 м², ремонт под ключ","Работы и смета",[
      ["Ремонт квартиры","Площадь, состояние и объём отделки","Запросить смету"],
      ["Отдельное помещение","Кухня, санузел или другое помещение","Описать работы"],
      ["Замер","Желаемые сроки и условия выезда","Уточнить время"]
    ]),
  ceilings: generic("Натяжные потолки","Натяжные потолки в Красноярске","Запросить замер",
    "Укажите площадь помещения и пожелания к освещению.","Площадь и пожелания","Например, две комнаты и трековый свет","Потолки и замер",[
      ["Расчёт потолка","Площадь, количество комнат и материал","Запросить расчёт"],
      ["Освещение","Точки света и пожелания к светильникам","Уточнить варианты"],
      ["Замер","Адрес объекта и желаемая дата","Уточнить время"]
    ]),
  dental: generic("Стоматология","Стоматология в Красноярске","Уточнить запись",
    "Выберите общий вопрос. Медицинские данные здесь не нужны.","Организационный вопрос","Например, удобно приехать вечером","Приём и консультации",[
      ["Первичный приём","Желаемая дата и время визита","Уточнить запись"],
      ["Услуги","Направления работы клиники и стоимость","Уточнить перечень"],
      ["Контакты","Адрес и телефон администратора","Связаться"]
    ]),
  auto: generic("Автосервис","Обслуживание автомобилей в Красноярске","Запросить запись",
    "Укажите марку автомобиля, вопрос и удобное время для визита.","Марка и модель","Например, Toyota Camry, нужна диагностика","Услуги и запись",[
      ["Диагностика","Проверка автомобиля и обсуждение дальнейших работ","Описать задачу"],
      ["Обслуживание","Перечень работ, доступное время и стоимость","Запросить расчёт"],
      ["Запись в сервис","Желаемая дата и время визита","Уточнить запись"]
    ]),
  coffee: {
    label: "Кофейня", title: "Кофейня в Красноярске",
    description: "Адрес, контакты и удобный способ уточнить меню перед визитом.",
    form: "Уточнить перед визитом",
    intro: "Выберите, что хотите узнать, и соберите текст обращения.",
    fields: ["Меню и напитки", "Заказ к определённому времени", "Вопрос о визите"],
    detail: "Короткий вопрос", placeholder: "Например, можно ли заказать кофе с собой?",
    section: "Меню и визит",
    rows: [
      ["Меню","Актуальные напитки, сезонные позиции и цены", "Уточнить меню"],
      ["Заказ с собой","Напитки и самовывоз к удобному времени", "Уточнить возможность"],
      ["Как найти","Адрес кофейни и маршрут на карте", "Открыть карту"]
    ]
  },
  beauty: {
    label: "Салон красоты", title: "Салон красоты в Красноярске",
    description: "Выберите, что хотите уточнить, и подготовьте вопрос о визите.",
    form: "Запросить запись",
    intro: "Выберите тему и укажите удобное время для визита.",
    fields: ["Подобрать услугу", "Уточнить стоимость", "Узнать свободное время"],
    detail: "Пожелания", placeholder: "Например, хочу подобрать время после работы",
    section: "Услуги и запись",
    rows: [
      ["Услуги","Подбор процедуры и консультация по визиту", "Уточнить перечень"],
      ["Стоимость","Цена выбранной услуги и продолжительность", "Уточнить у салона"],
      ["Запись","Мастер и свободное время на нужную дату", "Выбрать время"]
    ]
  },
  barber: {
    label: "Барбершоп", title: "Барбершоп в Красноярске",
    description: "Адрес и контакты в одном месте. Подготовьте обращение для записи.",
    form: "Запросить время",
    intro: "Укажите тему обращения и удобное время.",
    fields: ["Уточнить услуги и цены", "Выбрать барбера", "Узнать свободное время"],
    detail: "Пожелания", placeholder: "Например, интересует запись на выходных",
    section: "Услуги и запись",
    rows: [
      ["Услуги","Актуальные варианты стрижек и ухода", "Уточнить перечень"],
      ["Стоимость","Цена и длительность выбранной услуги", "Уточнить у барбера"],
      ["Запись","Мастер, дата и подходящее время", "Выбрать время"]
    ]
  }
};

const h = value => String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const phone = value => value.replace(/^(\+7)(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 ($2) $3-$4-$5");
const external = (label, url) => `<a href="${h(url)}" target="_blank" rel="noopener noreferrer">${h(label)}</a>`;
const head = (title, assetPrefix, share = "") => `<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${h(title)}</title>
${share}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Golos+Text:wght@500;600;700;800;900&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${assetPrefix}preview.css?v=2">
</head>`;
const noise = '<svg class="grain" width="100%" height="100%" aria-hidden="true"><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".87" numOctaves="3" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(#grain)"/></svg>';

function page(lead, type) {
  const name = h(lead.name);
  const address = h(lead.address);
  const tel = h(lead.phones[0]);
  const contact = external("На карте", lead.source);
  const group = lead.vk ? external("Сообщество ВК", lead.vk) : "";
  const city = lead.city || "Красноярск";
  const zones = {
    "Омск": "Asia/Omsk", "Тюмень": "Asia/Yekaterinburg", "Тобольск": "Asia/Yekaterinburg",
    "Чита": "Asia/Chita", "Иркутск": "Asia/Irkutsk", "Ангарск": "Asia/Irkutsk", "Братск": "Asia/Irkutsk",
    "Улан-Удэ": "Asia/Irkutsk", "Нижнеудинск": "Asia/Irkutsk", "Усолье-Сибирское": "Asia/Irkutsk",
    "Усть-Илимск": "Asia/Irkutsk", "Тайшет": "Asia/Irkutsk", "Усть-Кут": "Asia/Irkutsk", "Зима": "Asia/Irkutsk",
  };
  const zone = zones[city] || "Asia/Krasnoyarsk";
  const categoryTitle = lead.city ? type.title.replace(/ в Красноярске$/, "") : type.title;
  const share = additionalFile ? [
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${name} · Предложение сайта">`,
    `<meta property="og:description" content="${h(type.description)}">`,
    `<meta property="og:image" content="https://6666666hell.github.io/krasnoyarsk-lead-desk/pages/${lead.id}/preview.jpg">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="900">',
  ].join("\n") : "";
  const options = type.fields.map(text => `<option>${h(text)}</option>`).join("");
  const rows = type.rows.map(([label, explanation, action], index) => {
    const url = lead.category === "coffee" && index === 2 ? lead.source : "#request";
    return `<tr><th scope="row">${h(label)}</th><td>${h(explanation)}</td><td><a href="${h(url)}">${h(action)}</a></td></tr>`;
  }).join("\n");
  return `${head(lead.name + " · Предложение сайта", "../", share)}
<body data-category="${lead.category}" data-company="${name}"${lead.city ? ` data-time-zone="${zone}"` : ""}>
${noise}
<div class="notice"><div class="wrap">Предложение сайта для команды «${name}»</div></div>
<header class="top">
  <div class="wrap header-inner">
    <a class="brand" href="#top"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><span>${name}<small>${type.label} · ${h(city)}</small></span></a>
    <nav aria-label="Разделы"><a href="#services">${type.section}</a><a href="#contacts">Контакты</a></nav>
    <a class="header-phone mono" href="tel:${tel}">${phone(tel)}</a>
    <a class="button" href="#request">${lead.category === "coffee" ? "Уточнить" : "Записаться"} <span aria-hidden="true">↗</span></a>
  </div>
</header>
<main id="top">
  <section class="hero" aria-labelledby="main-title">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="eyebrow">${h(categoryTitle)}</p>
        <h1 id="main-title">${name}</h1>
        <p class="intro">${type.description}</p>
        <div class="art"><canvas aria-hidden="true" id="drawing" width="680" height="300"></canvas></div>
        <div class="facts">
          <div class="fact"><strong>Адрес</strong><span>${address}</span></div>
          <div class="fact"><strong>Телефон</strong><a class="mono" href="tel:${tel}">${phone(tel)}</a></div>
        </div>
      </div>
      <aside class="request" id="request" aria-labelledby="request-title">
        <h2 id="request-title">${type.form}</h2><p>${type.intro}</p>
        <form id="request-form" method="dialog">
          <label>Тема<select name="service" required><option value="">Выберите тему</option>${options}</select></label>
          <label>${type.detail}<input name="detail" maxlength="160"${additionalFile ? "" : ` placeholder="${h(type.placeholder)}"`}></label>
          <div class="date-grid"><label>Желаемая дата<input name="date" type="date"></label><label>Время<input name="time" type="time"></label></div>
          <button class="button submit" type="submit">Собрать обращение <span aria-hidden="true">→</span></button>
        </form>
        <p class="footnote">Форма собирает текст на устройстве. Для связи используйте опубликованные контакты.</p>
        <div id="result" class="result" hidden><label>Текст обращения<textarea id="message" rows="3" readonly></textarea></label>
        <button id="copy" type="button" class="button secondary">Скопировать текст</button><p id="copy-status" role="status"></p></div>
      </aside>
    </div>
  </section>
  <section id="services" aria-labelledby="services-title">
    <div class="section-band"><div class="wrap"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><h2 id="services-title">${type.section}</h2></div></div>
    <div class="wrap section-body">
      <p>Пункты для будущей страницы. Фактический ассортимент, цены и условия уточняются у компании.</p>
      <div class="table-wrap"><table><thead><tr><th scope="col">Раздел</th><th scope="col">Что можно узнать</th><th scope="col">Следующий шаг</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>
  </section>
  <section id="contacts" class="wrap contacts" aria-labelledby="contacts-title">
    <div><h2 id="contacts-title">Контакты</h2><p>${address}</p><a class="mono" href="tel:${tel}">${phone(tel)}</a></div>
    <div class="contact-links">${contact}${group}</div>
  </section>
</main>
<footer><div class="wrap">Предварительная страница для обсуждения с компанией.</div></footer>
<script src="../preview.js?v=${lead.city ? "3" : "2"}" defer></script>
</body></html>\n`;
}

const safeId = /^[a-z0-9][a-z0-9._-]{0,119}$/;
const ids = new Set(leads.map(lead => lead.id));
if (!leads.length || leads.length > (additionalFile ? 100 : 50) || ids.size !== leads.length) throw new Error("Invalid offer selection.");
if (additionalFile) {
  const pages = leads.map(lead => {
    const type = types[lead.category];
    if (!type || !safeId.test(lead.id) || !/^\+7\d{10}$/.test(lead.phones[0])
        || !/^https:\/\/vk\.ru\/[a-z\d_.-]+$/i.test(lead.vk) || !lead.city) {
      throw new Error("Invalid prospect: " + lead.id);
    }
    const directory = resolve(root,lead.id);
    const path = resolve(directory,"index.html");
    const markup = page(lead,type);
    if (existsSync(path) && readFileSync(path,"utf8") !== markup) throw new Error("Offer URL already exists: " + lead.id);
    return {directory,path,markup};
  });
  for (const {directory,path,markup} of pages) {
    if (existsSync(path)) continue;
    mkdirSync(directory,{recursive:true});
    writeFileSync(path,markup,{flag:"wx"});
  }
  console.log("Additional pages:",pages.length);
  process.exit(0);
}
for (const entry of readdirSync(root,{withFileTypes:true})) {
  if (entry.isDirectory() && safeId.test(entry.name) && !ids.has(entry.name)
      && !existsSync(resolve(root,entry.name,"preview.jpg"))) {
    rmSync(resolve(root,entry.name,"index.html"),{force:true});
  }
}
for (const lead of leads) {
  const type = types[lead.category];
  if (!type || !safeId.test(lead.id) || !/^\+7\d{10}$/.test(lead.phones[0]) || !lead.vk) throw new Error("Invalid prospect: " + lead.id);
  const directory = resolve(root,lead.id);
  mkdirSync(directory,{recursive:true});
  writeFileSync(resolve(directory,"index.html"),page(lead,type));
}
const groups = Object.entries(types).map(([category,type]) => {
  const list = leads.filter(lead => lead.category === category);
  if (!list.length) return "";
  return `<section class="directory-group" data-category="${category}">
    <h2>${h(type.label)} <span class="mono">${list.length}</span></h2>
    <ul class="directory-grid">${list.map(lead => `<li><a href="./${h(lead.id)}/"><strong>${h(lead.name)}</strong><span>${h(lead.address)}</span></a></li>`).join("")}</ul>
  </section>`;
}).join("");
writeFileSync(resolve(root,"index.html"),`${head("Предложения сайтов для компаний Красноярска","")}
<body class="directory">${noise}<header class="top"><div class="wrap header-inner"><a class="brand" href="../">Журнал обзвона</a></div></header>
<main class="wrap directory-body"><h1>Предложения сайтов</h1><p>Страницы для ${leads.length} компаний Красноярска с подтверждённым сообществом ВК.</p>${groups}</main></body></html>\n`);
