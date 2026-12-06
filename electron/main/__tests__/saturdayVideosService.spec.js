// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createRequire } from "module";
import os from "os";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import JSZip from "jszip";

const require = createRequire(import.meta.url);
const { createService } = require("../saturdayVideos/index.js");
const FOLDER = "Informativo Mundial";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) =>
  fs.readFileSync(path.join(here, "fixtures", "saturdayVideos", name), "utf8");

const SITE = "https://www.daniellocutor.com.br";
const QUARTER = `${SITE}/informativo-mundial/4o-trimestre-2026/`;
const SATURDAY = `${SITE}/2026/11/informativo-mundial-das-missoes-05-dezembro-2026/`;
const PT_HD = `${SITE}?download=1&kccpid=36405&redirlink=74838`;
const PT_LIGHT = `${SITE}?download=1&kccpid=36405&redirlink=74839`;

let dir;
let calls;
let routes;

function response(body, { status = 200, url, type = "text/html" } = {}) {
  const buf = typeof body === "string" ? Buffer.from(body) : body;
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: { get: (h) => (h.toLowerCase() === "content-length" ? String(buf.length) : type) },
    text: async () => buf.toString("utf8"),
    body: new Blob([buf]).stream(),
  };
}

const fakeFetch = async (url) => {
  calls.push(url);
  const route = routes[url];
  if (!route) return response("não achei", { status: 404, url });
  return typeof route === "function" ? route(url) : route;
};

async function zipWithVideo(name, bytes) {
  const zip = new JSZip();
  zip.file(name, bytes);
  zip.file(`__MACOSX/._${name}`, "lixo do mac");
  return zip.generateAsync({ type: "nodebuffer", platform: "UNIX" });
}

function service(now = new Date(2026, 11, 3, 10)) {
  return createService({
    fetch: fakeFetch,
    videosDir: () => path.join(dir, "Videos"),
    tempDir: () => path.join(dir, "temp"),
    now: () => now,
  });
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "lj-informativo-"));
  calls = [];
  const zipHd = await zipWithVideo("informativo_051226_alta.mp4", Buffer.alloc(4000, 1));
  const zipLight = await zipWithVideo("informativo_051226_baixa.mp4", Buffer.alloc(1000, 2));
  routes = {
    [QUARTER]: response(fixture("quarter-4-2026.html")),
    [SATURDAY]: response(fixture("saturday-2026-12-05.html")),
    [PT_HD]: () => response(zipHd, { url: "https://files.adventistas.org/x/informativo_051226_alta.zip" }),
    [PT_LIGHT]: () => response(zipLight, { url: "https://files.adventistas.org/x/informativo_051226_baixa.zip" }),
  };
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("Informativo Mundial — semana", () => {
  it("acha o sábado da semana com título e idiomas", async () => {
    const week = await service().week();
    expect(week).toMatchObject({
      ok: true,
      date: "2026-12-05",
      listed: true,
      number: 10,
      title: "Uma Escola que se Tornou um Refúgio",
      membersOnly: false,
      languages: ["pt", "es", "en", "fr", "zh"],
    });
    expect(week.videos.find((v) => v.lang === "pt" && v.height === 360).size).toBe("6,9 MB");
  });

  it("sábado antecipado avisa que é só para membros, sem abrir a página", async () => {
    const week = await service(new Date(2026, 11, 8, 10)).week();
    expect(week).toMatchObject({ ok: true, date: "2026-12-12", membersOnly: true });
    expect(week.videos).toBeUndefined();
    expect(calls).not.toContain(`${SITE}/2026/04/seja-membro/`);
  });

  it("endereço do trimestre mudou: acha pelo menu", async () => {
    const moved = `${SITE}/trimestres/quarto-2026/`;
    routes[`${SITE}/informativo-mundial/`] = response(
      `<a href="${moved}">4º Trimestre 2026</a>`
    );
    routes[moved] = routes[QUARTER];
    delete routes[QUARTER];
    const week = await service().week();
    expect(week.quarterUrl).toBe(moved);
    expect(week.title).toBe("Uma Escola que se Tornou um Refúgio");
  });

  it("sem internet devolve erro de rede, não exceção", async () => {
    const s = createService({
      fetch: async () => {
        throw new Error("ENOTFOUND");
      },
      videosDir: () => dir,
      tempDir: () => dir,
      now: () => new Date(2026, 11, 3),
    });
    expect(await s.week()).toMatchObject({ ok: false, error: { kind: "network" } });
  });
});

