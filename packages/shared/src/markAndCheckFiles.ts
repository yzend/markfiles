import fs from 'fs'
import path from 'path'

export interface checkListNode {
  element: string;
  filePath: string;
  start?: number;
  end?: number;
}
/**
 * 递归查找目录下所有 .vue 文件
 */
function findFiles(dir: string, suffix: string, files: string[] = []): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      findFiles(fullPath, suffix, files);
    } else if (entry.isFile() && entry.name.endsWith(`.${suffix}`)) {
      files.push(fullPath)
    }
  }
  return files
}

/**
 * 批量处理 src 目录下所有 .vue 文件
 */
// export function markAllVueTemplates(srcDir: string, spmIdGen: () => string, isVue2 = true, checkOnly = false): checkListNode[] {
//   const vueFiles = findFiles(srcDir, 'vue')
//   if (vueFiles.length === 0) {
//     console.log('No .vue files found in', srcDir)
//     return []
//   }
//   const checkList: checkListNode[] = [];
//   for (const file of vueFiles) {
//     const list = markFileFunc(file, spmIdGen, isVue2, checkOnly) || []
//     if(list && list.length > 0) checkList.push(...list);
//   }
//   if(checkOnly) return checkList;
//   console.log(`Processed ${vueFiles.length} .vue file(s) in ${srcDir}`)
//   return []
// }

type IMarkFileFunc = (filePath: string, spmIdGen: () => string, checkOnly: boolean, spmIdCollector: string[]) => checkListNode[] | undefined


export function createMarkAllVueTemplates(markFileFunc: IMarkFileFunc) {
  return function markAllVueTemplates(srcDir: string, spmIdGen: () => string, checkOnly: boolean, spmIdCollector: string[]): checkListNode[] {
  const vueFiles = findFiles(srcDir, 'vue')
  if (vueFiles.length === 0) {
    console.log('No .vue files found in', srcDir)
    return []
  }
  const checkList: checkListNode[] = [];
  for (const file of vueFiles) {
    const list = markFileFunc(file, spmIdGen, checkOnly, spmIdCollector) || []
    if(list && list.length > 0) checkList.push(...list);
  }
  if(checkOnly) return checkList;
  console.log(`Processed ${vueFiles.length} .vue file(s) in ${srcDir}`)
  return []
}
}

// export function markAllJsFiles(
//   srcDir: string = './src',
//   spmIdGen: () => string,
//   isVue2 = true,
//   checkOnly = false
// ): checkListNode[] {
//   const jsFiles = findFiles(srcDir, 'js')
//   if (jsFiles.length === 0) {
//     console.log('No .js files found in', srcDir)
//     return []
//   }
//   const checkList: checkListNode[] = [];
//   for (const file of jsFiles) {
//     const list = markFileFunc(file, spmIdGen, isVue2, checkOnly) || []
//     if(list && list.length > 0) checkList.push(...list);
//   }
//   if(checkOnly) return checkList;
//   console.log(`Processed ${jsFiles.length} .js file(s) in ${srcDir}`)
//   return []
// }

export function createMarkAllJsFiles(markFileFunc: IMarkFileFunc) {
  return function markAllJsFiles(srcDir: string, spmIdGen: () => string, checkOnly: boolean, spmIdCollector: string[]): checkListNode[] {
    const jsFiles = findFiles(srcDir, 'js')
    if (jsFiles.length === 0) {
      console.log('No .js files found in', srcDir)
      return []
    }
    const checkList: checkListNode[] = [];
    for (const file of jsFiles) {
      const list = markFileFunc(file, spmIdGen, checkOnly, spmIdCollector) || []
      if(list && list.length > 0) checkList.push(...list);
    }
    if(checkOnly) return checkList;
    console.log(`Processed ${jsFiles.length} .js file(s) in ${srcDir}`)
    return []
  }
}

// export function markAllJsxFiles(
//   srcDir: string = './src',
//   spmIdGen: () => string,
//   isVue2 = true,
//   checkOnly = false
// ): checkListNode[] {
//   const jsxFiles = findFiles(srcDir, 'jsx')
//   if (jsxFiles.length === 0) {
//     console.log('No .jsx files found in', srcDir)
//     return []
//   }
//   const checkList: checkListNode[] = [];
//   for (const file of jsxFiles) {
//     const list = markFileFunc(file, spmIdGen, isVue2, checkOnly) || [];
//     if(list && list.length > 0) checkList.push(...list);
//   }
//   if(checkOnly) return checkList;
//   console.log(`Processed ${jsxFiles.length} .jsx file(s) in ${srcDir}`)
//   return []
// }

export function createMarkAllJsxFiles(markFileFunc: IMarkFileFunc) {
  return function markAllJsxFiles(srcDir: string, spmIdGen: () => string, checkOnly: boolean, spmIdCollector: string[]): checkListNode[] {
    const jsxFiles = findFiles(srcDir, 'jsx')
    if (jsxFiles.length === 0) {
      console.log('No .jsx files found in', srcDir)
      return []
    }
    const checkList: checkListNode[] = [];
    for (const file of jsxFiles) {
      const list = markFileFunc(file, spmIdGen, checkOnly, spmIdCollector) || [];
      if(list && list.length > 0) checkList.push(...list);
    }
    if(checkOnly) return checkList;
    console.log(`Processed ${jsxFiles.length} .jsx file(s) in ${srcDir}`)
    return []
  }
}

// 示例调用
// markAllVueTemplates()



/**
 * 检查 spmId 是否有重复，如果有则抛出错误
 */
export function checkDuplicateSpmId(spmIdCollector: string[]) {
  const idSet = new Set<string>()
  const duplicates: string[] = []
  
  for (const id of spmIdCollector) {
    if (idSet.has(id)) {
      duplicates.push(id)
    } else {
      idSet.add(id)
    }
  }
  
  if (duplicates.length > 0) {
    throw new Error(`检测到重复的 spmId: ${duplicates.join(', ')}`)
  }
}
