<template>
  <ModuleContainer :manifest="manifest" :style="{ minWidth: '420px' }">
    <div class="ms-shell">
      <!-- Créditos do Daniel: sempre visíveis, combinado com ele. -->
      <section class="ms-credits" data-testid="mission-spotlight-credits">
        <div class="ms-credits__text">
          <strong>{{ tm("credits_title") }}</strong>
          <span>{{ tm("credits_text") }}</span>
          <span class="ms-muted">{{ tm("members_hint") }}</span>
        </div>
        <div class="ms-credits__links">
          <a class="ms-link" :href="LINKS.site" target="_blank" rel="noopener noreferrer">
            <LjIcon :name="ICONS.UI.WEB" :size="16" />
            {{ tm("link_site") }}
          </a>
          <a class="ms-link" :href="LINKS.youtube" target="_blank" rel="noopener noreferrer">
            <LjIcon :name="ICONS.MEDIA.YOUTUBE" :size="16" />
            {{ tm("link_youtube") }}
          </a>
          <a
            class="ms-link ms-link--accent"
            :href="LINKS.membership"
            target="_blank"
            rel="noopener noreferrer"
          >
            <LjIcon :name="ICONS.CATEGORY.HEART" :size="16" />
            {{ tm("link_members") }}
          </a>
        </div>
      </section>

      <LjAlert v-if="!supported" variant="info" :text="tm('web_only')" />

      <template v-else>
        <div class="ms-options">
          <LjField :label="tm('language')">
            <LjSelect v-model="lang" :items="langItems" />
          </LjField>
          <LjField :label="tm('quality')">
            <LjSelect v-model="quality" :items="qualityItems" />
          </LjField>
          <LjButton
            variant="ghost"
            :icon="ICONS.ACTIONS.REFRESH"
            :loading="loading"
            @click="refresh(true)"
          >
            {{ tm("refresh") }}
          </LjButton>
        </div>
        <LjSwitch v-model="autoDownload" :label="tm('auto_download')" />
        <span class="ms-muted ms-hint">{{ tm("auto_download_hint") }}</span>

        <LjAlert v-if="errorText" variant="warning" :text="errorText" />

        <!-- Sábado desta semana -->
        <section v-if="week" class="ms-week" data-testid="mission-spotlight-week">
          <div class="ms-week__head">
            <span class="ms-week__date">{{ tm("this_week", { date: shortDate(week.date) }) }}</span>
            <span v-if="week.number" class="ms-muted">#{{ week.number }}</span>
          </div>
          <div class="ms-week__title">{{ week.title || tm("status_not_listed") }}</div>

          <div class="ms-week__actions">
            <template v-if="weekLocal">
              <LjChip>{{ tm("status_ready") }} · {{ tm(`lang.${weekLocal.lang}`) }}</LjChip>
              <LjButton
                variant="primary"
                :icon="ICONS.PROJECTION.START"
                data-testid="mission-spotlight-project"
                @click="projectVideo(weekLocal)"
              >
                {{ tm("project") }}
              </LjButton>
            </template>
            <a
              v-else-if="week.membersOnly"
              class="ms-link ms-link--accent"
              :href="LINKS.membership"
              target="_blank"
              rel="noopener noreferrer"
            >
              <LjIcon :name="ICONS.ACTIONS.LOCK" :size="16" />
              {{ tm("status_members") }}
            </a>
            <template v-else-if="week.listed">
              <LjButton
                variant="primary"
                :icon="ICONS.ACTIONS.DOWNLOAD"
                :loading="downloading === week.date"
                :disabled="!!downloading"
                data-testid="mission-spotlight-download"
                @click="downloadDate(week.date)"
              >
                {{ downloading === week.date ? tm("downloading") : tm("download") }}
              </LjButton>
              <LjButton v-if="downloading === week.date" variant="ghost" @click="cancel">
                {{ tm("cancel") }}
              </LjButton>
            </template>
          </div>
          <LjProgress
            v-if="downloading === week.date"
            :value="progress"
            :indeterminate="!progress"
          />
        </section>
        <div v-else-if="loading" class="ms-muted">{{ tm("loading") }}</div>

        <!-- Trimestre inteiro -->
        <section v-if="entries.length" class="ms-quarter">
          <div class="ms-quarter__title">{{ tm("quarter") }}</div>
          <ul class="ms-list">
            <li
              v-for="entry in entries"
              :key="entry.date"
              class="ms-row"
              :class="{ 'ms-row--current': entry.date === week?.date }"
            >
              <span class="ms-row__date">{{ shortDate(entry.date) }}</span>
              <span class="ms-row__title">{{ entry.number }} · {{ entry.title }}</span>
              <span class="ms-row__action">
                <LjButton
                  v-if="localFor(entry)"
                  size="sm"
                  variant="subtle"
                  :icon="ICONS.PROJECTION.START"
                  @click="projectVideo(localFor(entry)!)"
                >
                  {{ tm("project") }}
                </LjButton>
                <span v-else-if="entry.membersOnly" class="ms-muted">
                  <LjIcon :name="ICONS.ACTIONS.LOCK" :size="14" />
                  {{ tm("status_members") }}
                </span>
                <LjButton
                  v-else
                  size="sm"
                  variant="ghost"
                  :icon="ICONS.ACTIONS.DOWNLOAD"
                  :loading="downloading === entry.date"
                  :disabled="!!downloading"
                  @click="downloadDate(entry.date)"
                >
                  {{ tm("download") }}
                </LjButton>
              </span>
            </li>
          </ul>
        </section>
      </template>
    </div>
  </ModuleContainer>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { module as manifest } from "../manifest";
