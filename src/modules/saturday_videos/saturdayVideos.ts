/**
 * Vídeos do Sábado no renderer: as séries (de onde vêm, créditos, opções),
 * a conversa com o main (`Platform.saturdayVideos`), o download na lista de
 * tarefas em segundo plano e a projeção. Usado pelo módulo, pelo item da
 * liturgia e pelo download automático do boot.
 *
 * Séries:
 * - Informativo Mundial — blog do Daniel Gonçalves (Daniel Locutor), que
 *   autorizou o LouvorJA a baixar do site dele; créditos e links sempre visíveis.
 * - Provai e Vede — Mordomia Cristã, portal oficial de downloads da DSA (com
 *   versão em LIBRAS).
 * - Momento Vida e Saúde — Saúde da DSA com a TV Novo Tempo, mesmo portal.
 * - Verdade Seja Dita — União Leste Brasileira, só no YouTube (baixado com o
 *   yt-dlp do Vídeos On-line).
 * - Da minha pasta — vídeos que a igreja já tem no computador.
 */
import Platform from "@/helpers/Platform";
import $path from "@/helpers/Path";
import $userdata from "@/helpers/UserData";
import $media from "@/composables/useMedia";
import $snackbar from "@/helpers/Snackbar";
import { i18nAtual } from "@/i18n";
import { useBackgroundTasks } from "@/composables/useBackgroundTasks";
import { KEYS } from "@/constants/UserDataKeys";
import { ICONS } from "@/config/Icons";

export type SourceId = "informativo" | "provai" | "health" | "verdade";
export type ViewId = SourceId | "folder";

export type SpotlightLang = "pt" | "es" | "en" | "fr" | "zh";
export type SpotlightQuality = "hd" | "light";
export const LANGUAGES: SpotlightLang[] = ["pt", "es", "en", "fr", "zh"];

export interface Credits {
  /** Chave i18n do módulo (`credits.<série>.title`). */
  key: string;
  /** Foto redonda de quem apresenta (o Daniel, no Informativo). */
  photo?: string;
  /** Capa oficial da série (16:9), no lugar do ícone quando não há foto. */
  logo?: string;
  icon: string;
  links: Array<{ key: string; url: string; icon: string; cta?: boolean }>;
}

export interface SourceInfo {
  id: SourceId;
  icon: string;
  credits: Credits;
  autoDownloadKey: string;
}

/**
 * Foto do Daniel, da página "Sobre" do site dele (ele autorizou o uso). Vem do
 * site, não do repositório: sem internet o módulo mostra o ícone no lugar.
 */
export const DANIEL_PHOTO =
  "https://www.daniellocutor.com.br/wp-content/uploads/2017/06/10407393_10152821721499409_953464508966670029_n1.jpg";

/*
 * Capas oficiais das séries, dos próprios sites da igreja (downloads e vídeos
 * adventistas). Também vêm da internet: sem conexão, fica o ícone da série.
 */
export const SERIES_LOGOS = {
  provai:
    "https://files.adventistas.org/downloads_v2/pt/2024/12/25200536/topo-provaievede2026-pt-480x270.jpg",
  health:
    "https://files.adventistas.org/downloads_v2/pt/2026/07/21212501/momento-vida-saude3t26-480x270.jpg",
  verdade: "https://files.adventistas.org/videos_v2/pt/2025/12/27190950/CAPA-playlist-VSD-2026.jpg",
} as const;

export const MEMBERSHIP_URL = "https://www.youtube.com/@daniellocutor/join";

