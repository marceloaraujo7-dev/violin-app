<template>
  <ModuleContainer :manifest="manifest" :style="{ minWidth: '560px' }">
    <div class="ms-shell">
      <!-- Créditos do Daniel: sempre visíveis, combinado com ele. -->
      <section class="ms-credits" data-testid="mission-spotlight-credits">
        <img
          v-if="!photoFailed"
          class="ms-credits__photo"
          :src="DANIEL_PHOTO"
          alt=""
          referrerpolicy="no-referrer"
          @error="photoFailed = true"
        />
        <span v-else class="ms-credits__photo ms-credits__photo--icon">
          <LjIcon :icon="ICONS.MODULES.MISSION_SPOTLIGHT" :size="26" />
        </span>
        <div class="ms-credits__text">
          <strong>{{ tm("credits_title") }}</strong>
          <span>{{ tm("credits_text") }}</span>
        </div>
        <div class="ms-credits__links">
          <a class="ms-pill" :href="LINKS.site" target="_blank" rel="noopener noreferrer">
            <LjIcon :icon="ICONS.UI.WEB" :size="16" />
            {{ tm("link_site") }}
          </a>
          <a class="ms-pill" :href="LINKS.youtube" target="_blank" rel="noopener noreferrer">
            <LjIcon :icon="ICONS.MEDIA.YOUTUBE" :size="16" />
            {{ tm("link_youtube") }}
          </a>
          <a
            class="ms-pill ms-pill--cta"
            :href="LINKS.membership"
            target="_blank"
            rel="noopener noreferrer"
          >
            <LjIcon :icon="ICONS.CATEGORY.HEART" :size="16" />
            {{ tm("link_members") }}
          </a>
        </div>
      </section>

      <LjAlert v-if="!supported" variant="info" :text="tm('web_only')" />

      <template v-else>
        <LjAlert v-if="errorText" variant="warning" :text="errorText" />

        <div class="ms-cols">
          <!-- Sábado desta semana -->
          <section class="ms-card ms-shown" data-testid="mission-spotlight-shown">
            <div class="ms-thumb">
              <video
                v-if="shownLocal"
                ref="previewEl"
                :key="shownLocal.path"
                class="ms-thumb__video"
                :src="previewUrl"
                preload="metadata"
                :controls="previewing"
                @ended="previewing = false"
              />
              <LjIcon v-else :icon="ICONS.PLAYER.PLAY" :size="40" class="ms-thumb__icon" />
              <span v-if="shownLocal && !previewing" class="ms-badge ms-badge--ok">
                {{ tm("status_ready") }} · {{ tm(`lang.${shownLocal.lang}`) }} ·
                {{ shownLocal.quality === "light" ? "360p" : "Full HD" }}
              </span>
              <span v-else-if="shown?.membersOnly" class="ms-badge ms-badge--lock">
                {{ tm("status_members") }}
              </span>
              <span v-else-if="shown?.listed && !shownLocal" class="ms-badge">
                {{ tm("not_downloaded") }}
              </span>
            </div>

            <!-- Fora do quadro preto: a barra azul some em cima do vídeo escuro. -->
            <div v-if="downloading" class="ms-progress" data-testid="mission-spotlight-progress">
              <LjProgress :value="progress" :indeterminate="!progress" :height="8" />
              <span class="ms-progress__text">
                {{ tm("downloading") }}
                <template v-if="downloading !== week?.date">
                  {{ tm("saturday", { date: shortDate(downloading) }) }}
                </template>
                <template v-if="progress">{{ progress }}%</template>
                <template v-if="progressDetail">· {{ progressDetail }}</template>
              </span>
            </div>

            <div class="ms-week__meta">
              <template v-if="shown">
                {{ tm("saturday", { date: shortDate(shown.date) }) }}
                <template v-if="shown.number">· #{{ shown.number }}</template>
                <template v-if="shownSize">· {{ shownSize }}</template>
              </template>
              <template v-else-if="loading">{{ tm("loading") }}</template>
            </div>
            <div class="ms-week__title">
              {{ shown?.title || (shown ? tm("status_not_listed") : "") }}
            </div>

            <div class="ms-week__actions">
              <template v-if="shownLocal">
                <LjButton
                  variant="primary"
                  :icon="ICONS.PROJECTION.START"
                  data-testid="mission-spotlight-project"
                  @click="projectVideo(shownLocal)"
                >
                  {{ tm("project") }}
                </LjButton>
                <LjButton :icon="ICONS.PLAYER.PLAY" @click="togglePreview">
                  {{ tm("preview") }}
                </LjButton>
              </template>
              <a
                v-else-if="shown?.membersOnly"
                class="ms-pill ms-pill--cta"
                :href="LINKS.membership"
                target="_blank"
                rel="noopener noreferrer"
              >
                <LjIcon :icon="ICONS.ACTIONS.LOCK" :size="16" />
                {{ tm("link_members") }}
              </a>
              <template v-else-if="shown?.listed">
                <LjButton
                  variant="primary"
                  :icon="ICONS.ACTIONS.DOWNLOAD"
                  :loading="downloading === shown.date"
                  data-testid="mission-spotlight-download"
                  @click="downloadDate(shown.date)"
                >
                  {{ downloading === shown.date ? tm("downloading") : tm("download") }}
                </LjButton>
                <LjButton v-if="downloading === shown.date" variant="ghost" @click="cancel">
                  {{ tm("cancel") }}
                </LjButton>
              </template>
            </div>
          </section>

          <!-- Trimestre inteiro, em blocos: cabe sem rolagem -->
          <section class="ms-card ms-quarter">
            <div class="ms-quarter__head">
              <strong>{{ quarterTitle }}</strong>
              <span v-if="entries.length" class="ms-muted">
                {{ tm("released", { n: releasedCount, total: entries.length }) }}
              </span>
            </div>
            <div class="ms-grid">
              <div
                v-for="entry in entries"
                :key="entry.date"
                role="button"
                tabindex="0"
                class="ms-tile"
                :class="{
                  'ms-tile--ok': !!localFor(entry),
                  'ms-tile--lock': entry.membersOnly && !localFor(entry),
                  'ms-tile--now': entry.date === week?.date,
                  'ms-tile--selected': entry.date === shown?.date,
                }"
                :title="`${shortDate(entry.date)} · ${entry.title}`"
                @click="select(entry)"
                @keydown.enter.prevent="select(entry)"
                @keydown.space.prevent="select(entry)"
              >
                <span class="ms-tile__n">{{ entry.number }}</span>
                <span class="ms-tile__t">{{ shortDate(entry.date) }} {{ entry.title }}</span>
                <LjSpinner v-if="downloading === entry.date" :size="14" />
                <LjButton
                  v-else
                  class="ms-tile__act"
                  variant="ghost"
                  size="sm"
                  icon-only
                  :icon="tileIcon(entry)"
                  :aria-label="tileActionLabel(entry)"
                  :title="tileActionLabel(entry)"
                  :disabled="!!downloading && !localFor(entry) && !entry.membersOnly"
                  @click.stop="onTileAction(entry)"
                />
              </div>
            </div>
            <div class="ms-legend">
              <span>
                <LjIcon :icon="ICONS.PROJECTION.START" :size="13" />
                {{ tm("legend_ready") }}
              </span>
              <span>
                <LjIcon :icon="ICONS.ACTIONS.DOWNLOAD" :size="13" />
                {{ tm("legend_download") }}
              </span>
              <span>
                <LjIcon :icon="ICONS.ACTIONS.LOCK" :size="13" />
                {{ tm("legend_members") }}
              </span>
            </div>
          </section>
        </div>
      </template>
    </div>
  </ModuleContainer>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { module as manifest } from "../manifest";
