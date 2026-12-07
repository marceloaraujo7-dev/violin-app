<template>
  <ModuleContainer :manifest="manifest" :style="{ minWidth: '640px' }">
    <div class="sv-shell">
      <!-- Séries: cada uma mostra o estado do sábado sem precisar abrir -->
      <nav class="sv-rail" :aria-label="tm('series_title')">
        <button
          v-for="src in SOURCES"
          :key="src.id"
          type="button"
          class="sv-series"
          :class="{ 'sv-series--on': view === src.id }"
          :data-testid="`saturday-series-${src.id}`"
          :title="`${tm(`series.${src.id}`)} · ${railStatus(src.id).text}`"
          @click="setView(src.id)"
        >
          <LjIcon :icon="src.icon" :size="20" />
          <span class="sv-series__text">
            <span class="sv-series__name">{{ tm(`series.${src.id}`) }}</span>
            <span class="sv-series__status" :class="`sv-status--${railStatus(src.id).tone}`">
              {{ railStatus(src.id).text }}
            </span>
          </span>
        </button>
        <hr class="sv-rail__sep" />
        <button
          type="button"
          class="sv-series"
          :class="{ 'sv-series--on': view === 'folder' }"
          data-testid="saturday-series-folder"
          @click="setView('folder')"
        >
          <LjIcon :icon="ICONS.SATURDAY_VIDEOS.FOLDER" :size="20" />
          <span class="sv-series__text">
            <span class="sv-series__name">{{ tm("series.folder") }}</span>
            <span class="sv-series__status">
              {{ folderDir ? tm("folder_count", { n: folderFiles.length }) : tm("folder_pick") }}
            </span>
          </span>
        </button>
      </nav>

      <div class="sv-main">
        <!-- Créditos da série: sempre visíveis -->
        <section v-if="credits" class="sv-credits" data-testid="saturday-credits">
          <img
            v-if="credits.photo && !photoFailed"
            class="sv-credits__photo"
            :src="credits.photo"
            alt=""
            referrerpolicy="no-referrer"
            @error="photoFailed = true"
          />
          <img
            v-else-if="credits.logo && !photoFailed"
            :key="credits.logo"
            class="sv-credits__logo"
            :src="credits.logo"
            :alt="tm(`series.${credits.key}`)"
            referrerpolicy="no-referrer"
            @error="photoFailed = true"
          />
          <span v-else class="sv-credits__photo sv-credits__photo--icon">
            <LjIcon :icon="credits.icon" :size="22" />
          </span>
          <div class="sv-credits__text">
            <strong>{{ tm(`credits.${credits.key}.title`) }}</strong>
            <span>{{ tm(`credits.${credits.key}.text`) }}</span>
          </div>
          <div class="sv-credits__links">
            <a
              v-for="link in credits.links"
              :key="link.url"
              class="sv-pill"
              :class="{ 'sv-pill--cta': link.cta }"
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
            >
              <LjIcon :icon="link.icon" :size="15" />
              {{ tm(link.key) }}
            </a>
          </div>
        </section>

        <LjAlert v-if="!supported" variant="info" :text="tm('web_only')" />

        <template v-else>
          <LjAlert v-if="errorText" variant="warning" :text="errorText" />

          <!-- Destaque: o sábado escolhido (ou o desta semana) -->
          <section v-if="hero" class="sv-hero" data-testid="saturday-hero">
            <div class="sv-hero__thumb">
              <video
                v-if="heroUrl"
                ref="previewEl"
                :key="heroUrl"
                class="sv-hero__video"
                :src="`${heroUrl}#t=8`"
                preload="metadata"
                muted
                :controls="previewing"
                @ended="previewing = false"
              />
              <img
                v-else-if="hero.thumb"
                class="sv-hero__video"
                :src="hero.thumb"
                alt=""
                referrerpolicy="no-referrer"
              />
              <LjIcon
                v-else
                :icon="hero.locked ? ICONS.ACTIONS.LOCK : currentIcon"
                :size="34"
                class="sv-hero__icon"
              />
            </div>
            <div class="sv-hero__info">
              <div class="sv-muted">
                <template v-if="hero.date">
                  {{ hero.isWeek ? tm("this_saturday") : tm("saturday_label") }}
                  {{ shortDate(hero.date) }}
                </template>
                <template v-if="hero.number">· #{{ hero.number }}</template>
                <template v-if="hero.size">· {{ hero.size }}</template>
              </div>
              <div class="sv-hero__title">{{ hero.title || tm("status_not_listed") }}</div>

              <div v-if="downloading" class="sv-progress" data-testid="saturday-progress">
                <LjProgress :value="progress" :indeterminate="!progress" :height="8" />
                <span class="sv-muted">
                  {{ tm("downloading") }}
                  <template v-if="downloading.date !== hero.date">
                    {{ shortDate(downloading.date) }}
                  </template>
                  <template v-if="progress">{{ progress }}%</template>
                  <template v-if="progressDetail">· {{ progressDetail }}</template>
                </span>
              </div>

              <div class="sv-hero__actions">
                <template v-if="heroUrl">
                  <LjButton
                    variant="primary"
                    :icon="ICONS.PROJECTION.START"
                    data-testid="saturday-project"
                    @click="projectHero"
                  >
                    {{ tm("project") }}
                  </LjButton>
                  <LjButton
                    :icon="previewing ? ICONS.PLAYER.PAUSE : ICONS.PLAYER.PLAY"
                    @click="togglePreview"
                  >
                    {{ tm("preview_muted") }}
                  </LjButton>
                </template>
                <a
                  v-else-if="hero.locked"
                  class="sv-pill sv-pill--cta"
                  :href="MEMBERSHIP_URL"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <LjIcon :icon="ICONS.ACTIONS.LOCK" :size="15" />
                  {{ tm("link_members") }}
                </a>
                <template v-else-if="hero.date && hero.listed">
                  <LjButton
                    variant="primary"
                    :icon="ICONS.ACTIONS.DOWNLOAD"
                    :loading="downloading?.date === hero.date"
                    :disabled="!!downloading && downloading.date !== hero.date"
                    data-testid="saturday-download"
                    @click="downloadDate(hero.date)"
                  >
                    {{ tm("download") }}
                  </LjButton>
                  <LjButton v-if="downloading?.date === hero.date" variant="ghost" @click="cancel">
                    {{ tm("cancel") }}
                  </LjButton>
                </template>
              </div>
            </div>
          </section>

          <!-- Da minha pasta: cabeçalho com a pasta escolhida -->
          <div v-if="view === 'folder'" class="sv-folderbar">
            <span class="sv-folderbar__path" :title="folderDir">
              {{ folderDir || tm("folder_empty") }}
            </span>
            <LjButton :icon="ICONS.SATURDAY_VIDEOS.FOLDER" @click="pickFolder">
              {{ tm("folder_pick") }}
            </LjButton>
          </div>

          <div v-else-if="entries.length" class="sv-listhead">
            <strong>{{ quarterTitle }}</strong>
            <span class="sv-muted">
              {{ tm("released", { n: releasedCount, total: entries.length }) }}
            </span>
          </div>

          <!-- Lista: cards (miniaturas) ou blocos, como o operador escolher -->
          <div class="sv-list" :class="viewMode === 'cards' ? 'sv-list--cards' : 'sv-list--tiles'">
            <template v-if="viewMode === 'cards'">
              <LjContextMenu
                v-for="item in items"
                :key="item.key"
                :items="itemMenu(item)"
                :disabled="!itemMenu(item).length"
              >
                <EpisodeCard
                  :title="item.title"
                  :date="item.date ? shortDate(item.date) : undefined"
                  :icon="currentIcon"
                  :thumb-url="item.url ? `${item.url}#t=8` : undefined"
                  :thumb-image="item.thumb ?? undefined"
                  :ready="!!item.url"
                  :size-bytes="item.sizeBytes"
                  :locked="item.locked"
                  :downloading="!!item.date && downloading?.date === item.date"
                  :busy="!!downloading"
                  :progress="progress"
                  :now="!!item.date && item.date === week?.date"
                  :selected="item.key === selectedKey"
                  :can-download="view !== 'folder'"
                  @select="select(item)"
                  @project="projectItem(item)"
                  @download="item.date && downloadDate(item.date)"
                  :menu-items="itemMenu(item)"
                  @cancel="cancel"
                />
              </LjContextMenu>
            </template>
            <template v-else>
              <LjContextMenu
                v-for="item in items"
                :key="item.key"
                :items="itemMenu(item)"
                :disabled="!itemMenu(item).length"
              >
                <div
                  role="button"
                  tabindex="0"
                  class="sv-row"
                  :class="{
                    'sv-row--lock': item.locked,
                    'sv-row--now': !!item.date && item.date === week?.date,
                    'sv-row--selected': item.key === selectedKey,
                  }"
                  :title="item.date ? `${shortDate(item.date)} · ${item.title}` : item.title"
                  @click="select(item)"
                  @dblclick="item.url && projectItem(item)"
                  @keydown.enter.prevent="select(item)"
                  @keydown.space.prevent="select(item)"
                >
                  <LjIcon
                    :icon="item.locked ? ICONS.ACTIONS.LOCK : currentIcon"
                    :size="18"
                    class="sv-row__icon"
                  />
                  <span v-if="item.date" class="sv-row__date">{{ shortDate(item.date) }}</span>
                  <span class="sv-row__t">{{ item.title }}</span>
                  <span class="lj-u-spacer" />

                  <span class="sv-row__acts" @click.stop @dblclick.stop>
                    <!-- Mesma ordem do Meus Vídeos Online: estado, baixar, Projetar, ⋮ -->
                    <span v-if="isDownloading(item)" class="sv-row__progress">
                      <span class="sv-row__bar">
                        <LjProgress :value="progress" :indeterminate="!progress" :height="4" />
                      </span>
                      <span class="sv-row__pct">{{ progress ? `${progress}%` : "…" }}</span>
                    </span>
                    <LjChip v-else-if="item.url" variant="success" size="sm" :icon="ICONS.UI.CHECK">
                      {{ item.sizeBytes ? formatBytes(item.sizeBytes) : tm("status_ready") }}
                    </LjChip>

                    <LjButton
                      v-if="isDownloading(item)"
                      size="sm"
                      variant="danger"
                      icon-only
                      :icon="ICONS.ACTIONS.CLOSE"
                      :title="tm('cancel')"
                      :aria-label="tm('cancel')"
                      @click="cancel"
                    />
                    <LjButton
                      v-else-if="item.locked"
                      size="sm"
                      variant="ghost"
                      icon-only
                      :icon="ICONS.ACTIONS.LOCK"
                      :title="tm('link_members')"
                      :aria-label="tm('link_members')"
                      @click="tileAction(item)"
                    />
                    <LjButton
                      v-else-if="!item.url && view !== 'folder'"
                      size="sm"
                      variant="ghost"
                      icon-only
                      :icon="ICONS.ACTIONS.DOWNLOAD"
                      :title="tm('download')"
                      :aria-label="tm('download')"
                      :disabled="!!downloading"
                      @click="item.date && downloadDate(item.date)"
                    />

                    <LjButton
                      v-if="item.url"
                      size="sm"
                      variant="primary"
                      @click="projectItem(item)"
                    >
                      {{ tm("project") }}
                    </LjButton>

                    <LjMenu v-if="itemMenu(item).length" :items="itemMenu(item)" align="end">
                      <template #trigger>
                        <LjButton
                          size="sm"
                          variant="ghost"
                          icon-only
                          :icon="ICONS.UI.DOTS_VERTICAL"
                          :title="tm('more_actions')"
                          :aria-label="tm('more_actions')"
                        />
                      </template>
                    </LjMenu>
                  </span>
                </div>
              </LjContextMenu>
            </template>
            <div v-if="!items.length && !loading" class="sv-empty sv-muted">
              {{
                view === "folder"
                  ? folderDir
                    ? tm("folder_none")
                    : tm("folder_hint")
                  : tm("status_not_listed")
              }}
            </div>
          </div>
        </template>
      </div>
    </div>
  </ModuleContainer>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { module as manifest } from "../manifest";
