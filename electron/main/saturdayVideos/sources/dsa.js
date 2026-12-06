"use strict";

/**
 * Séries do portal oficial de downloads da Divisão Sul-Americana
 * (downloads.adventistas.org): Provai e Vede (Mordomia) e Momento Vida e Saúde
 * (Saúde, com a TV Novo Tempo). Material feito para as igrejas baixarem.
 *
 * Cada trimestre tem uma página com uma tabela: uma linha por sábado, com a
 * data no nome ("2. (03/10) – Quem Chegou à Igreja Aqui", "1. 04/07 - Controle
 * a Fome", no 2º trimestre de 2026 "(04/Abr)") e o link direto do MP4. A
 * leitura vai pelo texto da linha; o nome do arquivo é a reserva da data.
 */

const SITE = "https://downloads.adventistas.org";

const MONTH_ABBR = {
  jan: 1,
  fev: 2,
  mar: 3,
  abr: 4,
  mai: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  set: 9,
  out: 10,
  nov: 11,
  dez: 12,
};

function decodeEntities(text) {
  return String(text ?? "")
    .replace(/&#0*38;|&amp;/g, "&")
    .replace(/&#0*39;|&#8217;|&rsquo;/g, "'")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
}

function stripTags(html) {
  return decodeEntities(String(html ?? "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function pad(n) {
  return String(n).padStart(2, "0");
}

/** Ano da data de uma linha, pelo trimestre da página (dezembro numa página do 1º = ano anterior). */
function yearFor(month, quarter, year) {
  if (quarter === 1 && month === 12) return year - 1;
  if (quarter === 4 && month === 1) return year + 1;
  return year;
}

function monthOf(token) {
  if (/^\d{1,2}$/.test(token)) return Number(token);
  const key = token
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .slice(0, 3);
  return MONTH_ABBR[key] || 0;
}

/** Data pelo nome do arquivo: Provai e Vede `10-03-26_…` (MM-DD-AA), Vida e Saúde `114_MVS_04_07_26_…` (DD_MM_AA). */
function dateFromFile(url) {
  const name = decodeURIComponent(String(url).split("/").pop() || "");
  let m = name.match(/^(\d{2})-(\d{2})-(\d{2})_/);
  if (m) return `20${m[3]}-${m[1]}-${m[2]}`;
  m = name.match(/_(\d{2})_(\d{2})_(\d{2})_/);
  if (m) return `20${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

/**
 * Linhas da tabela de uma página de trimestre.
 * `[{ number, title, date: "AAAA-MM-DD", url, size }]` — só os MP4 (o ZIP do
 * trimestre inteiro fica de fora).
 */
function parseQuarterTable(html, { quarter, year }) {
  const out = [];
  const rows = String(html ?? "").match(/<tr[\s\S]*?<\/tr>/gi) || [];
  for (const row of rows) {
    const href = row.match(/<a\b[^>]*href=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    const url = decodeEntities(href).trim();
    if (!/\.(mp4|m4v|mov)(\?|$)/i.test(url)) continue;
    const titleAttr = row.match(/title=["']([^"']+)["']/i)?.[1];
    const name = titleAttr ? decodeEntities(titleAttr).trim() : stripTags(row);
    const size = row.match(/>\s*([\d.,]+\s*[MG]B)\s*</i)?.[1]?.replace(/\s+/g, "") ?? null;

    let number = null;
    let title = name;
    let date = null;
    const m = name.match(
      /^\s*(\d{1,2})\s*\.\s*\(?\s*(\d{1,2})\s*\/\s*(\d{1,2}|[A-Za-zÀ-ÿ]{3,})\s*\)?\s*[–—-]?\s*(.+)$/
    );
    if (m) {
      number = Number(m[1]);
      const day = Number(m[2]);
      const month = monthOf(m[3]);
      title = m[4].trim();
      if (month) date = `${yearFor(month, quarter, year)}-${pad(month)}-${pad(day)}`;
    } else {
      const n = name.match(/^\s*(\d{1,2})\s*\.\s*(.+)$/);
      if (n) {
        number = Number(n[1]);
        title = n[2].trim();
      }
    }
    date = date || dateFromFile(url);
    if (!date) continue;
    out.push({ number, title, date, url, size, membersOnly: false });
  }
  // Numera pela ordem dos sábados (o "1." da tabela às vezes é o ZIP).
  out.sort((a, b) => (a.date < b.date ? -1 : 1));
  out.forEach((e, i) => (e.number = i + 1));
  return out;
}

/** Links de páginas de trimestre numa página de listagem (kit ou departamento). */
function findLinks(html, pattern) {
  const out = [];
  const re = /href=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(String(html ?? "")))) {
    const url = decodeEntities(m[1]);
    if (pattern.test(url) && !out.includes(url)) out.push(url);
  }
  return out;
}

/**
 * Monta uma fonte do portal: tenta os endereços de sempre do trimestre e, se o
 * site tiver mudado, procura o link da página na listagem.
 */
function dsaSource({ id, folder, keep, candidates, listing, slug, options, variant }) {
  return {
    id,
    folder,
    keep,
    archive: "file",
    options,
    variant,

    async quarter(ctx, date, opts) {
      const [y, mo] = date.split("-").map(Number);
      const q = { quarter: Math.floor((mo - 1) / 3) + 1, year: y };
      const tried = [];
      for (const url of candidates(q, opts)) {
        tried.push(url);
        let html;
        try {
          html = await ctx.fetchText(url);
        } catch (error) {
          // Página do trimestre que ainda não existe: o site responde 404,
          // 500 ou outro erro HTTP. Só falha de rede (sem status) é "sem conexão".
          if (error?.status) continue;
          throw error;
        }
        const entries = parseQuarterTable(html, q);
        if (entries.length) return { url, entries };
      }
      let list = "";
      try {
        list = await ctx.fetchText(listing(opts));
      } catch (error) {
        if (!error?.status) throw error;
      }
      for (const url of findLinks(list, slug(q, opts))) {
        if (tried.includes(url)) continue;
        try {
          const entries = parseQuarterTable(await ctx.fetchText(url), q);
          if (entries.length) return { url, entries };
        } catch (error) {
          if (!error?.status) throw error;
        }
      }
      // Trimestre ainda não publicado (o Vida e Saúde costuma atrasar).
      return { url: null, entries: [] };
    },

    async details(_ctx, entry) {
      return { size: entry.size ?? null };
    },

    async resolve(_ctx, entry) {
      return { url: entry.url, size: entry.size ?? null };
    },
  };
}

const provai = dsaSource({
  id: "provai",
  folder: "Provai e Vede",
  keep: 4,
  options: (raw = {}) => ({ version: raw.version === "libras" ? "libras" : "normal" }),
  variant: (opts) => opts.version,
  candidates: ({ quarter, year }, opts) =>
    opts.version === "libras"
      ? [
          `${SITE}/pt/possibilidades/video/provai-e-vede-${year}-${quarter}o-trimestre-libras/`,
          `${SITE}/pt/mordomia-crista/video/provai-e-vede-${year}-${quarter}o-trimestre-libras/`,
        ]
      : [`${SITE}/pt/mordomia-crista/video/provai-e-vede-${year}-${quarter}o-trimestre/`],
  listing: (opts) =>
    opts.version === "libras" ? `${SITE}/pt/tipo-de-arquivo/video/` : `${SITE}/pt/kits/provai-e-vede/`,
  slug: ({ quarter, year }, opts) =>
    new RegExp(
      `provai-e-vede-${year}-${quarter}o-trimestre${opts.version === "libras" ? "-libras" : ""}/?$`
    ),
});

const health = dsaSource({
  id: "health",
  folder: "Momento Vida e Saúde",
  // Vídeos de 300 a 780 MB: poucos no disco.
  keep: 2,
  options: () => ({}),
  variant: () => "default",
  candidates: ({ quarter, year }) => [`${SITE}/pt/saude/video/momento-vida-e-saude-${quarter}trim-${year}/`],
  listing: () => `${SITE}/pt/departamento/saude/`,
  slug: ({ quarter, year }) => new RegExp(`momento-vida-e-saude-${quarter}trim-${year}/?$`),
});

module.exports = { SITE, parseQuarterTable, findLinks, dateFromFile, provai, health };