import ModuleContainer from "@/components/ModuleContainer.vue";
import { LjAlert, LjButton, LjIcon, LjProgress, LjSpinner } from "@/components/ui";
import { ICONS } from "@/config/Icons";
import { KEYS } from "@/constants/UserDataKeys";
import { ModuleEnum } from "@/enums/ModuleEnum";
import $userdata from "@/helpers/UserData";
import $path from "@/helpers/Path";
import { BROADCAST_TYPE } from "@/helpers/BroadcastTypes";
import { launchString, launchBoolean } from "@/helpers/ModuleLaunch";
import { useBroadcastListener } from "@/composables/useBroadcastListener";
import { useModuleI18n } from "@/composables/useModuleI18n";
import { useModuleLaunch } from "@/composables/useModuleLaunch";
import {
  DANIEL_PHOTO,
  LANGUAGES,
  LINKS,
  api,
  download,
  pickLocal,
  preferredLang,
  preferredQuality,
  project,
  shortDate,
  type LocalVideo,
  type QuarterEntry,
  type SpotlightLang,
  type SpotlightQuality,
  type WeekInfo,
} from "../missionSpotlight";

const { tm } = useModuleI18n(ModuleEnum.MISSION_SPOTLIGHT);

const supported = !!api();
const photoFailed = ref(false);

