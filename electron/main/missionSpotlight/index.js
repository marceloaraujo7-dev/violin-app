"use strict";

/**
 * Informativo Mundial das Missões: acha o vídeo do sábado no blog do Daniel
 * Gonçalves e deixa pronto no disco, para o culto não depender da internet.
 *
 * O Daniel autorizou o LouvorJA Violin a baixar do site dele, com os créditos
 * e os links dele no programa. Por isso o download passa SEMPRE pelo link do
 * contador da página ("?download=1&…"): cada igreja conta como um download lá,
 * como quem baixa pelo navegador. Nada é guardado em servidor do projeto —
 * cada computador baixa direto da fonte.
 *
 * Os vídeos ficam em `<vídeos>/Informativo Mundial/AAAA-MM-DD_<idioma>_<altura>.mp4`,
 * com um `.json` ao lado (título, sábado, idioma). Só os sábados mais recentes
 * ficam: os antigos saem sozinhos.
 */

const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");
const { pipeline } = require("stream/promises");
const parse = require("./parse.js");
const { extractZip } = require("../onlineVideo/unzip.js");

const FOLDER = "Informativo Mundial";
/** Quantos sábados ficam no disco. Um trimestre tem 13. */
const KEEP_SATURDAYS = 6;
/** Página de trimestre lida há pouco não é buscada de novo. */
const PAGE_TTL_MS = 10 * 60 * 1000;
const LANGS = new Set(Object.values(parse.LANGUAGES));

function failure(kind, extra = {}) {
  return { ok: false, error: { kind, ...extra } };
}

function isIsoDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function fileKey(date, lang, height) {
  return `${date}_${lang}_${height || "video"}`;
}

/**
 * Serviço com dependências injetáveis: os testes passam um `fetch` falso e
 * pastas temporárias; o app usa o `net.fetch` do Electron (proxy e
 * certificados do sistema) e as pastas de `paths.js`.
 */
