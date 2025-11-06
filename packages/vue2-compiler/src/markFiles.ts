import { createMarker } from '@webuy/markFiles-shared'
import { patchVue2TemplateWithClickMark } from './patchTemplateForVue2'

// 创建 Vue3 专用标记器
export const markFileFunc = createMarker({ 
  patchTemplate: patchVue2TemplateWithClickMark 
})