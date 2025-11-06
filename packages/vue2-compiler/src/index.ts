import path from 'path'
import {
  createMarkAllVueTemplates,
  createMarkAllJsxFiles,
  createMarkAllJsFiles,
  checkListNode,
  checkDuplicateSpmId
} from '@webuy/markFiles-shared'
import { markFileFunc } from './markFiles'


export const markAllVueTemplates = createMarkAllVueTemplates(markFileFunc)
export const markAllJsFiles = createMarkAllJsFiles(markFileFunc)
export const markAllJsxFiles = createMarkAllJsxFiles(markFileFunc)


export function checkSpmId(srcDir: string = './src', isVue2 = true): checkListNode[] {
  const spmIdCollector: string[] = []
  const vueList = markAllVueTemplates(srcDir, () => '', true, spmIdCollector);
  const jsList = markAllJsFiles(srcDir, () => '', true, spmIdCollector);
  const jsxList = markAllJsxFiles(srcDir, () => '', true, spmIdCollector);
  
  // 检查是否有重复的 spmId
  checkDuplicateSpmId(spmIdCollector);

  return [ ...vueList, ...jsList, ...jsxList ];
}

/**
 * 批量处理所有文件（vue、js、jsx）
 */
export function markAllFiles(srcDir = path.resolve('src'), spmIdGen: () => string, isVue2 = true, checkOnly = false) {
  const spmIdCollector: string[] = []

  markAllVueTemplates(srcDir, spmIdGen, checkOnly, spmIdCollector);
  markAllJsFiles(srcDir, spmIdGen, checkOnly, spmIdCollector);
  markAllJsxFiles(srcDir, spmIdGen, checkOnly, spmIdCollector);
}