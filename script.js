const DEFAULT_DATA = { ruletas: [
  { nombre: '¿Qué comemos?', opciones: ['Pizza', 'Tacos', 'Sushi', 'Hamburguesa', 'Pasta', 'Ensalada'] },
  { nombre: 'Retos', opciones: ['Cantar una canción', '10 flexiones', 'Bailar 30 s', 'Contar un chiste', 'Imitar a alguien', 'Hablar en rima'] }
] };
const PAL = ['#0078d7', '#107c10', '#881798', '#00838f', '#c2410c', '#5c2d91', '#0063b1', '#3a7d44', '#b4373d', '#4c5a6a'];
const PAL_RED = ['#8c1c1c', '#5e1212', '#a63232', '#431010', '#7a2424', '#b04a4a'];
const $ = id => document.getElementById(id);
let uid = 0;

// Acepta [ {nombre, opciones} ] o { ruletas: [...] }; opciones: texto o { texto, color }
function normalize(data) {
  const list = Array.isArray(data) ? data : (data.ruletas || []);
  return list.map((r, i) => ({
    id: 'p' + (uid++),
    nombre: r.nombre || 'Ruleta ' + (i + 1),
    opciones: (r.opciones || []).map(o => typeof o === 'string' ? { texto: o } : { texto: String(o.texto), color: o.color })
  })).filter(r => r.opciones.length);
}

// Lee ruletas.html: cada [data-ruleta] es una ruleta y cada <li> una opción (data-color opcional)
function fromHtml(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  return normalize([...doc.querySelectorAll('[data-ruleta]')].map(el => ({
    nombre: el.dataset.ruleta,
    opciones: [...el.querySelectorAll('li')].map(li => ({ texto: li.textContent.trim(), color: li.dataset.color })).filter(o => o.texto)
  })));
}

function createWheel(canvas, pal) {
  const ctx = canvas.getContext('2d');
  const S = canvas.width, C = S / 2, R = C - 10;
  let rot = 0;
  function fit(t, w) {
    if (ctx.measureText(t).width <= w) return t;
    while (t.length > 1 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1);
    return t + '…';
  }
  function draw(opts) {
    ctx.clearRect(0, 0, S, S);
    const n = opts.length;
    if (!n) {
      ctx.fillStyle = '#2f2f2f'; ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9a9a9a'; ctx.font = '22px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Sin opciones', C, C);
      return;
    }
    const seg = Math.PI * 2 / n;
    opts.forEach((o, i) => {
      const a0 = rot + i * seg;
      ctx.beginPath(); ctx.moveTo(C, C); ctx.arc(C, C, R, a0, a0 + seg); ctx.closePath();
      ctx.fillStyle = o.color || pal[(i === n - 1 && n > 1 && i % pal.length === 0) ? 1 : i % pal.length];
      ctx.fill(); ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save(); ctx.translate(C, C); ctx.rotate(a0 + seg / 2);
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
      ctx.font = Math.max(11, Math.min(22, seg * R * 0.55)) + 'px "Segoe UI", sans-serif';
      ctx.fillText(fit(o.texto, R * 0.62), R - 16, 0);
      ctx.restore();
    });
    ctx.fillStyle = '#1b1b1b'; ctx.fillRect(C - 12, C - 12, 24, 24);
    ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.moveTo(C - 16, 0); ctx.lineTo(C + 16, 0); ctx.lineTo(C, 30); ctx.closePath(); ctx.fill();
  }
  // Devuelve el índice ganador al terminar la animación
  function spin(opts) {
    return new Promise(resolve => {
      const n = opts.length, seg = Math.PI * 2 / n;
      const win = Math.floor(Math.random() * n);
      const target = -Math.PI / 2 - (win + 0.5 + (Math.random() * 0.8 - 0.4)) * seg;
      const start = rot;
      const delta = (((target - start) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) + (5 + Math.floor(Math.random() * 3)) * Math.PI * 2;
      const t0 = performance.now(), dur = 4200;
      (function step(t) {
        const p = Math.min(1, (t - t0) / dur);
        rot = start + delta * (1 - Math.pow(1 - p, 4));
        draw(opts);
        p < 1 ? requestAnimationFrame(step) : resolve(win);
      })(t0);
    });
  }
  return { draw, spin };
}

const wMain = createWheel($('cvPrincipal'), PAL);
const wPun = createWheel($('cvCastigo'), PAL_RED);
const st = { presets: [], cur: null, mode: 'simple', simple: [], punish: [], hist: [], pHist: [], busy: false, locked: true };
const KEY = 'ruletas-personalizadas';
let curAnim = null;

function paintList(ul, items) {
  ul.replaceChildren();
  items.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
}

function render() {
  const cast = st.mode === 'castigo';
  $('main').classList.toggle('modo-castigo', cast);
  $('panelCastigo').hidden = !cast;
  $('boxCastigo').hidden = !cast;
  $('lock').hidden = !st.locked;
  wMain.draw(st.simple);
  wPun.draw(st.punish);
  paintList($('hist'), st.hist);
  paintList($('castigoHist'), st.pHist);
  const ul = $('lista'); ul.replaceChildren();
  st.simple.forEach((o, i) => {
    const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button');
    s.textContent = o.texto; b.textContent = 'Quitar'; b.className = 'btn btn-sm btn-danger';
    b.onclick = () => quitar(i);
    li.append(s, b); ul.appendChild(li);
  });
  $('btnGirar').disabled = st.busy || !st.simple.length;
  $('btnCastigo').disabled = st.busy || !st.punish.length;
  ['btnReiniciar', 'selRuleta'].forEach(id => $(id).disabled = st.busy);
}

// Secciones: #inicio, #castigo, #crear
function setView() {
  const h = location.hash.replace('#', '');
  const v = ['inicio', 'castigo', 'crear'].includes(h) ? h : 'inicio';
  st.mode = v === 'castigo' ? 'castigo' : 'simple';
  $('main').hidden = v === 'crear';
  $('vistaCrear').hidden = v !== 'crear';
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + v));
  if (st.cur) render();
}
window.addEventListener('hashchange', setView);

