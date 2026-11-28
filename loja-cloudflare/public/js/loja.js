/* ===== CONFIGURE AQUI ===== */
const SENHA_ADMIN = null;
const CATEGORIAS = ["Anéis","Colares","Brincos","Pulseiras","Relógios"];
/* ========================== */

const CONFIG_PADRAO = {
  nome: "Mon Namour",
  whatsapp: "5567999606447",
  corPrincipal: "#0B2A5B",
  corBotao: "#1558C9",
  corDestaque: "#D4B574",
  corFundo: "#F0F2F5",
  titulo: "Joias para usar hoje e guardar para sempre",
  descricao: "Escolha a peça, veja os detalhes e fale com a gente direto pelo WhatsApp.",
  icone: ""
};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = v => 'R$ ' + Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const SEED = window.LOJA_SEED;
let prods = SEED;
let catalogoLocalPendente = null;
let config = {...CONFIG_PADRAO};
let iconeRascunho = "";
const nomeLoja = () => config.nome;
const numeroWhatsApp = () => config.whatsapp;

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {...(options.body ? {'Content-Type': 'application/json'} : {}), ...options.headers}
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.erro || `Erro ${response.status} ao acessar o servidor.`);
  }
  return response.status === 204 ? null : response.json();
}
async function salvar() {
  try {
    await api('/api/products', {method: 'PUT', body: JSON.stringify(prods)});
    localStorage.setItem('joias_produtos', JSON.stringify(prods));
    return true;
  } catch (error) {
    console.error('Não foi possível salvar o catálogo no Turso:', error);
    aviso(error.message || 'Não foi possível salvar o catálogo no banco de dados.', 'erro');
    return false;
  }
}
function aviso(t, tipo, acao) {
  const el = $('toast'); el.className = 'toast' + (tipo ? ' ' + tipo : '');
  el.innerHTML = `<span>${esc(t)}</span>` + (acao ? `<button>${esc(acao.rotulo)}</button>` : '');
  if (acao) el.querySelector('button').onclick = () => { el.hidden = true; acao.fn(); };
  el.hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => el.hidden = true, acao ? 6000 : 2800);
}
const fotosDe = p => (p.fotos && p.fotos.length) ? p.fotos : (p.imagem ? [p.imagem] : []);
const foto = p => fotosDe(p)[0]
  ? `<img src="${esc(fotosDe(p)[0])}" alt="${esc(p.nome)}" onerror="this.parentNode.innerHTML='◆'">` : '◆';

/* ----- variações (letra, número, cor, tamanho...) ----- */
const opcs = p => Array.isArray(p.opcoes) ? p.opcoes.filter(g => g && g.nome && g.vals && g.vals.length) : [];
const chaveO = o => Object.keys(o || {}).sort().map(k => k + '=' + o[k]).join(';');
const textoO = o => Object.keys(o || {}).map(k => `${k}: ${o[k]}`).join(' · ');
const precoDe = (p, o) => opcs(p).reduce((t, g) => { const v = g.vals.find(x => x.r === (o || {})[g.nome]); return t + (v && v.p ? +v.p : 0); }, p.preco);
const kSac = s => s.id + '|' + chaveO(s.o);
const qtdProd = id => sac.filter(s => s.id === id).reduce((t, s) => t + s.q, 0);
const totalSac = L => L.reduce((t, x) => t + precoDe(x.p, x.o) * x.q, 0);
function parseVals(s) {
  const vistos = new Set();
  return String(s).split(/[,\n]/).map(t => t.trim()).filter(Boolean).map(t => {
    const m = t.match(/^(.*?)\s*\+\s*(\d+(?:\.\d+)?)$/);
    return m && m[1] ? {r: m[1].trim(), p: parseFloat(m[2])} : {r: t};
  }).filter(v => !vistos.has(v.r) && vistos.add(v.r));
}
const valsTxt = vals => vals.map(v => v.r + (v.p ? ' +' + v.p : '')).join(', ');

/* ----- contagem de visitas e cliques ----- */
let galeria = [], escolha = {};
function conta(id, t) {
  if (logado) return;
  api(`/api/products/${id}/stats`, {method: 'POST', body: JSON.stringify({event: t})})
    .catch(error => console.error('Não foi possível registrar a estatística no Turso:', error));
}

/* ----- favoritos, sacola e vistos (guardados no aparelho, sem login) ----- */
const ler = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch(e) { return []; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} };
let favs = ler('joias_fav'), sac = ler('joias_sacola');
const favOk = () => favs.filter(id => prods.some(p => p.id === id));
function lerSac() {
  const tot = {};
  const L = sac.map(x => ({p: prods.find(p => p.id === x.id), q: x.q, o: x.o || {}})).filter(x => x.p).map(x => {
    if (x.p.estoque > 0) { x.q = Math.min(x.q, Math.max(0, x.p.estoque - (tot[x.p.id] || 0))); tot[x.p.id] = (tot[x.p.id] || 0) + x.q; }
    x.k = x.p.id + '|' + chaveO(x.o); return x;
  }).filter(x => x.p.estoque <= 0 || x.q > 0);
  const novo = L.map(x => ({id: x.p.id, q: x.q, o: x.o}));
  if (JSON.stringify(novo) !== JSON.stringify(sac)) { sac = novo; gravar('joias_sacola', sac); }
  return L;
}
function contador(id, n) { const el = $(id); el.textContent = n; el.hidden = !n; }
function sinc() {
  document.querySelectorAll('[data-fav]').forEach(el => {
    const on = favs.includes(+el.dataset.fav);
    el.classList.toggle('on', on); el.setAttribute('aria-pressed', on);
    if (el.dataset.txt) el.textContent = on ? '♥ Nos favoritos' : '♡ Favoritar';
  });
  contador('c-fav', favOk().length);
  contador('c-bag', lerSac().filter(x => x.p.estoque > 0).reduce((t, x) => t + x.q, 0));
}
function fav(id, ev) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  const i = favs.indexOf(id); if (i < 0) favs.unshift(id); else favs.splice(i, 1);
  gravar('joias_fav', favs); sinc();
  aviso(i < 0 ? 'Salva nos favoritos' : 'Removida dos favoritos', 'ok', i < 0 ? {rotulo:'Ver favoritos', fn: verFavoritos} : null);
  if (filtro === 'Favoritos' && !$('v-home').hidden) vitrine();
}
function verFavoritos() {
  if (!favOk().length) { aviso('Toque no ♥ de uma joia para salvá-la aqui'); return; }
  filtro = 'Favoritos'; $('busca').value = '';
  if (location.hash) location.hash = ''; else vitrine();
  setTimeout(() => $('catalogo').scrollIntoView(), 60);
}
function registrarVisto(id) { gravar('joias_vistos', [id, ...ler('joias_vistos').filter(x => x !== id)].slice(0, 10)); }
function limparVistos() { gravar('joias_vistos', []); document.querySelectorAll('.vsec').forEach(e => e.remove()); }
function vistosHtml(excl) {
  const L = ler('joias_vistos').map(id => prods.find(p => p.id === id)).filter(p => p && p.id !== excl);
  if (!L.length) return '';
  return `<section class="vsec"><div class="vh2"><h2>Vistos recentemente</h2><button class="lk" onclick="limparVistos()">Limpar</button></div><div class="vs">${L.map(p => `<a class="mc" href="#produto-${p.id}"><div class="ph">${foto(p)}</div><b>${brl(p.preco)}</b><span>${esc(p.nome)}</span></a>`).join('')}</div></section>`;
}