import ModuleContainer from "@/components/ModuleContainer.vue";
import EpisodeCard from "./EpisodeCard.vue";
import {
  LjAlert,
  LjButton,
  LjChip,
  LjContextMenu,
  LjIcon,
  LjMenu,
  LjProgress,
} from "@/components/ui";
import { formatBytes } from "@/composables/useOnlineVideoDownloads";
import type { LjMenuItem } from "@/components/ui/types";
import { ICONS } from "@/config/Icons";
import { KEYS } from "@/constants/UserDataKeys";
import { ModuleEnum } from "@/enums/ModuleEnum";
import $userdata from "@/helpers/UserData";
import $path from "@/helpers/Path";
import $alert from "@/helpers/Alert";
import { BROADCAST_TYPE } from "@/helpers/BroadcastTypes";
import { launchString } from "@/helpers/ModuleLaunch";
import { useBroadcastListener } from "@/composables/useBroadcastListener";
import { useModuleI18n } from "@/composables/useModuleI18n";
import { useModuleLaunch } from "@/composables/useModuleLaunch";
import {
  LANGUAGES,
  MEMBERSHIP_URL,
  SOURCES,
  api,
  currentView,
  download,
  isSource,
  optionsFor,
  pickLocal,
  project,
  progressOf,
  projectFolderFile,
  shortDate,
  type FolderFile,
  type LocalVideo,
  type QuarterEntry,
  type SourceId,
  type ViewId,
  type WeekInfo,
} from "../saturdayVideos";

