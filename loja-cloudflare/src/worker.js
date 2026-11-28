import { createClient } from "@libsql/client/web";
import seedProducts from "../public/js/seed.js";

const enc = new TextEncoder();
const SESSAO_SEG = 8 * 60 * 60;
let cliente = null;
let pronto = null;

/* ---------- banco (Turso) ---------- */
function db(env) {
  return cliente ??= createClient({
    url: env.TURSO_DATABASE_URL.replace(/^libsql:/, "https:"),
    authToken: env.TURSO_AUTH_TOKEN
  });
}

const SQL_PRODUTO = `INSERT INTO products
  (id, nome, categoria, preco, preco_antigo, estoque, descricao, imagem,
   fotos_json, opcoes_json, detalhes_json, dados_json, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  ON CONFLICT(id) DO UPDATE SET
    nome = excluded.nome, categoria = excluded.categoria, preco = excluded.preco,
    preco_antigo = excluded.preco_antigo, estoque = excluded.estoque,
    descricao = excluded.descricao, imagem = excluded.imagem,
    fotos_json = excluded.fotos_json, opcoes_json = excluded.opcoes_json,
    detalhes_json = excluded.detalhes_json, dados_json = excluded.dados_json,
    updated_at = CURRENT_TIMESTAMP`;

const stmtProduto = p => ({
  sql: SQL_PRODUTO,
  args: [p.id, p.nome, p.categoria || "", p.preco, p.precoAntigo ?? null, p.estoque ?? 0,
    p.desc || "", p.imagem || null, JSON.stringify(p.fotos || []), JSON.stringify(p.opcoes || []),
    JSON.stringify(p.det || {}), JSON.stringify(p)]
});

async function iniciar(env) {
  const c = db(env);
  await c.batch([
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY, nome TEXT NOT NULL, categoria TEXT NOT NULL, preco REAL NOT NULL,
      preco_antigo REAL, estoque INTEGER NOT NULL DEFAULT 0, descricao TEXT NOT NULL DEFAULT '',
      imagem TEXT, fotos_json TEXT NOT NULL DEFAULT '[]', opcoes_json TEXT NOT NULL DEFAULT '[]',
      detalhes_json TEXT NOT NULL DEFAULT '{}', dados_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS product_stats (
      product_id INTEGER PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
      views INTEGER NOT NULL DEFAULT 0, whatsapp_clicks INTEGER NOT NULL DEFAULT 0,
      shares INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1), data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    "CREATE INDEX IF NOT EXISTS idx_products_categoria ON products(categoria)"
  ], "write");
  const mig = await c.execute({ sql: "SELECT version FROM schema_migrations WHERE version = ?", args: ["001_initial_schema"] });
  if (mig.rows.length) return;
  const total = await c.execute("SELECT COUNT(*) AS total FROM products");
  const ops = Number(total.rows[0].total) === 0 ? seedProducts.map(stmtProduto) : [];
  ops.push({ sql: "INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)", args: ["001_initial_schema"] });
  await c.batch(ops, "write");
}

async function banco(env) {
  pronto ??= iniciar(env).catch(e => { pronto = null; throw e; });
  await pronto;
  return db(env);
}

/* ---------- login (cookie assinado, não precisa de memória no servidor) ---------- */
async function hmac(env, texto) {
  const chave = await crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", chave, enc.encode(texto));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}
const igual = (a, b) => {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};
async function sessaoValida(req, env) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)adm=([^;]+)/);
  if (!m) return false;
  const [exp, sig] = m[1].split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return igual(sig, await hmac(env, "admin." + exp));
}

const json = (dados, status = 200, extra = {}) =>
  new Response(JSON.stringify(dados), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });
const vazio = () => new Response(null, { status: 204 });
const nao_autorizado = () => json({ ok: false, erro: "Acesso restrito à área da loja." }, 401);
const evento = ["v", "z", "c"];