/* sacola */
function addSacola(id) {
  const p = prods.find(x => x.id === id); if (!p || p.estoque <= 0) return;
  const o = {...escolha}, falta = opcs(p).find(g => !o[g.nome]);
  if (falta) { aviso(`Escolha: ${falta.nome}`, 'erro'); return; }
  if (qtdProd(id) >= p.estoque) { aviso(`Só temos ${p.estoque} em estoque.`, 'erro'); return; }
  const x = sac.find(s => s.id === id && chaveO(s.o) === chaveO(o));
  if (x) x.q++; else sac.push({id, q: 1, o});
  gravar('joias_sacola', sac); sinc();
  aviso('Adicionada à sacola', 'ok', {rotulo:'Ver sacola', fn: abrirSacola});
}
function qtd(k, d) {
  const x = sac.find(s => kSac(s) === k), p = x && prods.find(q => q.id === x.id); if (!x || !p) return;
  const n = x.q + d; if (n < 1) return tirarSac(k);
  if (d > 0 && qtdProd(x.id) >= p.estoque) { aviso(`Só temos ${p.estoque} em estoque.`, 'erro'); return; }
  x.q = n; gravar('joias_sacola', sac); rSacola(); sinc();
}
function tirarSac(k) { sac = sac.filter(s => kSac(s) !== k); gravar('joias_sacola', sac); rSacola(); sinc(); }
function limparSac() { sac = []; gravar('joias_sacola', sac); rSacola(); sinc(); }
function abrirSacola() { rSacola(); $('bag').hidden = false; document.body.style.overflow = 'hidden'; }
function fecharSacola() { $('bag').hidden = true; document.body.style.overflow = ''; }
function msgSacola(ok) {
  const http = location.protocol.startsWith('http'), base = location.origin + location.pathname;
  const itens = ok.map(({p, q, o}) => `${q}x *${p.nome}*` + (textoO(o) ? ` (${textoO(o)})` : '') + ` - ${brl(precoDe(p, o) * q)}` + (http ? `\n${base}#produto-${p.id}` : '')).join('\n\n');
  return `Olá! Gostaria de saber sobre estas peças:\n\n${itens}\n\nTotal: ${brl(totalSac(ok))}\n\nAinda estão disponíveis?`;
}
function enviarSac() { lerSac().filter(x => x.p.estoque > 0).forEach(x => conta(x.p.id, 'z')); }
function rSacola() {
  const L = lerSac(), ok = L.filter(x => x.p.estoque > 0), n = ok.reduce((t, x) => t + x.q, 0);
  $('bag-t').textContent = n ? `Sua sacola (${n})` : 'Sua sacola';
  $('bag-b').innerHTML = L.length ? L.map(({p, q, o, k}) => { const fora = p.estoque <= 0, kk = esc(k); return `<div class="bi"><a class="th" href="#produto-${p.id}" onclick="fecharSacola()">${foto(p)}</a><div><b>${esc(p.nome)}</b>${textoO(o) ? `<div class="meta">${esc(textoO(o))}</div>` : ''}<div class="meta">${fora ? 'Esgotada no momento' : brl(precoDe(p, o))}</div><div class="rl">${fora ? '<span></span>' : `<div class="step"><button data-k="${kk}" onclick="qtd(this.dataset.k,-1)" aria-label="Diminuir quantidade">−</button><span>${q}</span><button data-k="${kk}" onclick="qtd(this.dataset.k,1)" aria-label="Aumentar quantidade">+</button></div>`}<button class="rm" data-k="${kk}" onclick="tirarSac(this.dataset.k)">Remover</button></div></div></div>`; }).join('')
    : '<div class="bvz"><p>Sua sacola está vazia.</p><button class="btn dark" onclick="fecharSacola()">Ver o catálogo</button></div>';
  $('bag-f').innerHTML = ok.length ? `<div class="bt"><span>Total</span><span>${brl(totalSac(ok))}</span></div>
    <p class="bn">O pagamento e a entrega a gente combina pelo WhatsApp.${L.length > ok.length ? ' Peças esgotadas não entram na mensagem.' : ''}</p>
    <a class="btn dark" href="https://wa.me/${numeroWhatsApp()}?text=${encodeURIComponent(msgSacola(ok))}" target="_blank" rel="noopener" onclick="enviarSac()">Enviar tudo no WhatsApp</a>
    <div style="text-align:center;margin-top:12px"><button class="lk" onclick="limparSac()">Limpar sacola</button></div>` : '';
}

