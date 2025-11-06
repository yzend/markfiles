import fs from 'fs'
import { processFileWithRecast } from './transformJSX' // For JSX/TSX

export function createMarker(vueCompiler: {
  patchTemplate: (template: string, spmIdGen: () => string, filePath: string, checkOnly: boolean, spmIdCollector: string[]) => string
}) {
  /**
   * 自动识别并替换 vue 文件的 template 内容
   */
  return function markFileFunc(filePath: string, spmIdGen: () => string, checkOnly: boolean, spmIdCollector: string[]) {
    const code = fs.readFileSync(filePath, 'utf-8')
  
    let ScriptMatch: RegExpMatchArray | null = null;
    let templateMatch: RegExpMatchArray | null = null;
    let newCode = code;
    try {
      if(filePath.endsWith('.vue')) {
        const templateRE = /(<template\b[^>]*>)([\s\S]*<\/template>)/i;
        templateMatch = code.match(templateRE);
        
        if(!templateMatch){
          console.warn('No <template> found in file:', filePath);
          ScriptMatch = extractScript(code);
        } else {
          ScriptMatch = extractScript(code.replace(templateRE, ''));
        }
        if (!ScriptMatch) {
          console.warn('No <script> found in file:', filePath);
        }
      }

      if(filePath.endsWith('.js') || filePath.endsWith('.jsx')) {
        const newScriptContent = processFileWithRecast(code, spmIdGen, filePath, checkOnly, spmIdCollector);
        if (code !== newScriptContent) {
          newCode = safeReplace(newCode, newCode, newScriptContent);
          console.log(`Updated script content in ${filePath}`);
        }
      } else {
        if(templateMatch) {
          const [fullMatch, openTag, contentWithCloseTag] = templateMatch;
          // 处理模板内容
          const newTemplateContent = vueCompiler.patchTemplate(fullMatch, spmIdGen, filePath, checkOnly, spmIdCollector);
          if (fullMatch !== newTemplateContent) newCode = safeReplace(newCode, fullMatch, newTemplateContent);
        }

        if (ScriptMatch) {
          const [fullMatch, openTag, contentWithCloseTag] = ScriptMatch;
          // 处理脚本内容
          const scriptContent = contentWithCloseTag.slice(0,contentWithCloseTag.length - 9); // 去掉闭合标签
          const newScriptContent = processFileWithRecast(scriptContent, spmIdGen, filePath, checkOnly, spmIdCollector);
          if (scriptContent !== newScriptContent) {
            newCode = safeReplace(newCode, scriptContent, newScriptContent);
            console.log(`Updated script content in ${filePath}`);
          }
        }
      }
      
      // 如果有变化，写回文件
      if(newCode && newCode !== code) {
        fs.writeFileSync(filePath, newCode, 'utf-8');
        console.log('File updated:', filePath);
      }
    } catch (error) {
      if(checkOnly && (error as any).details) {
        return (error as any).details.list;
      }
    }
    function extractScript(code: string): null | RegExpMatchArray {
      const match = code.match(/(<script\b[^>]*>)([\s\S]*<\/script>)/i);
      return match ? match: null;
    }
  }
}

/**
 * 安全替换字符串内容，保证 $ 与 $$ 都能正确保留
 * 
 * @param {string} str - 原始字符串
 * @param {string|RegExp} search - 要查找的字符串或正则
 * @param {string} replacement - 要替换的字符串（可包含 $、$$）
 * @returns {string} 替换后的新字符串
 */
function safeReplace(str: string, search: string | RegExp, replacement: string): string {
  // 1️⃣ 对 replacement 中的 $ 做转义：每个 $ → $$$$
  const safeReplacement = replacement.replace(/\$/g, '$$$$');

  // 2️⃣ 正常替换（支持字符串或正则）
  return str.replace(search, safeReplacement);
}