# GUI 按需加载与窗口尺寸顺序优化：设计与改动说明

> **读者**：PR 负责人与代码审阅者（本文与设计说明统一使用中文；仓库两个子系统 reference 按其既有英文风格同步）。
>
> **本地分支**：`feat/gui-modular-loading`，直接基于当前上游 `origin/main`（`5c26642f286052b9db1a5e7f7fc9bd8ed8b00006`）新建实现，历史干净（只有 1 个实现提交加 1 个文档提交），**当前只保存在本地，尚未推送到远端 fork**。
>
> **范围隔离**：本地预览分支 `feat/console-v2-preview` 与提案排期类文档仅保留在本地，不在本分支历史中。本文只描述这次保留的四块高价值改动及为预算腾空间做的一处函数抽离，不涉及任何其他未采纳的试验改动。

## 1. 为什么只保留这四块

把基线固定在最新上游 `origin/main`（`5c26642f`）逐项核查后发现：上游近几个月主要在做业务功能与把代码从 `app.js` 抽离，并没有做加载机制层面的按需加载改造，且两个主要问题比旧基线更严重：

1. **核心词典更大了**：`i18n.js` 单文件原始字节已达 **4,242,505 B（约 4.24 MB）**，包含 `zh`、`zh-TW`、`ja`、`de`、`ko` 五种非英语，英文启动也整份下载。
2. **启动脚本更多、预算余量更薄**：`index.html` 直接引用 **46 个脚本**，原始字节合计 **11,186,253 B**（不含服务端动态写的 `boot.js` 内容）；7 个内置插件的 `client.js` 启动时全部同步加载，合计约 **2.15 MB**，其中 Sessions 的 `client.js` 已达约 **127 KB**。而核心预算余量只剩几十字节：`app.js` 代码字节 **1,003,594 / 1,003,631（余量 37 B）**，核心脚本合计 **1,198,196 / 1,198,221（余量 25 B）**。同时预算测试仍然只扫 index 的 `<script src>`，看不到 `import()` 外移的代码量。
3. **窗口高度 fit 仍是客户端串行队列**：上游 `fitSend` 依然是 `busy/next` 串行等待，Go 端 `/api/window/fit` 没有序号保护。

因此这次**只保留**收益最明确、最容易独立审阅的四块：**i18n 按语言拆分、`magpie.lazyPage` 懒页面机制并迁移 Sessions、窗口 fit 单调序号、预算 ESM 依赖图**。其他早期试验过但增量收益低或容易与上游演进冲突的改动（图标内联、样式分层、旧叶子模块批量改写、DOM 原语库）均未带入本分支。

## 2. 总体架构与实测收益

### 2.1 首屏与首次进入运行时顺序

```text
GET /
  └─ api.go revalidated
       ├─ 从缓存的版本化 index.html 出发（所有 script/link 带内容哈希 ?v=，boot.js 带 Version）
       ├─ 按 ?locale → settings.Lang → Accept-Language 解析初始语言 L（支持 zh/zh-TW/ja/de/ko/en）
       └─ L != en 时：给 core.js 标签加 data-i18n-dict="L"，紧随其后插入 1 个
                     <script src="js/i18n/<L>.js?v=<hash>">；按最终 HTML 字节重算 ETag
                     L == en 时：不注入任何核心语言字典 script

浏览器按 HTML 顺序同步执行 classic script
  ├─ js/i18n/core.js
  │    ├─ 定义空 I18N、__magpieI18n(lang, table)、i18nLoaded
  │    ├─ 定义 ensureLocale(locale) 的字面量 import() 加载器（5 种非英语）与 t()（同步）
  │    └─ 解析期兜底：仅当 data-i18n-dict 未覆盖本次目标语言且尚未加载时才 document.write
  ├─ （非英文时紧随其后的当前语言字典 script，同步合并进 I18N[lang]）
  ├─ kernel.js（含 magpie.lazyPage；插件 magpie.strings 保持五语合入 I18N 的兼容行为）
  ├─ 各插件 i18n.js、plugins/sessions/lazy.js（只注册占位元数据，不 import 页面实现）及其他同步插件脚本
  ├─ app.js（classic，setLocale 时目标词典已就绪 → t() 同步取译文）
  └─ start.js（magpie.start() 不挂载未就绪懒占位页；随后恢复 deep link 或默认视图）

首次进入 Sessions（show("sessions")）或 Usage 点击会话（magpie.call("sessions","reveal",...)）
  └─ kernel 懒分支：ensureLazy 设置 aria-busy 与 loading 节点 → import("/plugins/sessions/client.js")
       └─ 模块执行 magpie.plugin("sessions", ...) → ctx.slots.add 原地升级同一个 <main> 占位节点
            → mount（保留上游最新含 scroll 监听器的实现）→ 执行原触发 hook → Promise settle 后 back() 恢复滚动
```