function createService({ fetch, videosDir, tempDir, now = () => new Date() }) {
  const pageCache = new Map();
  const inflight = new Map();

  const rootDir = () => path.join(videosDir(), FOLDER);

  async function fetchText(url) {
    const cached = pageCache.get(url);
    if (cached && now().getTime() - cached.at < PAGE_TTL_MS) return cached.text;
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) {
      const error = new Error(`HTTP ${res.status}`);
      error.status = res.status;
      throw error;
    }
    const text = await res.text();
    pageCache.set(url, { at: now().getTime(), text });
    return text;
  }

  /**
   * Sábados do trimestre de `date`. Primeiro o endereço de sempre; se o site
   * tiver mudado o endereço, procura o trimestre pelo nome no menu.
   */
  async function quarterEntries(date) {
    const { quarter, year } = parse.quarterOf(date);
    const direct = parse.quarterUrl(quarter, year);
    let html = null;
    try {
      html = await fetchText(direct);
    } catch (error) {
      if (error?.status !== 404) throw error;
    }
    let entries = html ? parse.parseQuarterPage(html) : [];
    if (entries.length) return { url: direct, entries };

    const menuHtml = await fetchText(`${parse.SITE}/informativo-mundial/`);
    const found = parse.parseQuarterMenu(menuHtml).find((m) => m.quarter === quarter && m.year === year);
    if (!found) return { url: null, entries: [] };
    entries = parse.parseQuarterPage(await fetchText(found.url));
    return { url: found.url, entries };
  }

  function localFiles() {
    let names = [];
    try {
      names = fs.readdirSync(rootDir());
    } catch {
      return [];
    }
    const out = [];
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(path.join(rootDir(), name), "utf8"));
        const file = path.join(rootDir(), meta.file);
        if (!fs.existsSync(file)) continue;
        out.push({ ...meta, path: file });
      } catch {
        /* meta corrompida: o vídeo é baixado de novo quando pedido */
      }
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function localFor(date, lang, quality) {
    const all = localFiles().filter((f) => f.date === date && f.lang === lang);
    if (!all.length) return null;
    const sorted = all.sort((a, b) => (a.height || 0) - (b.height || 0));
    return quality === "light" ? sorted[0] : sorted[sorted.length - 1];
  }

  /**
   * O que existe para um sábado: título, se já saiu (ou só para membros), os
   * idiomas e o que já está no disco. `date` padrão: o sábado desta semana.
   */
  async function week({ date } = {}) {
    const target = isIsoDate(date) ? date : parse.upcomingSaturday(now());
    let quarter;
    try {
      quarter = await quarterEntries(target);
    } catch (error) {
      return failure("network", { message: String(error?.message || error) });
    }
    const entry = quarter.entries.find((e) => e.date === target);
    const local = localFiles().filter((f) => f.date === target);
    if (!entry) return { ok: true, date: target, listed: false, local };
    const base = {
      ok: true,
      date: target,
      listed: true,
      number: entry.number,
      title: entry.title,
      pageUrl: entry.url,
      membersOnly: entry.membersOnly,
      quarterUrl: quarter.url,
      local,
    };
    if (entry.membersOnly) return { ...base, languages: [], videos: [] };
    let page;
    try {
      page = parse.parseSaturdayPage(await fetchText(entry.url));
    } catch (error) {
      return failure("network", { message: String(error?.message || error) });
    }
    const videos = page.downloads
      .filter((d) => d.kind === "video" && d.lang)
      .map(({ lang, height, size, label }) => ({ lang, height, size, label }));
    return { ...base, languages: parse.availableLanguages(page.downloads), videos };
  }

  /** Lista do trimestre de `date`, com o que já está baixado em cada sábado. */
  async function quarter({ date } = {}) {
    const target = isIsoDate(date) ? date : parse.upcomingSaturday(now());
    try {
      const { url, entries } = await quarterEntries(target);
      const local = localFiles();
      return {
        ok: true,
        date: target,
        quarterUrl: url,
        entries: entries.map((e) => ({ ...e, local: local.filter((f) => f.date === e.date) })),
      };
    } catch (error) {
      return failure("network", { message: String(error?.message || error) });
    }
  }

  async function downloadTo(url, dest, onProgress, signal) {
    const res = await fetch(url, { redirect: "follow", signal });
    if (!res.ok || !res.body) {
      const error = new Error(`HTTP ${res.status}`);
      error.status = res.status;
      throw error;
    }
    const total = Number(res.headers.get("content-length")) || 0;
    let received = 0;
    let lastReport = 0;
    const body = Readable.fromWeb(res.body);
    body.on("data", (chunk) => {
      received += chunk.length;
      const t = Date.now();
      if (t - lastReport > 200) {
        lastReport = t;
        onProgress?.({ received, total });
      }
    });
    await pipeline(body, fs.createWriteStream(dest));
    onProgress?.({ received, total: total || received });
    return { finalUrl: res.url, size: received };
  }

  function findVideo(dir) {
    const found = [];
    const walk = (d) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        if (entry.name === "__MACOSX" || entry.name.startsWith("._")) continue;
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(mp4|m4v|mov|webm|mkv)$/i.test(entry.name)) found.push({ full, size: fs.statSync(full).size });
      }
    };
    walk(dir);
    found.sort((a, b) => b.size - a.size);
    return found[0]?.full || null;
  }

  /** Deixa só os `keep` sábados mais recentes no disco. */
  function prune(keep = KEEP_SATURDAYS) {
    const files = localFiles();
    const dates = [...new Set(files.map((f) => f.date))].sort().reverse();
    const drop = new Set(dates.slice(Math.max(1, keep)));
    let removed = 0;
    for (const f of files) {
      if (!drop.has(f.date)) continue;
      for (const p of [f.path, path.join(rootDir(), `${path.parse(f.file).name}.json`)]) {
        try {
          fs.rmSync(p, { force: true });
        } catch {
          /* arquivo aberto no player: sai na próxima limpeza */
        }
      }
      removed++;
    }
    return removed;
  }

  async function doDownload({ date, lang, quality }, onProgress, signal) {
    const info = await week({ date });
    if (!info.ok) return info;
    if (!info.listed) return failure("not_listed", { date: info.date });
    if (info.membersOnly) return failure("members_only", { date: info.date, pageUrl: info.pageUrl });

    const page = parse.parseSaturdayPage(await fetchText(info.pageUrl));
    const pick = parse.pickDownload(page.downloads, lang, quality);
    if (!pick) return failure("language_unavailable", { languages: info.languages });

    const existing = localFor(info.date, lang, quality);
    if (existing && existing.height === pick.height) return { ok: true, cached: true, ...existing };

    const key = fileKey(info.date, lang, pick.height);
    const work = path.join(tempDir(), `${key}-${process.pid}-${Date.now()}`);
    fs.mkdirSync(work, { recursive: true });
    try {
      const zip = path.join(work, "download.zip");
      const got = await downloadTo(pick.url, zip, onProgress, signal);
      const unpacked = path.join(work, "unzipped");
      let video;
      try {
        await extractZip(zip, unpacked, { signal });
        video = findVideo(unpacked);
      } catch {
        // Alguma semana pode vir o .mp4 direto, sem zip.
        if (/\.(mp4|m4v|mov)(\?|$)/i.test(got.finalUrl || "")) video = zip;
      }
      if (!video) return failure("bad_file");

      fs.mkdirSync(rootDir(), { recursive: true });
      const fileName = `${key}${path.extname(video).toLowerCase() || ".mp4"}`;
      const dest = path.join(rootDir(), fileName);
      const partial = `${dest}.part`;
      fs.copyFileSync(video, partial);
      fs.renameSync(partial, dest);
      const meta = {
        date: info.date,
        number: info.number,
        title: info.title,
        lang,
        height: pick.height,
        quality: quality === "light" ? "light" : "hd",
        file: fileName,
        size: fs.statSync(dest).size,
        pageUrl: info.pageUrl,
        downloadedAt: now().toISOString(),
      };
      fs.writeFileSync(path.join(rootDir(), `${key}.json`), JSON.stringify(meta, null, 2));
      prune();
      return { ok: true, cached: false, ...meta, path: dest };
    } catch (error) {
      if (signal?.aborted) return failure("cancelled");
      return failure("network", { message: String(error?.message || error) });
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }

  /**
   * Baixa (ou devolve o que já está no disco) o vídeo de um sábado.
   * Dois pedidos iguais ao mesmo tempo (módulo + liturgia) dividem o download.
   */
  function download(opts = {}, onProgress) {
    const date = isIsoDate(opts.date) ? opts.date : parse.upcomingSaturday(now());
    const lang = LANGS.has(opts.lang) ? opts.lang : "pt";
    const quality = opts.quality === "light" ? "light" : "hd";
    const key = `${date}|${lang}|${quality}`;
    const running = inflight.get(key);
    if (running) {
      running.listeners.add(onProgress);
      return running.promise;
    }
    const controller = new AbortController();
    const listeners = new Set([onProgress]);
    const report = (p) => listeners.forEach((fn) => fn?.({ date, lang, quality, ...p }));
    const promise = doDownload({ date, lang, quality }, report, controller.signal).finally(() =>
      inflight.delete(key)
    );
    inflight.set(key, { promise, listeners, controller });
    return promise;
  }

  function cancel(opts = {}) {
    let cancelled = false;
    for (const [key, job] of inflight) {
      if (!opts.date || key.startsWith(`${opts.date}|`)) {
        job.controller.abort();
        cancelled = true;
      }
    }
    return cancelled;
  }

  return { week, quarter, download, cancel, local: localFiles, prune, rootDir };
}