const { tm } = useModuleI18n(ModuleEnum.SATURDAY_VIDEOS);

const supported = !!api();
const photoFailed = ref(false);

/* Série, opções e visão moram na faixa de cima (UserData): aqui só se lê. */
const view = computed<ViewId>(() => {
  void $userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.SOURCE, "");
  return currentView();
});
const source = computed<SourceId | null>(() => (isSource(view.value) ? view.value : null));
const options = computed(() => {
  // Reage às escolhas da faixa de cima.
  void $userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.LANGUAGE, "");
  void $userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.QUALITY, "");
  void $userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.PROVAI_VERSION, "");
  return source.value ? optionsFor(source.value) : {};
});
const viewMode = computed(() =>
  String($userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.VIEW, "cards")) === "list" ? "list" : "cards"
);

function setView(id: ViewId): void {
  $userdata.set(KEYS.MODULES.SATURDAY_VIDEOS.SOURCE, id);
}

const sourceInfo = computed(() => SOURCES.find((s) => s.id === source.value) ?? null);
const credits = computed(() => sourceInfo.value?.credits ?? null);
// Cada série tem a própria imagem: uma que falhou não esconde a da próxima.
watch(credits, () => {
  photoFailed.value = false;
});
const currentIcon = computed(() => sourceInfo.value?.icon ?? ICONS.SATURDAY_VIDEOS.FOLDER);