function loadPreset(id) {
  st.cur = st.presets.find(p => p.id === id);
  st.simple = st.cur.opciones.map(o => ({ ...o }));
  st.punish = st.cur.opciones.map(o => ({ ...o }));
  st.hist = []; st.pHist = []; st.locked = true;
  render();
}

function fillSelect() {
  const sel = $('selRuleta'); sel.replaceChildren();
  st.presets.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.nombre; sel.appendChild(o); });
  if (st.cur) sel.value = st.cur.id;
}

// Reinicia la animación de brillo en el resultado más reciente de una lista
function flash(ul) {
  const li = ul.firstElementChild;
  if (!li) return;
  li.classList.remove('nuevo'); void li.offsetWidth; li.classList.add('nuevo');
}

// Cada ruleta elimina de sus opciones la que sale (se restauran con "Reiniciar ruleta")
async function girar() {
  if (st.busy || !st.simple.length) return;
  st.busy = true; render();
  const i = await wMain.spin(st.simple);
  st.hist.unshift(st.simple[i].texto);
  st.simple.splice(i, 1);
  st.busy = false; render();
  flash($('hist'));
}

async function castigo() {
  if (st.busy || !st.punish.length) return;
  st.busy = true; st.locked = false; render();
  const i = await wPun.spin(st.punish);
  const texto = st.punish[i].texto;
  st.punish.splice(i, 1);                                    // se elimina de la ruleta de castigo
  st.simple = st.punish.map(o => ({ ...o }));                // la ruleta principal se restaura (sin los castigos ya salidos)
  st.pHist.unshift(texto);                                   // se guarda en el historial de castigos
  st.hist = [];                                              // y se reinicia el historial de la ruleta principal
  st.locked = true; st.busy = false; render();
  flash($('castigoHist'));
  mostrarCastigo(texto);
}

// Sube desde abajo hasta el centro (1.5 s), se acerca un poco (1.5 s) y se desvanece. Tiembla todo el tiempo (CSS)
function mostrarCastigo(texto) {
  const ov = $('castigoOverlay');
  if (curAnim) curAnim.cancel();
  $('castigoMsg').textContent = texto;
  ov.hidden = false;
  const rise = 1500, hold = 1500, fade = 500, total = rise + hold + fade;
  const a = curAnim = $('castigoTexto').animate([
    { transform: 'translateY(70vh) scale(1)', opacity: 1, offset: 0, easing: 'ease-out' },
    { transform: 'translateY(0) scale(1)', opacity: 1, offset: rise / total, easing: 'ease-in-out' },
    { transform: 'translateY(0) scale(1.08)', opacity: 1, offset: (rise + hold) / total, easing: 'linear' },
    { transform: 'translateY(0) scale(1.08)', opacity: 0, offset: 1 }
  ], { duration: total, fill: 'both' });
  a.onfinish = () => { if (a === curAnim) ov.hidden = true; };
}

