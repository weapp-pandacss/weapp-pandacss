# 依赖升级与可读变量修复（2026-12-17）

本轮以 `181e80d` 为基线，覆盖根工具链、两个发布包、文档站和五个活动示例，继续排除历史 `examples/taro-app-linaria`。逐项选择生态兼容的稳定版本，更新了 134 个 manifest 依赖条目，并刷新 catalog、pnpm、GitHub Actions 和传递依赖。精确解析结果以根锁文件为准。

## 采用版本与兼容边界

| 范围              | 采用版本                                                                      |
| ----------------- | ----------------------------------------------------------------------------- |
| Panda             | dev / types / 两个 preset 2.7.0，保留 2.1.2 精确测试别名                      |
| Taro              | 全组 4.3.3，React 18，Vue 3.5.47                                              |
| NutUI             | React 4.0.0，Vue 4.3.16                                                       |
| Weapp Vite / Wevu | 7.14.0，Vue 3.5.47                                                            |
| mpcore            | test 1.3.0，vitest 2.0.1，weapp-vite 1.2.1                                    |
| Uni-app           | 官方 Vue 3 编译器批次 `3.0.0-5030920261208003`                                |
| 文档站            | Nimbus 0.20.2，Astro 7.5.2，Wrangler 4.175.0                                  |
| 工具链            | pnpm 12.29.0，repoctl 6.6.15，Playwright 1.66.0，Vitest 5.1.2，tsdown 0.23.10 |
| 适配器            | Babel 8.1.8，PostCSS 8.5.35，selector-parser 7.2.1，css-compat 0.1.5          |

开发环境维持 Node 24.22.1，发布包消费者下限仍为 `^22.18.0 || >=24.11.0`。以下保留项已在 `repoctl.config.ts` 记录理由。

- TypeScript 6.0.3。TypeScript 7 在本轮声明生成中失败，Astro/Volar 的兼容范围也未覆盖它。
- Sass 1.109.0。框架仍要求 Sass 1 peer。
- Taro 使用 Babel 7、Vue JSX plugin 1、React 18 与 react-refresh 0.14。Webpack 保留已测试的 5.111 补丁线，5.112 调整了 Taro 仍直接导入的内部模块。
- Uni 的官方批次仍绑定 Vite 5.2.8、Vue/runtime/compiler 3.4.21 和 `@dcloudio/types@3.4.31`，不能单独替换编译器成员。缺失的 CJS estree-walker 声明通过局部 package extension 绑定到 2.0.2。
- pnpm 12.30 仍为 next 标签。NutUI React 的 latest 标签指向预发布，选用正式 4.0.0。

Taro 两份本地补丁已迁移到 4.3.3，继续处理 HTML PostCSS 接入和 workspace 预打包边界。NutUI React 类型的局部 peer extension 同步至 4.0.0。repoctl 受管配置通过官方 upgrade 流程更新，Nimbus 迁移审阅记录见 `apps/docs/UPSTREAM.md`。

## Issue #171 的根因与回归

`weappPanda()` 的 `config:resolved` 无条件覆盖 `hash.cssVar` 为 true。修复后对象配置尊重显式 false，默认值和布尔简写继续启用变量哈希。配置解析不修改调用方对象，类名编码和 WXSS 变量校验继续生效。

Panda 2.1.2 / 2.7.0 的真实安装包测试覆盖两种 class hash 模式、普通和语义 token、主题引用，以及非法变量诊断。Taro React 示例通过 SCSS 设置 NutUI 主题变量，并在点击后注入此前未渲染的 RichText HTML。小程序和 H5 产物均检查可读声明和引用，H5 三引擎检查主题及富文本的计算颜色和刷新复位。默认 preset 中带点的 spacing/sizes token 在该示例中显式过滤，以满足 WXSS 标识符约束。

公开行为修复附带中文 patch changeset，仅涉及 `weapp-pandacss`。runtime 没有公开行为变更，本仓库也没有需要联动发布的 `create-weapp-vite` 包。双语 API、README 和迁移文档同步说明显式关闭变量哈希的方式及限制。

## 安全审阅

使用同日公告重新审计升级前后的安装图，结果从 108 项降至 95 项。