/* ----- identidade da loja ----- */
function aplicarConfig() {
  const raiz = document.documentElement;
  raiz.style.setProperty('--velvet', config.corPrincipal);
  raiz.style.setProperty('--velvet2', config.corPrincipal);
  raiz.style.setProperty('--blue', config.corBotao);
  raiz.style.setProperty('--gold', config.corDestaque);
  raiz.style.setProperty('--gold-d', config.corDestaque);
  raiz.style.setProperty('--pearl', config.corFundo);
  document.querySelectorAll('.nome').forEach(e => e.textContent = nomeLoja());
  document.querySelector('.nome-f').textContent = nomeLoja();
  $('hero-titulo').textContent = config.titulo;
  $('hero-descricao').textContent = config.descricao;
  $('zap-geral').href = `https://wa.me/${numeroWhatsApp()}?text=${encodeURIComponent('Olá! Vim pelo catálogo da loja.')}`;
  $('favicon').href = config.icone || 'data:,';
  document.querySelector('meta[name="description"]').content = config.descricao;
  document.querySelector('meta[property="og:title"]').content = nomeLoja();
  document.querySelector('meta[property="og:description"]').content = config.descricao;
  document.querySelector('meta[name="theme-color"]').content = config.corPrincipal;
  if (!location.hash.startsWith('#produto-')) document.title = nomeLoja();
}
aplicarConfig();

