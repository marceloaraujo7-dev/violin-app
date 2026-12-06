"use strict";

/**
 * Fonte "Verdade Seja Dita" (antigo Minuto Profético), da União Leste
 * Brasileira, publicada só no YouTube, numa playlist por ano. Cada vídeo traz
 * o sábado no título: "49 | Verdade Seja Dita | 05/12/2026 | O Milênio e o Fim
 * do Pecado 1".
 *
 * A lista vem do feed público da playlist (`/feeds/videos.xml`), que traz os
 * vídeos mais recentes — o bastante para o trimestre em curso. O download usa
 * o mesmo yt-dlp do módulo Vídeos On-line (injetado pelo serviço).
 */

const FEED = "https://www.youtube.com/feeds/videos.xml?playlist_id=";
const YEAR_PAGE = "https://videos.adventistas.org/pt/editoria/biblia/verdade-seja-dita-";

/** Playlists conhecidas; um ano novo é procurado na página oficial. */
const PLAYLISTS = { 2026: "PLHf90V1bQVoo0UCgh_BcESZmsJdMsTz0X" };

function decodeXml(text) {
  return String(text ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
}

function pad(n) {
  return String(n).padStart(2, "0");
}

/** Vídeos do feed: `[{ id, title, number, date, name }]`, só os que têm a data do sábado no título. */
function parseFeed(xml) {
  const out = [];
  const entries = String(xml ?? "").match(/<entry>[\s\S]*?<\/entry>/gi) || [];
  for (const entry of entries) {
    const id = entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
    const title = decodeXml(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").trim();
    if (!id || !title) continue;
    const m = title.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) continue;
    const date = `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
    const number = Number(title.match(/^\s*(\d{1,3})\s*\|/)?.[1]) || null;
    // O nome é o que vem depois da data: "O Milênio e o Fim do Pecado 1".
    const name = title.split("|").map((p) => p.trim()).filter(Boolean).pop() || title;
    out.push({ id, title, number, date, name });
  }
  return out;
}

/** Playlist do ano: a conhecida ou a que a página oficial do ano mostra. */
async function playlistFor(ctx, year) {
  if (PLAYLISTS[year]) return PLAYLISTS[year];
  try {
    const html = await ctx.fetchText(`${YEAR_PAGE}${year}/`);
    return html.match(/videoseries\?list=([\w-]+)/)?.[1] ?? null;
  } catch {
    return null;
  }
}

module.exports = {
  id: "verdade",
  folder: "Verdade Seja Dita",
  keep: 4,
  archive: "youtube",
  parseFeed,
  playlistFor,

  options: () => ({}),
  variant: () => "default",

  async quarter(ctx, date) {
    const [year, month] = date.split("-").map(Number);
    const quarter = Math.floor((month - 1) / 3) + 1;
    const list = await playlistFor(ctx, year);
    if (!list) return { url: null, entries: [] };
    const videos = parseFeed(await ctx.fetchText(`${FEED}${list}`));
    // Duas playlists se cruzam na virada do ano: a do ano anterior completa o feed.
    const inQuarter = videos.filter((v) => {
      const [y, m] = v.date.split("-").map(Number);
      return y === year && Math.floor((m - 1) / 3) + 1 === quarter;
    });
    const entries = inQuarter
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((v) => ({
        number: v.number,
        title: v.name,
        date: v.date,
        url: `https://www.youtube.com/watch?v=${v.id}`,
        youtubeId: v.id,
        thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
        membersOnly: false,
      }));
    return { url: `https://www.youtube.com/playlist?list=${list}`, entries };
  },

  async details() {
    return {};
  },

  async resolve(_ctx, entry) {
    return { youtubeId: entry.youtubeId };
  },
};
