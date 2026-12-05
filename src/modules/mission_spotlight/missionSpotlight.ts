/**
 * Informativo Mundial das Missões no renderer: conversa com o main
 * (`Platform.missionSpotlight`), mostra o download na lista de tarefas em
 * segundo plano e projeta o vídeo. Usado pelo módulo, pelo item da liturgia e
 * pelo download automático do boot.
 *
 * Os vídeos são do Daniel Gonçalves (Daniel Locutor), que autorizou o LouvorJA
 * a baixá-los do site dele. O módulo mostra sempre os créditos e os links dele.
 */
import Platform from "@/helpers/Platform";
import $path from "@/helpers/Path";
import $userdata from "@/helpers/UserData";
import $media from "@/composables/useMedia";
import $snackbar from "@/helpers/Snackbar";
import { i18nAtual } from "@/i18n";
import { useBackgroundTasks } from "@/composables/useBackgroundTasks";
import { KEYS } from "@/constants/UserDataKeys";

export const LINKS = {
  site: "https://www.daniellocutor.com.br/informativo-mundial/",
  youtube: "https://www.youtube.com/@daniellocutor",
  membership: "https://www.youtube.com/@daniellocutor/join",
} as const;

/**
 * Foto do Daniel, da página "Sobre" do site dele (ele autorizou o uso). Vem do
 * site, não do repositório: sem internet o módulo mostra o ícone no lugar.
 */
export const DANIEL_PHOTO =
  "https://www.daniellocutor.com.br/wp-content/uploads/2017/06/10407393_10152821721499409_953464508966670029_n1.jpg";

export type SpotlightLang = "pt" | "es" | "en" | "fr" | "zh";
export type SpotlightQuality = "hd" | "light";

export const LANGUAGES: SpotlightLang[] = ["pt", "es", "en", "fr", "zh"];

export interface LocalVideo {
  date: string;
  number?: number;
  title?: string;
  lang: SpotlightLang;
  height?: number;
  quality: SpotlightQuality;
  file: string;
  size: number;
  path: string;
  pageUrl?: string;
}

export interface WeekInfo {
  ok: true;
  date: string;
  listed: boolean;
  number?: number;
  title?: string;
  pageUrl?: string;
  membersOnly?: boolean;
  quarterUrl?: string | null;
  languages?: SpotlightLang[];
  videos?: Array<{ lang: SpotlightLang; height: number | null; size: string | null }>;
  local: LocalVideo[];
}

export interface QuarterEntry {
  number: number;
  title: string;
  date: string;
  url: string;
  membersOnly: boolean;
  local: LocalVideo[];
}

export interface Failure {
  ok: false;
  error: { kind: string; message?: string; languages?: string[] };
}

export type DownloadResult = (LocalVideo & { ok: true; cached: boolean }) | Failure;

interface Api {
  week(opts?: { date?: string }): Promise<WeekInfo | Failure>;
  quarter(opts?: {
    date?: string;
  }): Promise<
    { ok: true; date: string; quarterUrl: string | null; entries: QuarterEntry[] } | Failure
  >;
  local(): Promise<LocalVideo[]>;
  download(opts: {
    date?: string;
    lang: SpotlightLang;
    quality: SpotlightQuality;
  }): Promise<DownloadResult>;
  cancel(opts?: { date?: string }): Promise<boolean>;
  openFolder(): Promise<{ ok: boolean; error: string | null }>;
  onProgress(cb: (p: { date: string; received: number; total: number }) => void): () => void;
}

export function api(): Api | null {
  return (Platform as unknown as { missionSpotlight: Api | null }).missionSpotlight ?? null;
}

export function preferredLang(): SpotlightLang {
  const saved = String($userdata.get(KEYS.MODULES.MISSION_SPOTLIGHT.LANGUAGE, "") || "");
  if ((LANGUAGES as string[]).includes(saved)) return saved as SpotlightLang;
  // Sem escolha salva: o idioma do programa.
  return String($userdata.get(KEYS.OPTIONS.LANGUAGE, "pt")) === "es" ? "es" : "pt";
}

export function preferredQuality(): SpotlightQuality {
  return String($userdata.get(KEYS.MODULES.MISSION_SPOTLIGHT.QUALITY, "hd")) === "light"
    ? "light"
    : "hd";
}

/** "2026-12-05" → "05/12" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** Vídeo já baixado que serve para o pedido (mesmo idioma; a qualidade pedida, se houver). */
export function pickLocal(
  local: LocalVideo[],
  lang: SpotlightLang,
  quality: SpotlightQuality
): LocalVideo | null {
  const same = local.filter((v) => v.lang === lang);
  return same.find((v) => v.quality === quality) ?? same[0] ?? null;
}

const TASK_ID = "mission-spotlight";
const TASK_LABEL = "modules.mission_spotlight.task_label";

/**
 * Baixa o vídeo do sábado mostrando o progresso na lista de tarefas. O main
 * junta pedidos iguais, então módulo e liturgia podem chamar ao mesmo tempo.
 */