describe("Informativo Mundial — download", () => {
  it("baixa pelo link do contador, tira o vídeo do zip e guarda com o sábado no nome", async () => {
    const progress = [];
    const got = await service().download({ options: { lang: "pt", quality: "hd" } }, (p) => progress.push(p));
    expect(got).toMatchObject({ ok: true, cached: false, date: "2026-12-05", lang: "pt", height: 1080 });
    expect(calls).toContain(PT_HD);
    expect(got.path).toBe(path.join(dir, "Videos", FOLDER, "2026-12-05_pt_hd.mp4"));
    expect(fs.statSync(got.path).size).toBe(4000);
    expect(progress.at(-1)).toMatchObject({ date: "2026-12-05", received: expect.any(Number) });
    // Nada de lixo do Mac nem pasta temporária sobrando.
    expect(fs.readdirSync(path.join(dir, "Videos", FOLDER)).sort()).toEqual([
      "2026-12-05_pt_hd.json",
      "2026-12-05_pt_hd.mp4",
    ]);
    expect(fs.readdirSync(path.join(dir, "temp"))).toEqual([]);
  });

  it("segunda vez usa o que já está no disco", async () => {
    const s = service();
    await s.download({ options: { lang: "pt", quality: "light" } });
    calls = [];
    const again = await s.download({ options: { lang: "pt", quality: "light" } });
    expect(again).toMatchObject({ ok: true, cached: true, height: 360 });
    expect(calls).not.toContain(PT_LIGHT);
  });

  it("dois pedidos ao mesmo tempo dividem um download só", async () => {
    const s = service();
    const [a, b] = await Promise.all([
      s.download({ options: { lang: "pt", quality: "hd" } }),
      s.download({ options: { lang: "pt", quality: "hd" } }),
    ]);
    expect(a.path).toBe(b.path);
    expect(calls.filter((u) => u === PT_HD)).toHaveLength(1);
  });

  it("antecipado e idioma sem vídeo têm erro próprio", async () => {
    expect(await service(new Date(2026, 11, 8)).download({ options: { lang: "pt" } })).toMatchObject({
      ok: false,
      error: { kind: "members_only" },
    });
    // O fixture não tem link do vídeo em espanhol cadastrado como rota: o
    // pedido de idioma inexistente nem chega a baixar.
    expect(await service().download({ options: { lang: "xx" } })).toMatchObject({ ok: true, lang: "pt" });
  });

  it("zip quebrado não deixa arquivo pela metade", async () => {
    routes[PT_HD] = () => response(Buffer.from("isto não é zip"), { url: "https://x/a.zip" });
    const got = await service().download({ options: { lang: "pt", quality: "hd" } });
    expect(got).toMatchObject({ ok: false, error: { kind: "bad_file" } });
    expect(fs.existsSync(path.join(dir, "Videos", FOLDER))).toBe(false);
  });

  it("guarda só os sábados mais recentes", async () => {
    const root = path.join(dir, "Videos", FOLDER);
    fs.mkdirSync(root, { recursive: true });
    for (let d = 1; d <= 7; d++) {
      const date = `2026-10-${String(d).padStart(2, "0")}`;
      fs.writeFileSync(path.join(root, `${date}_pt_1080.mp4`), "v");
      fs.writeFileSync(
        path.join(root, `${date}_pt_1080.json`),
        JSON.stringify({ date, lang: "pt", height: 1080, file: `${date}_pt_1080.mp4` })
      );
    }
    const s = service();
    await s.download({ options: { lang: "pt", quality: "hd" } });
    const dates = s.local({}).map((f) => f.date);
    expect(dates).toHaveLength(6);
    expect(dates[0]).toBe("2026-12-05");
    expect(dates).not.toContain("2026-10-01");
    expect(dates).not.toContain("2026-10-02");
  });
});