/* Estado por série: o sábado da semana (para a coluna) e o trimestre aberto. */
const weeks = reactive<Record<SourceId, WeekInfo | { ok: false } | null>>({
  informativo: null,
  provai: null,
  health: null,
  verdade: null,
});
const entries = ref<QuarterEntry[]>([]);
const local = ref<LocalVideo[]>([]);
const loading = ref(false);
const errorText = ref("");
const selectedKey = ref<string | null>(null);

const week = computed(() => {
  const w = source.value ? weeks[source.value] : null;
  return w && w.ok ? (w as WeekInfo) : null;
});

/* Da minha pasta */
const folderDir = computed(() =>
  String($userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.FOLDER, "") || "")
);
const folderFiles = ref<FolderFile[]>([]);

/* Download em andamento (um por vez na tela) */
const downloading = ref<{ source: SourceId; date: string } | null>(null);
const progress = ref(0);
const progressDetail = ref("");

const previewing = ref(false);
const previewEl = ref<HTMLVideoElement | null>(null);

interface Item {
  key: string;
  title: string;
  date?: string;
  number?: number;
  url?: string;
  sizeBytes?: number | null;
  size?: string | null;
  /** Miniatura da fonte antes de baixar (YouTube). */
  thumb?: string | null;
  locked: boolean;
  listed: boolean;
  isWeek: boolean;
  video?: LocalVideo;
  file?: FolderFile;
}

function localFor(date: string): LocalVideo | null {
  if (!source.value) return null;
  return pickLocal(
    local.value.filter((v) => v.date === date),
    source.value,
    options.value
  );
}

const items = computed<Item[]>(() => {
  if (view.value === "folder") {
    return folderFiles.value.map((f) => ({
      key: f.path,
      title: f.title,
      url: $path.local(f.path),
      sizeBytes: f.size,
      locked: false,
      listed: true,
      isWeek: false,
      file: f,
    }));
  }
  return entries.value.map((e) => {
    const video = localFor(e.date);
    return {
      key: e.date,
      title: e.title,
      date: e.date,
      number: e.number,
      url: video ? $path.local(video.path) : undefined,
      sizeBytes: video?.size ?? null,
      size: e.size,
      thumb: e.thumb ?? null,
      locked: e.membersOnly && !video,
      listed: true,
      isWeek: e.date === week.value?.date,
      video: video ?? undefined,
    };
  });
});