export default {
  async fetch(req, env) {
    const { pathname: path } = new URL(req.url);
    const metodo = req.method;
    try {
      if (!env.SESSION_SECRET || !env.SENHA_ADMIN || !env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) {
        return json({ ok: false, erro: "Configuração do servidor incompleta." }, 500);
      }
      if (Number(req.headers.get("content-length") || 0) > 20 * 1024 * 1024) {
        return json({ ok: false, erro: "Pedido grande demais." }, 413);
      }
      const corpo = () => req.json().catch(() => null);

      if (path === "/api/login" && metodo === "POST") {
        const b = await corpo();
        const ok = b && typeof b.senha === "string" &&
          igual(await hmac(env, "pw." + b.senha), await hmac(env, "pw." + env.SENHA_ADMIN));
        if (!ok) return json({ ok: false, erro: "Senha incorreta" }, 401);
        const exp = Math.floor(Date.now() / 1000) + SESSAO_SEG;
        const cookie = `adm=${exp}.${await hmac(env, "admin." + exp)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSAO_SEG}`;
        return json({ ok: true }, 200, { "Set-Cookie": cookie });
      }
      if (path === "/api/logout" && metodo === "POST") {
        return json({ ok: true }, 200, { "Set-Cookie": "adm=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
      }
      if (path === "/api/admin" && metodo === "GET") {
        return await sessaoValida(req, env) ? json({ ok: true }) : json({ ok: false }, 401);
      }
      if (path === "/api/settings" && metodo === "GET") {
        const c = await banco(env);
        const r = await c.execute("SELECT data_json FROM site_settings WHERE id = 1");
        return json(r.rows.length ? JSON.parse(r.rows[0].data_json) : {});
      }
      if (path === "/api/settings" && metodo === "PUT") {
        if (!await sessaoValida(req, env)) return nao_autorizado();
        const s = await corpo();
        const coresValidas = s && ["corPrincipal", "corBotao", "corDestaque", "corFundo"]
          .every(k => typeof s[k] === "string" && /^#[0-9a-fA-F]{6}$/.test(s[k]));
        const iconeValido = s && typeof s.icone === "string" &&
          s.icone.length <= 300000 && (!s.icone || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s.icone));
        if (!s || typeof s !== "object" || Array.isArray(s) ||
          typeof s.nome !== "string" || !s.nome.trim() || s.nome.length > 60 ||
          typeof s.whatsapp !== "string" || !/^\d{10,15}$/.test(s.whatsapp) ||
          !coresValidas || !iconeValido ||
          typeof s.titulo !== "string" || !s.titulo.trim() || s.titulo.length > 120 ||
          typeof s.descricao !== "string" || !s.descricao.trim() || s.descricao.length > 240) {
          return json({ ok: false, erro: "Personalização inválida. Confira os campos e tente novamente." }, 400);
        }
        const c = await banco(env);
        await c.execute({
          sql: `INSERT INTO site_settings (id, data_json) VALUES (1, ?)
            ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = CURRENT_TIMESTAMP`,
          args: [JSON.stringify(s)]
        });
        return vazio();
      }

      if (path === "/api/products" && metodo === "GET") {
        const c = await banco(env);
        const r = await c.execute("SELECT dados_json FROM products ORDER BY id");
        return json(r.rows.map(row => JSON.parse(row.dados_json)));
      }
      if (path === "/api/products" && metodo === "PUT") {
        if (!await sessaoValida(req, env)) return nao_autorizado();
        const lista = await corpo();
        if (!Array.isArray(lista) || !lista.every(p => p && Number.isSafeInteger(p.id) && p.id > 0 &&
          typeof p.nome === "string" && p.nome.trim() && Number.isFinite(p.preco) && Number.isFinite(p.estoque))) {
          return json({ ok: false, erro: "Catálogo inválido." }, 400);
        }
        const c = await banco(env);
        const ops = lista.map(stmtProduto);
        if (lista.length) {
          const ph = lista.map(() => "?").join(", "), ids = lista.map(p => p.id);
          ops.push({ sql: `DELETE FROM products WHERE id NOT IN (${ph})`, args: ids });
          ops.push({ sql: `DELETE FROM product_stats WHERE product_id NOT IN (${ph})`, args: ids });
        } else {
          ops.push("DELETE FROM product_stats", "DELETE FROM products");
        }
        await c.batch(ops, "write");
        return vazio();
      }

      const mStat = path.match(/^\/api\/products\/(\d+)\/stats$/);
      if (mStat && metodo === "POST") {
        const id = Number(mStat[1]), b = await corpo();
        if (!Number.isSafeInteger(id) || !b || !evento.includes(b.event)) {
          return json({ ok: false, erro: "Estatística inválida." }, 400);
        }
        const c = await banco(env);
        const existe = await c.execute({ sql: "SELECT 1 FROM products WHERE id = ?", args: [id] });
        if (!existe.rows.length) return json({ ok: false, erro: "Joia não encontrada." }, 404);
        const col = { v: "views", z: "whatsapp_clicks", c: "shares" }[b.event];
        await c.execute({
          sql: `INSERT INTO product_stats (product_id, ${col}) VALUES (?, 1)
            ON CONFLICT(product_id) DO UPDATE SET ${col} = ${col} + 1, updated_at = CURRENT_TIMESTAMP`,
          args: [id]
        });
        return vazio();
      }

      if (path === "/api/stats") {
        if (!await sessaoValida(req, env)) return nao_autorizado();
        const c = await banco(env);
        if (metodo === "GET") {
          const r = await c.execute("SELECT product_id, views, whatsapp_clicks, shares FROM product_stats");
          return json(Object.fromEntries(r.rows.map(row => [row.product_id,
            { v: Number(row.views), z: Number(row.whatsapp_clicks), c: Number(row.shares) }])));
        }
        if (metodo === "DELETE") { await c.execute("DELETE FROM product_stats"); return vazio(); }
        if (metodo === "PUT") {
          const s = await corpo();
          if (!s || typeof s !== "object" || Array.isArray(s) || !Object.entries(s).every(([id, v]) =>
            /^\d+$/.test(id) && v && evento.every(k => Number.isSafeInteger(v[k] || 0) && (v[k] || 0) >= 0))) {
            return json({ ok: false, erro: "Estatísticas inválidas." }, 400);
          }
          const ops = ["DELETE FROM product_stats", ...Object.entries(s).map(([id, v]) => ({
            sql: "INSERT INTO product_stats (product_id, views, whatsapp_clicks, shares) VALUES (?, ?, ?, ?)",
            args: [Number(id), v.v || 0, v.z || 0, v.c || 0]
          }))];
          await c.batch(ops, "write");
          return vazio();
        }
      }
      return json({ ok: false, erro: "Rota não encontrada." }, 404);
    } catch (erro) {
      console.error("Erro na requisição:", erro);
      return json({ ok: false, erro: "Erro interno ao acessar o banco de dados." }, 500);
    }
  }
};