/* Idioma e qualidade moram na faixa de cima (ribbon); aqui só se lê. */
const lang = computed<SpotlightLang>(() => {
  void $userdata.get(KEYS.MODULES.MISSION_SPOTLIGHT.LANGUAGE, "");
  return preferredLang();
});
const quality = computed<SpotlightQuality>(() => {
  void $userdata.get(KEYS.MODULES.MISSION_SPOTLIGHT.QUALITY, "");
  return preferredQuality();
});

const week = ref<WeekInfo | null>(null);
const entries = ref<QuarterEntry[]>([]);
const local = ref<LocalVideo[]>([]);
const loading = ref(false);
const downloading = ref<string | null>(null);
const progress = ref(0);
const progressDetail = ref("");
const errorText = ref("");
const previewing = ref(false);
const previewEl = ref<HTMLVideoElement | null>(null);

function localFor(entry: { date: string }): LocalVideo | null {
  return pickLocal(
    local.value.filter((v) => v.date === entry.date),
    lang.value,
    quality.value
  );
}

const weekLocal = computed(() => (week.value ? localFor(week.value) : null));

/*
 * O quadro da esquerda mostra o sábado escolhido num bloco do trimestre, ou o
 * desta semana. Clicar no bloco só escolhe; quem baixa ou projeta é o ícone.
 */
const selectedDate = ref<string | null>(null);
interface ShownSaturday {
  date: string;
  number?: number;
  title?: string;
  listed: boolean;
  membersOnly?: boolean;
  videos?: WeekInfo["videos"];
}
const shown = computed<ShownSaturday | null>(() => {
  if (selectedDate.value && selectedDate.value !== week.value?.date) {
    const entry = entries.value.find((e) => e.date === selectedDate.value);
    if (entry) return { ...entry, listed: true };
  }
  return week.value;
});
const shownLocal = computed(() => (shown.value ? localFor(shown.value) : null));
/* O `#t=` faz o vídeo parado mostrar um quadro do meio, como capa. */
const previewUrl = computed(() =>
  shownLocal.value ? `${$path.local(shownLocal.value.path)}#t=8` : ""
);
/* O tamanho só é conhecido do sábado da semana (a página dele já foi lida). */
const shownSize = computed(() => {
  const v = shown.value?.videos?.find(
    (x) =>
      x.lang === lang.value && (quality.value === "light" ? x.height === 360 : x.height !== 360)
  );
  return v?.size ?? "";
});
const releasedCount = computed(() => entries.value.filter((e) => !e.membersOnly).length);
const quarterTitle = computed(() => {
  const date = week.value?.date;
  if (!date) return "";
  const [y, m] = date.split("-").map(Number);
  return tm("quarter_title", { n: Math.ceil(m / 3), year: y });
});

watch([lang, quality, selectedDate], () => {
  previewing.value = false;
});

function tileIcon(entry: QuarterEntry): string {
  if (localFor(entry)) return ICONS.PROJECTION.START;
  if (entry.membersOnly) return ICONS.ACTIONS.LOCK;
  return ICONS.ACTIONS.DOWNLOAD;
}

function describeError(kind: string): string {
  if (kind === "network") return tm("error_network");
  if (kind === "language_unavailable") return tm("language_unavailable");
  if (kind === "bad_file") return tm("error_bad_file");
  if (kind === "cancelled") return "";
  return tm("error_generic");
}

async function refresh(): Promise<void> {
  const spotlight = api();
  if (!spotlight || loading.value) return;
  loading.value = true;
  errorText.value = "";
  try {
    const [w, q, l] = await Promise.all([spotlight.week(), spotlight.quarter(), spotlight.local()]);
    local.value = l;
    if (w.ok) week.value = w;
    else errorText.value = describeError(w.error.kind);
    if (q.ok) entries.value = q.entries;
  } finally {
    loading.value = false;
  }
}