### 2.2 实测指标对比

| 指标 | 基线 `5c26642f` | 本次分支 | 变化 |
| --- | ---: | ---: | --- |
| index `<script>` 标签数 | 46 | 46 | 数量不变（两处换成轻入口：`core.js` 与 `lazy.js`） |
| index 直接声明 JS 原始字节合计（不含 `boot.js` 内容） | 11,186,253 B | **6,852,610 B** | **-4,333,643 B（约 -38.7%）** |
| 英文首屏核心语言字典请求 | 下载约 4.24 MB `i18n.js` | **0 个核心词典请求**（只加载 37 KB 的 `core.js`） | 省约 4.2 MB 原始脚本下载 |
| `zh` 首屏核心词典原始字节 | 含在 4.24 MB `i18n.js` 内 | `zh.js` **769,408 B** | zh 首屏声明 JS 合计约 7,622,018 B，比基线少约 **3.56 MB** |
| `app.js` 代码字节 / 预算 | 1,003,594 / 1,003,631（余 37 B） | **1,000,015 / 1,003,631（余 3,616 B）** | **预算值未动**，余量增大 |
| 核心静态闭包代码字节 / 预算 | 1,198,196 / 1,198,221（余 25 B） | **1,197,160 / 1,198,221（余 1,061 B）** | **预算值未动**，核心反而净减 1,036 B |

### 2.3 预算上限一览（原有上限保持不变）

原有 `appScriptBudget = 1_003_631` 与 `coreScriptBudget = 1_198_221` 完全采用上游最新值，**没有改动或提高**。新增上限按当前实测分量向上留出几 KB 固定余量设定：

| 预算项 | 实测字节 | 新设预算上限 | 口径 |
| --- | ---: | ---: | --- |
| 核心静态 ESM 闭包 | 1,197,160 | 沿用 `coreScriptBudget` 1,198,221 | index 核心脚本 + 所有静态 `import` 闭包代码字节 |
| 懒核心 ESM 闭包 | 960,746（202 个文件） | `lazyCoreTotalBudget` **965,000** | 字面量动态 `import()` 可达的核心模块及静态子依赖代码字节（基线自身为 956,984 B / 201 个文件） |
| 懒插件实现代码 | 114,170（1 个文件） | `pluginLazyTotalBudget` **122,000** | 未直接入 index、经插件脚本字面量动态 `import()` 拉入的 `plugins/**` 代码字节 |
| 最大单语核心词典 | 951,042（`ja.js`） | `localeDictBudget` **960,000** | 五种非英语单文件各自的代码字节上限（其余四语更小） |
| `js/i18n/core.js` | 32,709 | `i18nCoreBudget` **34,000** | 词典核心运行逻辑与 `NOTICES` 等代码字节（与核心脚本预算分开单列） |
| index 声明 CSS 原始字节 | 1,108,666（9 条 link） | `coreCSSBudget` **1,115,000** | 所有 index stylesheet 原始字节总和 |

复现命令（仓库根目录执行）：

```sh
go test ./internal/gui -run 'TestCoreBudgetReport|TestCoreScriptBudget' -count=1 -v
```

`-v` 会同时打印 `TestCoreBudgetReport` 的 JSON 报告和一行 `budget measured: ...` 分量汇总。

## 3. 四块改动的详细设计与契约

### 3.1 ESM 依赖图与预算守卫

- 文件：[`core_budget_test.go`](../internal/gui/core_budget_test.go)（保持上游常量与 `codeBytes` 原实现，仅把 `TestCoreScriptBudget` 委托给 `checkCoreScriptBudget`）与新增 [`core_budget_graph_test.go`](../internal/gui/core_budget_graph_test.go)。
- 词法扫描 `moduleSpecs`：逐字节扫描跳过 `//`、`/* */` 注释、单/双引号字符串、反引号模板与正则字面量，只在真实源码标识符位置匹配字面量 `.js` 的 `import(...)` 和 `import/export ... from`。避免注释或字符串示例里的 `"import('./x.js')"` 形成假边。
- 闭包遍历 `esmModuleGraph`：用两档状态（懒可达 1、静态可达 2）做 BFS；若懒模块后来被静态 import 引用，升级为静态并重新走其子依赖，保证静态与懒集合不重叠。
- 静态闭包（排除 `plugins/` 与 `js/i18n/` 分类）受上游原 `coreScriptBudget` 约束；`app.js` 单独受原 `appScriptBudget` 约束；服务端生成的缺失文件 `boot.js` 在字节累加时安全跳过（不会导致整组统计返回 0）。
- 测试：
  - `TestCoreBudgetGraphFindsESMOnlyModule`：纯内存文件表证明未被 index 引用的动态模块 `lazy/unindexed.js` 及其静态子模块会进入懒闭包、字节合计参与超上限判定，且注释/字符串中的假 import 不误计。
  - `TestCoreBudgetReport`：打印可复现 JSON 报告。