/* ----- vitrine ----- */
let filtro = 'Todas';
function buscar() { if (location.hash) location.hash = ''; else vitrine(); }
function cardHtml(p) {
  const f = fotosDe(p), n = f.length;
  const slides = n ? f.map((u, i) => `<div class="cs-i"><img src="${esc(u)}" alt="${esc(p.nome)}${n > 1 ? ', foto ' + (i + 1) : ''}" ${i ? 'loading="lazy" ' : ''}draggable="false" onerror="this.parentNode.textContent='◆'"></div>`).join('') : '<div class="cs-i">◆</div>';
  return `<div class="card">
    <div class="ph"><a class="cs" href="#produto-${p.id}" aria-label="Ver ${esc(p.nome)}">${slides}</a>
      ${n > 1 ? `<div class="dots">${f.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
      ${p.estoque <= 0 ? '<span class="tag">Esgotada</span>' : ''}
      <button class="fav" data-fav="${p.id}" onclick="fav(${p.id},event)" aria-label="Favoritar ${esc(p.nome)}">♥</button></div>
    <a class="info" href="#produto-${p.id}">
      <div class="price">${brl(p.preco)}${p.precoAntigo > p.preco ? `<s>${brl(p.precoAntigo)}</s>` : ''}</div>
      <div class="nm">${esc(p.nome)}</div>
      <div class="loja">${esc(nomeLoja())}</div>
    </a></div>`;
}
function vitrine() {
  const q = $('busca').value.trim().toLowerCase(), fv = favOk();
  const cats = ['Todas', ...(fv.length ? ['Favoritos'] : []), ...CATEGORIAS.filter(c => prods.some(p => p.categoria === c))];
  if (!cats.includes(filtro)) filtro = 'Todas';
  $('chips').innerHTML = cats.map(c => {
    const n = c === 'Todas' ? prods.length : c === 'Favoritos' ? fv.length : prods.filter(p => p.categoria === c).length;
    return `<button class="${c === filtro ? 'on' : ''}" onclick="filtro='${c}';vitrine()">${c === 'Favoritos' ? '♥ Favoritos' : c}<span>${n}</span></button>`;
  }).join('');
  const lista = prods.filter(p => (filtro === 'Todas' || (filtro === 'Favoritos' ? fv.includes(p.id) : p.categoria === filtro)) && (!q || p.nome.toLowerCase().includes(q)));
  $('mk-h').textContent = q ? `Resultados para "${$('busca').value.trim()}"` : (filtro === 'Todas' ? 'Peças de hoje' : filtro === 'Favoritos' ? 'Meus favoritos' : filtro);
  $('vistos').innerHTML = q ? '' : vistosHtml(0);
  $('grid').innerHTML = lista.length ? lista.map(cardHtml).join('') : '<p class="empty">Nenhuma peça encontrada.</p>';
  sinc();
}
/* trocar a foto do card: deslizar no celular, passar o mouse no computador */
$('grid').addEventListener('scroll', e => {
  const cs = e.target; if (!cs.classList || !cs.classList.contains('cs')) return;
  const i = Math.round(cs.scrollLeft / cs.clientWidth);
  cs.parentNode.querySelectorAll('.dots i').forEach((d, j) => d.classList.toggle('on', j === i));
}, true);
if (matchMedia('(hover: hover)').matches) {
  $('grid').addEventListener('mousemove', e => {
    const ph = e.target.closest('.ph'), cs = ph && ph.querySelector('.cs');
    if (!cs || cs.children.length < 2) return;
    const r = ph.getBoundingClientRect(), n = cs.children.length;
    const i = Math.min(n - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * n)));
    if (cs.dataset.i != i) { cs.dataset.i = i; cs.scrollTo({left: i * cs.clientWidth}); }
  });
  $('grid').addEventListener('mouseout', e => {
    const ph = e.target.closest('.ph');
    if (ph && !ph.contains(e.relatedTarget)) { const cs = ph.querySelector('.cs'); if (cs && cs.dataset.i > 0) { cs.dataset.i = 0; cs.scrollTo({left: 0}); } }
  });
}
async function migrarCatalogoLocal() {
  if (!catalogoLocalPendente) return;
  const importar = await confirmar(
    'Importar catálogo deste aparelho?',
    'Encontramos um catálogo salvo neste navegador. Importá-lo substituirá o catálogo atual do Turso.',
    'Importar catálogo',
    true
  );
  if (importar) {
    const atual = prods;
    prods = catalogoLocalPendente;
    if (!await salvar()) {
      prods = atual;
      return;
    }
    renderAdm();
    vitrine();
    aviso('Catálogo deste aparelho importado para o Turso.', 'ok');
  }
  catalogoLocalPendente = null;
  try { localStorage.setItem('joias_turso_migracao_conferida', '1'); } catch(e) {}
}

/* ----- tela do produto ----- */
function verProduto(p) {
  document.title = `${p.nome} | ${nomeLoja()}`;
  galeria = fotosDe(p); escolha = {}; conta(p.id, 'v');
  const zap = zapUrl(p);
  const d = p.det || {};
  const spec = [['Material',d.material],['Banho',d.banho],['Tamanho',d.tamanho],['Peso',d.peso]].filter(x => x[1]).map(x => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join('');
  $('produto').innerHTML = `
    <div class="crumb"><a href="#">Catálogo</a> › ${esc(p.categoria || 'Joias')}</div>
    <div class="pd">
      <div class="gal">
        <div class="slides" id="slides">${galeria.length ? galeria.map((f,i) => `<div class="sl"><img src="${esc(f)}" alt="${esc(p.nome)}, foto ${i+1}" onclick="zoom(${i})"></div>`).join('') : '<div class="sl">◆</div>'}</div>
        ${galeria.length > 1 ? `<div class="th-row">${galeria.map((f,i) => `<button class="${i?'':'on'}" onclick="ir(${i})" aria-label="Foto ${i+1}"><img src="${esc(f)}" alt=""></button>`).join('')}</div>` : ''}
      </div>
      <div class="box">
        <h1>${esc(p.nome)}</h1>
        <div class="big" id="pv"></div>
        <div class="stock">${p.estoque <= 0 ? 'Peça esgotada no momento' : p.estoque <= 2 ? 'Últimas unidades' : 'Disponível'}</div>
        <div id="opcs"></div>
        <div class="cta">${p.estoque > 0 ? `<button class="btn dark" onclick="addSacola(${p.id})">Adicionar à sacola</button>` : '<button class="btn dark" disabled>Esgotada</button>'}<a class="btn" id="zap-p" href="${zap}" target="_blank" rel="noopener" onclick="if(!zapOk(${p.id}))return false;conta(${p.id},'z')">${p.estoque > 0 ? 'WhatsApp' : 'Quando volta?'}</a></div>
        <div class="acoes2"><button class="btn line fv" data-fav="${p.id}" data-txt="1" onclick="fav(${p.id},event)"></button><button class="btn line" onclick="compartilhar(${p.id})">Compartilhar</button></div>
        <h3>Detalhes</h3>
        ${spec ? `<dl class="spec">${spec}</dl>` : ''}<p class="desc">${esc(p.desc)}</p>
        <div class="seller"><i>${esc(nomeLoja()[0])}</i><div><b>${esc(nomeLoja())}</b><small>A conversa abre com o nome e o valor da peça</small></div></div>
      </div>
    </div>${vistosHtml(p.id)}<div class="pgap"></div>`;
  registrarVisto(p.id); rOpc(p); sinc();
  const sl = $('slides'); if (sl) sl.onscroll = () => marca(Math.round(sl.scrollLeft / sl.clientWidth));
}
function zapUrl(p) {
  const link = location.protocol.startsWith('http') ? `\n${location.href}` : '', o = textoO(escolha);
  const msg = p.estoque > 0
    ? `Olá! Tenho interesse nesta peça: *${p.nome}*${o ? ` (${o})` : ''} (${brl(precoDe(p, escolha))}). Ainda está disponível?${link}`
    : `Olá! Vi a peça *${p.nome}* no catálogo, mas está esgotada. Vocês vão repor?${link}`;
  return `https://wa.me/${numeroWhatsApp()}?text=${encodeURIComponent(msg)}`;
}
function zapOk(id) {
  const p = prods.find(x => x.id === id), falta = p && p.estoque > 0 && opcs(p).find(g => !escolha[g.nome]);
  if (falta) { aviso(`Escolha: ${falta.nome}`, 'erro'); return false; }
  return true;
}
function rOpc(p) {
  $('opcs').innerHTML = opcs(p).map((g, i) => `<div class="og"><div class="ogt">${esc(g.nome)}${escolha[g.nome] ? `: <b>${esc(escolha[g.nome])}</b>` : ''}</div><div class="ogv">${g.vals.map((v, j) => `<button type="button" class="opv${escolha[g.nome] === v.r ? ' on' : ''}" aria-pressed="${escolha[g.nome] === v.r}" onclick="escolher(${p.id},${i},${j})">${esc(v.r)}${v.p ? `<small>+${brl(v.p)}</small>` : ''}</button>`).join('')}</div></div>`).join('');
  const pr = precoDe(p, escolha);
  $('pv').innerHTML = brl(pr) + (p.precoAntigo > p.preco ? `<s>${brl(p.precoAntigo + pr - p.preco)}</s>` : '');
  const z = $('zap-p'); if (z) z.href = zapUrl(p);
}
function escolher(id, i, j) {
  const p = prods.find(x => x.id === id), g = opcs(p)[i], v = g.vals[j];
  if (escolha[g.nome] === v.r) delete escolha[g.nome]; else escolha[g.nome] = v.r;
  rOpc(p);
}
function marca(i) { document.querySelectorAll('.th-row button').forEach((b, j) => b.classList.toggle('on', j === i)); }
function ir(i) { const sl = $('slides'); sl.scrollTo({left: i * sl.clientWidth, behavior: 'smooth'}); }
function zoom(i) { $('lb-img').src = galeria[i]; $('lb').hidden = false; }
function compartilhar(id) {
  const p = prods.find(x => x.id === id); if (!p) return;
  const url = location.protocol.startsWith('http') ? location.origin + location.pathname + '#produto-' + id : location.href;
  const texto = `${p.nome} por ${brl(p.preco)}`;
  conta(id, 'c');
  if (navigator.share) navigator.share({title: p.nome, text: texto, url}).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(`${texto}\n${url}`).then(() => aviso('Link copiado'), () => aviso(url));
  else aviso(url);
}

/* ----- rotas ----- */
function rota() {
  const h = location.hash.slice(1);
  ['home','produto','admin'].forEach(v => $('v-'+v).hidden = true);
  $('sheet').hidden = true; $('lb').hidden = true; fecharSacola();
  document.body.dataset.v = h.startsWith('produto-') ? 'produto' : h === 'admin' ? 'admin' : 'home';
  document.title = nomeLoja();
  if (h.startsWith('produto-')) {
    const p = prods.find(x => String(x.id) === h.slice(8));
    if (p) { verProduto(p); $('v-produto').hidden = false; scrollTo(0,0); return; }
  }
  if (h === 'admin') { $('v-admin').hidden = false; painel(); scrollTo(0,0); return; }
  $('v-home').hidden = false; vitrine();
}
addEventListener('hashchange', rota);

/* ----- admin ----- */
const SESSAO_H = 8;
let adm = {q:'', cat:'', st:'todas', ord:'novo'}, sujo = false, dlgFim = null;
const sessaoOk = () => { try { return +localStorage.getItem('joias_sessao') > Date.now(); } catch(e) { return false; } };
let logado = sessaoOk(), editando = null, fotosForm = [], gruposForm = [];
$('a-cat').innerHTML = '<option value="">Categorias</option>' + CATEGORIAS.map(c => `<option>${c}</option>`).join('');
function confirmar(titulo, texto, ok = 'Confirmar', perigo = false) {
  return new Promise(res => {
    $('dlg-t').textContent = titulo; $('dlg-p').textContent = texto;
    const b = $('dlg-s'); b.textContent = ok; b.className = 'btn ' + (perigo ? 'danger' : 'dark');
    dlgFim = v => { $('dlg').hidden = true; dlgFim = null; res(v); };
    b.onclick = () => dlgFim(true); $('dlg-n').onclick = () => dlgFim(false);
    $('dlg').onclick = e => { if (e.target.id === 'dlg') dlgFim(false); };
    $('dlg').hidden = false; $('dlg-n').focus();
  });
}
$('p-cat').innerHTML = CATEGORIAS.map(c => `<option>${c}</option>`).join('');
$('senha').addEventListener('keydown', e => { if (e.key === 'Enter') entrar(); });

async function entrar() {
  try {
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({senha: $("senha").value})
    });
    logado = true;
    $("senha").value = "";
    $("erro").textContent = "";
    await migrarCatalogoLocal();
    painel();
  } catch (error) {
    $("erro").textContent = error.message;
  }
}
async function sair() {
  try { await api("/api/logout", {method: "POST"}); }
  catch (error) { aviso(error.message, 'erro'); return; }
  logado = false;
  fecharForm();
  painel();
}
function painel() {
  $('login').hidden = logado; $('painel').hidden = !logado;
  if (logado) { try { localStorage.setItem('joias_sessao', Date.now() + SESSAO_H * 3600e3); } catch(e) {} renderAdm(); preencherConfig(); aba(1); }
  else $('senha').focus();
}
function renderAdm() { visao(); listar(); }
function visao() {
  const n = p => p.estoque | 0, un = prods.reduce((t,p) => t + n(p), 0), zero = prods.filter(p => n(p) <= 0).length;
  const val = prods.reduce((t,p) => t + p.preco * n(p), 0), bk = +localStorage.getItem('joias_backup_em') || 0, al = [];
  if (prods.length && Date.now() - bk > 7 * 864e5) al.push(`<div class="alr">${bk ? 'Seu último backup tem mais de 7 dias.' : 'Você ainda não fez backup do catálogo.'} <button class="lk" onclick="aba(3)">Fazer backup</button></div>`);
  $('ov').innerHTML = `<div class="kpis"><div><b>${prods.length}</b><span>Joias</span></div><div><b>${un}</b><span>Unidades</span></div><div class="${zero ? 'bad' : ''}"><b>${zero}</b><span>Esgotadas</span></div><div><b>${Math.round(val).toLocaleString('pt-BR')}</b><span>Valor (R$)</span></div></div>` + al.join('');
}
function listar() {
  const q = adm.q.trim().toLowerCase(), n = p => p.estoque | 0;
  const ST = {todas: () => true, disp: p => n(p) > 0, baixo: p => n(p) > 0 && n(p) <= 2, zero: p => n(p) <= 0};
  const ROT = {todas:'Todas', disp:'Disponíveis', baixo:'Pouco estoque', zero:'Esgotadas'};
  const ORD = {novo:(a,b) => b.id - a.id, nome:(a,b) => a.nome.localeCompare(b.nome,'pt-BR'), menor:(a,b) => a.preco - b.preco, maior:(a,b) => b.preco - a.preco, est:(a,b) => n(a) - n(b)};
  $('a-st').innerHTML = Object.keys(ROT).map(k => `<button class="${adm.st === k ? 'on' : ''}" onclick="adm.st='${k}';listar()">${ROT[k]} ${prods.filter(ST[k]).length}</button>`).join('');
  const L = prods.filter(p => ST[adm.st](p) && (!adm.cat || p.categoria === adm.cat) && (!q || p.nome.toLowerCase().includes(q))).sort(ORD[adm.ord]);
  $('a-cnt').textContent = `${L.length} de ${prods.length} joias`;
  $('a-limpa').hidden = !(adm.q || adm.cat || adm.st !== 'todas');
  $('lista').innerHTML = L.length ? L.map(p => {
    const e = n(p), b = e <= 0 ? ['out','Esgotada'] : e <= 2 ? ['low','Pouco estoque'] : ['ok','Disponível'];
    return `<div class="row">
      <div class="th">${fotosDe(p)[0] ? `<img src="${esc(fotosDe(p)[0])}" alt="">` : ''}</div>
      <div class="rinfo"><b>${esc(p.nome)}</b><div class="meta">${esc(p.categoria || 'Sem categoria')} · ${brl(p.preco)}</div>
        <div class="rline"><span class="bdg ${b[0]}">${b[1]}</span><div class="step"><button onclick="est(${p.id},-1)" aria-label="Diminuir estoque">−</button><span>${e}</span><button onclick="est(${p.id},1)" aria-label="Aumentar estoque">+</button></div></div></div>
      <div class="acts"><button class="btn line sm" onclick="editar(${p.id})">Editar</button><a class="btn line sm" href="#produto-${p.id}">Ver na loja</a><button class="btn line sm dg" onclick="excluir(${p.id})">Excluir</button></div>
    </div>`; }).join('') : `<p class="empty-adm">${prods.length ? 'Nenhuma joia encontrada com esses filtros.' : 'Nenhuma joia ainda. Toque em "+ Nova joia" para cadastrar a primeira.'}</p>`;
}
function limparFiltros() { adm = {q:'', cat:'', st:'todas', ord: adm.ord}; $('a-q').value = ''; $('a-cat').value = ''; listar(); }
async function est(id, d) {
  const p = prods.find(x => x.id === id), ant = p.estoque | 0, novo = Math.max(0, ant + d);
  if (novo === ant) return;
  p.estoque = novo; if (await salvar()) renderAdm(); else p.estoque = ant;
}
function aba(n) {
  $('a1').hidden = n !== 1; $('rel').hidden = n !== 2; $('bkp').hidden = n !== 3;
  $('config-form').hidden = n !== 4; $('fab').hidden = n !== 1;
  [1,2,3,4].forEach(i => $('t' + i).classList.toggle('on', i === n));
  if (n === 2) relatorio(); if (n === 3) bkp();
}
function preencherConfig() {
  $('cfg-nome').value = config.nome;
  $('cfg-whatsapp').value = config.whatsapp;
  $('cfg-cor-principal').value = config.corPrincipal;
  $('cfg-cor-botao').value = config.corBotao;
  $('cfg-cor-destaque').value = config.corDestaque;
  $('cfg-cor-fundo').value = config.corFundo;
  $('cfg-titulo').value = config.titulo;
  $('cfg-descricao').value = config.descricao;
  iconeRascunho = config.icone;
  $('cfg-preview').src = iconeRascunho;
  $('cfg-preview').hidden = !iconeRascunho;
  $('cfg-icone').value = '';
}
function lerIcone(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('O arquivo selecionado não é uma imagem válida.'));
      img.onload = () => {
        const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('Não foi possível processar a imagem.')); return; }
        canvas.width = 128; canvas.height = 128;
        const escala = Math.max(128 / img.width, 128 / img.height);
        const largura = img.width * escala, altura = img.height * escala;
        ctx.drawImage(img, (128 - largura) / 2, (128 - altura) / 2, largura, altura);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
