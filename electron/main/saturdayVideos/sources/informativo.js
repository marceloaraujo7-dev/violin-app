"use strict";

/**
 * Fonte "Informativo Mundial das Missões": blog do Daniel Gonçalves (Daniel
 * Locutor), com autorização dele. O download passa SEMPRE pelo link do
 * contador da página ("?download=1&…"), para cada igreja contar como um
 * download lá. O arquivo vem em zip.
 */

const parse = require("./informativoParse.js");

const LANGS = new Set(Object.values(parse.LANGUAGES));

module.exports = {
  id: "informativo",
  folder: "Informativo Mundial",
  keep: 6,
  archive: "zip",

  options(raw = {}) {
    return {
      lang: LANGS.has(raw.lang) ? raw.lang : "pt",
      quality: raw.quality === "light" ? "light" : "hd",
    };
  },

  variant(opts) {
    return `${opts.lang}_${opts.quality}`;
  },

  /** Sábados do trimestre: endereço de sempre e, se mudou, pelo nome no menu. */
  async quarter(ctx, date) {
    const { quarter, year } = parse.quarterOf(date);
    const direct = parse.quarterUrl(quarter, year);
    let html = null;
    try {
      html = await ctx.fetchText(direct);
    } catch (error) {
      if (error?.status !== 404) throw error;
    }
    let entries = html ? parse.parseQuarterPage(html) : [];
    if (entries.length) return { url: direct, entries };

    const menu = parse.parseQuarterMenu(await ctx.fetchText(`${parse.SITE}/informativo-mundial/`));
    const found = menu.find((m) => m.quarter === quarter && m.year === year);
    if (!found) return { url: null, entries: [] };
    entries = parse.parseQuarterPage(await ctx.fetchText(found.url));
    return { url: found.url, entries };
  },

  /** Idiomas e tamanhos do sábado (lê a página do post). */
  async details(ctx, entry, opts) {
    const page = parse.parseSaturdayPage(await ctx.fetchText(entry.url));
    const videos = page.downloads
      .filter((d) => d.kind === "video" && d.lang)
      .map(({ lang, height, size }) => ({ lang, height, size }));
    const pick = parse.pickDownload(page.downloads, opts.lang, opts.quality);
    return {
      languages: parse.availableLanguages(page.downloads),
      videos,
      size: pick?.size ?? null,
    };
  },

  async resolve(ctx, entry, opts) {
    const page = parse.parseSaturdayPage(await ctx.fetchText(entry.url));
    const pick = parse.pickDownload(page.downloads, opts.lang, opts.quality);
    if (!pick) return { error: "language_unavailable" };
    return { url: pick.url, height: pick.height, size: pick.size };
  },
};