### 3.2 五语核心词典按语言加载

- 生成方式：用 Babel AST 精确读取上游最新 `i18n.js` 的 `I18N` 对象各属性源码区间，保留原有缩进与注释行格式，包成 `window.__magpieI18n("<lang>", { ... });` 五份文件（`zh.js`、`zh-TW.js`、`ja.js`、`de.js`、`ko.js`）。这样内嵌注释或字符串里的花括号不会干扰切块位置。
- `core.js`：以上游最新 `i18n.js` 中 `I18N` 声明之后的尾部（`NOTICES` 与全部格式化/翻译辅助函数，含最新 `ko` 的 `LANG_TAGS` 等映射）为底，用 AST 定位 `setLocale` 函数区间替换为懒加载兼容实现，文件末尾追加解析期同步兜底。
- `ensureLocale(target)`：
  - `en` 或 `i18nLoaded[target]` 为真立即返回 `Promise.resolve(true)`；
  - 否则用对应字面量 `import("/js/i18n/<target>.js")` 加载器，`i18nPending` 对同一语言并发去重；失败时删除 pending 缓存并 resolve `false` 供后续重试。
- `setLocale(pref)`（同步签名不变）：
  - 字典已加载：同步 `applyLocaleNow`（设置 `locale`、`document.documentElement.lang`，调 `translateStatic()`）并返回是否变化；`t()` 始终同步读 `I18N[locale]?.[key] ?? key`，缺译回落英文。
  - 字典未加载（外部直接调用路径）：当前 `locale` 保持不变（不会切到空表）；加载完成后检查 `localeSeq` 序号防旧请求覆盖新选择，应用语言并刷新当前可见插件 `relang`、`renderSettings` 与 `renderAgents`。
- `app.js` 菜单预加载：`renderLangPick` 选择回调在 `savePrefs` 前先执行 `ensureLocale(localeFor(v)).then(...)`，这样正常用户切换走“字典已就绪后的同步切换”路径。
- `api.go` `revalidated` / `localizedIndex` / `initialPageLocale`：
  - `staticSum` 缓存的 `"/"` 键仍是未按语言改写的版本化 HTML，不会把某语言 HTML 错缓存给其他语言；
  - `revalidated` 在 `/` 分支先取 `localizedIndex(page, initialPageLocale(r))`，再对最终字节算 sha256 ETag（与 HTML 的 304 协商缓存兼容）；`versionedPage` 给 `core.js` 加内容哈希、给 `boot.js` 加上游原有的 `?v=Version`，`localizedIndex` 保持上游 `boot.js` 版本命名规则不变；
  - 非英语注入的字典 `<script>` 自身 `?v=` 用该字典文件内容哈希，`revalidated` 对其返回 `max-age=31536000, immutable`。
- 兼容边界：插件 `i18n.js` 仍随插件同步加载并把五语合并进 `I18N`（上游 `plugin-runtime.md` 与测试里大量直接读 `I18N` 表的地方继续可用）；核心大词典 `i18n.js` 保留为磁盘/嵌入中的未链接镜像，`TestSplitDictionariesMatchRollbackMirror` 用与 Go 托盘词相同的行解析器逐 key 深比较五份字典与镜像一致。

### 3.3 `magpie.lazyPage` 懒插件页与 Sessions 迁移

- `Manifest.LazyClient`：[`pluginrt.go`](../internal/pluginrt/pluginrt.go) 新增字段，注释与测试约定它是 `Client` 的子集、不能作为启动 `<script>` 出现在 index。`TestBuiltinClientsLoaded` 校验：
  - 懒文件确实列在 `Client` 中；
  - 懒文件不在 index 的 `<script src="...">` 中；
  - index 已加载的某个 JS 脚本里存在字面量 `import()` 解析（按导入脚本所在目录规范化相对路径，根路径直接去掉前导 `/`）指向该懒文件。
  - 非懒 `Client` 文件仍走上游原有的 index 位置、`?v=` 哈希与 head 样式检查（包括上游新加的 `skydive` 等客户端均通过）。
