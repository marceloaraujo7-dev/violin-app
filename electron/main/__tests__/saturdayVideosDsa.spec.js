// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const dsa = require("../saturdayVideos/sources/dsa.js");

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) =>
  fs.readFileSync(path.join(here, "fixtures", "saturdayVideos", name), "utf8");

/*
 * Páginas reais do portal de downloads da DSA, cortadas: a data do sábado vem
 * no nome da linha, em três jeitos diferentes conforme o trimestre e a série.
 */
describe("Portal da DSA — tabela do trimestre", () => {
  it("Provai e Vede: um MP4 por sábado, sem o ZIP do trimestre", () => {
    const rows = dsa.parseQuarterTable(fixture("provai-4-2026.html"), { quarter: 4, year: 2026 });
    expect(rows.map((r) => r.date)).toEqual([
      "2026-10-03",
      "2026-10-10",
      "2026-12-05",
      "2026-12-12",
      "2026-12-26",
    ]);
    const dec5 = rows.find((r) => r.date === "2026-12-05");
    expect(dec5.title).toBe("Finalmente em Casa");
    expect(dec5.size).toBe("143MB");
    expect(dec5.url).toBe(
      "https://f000.backblazeb2.com/file/deptos/mordomia/provai-e-vede/2026/episodios/12-05-26_finalmente-em-casa.mp4"
    );
    expect(rows.some((r) => /\.zip$/.test(r.url))).toBe(false);
  });

  it("mês abreviado, como no 2º trimestre de 2026: (04/Abr)", () => {
    const rows = dsa.parseQuarterTable(fixture("provai-2-2026.html"), { quarter: 2, year: 2026 });
    expect(rows.map((r) => `${r.date} ${r.title}`)).toEqual([
      "2026-04-04 A razão da nossa fé",
      "2026-05-02 O mercado da fidelidade",
    ]);
  });

  it("Momento Vida e Saúde: data sem parênteses (04/07 - …)", () => {
    const rows = dsa.parseQuarterTable(fixture("health-3-2026.html"), { quarter: 3, year: 2026 });
    expect(rows[0]).toMatchObject({ date: "2026-07-04", title: "Controle a Fome", size: "461MB" });
    expect(rows.at(-1)).toMatchObject({ date: "2026-08-29", title: "Adoçante Troca Saudável" });
  });

  it("sem data no nome, a data sai do nome do arquivo", () => {
    expect(dsa.dateFromFile("https://x/episodios/12-19-26_alimentando.mp4")).toBe("2026-12-19");
    expect(dsa.dateFromFile("https://x/07jul/114_MVS_04_07_26_CONTROLE%20A%20FOME.mp4")).toBe(
      "2026-07-04"
    );
  });

  it("endereços do trimestre de cada série", () => {
    const urls = (source, opts) =>
      source.options(opts) && source.variant(source.options(opts));
    expect(urls(dsa.provai, { version: "libras" })).toBe("libras");
    expect(urls(dsa.provai, {})).toBe("normal");
    expect(dsa.health.variant(dsa.health.options({}))).toBe("default");
  });
});
