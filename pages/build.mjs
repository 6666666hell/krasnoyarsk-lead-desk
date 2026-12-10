import {writeFileSync, mkdirSync, readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const leadsSource = readFileSync(resolve(root, "../leads.js"), "utf8");
const leads = JSON.parse(leadsSource.match(/^window\.LEADS\s*=\s*(\[[\s\S]*\]);\s*$/)[1]).filter(lead => lead.batch === 3);
const types = {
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
const head = (title, assetPrefix) => `<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${h(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Golos+Text:wght@500;600;700;800;900&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${assetPrefix}preview.css">
</head>`;
const noise = '<svg class="grain" width="100%" height="100%" aria-hidden="true"><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".87" numOctaves="3" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(#grain)"/></svg>';

function page(lead, type) {
  const name = h(lead.name);
  const address = h(lead.address);
  const tel = h(lead.phones[0]);
  const contact = external("На карте", lead.source);
  const group = lead.vk ? external("Сообщество ВК", lead.vk) : "";
  const options = type.fields.map(text => `<option>${h(text)}</option>`).join("");
  const rows = type.rows.map(([label, explanation, action], index) => {
    const url = lead.category === "coffee" && index === 2 ? lead.source : "#request";
    return `<tr><th scope="row">${h(label)}</th><td>${h(explanation)}</td><td><a href="${h(url)}">${h(action)}</a></td></tr>`;
  }).join("\n");
  return `${head(lead.name + " · Предложение сайта", "../")}
<body data-category="${lead.category}" data-company="${name}">
${noise}
<div class="notice"><div class="wrap">Предложение сайта для команды «${name}»</div></div>
<header class="top">
  <div class="wrap header-inner">
    <a class="brand" href="#top"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><span>${name}<small>${type.label} · Красноярск</small></span></a>
    <nav aria-label="Разделы"><a href="#services">${type.section}</a><a href="#contacts">Контакты</a></nav>
    <a class="header-phone mono" href="tel:${tel}">${phone(tel)}</a>
    <a class="button" href="#request">${lead.category === "coffee" ? "Уточнить" : "Записаться"} <span aria-hidden="true">↗</span></a>
  </div>
</header>
<main id="top">
  <section class="hero" aria-labelledby="main-title">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="eyebrow">${type.title}</p>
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
          <label>${type.detail}<input name="detail" maxlength="160" placeholder="${h(type.placeholder)}"></label>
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
<script src="../preview.js" defer></script>
</body></html>\n`;
}

if (leads.length !== 50 || new Set(leads.map(lead => lead.id)).size !== 50) throw new Error("Expected 50 distinct prospects.");
for (const lead of leads) {
  const type = types[lead.category];
  if (!type || !/^ym-\d+$/.test(lead.id) || !/^\+7\d{10}$/.test(lead.phones[0])) throw new Error("Invalid prospect: " + lead.id);
  const directory = resolve(root,lead.id);
  mkdirSync(directory,{recursive:true});
  writeFileSync(resolve(directory,"index.html"),page(lead,type));
}
const groups = Object.entries(types).map(([category,type]) => {
  const list = leads.filter(lead => lead.category === category);
  return `<section class="directory-group" data-category="${category}">
    <h2>${h(({coffee:"Кофейни",beauty:"Салоны красоты",barber:"Барбершопы"})[category])} <span class="mono">${list.length}</span></h2>
    <ul class="directory-grid">${list.map(lead => `<li><a href="./${h(lead.id)}/"><strong>${h(lead.name)}</strong><span>${h(lead.address)}</span></a></li>`).join("")}</ul>
  </section>`;
}).join("");
writeFileSync(resolve(root,"index.html"),`${head("50 предложений сайтов для компаний Красноярска","")}
<body class="directory">${noise}<header class="top"><div class="wrap header-inner"><a class="brand" href="../">Журнал обзвона</a></div></header>
<main class="wrap directory-body"><h1>50 предложений сайтов</h1><p>Кофейни, салоны красоты и барбершопы Красноярска.</p>${groups}</main></body></html>\n`);
