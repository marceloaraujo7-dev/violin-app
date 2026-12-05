import type { Module } from "@/types/Module";
import type { RibbonPage } from "@/types/Ribbon";
import { ModuleCategoryEnum } from "@/enums/ModuleCategoryEnum";
import { ModuleGroupEnum } from "@/enums/ModuleGroupEnum";
import { ICONS } from "@/config/Icons";
import { ModuleEnum } from "@/enums/ModuleEnum";
import { KEYS } from "@/constants/UserDataKeys";
import { PROJECTION_TYPE, PROJECTION_URL } from "@/constants/Projection";
import { getModulePath } from "@/helpers/ModulePath";

const moduleId = ModuleEnum.MISSION_SPOTLIGHT;
const modulePath = getModulePath(moduleId);
const moduleCtxId = "ctx_" + moduleId;

/**
 * Informativo Mundial das Missões, com os vídeos do Daniel Gonçalves
 * (Daniel Locutor), baixados do site dele com autorização.
 */
export const module: Module = {
  id: moduleId,
  name: "Informativo Mundial",
  title: `${modulePath}.title`,
  description: `${modulePath}.description`,
  icon: ICONS.MODULES.MISSION_SPOTLIGHT,
  color: "#1e6fa8",
  showInMainMenu: true,
  category: ModuleCategoryEnum.WORSHIP,
  group: ModuleGroupEnum.CHURCH,
  order: 4,
  dependencies: [],
  customization: {},
};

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
            optionKey: KEYS.MODULES.MISSION_SPOTLIGHT.LANGUAGE,
            defaultValue: "pt",
            options: ["pt", "es", "en", "fr", "zh"].map((value) => ({
              value,
              label: `${modulePath}.lang.${value}`,
            })),
          },
          {
            id: `${moduleId}_quality`,
            type: "select",
            label: `${modulePath}.quality`,
            optionKey: KEYS.MODULES.MISSION_SPOTLIGHT.QUALITY,
            defaultValue: "hd",
            options: [
              { value: "hd", label: `${modulePath}.quality_hd` },
              { value: "light", label: `${modulePath}.quality_light` },
            ],
          },
        ],
      },
      {
        id: `${moduleCtxId}_download`,
        title: `${modulePath}.ribbon.download`,
        buttons: [
          {
            id: `${moduleId}_auto_download`,
            type: "switch",
            label: `${modulePath}.ribbon.auto_download`,
            optionKey: KEYS.MODULES.MISSION_SPOTLIGHT.AUTO_DOWNLOAD,
            defaultValue: false,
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
