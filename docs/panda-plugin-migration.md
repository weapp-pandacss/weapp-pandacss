# 2.0：迁移到 Panda 生成期插件

2.0 改变 class 编码和默认变量命名。runtime 和 CSS 必须一起重新生成；旧页面
产物不能与新 CSS 混用。版本由 major changeset 和发布流程确定。

## 升级步骤

1. 停止运行中的构建/watch，删除项目自己的旧 `styled-system` 目录（包括
   `_helpers.backup.js` / `.mjs` 和 `weapp-panda` 备份/补丁文件）。不要用 rollback
   恢复旧产物再接入新插件。
2. 固定 `@pandacss/dev`、`@pandacss/preset-base`、`@pandacss/preset-panda` 到
   `2.7.0` 作为新安装默认版本。最低版本为 `2.1.2`，后续稳定版本不设上限，三个包保持同一版本。
   在 Panda 配置注册 `weappPanda()`，使用 `.js` 或 `.mjs`；建议 `outExtension: 'mjs'` 和 `forceImportExtension: true`。
3. 把 `panda codegen && weapp-panda codegen` 改为 `panda codegen`。移除
   `execFileSync`、`codegen:done` 适配 hook 和跨平台 rollback。
4. PostCSS 仅注册 `'weapp-pandacss/postcss': {}`，默认执行 import 展开 → 官方 Panda → 小程序适配；
   不再额外安装或注册 importer / 官方 Panda PostCSS 插件。按需单位转换通过同一插件的内置 `units` 配置。H5
   使用 `{ target: 'web' }`。Panda 配置保留 `weappPanda()` 与 `polyfill: false`，全局入口保持 `.css`。把旧 adapter 配置文件里的 CSS
   选项直接移到 PostCSS 插件参数；PostCSS 不再读取该配置或修改 JS 文件。
5. 将 `styled-system/weapp-panda/index.mjs` 的手写 class 转义导入改为
   `weapp-pandacss/runtime` 的 `encodeClassName` / `encodeClassList`。仅对原始
   手写 class 编码一次；不要包装 Panda 输出或 `cx()`。
6. 重新执行 codegen 和完整构建，清理平台旧缓存；确认 runtime、CSS 和手写
   class 同时使用新编码。并行平台配置独立生成目录与 bundler alias。

Taro 默认小程序输出位于 `dist/weapp`，开发者工具使用更新后的
`project.config.json`。生成目录按平台命名：Taro 默认 `styled-system/weapp`，Uni-app 默认
`styled-system/mp-weixin`，H5 均使用 `styled-system/h5`。平台缓存仅保存当前
目标目录，避免恢复缓存时覆盖另一目标。

## 零选项 PostCSS minor 更新

现有 `weapp-pandacss/postcss` 入口默认启用 `imports`、`panda`、`adapter` 三个阶段，无需新入口。
前两项可透传上游配置对象；`{ imports: false, panda: false }` 保留纯适配能力，
`{ adapter: false }` 只跳过适配，仍导入、生成并执行显式配置的 units，`disabled: true` 跳过整个流水线。已有适配参数仍位于顶层。

Panda 优先使用显式 `panda.cwd/configPath`，其次从实际 CSS 源文件上方发现最近配置，再从进程 cwd 查找；
配置所在目录成为项目根。显式配置错误直接报告。自定义/虚拟 loader 传真实 `from` 并转发依赖与 sourcemap。
无真实文件的字符串仍支持纯 CSS 适配，Panda 跳过生成；相对 import 需要真实文件路径或 `imports.root`。