- `plugins/sessions/lazy.js`（约 259 B）替代 index 里的 `plugins/sessions/client.js`，只调 `magpie.lazyPage({ id, key, title, group, src }, () => import("/plugins/sessions/client.js"))`。
- `kernel.js` 懒运行规则（`kernel.js` 自身基础代码与上游完全相同，只叠加这一套逻辑）：
  - `makeMain` 统一创建 `<main class="view" id="view-...">`、调用 `fillSlots` 并插入 page slot 锚点前；占位页进入 `pages` 映射，所以 `magpie.pages()`、`magpie.page(key)` 的标题、`start.js` 的 `OPEN_VIEWS`、`show()` 的 `$("#view-"+id).hidden` 循环都能直接工作。
  - `run` 懒未就绪分支：只放行 `open` 和 `reveal`，其他 hook（含 `mount`、`render`、`relang`、`dirty`、`leave` 等）返回 `undefined` 不触发下载；`magpie.start()` 遍历调用 `mount` 因此被自然跳过。
  - `ensureLazy` 并发复用 `l.promise`；首次调用 `load()`，失败后重试（`attempt > 0`）改用 `import("/" + meta.src + "?r=" + attempt)` 绕过 ESM 失败模块缓存。加载中插入 `.lazy-loading` 并设 `aria-busy="true"`。
  - `add` 遇到同 key 的未就绪占位页时**原地升级** `old.plugin`、`old.part`、`old.lazy.ready` 并替换 `innerHTML`，保持同一个 `<main>` 节点身份；随后 `run` 的 `mount` 幂等保护保证只 mount 一次，再执行原触发 hook 并把 Promise 链返回给 `show()` 原有的 `.then(back)`。
  - 失败处理：下载失败、执行异常或加载完 `!l.ready`（模块未注册页面）都会走原 `fail()` 错误边界并清 `aria-busy`；失败回调先把 `l.promise` 清 `null` 再 `fail`，确保 Try again 点击发起全新加载。`retry` 对懒未就绪页重置 `broken` 后重新 `run(page, hook, args)` 执行原失败 hook。
  - 加载后兼容：`ready` 后 `run` 走原逻辑，同步 `dirty` 等 hook 返回值仍是原类型（非 Promise）。
  - 离开清理：`magpie.call` 在 `hook === "leave"` 且 `page.lazy.ready` 时调用 `part.dispose?.()`（try/catch 保护不阻断切页）。Sessions 的 `dispose()` 清 `typeT`、`searchT`、`elseT` 超时与 `speedT` interval，中止并置空 `searchCtl/elseCtl`，把 `found/elsewhere` 置空以触发原有身份比较守卫阻止迟到响应重排定时器，并移除 `.sm-speed-pop` 弹窗。
  - **`dispose` 的重要语义约束（已写入子系统 reference）**：`dispose` **不销毁 DOM，也不重置 `page.mounted`**。`mount` 里一次性建立的 DOM 与监听器（如上游最新 Sessions `mount` 中绑定的 `main.addEventListener("scroll", olderNear)`）必须保持存活；再次进入时 `mount` 不重跑，只执行 `open` 重新读数据。后续其他页迁移采用此机制时必须遵守这一约定。
  - 预加载配置：`lazyPage` 初始化 `l.config` 并在 `magpie.plugin` 构造 `ctx.config` 时合并；`configure(id, config)` 在插件未注册且懒页未加载时更新 `l.config`。

### 3.4 窗口高度 fit 单调 `seq` 门禁

- `glide.go`：`Glide` 增加不导出字段 `seq uint64`、`hasSeq bool`（`Windows.FitPanel` 签名不变）；`parseFit` 仅当 `seq` 参数非空时解析 `uint64`（0 或非法值返回 `ok=false`，不带 `seq` 保持原兼容）。
- `fitGate`：`apply(f, run)` 对无 `seq` 请求直接 `run()`；对带 `seq` 请求加互斥锁，若 `f.seq <= last` 直接返回不执行，否则先更新 `last` 并在**同一把锁内**执行 `run()`。把 `run` 放在锁内消除了“先更新序号后被旧请求插队执行”的窗口期。
- 接入路径：
  - `api.go` 每个 `Handler` 实例持有 `fits := &fitGate{}`，`case "fit"` 通过 `fits.apply` 调用 `w.FitPanel`，HTTP 响应仍为成功状态；
  - `dev_on.go` 的 `remoteWindows.FitPanel` 在 `g.hasSeq` 时把 `seq` 加入发往 shell control 的 POST 表单；shell 的 `devShell` 控制 handler 持有独立 `shellFits` 门禁并二次过滤，覆盖 backend 热交接后旧 backend 迟到请求。
