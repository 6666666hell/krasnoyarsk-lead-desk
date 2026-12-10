"use strict";

const form = document.getElementById("request-form");
const result = document.getElementById("result");
const message = document.getElementById("message");
const copyStatus = document.getElementById("copy-status");
const date = form.elements.date;
date.min = new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Krasnoyarsk"}).format(new Date());

form.addEventListener("submit", event => {
  event.preventDefault();
  const fields = new FormData(form);
  const day = String(fields.get("date") || "").split("-").reverse().join(".");
  const time = String(fields.get("time") || "");
  const details = String(fields.get("detail") || "").trim();
  const visit = [
    "Здравствуйте! Меня интересует «" + fields.get("service") + "».",
    [day && "Удобная дата — " + day, time && "время — " + time].filter(Boolean).join(", "),
    details
  ].filter(Boolean);
  message.value = visit.join("\n");
  copyStatus.textContent = "";
  result.hidden = false;
  message.focus({preventScroll:true});
});
document.getElementById("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(message.value);
    copyStatus.textContent = "Текст скопирован.";
  } catch {
    message.select();
    copyStatus.textContent = "Текст выделен. Его можно скопировать вручную.";
  }
});

const canvas = document.getElementById("drawing");
const ctx = canvas.getContext("2d");
if (ctx) {
  const hero = document.querySelector(".hero");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const theme = getComputedStyle(document.body).getPropertyValue("--glow").trim();
  let tilt = [0,0];
  let animated = 0;

  function stroke(path, opacity = 1, fill = "") {
    ctx.globalAlpha = opacity;
    const shape = new Path2D(path);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(shape);
    }
    ctx.stroke(shape);
    ctx.globalAlpha = 1;
  }

  function ellipse(x,y,rx,ry,angle=0) {
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);
    ctx.stroke();
  }

  function coffee() {
    stroke("M -134 52 C -126 89 -74 118 4 120 C 75 119 134 89 143 50 C 149 29 99 10 4 10 C -85 10 -144 29 -134 52 Z", .7, theme+"18");
    ellipse(4,52,138,39);
    stroke("M -88 -18 Q -89 36 -67 63 Q -38 88 14 88 Q 67 86 83 63 Q 98 37 102 -18 Z", 1, theme+"26");
    ellipse(7,-19,95,28);
    ellipse(7,-18,80,20);
    stroke("M 102 -12 C 174 -29 169 39 96 42 M 100 0 C 148 -12 146 25 100 29", .87);
    stroke("M -37 -66 C -61 -85 -6 -96 -29 -120 M 1 -70 C -19 -90 34 -103 11 -125 M 40 -65 C 22 -83 73 -98 51 -114", .64);
    stroke("M -19 -17 Q -5 -35 10 -21 Q 26 -35 39 -16 Q 36 -8 10 1 Q -17 -7 -19 -17 Z", .42);
  }

  function beauty() {
    stroke("M -117 78 L -117 43 Q -117 25 -100 19 L -100 -14 L -46 -14 L -46 19 Q -26 26 -26 43 L -26 78 Q -26 91 -38 91 L -104 91 Q -117 91 -117 78 Z", 1,theme+"1c");
    stroke("M -100 -14 L -100 -48 L -48 -48 L -48 -14 M -93 -48 L -93 -62 H -25 V -49 H -57 M -94 47 H -49 M -94 60 H -65", .86);
    stroke("M 14 71 V -19 Q 14 -35 34 -40 V -62 H 80 V -40 Q 96 -35 96 -19 V 71 Q 96 89 83 89 H 25 Q 14 89 14 71 Z",1,theme+"29");
    stroke("M 34 -62 V -81 H 80 V -62 M 28 -4 H 82 V 60 H 28 Z M 41 23 H 69 M 41 36 H 64",.8);
    stroke("M 105 85 Q 107 64 127 64 H 146 Q 153 64 154 73 Q 154 86 147 91 M -9 -91 V -68 M -21 -80 H 3 M 113 -52 V -35 M 104 -43 H 122",.54);
    ellipse(15,107,162,20);
  }

  function barber() {
    stroke("M -123 72 L 91 -87 Q 106 -95 112 -88 Q 117 -80 105 -72 L -60 65 M -117 -78 L 99 65 Q 116 78 100 83 Q 94 85 81 74 L -75 -31",1,theme+"25");
    ctx.lineWidth = 2.8;
    ellipse(-110,70,31,20,-.52);
    ellipse(-101,-59,32,21,.56);
    ellipse(-110,70,20,12,-.52);
    ellipse(-101,-59,21,12,.56);
    ellipse(-18,1,7,7);
    ctx.lineWidth = 1.15;
    stroke("M -25 105 L 109 105 Q 123 104 123 96 L 119 92 H 14 M 19 105 V 116 M 30 105 V 119 M 41 105 V 116 M 52 105 V 119 M 63 105 V 116 M 74 105 V 119 M 85 105 V 116 M 96 105 V 119 M 107 105 V 116",.73);
    stroke("M 128 -38 V -16 M 117 -27 H 139 M -38 -69 V -50 M -48 -60 H -28",.48);
  }

  const drawing = {coffee,beauty,barber}[document.body.dataset.category];
  function draw() {
    animated = 0;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = Math.min(devicePixelRatio || 1,2);
    const width = Math.round(rect.width * ratio);
    const height = Math.round(rect.height * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,rect.width,rect.height);
    ctx.save();
    ctx.translate(rect.width*.52 + tilt[0]*22,rect.height*.475 + tilt[1]*12);
    const scale = Math.min(rect.width/450,rect.height/292);
    ctx.scale(scale,scale);
    ctx.strokeStyle = theme;
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.save();
    for (let k=-5;k<=5;k++) stroke("M "+(k*16)+" 73 L "+(k*67)+" 147",.13);
    for (let k=0;k<6;k++) {
      const y=77+k*k*2.7;
      stroke("M "+(-160-k*34)+" "+y+" H "+(160+k*34),.13);
    }
    ctx.restore();
    ctx.rotate(tilt[0]*.1);
    ctx.lineWidth = 1.55;
    drawing();
    ctx.restore();
  }
  function render() {
    if (!animated) animated = requestAnimationFrame(draw);
  }
  new ResizeObserver(render).observe(canvas);
  if (!reduce.matches) {
    hero.addEventListener("pointermove", e => {
      const rect = hero.getBoundingClientRect();
      tilt = [(e.clientX-rect.left)/rect.width-.5,(e.clientY-rect.top)/rect.height-.5];
      hero.style.setProperty("--light-x",36+tilt[0]*22+"%");
      hero.style.setProperty("--light-y",24+tilt[1]*17+"%");
      render();
    });
    hero.addEventListener("pointerleave", () => {
      tilt = [0,0];
      hero.style.removeProperty("--light-x");
      hero.style.removeProperty("--light-y");
      render();
    });
  }
  render();
}