function addOpts(list) {
  list.map(s => s.trim()).filter(Boolean).forEach(t => { st.simple.push({ texto: t }); st.punish.push({ texto: t }); });
  render();
}
function quitar(i) {
  const [o] = st.simple.splice(i, 1);
  const k = st.punish.findIndex(p => p.texto === o.texto);
  if (k >= 0) st.punish.splice(k, 1);
  render();
}
const msg = t => { $('msg').textContent = t; };
const msgCrear = t => { $('msgCrear').textContent = t; };

// ---------- Crear ruletas (se guardan en el almacenamiento del navegador) ----------
function loadCustom() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
}
function saveCustom() {
  const data = st.presets.filter(p => p.custom).map(p => ({ nombre: p.nombre, opciones: p.opciones }));
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { msgCrear('No se pudo guardar en este navegador.'); }
}
function paintCustom() {
  const ul = $('listaCustom'); ul.replaceChildren();
  st.presets.filter(p => p.custom).forEach(p => {
    const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button');
    s.textContent = p.nombre + ' (' + p.opciones.length + ')';
    b.textContent = 'Quitar'; b.className = 'btn btn-sm btn-danger';
    b.onclick = () => borrar(p.id);
    li.append(s, b); ul.appendChild(li);
  });
}
function borrar(id) {
  st.presets = st.presets.filter(p => p.id !== id);
  saveCustom();
  if (st.cur.id === id) loadPreset(st.presets[0].id);
  fillSelect(); paintCustom();
}

$('btnCrear').onclick = () => {
  const nombre = $('crearNombre').value.trim();
  const ops = $('crearOpciones').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!nombre) return msgCrear('Escribe un nombre para la ruleta.');
  if (ops.length < 2) return msgCrear('Añade al menos 2 opciones, una por línea.');
  const [p] = normalize([{ nombre, opciones: ops }]);
  p.custom = true;
  st.presets.push(p); saveCustom(); fillSelect(); paintCustom();
  $('crearNombre').value = ''; $('crearOpciones').value = '';
  msgCrear('Ruleta guardada. Ya puedes elegirla en Inicio o en Modo Castigo.');
};
$('btnExport').onclick = () => {
  const custom = st.presets.filter(p => p.custom);
  if (!custom.length) return msgCrear('No hay ruletas creadas para exportar.');
  const data = { ruletas: custom.map(p => ({ nombre: p.nombre, opciones: p.opciones.map(o => o.color ? o : o.texto) })) };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'ruletas.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

$('btnGirar').onclick = girar;
$('btnCastigo').onclick = castigo;
$('btnReiniciar').onclick = () => loadPreset(st.cur.id);
$('selRuleta').onchange = e => loadPreset(e.target.value);
$('btnAdd').onclick = () => { addOpts([$('nombre').value]); $('nombre').value = ''; };
$('nombre').onkeydown = e => { if (e.key === 'Enter') $('btnAdd').click(); };
$('btnLote').onclick = () => { addOpts($('lote').value.split('\n')); $('lote').value = ''; };

$('fileIn').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const txt = await f.text();
    const list = /\.html?$/i.test(f.name) ? fromHtml(txt)
      : /\.json$/i.test(f.name) ? normalize(JSON.parse(txt))
      : normalize([{ nombre: f.name.replace(/\.[^.]+$/, ''), opciones: txt.split(/\r?\n/).map(s => s.trim()).filter(Boolean) }]);
    if (!list.length) throw new Error('vacío');
    st.presets.push(...list); fillSelect();
    $('selRuleta').value = list[0].id; loadPreset(list[0].id);
    msg('Cargadas ' + list.length + ' ruleta(s) desde ' + f.name);
  } catch (err) { msg('No se pudo leer el archivo. Revisa el formato.'); }
  e.target.value = '';
};

// Inicio: ruletas de ruletas.html (requiere servidor; si falla se usan las de respaldo) + las creadas por el usuario
(async () => {
  try {
    const r = await fetch('ruletas.html');
    if (!r.ok) throw new Error('no disponible');
    st.presets = fromHtml(await r.text());
  } catch (err) { st.presets = []; }
  if (!st.presets.length) st.presets = normalize(DEFAULT_DATA);
  st.presets.push(...normalize(loadCustom()).map(p => ({ ...p, custom: true })));
  loadPreset(st.presets[0].id); fillSelect(); paintCustom(); setView();
})();