- `app.js` `fitSend`：移除 `busy`/`next` 串行队列，每次取 `fitSend.n` 与 `sessionStorage["magpie.fitSeq"]` 的最大值加 1（写回 storage，异常 try/catch 兜底）并直接 `api(path + "&seq=" + fitSend.n, {}).catch(() => {})`。使用 `sessionStorage` 持久递增可避免同一 webview 刷新重载后序号从 1 重来被服务端旧 `last` 一直拒绝。
- 未改动的高度计算与动画：`fit()` 的 DOM 高度测量公式、`h === fit.last` 判断、`ms`/`ease` 参数与原生 `FitPanel`/`glidePanel` 动画逻辑全部未改。

### 3.5 为预算腾空间的 `guideCard` 抽离（附带支撑改动）

- 原因：上游核心脚本预算只剩 **25 B** 余量，而 `magpie.lazyPage` 内核代码约 3 KB，直接放进 `kernel.js` 必然超原 `coreScriptBudget`。
- 做法：用 AST 精确定位最新 `app.js` 中的顶层函数 `guideCard(g)`（原始约 4.2 KB，只在 Agents 引导区 `lead.append(guideCard(g))` 有一处调用），原样移到新的懒加载 ESM 文件 [`guidecard.js`](../internal/gui/assets/guidecard.js)（`export function guideCard(g)`），函数内部引用的 `guideStep`、`guideDo`、`guideBusy`、`GUIDE_X` 等仍为 classic script 顶层全局绑定，状态只读不复制，点击行为仍调原 `guideDo`。
- 调用点改为占位 `<span>` 异步替换：`{ const at = el("span"), cur = g; lead.append(at); import("./guidecard.js").then((m) => at.isConnected && at.replaceWith(m.guideCard(cur)), () => at.remove()); }`（捕获 `cur = g` 防循环变量在微任务执行前变化，`at.isConnected` 防旧占位替换已离开的页面）。
- 结果：核心静态闭包净减少 1,036 B，`app.js` 预算余量从 37 B 增至 3,616 B；`guidecard.js` 作为懒模块被纳入 `lazyCoreTotalBudget`（只比基线懒闭包多约 3.7 KB）。完整 `getting-started.test.cjs` 双引擎多语言全过证明功能与交互未退化。

## 4. 文件与测试改动范围（干净 diff）

本分支相对上游 `5c26642f` 只有两个中文提交（代码提交加文档提交），实现代码与测试提交 `047554139f9d6915e8ff66f6196e75edc95700ed` 只涉及 **31 个文件**，没有大规模机械改写测试：

- **新增生产文件**：
  - `internal/gui/assets/js/i18n/`：`core.js`、`zh.js`、`zh-TW.js`、`ja.js`、`de.js`、`ko.js`
  - `internal/gui/assets/plugins/sessions/lazy.js`
  - `internal/gui/assets/guidecard.js`
- **修改生产文件**：
  - `internal/gui/assets/index.html`（3 个脚本标签替换，其余上游新脚本/样式全部保留）
  - `internal/gui/assets/kernel.js`（仅懒页面内核）
  - `internal/gui/assets/app.js`（语言菜单预载、`guideCard` 懒替换、`fitSend` 并发序号）
  - `internal/gui/assets/plugins/sessions/client.js`（仅追加 `part.dispose`）
  - `internal/gui/api.go`（`localizedIndex`/`initialPageLocale`/`revalidated` 注入与 ETag、`fitGate` 接入）
  - `internal/gui/glide.go`（`seq` 解析与 `fitGate`）、`internal/gui/dev_on.go`（dev 转发与控制端门禁）
  - `internal/pluginrt/pluginrt.go`（`LazyClient` 字段）、`plugins/sessions/sessions.go`（声明 `LazyClient`）
