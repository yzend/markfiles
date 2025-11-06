// 使用 recast 的版本（更好的格式保留）
import * as recast from 'recast';
import * as babelParser from '@babel/parser';
import _traverse from '@babel/traverse';
import * as t from '@babel/types';

/* @ts-ignore */
const traverse = _traverse.default || _traverse ;

export function processFileWithRecast(
  code: string,
  spmIdGen?: (elementInfo: any, filePath: string) => string,
  filePath: string = '',
  checkOnly: boolean = false,
  spmIdCollector: string[] = []
): string {
  const checkList: { filePath: string; element: string; start: any; end: any; }[] = [];
  try {
    const ast = recast.parse(code, {
      parser: {
        parse(source: string) {
          return babelParser.parse(source, {
            sourceType: 'module',
            plugins: ['jsx', 'typescript'],
            tokens: true,
            ranges: true,
          });
        }
      }
    });

    // // 使用 babel-parser 直接解析，确保生成兼容的 AST
    // const ast = babelParser.parse(code, {
    //   sourceType: 'module',
    //   plugins: ['jsx', 'typescript'],
    //   tokens: true,
    //   ranges: true,
    // });

    // 添加调试检查
    if (!ast || !ast.program) {
      console.error('Failed to parse AST or find Program node');
      return code;
    }
    // 确保 program 节点有正确的类型
    if (!t.isProgram(ast.program)) {
      console.error('AST program node is not valid');
      return code;
    }

    traverse(ast, {
      JSXElement(path: any) {
        // 添加安全检查
        if (!path || !path.node) return;
        const element = path.node;
        const openingElement = element.openingElement;
        
        // 检查节点是否存在
        if (!openingElement || !openingElement.attributes) return;

        // 检查是否已存在data-spmId
        const hasSpmId = openingElement.attributes.some((attr: any) => 
          t.isJSXAttribute(attr) && 
          t.isJSXIdentifier(attr.name) && 
          attr.name.name === 'data-spmId'
        );
        
        // 检查是否有点击事件
        const hasClickEvent = openingElement.attributes.some((attr: any) => {
          if (t.isJSXAttribute(attr) && t.isJSXIdentifier(attr.name)) {
            const name = attr.name.name;

            if(name === 'onClick' || name === 'onclick') {
              return true;
            } else if (name === 'on' && 
                       t.isJSXExpressionContainer(attr.value) &&
                       t.isObjectExpression(attr.value.expression)) {
              // 处理 on={{ click: handler }} 动态事件
              return attr.value.expression.properties.some((prop: any) => 
                t.isObjectProperty(prop) && 
                t.isIdentifier(prop.key) && 
                prop.key.name === 'click'
              );
            }
            return false;
          }
          return false;
        });
        
        // 如果有点击事件且没有SPM ID，则添加
        if (hasClickEvent && !hasSpmId) {
          if (checkOnly) {
            checkList.push({
              filePath,
              element: getElementName(element),
              start: path.node.start,
              end: path.node.end
            });
          }
          const attrsList = openingElement.attributes.map((attr: any) => {
            return {
              name: t.isJSXIdentifier(attr.name) ? attr.name.name : '',
              value: t.isStringLiteral(attr.value) ? attr.value.value : ''
            };
          });
          const spmId = spmIdGen ? spmIdGen({ name: getElementName(element), attrsList, start: element.start, end: element.end }, filePath) : 'spmId-' + Date.now();
          const spmIdAttr = t.jsxAttribute(
            t.jsxIdentifier('data-spmId'),
            t.stringLiteral(spmId)
          );
          openingElement.attributes.push(spmIdAttr);
        }
        
        // 如果有点击事件且有SPM ID，则收集SPM ID
        if (hasClickEvent && hasSpmId) {
          spmIdCollector.push(openingElement.attributes.find((attr: any) => attr.name.name === 'data-spmId')?.value.value || '');
        }
      }
    });
    if (checkOnly && checkList.length > 0) {
      const noneSpmIdError = new Error('JS/JSX files missing data-spmId');
      (noneSpmIdError as any).details = { type: 'spmId miss', list: checkList };
      throw noneSpmIdError;
      // throw new Error(`js/jsx files missing data-spmId:\n` + checkList.map(item => 
      //   `File: ${item.filePath}, Element: <${item.element}> [${item.start}, ${item.end}]`
      // ).join('\n'));
    }

    // recast 会自动保留大部分原始格式
    return recast.print(ast, {
      reuseWhitespace: true,    // 关键选项：重用原始空白字符
    }).code;
  } catch (error) {
    if(checkOnly && (error as any).details) {
      throw error;
    }
    console.error('Failed to process JSX:', error);
      return code;
  }
}

function getElementName(element: t.JSXElement): string {
  if (t.isJSXIdentifier(element.openingElement.name)) {
    return element.openingElement.name.name as string;
  }
  return 'unknown';
}