import ModuleContainer from "@/components/ModuleContainer.vue";
import {
  LjAlert,
  LjButton,
  LjChip,
  LjField,
  LjIcon,
  LjProgress,
  LjSelect,
  LjSwitch,
} from "@/components/ui";
import { ICONS } from "@/config/Icons";
import { KEYS } from "@/constants/UserDataKeys";
import { ModuleEnum } from "@/enums/ModuleEnum";
import $userdata from "@/helpers/UserData";
import { launchString, launchBoolean } from "@/helpers/ModuleLaunch";
import { useModuleI18n } from "@/composables/useModuleI18n";
import { useModuleLaunch } from "@/composables/useModuleLaunch";
import {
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
const lang = ref<SpotlightLang>(preferredLang());
const quality = ref<SpotlightQuality>(preferredQuality());
const autoDownload = ref(!!$userdata.get(KEYS.MODULES.MISSION_SPOTLIGHT.AUTO_DOWNLOAD, false));

watch(lang, (v) => $userdata.set(KEYS.MODULES.MISSION_SPOTLIGHT.LANGUAGE, v));
watch(quality, (v) => $userdata.set(KEYS.MODULES.MISSION_SPOTLIGHT.QUALITY, v));
watch(autoDownload, (v) => $userdata.set(KEYS.MODULES.MISSION_SPOTLIGHT.AUTO_DOWNLOAD, v));

const langItems = computed(() => LANGUAGES.map((l) => ({ value: l, label: tm(`lang.${l}`) })));
const qualityItems = computed(() => [
  { value: "hd", label: tm("quality_hd") },
  { value: "light", label: tm("quality_light") },
]);

const week = ref<WeekInfo | null>(null);
const entries = ref<QuarterEntry[]>([]);
const local = ref<LocalVideo[]>([]);
const loading = ref(false);
const downloading = ref<string | null>(null);
const progress = ref(0);
const errorText = ref("");

const weekLocal = computed(() =>
  week.value
    ? pickLocal(
        local.value.filter((v) => v.date === week.value!.date),
        lang.value,
        quality.value
      )
    : null
);

function localFor(entry: { date: string }): LocalVideo | null {
  return pickLocal(
    local.value.filter((v) => v.date === entry.date),
    lang.value,
    quality.value
  );
}

function describeError(kind: string): string {
  if (kind === "network") return tm("error_network");
  if (kind === "language_unavailable") return tm("language_unavailable");
  if (kind === "bad_file") return tm("error_bad_file");
  if (kind === "cancelled") return "";
  return tm("error_generic");
}

async function refresh(force = false): Promise<void> {
  const spotlight = api();
  if (!spotlight || (loading.value && !force)) return;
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
  await project(video);
}

let stopProgress: (() => void) | null = null;
onMounted(() => {
  stopProgress =
    api()?.onProgress((p) => {
      if (p.date === downloading.value && p.total) {
        progress.value = Math.round((p.received / p.total) * 100);
      }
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
  if (l && (LANGUAGES as string[]).includes(l)) lang.value = l as SpotlightLang;
  if (q === "hd" || q === "light") quality.value = q;
  const shouldPlay = autoStart || launchBoolean(config, "auto_project") === true;
  if (!shouldPlay || !api()) return;
  await refresh(true);
  if (!week.value?.listed || week.value.membersOnly) return;
  const video = weekLocal.value ?? (await downloadDate(week.value.date));
  if (video) await project(video);
});
</script>

<style scoped>
.ms-shell {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-6);
  padding: var(--lj-space-6);
  height: 100%;
  overflow-y: auto;
}

.ms-credits {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lj-space-5);
  align-items: center;
  justify-content: space-between;
  padding: var(--lj-space-5) var(--lj-space-6);
  border: var(--lj-ui-border);
  border-radius: var(--lj-ui-radius);
  background: var(--lj-surface-bg-soft);
}
.ms-credits__text {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-1);
  min-width: 220px;
  flex: 1;
}
.ms-credits__links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lj-space-3);
}