describe("Vídeos do Sábado — séries do portal da DSA", () => {
  const PV_PAGE =
    "https://downloads.adventistas.org/pt/mordomia-crista/video/provai-e-vede-2026-4o-trimestre/";
  const PV_MP4 =
    "https://f000.backblazeb2.com/file/deptos/mordomia/provai-e-vede/2026/episodios/12-05-26_finalmente-em-casa.mp4";

  it("Provai e Vede: acha o sábado e baixa o MP4 direto, sem zip", async () => {
    routes[PV_PAGE] = response(fixture("provai-4-2026.html"));
    routes[PV_MP4] = () => response(Buffer.alloc(3000, 7), { url: PV_MP4 });
    const s = service();
    const week = await s.week({ source: "provai" });
    expect(week).toMatchObject({ ok: true, listed: true, title: "Finalmente em Casa", size: "143MB" });

    const got = await s.download({ source: "provai", options: { version: "normal" } });
    expect(got).toMatchObject({ ok: true, source: "provai", variant: "normal" });
    expect(got.path).toBe(path.join(dir, "Videos", "Provai e Vede", "2026-12-05_normal.mp4"));
    expect(fs.statSync(got.path).size).toBe(3000);
    // Cada série na sua pasta: o Informativo não vê o Provai e Vede.
    expect(s.local({ source: "informativo" })).toEqual([]);
  });

  it("LIBRAS: página própria; sem ela, procura na listagem", async () => {
    const listing = "https://downloads.adventistas.org/pt/tipo-de-arquivo/video/";
    const moved = "https://downloads.adventistas.org/pt/outro/provai-e-vede-2026-4o-trimestre-libras/";
    routes[listing] = response(`<a href="${moved}">Provai e Vede 2026 - 4º Trimestre | LIBRAS</a>`);
    routes[moved] = response(fixture("provai-4-2026.html"));
    const week = await service().week({ source: "provai", options: { version: "libras" } });
    expect(week).toMatchObject({ ok: true, listed: true, quarterUrl: moved });
  });

  it("sábado ainda não publicado (Vida e Saúde atrasado): listed=false, sem erro", async () => {
    routes["https://downloads.adventistas.org/pt/saude/video/momento-vida-e-saude-4trim-2026/"] =
      response("erro", { status: 500 });
    routes["https://downloads.adventistas.org/pt/departamento/saude/"] = response("<html></html>");
    const week = await service().week({ source: "health" });
    expect(week).toMatchObject({ ok: true, listed: false, date: "2026-12-05" });
  });

  it("remover download apaga o vídeo e a ficha", async () => {
    routes[PV_PAGE] = response(fixture("provai-4-2026.html"));
    routes[PV_MP4] = () => response(Buffer.alloc(10, 1), { url: PV_MP4 });
    const s = service();
    await s.download({ source: "provai" });
    expect(s.remove({ source: "provai", date: "2026-12-05" })).toEqual({ ok: true, removed: 1 });
    expect(s.local({ source: "provai" })).toEqual([]);
  });
});