/* Destaque: o escolhido; sem escolha, o sábado da semana (ou o 1º da pasta). */
const hero = computed<Item | null>(() => {
  const chosen = items.value.find((i) => i.key === selectedKey.value);
  if (chosen) return chosen;
  if (view.value === "folder") return items.value[0] ?? null;
  const w = week.value;
  if (!w) return null;
  const inList = items.value.find((i) => i.date === w.date);
  if (inList) return { ...inList, size: w.size ?? inList.size };
  return {
    key: w.date,
    title: w.title ?? "",
    date: w.date,
    number: w.number,
    locked: !!w.membersOnly,
    listed: w.listed,
    isWeek: true,
    size: w.size ?? null,
  };
});
const heroUrl = computed(() => hero.value?.url ?? "");

const releasedCount = computed(() => entries.value.filter((e) => !e.membersOnly).length);
const quarterTitle = computed(() => {
  const date = week.value?.date;
  if (!date) return "";
  const [y, m] = date.split("-").map(Number);
  return tm("quarter_title", { n: Math.ceil(m / 3), year: y });
});

/* Coluna das séries: estado do sábado de cada uma */
function railStatus(id: SourceId): { text: string; tone: string } {
  const w = weeks[id];
  if (!supported) return { text: "", tone: "muted" };
  if (w === null) return { text: tm("loading_short"), tone: "muted" };
  if (!w.ok) return { text: tm("status_offline"), tone: "muted" };
  const info = w as WeekInfo;
  const day = shortDate(info.date);
  if (!info.listed) return { text: tm("rail_not_listed", { date: day }), tone: "muted" };
  if (info.membersOnly) return { text: tm("rail_members", { date: day }), tone: "muted" };
  if (pickLocal(info.local, id, optionsFor(id)))
    return { text: tm("rail_ready", { date: day }), tone: "ok" };
  return { text: tm("rail_download", { date: day }), tone: "todo" };
}

function describeError(kind: string): string {
  if (kind === "network") return tm("error_network");
  if (kind === "language_unavailable") return tm("language_unavailable");
  if (kind === "bad_file") return tm("error_bad_file");
  if (kind === "cancelled") return "";
  return tm("error_generic");
}

async function loadWeeks(): Promise<void> {
  const sv = api();
  if (!sv) return;
  await Promise.all(
    SOURCES.map(async (s) => {
      const w = await sv.week({ source: s.id, options: optionsFor(s.id) });
      weeks[s.id] = w.ok ? w : { ok: false };
    })
  );
}

/*
 * Cada carga tem um número; só a última aplica o resultado. Antes, uma troca
 * de série no meio de uma carga era ignorada ("já está carregando") e a carga
 * antiga descartava o próprio resultado por ser de outra série: a lista
 * ficava vazia ao navegar rápido entre as séries.
 */
let refreshSeq = 0;
async function refresh(): Promise<void> {
  const sv = api();
  if (!sv) return;
  const seq = ++refreshSeq;
  loading.value = true;
  errorText.value = "";
  try {
    if (view.value === "folder") {
      await loadFolder();
      return;
    }
    const src = source.value!;
    const opts = options.value;
    const [w, q, l] = await Promise.all([
      sv.week({ source: src, options: opts }),
      sv.quarter({ source: src, options: opts }),
      sv.local({ source: src }),
    ]);
    weeks[src] = w.ok ? w : { ok: false };
    if (seq !== refreshSeq) return;
    local.value = l;
    if (!w.ok) errorText.value = describeError(w.error.kind);
    entries.value = q.ok ? q.entries : [];
  } finally {
    if (seq === refreshSeq) loading.value = false;
  }
}

async function loadFolder(): Promise<void> {
  const sv = api();
  if (!sv || !folderDir.value) {
    folderFiles.value = [];
    return;
  }
  const res = await sv.listFolder(folderDir.value);
  folderFiles.value = res.ok ? res.files : [];
  if (!res.ok) errorText.value = tm("folder_unreadable");
}

async function pickFolder(): Promise<void> {
  let dir: string | null | undefined = null;
  try {
    dir = await api()?.pickFolder();
  } catch (error) {
    console.warn("[saturdayVideos] escolher pasta falhou:", error);
    errorText.value = tm("folder_unreadable");
    return;
  }
  if (!dir) return;
  $userdata.set(KEYS.MODULES.SATURDAY_VIDEOS.FOLDER, dir);
  await nextTick();
  await loadFolder();
}

function select(item: Item): void {
  selectedKey.value = item.key;
}