- **修改的既有测试（仅 10 个文件）与新增测试（5 个文件）**：
  - 修改：`core_budget_test.go`、`builtins_test.go`、`assets_revalidate_test.go`、`web_compress_test.go`（版本化资源断言改为当前实际加载入口并保留上游 `boot.js?v=Version` 检查）；JS 侧 `strings.cjs`、`i18n-keys.test.cjs`、`i18n-en-no-cjk.test.cjs`（拆分词典与五语 `ko` 适配）、`old-webkit.test.cjs`（支持绝对路径字面量懒 import、豁免未链接 `i18n.js` 镜像）、`panel-fit-order.test.cjs`（假面板模拟服务端 `seq` 门禁）。
  - 新增：`core_budget_graph_test.go`、`i18n_split_test.go`、`fit_seq_test.go`、`i18n-lazy.test.cjs`、`plugin-lazy-page.test.cjs`。
  - **明确没有改动**其余数百个会读取全局 `I18N` 的普通业务测试文件，因此普通测试 diff 很小；相应风险见 §6 第 7 条。

## 5. 验证证据（均在本分支或当前基线 `5c26642f` 上实跑）

环境：macOS arm64，Go `1.26.8`，Node `v24.18.0`；Chromium 测试统一经进程内预加载脚本重定向到 `chrome-headless-shell`（避免拉起 Google Chrome for Testing 触发钥匙串弹窗），另一引擎使用 Playwright WebKit；浏览器测试 API 全部本地 mock，Go 全量测试使用沙箱临时 `HOME` 与固定 `GOPATH/GOMODCACHE/GOCACHE`。

### 5.1 在当前基线 `origin/main`（`5c26642f`）上复现的新测试真实失败（红测证据）

把仅测试文件拷入最新 `origin/main` 的干净临时 worktree 运行，取得真实断言失败而非编译错误：

- **窗口 fit 序号**：`TestWindowFitSeqIgnoresOutOfOrderRequests` 失败：`applied heights = [520 410 610], want [520 610]`（基线把旧 `seq=9` 高度 410 应用在了 520 之后）。
- **i18n HTML 注入（Go）**：`TestI18NLocaleHTMLInjectsOnlyActiveDictionaryAndCachesIt` 五种语言均失败（`want exactly one injected dictionary script`、`page also loads i18n.js dictionary`）。
- **i18n 启动请求（浏览器）**：`chromium zh: startup loads only its dictionary...` 在基线上失败：实际字典请求数组 `actual: []`、期望 `expected: [ 'zh' ]`（基线直接加载 `i18n.js`，测试只统计拆分字典文件请求）。
- **懒 Sessions（浏览器）**：`chromium Sessions lazy: no startup request...` 在基线上失败（基线没有懒占位壳且启动即请求了 `client.js`）。
- 临时基线 worktree 在验证后均已删除。

### 5.2 本分支通过测试清单

- **Go 包级（沙箱临时 HOME）**：
  - `go test -tags nogui -timeout 20m ./internal/gui`：**rc=0，全量通过（约 116s）**。
  - `go test ./internal/pluginrt`：**通过**。
  - 默认构建 `go test ./internal/gui -skip '^TestPanelJoinsFullScreenSpaces$' -count=1`：**rc=0，全量通过（约 169s）**。`TestPanelJoinsFullScreenSpaces` 在本分支单独运行 **通过（ok 3.4s）**；默认全量不加 `-skip` 跑过一次仅该测试失败一次，而在基线 worktree 单独跑和本分支单独跑均通过，说明它是桌面焦点敏感的偶发环境测试（如实记录，不称确定性基线红）。
- **预算与守卫 Go 测试**：`TestCoreScriptBudget`、`TestCoreBudgetReport`、`TestCoreBudgetGraphFindsESMOnlyModule`、`TestI18NLocaleHTMLInjectsOnlyActiveDictionaryAndCachesIt`、`TestSplitDictionariesMatchRollbackMirror`、`TestPageNamesItsFilesByContent`、`TestVersionedFilesKept`、`TestPageFilesRevalidate`、`TestBuiltinClientsLoaded` 全部通过。
- **并发与跨平台 / 打包**：
  - `go test -race ./internal/gui -run 'WindowFitSeq'`：**通过**。
  - `go vet ./...`：**rc=0**；`GOOS=linux go build -tags nogui`、`GOOS=windows go build` 与两者对 `./internal/gui` 的交叉 `go vet`：**全部通过**（临时二进制已清理）。
  - `make assets-pack` 生成全部标准嵌入压缩产物后运行 `go test -tags packedassets ./internal/gui -run 'Budget|I18N|SplitDictionaries|BuiltinClientsLoaded|WindowFitSeq' -count=1`：**通过（ok）**；并确认 zip 含 `guidecard.js`、`js/i18n/core.js`、`ko.js`、`zh.js` 与 `plugins/sessions/lazy.js`。测试后生成产物已全部删除，分支不含二进制或压缩 blob。