async function downloadDate(date: string): Promise<LocalVideo | null> {
  if (downloading.value) return null;
  downloading.value = date;
  progress.value = 0;
  progressDetail.value = "";
  errorText.value = "";
  try {
    const result = await download({ date, lang: lang.value, quality: quality.value });
    if (!result.ok) {
      errorText.value = describeError(result.error.kind);
      return null;
    }
    local.value = (await api()?.local()) ?? local.value;
    return result;
  } finally {
    downloading.value = null;
  }
}

function cancel(): void {
  void api()?.cancel({ date: downloading.value ?? undefined });
}

async function projectVideo(video: LocalVideo): Promise<void> {
  previewEl.value?.pause();
  previewing.value = false;
  const ok = await project(video);
  // Arquivo apagado da pasta: a tela volta a oferecer o download.
  if (!ok) local.value = (await api()?.local()) ?? local.value;
}

async function togglePreview(): Promise<void> {
  previewing.value = !previewing.value;
  await nextTick();
  if (previewing.value) void previewEl.value?.play();
  else previewEl.value?.pause();
}

function select(entry: QuarterEntry): void {
  selectedDate.value = entry.date;
}

function tileActionLabel(entry: QuarterEntry): string {
  if (localFor(entry)) return tm("project");
  if (entry.membersOnly) return tm("link_members");
  return tm("download");
}

function onTileAction(entry: QuarterEntry): void {
  const video = localFor(entry);
  if (video) void projectVideo(video);
  else if (entry.membersOnly) window.open(LINKS.membership, "_blank", "noopener");
  else void downloadDate(entry.date);
}

/** Projeta o sábado da semana, baixando antes se precisar. */
async function projectWeek(): Promise<void> {
  if (!week.value) await refresh();
  if (!week.value?.listed || week.value.membersOnly) return;
  const video = weekLocal.value ?? (await downloadDate(week.value.date));
  if (video) await projectVideo(video);
}

useBroadcastListener(BROADCAST_TYPE.MODULE_RIBBON_ACTION, (payload: unknown) => {
  const data = payload as { module?: string; action?: string } | null;
  if (data?.module !== ModuleEnum.MISSION_SPOTLIGHT) return;
  if (data.action === "refresh") void refresh();
  else if (data.action === "project") void projectWeek();
  else if (data.action === "open_folder") void api()?.openFolder();
});

let stopProgress: (() => void) | null = null;
onMounted(() => {
  stopProgress =
    api()?.onProgress((p) => {
      if (p.date !== downloading.value) return;
      const mb = (n: number) => (n / 1024 / 1024).toFixed(1).replace(".", ",");
      if (p.total) progress.value = Math.round((p.received / p.total) * 100);
      progressDetail.value = p.total
        ? `${mb(p.received)} / ${mb(p.total)} MB`
        : `${mb(p.received)} MB`;
    }) ?? null;
  void refresh();
});
onUnmounted(() => stopProgress?.());

/*
 * Item "Utilitário" da liturgia: abre já no idioma e qualidade do item e, se
 * marcado, projeta o vídeo do sábado (baixando antes, se ainda não baixou).
 */
useModuleLaunch(ModuleEnum.MISSION_SPOTLIGHT, async ({ config, autoStart }) => {
  const l = launchString(config, "language");
  const q = launchString(config, "quality");
  if (l && (LANGUAGES as string[]).includes(l)) {
    $userdata.set(KEYS.MODULES.MISSION_SPOTLIGHT.LANGUAGE, l);
  }
  if (q === "hd" || q === "light") $userdata.set(KEYS.MODULES.MISSION_SPOTLIGHT.QUALITY, q);
  const shouldPlay = autoStart || launchBoolean(config, "auto_project") === true;
  if (!shouldPlay || !api()) return;
  await refresh();
  await projectWeek();
});
</script>

<style scoped>
.ms-shell {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-5);
  padding: var(--lj-space-6);
  height: 100%;
  min-height: 0;
}

/* Créditos */
.ms-credits {
  display: flex;
  align-items: center;
  gap: var(--lj-space-6);
  padding: var(--lj-space-5) var(--lj-space-6);
  border-radius: calc(var(--lj-ui-radius) * 2);
  background: var(--lj-ui-accent-soft);
  border: var(--lj-ui-border);
}
.ms-credits__photo {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  object-fit: cover;
  flex: none;
  border: 2px solid var(--lj-ui-accent);
}
.ms-credits__photo--icon {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--lj-ui-accent);
  color: #fff;
}
.ms-credits__text {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-1);
  flex: 1;
  min-width: 0;
}
.ms-credits__text strong {
  font-size: 1.1em;
}
.ms-credits__text span {
  color: var(--lj-text-subtle);
}
.ms-credits__links {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--lj-space-3);
}

