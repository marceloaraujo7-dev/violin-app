import type { Module } from "@/types/Module";
import type { RibbonPage } from "@/types/Ribbon";
import { ModuleCategoryEnum } from "@/enums/ModuleCategoryEnum";
import { ModuleGroupEnum } from "@/enums/ModuleGroupEnum";
import { ICONS } from "@/config/Icons";
import { ModuleEnum } from "@/enums/ModuleEnum";
import { KEYS } from "@/constants/UserDataKeys";
import { PROJECTION_TYPE, PROJECTION_URL } from "@/constants/Projection";
import { getModulePath } from "@/helpers/ModulePath";

const moduleId = ModuleEnum.SATURDAY_VIDEOS;
const modulePath = getModulePath(moduleId);
const moduleCtxId = "ctx_" + moduleId;
const SOURCE = KEYS.MODULES.SATURDAY_VIDEOS.SOURCE;

/**
 * Vídeos do Sábado: os vídeos que entram em momentos fixos do culto —
 * Informativo Mundial (Daniel Gonçalves, com autorização dele), Provai e Vede e
 * Momento Vida e Saúde (portal da DSA), Verdade Seja Dita (YouTube) — e os da
 * própria pasta da igreja.
 */
export const module: Module = {
  id: moduleId,
  name: "Vídeos do Sábado",
  title: `${modulePath}.title`,
  description: `${modulePath}.description`,
  icon: ICONS.MODULES.SATURDAY_VIDEOS,
  color: "#1e6fa8",
  showInMainMenu: true,
  category: ModuleCategoryEnum.WORSHIP,
  group: ModuleGroupEnum.CHURCH,
  order: 4,
  dependencies: [],
  customization: {},
};

/** Botão que só aparece com uma série aberta (a faixa de cima muda com a série). */
const forSource = (value: string) => ({ dependsOnOption: { path: SOURCE, value } });

export const contextualPages: RibbonPage[] = [
  {
    id: moduleCtxId,
    title: `${modulePath}.ribbon.title_ctx`,
    contextual: true,
    activeOnModules: [moduleId],
    defaultModule: null,
    groups: [
      {
        id: `${moduleCtxId}_video`,
        title: `${modulePath}.ribbon.video`,
        buttons: [
          {
            id: `${moduleId}_language`,
            type: "select",
            label: `${modulePath}.language`,
            optionKey: KEYS.MODULES.SATURDAY_VIDEOS.LANGUAGE,
            defaultValue: "pt",
            ...forSource("informativo"),
            options: ["pt", "es", "en", "fr", "zh"].map((value) => ({
              value,
              label: `${modulePath}.lang.${value}`,
            })),
          },
          {
            id: `${moduleId}_quality`,
            type: "select",
            label: `${modulePath}.quality`,
            optionKey: KEYS.MODULES.SATURDAY_VIDEOS.QUALITY,
            defaultValue: "hd",
            ...forSource("informativo"),
            options: [
              { value: "hd", label: `${modulePath}.quality_hd` },
              { value: "light", label: `${modulePath}.quality_light` },
            ],
          },
          {
            id: `${moduleId}_provai_version`,
            type: "select",
            label: `${modulePath}.version`,
            optionKey: KEYS.MODULES.SATURDAY_VIDEOS.PROVAI_VERSION,
            defaultValue: "normal",
            ...forSource("provai"),
            options: [
              { value: "normal", label: `${modulePath}.version_normal` },
              { value: "libras", label: `${modulePath}.version_libras` },
            ],
          },
          {
            id: `${moduleId}_view`,
            type: "select",
            label: `${modulePath}.ribbon.view`,
            optionKey: KEYS.MODULES.SATURDAY_VIDEOS.VIEW,
            defaultValue: "cards",
            options: [
              { value: "cards", label: `${modulePath}.ribbon.view_cards` },
              { value: "list", label: `${modulePath}.ribbon.view_list` },
            ],
          },
        ],
      },
      {
        id: `${moduleCtxId}_download`,
        title: `${modulePath}.ribbon.download`,
        buttons: [
          {
            id: `${moduleId}_auto_informativo`,
            type: "switch",
            label: `${modulePath}.ribbon.auto_download`,
            optionKey: KEYS.MODULES.SATURDAY_VIDEOS.AUTO_DOWNLOAD_INFORMATIVO,
            defaultValue: false,
            ...forSource("informativo"),
          },
          {
            id: `${moduleId}_auto_provai`,
            type: "switch",
            label: `${modulePath}.ribbon.auto_download`,
            optionKey: KEYS.MODULES.SATURDAY_VIDEOS.AUTO_DOWNLOAD_PROVAI,
            defaultValue: false,
            ...forSource("provai"),
          },
          {
            id: `${moduleId}_auto_health`,
            type: "switch",
            label: `${modulePath}.ribbon.auto_download`,
            optionKey: KEYS.MODULES.SATURDAY_VIDEOS.AUTO_DOWNLOAD_HEALTH,
            defaultValue: false,
            ...forSource("health"),
          },
          {
            id: `${moduleId}_auto_verdade`,
            type: "switch",
            label: `${modulePath}.ribbon.auto_download`,
            optionKey: KEYS.MODULES.SATURDAY_VIDEOS.AUTO_DOWNLOAD_VERDADE,
            defaultValue: false,
            ...forSource("verdade"),
          },
          {
            id: `${moduleId}_refresh`,
            icon: ICONS.ACTIONS.REFRESH,
            label: `${modulePath}.refresh`,
            action: `${moduleId}_refresh`,
            color: "#1b4f8a",
          },
        ],
      },
      {
        id: `${moduleCtxId}_actions`,
        title: "ribbon.groups.actions",
        buttons: [
          {
            id: `${moduleId}_project`,
            icon: ICONS.PLAYER.PLAY,
            label: `${modulePath}.project`,
            action: `${moduleId}_project`,
            color: "#27ae60",
          },
          {
            id: `${moduleId}_open_folder`,
            icon: ICONS.UI.FOLDER,
            label: `${modulePath}.ribbon.open_folder`,
            action: `${moduleId}_open_folder`,
            color: "#1b4f8a",
          },
        ],
      },
      {
        id: `${moduleCtxId}_screen`,
        title: "ribbon.groups.projection",
        buttons: [
          {
            /* O vídeo vai ao ar pela janela de arquivos, como na Biblioteca de Mídia. */
            id: `${moduleId}_screen`,
            type: "screen",
            feature: PROJECTION_TYPE.FILE,
            route: PROJECTION_URL.FILE,
            /* O "Projetar" é o do grupo Ações: aqui só se escolhe o monitor. */
            pickOnly: true,
            icon: ICONS.PROJECTION.START,
            label: "ribbon.btn.project",
            color: "#1b4f8a",
          },
        ],
      },
    ],
  },
];
