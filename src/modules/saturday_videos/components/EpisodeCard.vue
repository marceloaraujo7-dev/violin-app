<template>
  <!--
    Card de um sábado (ou de um vídeo da pasta), no padrão do Vídeo Online:
    selo de estado no canto de cima, botão redondo de download no de baixo.
    Clicar no card só escolhe; quem baixa, cancela ou remove é o botão.
  -->
  <div
    role="button"
    tabindex="0"
    class="sv-card"
    :class="{
      'sv-card--now': now,
      'sv-card--selected': selected,
      'sv-card--lock': locked,
    }"
    :title="tooltip"
    @click="$emit('select')"
    @dblclick="ready && $emit('project')"
    @keydown.enter.prevent="$emit('select')"
    @keydown.space.prevent="$emit('select')"
  >
    <div class="sv-card__thumb">
      <video
        v-if="thumbUrl"
        class="sv-card__video"
        :src="thumbUrl"
        preload="metadata"
        muted
        tabindex="-1"
      />
      <img
        v-else-if="thumbImage && !imageFailed"
        class="sv-card__video"
        :src="thumbImage"
        alt=""
        loading="lazy"
        referrerpolicy="no-referrer"
        @error="imageFailed = true"
      />
      <LjIcon v-else :icon="locked ? ICONS.ACTIONS.LOCK : icon" :size="22" class="sv-card__icon" />

      <span v-if="downloading" class="sv-card__badge sv-card__badge--progress">
        <span class="sv-card__bar">
          <LjProgress :value="progress" :indeterminate="!progress" :height="4" />
        </span>
        <span class="sv-card__pct">{{ progress ? `${progress}%` : "…" }}</span>
      </span>
      <span v-else-if="ready && sizeLabel" class="sv-card__badge">
        <LjChip variant="success" size="sm" :icon="ICONS.UI.CHECK">{{ sizeLabel }}</LjChip>
      </span>
    </div>
    <div class="sv-card__body">
      <span v-if="date" class="sv-card__date">{{ date }}</span>
      <span class="sv-card__title">{{ title }}</span>
      <span v-if="showDownloadButton" class="sv-card__dl" @click.stop @dblclick.stop>
        <LjButton
          v-if="downloading"
          size="sm"
          variant="danger"
          icon-only
          :icon="ICONS.ACTIONS.CLOSE"
          :title="tm('cancel')"
          :aria-label="tm('cancel')"
          @click.stop="$emit('cancel')"
        />
        <LjButton
          v-else
          size="sm"
          variant="ghost"
          icon-only
          :icon="ICONS.ACTIONS.DOWNLOAD"
          :title="tm('download')"
          :aria-label="tm('download')"
          :disabled="busy"
          @click.stop="$emit('download')"
        />
      </span>
      <span v-if="menuItems.length && !downloading" class="sv-card__dl" @click.stop @dblclick.stop>
        <LjMenu :items="menuItems" align="end">
          <template #trigger>
            <LjButton
              size="sm"
              variant="ghost"
              icon-only
              :icon="ICONS.UI.DOTS_VERTICAL"
              :title="tm('more_actions')"
              :aria-label="tm('more_actions')"
              @click.stop
            />
          </template>
        </LjMenu>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { LjButton, LjChip, LjIcon, LjMenu, LjProgress } from "@/components/ui";
import type { LjMenuItem } from "@/components/ui/types";
import { ICONS } from "@/config/Icons";
import { useModuleI18n } from "@/composables/useModuleI18n";
import { ModuleEnum } from "@/enums/ModuleEnum";
import { formatBytes } from "@/composables/useOnlineVideoDownloads";

const props = withDefaults(
  defineProps<{
    title: string;
    date?: string;
    icon: string;
    /** Caminho `louvorja://local/...` do vídeo baixado: vira a miniatura. */
    thumbUrl?: string;
    /** Miniatura da fonte (YouTube) enquanto o vídeo não foi baixado. */
    thumbImage?: string;
    ready?: boolean;
    sizeBytes?: number | null;
    locked?: boolean;
    downloading?: boolean;
    /** Outro download em andamento: este espera. */
    busy?: boolean;
    progress?: number;
    now?: boolean;
    selected?: boolean;
    /** Pasta própria: não tem baixar nem remover. */
    canDownload?: boolean;
    /** Ações do ⋮ (Mostrar na pasta, Excluir do computador): as mesmas do botão direito. */
    menuItems?: LjMenuItem[];
  }>(),
  { canDownload: true, progress: 0, sizeBytes: null, menuItems: () => [] }
);

defineEmits<{
  select: [];
  project: [];
  download: [];
  cancel: [];
}>();

const { tm } = useModuleI18n(ModuleEnum.SATURDAY_VIDEOS);
const imageFailed = ref(false);

const sizeLabel = computed(() =>
  props.sizeBytes ? formatBytes(props.sizeBytes) : tm("status_ready")
);
// Baixado não tem mais o botão aqui: apagar fica no ⋮, com nome claro.
const showDownloadButton = computed(
  () => props.canDownload && !props.locked && (props.downloading || !props.ready)
);
const tooltip = computed(() => (props.date ? `${props.date} · ${props.title}` : props.title));
</script>

<style scoped>
.sv-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: var(--lj-ui-border);
  border-radius: var(--lj-ui-radius);
  overflow: hidden;
  cursor: pointer;
  background: var(--lj-surface-bg);
  transition: background-color var(--lj-transition-fast);
}
.sv-card:hover {
  background: var(--lj-surface-bg-hover);
}
.sv-card:focus-visible {
  outline: var(--lj-ui-focus);
}
.sv-card--selected {
  box-shadow: inset 0 0 0 2px var(--lj-ui-accent);
}
.sv-card--lock {
  color: var(--lj-text-subtle);
}

/* `flex: none`: dentro da grade, a miniatura e o título não podem encolher —
   senão o card fica só com um pedaço da imagem, sem a data. */
.sv-card__thumb {
  flex: none;
  position: relative;
  aspect-ratio: 16 / 9;
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
}
/* Absoluto: um vídeo em pé (celular) não pode esticar o card além do 16:9. */
.sv-card__video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}
.sv-card__icon {
  color: rgba(255, 255, 255, 0.55);
}
.sv-card__badge {
  position: absolute;
  top: 6px;
  left: 6px;
  max-width: calc(100% - 12px);
  border-radius: 5px;
  background-color: rgb(255 255 255 / 0.91);
  z-index: 1;
}
.sv-card__badge--progress {
  display: inline-flex;
  align-items: center;
  gap: var(--lj-space-3);
  padding: 2px var(--lj-space-3);
}
.sv-card__bar {
  display: inline-flex;
  width: 48px;
}
.sv-card__pct {
  font-size: var(--lj-text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--lj-text-muted);
}
/* Na linha do título, à direita — o mesmo lugar do Meus Vídeos Online. */
.sv-card__dl {
  flex: none;
  display: flex;
  margin-left: auto;
}

.sv-card__body {
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--lj-space-2);
  padding: var(--lj-space-2) var(--lj-space-3);
  font-size: 0.85em;
  min-width: 0;
}
.sv-card__date {
  flex: none;
  color: var(--lj-text-subtle);
  font-variant-numeric: tabular-nums;
}
.sv-card--now .sv-card__date {
  color: var(--lj-ui-accent);
  font-weight: 600;
}
.sv-card__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