async function downloadDate(date: string): Promise<LocalVideo | null> {
  const src = source.value;
  if (!src || downloading.value) return null;
  downloading.value = { source: src, date };
  progress.value = 0;
  progressDetail.value = "";
  errorText.value = "";
  try {
    const result = await download({ source: src, date, options: options.value });
    if (!result.ok) {
      errorText.value = describeError(result.error.kind);
      return null;
    }
    local.value = (await api()?.local({ source: src })) ?? local.value;
    void loadWeeks();
    return result;
  } finally {
    downloading.value = null;
  }
}

function cancel(): void {
  if (downloading.value) void api()?.cancel(downloading.value);
}

/** O ⋮ do card e o botão direito: as mesmas ações. Sem arquivo no disco, nada. */
function itemMenu(item: Item): LjMenuItem[] {
  const file = item.video?.path ?? item.file?.path;
  if (!file) return [];
  const menu: LjMenuItem[] = [
    {
      label: tm("show_in_folder"),
      icon: ICONS.ACTIONS.FOLDER_OPEN,
      action: () => void api()?.showFile(file),
    },
  ];
  if (item.video && view.value !== "folder") {
    menu.push(
      { separator: true },
      {
        label: tm("delete_from_computer"),
        icon: ICONS.ACTIONS.DELETE,
        action: () => askRemove(item),
      }
    );
  }
  return menu;
}

function askRemove(item: Item): void {
  const src = source.value;
  if (!src || !item.date || !item.video) return;
  $alert.yesno({ title: "modules.saturday_videos.confirm_remove" }, async (btn?: string) => {
    if (btn !== "yes") return;
    await api()?.remove({ source: src, date: item.date!, variant: item.video!.variant });
    local.value = (await api()?.local({ source: src })) ?? [];
    void loadWeeks();
  });
}

async function projectItem(item: Item): Promise<void> {
  previewEl.value?.pause();
  previewing.value = false;
  if (item.file) {
    if (!(await projectFolderFile(item.file))) await loadFolder();
    return;
  }
  if (!item.video || !source.value) return;
  const ok = await project(item.video, source.value);
  // Arquivo apagado da pasta: a tela volta a oferecer o download.
  if (!ok) local.value = (await api()?.local({ source: source.value })) ?? local.value;
}

async function projectHero(): Promise<void> {
  if (hero.value) await projectItem(hero.value);
}

async function togglePreview(): Promise<void> {
  previewing.value = !previewing.value;
  await nextTick();
  const el = previewEl.value;
  if (!el) return;
  // A prévia começa sem som: não pode atravessar o que está no ar.
  el.muted = true;
  if (previewing.value) void el.play();
  else el.pause();
}

function isDownloading(item: Item): boolean {
  return !!item.date && downloading.value?.date === item.date;
}

function tileAction(item: Item): void {
  if (item.url) void projectItem(item);
  else if (item.locked) window.open(MEMBERSHIP_URL, "_blank", "noopener");
  else if (item.date) void downloadDate(item.date);
}

/** Projeta o destaque; sem vídeo, baixa antes (o "Projetar" da faixa de cima). */
async function projectFromRibbon(): Promise<void> {
  const h = hero.value;
  if (!h) return;
  if (h.url) return projectItem(h);
  if (!h.date || h.locked || !h.listed) return;
  const video = await downloadDate(h.date);
  if (video && source.value) await project(video, source.value);
}

useBroadcastListener(BROADCAST_TYPE.MODULE_RIBBON_ACTION, (payload: unknown) => {
  const data = payload as { module?: string; action?: string } | null;
  if (data?.module !== ModuleEnum.SATURDAY_VIDEOS) return;
  if (data.action === "refresh") {
    void refresh();
    void loadWeeks();
  } else if (data.action === "project") void projectFromRibbon();
  else if (data.action === "open_folder") {
    if (view.value === "folder") void pickFolder();
    else if (source.value) void api()?.openFolder({ source: source.value });
  }
});

/* Troca de série ou de opção: recarrega e volta ao sábado da semana. */
/*
 * Compara o texto das opções, não o objeto: `options` é recalculado a cada
 * mudança no UserData (qualquer chave) e viria sempre "novo", zerando a
 * escolha do card e recarregando a lista sem parar.
 */
const optionsKey = computed(() => JSON.stringify(options.value));
watch([view, optionsKey], () => {
  selectedKey.value = null;
  previewing.value = false;
  entries.value = [];
  local.value = [];
  void refresh();
});
watch(folderDir, () => {
  if (view.value === "folder") void loadFolder();
});

