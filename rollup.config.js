import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import { readdirSync } from 'fs';
import { join } from 'path';

const packages = readdirSync(join(__dirname, 'packages'))
  .filter(pkg => !pkg.startsWith('.'));

export default packages.flatMap(pkg => ({
  input: `packages/${pkg}/dist/index.js`,
  output: {
    file: `packages/${pkg}/dist/index.bundle.js`,
    format: 'cjs',
  },
  plugins: [
    nodeResolve({
      browser: false,
      preferBuiltins: true,
      extensions: ['.js', '.ts']
    }),
    commonjs({
      include: /node_modules/,
      // 自动检测命名导出
      transformMixedEsModules: true
    }),
    json() // 添加 JSON 插件
  ],
  external: ['vue-template-compiler']
}));


// export default {
//   input: 'dist/index.js',
//   output: {
//     file: 'dist/index.bundle.js',
//     format: 'cjs'
//   },
//   plugins: [
//     nodeResolve({
//       browser: false,
//       preferBuiltins: true,
//       extensions: ['.js', '.ts']
//     }),
//     // babel({
//     //   babelHelpers: 'bundled',
//     //   // 确保不转换模块语法
//     //   // skipPreflightCheck: true,  // 可选：跳过模块语法检查
//     //   plugins: [
//     //     "@babel/plugin-transform-modules-commonjs",
//     //     '@babel/plugin-transform-dynamic-import'
//     //   ]
//     // }),
//     commonjs({
//       include: /node_modules/,
//       // 自动检测命名导出
//       transformMixedEsModules: true
//     }),
//     json() // 添加 JSON 插件
//   ],
//   external: ['vue-template-compiler']
// }