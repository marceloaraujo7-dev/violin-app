import { describe, it, expect } from "vitest";
import { contextualPages } from "../manifest";
import { PROJECTION_TYPE, PROJECTION_URL } from "@/constants/Projection";
import { getFallbackFeature } from "@/helpers/Projection";

/*
 * O botão de tela da Biblioteca escolhe o monitor da MESMA janela em que o
 * arquivo vai para o ar. Guardado com outro nome, o operador escolhia o
 * Monitor 2 e o vídeo abria na tela padrão, sem aviso.
 */
describe("Biblioteca de Mídia — botão de tela", () => {
  const screen = contextualPages
    .flatMap((p) => p.groups)
    .flatMap((g) => g.buttons ?? [])
    .find((b) => b.type === "screen");

  it("usa a janela de arquivos", () => {
    expect(screen?.feature).toBe(PROJECTION_TYPE.FILE);
    expect(screen?.route).toBe(PROJECTION_URL.FILE);
  });

  it("sem escolha própria, mostra que segue a tela dos slides", () => {
    expect(getFallbackFeature(PROJECTION_TYPE.FILE)).toBe("musicas");
  });
});