/*
 * Download feito fora desta tela (liturgia, baixar sozinho): quando os avisos
 * de progresso param, a coluna das séries e a lista se atualizam sozinhas.
 */
let reloadTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleReload(src: SourceId): void {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(async () => {
    reloadTimer = null;
    void loadWeeks();
    if (src === source.value && !downloading.value) {
      local.value = (await api()?.local({ source: src })) ?? local.value;
    }
  }, 3000);
}

let stopProgress: (() => void) | null = null;
onMounted(() => {
  // A faixa de cima mostra as opções da série aberta: sem escolha salva, a primeira.
  if (!String($userdata.get(KEYS.MODULES.SATURDAY_VIDEOS.SOURCE, "") || "")) setView("informativo");
  stopProgress =
    api()?.onProgress((p) => {
      scheduleReload(p.source);
      const d = downloading.value;
      if (!d || p.source !== d.source || p.date !== d.date) return;
      // YouTube (Verdade Seja Dita) só informa a porcentagem; os sites, os bytes.
      const info = progressOf(p);
      if (info.progress) progress.value = info.progress;
      progressDetail.value = info.detail;
    }) ?? null;
  void refresh();
  void loadWeeks();
  if (folderDir.value) void loadFolder();
});
onUnmounted(() => {
  stopProgress?.();
  if (reloadTimer) clearTimeout(reloadTimer);
});

/*
 * Item "Utilitário" da liturgia sem "Iniciar automaticamente": abre o módulo
 * na série e nas opções do item. (Com ele, a liturgia projeta sem trocar de
 * tela — ver `playWeekFromLiturgy`.)
 */
useModuleLaunch(ModuleEnum.SATURDAY_VIDEOS, async ({ config }) => {
  const src = launchString(config, "source");
  if (isSource(src)) setView(src);
  const l = launchString(config, "language");
  const q = launchString(config, "quality");
  const v = launchString(config, "version");
  if (l && (LANGUAGES as string[]).includes(l))
    $userdata.set(KEYS.MODULES.SATURDAY_VIDEOS.LANGUAGE, l);
  if (q === "hd" || q === "light") $userdata.set(KEYS.MODULES.SATURDAY_VIDEOS.QUALITY, q);
  if (v === "normal" || v === "libras")
    $userdata.set(KEYS.MODULES.SATURDAY_VIDEOS.PROVAI_VERSION, v);
});
</script>

<style scoped>
.sv-shell {
  display: grid;
  grid-template-columns: 236px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
}

/* Coluna das séries */
.sv-rail {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-2);
  padding: var(--lj-space-5) var(--lj-space-4);
  border-right: var(--lj-ui-border);
  background: var(--lj-surface-bg-soft);
  overflow-y: auto;
}
.sv-rail__sep {
  border: 0;
  border-top: var(--lj-ui-border);
  margin: var(--lj-space-3) 0;
}
.sv-series {
  display: flex;
  align-items: center;
  gap: var(--lj-space-4);
  min-width: 0;
  padding: var(--lj-space-3) var(--lj-space-4);
  border: 0;
  border-radius: var(--lj-ui-radius);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--lj-transition-fast);
}
.sv-series:hover {
  background: var(--lj-surface-bg-hover);
}
.sv-series:focus-visible {
  outline: var(--lj-ui-focus);
}
.sv-series--on {
  background: var(--lj-ui-accent-soft);
  color: var(--lj-ui-accent);
}
.sv-series__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}
/* Uma linha cada: nome e estado. O que não couber ganha "…" e o nome
   inteiro aparece ao passar o mouse (title do botão). */
.sv-series__name,
.sv-series__status {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sv-series__name {
  font-weight: 600;
  font-size: 0.95em;
}
.sv-series__status {
  font-size: 0.8em;
  color: var(--lj-text-subtle);
}
.sv-status--ok {
  color: var(--lj-success);
}
.sv-status--todo {
  color: var(--lj-ui-accent);
}

.sv-main {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-5);
  padding: var(--lj-space-6);
  min-width: 0;
  min-height: 0;
}