export const SOURCES: SourceInfo[] = [
  {
    id: "informativo",
    icon: ICONS.SATURDAY_VIDEOS.INFORMATIVO,
    autoDownloadKey: KEYS.MODULES.SATURDAY_VIDEOS.AUTO_DOWNLOAD_INFORMATIVO,
    credits: {
      key: "informativo",
      photo: DANIEL_PHOTO,
      icon: ICONS.SATURDAY_VIDEOS.INFORMATIVO,
      links: [
        {
          key: "link_site",
          url: "https://www.daniellocutor.com.br/informativo-mundial/",
          icon: ICONS.UI.WEB,
        },
        {
          key: "link_youtube",
          url: "https://www.youtube.com/@daniellocutor",
          icon: ICONS.MEDIA.YOUTUBE,
        },
        { key: "link_members", url: MEMBERSHIP_URL, icon: ICONS.CATEGORY.HEART, cta: true },
      ],
    },
  },
  {
    id: "provai",
    icon: ICONS.SATURDAY_VIDEOS.PROVAI,
    autoDownloadKey: KEYS.MODULES.SATURDAY_VIDEOS.AUTO_DOWNLOAD_PROVAI,
    credits: {
      key: "provai",
      logo: SERIES_LOGOS.provai,
      icon: ICONS.SATURDAY_VIDEOS.PROVAI,
      links: [
        {
          key: "link_site",
          url: "https://downloads.adventistas.org/pt/kits/provai-e-vede/",
          icon: ICONS.UI.WEB,
        },
      ],
    },
  },
  {
    id: "health",
    icon: ICONS.SATURDAY_VIDEOS.HEALTH,
    autoDownloadKey: KEYS.MODULES.SATURDAY_VIDEOS.AUTO_DOWNLOAD_HEALTH,
    credits: {
      key: "health",
      logo: SERIES_LOGOS.health,
      icon: ICONS.SATURDAY_VIDEOS.HEALTH,
      links: [
        {
          key: "link_site",
          url: "https://downloads.adventistas.org/pt/departamento/saude/",
          icon: ICONS.UI.WEB,
        },
      ],
    },
  },
  {
    id: "verdade",
    icon: ICONS.SATURDAY_VIDEOS.VERDADE,
    autoDownloadKey: KEYS.MODULES.SATURDAY_VIDEOS.AUTO_DOWNLOAD_VERDADE,
    credits: {
      key: "verdade",
      logo: SERIES_LOGOS.verdade,
      icon: ICONS.SATURDAY_VIDEOS.VERDADE,
      links: [
        {
          key: "link_site",
          url: "https://videos.adventistas.org/pt/editoria/biblia/verdade-seja-dita-2026/",
          icon: ICONS.UI.WEB,
        },
        {
          key: "link_youtube",
          url: "https://www.youtube.com/playlist?list=PLHf90V1bQVoo0UCgh_BcESZmsJdMsTz0X",
          icon: ICONS.MEDIA.YOUTUBE,
        },
      ],
    },
  },
];

export interface LocalVideo {
  source?: SourceId;
  date: string;
  number?: number;
  title?: string;
  variant: string;
  lang?: SpotlightLang;
  quality?: SpotlightQuality;
  version?: "normal" | "libras";
  height?: number | null;
  file: string;
  size: number;
  path: string;
}

export interface WeekInfo {
  ok: true;
  source: SourceId;
  date: string;
  listed: boolean;
  number?: number;
  title?: string;
  pageUrl?: string;
  membersOnly?: boolean;
  quarterUrl?: string | null;
  languages?: SpotlightLang[];
  videos?: Array<{ lang: SpotlightLang; height: number | null; size: string | null }>;
  size?: string | null;
  local: LocalVideo[];
}

export interface QuarterEntry {
  number: number;
  title: string;
  date: string;
  membersOnly: boolean;
  size: string | null;
  /** Miniatura da fonte (YouTube), antes de baixar. */
  thumb?: string | null;
  local: LocalVideo[];
}

export interface FolderFile {
  name: string;
  title: string;
  path: string;
  size: number;
  mtimeMs: number;
}

export interface Failure {
  ok: false;
  error: { kind: string; message?: string; languages?: string[] };
}

export type DownloadResult = (LocalVideo & { ok: true; cached: boolean }) | Failure;

interface Request {
  source: SourceId;
  date?: string;
  options?: Record<string, unknown>;
}

interface Api {
  week(opts: Request): Promise<WeekInfo | Failure>;
  quarter(opts: Request): Promise<
    | {
        ok: true;
        source: SourceId;
        date: string;
        quarterUrl: string | null;
        entries: QuarterEntry[];
      }
    | Failure
  >;
  local(opts: { source: SourceId }): Promise<LocalVideo[]>;
  download(opts: Request): Promise<DownloadResult>;
  cancel(opts?: { source?: SourceId; date?: string }): Promise<boolean>;
  remove(opts: { source: SourceId; date: string; variant?: string }): Promise<{ ok: boolean }>;
  openFolder(opts: { source: SourceId }): Promise<{ ok: boolean; error: string | null }>;
  showFile(file: string): Promise<{ ok: boolean }>;
  pickFolder(): Promise<string | null>;
  listFolder(dir: string): Promise<{ ok: true; dir: string; files: FolderFile[] } | Failure>;
  onProgress(
    cb: (p: {
      source: SourceId;
      date: string;
      variant: string;
      received: number;
      total: number;
    }) => void
  ): () => void;
}

export function api(): Api | null {
  return (Platform as unknown as { saturdayVideos: Api | null }).saturdayVideos ?? null;
}

export function isSource(id: unknown): id is SourceId {
  return id === "informativo" || id === "provai" || id === "health" || id === "verdade";
}

