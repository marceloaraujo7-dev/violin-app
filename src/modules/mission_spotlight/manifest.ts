import type { Module } from "@/types/Module";
import { ModuleCategoryEnum } from "@/enums/ModuleCategoryEnum";
import { ModuleGroupEnum } from "@/enums/ModuleGroupEnum";
import { ICONS } from "@/config/Icons";
import { ModuleEnum } from "@/enums/ModuleEnum";
import { getModulePath } from "@/helpers/ModulePath";

const moduleId = ModuleEnum.MISSION_SPOTLIGHT;
const modulePath = getModulePath(moduleId);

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