/* Créditos */
.sv-credits {
  display: flex;
  align-items: center;
  gap: var(--lj-space-5);
  padding: var(--lj-space-4) var(--lj-space-5);
  border-radius: calc(var(--lj-ui-radius) * 2);
  background: var(--lj-ui-accent-soft);
  border: var(--lj-ui-border);
}
.sv-credits__photo {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  flex: none;
  border: 2px solid var(--lj-ui-accent);
}
/* Capa da série: recorte largo, de cima — o rodapé de algumas traz o
   trimestre ("3º TRIMESTRE 2026"), que não interessa aqui. */
.sv-credits__logo {
  width: 88px;
  height: 40px;
  border-radius: var(--lj-radius-md);
  object-fit: cover;
  object-position: top;
  flex: none;
}
.sv-credits__photo--icon {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--lj-ui-accent);
  color: #fff;
}
.sv-credits__text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.sv-credits__text span {
  color: var(--lj-text-subtle);
  font-size: 0.9em;
}
.sv-credits__links {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--lj-space-3);
}
.sv-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--lj-space-2);
  height: var(--lj-ui-h-sm, 28px);
  padding: 0 var(--lj-space-5);
  border-radius: 999px;
  border: 1px solid var(--lj-ui-accent);
  background: var(--lj-surface-bg);
  color: var(--lj-ui-accent);
  text-decoration: none;
  white-space: nowrap;
  transition: background-color var(--lj-transition-fast);
}
.sv-pill:hover {
  background: var(--lj-surface-bg-hover);
}
.sv-pill:focus-visible {
  outline: var(--lj-ui-focus);
}
.sv-pill--cta {
  background: var(--lj-ui-accent);
  color: #fff;
}
.sv-pill--cta:hover {
  background: var(--lj-ui-accent-hover);
}

/* Destaque */
.sv-hero {
  display: grid;
  grid-template-columns: minmax(220px, 38%) minmax(0, 1fr);
  gap: var(--lj-space-6);
  padding: var(--lj-space-5);
  border: var(--lj-ui-border);
  border-radius: calc(var(--lj-ui-radius) * 2);
}
.sv-hero__thumb {
  aspect-ratio: 16 / 9;
  border-radius: var(--lj-ui-radius);
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.sv-hero__video {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.sv-hero__icon {
  color: rgba(255, 255, 255, 0.5);
}
.sv-hero__info {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-2);
  min-width: 0;
}
.sv-hero__title {
  font-size: 1.25em;
  font-weight: 600;
  line-height: 1.25;
}
.sv-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lj-space-4);
  align-items: center;
  margin-top: auto;
}
.sv-progress {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-1);
}
.sv-muted {
  color: var(--lj-text-subtle);
  font-size: 0.9em;
  font-variant-numeric: tabular-nums;
}

.sv-listhead,
.sv-folderbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--lj-space-4);
}
.sv-folderbar__path {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--lj-text-subtle);
}

/* Lista do trimestre: rola só aqui, se a tela for pequena */
.sv-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  align-content: start;
}
.sv-list--cards {
  display: grid;
  grid-auto-rows: max-content;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: var(--lj-space-4);
}
.sv-list--tiles {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-1);
}
.sv-empty {
  grid-column: 1 / -1;
  padding: var(--lj-space-6);
  text-align: center;
}

/* Lista: uma linha por episódio, no molde da lista do Meus Vídeos Online */
.sv-row {
  display: flex;
  align-items: center;
  gap: var(--lj-space-4);
  min-width: 0;
  padding: var(--lj-space-2) var(--lj-space-4);
  border-radius: var(--lj-radius-md);
  cursor: pointer;
  transition: background-color var(--lj-transition-fast);
}
.sv-row:hover {
  background: var(--lj-surface-bg-hover);
}
.sv-row:focus-visible {
  outline: var(--lj-ui-focus);
}
.sv-row--selected {
  background: var(--lj-ui-accent-soft);
}
.sv-row--lock {
  color: var(--lj-text-subtle);
}
.sv-row__icon {
  flex: none;
  color: var(--lj-text-muted);
}
.sv-row__date {
  flex: none;
  color: var(--lj-text-subtle);
  font-variant-numeric: tabular-nums;
}
.sv-row--now .sv-row__date {
  color: var(--lj-ui-accent);
  font-weight: 600;
}
.sv-row__t {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sv-row__acts {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: var(--lj-space-2);
}
.sv-row__progress {
  display: inline-flex;
  align-items: center;
  gap: var(--lj-space-3);
}
.sv-row__bar {
  display: inline-flex;
  width: 64px;
}
.sv-row__pct {
  min-width: 3ch;
  font-size: var(--lj-text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--lj-text-muted);
}
</style>