export function currentView(): ViewId {
  const v = String($userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.SOURCE, "") || "");
  return isSource(v) || v === "folder" ? (v as ViewId) : "informativo";
}

export function preferredLang(): SpotlightLang {
  const saved = String($userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.LANGUAGE, "") || "");
  if ((LANGUAGES as string[]).includes(saved)) return saved as SpotlightLang;
  // Sem escolha salva: o idioma do programa.
  return String($userdata.get(KEYS.OPTIONS.LANGUAGE, "pt")) === "es" ? "es" : "pt";
}

export function preferredQuality(): SpotlightQuality {
  return String($userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.QUALITY, "hd")) === "light"
    ? "light"
    : "hd";
}

export function preferredVersion(): "normal" | "libras" {
  return String($userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.PROVAI_VERSION, "normal")) === "libras"
    ? "libras"
    : "normal";
}

/** Opções da série como estão na faixa de cima. */
export function optionsFor(source: SourceId): Record<string, unknown> {
  if (source === "informativo") return { lang: preferredLang(), quality: preferredQuality() };
  if (source === "provai") return { version: preferredVersion() };
  return {};
}

/** Variante (como o main grava) das opções atuais: casa o vídeo baixado com a escolha. */
export function variantFor(source: SourceId, options = optionsFor(source)): string {
  if (source === "informativo") return `${options.lang}_${options.quality}`;
  if (source === "provai") return String(options.version);
  return "default";
}

/** "2026-12-05" → "05/12" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** Vídeo baixado que serve para as opções atuais da série. */
export function pickLocal(
  local: LocalVideo[],
  source: SourceId,
  options = optionsFor(source)
): LocalVideo | null {
  return local.find((v) => v.variant === variantFor(source, options)) ?? null;
}

/** Porcentagem e texto de um aviso de progresso (com bytes, ou só a porcentagem do YouTube). */
export function progressOf(p: { received?: number; total?: number; percent?: number }): {
  progress: number;
  detail: string;
} {
  if (typeof p.percent === "number") return { progress: Math.round(p.percent), detail: "" };
  const mb = (n: number) => (n / 1024 / 1024).toFixed(1).replace(".", ",");
  const received = p.received ?? 0;
  return {
    progress: p.total ? Math.round((received / p.total) * 100) : 0,
    detail: p.total ? `${mb(received)} / ${mb(p.total)} MB` : `${mb(received)} MB`,
  };
}

function say(key: string, params?: Record<string, unknown>): string {
  const t = i18nAtual()?.global?.t as
    | ((k: string, p?: Record<string, unknown>) => string)
    | undefined;
  const full = `modules.saturday_videos.${key}`;
  return t ? t(full, params ?? {}) : full;
}

/**
 * Baixa o vídeo de um sábado mostrando o progresso na lista de tarefas. O main
 * junta pedidos iguais, então módulo e liturgia podem chamar ao mesmo tempo.
 */
export async function download(req: {
  source: SourceId;
  date?: string;
  options?: Record<string, unknown>;
}): Promise<DownloadResult> {
  const sv = api();
  if (!sv) return { ok: false, error: { kind: "unsupported" } };
  const tasks = useBackgroundTasks();
  const options = req.options ?? optionsFor(req.source);
  const taskId = `saturday-videos-${req.source}`;
  const label = say(`series.${req.source}`);

  let registered = false;
  const stop = sv.onProgress((p) => {
    if (p.source !== req.source || (req.date && p.date !== req.date)) return;
    if (!registered) {
      tasks.registerTask(taskId, label, () => void sv.cancel({ source: req.source, date: p.date }));
      registered = true;
    }
    tasks.updateTask(taskId, progressOf(p));
  });
  try {
    const result = await sv.download({ source: req.source, date: req.date, options });
    if (registered) {
      if (result.ok) tasks.completeTask(taskId);
      else if (result.error.kind === "cancelled") tasks.cancelTask(taskId);
      else tasks.updateTask(taskId, { status: "error", error: result.error.kind });
    }
    return result;
  } finally {
    stop();
  }
}

function titleFor(source: SourceId | "folder", video: { title?: string; date?: string }): string {
  const series = say(`series.${source}`);
  if (video.title) return `${series} — ${video.title}`;
  return video.date ? `${series} — ${shortDate(video.date)}` : series;
}

function projectPath(path: string, title: string): Promise<boolean> {
  const url = $path.local(path);
  return $media.projectFile({ url, type: "video", title }, url, { stopExistingAudio: true });
}

