import { createMarker } from '@webuy/markFiles-shared'
import { patchTemplateWithClickMark } from './patchTemplate'

// 创建 Vue3 专用标记器
export const markFileFunc = createMarker({ 
  patchTemplate: patchTemplateWithClickMark 
})