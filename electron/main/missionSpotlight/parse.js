"use strict";

/**
 * Leitura das páginas do Informativo Mundial das Missões no blog do Daniel
 * Gonçalves (daniellocutor.com.br), com autorização dele.
 *
 * Funções puras sobre o HTML: nada de rede aqui, para os testes rodarem com
 * as páginas de verdade guardadas como exemplo. O site é WordPress e muda de
 * tema às vezes, então a leitura se apoia no TEXTO que o operador vê
 * ("10 – Título – 05/12/26: Download", "Vídeo em Português 1920x1080p"), não
 * em classes CSS — e os códigos dos links (`redirlink=…`) mudam toda semana.
 */

const SITE = "https://www.daniellocutor.com.br";

/** Idiomas que o site oferece, pelo nome que aparece no botão. */
const LANGUAGES = {
  portugues: "pt",
  espanhol: "es",
  ingles: "en",
  frances: "fr",
  chines: "zh",
};

const MONTHS = [
  "janeiro",
  "fevereiro",
  "marco",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

function decodeEntities(text) {
  return String(text || "")
    .replace(/&#0*38;|&amp;/g, "&")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&#8217;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Sem acento e minúsculo: "Português" → "portugues". */
function fold(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function isoDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** O sábado desta semana (hoje, se já for sábado), em `AAAA-MM-DD`. */
function upcomingSaturday(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  return isoDate(d);
}

/** Trimestre de uma data `AAAA-MM-DD`: `{ quarter: 1..4, year }`. */
function quarterOf(iso) {
  const [year, month] = String(iso).split("-").map(Number);
  return { quarter: Math.floor((month - 1) / 3) + 1, year };
}

/** Endereço que o site usa hoje para um trimestre. */
function quarterUrl(quarter, year) {
  return `${SITE}/informativo-mundial/${quarter}o-trimestre-${year}/`;
}

function absolute(href) {
  const raw = decodeEntities(href).trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("/")) return SITE + raw;
  if (raw.startsWith("?")) return SITE + "/" + raw;
  return raw;
}

function anchors(html) {
  const out = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(m[1]);
    if (!href) continue;
    out.push({ href: absolute(href[1]), text: stripTags(m[2]), index: m.index, end: re.lastIndex });
  }
  return out;
}

/**
 * Links do menu "Informativo Mundial": `{ quarter, year, url }` para cada
 * "4º Trimestre 2026". Plano B quando o endereço do trimestre muda (os de
 * 2025, por exemplo, já mudaram de lugar).
 */
function parseQuarterMenu(html) {
  const seen = new Set();
  const out = [];
  for (const a of anchors(html)) {
    const m = /^([1-4])\s*[ºo°]\s*trimestre\s*(\d{4})$/i.exec(a.text);
    if (!m) continue;
    const key = `${m[1]}-${m[2]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ quarter: Number(m[1]), year: Number(m[2]), url: a.href });
  }
  return out;
}

/** Link que leva à página de quem é membro, não a um sábado publicado. */
function isMembersLink(url) {
  return /seja-membro|\/membership/i.test(url);
}

/**
 * Índice do trimestre: um parágrafo por sábado, "N – Título – DD/MM/AA: Download".
 * Devolve `{ number, title, date: "AAAA-MM-DD", url, membersOnly }`.
 */
function parseQuarterPage(html) {
  const out = [];
  const re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = re.exec(html))) {
    const inner = m[1];
    const text = stripTags(inner);
    const row = /^(\d{1,2})\s*[–—-]\s*(.+?)\s*[–—-]\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/.exec(text);
    if (!row) continue;
    const link = anchors(inner)[0];
    if (!link) continue;
    const yy = Number(row[5]);
    const year = yy < 100 ? 2000 + yy : yy;
    out.push({
      number: Number(row[1]),
      title: row[2].trim(),
      date: `${year}-${pad(row[4])}-${pad(row[3])}`,
      url: link.href,
      membersOnly: isMembersLink(link.href),
    });
  }
  return out;
}

/**
 * Página do sábado: título e os botões de download do plugin contador.
 * Cada botão: `{ label, kind: "video"|"text", lang, height, size, url }`.
 */
function parseSaturdayPage(html) {
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const downloads = [];
  for (const a of anchors(html)) {
    if (!/[?&]download=1\b/.test(a.href)) continue;
    const label = a.text.replace(/^download\s*:\s*/i, "").trim();
    const folded = fold(label);
    const video = /^video em\s+([a-z]+)/.exec(folded);
    const res = /(\d{3,4})\s*x\s*(\d{3,4})\s*p?/i.exec(label);
    const size = /\(([\d.,]+\s*[kmg]b)\)/i.exec(label);
    downloads.push({
      label,
      kind: video ? "video" : "text",
      lang: video ? LANGUAGES[video[1]] || null : null,
      height: res ? Number(res[2]) : null,
      size: size ? size[1].replace(/\s+/g, " ") : null,
      url: a.href,
    });
  }
  return { title: h1 ? stripTags(h1[1]) : "", downloads };
}

/**
 * Escolhe o vídeo para o idioma e a qualidade pedidos. "hd" pega a maior
 * resolução; "light" a menor. Sem o idioma, `null` — o operador escolhe outro,
 * em vez de receber um vídeo em língua que não pediu.
 */
function pickDownload(downloads, lang, quality = "hd") {
  const options = (downloads || []).filter((d) => d.kind === "video" && d.lang === lang);
  if (!options.length) return null;
  const sorted = [...options].sort((a, b) => (a.height || 0) - (b.height || 0));
  return quality === "light" ? sorted[0] : sorted[sorted.length - 1];
}

/** Idiomas com vídeo na página do sábado, na ordem em que aparecem. */
function availableLanguages(downloads) {
  return [...new Set((downloads || []).filter((d) => d.kind === "video" && d.lang).map((d) => d.lang))];
}

/** Data do sábado pelo endereço do post: "...-05-dezembro-2026/" → "2026-12-05". */
function dateFromPostUrl(url) {
  const m = /-(\d{1,2})-([a-zç]+)-(\d{4})\/?$/i.exec(fold(url));
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].replace("ç", "c"));
  if (month < 0) return null;
  return `${m[3]}-${pad(month + 1)}-${pad(m[1])}`;
}

module.exports = {
  SITE,
  LANGUAGES,
  decodeEntities,
  stripTags,
  fold,
  upcomingSaturday,
  quarterOf,
  quarterUrl,
  parseQuarterMenu,
  parseQuarterPage,
  parseSaturdayPage,
  pickDownload,
  availableLanguages,
  dateFromPostUrl,
  isMembersLink,
};