/**
 * Projeta um vídeo baixado, como a Biblioteca de Mídia faz com um vídeo do disco.
 *
 * Confere antes se o arquivo continua na pasta: apagado à mão, o player
 * mostrava o aviso genérico de música ("esta música não está baixada"), que não
 * diz nada a quem está nos Vídeos do Sábado. `false` = não foi ao ar.
 */
export async function project(
  video: LocalVideo,
  source: SourceId = video.source ?? "informativo"
): Promise<boolean> {
  const sv = api();
  if (sv) {
    const still = await sv.local({ source });
    if (!still.some((v) => v.path === video.path)) {
      $snackbar.warning(say("file_missing"));
      return false;
    }
  }
  return projectPath(video.path, titleFor(source, video));
}

/** "Da minha pasta": confere que o arquivo ainda está lá (pendrive tirado) antes de projetar. */
export async function projectFolderFile(file: FolderFile): Promise<boolean> {
  const sv = api();
  if (sv) {
    const dir = file.path.slice(
      0,
      Math.max(file.path.lastIndexOf("/"), file.path.lastIndexOf("\\"))
    );
    const list = await sv.listFolder(dir);
    if (!list.ok || !list.files.some((f) => f.path === file.path)) {
      $snackbar.warning(say("folder_file_missing"));
      return false;
    }
  }
  return projectPath(file.path, titleFor("folder", { title: file.title }));
}

/**
 * Deixa o vídeo do sábado pronto nas séries em que o operador ligou o
 * download automático. Roda no boot e a cada poucas horas: as fontes publicam
 * durante a semana, e o programa costuma ficar aberto.
 */
let autoTimer: ReturnType<typeof setInterval> | null = null;
const AUTO_INTERVAL_MS = 4 * 60 * 60 * 1000;

export async function autoDownloadOnce(): Promise<void> {
  const sv = api();
  if (!sv) return;
  for (const source of SOURCES) {
    if (!$userdata.get(source.autoDownloadKey, false)) continue;
    const options = optionsFor(source.id);
    const week = await sv.week({ source: source.id, options });
    if (!week.ok || !week.listed || week.membersOnly) continue;
    if (pickLocal(week.local, source.id, options)) continue;
    await download({ source: source.id, options });
  }
}

export function startAutoDownload(): void {
  if (!api() || autoTimer) return;
  const run = () =>
    autoDownloadOnce().catch((e) => console.warn("[saturdayVideos] download automático:", e));
  void run();
  autoTimer = setInterval(run, AUTO_INTERVAL_MS);
}

/**
 * Item da liturgia com "Iniciar automaticamente": projeta o sábado da semana
 * da série escolhida SEM sair da liturgia — tem sonoplasta que só sabe usar a
 * liturgia e se perde quando a tela troca. Já baixado, vai ao ar na hora;
 * senão baixa por baixo (progresso no botão de downloads) e projeta ao terminar.
 *
 * Devolve `false` quando não dá para fazer daqui (navegador): aí quem chamou
 * abre o módulo, que explica.
 */
export async function playWeekFromLiturgy(config: Record<string, unknown>): Promise<boolean> {
  const sv = api();
  if (!sv) return false;
  const source: SourceId = isSource(config.source) ? config.source : "informativo";

  // O módulo passa a mostrar a mesma versão que foi ao ar.
  if (source === "informativo") {
    if ((LANGUAGES as string[]).includes(String(config.language))) {
      $userdata.set(KEYS.MODULES.SATURDAY_VIDEOS.LANGUAGE, config.language);
    }
    if (config.quality === "hd" || config.quality === "light") {
      $userdata.set(KEYS.MODULES.SATURDAY_VIDEOS.QUALITY, config.quality);
    }
  } else if (source === "provai" && (config.version === "normal" || config.version === "libras")) {
    $userdata.set(KEYS.MODULES.SATURDAY_VIDEOS.PROVAI_VERSION, config.version);
  }
  const options = optionsFor(source);

  const week = await sv.week({ source, options });
  if (!week.ok) {
    $snackbar.error(say("error_network"));
    return true;
  }
  if (!week.listed) {
    $snackbar.warning(say("status_not_listed"));
    return true;
  }
  if (week.membersOnly) {
    $snackbar.warning(say("status_members"));
    return true;
  }
  const video = pickLocal(week.local, source, options);
  if (video) {
    await project(video, source);
    return true;
  }

  $snackbar.info(say("liturgy_downloading", { series: say(`series.${source}`) }));
  const result = await download({ source, date: week.date, options });
  if (result.ok) {
    await project(result, source);
  } else if (result.error.kind !== "cancelled") {
    $snackbar.error(
      say(result.error.kind === "language_unavailable" ? "language_unavailable" : "error_generic")
    );
  }
  return true;
}
