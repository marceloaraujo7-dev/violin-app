import { describe, it, expect, vi, beforeEach } from "vitest";

const hoisted = vi.hoisted(() => ({
  api: null as Record<string, ReturnType<typeof vi.fn>> | null,
  projectFile: vi.fn(async () => true),
  snackbar: { info: vi.fn(), error: vi.fn(), warning: vi.fn(), success: vi.fn() },
  userdata: new Map<string, unknown>(),
}));

vi.mock("@/helpers/Platform", () => ({
  default: {
    get saturdayVideos() {
      return hoisted.api;
    },
  },
}));
vi.mock("@/composables/useMedia", () => ({ default: { projectFile: hoisted.projectFile } }));
vi.mock("@/helpers/Snackbar", () => ({ default: hoisted.snackbar }));
vi.mock("@/helpers/Path", () => ({ default: { local: (p: string) => `louvorja://local${p}` } }));
vi.mock("@/helpers/UserData", () => ({
  default: {
    get: (k: string, d: unknown) => (hoisted.userdata.has(k) ? hoisted.userdata.get(k) : d),
    set: (k: string, v: unknown) => hoisted.userdata.set(k, v),
  },
}));
vi.mock("@/i18n", () => ({ i18nAtual: () => null }));
vi.mock("@/composables/useBackgroundTasks", () => ({
  useBackgroundTasks: () => ({
    registerTask: vi.fn(),
    updateTask: vi.fn(),
    completeTask: vi.fn(),
    cancelTask: vi.fn(),
  }),
}));

import { playWeekFromLiturgy, project } from "../saturdayVideos";

const video = {
  date: "2026-12-05",
  title: "Uma Escola que se Tornou um Refúgio",
  lang: "pt",
  height: 1080,
  quality: "hd",
  variant: "pt_hd",
  file: "2026-12-05_pt_hd.mp4",
  size: 1,
  path: "/v/2026-12-05_pt_hd.mp4",
};

function week(extra: Record<string, unknown> = {}) {
  return { ok: true, date: "2026-12-05", listed: true, membersOnly: false, local: [], ...extra };
}

beforeEach(() => {
  hoisted.projectFile.mockClear();
  Object.values(hoisted.snackbar).forEach((f) => f.mockClear());
  hoisted.userdata.clear();
  hoisted.api = {
    week: vi.fn(async () => week()),
    download: vi.fn(async () => ({ ok: true, cached: false, ...video })),
    onProgress: vi.fn(() => () => {}),
    local: vi.fn(async () => [video]),
    cancel: vi.fn(),
  };
});

/*
 * Item da liturgia com "Iniciar automaticamente": o vídeo vai ao ar sem a
 * tela sair da liturgia — tem sonoplasta que só sabe usar a liturgia.
 */
describe("Informativo Mundial pela liturgia", () => {
  it("já baixado: projeta na hora, sem baixar", async () => {
    hoisted.api!.week.mockResolvedValue(week({ local: [video] }));
    expect(await playWeekFromLiturgy({ language: "pt", quality: "hd" })).toBe(true);
    expect(hoisted.api!.download).not.toHaveBeenCalled();
    expect(hoisted.projectFile).toHaveBeenCalledWith(
      expect.objectContaining({ url: "louvorja://local/v/2026-12-05_pt_hd.mp4", type: "video" }),
      "louvorja://local/v/2026-12-05_pt_hd.mp4",
      { stopExistingAudio: true }
    );
  });

  it("sem vídeo: avisa, baixa por baixo e projeta ao terminar", async () => {
    await playWeekFromLiturgy({ language: "pt", quality: "hd" });
    expect(hoisted.snackbar.info).toHaveBeenCalled();
    expect(hoisted.api!.download).toHaveBeenCalledWith({
      source: "informativo",
      date: "2026-12-05",
      options: { lang: "pt", quality: "hd" },
    });
    expect(hoisted.projectFile).toHaveBeenCalledTimes(1);
  });

  it("antecipado para membros: avisa e não projeta", async () => {
    hoisted.api!.week.mockResolvedValue(week({ membersOnly: true }));
    await playWeekFromLiturgy({ language: "pt" });
    expect(hoisted.snackbar.warning).toHaveBeenCalled();
    expect(hoisted.projectFile).not.toHaveBeenCalled();
  });

  it("no navegador devolve false, para a liturgia abrir o módulo", async () => {
    hoisted.api = null;
    expect(await playWeekFromLiturgy({})).toBe(false);
  });

  it("arquivo apagado da pasta: aviso do Informativo, e nada vai ao ar", async () => {
    hoisted.api!.local.mockResolvedValue([]);
    expect(await project(video as never, "informativo")).toBe(false);
    expect(hoisted.snackbar.warning).toHaveBeenCalledWith("modules.saturday_videos.file_missing");
    expect(hoisted.projectFile).not.toHaveBeenCalled();
  });

  it("Provai e Vede em LIBRAS pela liturgia: pede a versão certa", async () => {
    hoisted.api!.week.mockResolvedValue(week());
    hoisted.api!.download.mockResolvedValue({
      ok: true,
      cached: false,
      ...video,
      source: "provai",
      variant: "libras",
      path: "/v/pv.mp4",
    });
    hoisted.api!.local.mockResolvedValue([{ ...video, path: "/v/pv.mp4" }]);
    await playWeekFromLiturgy({ source: "provai", version: "libras" });
    expect(hoisted.api!.week).toHaveBeenCalledWith({
      source: "provai",
      options: { version: "libras" },
    });
    expect(hoisted.api!.download).toHaveBeenCalledWith(
      expect.objectContaining({ source: "provai", options: { version: "libras" } })
    );
    expect(hoisted.projectFile).toHaveBeenCalledTimes(1);
  });
});