.ms-link {
  display: inline-flex;
  align-items: center;
  gap: var(--lj-space-2);
  height: var(--lj-ui-h-md);
  padding: 0 var(--lj-space-5);
  border: var(--lj-ui-border);
  border-radius: var(--lj-ui-radius);
  color: inherit;
  text-decoration: none;
  transition: background-color var(--lj-transition-fast);
}
.ms-link:hover {
  background: var(--lj-surface-bg-hover);
}
.ms-link:focus-visible {
  outline: var(--lj-ui-focus);
}
.ms-link--accent {
  border-color: var(--lj-ui-accent);
  color: var(--lj-ui-accent);
}

.ms-muted {
  color: var(--lj-text-subtle);
  font-size: 0.9em;
}
.ms-hint {
  margin-top: calc(-1 * var(--lj-space-4));
}

.ms-options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lj-space-5);
  align-items: flex-end;
}
.ms-options > :deep(*) {
  min-width: 160px;
}

.ms-week {
  display: flex;
  flex-direction: column;
  gap: var(--lj-space-3);
  padding: var(--lj-space-6);
  border: var(--lj-ui-border);
  border-radius: var(--lj-ui-radius);
}
.ms-week__head {
  display: flex;
  gap: var(--lj-space-3);
  align-items: baseline;
}
.ms-week__date {
  font-weight: 600;
}
.ms-week__title {
  font-size: 1.25em;
}
.ms-week__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lj-space-4);
  align-items: center;
}

.ms-quarter__title {
  font-weight: 600;
  margin-bottom: var(--lj-space-3);
}
.ms-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.ms-row {
  display: grid;
  grid-template-columns: 3.5em 1fr auto;
  gap: var(--lj-space-4);
  align-items: center;
  padding: var(--lj-space-2) var(--lj-space-3);
  border-radius: var(--lj-ui-radius);
}
.ms-row--current {
  background: var(--lj-ui-accent-soft);
}
.ms-row__date {
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}
.ms-row__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
