import * as vueTemplateCompiler from 'vue-template-compiler'
interface Vue2ASTNode {
  type: number;
  tag?: string;
  attrsList?: { name: string; value: string }[];
  children?: Vue2ASTNode[];
  start?: number;
  end?: number;
  // 添加条件渲染相关属性
  if?: string;  // v-if 表达式
  elseif?: string;  // v-else-if 表达式
  else?: boolean;   // v-else 标记
  ifConditions?: {  // 条件块数组
    exp?: string;   // 表达式
    block: Vue2ASTNode;  // 条件块节点
  }[];
}
interface ComputedNode {
  name: string;
  attrsList: { name: string; value: string }[];
  start?: number;
  end?: number;
}
interface InsertPosition {
  offset: number;
  already: boolean;
  node: ComputedNode;
}

interface TemplateInsert {
  offset: number;
  text: string;
}

// 预编译正则表达式
const SPM_ID_REGEX = /(?:^|\s)data-spmId\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)(?=\s|\/?>)/i;

// 属性匹配正则（兼容各种写法）
const ATTRIBUTE_REGEX = /(\s+[^\s=<>"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s<>"'`=]*))?)/g;
/**
 * 判断属性是否为点击事件
 */
function isClickEvent(attr: { name: string; value: string }): boolean {
  const name = attr.name.toLowerCase();

  // 检查动态事件绑定 v-on="{ click: handler }"
  if (attr.name === 'v-on' || attr.name === '@') {
    try {
      const value = attr.value.replace(/^\{|\}$/g, '');
      const handlers = value.split(',');
      return handlers.some(h => h.trim().startsWith('click:'));
    } catch {
      return false;
    }
  } else {
    return (
      name === 'v-on:click' ||
      name === '@click' ||
      name === 'onclick' ||
      (name.startsWith('v-on:click')) ||
      (name.startsWith('@click'))
    );
  }
}

/**
 * 检查是否已存在 data-spmId 属性
 */
function hasSpmId(node: Vue2ASTNode, tagSource: string): boolean {
  // 优先检查AST属性
  if (node.attrsList?.some(attr => attr.name === 'data-spmId')) {
    return true;
  }
  return false;
  // 回退到源码检查
  // return SPM_ID_REGEX.test(tagSource);
}

/**
 * 查找最后一个属性结束的位置（安全版本）
 */
function findLastAttributeEnd(tagSource: string): number {
  try {
    const regex = new RegExp(ATTRIBUTE_REGEX.source, 'g');
    let lastAttrEnd = -1;
    let match;
    
    while ((match = regex.exec(tagSource))) {
       // 确保不匹配到子元素内容
      if (match.index > tagSource.indexOf('>')) break;
      lastAttrEnd = match.index + match[0].length;
      // 避免无限循环
      if (match.index === regex.lastIndex) {
        regex.lastIndex++;
      }
    }
    
    return lastAttrEnd;
  } catch {
    return -1;
  }
}

/**
 * 计算最佳属性插入位置
 */
function calculateInsertOffset(node: Vue2ASTNode, tagSource: string): number {
  if (isEmpty(node.start)) return 0;
  const start = node.start || 0;

   // 1. 处理当前元素的自闭合标签（只匹配开始标签内的 />）
  const openTagContent = tagSource.substring(0, tagSource.indexOf('>') + 1);
  const selfCloseIdx = openTagContent.indexOf('/>');
  if (selfCloseIdx !== -1) {
    return start + selfCloseIdx;
  }

  // 1. 尝试在最后一个属性后插入
  const attrsEnd = findLastAttributeEnd(tagSource);
  if (attrsEnd !== -1) {
    return start + attrsEnd;
  }
  
  // 处理常规标签 <div ...>...</div>
  const openTagEndIdx = tagSource.indexOf('>');
  if (openTagEndIdx === -1) return start + tagSource.length;

  // 确保不会插入到结束标签
  const closeTagStartIdx = tagSource.lastIndexOf('</');
  const openTagEnd = start + openTagEndIdx;
  
  // 如果没有结束标签或开始标签的>在结束标签前
  if (closeTagStartIdx === -1 || openTagEndIdx < closeTagStartIdx) {
    return openTagEnd;
  }

  return start + tagSource.length;
}

function isEmpty(val: any): boolean {
  return val === null || val === undefined || val === '';
}

/**
 * 收集需要插入 data-spmId 的位置
 */
function collectInsertPositions(
  node: Vue2ASTNode | undefined,
  template: string,
  positions: InsertPosition[] = [],
  spmIdCollector: string[] = []
): InsertPosition[] {
  if (!node || node.type !== 1 || isEmpty(node.start) || isEmpty(node.end)) return positions;

  const tagSource = template.slice(node.start, node.end);
  const hasClick = node.attrsList?.some(isClickEvent) ?? false;
  if (hasClick && !hasSpmId(node, tagSource)) {
    const insertPos = calculateInsertOffset(node, tagSource);
    if (insertPos > (node.start || 0) && insertPos < (node.end || 0)) {
      positions.push({
        offset: insertPos,
        already: false,
        node: {
          name: node.tag || '',
          attrsList: (node.attrsList || []).map(p => {
            return {
              name: p.name || '',
              value: p.value || ''
            };
          }),
          start: node.start,
          end: node.end,
        }
      });
    }
  }
  if (hasClick && hasSpmId(node, tagSource)) {
    spmIdCollector.push(node.attrsList?.find(attr => attr.name === 'data-spmId')?.value || '');
  }

  // 递归处理子节点
  if(node.children && node.children.length > 0) {
    node.children.forEach(child => 
      collectInsertPositions(child, template, positions, spmIdCollector)
    );
  }

  // 递归处理条件渲染
  if(node.ifConditions && node.ifConditions.length > 0) {
    node.ifConditions.forEach(condition => {
      if(condition.block && condition.block !== node) {// 避免自我引用
        collectInsertPositions(condition.block, template, positions, spmIdCollector);
      }
    });
  }

  return positions;
}

/**
 * 在指定位置插入属性
 */
function insertAtOffsets(source: string, inserts: TemplateInsert[]): string {
  // 按offset倒序插入以避免位置偏移
  const sortedInserts = [...inserts].sort((a, b) => b.offset - a.offset);
  let result = source;
  
  for (const { offset, text } of sortedInserts) {
    if (offset >= 0 && offset <= result.length) {
      result = result.slice(0, offset) + text + result.slice(offset);
    }
  }
  
  return result;
}

/**
 * 主函数：在Vue2模板中添加data-spmId属性
 */
export function patchVue2TemplateWithClickMark(
  template: string, 
  spmIdGen: (node: ComputedNode, filePath: string) => string,
  filePath: string = '',
  checkOnly: boolean = false,
  spmIdCollector: string[] = []
): string {
  try {
    const { ast } = vueTemplateCompiler.compile(template, { 
      outputSourceRange: true,
      preserveWhitespace: true
    });
    
    if (!ast) return template;
    const positions = collectInsertPositions(ast, template, [], spmIdCollector);

    if (checkOnly && positions.length > 0) {
      const noneSpmIdError = new Error('vue template missing data-spmId');
      (noneSpmIdError as any).details = { type: 'spmId miss', list: positions.map(item => {
        return {
          filePath,
          element: item.node.name,
          start: item.node.start,
          end: item.node.end
        };
      }) };
      throw noneSpmIdError;
    }
    const inserts = positions.map(pos => ({
      offset: pos.offset,
      text: ` data-spmId="${spmIdGen(pos.node, filePath)}"`
    }));

    return insertAtOffsets(template, inserts);
  } catch (error) {
    if(checkOnly && (error as any).details) {
      throw error;
    }
    console.error('Failed to process Vue2 template:', error);
    return template;
  }
}