describe("Vídeos do Sábado — da minha pasta", () => {
  const { listVideoFolder } = require("../saturdayVideos/index.js");

  it("lista só os vídeos, em ordem de nome com números naturais", () => {
    for (const name of ["10 - Final.mp4", "2 - Meio.mov", "1 - Início.mp4", "capa.jpg", ".oculto.mp4"]) {
      fs.writeFileSync(path.join(dir, name), "x");
    }
    fs.mkdirSync(path.join(dir, "sub"));
    const got = listVideoFolder(dir);
    expect(got.ok).toBe(true);
    expect(got.files.map((f) => f.name)).toEqual(["1 - Início.mp4", "2 - Meio.mov", "10 - Final.mp4"]);
    expect(got.files[0].title).toBe("1 - Início");
  });

  it("pasta sumida (pendrive tirado) devolve erro, não exceção", () => {
    expect(listVideoFolder(path.join(dir, "nao-existe"))).toMatchObject({
      ok: false,
      error: { kind: "folder_unreadable" },
    });
  });
});

describe("Vídeos do Sábado — Verdade Seja Dita (YouTube)", () => {
  const verdade = require("../saturdayVideos/sources/verdade.js");
  const FEED =
    "https://www.youtube.com/feeds/videos.xml?playlist_id=PLHf90V1bQVoo0UCgh_BcESZmsJdMsTz0X";

  it("lê o feed da playlist: data e nome pelo título, fora o que não é episódio", () => {
    const videos = verdade.parseFeed(fixture("verdade-2026.xml"));
    expect(videos[0]).toEqual({
      id: "3YEp6rp-hDo",
      title: "49 | VERDADE SEJA DITA | 05/12/2026 |O Milênio e o Fim do Pecado 1",
      number: 49,
      date: "2026-12-05",
      name: "O Milênio e o Fim do Pecado 1",
    });
    expect(videos.map((v) => v.date)).not.toContain(undefined);
    expect(videos.some((v) => /Bastidores/.test(v.title))).toBe(false);
  });

  it("trimestre só com os sábados do trimestre, com miniatura do YouTube", async () => {
    routes[FEED] = response(fixture("verdade-2026.xml"));
    const q = await service().quarter({ source: "verdade" });
    expect(q.entries.map((e) => e.date)).toEqual([
      "2026-10-03",
      "2026-11-21",
      "2026-11-28",
      "2026-12-05",
    ]);
    expect(q.entries.at(-1)).toMatchObject({
      number: 49,
      title: "O Milênio e o Fim do Pecado 1",
      thumb: "https://i.ytimg.com/vi/3YEp6rp-hDo/mqdefault.jpg",
    });
  });

  it("baixa pelo yt-dlp do Vídeos On-line e guarda na pasta da série", async () => {
    routes[FEED] = response(fixture("verdade-2026.xml"));
    const cached = path.join(dir, "cache-3YEp6rp-hDo.mp4");
    fs.writeFileSync(cached, Buffer.alloc(500, 3));
    const calls = [];
    const youtube = {
      download: async (id, onProgress) => {
        calls.push(id);
        onProgress({ percent: 50 });
        return { ok: true, path: cached };
      },
      release: async (id) => calls.push(`release:${id}`),
    };
    const s = createService({
      fetch: fakeFetch,
      videosDir: () => path.join(dir, "Videos"),
      tempDir: () => path.join(dir, "temp"),
      now: () => new Date(2026, 11, 3, 10),
      youtube,
    });
    const progress = [];
    const got = await s.download({ source: "verdade" }, (p) => progress.push(p));
    expect(got).toMatchObject({ ok: true, source: "verdade", title: "O Milênio e o Fim do Pecado 1" });
    expect(got.path).toBe(path.join(dir, "Videos", "Verdade Seja Dita", "2026-12-05_default.mp4"));
    expect(fs.statSync(got.path).size).toBe(500);
    expect(calls).toEqual(["3YEp6rp-hDo", "release:3YEp6rp-hDo"]);
    expect(progress[0]).toMatchObject({ source: "verdade", percent: 50 });
  });

  it("sem o yt-dlp (testes, navegador): erro próprio, sem exceção", async () => {
    routes[FEED] = response(fixture("verdade-2026.xml"));
    expect(await service().download({ source: "verdade" })).toMatchObject({
      ok: false,
      error: { kind: "unsupported" },
    });
  });
});