$('cfg-icone').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    iconeRascunho = await lerIcone(file);
    $('cfg-preview').src = iconeRascunho;
    $('cfg-preview').hidden = false;
  } catch (error) {
    aviso(error.message, 'erro');
    e.target.value = '';
  }
});
$('config-form').addEventListener('submit', async e => {
  e.preventDefault();
  const novo = {
    nome: $('cfg-nome').value.trim(),
    whatsapp: $('cfg-whatsapp').value.replace(/\D/g, ''),
    corPrincipal: $('cfg-cor-principal').value,
    corBotao: $('cfg-cor-botao').value,
    corDestaque: $('cfg-cor-destaque').value,
    corFundo: $('cfg-cor-fundo').value,
    titulo: $('cfg-titulo').value.trim(),
    descricao: $('cfg-descricao').value.trim(),
    icone: iconeRascunho
  };
  if (!/^\d{10,15}$/.test(novo.whatsapp)) {
    aviso('Informe o WhatsApp com DDI e DDD, usando de 10 a 15 números.', 'erro');
    return;
  }
  try {
    await api('/api/settings', {method: 'PUT', body: JSON.stringify(novo)});
    config = novo;
    aplicarConfig();
    if (location.hash.startsWith('#produto-')) {
      const p = prods.find(x => String(x.id) === location.hash.slice(9));
      if (p) {
        document.title = `${p.nome} | ${nomeLoja()}`;
        document.querySelector('.seller i').textContent = nomeLoja()[0];
        document.querySelector('.seller b').textContent = nomeLoja();
        rOpc(p);
      }
    } else if (!location.hash || location.hash === '#') vitrine();
    preencherConfig();
    aviso('Personalização salva', 'ok');
  } catch (error) {
    aviso(error.message, 'erro');
  }
});
async function relatorio() {
  try {
    const st = await api('/api/stats');
    const L = prods.map(p => ({n: p.nome, ...{v:0,z:0,c:0}, ...(st[p.id] || {})})).sort((a,b) => b.z - a.z || b.v - a.v);
    const V = L.reduce((t,x) => t + x.v, 0), Z = L.reduce((t,x) => t + x.z, 0);
    $('rel').innerHTML = `
      <div class="kpis"><div><b>${V}</b><span>Joias vistas</span></div><div><b>${Z}</b><span>Cliques no WhatsApp</span></div><div><b>${V ? Math.round(Z / V * 100) : 0}%</b><span>Viraram conversa</span></div></div>
      <p class="nota">Os números somam os acessos de todos os clientes e dispositivos.</p>
      <div class="rr h"><span>Joia</span><span>Vistas</span><span>Zap</span><span>Envios</span></div>
      ${L.map(x => `<div class="rr"><span class="n">${esc(x.n)}</span><span>${x.v}</span><span><b>${x.z}</b></span><span>${x.c}</span></div>`).join('')}
      <div style="padding:14px 0"><button class="btn line sm" onclick="zerar()">Zerar números</button></div>`;
  } catch (error) {
    console.error('Não foi possível carregar as estatísticas do Turso:', error);
    $('rel').innerHTML = `<p class="empty-adm">${esc(error.message)}</p>`;
  }
}
async function zerar() {
  if (!await confirmar('Zerar os números?', 'Visualizações e cliques voltam para zero. Isso não pode ser desfeito.', 'Zerar', true)) return;
  try {
    await api('/api/stats', {method: 'DELETE'});
    relatorio(); aviso('Números zerados', 'ok');
  } catch (error) { aviso(error.message, 'erro'); }
}
function bkp() {
  const em = +localStorage.getItem('joias_backup_em') || 0;
  $('bkp').innerHTML = `
    <div class="bk"><h3>Banco de dados</h3>
      <p class="meta">Catálogo e relatórios sincronizados pelo Turso. Favoritos, sacola e itens vistos continuam salvos somente neste aparelho.</p></div>
    <div class="bk"><h3>Backup do catálogo</h3>
      <p class="meta">${em ? 'Último backup: ' + new Date(em).toLocaleString('pt-BR', {dateStyle:'short', timeStyle:'short'}) + '.' : 'Você ainda não fez nenhum backup.'} O arquivo guarda as joias, as fotos e os números do relatório.</p>
      <div class="bkb"><button class="btn dark sm" onclick="baixarBackup()">Baixar backup</button><label class="btn line sm" for="bk-file" tabindex="0" onkeydown="if(event.key==='Enter')this.click()">Restaurar de arquivo</label></div>
      <input id="bk-file" type="file" accept="application/json,.json" class="vh" onchange="restaurar(this)"></div>`;
}
async function baixarBackup() {
  try {
    const d = {app:'loja-joias', versao:1, geradoEm:new Date().toISOString(), produtos:prods, stats:await api('/api/stats')};
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(d)], {type:'application/json'}));
    a.href = url; a.download = `backup-${nomeLoja().toLowerCase().replace(/\W+/g, '-')}-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    try { localStorage.setItem('joias_backup_em', Date.now()); } catch(e) {}
    aviso('Backup baixado', 'ok'); renderAdm(); bkp();
  } catch (error) { aviso(error.message, 'erro'); }
}
async function restaurar(inp) {
  const f = inp.files[0]; inp.value = ''; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); } catch(e) {}
  const L = d && Array.isArray(d.produtos) ? d.produtos : null;
  if (!L || !L.every(p => p && p.nome && isFinite(p.preco))) { aviso('Esse arquivo não é um backup válido.', 'erro'); return; }
  if (!await confirmar('Restaurar backup?', `O catálogo atual (${prods.length} joias) será substituído por ${L.length} joias do arquivo.`, 'Restaurar', true)) return;
  const ant = prods; prods = L.map((p, i) => ({...p, id: p.id || Date.now() + i}));
  if (!await salvar()) { prods = ant; return; }
  if (d.stats && typeof d.stats === 'object') {
    try { await api('/api/stats', {method: 'PUT', body: JSON.stringify(d.stats)}); }
    catch (error) { aviso(`Catálogo restaurado, mas não foi possível restaurar as estatísticas: ${error.message}`, 'erro'); }
  }
  renderAdm(); bkp(); aviso('Catálogo restaurado', 'ok');
}
async function tentarFechar() {
  if ($('sheet').hidden) return;
  if (sujo && !await confirmar('Descartar alterações?', 'O que você preencheu nesta joia ainda não foi salvo.', 'Descartar', true)) return;
  fecharForm();
}
function abrirForm() { limpar(); $('sheet').hidden = false; }
function fecharForm() { $('sheet').hidden = true; limpar(); }
function limpar() {
  editando = null; fotosForm = []; gruposForm = []; sujo = false; $('f').reset(); rFotos(); rGrupos();
  $('f-titulo').textContent = 'Nova joia';
}
function editar(id) {
  const p = prods.find(x => x.id === id); if (!p) return;
  editando = id;
  $('p-nome').value = p.nome; $('p-cat').value = p.categoria || CATEGORIAS[0];
  $('p-preco').value = p.preco; $('p-antigo').value = p.precoAntigo || '';
  $('p-estoque').value = p.estoque; $('p-desc').value = p.desc; fotosForm = [...fotosDe(p)]; rFotos();
  const d = p.det || {}; $('p-material').value = d.material || ''; $('p-banho').value = d.banho || ''; $('p-tam').value = d.tamanho || ''; $('p-peso').value = d.peso || '';
  gruposForm = opcs(p).map(g => ({nome: g.nome, vals: valsTxt(g.vals)})); rGrupos(); $('f-titulo').textContent = 'Editar joia'; $('sheet').hidden = false; sujo = false;
}
async function excluir(id) {
  const p = prods.find(x => x.id === id); if (!p) return;
  if (!await confirmar('Excluir esta joia?', `"${p.nome}" será removida do catálogo.`, 'Excluir', true)) return;
  const i = prods.indexOf(p); prods.splice(i, 1);
  if (!await salvar()) { prods.splice(i, 0, p); return; }
  renderAdm();
  aviso('Joia excluída', 'ok', {rotulo:'Desfazer', fn: async () => { prods.splice(i, 0, p); if (await salvar()) { renderAdm(); aviso('Joia restaurada', 'ok'); } else prods.splice(i, 1); }});
}
function lerFoto(f) {
  return new Promise(ok => {
    const r = new FileReader();
    r.onload = () => {
      const i = new Image();
      i.onload = () => {
        const k = Math.min(1, 800 / Math.max(i.width, i.height)), c = document.createElement('canvas');
        c.width = i.width * k; c.height = i.height * k;
        c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', .8));
      };
      i.onerror = () => ok(null); i.src = r.result;
    };
    r.readAsDataURL(f);
  });
}
$('p-foto').addEventListener('change', async e => {
  const arq = [...e.target.files]; e.target.value = '';
  const novas = (await Promise.all(arq.map(lerFoto))).filter(Boolean);
  if (fotosForm.length + novas.length > 6) aviso('Máximo de 6 fotos por joia.');
  fotosForm = [...fotosForm, ...novas].slice(0, 6); sujo = true; rFotos();
});
function rFotos() {
  $('fcount').textContent = fotosForm.length + '/6';
  $('pgrid').innerHTML = fotosForm.map((f,i) => `<div class="pt${i ? '' : ' cv'}"><img src="${f}" alt="Foto ${i+1}" onclick="capa(${i})">${i ? '' : '<span>Capa</span>'}<button type="button" onclick="tirar(${i})" aria-label="Remover foto">✕</button></div>`).join('')
    + (fotosForm.length < 6 ? `<label class="pt add" for="p-foto" tabindex="0" onkeydown="if(event.key==='Enter')$('p-foto').click()"><b>+</b><small>Adicionar</small></label>` : '');
}
function capa(i) { fotosForm.unshift(...fotosForm.splice(i, 1)); sujo = true; rFotos(); }
function tirar(i) { fotosForm.splice(i, 1); sujo = true; rFotos(); }
const PRESETS = {Letra: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').join(', '), 'Número': '0, 1, 2, 3, 4, 5, 6, 7, 8, 9', Cor: 'Dourado, Prata, Rosé', Tamanho: 'P, M, G', Outra: ''};
function rGrupos() {
  $('og-form').innerHTML = gruposForm.map((g, i) => `<div class="ogf"><div class="ogh"><input value="${esc(g.nome)}" placeholder="Nome (ex.: Cor)" aria-label="Nome da variação" oninput="gruposForm[${i}].nome=this.value"><button type="button" class="ogx" onclick="tirarGrupo(${i})" aria-label="Remover variação">✕</button></div><textarea rows="2" aria-label="Opções" placeholder="Opções separadas por vírgula. Para cobrar a mais: Grande +20" oninput="gruposForm[${i}].vals=this.value">${esc(g.vals)}</textarea></div>`).join('');
}
function addGrupo(n) { gruposForm.push({nome: n === 'Outra' ? '' : n, vals: PRESETS[n]}); sujo = true; rGrupos(); }
function tirarGrupo(i) { gruposForm.splice(i, 1); sujo = true; rGrupos(); }
$('f').addEventListener('input', () => sujo = true);
$('f').addEventListener('submit', async e => {
  e.preventDefault();
  if (!fotosForm.length) { aviso('Adicione pelo menos uma foto.'); return; }
  const atual = prods.find(p => p.id === editando);
  const pr = parseFloat($('p-preco').value), ant = parseFloat($('p-antigo').value);
  if (ant && ant <= pr) { aviso('O preço antigo deve ser maior que o preço atual.', 'erro'); return; }
  if (gruposForm.some(g => !!g.nome.trim() !== !!parseVals(g.vals).length)) { aviso('Cada variação precisa de um nome e de pelo menos uma opção.', 'erro'); return; }
  const opcoes = gruposForm.map(g => ({nome: g.nome.trim(), vals: parseVals(g.vals)})).filter(g => g.nome && g.vals.length);
  if (new Set(opcoes.map(g => g.nome.toLowerCase())).size < opcoes.length) { aviso('Duas variações têm o mesmo nome.', 'erro'); return; }
  const dados = {
    opcoes,
    nome: $('p-nome').value.trim(), categoria: $('p-cat').value,
    preco: parseFloat($('p-preco').value), precoAntigo: parseFloat($('p-antigo').value) || null,
    estoque: parseInt($('p-estoque').value) || 0, desc: $('p-desc').value.trim(),
    fotos: [...fotosForm], imagem: fotosForm[0],
    det: {material: $('p-material').value.trim(), banho: $('p-banho').value.trim(), tamanho: $('p-tam').value.trim(), peso: $('p-peso').value.trim()}
  };
  const anterior = atual && {...atual};
  if (atual) Object.assign(atual, dados); else prods.push({id: Date.now(), ...dados});
  if (!await salvar()) {
    if (atual) Object.assign(atual, anterior); else prods.pop();
    return;
  }
  const novo = !atual; fecharForm(); renderAdm(); aviso(novo ? 'Joia cadastrada' : 'Alterações salvas', 'ok');
});

addEventListener('keydown', e => { if (e.key === 'Escape') { if (dlgFim) { dlgFim(false); return; } tentarFechar(); $('lb').hidden = true; fecharSacola(); } });

/* ----- abertura: o diamante se desenha e vai para o logo ----- */
function abertura() {
  const s = $('splash'), mini = $('mini');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { s.remove(); mini.style.opacity = 1; return; }
  let feito = false;
  const fim = () => {
    if (feito) return; feito = true;
    const g = s.querySelector('svg'), a = g.getBoundingClientRect(), b = mini.getBoundingClientRect();
    const k = b.width / a.width, dx = b.left + b.width/2 - (a.left + a.width/2), dy = b.top + b.height/2 - (a.top + a.height/2);
    g.animate([{transform:'none'},{transform:`translate(${dx}px,${dy}px) scale(${k})`}], {duration:750, easing:'cubic-bezier(.65,0,.35,1)', fill:'forwards'});
    s.animate([{opacity:1},{opacity:0}], {duration:750, fill:'forwards'})
      .finished.then(() => { s.remove(); mini.style.opacity = 1; });
  };
  s.onclick = fim; setTimeout(fim, 2500);
}

/* busca: fica no cabeçalho no computador e dentro da faixa azul no celular */
const mq = matchMedia('(max-width: 700px)');
const moverBusca = () => (mq.matches ? $('mslot') : document.querySelector('header .wrap')).insertBefore($('busca'), mq.matches ? null : $('zap-geral'));
mq.addEventListener('change', moverBusca); moverBusca();

async function iniciar() {
  try {
    try { config = {...CONFIG_PADRAO, ...await api('/api/settings')}; }
    catch (error) {
      console.error('Não foi possível carregar as configurações da loja:', error);
      aviso('Não foi possível carregar as personalizações da loja. Exibindo os valores padrão.', 'erro');
    }
    let cache;
    try { cache = JSON.parse(localStorage.getItem('joias_produtos')); } catch(e) {}
    let migracaoConferida = false;
    try { migracaoConferida = localStorage.getItem('joias_turso_migracao_conferida') === '1'; } catch(e) {}
    prods = await api('/api/products');
    if (!migracaoConferida && Array.isArray(cache) && JSON.stringify(cache) !== JSON.stringify(prods)) {
      catalogoLocalPendente = cache;
    } else {
      try { localStorage.setItem('joias_produtos', JSON.stringify(prods)); } catch(e) {}
    }
    try {
      await api('/api/admin');
      logado = true;
    } catch (error) {
      logado = false;
    }
  } catch (error) {
    logado = false;
    let cache;
    try { cache = JSON.parse(localStorage.getItem('joias_produtos')); } catch(e) {}
    prods = Array.isArray(cache) ? cache : SEED;
    console.error('Não foi possível carregar o catálogo do Turso:', error);
    aviso(`Não foi possível conectar ao banco de dados. Exibindo catálogo local: ${error.message}`, 'erro');
  }
  aplicarConfig();
  rota();
  sinc();
  if (logado) await migrarCatalogoLocal();
  abertura();
}
iniciar();