- **浏览器（Chromium + WebKit）**：
  - `i18n-lazy.test.cjs`：全部通过（`en` 零核心词典请求，`zh`、`zh-TW`、`ja`、`de`、`ko` 各自只加载自身词典，`dev` 兜底、菜单动态切日语/韩语/中文再切回缓存语言均精确断言请求数组且无页面错误）。
  - `plugin-lazy-page.test.cjs`：全部通过（启动零 `client.js`、loading 与 `aria-busy`、离开 `part.dispose`、重进与 `relang` 不重拉、503 失败 Try again 用 `?r=` 重试成功、合成插件预存 config / 同步 `dirty` / 离开前后 interval 与监听器与 `AbortError` 清理断言）。
  - 语言回归组合 `header-relang` + `desktop-lang` + `dates-gui-lang` + `i18n-keys` + `i18n-en-no-cjk`：**52/52 通过**。
  - `panel-fit-order`（假服务端带 `seq` 门禁）双引擎五语言通过；`panel-fit-tabs` 通过；`plugin-kernel` 通过。
  - `getting-started.test.cjs`（覆盖抽离后的 `guideCard` 点击连接、完成勾选、收起卡片，五种语言与宽窄窗口）**全部通过**。

### 5.3 当前基线既有的 `old-webkit` 红（已对照证明）

本分支 `old-webkit.test.cjs` 有 2 项失败，但把上游原版 `old-webkit.test.cjs` 在干净的最新 `origin/main` worktree 单独跑同样两项、同样失败（`rc=1`）：

1. `compat.js is the first of the page's own scripts`：上游新加入的 `plugins/skydive/window.js` 未被 index 直接引用也未被识别为懒 import（本分支未触碰任何 skydive 文件）；
2. `the styles hold up in Safari 15.0`：未修改的 `app.css` 自身含多处 `:has()`、`100dvh`、含 `:focus-visible` 的选择器列表告警。本分支 `git diff origin/main -- 'internal/gui/assets/*.css'` 为空（CSS 零改动，CSS 守卫代码也未改）。

`old-webkit` 的其余检查（全部脚本 Safari 15 语法解析、内置 API 版本检查、去掉高版本内置后 Safari 15 运行时整页绘制）在本分支**全部通过**。

## 6. 明确未运行的检查与 Review 风险点

### 明确未运行

- 全仓 `go test ./... -timeout 45m` 与全仓 `go test -tags nogui ./...`（全量只跑了 `./internal/gui` 与 `./internal/pluginrt`）。
- `make test-ui` 全量（1,690 个测试文件）——本次跑了上述关键套件与直接受影响测试，没有跑全部业务测试文件。
- Windows 与 Linux 实机窗口 fit / 原生窗口动画测试、Linux 实机 WebKitGTK（跨编译与交叉 vet 已过）。
- `-tags packedassets` 下完整 `internal/gui` 测试包（跑了核心守卫子集）。

### Reviewer 重点审查与权衡点

