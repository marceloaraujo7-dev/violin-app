// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const parse = require("../saturdayVideos/sources/informativoParse.js");

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) =>
  fs.readFileSync(path.join(here, "fixtures", "saturdayVideos", name), "utf8");

/*
 * Páginas reais do blog do Daniel Gonçalves (4º trimestre de 2026), cortadas no
 * que interessa. A leitura se apoia no texto que o operador vê; os códigos dos
 * links mudam toda semana.
 */
describe("Informativo Mundial — índice do trimestre", () => {
  const entries = parse.parseQuarterPage(fixture("quarter-4-2026.html"));

  it("lê número, título, data e link de cada sábado", () => {
    expect(entries[0]).toEqual({
      number: 1,
      title: "Encontrando Família nas Ruas de Helsinque",
      date: "2026-10-03",
      url: "https://www.daniellocutor.com.br/2026/09/informativo-mundial-das-missoes-03-outubro-2026/",
      membersOnly: false,
    });
  });

  it("título com travessão no meio continua inteiro", () => {
    const e = entries.find((x) => x.number === 9);
    expect(e.title).toBe("Abrindo a Bíblia – Abrindo Corações");
    expect(e.date).toBe("2026-11-28");
  });

  it("sábados ainda não publicados apontam para a página de membros", () => {
    const e = entries.find((x) => x.number === 11);
    expect(e.date).toBe("2026-12-12");
    expect(e.membersOnly).toBe(true);
    expect(entries.find((x) => x.number === 10).membersOnly).toBe(false);
  });

  it("ignora a linha de propaganda \"SEJA MEMBRO\"", () => {
    expect(entries.map((e) => e.number)).toEqual([1, 2, 8, 9, 10, 11, 13]);
  });
});

describe("Informativo Mundial — menu de trimestres", () => {
  it("acha cada trimestre pelo nome, mesmo fora do endereço padrão", () => {
    const menu = parse.parseQuarterMenu(fixture("quarter-4-2026.html"));
    expect(menu).toContainEqual({
      quarter: 4,
      year: 2026,
      url: "https://www.daniellocutor.com.br/informativo-mundial/4o-trimestre-2026/",
    });
    // O 4º de 2025 já mudou de lugar no site.
    expect(menu).toContainEqual({
      quarter: 4,
      year: 2025,
      url: "https://www.daniellocutor.com.br/4o-trimestre-2025/",
    });
    expect(menu.find((m) => /ano-de/.test(m.url))).toBeUndefined();
  });
});

describe("Informativo Mundial — página do sábado", () => {
  const page = parse.parseSaturdayPage(fixture("saturday-2026-12-05.html"));

  it("título do post", () => {
    expect(page.title).toBe("Informativo Mundial das Missões | 05 DEZEMBRO 2026");
  });

  it("um botão por idioma e resolução, com o link do contador", () => {
    const videos = page.downloads.filter((d) => d.kind === "video");
    expect(videos.map((d) => `${d.lang}:${d.height}`)).toEqual([
      "pt:1080",
      "pt:360",
      "es:1080",
      "en:1080",
      "fr:1080",
      "zh:1080",
    ]);
    expect(videos[0].url).toBe(
      "https://www.daniellocutor.com.br?download=1&kccpid=36405&redirlink=74838"
    );
    expect(videos[0].size).toBe("26,1 MB");
  });

  it("o texto resumido não é vídeo", () => {
    const text = page.downloads.find((d) => d.kind === "text");
    expect(text.label).toBe("Texto Resumido");
    expect(text.lang).toBeNull();
  });

  it("escolhe Full HD ou leve; idioma sem vídeo devolve null", () => {
    expect(parse.pickDownload(page.downloads, "pt", "hd").height).toBe(1080);
    expect(parse.pickDownload(page.downloads, "pt", "light").height).toBe(360);
    // Só existe Full HD em espanhol: o "leve" usa o que houver.
    expect(parse.pickDownload(page.downloads, "es", "light").height).toBe(1080);
    expect(parse.pickDownload(page.downloads, "de", "hd")).toBeNull();
    expect(parse.availableLanguages(page.downloads)).toEqual(["pt", "es", "en", "fr", "zh"]);
  });
});

describe("Informativo Mundial — datas", () => {
  it("sábado desta semana (hoje, se já for sábado)", () => {
    expect(parse.upcomingSaturday(new Date(2026, 11, 5, 9))).toBe("2026-12-05");
    expect(parse.upcomingSaturday(new Date(2026, 11, 3, 9))).toBe("2026-12-05");
    expect(parse.upcomingSaturday(new Date(2026, 11, 6, 9))).toBe("2026-12-12");
    expect(parse.upcomingSaturday(new Date(2026, 11, 30, 9))).toBe("2027-01-02");
  });

  it("trimestre e endereço padrão", () => {
    expect(parse.quarterOf("2027-01-02")).toEqual({ quarter: 1, year: 2027 });
    expect(parse.quarterOf("2026-12-26")).toEqual({ quarter: 4, year: 2026 });
    expect(parse.quarterUrl(1, 2027)).toBe(
      "https://www.daniellocutor.com.br/informativo-mundial/1o-trimestre-2027/"
    );
  });

  it("data pelo endereço do post", () => {
    expect(
      parse.dateFromPostUrl(
        "https://www.daniellocutor.com.br/2026/11/informativo-mundial-das-missoes-05-dezembro-2026/"
      )
    ).toBe("2026-12-05");
    expect(parse.dateFromPostUrl("https://x/2027/02/informativo-mundial-das-missoes-06-marco-2027/")).toBe(
      "2027-03-06"
    );
  });
});
