"use strict";

/**
 * Vídeos do Sábado: acha o vídeo da semana de cada série e deixa pronto no
 * disco, para o culto não depender da internet.
 *
 * Cada série é uma "fonte" (`sources/`): Informativo Mundial (blog do Daniel
 * Gonçalves, com autorização dele), Provai e Vede e Momento Vida e Saúde
 * (portal oficial de downloads da DSA). A fonte sabe achar os sábados do
 * trimestre e o link do arquivo; este serviço baixa, guarda, lista e limpa.
 *
 * Nada passa por servidor do projeto: cada computador baixa direto da fonte.
 * Os vídeos ficam em `<vídeos>/<série>/AAAA-MM-DD_<variante>.mp4`, com um
 * `.json` ao lado (título, sábado, variante). Só os sábados mais recentes de
 * cada série ficam; os antigos saem sozinhos.
 */

const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");
const { pipeline } = require("stream/promises");
const { extractZip } = require("../onlineVideo/unzip.js");
const informativo = require("./sources/informativo.js");
const { provai, health } = require("./sources/dsa.js");
const verdade = require("./sources/verdade.js");

/** Página lida há pouco não é buscada de novo. */
const PAGE_TTL_MS = 10 * 60 * 1000;

const DEFAULT_SOURCES = [informativo, provai, health, verdade];

function failure(kind, extra = {}) {
  return { ok: false, error: { kind, ...extra } };
}

function isIsoDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function pad(n) {
  return String(n).padStart(2, "0");
}

