import { baseParse, NodeTypes, type TemplateChildNode, type RootNode, type ElementNode, type AttributeNode, type DirectiveNode } from '@vue/compiler-core'

interface ComputedNode {
  name: string;
  attrsList: { name: string; value: string }[];
  start?: number;
  end?: number;
}
interface InsertPosition {
  offset: number
  already: boolean
  node: ComputedNode
}

// 增强的正则表达式，更精确匹配 data-spmId 属性
const SPM_ID_REGEX = /(?:^|\s)data-spmId\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)(?=\s|\/?>)/i

// 属性匹配正则（兼容各种写法）
const ATTRIBUTE_REGEX = /(\s+[^\s=<>"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s<>"'`=]*))?)/g;
/**
 * 判断属性是否为点击事件（全面兼容版）
 * 支持：
 * - Vue2/Vue3 各种事件写法
 * - 大小写不敏感
 * - 事件修饰符
 * - 动态事件绑定
 */
function isClickEvent(prop: AttributeNode | DirectiveNode): boolean {
  // 统一转为小写处理
  const propName = prop.type === NodeTypes.ATTRIBUTE 
    ? prop.name.toLowerCase()
    : prop.name;

  const argContent = prop.type === NodeTypes.DIRECTIVE && prop.arg?.type === NodeTypes.SIMPLE_EXPRESSION
    ? prop.arg.content.toLowerCase()
    : '';

  // 1. 处理普通属性和指令
  if (prop.type === NodeTypes.ATTRIBUTE) {
    // 处理 @click, v-on:click, onclick 等
    if (propName === 'onclick') return true;
    if (propName === '@click' || propName === 'v-on:click') return true;
    
    // 处理带修饰符的写法 @click.stop
    if (propName.startsWith('@click.') || propName.startsWith('v-on:click.')) {
      return true;
    }
    
    // 处理动态绑定 :onClick
    if (propName === ':onclick' || propName === 'v-bind:onclick') {
      return true;
    }
  }

  // 2. 处理指令
  if (prop.type === NodeTypes.DIRECTIVE) {
    // v-on:click 或 @click
    if (propName === 'on' && argContent === 'click') {
      return true;
    }
    
    // v-on:click.stop 带修饰符
    if (propName === 'on' && argContent.startsWith('click.')) {
      return true;
    }
    
    // v-bind:onClick 或 :onClick
    if (propName === 'bind' && argContent === 'onclick') {
      return true;
    }
    
    // 处理动态事件对象 v-on="{ click: handler }"
    if (propName === 'on' && argContent === '') {
      try {
        const value = (prop as any).exp?.content || '';
        return /click\s*:/.test(value.toLowerCase());
      } catch {
        return false;
      }
    }
  }

  return false;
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
 * 计算属性插入位置
 */
function calculateInsertOffset(node: ElementNode): number {
  const { source, start } = node.loc
  
  //  // 处理自闭合标签 <div ... />
  // const selfCloseIdx = source.indexOf('/>')
  // if (selfCloseIdx !== -1) {
  //   return start.offset + selfCloseIdx
  // }
  // 1. 处理当前元素的自闭合标签（只匹配开始标签内的 />）
  const openTagContent = source.substring(0, source.indexOf('>') + 1);
  const selfCloseIdx = openTagContent.indexOf('/>');
  if (selfCloseIdx !== -1) {
    return start.offset + selfCloseIdx;
  }

  // 1. 尝试在最后一个属性后插入
  const attrsEnd = findLastAttributeEnd(source);
  if (attrsEnd !== -1) {
    return start.offset + attrsEnd;
  }
  
  // 处理常规标签 <div ...>...</div>
  const openTagEndIdx = source.indexOf('>')
  if (openTagEndIdx === -1) return start.offset + source.length
  
  // 确保不会插入到结束标签
  const closeTagStart = node.loc.end.offset - (source.length - source.lastIndexOf('</'))
  const openTagEnd = start.offset + openTagEndIdx
  
  return openTagEnd < closeTagStart ? openTagEnd : node.loc.end.offset
}

/**
 * 检查是否已存在 data-spmId 属性
 */
function hasSpmId(node: ElementNode): boolean {
  // 优先检查AST属性
  const hasInProps = node.props.some(
    (p): p is AttributeNode => 
      p.type === NodeTypes.ATTRIBUTE && 
      p.name.toLowerCase() === 'data-spmid'
  )
  if (hasInProps) return true
  return false;
  // 回退到源码检查
  // return SPM_ID_REGEX.test(node.loc.source)
}

/**
 * 收集所有需要插入 data-spmId 的标签的插入点
 */
function collectInsertPositions(
  node: RootNode | TemplateChildNode,
  positions: InsertPosition[] = []
): InsertPosition[] {
  if (node.type === NodeTypes.ELEMENT) {
    const elementNode = node as ElementNode
    const hasClick = elementNode.props.some(isClickEvent)
    
    if (hasClick && !hasSpmId(elementNode)) {
      positions.push({
        offset: calculateInsertOffset(elementNode),
        already: false,
        node: {
          name: elementNode.tag,
          attrsList: (elementNode.props || []).map(p => ({
            name: p.name ? p.name : '' ,
            value: p.loc.source || ''
          })),
          start: elementNode.loc.start.offset,
          end: elementNode.loc.end.offset
        }
      })
    }
  }

  if ('children' in node && node.children) {
    node.children.forEach((child: any) => 
      collectInsertPositions(child, positions)
    )
  }

  return positions
}

/**
 * 在源码字符串的指定位置插入属性
 */
function insertAtOffsets(source: string, inserts: { offset: number, text: string }[]): string {
  // 按 offset 倒序插入，避免影响后续 offset
  const sortedInserts = [...inserts].sort((a, b) => b.offset - a.offset)
  let result = source
  for (const { offset, text } of sortedInserts) {
    if (offset >= 0 && offset <= result.length) {
      result = result.slice(0, offset) + text + result.slice(offset)
    }
  }
  return result
}

/**
 * 主函数：在模板中添加 data-spmId 属性
 */
export function patchTemplateWithClickMark(
  template: string, 
  spmIdGen: (node: ComputedNode, filePath: string) => string,
  filePath: string = '',
  checkOnly: boolean = false
): string {
  try {
    const ast = baseParse(template, { 
      /* @ts-ignore */
      decodeEntities: true,
      comments: true // 保留注释
    })
    
    const positions = collectInsertPositions(ast)
    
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
    }))
    
    return insertAtOffsets(template, inserts)
  } catch (error) {
    if(checkOnly && (error as any).details) {
      throw error;
    }
    console.error('Failed to process Vue3 template:', error);
    return template;
  }
}