Sass/Less/Stylus 由框架预编译；默认 importer 不编译原始预处理文件，直接导入时明确报错。
保持全局 Panda 入口为 `.css`，不要用 `.scss` 文件名代替官方 Panda 的 CSS 入口。
单位换算通过内置 `units` 按需配置，默认 `false`，不隐含设计比例。完整参数见[双语 PostCSS 参考](https://panda.weapp.dev/zh/api/postcss-plugin/)。

## 命名契约

`a.b` → `a_wp_2e_b`，原始 `a_wp_2e_b` → `a_wp_5f_wp_2e_b`；因此这两种
输入不会碰撞。Unicode 使用完整码点，class 列表逐项编码。函数不幂等，生成
产物用标记识别重复处理。CSS 的 `/*! weapp-pandacss:portable-v1 */` 标记也跨
parse/serialize 保留；不要把已经编码的 CSS 混入未编码的源码再整体转换。

Panda 原生 `hash.cssVar` 默认启用，显式对象配置 `cssVar: false` 可保留可读变量名。`hash.className` 保留用户设置。字符串
prefix 的普通 class 前缀保留，变量前缀规范化；对象 prefix 的两项独立处理。
数字/连字符开头或包含保留标记的配置 class prefix、recipe className 先规范化，
再参加最终编码，以避开 Panda 的数字 CSS 转义歧义。
小程序手写变量采用 ASCII 名称，adapter 遇到不支持的名称会报错。
`token()`、`token.var()`、负值和语义 token 继续通过 Panda 原生实现统一生成。

## 兼容矩阵与范围

| 流程                                                    | 支持情况                                                  |
| ------------------------------------------------------- | --------------------------------------------------------- |
| Panda >=2.1.2 稳定版本的 codegen / PostCSS 自动生成     | 支持，同步转换 artifacts，由 Panda 写入；AST 结构校验保留 |
| runtime `.js` / `.mjs`                                  | 支持；TS-only 或未知结构报错                              |
| `css` / `cva` / `sva` / named、slot recipes / compounds | runtime 与 selector 统一编码                              |
| patterns / styled / `cx`                                | 支持；`cx` 保持拼接语义                                   |
| H5 与小程序共享命名                                     | 支持，PostCSS 使用不同 target                             |
| 同时写同一个 outdir                                     | 不支持，使用独立目录                                      |
| 原始 class 源码内联优化                                 | 暂不支持，必须经过生成 runtime                            |
| 低于 Panda 2.1.2、预发布或无效版本                      | 版本门禁拒绝                                              |
| 包入口 ESM / CJS                                        | 支持，包括 `/panda`、`/runtime`、`/postcss`               |

`weappPanda()` 生成 hook 仍使用受控 AST 改写生成内容。真实离线消费者测试覆盖 Panda 2.1.2 / 2.7.0；后续稳定版本通过版本门禁后，生成产物仍须通过 AST 结构校验，不兼容结构会报错。它不执行
适配子进程、不自行重复加载 Panda 配置、不自行覆盖 helper、不创建 backup。组合 PostCSS 阶段交给官方 Panda 读取配置并生成 CSS。

## 删除的 v1 接口

v2 是 breaking change，直接删除旧实现，不提供 deprecated 兼容入口。

| v1 接口                                                                     | v2 迁移方式                                                      |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `createContext`、`inject`、`patch` 和 runtime 文件操作 API                  | 在 Panda 配置注册 `weappPanda()`，由 Panda 写入 artifacts        |
| 适配器的 `defineConfig`、`getUserConfig`、`getPandacssConfig`、`initConfig` | 使用 `@pandacss/dev` 的 `defineConfig`；CSS 选项直接传给 PostCSS |
| `UserConfig`、`ICreateContextOptions`、`PandacssConfigFileOptions`          | 使用 Panda 配置类型及 `IPostcssPluginOptions`                    |
| `weapp-panda` / `weapp-pandacss` CLI、`codegen/init/rollback`               | 只运行 `panda codegen`，删除旧脚本和备份                         |
| `escapePredicate`、PostCSS `naming` 和旧编码                                | 统一使用新编码，重新生成 runtime 与 CSS                          |
| 内部文件的 wildcard 子路径导入                                              | 使用根入口或 `/panda`、`/postcss`、`/runtime`                    |

根入口导出 `weappPanda`、`postcssPlugin`、`encodeClassName`、`encodeClassList`
及 `IPostcssPluginOptions`、`PostcssImportOptions`、`PandaPostcssOptions` 类型。旧 runtime、CSS 和配置不能与 v2 产物混用。

Uni-app 示例保留 Tailwind 对比功能。`tailwind.css` 由 weapp-tailwindcss 处理，
其依赖链使用 `@weapp-tailwindcss/escape`。Panda 与手写 CSS 走 portable adapter；
两个入口分开，各自使用匹配的 runtime/selector 编码。
Tailwind generator 的 `cssEntries` 显式指向 `tailwind.css`，不再重复注册官方
Tailwind PostCSS generator。`panda.css` 通过 Vite 虚拟入口把真实 `pandaEntry` 作为 PostCSS `from`，由默认三合一执行 import 展开、官方 Panda 与适配；
微信在虚拟入口内提前执行 Panda adapter 完成 ordered 编译，防止 Tailwind loader 移除或重写 layer；
虚拟入口显式 `units: false`，后续框架使用 `{ imports: false, panda: false, units: ... }` 适配并统一转换，识别 portable 标记而不重复编码。H5 虚拟入口设置 `adapter: false`，只做 import 展开与 Panda 生成，
保留原生 layer 和 selector，在后续框架 PostCSS 才执行 Web adapter；过早的 portable 标记会让
Tailwind 展平 H5 layer。单位转换只在最终框架阶段执行一次；Tailwind 入口使用同一入口的 `{ imports: false, panda: false, adapter: false, units: ... }` 仅转换单位，保留自己的 class 命名。导入与生成依赖加入 Vite watch。

默认 ordered 内核现由 `@weapp-tailwindcss/css-compat@0.1.4` 承担，并记录 minor 发布意图，
不改变公开配置、命名或原 csstools legacy 路径。源码仍可使用普通 `@import`，
但进入 ordered 前必须完整展开导入图；所有残留 import（包括普通、带 layer、远程）都会失败。
不能删掉 import 来绕过检查。三个 `WP_LAYER_*` 文本前缀继续兼容，结构化诊断使用 `LAYER_*`，
新增 descriptor/wrapper 警告在严格模式可阻止构建。详见[双语 CSS 兼容指南](https://panda.weapp.dev/zh/guides/css-compatibility/)。

五个活跃示例统一使用生成期插件，H5 与小程序使用相同的 runtime 编码。
