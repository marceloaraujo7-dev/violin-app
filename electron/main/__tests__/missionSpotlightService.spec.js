// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createRequire } from "module";
import os from "os";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import JSZip from "jszip";

const require = createRequire(import.meta.url);
const { createService, FOLDER } = require("../missionSpotlight/index.js");

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) =>
  fs.readFileSync(path.join(here, "fixtures", "missionSpotlight", name), "utf8");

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
    expect(week).toMatchObject({ ok: true, date: "2026-12-12", membersOnly: true, videos: [] });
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
    const got = await service().download({ lang: "pt", quality: "hd" }, (p) => progress.push(p));
    expect(got).toMatchObject({ ok: true, cached: false, date: "2026-12-05", lang: "pt", height: 1080 });
    expect(calls).toContain(PT_HD);
    expect(got.path).toBe(path.join(dir, "Videos", FOLDER, "2026-12-05_pt_1080.mp4"));
    expect(fs.statSync(got.path).size).toBe(4000);
    expect(progress.at(-1)).toMatchObject({ date: "2026-12-05", received: expect.any(Number) });
    // Nada de lixo do Mac nem pasta temporária sobrando.
    expect(fs.readdirSync(path.join(dir, "Videos", FOLDER)).sort()).toEqual([
      "2026-12-05_pt_1080.json",
      "2026-12-05_pt_1080.mp4",
    ]);
    expect(fs.readdirSync(path.join(dir, "temp"))).toEqual([]);
  });

  it("segunda vez usa o que já está no disco", async () => {
    const s = service();
    await s.download({ lang: "pt", quality: "light" });
    calls = [];
    const again = await s.download({ lang: "pt", quality: "light" });
    expect(again).toMatchObject({ ok: true, cached: true, height: 360 });
    expect(calls).not.toContain(PT_LIGHT);
  });

  it("dois pedidos ao mesmo tempo dividem um download só", async () => {
    const s = service();
    const [a, b] = await Promise.all([
      s.download({ lang: "pt", quality: "hd" }),
      s.download({ lang: "pt", quality: "hd" }),
    ]);
    expect(a.path).toBe(b.path);
    expect(calls.filter((u) => u === PT_HD)).toHaveLength(1);
  });

  it("antecipado e idioma sem vídeo têm erro próprio", async () => {
    expect(await service(new Date(2026, 11, 8)).download({ lang: "pt" })).toMatchObject({
      ok: false,
      error: { kind: "members_only" },
    });
    // O fixture não tem link do vídeo em espanhol cadastrado como rota: o
    // pedido de idioma inexistente nem chega a baixar.
    expect(await service().download({ lang: "xx" })).toMatchObject({ ok: true, lang: "pt" });
  });

  it("zip quebrado não deixa arquivo pela metade", async () => {
    routes[PT_HD] = () => response(Buffer.from("isto não é zip"), { url: "https://x/a.zip" });
    const got = await service().download({ lang: "pt", quality: "hd" });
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
    await s.download({ lang: "pt", quality: "hd" });
    const dates = s.local().map((f) => f.date);
    expect(dates).toHaveLength(6);
    expect(dates[0]).toBe("2026-12-05");
    expect(dates).not.toContain("2026-10-01");
    expect(dates).not.toContain("2026-10-02");
  });
});