export async function download(opts: {
  date?: string;
  lang?: SpotlightLang;
  quality?: SpotlightQuality;
}): Promise<DownloadResult> {
  const spotlight = api();
  if (!spotlight) return { ok: false, error: { kind: "unsupported" } };
  const tasks = useBackgroundTasks();
  const lang = opts.lang ?? preferredLang();
  const quality = opts.quality ?? preferredQuality();

  let registered = false;
  const stop = spotlight.onProgress((p) => {
    if (opts.date && p.date !== opts.date) return;
    if (!registered) {
      tasks.registerTask(TASK_ID, TASK_LABEL, () => void spotlight.cancel({ date: p.date }));
      registered = true;
    }
    const mb = (n: number) => (n / 1024 / 1024).toFixed(1).replace(".", ",");
    tasks.updateTask(TASK_ID, {
      progress: p.total ? Math.round((p.received / p.total) * 100) : 0,
      detail: p.total ? `${mb(p.received)} / ${mb(p.total)} MB` : `${mb(p.received)} MB`,
    });
  });
  try {
    const result = await spotlight.download({ date: opts.date, lang, quality });
    if (registered) {
      if (result.ok) tasks.completeTask(TASK_ID);
      else if (result.error.kind === "cancelled") tasks.cancelTask(TASK_ID);
      else tasks.updateTask(TASK_ID, { status: "error", error: result.error.kind });
    }
    return result;
  } finally {
    stop();
  }
}

/**
 * Projeta o vídeo baixado, como a Biblioteca de Mídia faz com um vídeo do disco.
 *
 * Confere antes se o arquivo continua na pasta: apagado à mão, o player
 * mostrava o aviso genérico de música ("esta música não está baixada"), que não
 * diz nada a quem está no Informativo. `false` = não foi ao ar.
 */
export async function project(video: LocalVideo): Promise<boolean> {
  const spotlight = api();
  if (spotlight) {
    const still = await spotlight.local();
    if (!still.some((v) => v.path === video.path)) {
      $snackbar.warning(say("file_missing"));
      return false;
    }
  }
  const url = $path.local(video.path);
  const title = video.title
    ? `Informativo Mundial — ${video.title}`
    : `Informativo Mundial — ${shortDate(video.date)}`;
  return $media.projectFile({ url, type: "video", title }, url, { stopExistingAudio: true });
}

/**
 * Deixa o vídeo do sábado pronto, se o operador ligou o download automático.
 * Roda no boot e a cada poucas horas: o Daniel publica durante a semana, e o
 * programa costuma ficar aberto.
 */
let autoTimer: ReturnType<typeof setInterval> | null = null;
const AUTO_INTERVAL_MS = 4 * 60 * 60 * 1000;

export async function autoDownloadOnce(): Promise<void> {
  if (!api() || !$userdata.get(KEYS.MODULES.MISSION_SPOTLIGHT.AUTO_DOWNLOAD, false)) return;
  const week = await api()!.week();
  if (!week.ok || !week.listed || week.membersOnly) return;
  const lang = preferredLang();
  const quality = preferredQuality();
  if (pickLocal(week.local, lang, quality)?.quality === quality) return;
  await download({ lang, quality });
}

export function startAutoDownload(): void {
  if (!api() || autoTimer) return;
  const run = () =>
    autoDownloadOnce().catch((e) => console.warn("[missionSpotlight] download automático:", e));
  void run();
  autoTimer = setInterval(run, AUTO_INTERVAL_MS);
}

function say(key: string): string {
  const t = i18nAtual()?.global?.t as ((k: string) => string) | undefined;
  const full = `modules.mission_spotlight.${key}`;
  return t ? t(full) : full;
}

/**
 * Item da liturgia com "Iniciar automaticamente": projeta o sábado da semana
 * SEM sair da liturgia — tem sonoplasta que só sabe usar a liturgia e se perde
 * quando a tela troca. Já baixado, vai ao ar na hora; senão baixa por baixo
 * (progresso no botão de downloads) e projeta ao terminar.
 *
 * Devolve `false` quando não dá para fazer daqui (navegador): aí quem chamou
 * abre o módulo, que explica.
 */
export async function playWeekFromLiturgy(config: Record<string, unknown>): Promise<boolean> {
  const spotlight = api();
  if (!spotlight) return false;
  const lang = (LANGUAGES as string[]).includes(String(config.language))
    ? (config.language as SpotlightLang)
    : preferredLang();
  const quality: SpotlightQuality = config.quality === "light" ? "light" : preferredQuality();
  // O módulo passa a mostrar a mesma versão que foi ao ar.
  $userdata.set(KEYS.MODULES.MISSION_SPOTLIGHT.LANGUAGE, lang);
  $userdata.set(KEYS.MODULES.MISSION_SPOTLIGHT.QUALITY, quality);

  const week = await spotlight.week();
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
  const ready = week.local.filter((v) => v.lang === lang);
  const video = ready.find((v) => v.quality === quality) ?? ready[0];
  if (video) {
    await project(video);
    return true;
  }

  $snackbar.info(say("liturgy_downloading"));
  const result = await download({ date: week.date, lang, quality });
  if (result.ok) {
    await project(result);
  } else if (result.error.kind !== "cancelled") {
    $snackbar.error(
      say(result.error.kind === "language_unavailable" ? "language_unavailable" : "error_generic")
    );
  }
  return true;
}