.ms-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--lj-space-2);
  height: var(--lj-ui-h-md);
  padding: 0 var(--lj-space-6);
  border-radius: 999px;
  border: 1px solid var(--lj-ui-accent);
  background: var(--lj-surface-bg);
  color: var(--lj-ui-accent);
  text-decoration: none;
  white-space: nowrap;
  transition: background-color var(--lj-transition-fast);
}
.ms-pill:hover {
  background: var(--lj-surface-bg-hover);
}
.ms-pill:focus-visible {
  outline: var(--lj-ui-focus);
}
.ms-pill--cta {
  background: var(--lj-ui-accent);
  color: #fff;
}
.ms-pill--cta:hover {
  background: var(--lj-ui-accent-hover);
}

/* Duas colunas que ocupam o resto da altura, sem rolagem */
.ms-cols {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: var(--lj-space-6);
  flex: 1;
  min-height: 0;
}
.ms-card {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-3);
  padding: var(--lj-space-6);
  border: var(--lj-ui-border);
  border-radius: calc(var(--lj-ui-radius) * 2);
  min-height: 0;
}

.ms-thumb {
  position: relative;
  aspect-ratio: 16 / 9;
  max-height: 46vh;
  border-radius: var(--lj-ui-radius);
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.ms-thumb__video {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.ms-thumb__icon {
  color: rgba(255, 255, 255, 0.5);
}
.ms-progress {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-2);
}
.ms-progress__text {
  font-size: 0.9em;
  font-variant-numeric: tabular-nums;
  color: var(--lj-text-subtle);
}
.ms-badge {
  position: absolute;
  left: var(--lj-space-4);
  top: var(--lj-space-4);
  padding: var(--lj-space-1) var(--lj-space-5);
  border-radius: 999px;
  font-size: 0.85em;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
}
.ms-badge--ok {
  background: var(--lj-success);
}
.ms-badge--lock {
  background: var(--lj-ui-accent);
}

.ms-week__meta,
.ms-muted {
  color: var(--lj-text-subtle);
  font-size: 0.9em;
}
.ms-week__title {
  font-size: 1.3em;
  font-weight: 600;
  line-height: 1.25;
}
.ms-week__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lj-space-4);
  align-items: center;
  margin-top: auto;
}

.ms-quarter__head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--lj-space-4);
}
.ms-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--lj-space-2);
  align-content: start;
}
.ms-tile {
  display: flex;
  align-items: center;
  gap: var(--lj-space-3);
  min-width: 0;
  padding: var(--lj-space-2) var(--lj-space-3);
  border: var(--lj-ui-border);
  border-radius: var(--lj-ui-radius);
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: left;
  font-size: 0.9em;
  transition: background-color var(--lj-transition-fast);
}
.ms-tile:hover {
  background: var(--lj-surface-bg-hover);
}
.ms-tile:focus-visible {
  outline: var(--lj-ui-focus);
}
.ms-tile__n {
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85em;
  background: var(--lj-surface-bg-soft);
}
.ms-tile__t {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ms-tile--ok {
  border-color: transparent;
  background: var(--lj-success-soft);
}
.ms-tile--ok .ms-tile__n {
  background: var(--lj-success);
  color: #fff;
}
.ms-tile--lock {
  color: var(--lj-text-subtle);
}
.ms-tile--now .ms-tile__n {
  outline: 2px solid var(--lj-ui-accent);
  outline-offset: 1px;
}
.ms-tile--selected {
  box-shadow: inset 0 0 0 2px var(--lj-ui-accent);
}
.ms-tile__act {
  flex: none;
  margin: calc(-1 * var(--lj-space-1)) 0;
}
.ms-legend {
  display: flex;
  gap: var(--lj-space-6);
  margin-top: auto;
  color: var(--lj-text-subtle);
  font-size: 0.85em;
}
.ms-legend span {
  display: inline-flex;
  align-items: center;
  gap: var(--lj-space-1);
}
</style>