/** Sábado desta semana em `AAAA-MM-DD` (hoje, se já for sábado). */
function upcomingSaturday(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Serviço com dependências injetáveis: os testes passam um `fetch` falso,
 * pastas temporárias e fontes; o app usa o `net.fetch` do Electron (proxy e
 * certificados do sistema) e as pastas de `paths.js`.
 */
function createService({
  fetch,
  videosDir,
  tempDir,
  now = () => new Date(),
  sources = DEFAULT_SOURCES,
  youtube = null,
}) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const pageCache = new Map();
  const inflight = new Map();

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
  const ctx = { fetchText };

  function sourceOf(id) {
    return byId.get(id) || byId.get("informativo") || sources[0];
  }

  const rootDir = (source) => path.join(videosDir(), source.folder);

  /** Variante de um `.json` antigo (antes da variante ser gravada). */
  function variantOfMeta(source, meta) {
    if (meta.variant) return meta.variant;
    if (source.id === "informativo") return `${meta.lang}_${meta.quality === "light" ? "light" : "hd"}`;
    return "default";
  }

  function localFiles(source) {
    let names = [];
    try {
      names = fs.readdirSync(rootDir(source));
    } catch {
      return [];
    }
    const out = [];
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(path.join(rootDir(source), name), "utf8"));
        const file = path.join(rootDir(source), meta.file);
        if (!fs.existsSync(file)) continue;
        out.push({ ...meta, source: source.id, variant: variantOfMeta(source, meta), path: file });
      } catch {
        /* meta corrompida: o vídeo é baixado de novo quando pedido */
      }
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function targetDate(date) {
    return isIsoDate(date) ? date : upcomingSaturday(now());
  }

  /**
   * O que existe para um sábado de uma série: título, se já saiu (ou é só
   * para membros), detalhes da fonte (idiomas, tamanho) e o que está no disco.
   */
  async function week({ source: sourceId, date, options } = {}) {
    const source = sourceOf(sourceId);
    const opts = source.options(options);
    const target = targetDate(date);
    let quarter;
    try {
      quarter = await source.quarter(ctx, target, opts);
    } catch (error) {
      return failure("network", { message: String(error?.message || error) });
    }
    const entry = quarter.entries.find((e) => e.date === target);
    const local = localFiles(source).filter((f) => f.date === target);
    const base = { ok: true, source: source.id, date: target, quarterUrl: quarter.url, local };
    if (!entry) return { ...base, listed: false };
    const info = {
      ...base,
      listed: true,
      number: entry.number,
      title: entry.title,
      pageUrl: entry.url,
      membersOnly: !!entry.membersOnly,
    };
    if (entry.membersOnly) return info;
    try {
      return { ...info, ...(await source.details(ctx, entry, opts)) };
    } catch (error) {
      return failure("network", { message: String(error?.message || error) });
    }
  }

  /** Sábados do trimestre de `date`, com o que já está baixado em cada um. */
  async function quarter({ source: sourceId, date, options } = {}) {
    const source = sourceOf(sourceId);
    const opts = source.options(options);
    const target = targetDate(date);
    try {
      const { url, entries } = await source.quarter(ctx, target, opts);
      const local = localFiles(source);
      return {
        ok: true,
        source: source.id,
        date: target,
        quarterUrl: url,
        entries: entries.map(({ number, title, date: d, membersOnly, size, thumb }) => ({
          number,
          title,
          date: d,
          membersOnly: !!membersOnly,
          size: size ?? null,
          thumb: thumb ?? null,
          local: local.filter((f) => f.date === d),
        })),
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
    return { finalUrl: res.url || url, size: received };
  }

  function findVideo(dir) {
    const found = [];
    const walk = (d) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        if (entry.name === "__MACOSX" || entry.name.startsWith("._")) continue;
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(mp4|m4v|mov|webm|mkv)$/i.test(entry.name))
          found.push({ full, size: fs.statSync(full).size });
      }
    };
    walk(dir);
    found.sort((a, b) => b.size - a.size);
    return found[0]?.full || null;
  }

  /** Deixa só os `keep` sábados mais recentes da série no disco. */
  function prune(source, keep = source.keep) {
    const files = localFiles(source);
    const dates = [...new Set(files.map((f) => f.date))].sort().reverse();
    const drop = new Set(dates.slice(Math.max(1, keep)));
    let removed = 0;
    for (const f of files) {
      if (!drop.has(f.date)) continue;
      for (const p of [f.path, path.join(rootDir(source), `${path.parse(f.file).name}.json`)]) {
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

  async function doDownload(source, date, opts, onProgress, signal) {
    const info = await week({ source: source.id, date, options: opts });
    if (!info.ok) return info;
    if (!info.listed) return failure("not_listed", { date: info.date });
    if (info.membersOnly) return failure("members_only", { date: info.date, pageUrl: info.pageUrl });

    const variant = source.variant(opts);
    const existing = info.local.find((f) => f.variant === variant);
    if (existing) return { ok: true, cached: true, ...existing };

    const quarterInfo = await source.quarter(ctx, info.date, opts);
    const entry = quarterInfo.entries.find((e) => e.date === info.date);
    let pick;
    try {
      pick = await source.resolve(ctx, entry, opts);
    } catch (error) {
      return failure("network", { message: String(error?.message || error) });
    }
    if (pick.error) return failure(pick.error, { languages: info.languages });

    const key = `${info.date}_${variant}`;
    const work = path.join(tempDir(), `${source.id}-${key}-${process.pid}-${Date.now()}`);
    fs.mkdirSync(work, { recursive: true });
    try {
      let video = null;
      let got = null;
      const raw = path.join(work, source.archive === "zip" ? "download.zip" : "download.bin");
      if (source.archive === "youtube") {
        // Mesmo yt-dlp do Vídeos On-line; o arquivo pronto é copiado para a pasta da série.
        if (!youtube) return failure("unsupported");
        const res = await youtube.download(pick.youtubeId, onProgress, signal);
        if (!res.ok) return failure(signal?.aborted ? "cancelled" : res.kind || "network");
        video = res.path;
      } else {
        got = await downloadTo(pick.url, raw, onProgress, signal);
      }
      if (source.archive === "zip") {
        try {
          const unpacked = path.join(work, "unzipped");
          await extractZip(raw, unpacked, { signal });
          video = findVideo(unpacked);
        } catch {
          // Alguma semana pode vir o .mp4 direto, sem zip.
          if (/\.(mp4|m4v|mov)(\?|$)/i.test(got?.finalUrl || "")) video = raw;
        }
      } else if (source.archive !== "youtube") {
        video = raw;
      }
      if (!video) return failure("bad_file");

      fs.mkdirSync(rootDir(source), { recursive: true });
      const ext = path.extname(video).toLowerCase();
      const fileName = `${key}${ext && ext !== ".bin" ? ext : ".mp4"}`;
      const dest = path.join(rootDir(source), fileName);
      const partial = `${dest}.part`;
      fs.copyFileSync(video, partial);
      fs.renameSync(partial, dest);
      const meta = {
        date: info.date,
        number: info.number,
        title: info.title,
        variant,
        ...opts,
        height: pick.height ?? null,
        file: fileName,
        size: fs.statSync(dest).size,
        pageUrl: info.pageUrl ?? null,
        downloadedAt: now().toISOString(),
      };
      fs.writeFileSync(path.join(rootDir(source), `${key}.json`), JSON.stringify(meta, null, 2));
      prune(source);
      if (source.archive === "youtube") await youtube.release?.(pick.youtubeId);
      return { ok: true, cached: false, ...meta, source: source.id, path: dest };
    } catch (error) {
      if (signal?.aborted) return failure("cancelled");
      return failure("network", { message: String(error?.message || error) });
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }

  /**
   * Baixa (ou devolve o que já está no disco) o vídeo de um sábado. Dois
   * pedidos iguais ao mesmo tempo (módulo + liturgia) dividem o download.
   */
  function download({ source: sourceId, date, options } = {}, onProgress) {
    const source = sourceOf(sourceId);
    const opts = source.options(options);
    const target = targetDate(date);
    const key = `${source.id}|${target}|${source.variant(opts)}`;
    const running = inflight.get(key);
    if (running) {
      running.listeners.add(onProgress);
      return running.promise;
    }
    const controller = new AbortController();
    const listeners = new Set([onProgress]);
    const report = (p) =>
      listeners.forEach((fn) => fn?.({ source: source.id, date: target, variant: source.variant(opts), ...p }));
    const promise = doDownload(source, target, opts, report, controller.signal).finally(() =>
      inflight.delete(key)
    );
    inflight.set(key, { promise, listeners, controller });
    return promise;
  }

  function cancel({ source: sourceId, date } = {}) {
    let cancelled = false;
    for (const [key, job] of inflight) {
      const [s, d] = key.split("|");
      if ((!sourceId || s === sourceId) && (!date || d === date)) {
        job.controller.abort();
        cancelled = true;
      }
    }
    return cancelled;
  }

  /** Apaga o vídeo baixado de um sábado (o botão "remover download"). */
  function remove({ source: sourceId, date, variant } = {}) {
    const source = sourceOf(sourceId);
    let removed = 0;
    for (const f of localFiles(source)) {
      if (f.date !== date || (variant && f.variant !== variant)) continue;
      for (const p of [f.path, path.join(rootDir(source), `${path.parse(f.file).name}.json`)]) {
        fs.rmSync(p, { force: true });
      }
      removed++;
    }
    return { ok: removed > 0, removed };
  }

  return {
    week,
    quarter,
    download,
    cancel,
    remove,
    local: ({ source } = {}) => localFiles(sourceOf(source)),
    prune: (sourceId, keep) => prune(sourceOf(sourceId), keep),
    rootDir: (sourceId) => rootDir(sourceOf(sourceId)),
    sources: () => sources.map((s) => s.id),
  };
}

const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|wmv)$/i;

/**
 * "Da minha pasta": vídeos que a igreja já tem (recebidos por WhatsApp, pendrive,
 * Drive…). Só lista, sem subpastas, em ordem de nome — quem numera os arquivos
 * escolhe a ordem.
 */
function listVideoFolder(dir) {
  if (typeof dir !== "string" || !dir) return { ok: false, error: { kind: "no_folder" } };
  let names;
  try {
    names = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { ok: false, error: { kind: "folder_unreadable" } };
  }
  const files = names
    .filter((e) => e.isFile() && VIDEO_EXT.test(e.name) && !e.name.startsWith("."))
    .map((e) => {
      const full = path.join(dir, e.name);
      const st = fs.statSync(full);
      return { name: e.name, title: path.parse(e.name).name, path: full, size: st.size, mtimeMs: st.mtimeMs };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
  return { ok: true, dir, files };
}

/**
 * Download pelo YouTube com o gerenciador do Vídeos On-line (yt-dlp e ffmpeg já
 * instalados e atualizados por ele). Vídeo que não estava no cache antes sai
 * de lá depois de copiado: fica só na pasta da série, sem ocupar espaço dobrado.
 */
function youtubeAdapter() {
  const onlineVideo = require("../onlineVideo/index.js");
  const hadBefore = new Set();
  return {
    async download(id, onProgress, signal) {
      const manager = onlineVideo.getManager();
      if (manager.store.has(id)) hadBefore.add(id);
      const stop = () => manager.cancel(id);
      signal?.addEventListener("abort", stop, { once: true });
      try {
        const res = await manager.ensure(id, { priority: "foreground", keep: false }, (p) => {
          if (typeof p.percent === "number") onProgress?.({ percent: Math.round(p.percent) });
        });
        if (!res?.ok) return { ok: false, kind: res?.error?.kind === "cancelled" ? "cancelled" : "network" };
        const file = await onlineVideo.fileFor(id);
        return file ? { ok: true, path: file } : { ok: false, kind: "bad_file" };
      } finally {
        signal?.removeEventListener("abort", stop);
      }
    },
    async release(id) {
      if (hadBefore.has(id)) return;
      try {
        await onlineVideo.getManager().remove(id);
      } catch {
        /* fica no cache do Vídeos On-line; a limpeza dele cuida */
      }
    },
  };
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
      tempDir: () => path.join(paths.dataDir(), "temp", "downloads", "saturday-videos"),
      youtube: youtubeAdapter(),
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
  ipcMain.handle("saturdayVideos:week", (_e, opts) => defaultService().week(opts || {}));
  ipcMain.handle("saturdayVideos:quarter", (_e, opts) => defaultService().quarter(opts || {}));
  ipcMain.handle("saturdayVideos:local", (_e, opts) => defaultService().local(opts || {}));
  ipcMain.handle("saturdayVideos:cancel", (_e, opts) => defaultService().cancel(opts || {}));
  ipcMain.handle("saturdayVideos:remove", (_e, opts) => defaultService().remove(opts || {}));
  ipcMain.handle("saturdayVideos:openFolder", async (_e, opts) => {
    const dir = defaultService().rootDir(opts?.source);
    fs.mkdirSync(dir, { recursive: true });
    const error = await require("electron").shell.openPath(dir);
    return { ok: !error, error: error || null };
  });
  // "Mostrar na pasta": abre o Explorer/Finder com o arquivo já selecionado.
  ipcMain.handle("saturdayVideos:showFile", (_e, file) => {
    if (typeof file !== "string" || !path.isAbsolute(file)) return { ok: false };
    try {
      if (!fs.statSync(file).isFile()) return { ok: false };
    } catch {
      return { ok: false };
    }
    require("electron").shell.showItemInFolder(file);
    return { ok: true };
  });
  ipcMain.handle("saturdayVideos:listFolder", (_e, dir) => listVideoFolder(dir));
  ipcMain.handle("saturdayVideos:pickFolder", async (event) => {
    const { dialog, BrowserWindow } = require("electron");
    const win = BrowserWindow.fromWebContents(event.sender);
    console.log("[saturdayVideos] escolher pasta", win ? "(janela)" : "(sem janela)");
    const opts = { properties: ["openDirectory"] };
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    return res.canceled ? null : (res.filePaths[0] ?? null);
  });
  ipcMain.handle("saturdayVideos:download", (event, opts) =>
    defaultService().download(opts || {}, (progress) =>
      send(event.sender, "saturdayVideos:progress", progress)
    )
  );
}

module.exports = { createService, registerIpc, upcomingSaturday, listVideoFolder, DEFAULT_SOURCES };