1. **镜像 `i18n.js` 仍在嵌入资产中**：原 `i18n.js`（4.24 MB 原始）未被 HTML 加载、首屏不下载，但仍保留在 `assets/` 供一键回退与原生 Go `traywords.go` 读取。好处是 Go 托盘词逻辑与大量测试无需改动、revert 代码提交即恢复可用原件；代价是 `go:embed` 和 assetpack zip 中多带一份未加载副本。如果负责人更看重包体与唯一来源，可后续把托盘词 `pageWords` 改为读 `js/i18n/<lang>.js` 并删掉镜像文件（改动也不大）。
2. **插件 `i18n.js` 仍五语加载**：核心大词典已按语言拆网络请求，但各插件自己的 `i18n.js`（小文件，已随插件脚本同步加载）仍把五语写入 `I18N`。这样保持所有直接读 `I18N` 表的既有代码/测试完全兼容，不用改 245 个测试文件；若后续要连插件词典也按语言网络拆分，再单独做。
3. **部分测试若读非当前语言 `I18N` 会拿到未加载表**：因为本次刻意不批量修改普通业务测试，全量 `make test-ui` 中可能还有少数测试在英文会话直接读取 `I18N.zh`（核心中文词部分）做词条断言。建议在负责人决定合并前跑一次全量套件定位这类测试，届时只对真正失败的静态词表检查补前置 `ensureLocale`（预计只是少量文件，而不是几百个）。
4. **`part.dispose` 保留 DOM 与 `mount` 不重跑的约定**：子系统 reference 已明确写出，Reviewer 审后续其他懒页迁移时要特别检查 `dispose` 不能误拆 `mount` 的持久绑定。
5. **`fitGate` 锁粒度**：`run()` 在锁内执行。原生 host 的 `FitPanel` 是 `InvokeSync` 派发尺寸更新（动画帧异步进行）；dev 下 `remoteWindows.FitPanel` 是到 shell control 的同步 HTTP POST，慢控制连接会短暂串行化其他 fit 请求（锁方向单向、无死锁环）。不带 `seq` 的旧调用走锁外兼容路径，当前页面唯一生产 `fitSend` 已全带 `seq`。
6. **预算扫描器简化边界**：模板字符串整体跳过（其中若写 `` `${import("./x.js")}` `` 不计边）、只统计字面量 `.js` 路径；`pluginLazyTotalBudget` 也只统计字面量动态 import 可达的未入 index 插件文件。`LazyClient` 已被 `TestBuiltinClientsLoaded` 强制要求字面量 `import()`，因此插件懒路径统计是闭合的。
7. **懒重试 URL 与 ESM 半状态**：首次 Sessions import 走 ETag（`no-cache`）不带内容哈希 `?v=`，重试带 `?r=`；浏览器模块映射保证首次成功后重进不重拉。极端情况下若某模块在 `slots.add` 注册后又在顶层抛错，`l.ready` 已为 true 会导致后续直接跑已注册 part；Sessions 的 `magpie.plugin(...)` 是模块最后一条顶层语句，不会触发该情况，后续迁移其他模块时应把“注册放在模块末尾”保持为约定。
8. **`guideCard` 懒替换的首次微延迟**：Get started 卡片从同步插入改为占位 `<span>` 异步 import 后替换，本地首次渲染只晚一个模块读取周期；`getting-started` 全量双引擎测试通过。如果负责人希望首屏引导区也完全同步不闪占位，可以改为抽离另一个非首屏的点击触发功能来腾这 4 KB 预算（设计文档已给出替代方向，实测腾空间方案很多）。

## 7. 回退与后续提交建议

- **整体回退实现**：在本地 revert 代码提交 `047554139f9d6915e8ff66f6196e75edc95700ed` 即可让 `index.html` 恢复加载未改动的 `i18n.js` 与同步 `plugins/sessions/client.js`、恢复串行 `fitSend` 与原预算测试；文档提交随 revert 恢复两个子系统 reference。两个镜像文件（`i18n.js` 未改，`app.css` 本来就未动）保证回退后页面照常工作。
- **按模块拆小提案**：根据上游“只在 Discord 讨论、由维护者实现或合入”的规则，向维护者介绍时建议优先按独立性拆分介绍：
  1. 窗口 `fit` 单调 `seq`（最独立、基线红证据最直接）；
  2. 核心词典按语言拆分（当前 4.24 MB 词典的收益最大，实测英文省约 4.2 MB）；
  3. `magpie.lazyPage` 与 Sessions 迁移（连同 `guideCard` 预算腾空间方案）；
  4. 预算 ESM 依赖图（若想先单独合测试基建，可独立成纯测试提交，但 `guideCard` 已包含在懒页面部分时可按需要把 `guideCard` 挪到预算或懒页面任一提交）。

## 8. 给 Reviewer 的最终核对清单

- [ ] 确认 `feat/console-v2-preview` 不是本分支祖先，且分支 diff 不含提案排期文档或 `.github/`、`site/`、`Makefile`、`go.mod`、二进制压缩包。
- [ ] 确认 `appScriptBudget` 与 `coreScriptBudget` 常数与上游最新 `origin/main` 完全一致。
- [ ] 在本地分支 head 上重新运行 `go test ./internal/gui -run 'TestCoreScriptBudget|TestCoreBudgetReport' -v` 核对预算数值。
- [ ] 审阅 R 类问题：镜像取舍、其他读非活动 `I18N` 测试是否需要小范围补 `ensureLocale`、`part.dispose` 保留 DOM 契约、`guideCard` 首帧异步替换是否可接受。
- [ ] 本地验证通过后再决定是否把分支推送到个人 fork 更新现有审阅页，并按上游官方流程去 Discord 发提案（附分支与 Review 链接）。