let service = null;

function defaultService() {
  if (!service) {
    // Require tardio: os testes usam o serviço sem Electron.
    const electron = require("electron");
    const paths = require("../paths.js");
    service = createService({
      fetch: (url, init) => electron.net.fetch(url, init),
      videosDir: () => paths.videosDir(),
      tempDir: () => path.join(paths.dataDir(), "temp", "downloads", "informativo"),
    });
  }
  return service;
}

function registerIpc(ipcMain) {
  const send = (sender, channel, data) => {
    try {
      if (!sender.isDestroyed()) sender.send(channel, data);
    } catch {
      /* janela fechada no meio do download */
    }
  };
  ipcMain.handle("missionSpotlight:week", (_e, opts) => defaultService().week(opts || {}));
  ipcMain.handle("missionSpotlight:quarter", (_e, opts) => defaultService().quarter(opts || {}));
  ipcMain.handle("missionSpotlight:local", () => defaultService().local());
  ipcMain.handle("missionSpotlight:cancel", (_e, opts) => defaultService().cancel(opts || {}));
  ipcMain.handle("missionSpotlight:openFolder", async () => {
    const dir = defaultService().rootDir();
    fs.mkdirSync(dir, { recursive: true });
    const error = await require("electron").shell.openPath(dir);
    return { ok: !error, error: error || null };
  });
  ipcMain.handle("missionSpotlight:download", (event, opts) =>
    defaultService().download(opts || {}, (progress) =>
      send(event.sender, "missionSpotlight:progress", progress)
    )
  );
}

module.exports = { createService, registerIpc, FOLDER, KEEP_SATURDAYS };