| 严重程度 | 同日升级前 | 升级后 |
| -------- | ---------- | ------ |
| Low      | 11         | 9      |
| Moderate | 43         | 41     |
| High     | 47         | 40     |
| Critical | 7          | 5      |

逐项聚合同一 GHSA 的所有 findings 后比较，没有新增 GHSA，移除了 10 个 GHSA。受影响版本身份的新增项只有 tar 从 7.5.22 更新到仍受影响的 7.5.24。上次 11 月 12 日已审阅基线的 59 项与同日升级前的 108 项采用不同时间的公告集合，不能直接用 59 与 95 判断本次升级引入了漏洞。

遗留风险仍需上游治理。

- repoctl → pacote 的 tar 7.5.24 仍受归档提取类公告影响，其中资源耗尽修复需要 8.0.2。保留兼容 API，避免处理不可信归档。[tar 公告](https://github.com/advisories/GHSA-7c32-79xj-j3jp)
- Taro dev server → sockjs 的 websocket-driver 0.7.5 仍受旧协议解析漏洞影响。当前公告集合要求至少 0.8.3，现有调用链未声明支持该版本。开发服务保持 loopback，不向不可信网络开放。[旧协议解析公告](https://github.com/advisories/GHSA-v36f-rjg3-3v46)
- Uni 官方 Vite 5.2.8 仍包含开发服务器远程执行风险，相关修复至少需要 6.4.6。该版本属于官方编译器组，直接跨主版本覆盖缺少兼容保证。开发服务仅绑定 loopback，不将静态构建通过视为风险已消除。[Vite 公告](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)
- 其余条目包括 Taro 下载/解压工具、旧 HTML minifier、PostCSS 7、Swiper、glob/minimatch、css-what 和 Uni Intlify/Vue 渲染依赖。精确 GHSA、版本及来源边均记录于 `e2e/audit-baseline.json`。

移除失效的 qs/adm-zip/devframe 旧 override，新增兼容的 cross-spawn 修复。审计基线更新到本次实际图中的 95 项及来源边，审计断言逻辑未放宽。`pnpm audit` 仍返回失败，`audit:acceptance` 表示通过已审阅基线，并不表示无漏洞。

## Peer 诊断

定向更新 inspector 的 devframe 至兼容的 1.5.0 后，其与 agentic 1.5.0 的精确 peer 匹配恢复。发布包 peer、依赖一致性和 catalog 检查通过。整个安装图仍有以下诊断，未通过忽略规则隐藏。

- Taro 可选 Vite 路径要求 ^4，图中解析到 8.4.4，两个示例实际使用 Webpack。
- Taro runner/loader/prebundle 精确要求 Webpack 5.91.0，采用已验证的 5.111.1。
- Taro Vue 的未使用 components-react 路径缺少 React peer，示例明确使用 Vue framework。

## 验证记录

| 检查                            | 结果                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------- |
| frozen install、pack:check      | 通过                                                                              |
| validate、repo check --full     | 构建、lint、类型、声明和测试通过                                                  |
| Vitest                          | 38 文件、443 项通过，语句/分支/函数/行覆盖率均 100%                               |
| Node 消费者                     | 22.18.0 / 24.11.0 × Panda 2.1.2 / 2.7.0 四格真实 tarball 安装通过                 |
| Wevu mpcore                     | 3 文件、7 项通过                                                                  |
| Web 三浏览器                    | 42 项通过                                                                         |
| Taro React/Vue、Uni H5 三浏览器 | 27 项通过，含动态 RichText 回归                                                   |
| repo doctor                     | 97 pass、67 warn、0 fail，保留受管模板定制及工具不能证明的 lockfile 状态提示      |
| 文档 stable / preview           | 各 54 页、27 对语言页面，各 139 项三浏览器测试通过，另各 2 项剪贴板用例按引擎跳过 |
| 文档示例 / 部署预演             | 通过，仅执行 Wrangler dry-run                                                     |
| watch、真实 IDE                 | 完成后补充最终状态                                                                |

新增 CI framework E2E job，在 Linux 持续运行 Wevu 逻辑运行时和三个框架的三引擎 H5 回归。原有六组 OS/Node 构建测试和浏览器/文档 E2E 继续保留。

本地原始日志和验收证据保存于 `/Users/icebreaker/.codex/private-validation/weapp-pandacss/issue-171-20261217/`。本轮未主动执行 npm 发布或文档部署。
