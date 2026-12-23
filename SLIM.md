# 功能盘点与瘦身清单

对象：`F:\moon\AI测试\dsh-auto-memory-fork`（1.13.0-fork.1）
口径：以「单人 + DSH 桌面端 + 主动记忆」为准，不追求上游的全能场景。

---

## 一、已经删掉的（本次，2026-12-22）

| 删除项 | 原来做什么 | 为什么删 | 影响 |
|---|---|---|---|
| **维护 tab**（Panel → 维护） | 待复核 / 已过期 / 可能重复 / 长期未读 / 找不到目标的引用 + 维护建议 | 5 个分类里 4 个在你库里恒为 0；「待复核」只是记忆库的一个筛选视图，验证/质疑按钮本来就在记忆库详情里 | 少一个 tab；候选记忆仍在「记忆库」里带状态徽章，可直接验证/质疑 |
| **`GET /health.report`** | 给上面那个页面供数（全量扫描 + 重复检测 + 死链检测） | 唯一消费者被删 | 无 |
| **`GET /dream.proposals` / `POST /dream.apply`** | 「维护建议」：合并 / 置顶 / 停用 的建议，可一键应用 | 依赖 dreaming，而 dreaming 在本机 `lastRun: 0`、`sessionsEnded: 79` 从未跑过一次；且它以已废的 `autoSummarize` 为开关 | 无 |
| **dreaming 注册 + `lastRoute` 采集** | 会话销毁时攒够数量后调一次 LLM 生成整理建议 | 同上；还会在 `autoSummarize=true` 时白烧一次模型调用 | 无（`autoSummarize` 与主动通道互斥的旧路径早已跳过） |
| **Claude Code 5 分钟轮询 watcher** | 每 5 分钟扫 `~/.claude/projects/*/memory`，更新「可导入 N 条」徽章 | 你机器上没有 Claude Code 的库可导，纯 IO 空转 | 保留启动时的一次扫描 + 手动导入按钮，徽章仍可用 |

对应代码体积：host `-11.5 KB`、client `-4.4 KB`（含整段维护面板与三组路由）。

---

## 二、建议保留（在用或价值高于成本）

| 功能 | 理由 |
|---|---|
| 主动记忆通道（turn-stopping 判定 → 询问/静默写） | 本 fork 的核心 |
| `memory_write/read/list/search/delete` 五工具 | 模型与面板都靠它 |
| 索引注入段（order 4000、会话快照） | 记忆真正"被看到"的唯一通道 |
| 设置页（预算 / 门槛 / 淘汰 / 主动记忆 / 导出） | 已按你的需求重做 |
| 记忆库列表 + 搜索 + 编辑 + 置顶/停用/删除 | 日常维护入口 |
| **注入记录 tab** | 排查"为什么某条没被注入"、预算截断、按工作区统计，只有它有 |
| 会话记忆模式（default / 仅工作区 / 禁用） | 临时关掉记忆的唯一手段 |
| 导出（AGENTS.md 片段 + Markdown/JSON 全量） | 备份与迁移 |
| legacy 目录接管 | 一次性迁移用，零运行成本 |
| 有效期 / 历史版本 | 低频但已在数据结构里，删了省不了多少 |

---

## 三、还可以删的（按性价比排序，等你点头）

### A. 信任状态机：`candidate / verified / disputed / superseded` + 逐字证据

- **现状**：主动通道写入一律 `candidate`；`verified` 只能手动点；`disputed` 永不注入；每条还带 `evidence{sessionId,quote}`。
- **收益**：删掉后记忆只有 `启用/停用` 两种状态，面板少一堆徽章与按钮，注入过滤逻辑减半。
- **成本**：中——触及 `parseMemory/serializeMemory`、注入排序、面板详情、AGENTS.md 导出（现在只导 verified）。
- **建议**：如果你不打算用"验证/质疑"，就删；否则保留。

### B. 跨项目参考 + 同仓 worktree 引用

- **现状**：`memory_search(scope: cross_project)`、`project.worktree-reference` 接口、面板里的 worktree 关联卡片。
- **收益**：代码路径较多（host 接口 + client 组件 + read/search 的 scope 分支）。
- **成本**：中；删了以后 agent 无法查别的项目记忆。
- **建议**：单人单机基本用不到，可删。

### C. 有效期 `validUntil` + 续期

- **现状**：0 条记忆带有效期。
- **收益**：删掉"已过期"排序分支与续期按钮。
- **成本**：低-中（frontmatter 已有字段，保留字段但不显示也行）。
- **建议**：只隐藏 UI 即可，不必动存储。

### D. `keywords` / `procedure` / `event` 三类扩展

- **现状**：`keywords` 从不写；`procedure` 只在你写 `procedure: true` 时出现；`event` 是带日期的流水记录。
- **收益**：检索层与面板都能瘦。
- **成本**：高（store 层 + 检索 + 面板多处），收益小。
- **建议**：不动。

---

## 四、第二批：按你的确认执行（2026-12-22 晚）

| 改动 | 具体做了 | 结果 |
|---|---|---|
| 信任状态机 | `memoryStatus()` 不再产出 candidate / verified / disputed / superseded；`MemoryStatus` 徽章只显示 启用 / 停用 / 过期 / 陈旧；详情里的「会话摘录」+ 验证/质疑/恢复 按钮整块删除；历史视图的证据块删除；**主动通道写入不再带 `status: "candidate"`** | 新记忆出生即正常状态，不用再逐条"验证" |
| 有效期 UI | 编辑表单里的「有效期（天）」输入删除；续期按钮随维护组件一起消失；底层 `validUntil` 字段保留（老数据仍能读） | 面板不再出现过期概念 |
| worktree 引用 | 面板的 worktree 关联组件（`WorktreeReference`/`WorktreeForm`）、库页入口、`/project.worktree-reference` 路由、client 的两个 API helper 全删；`memory_read`/`memory_search` 的 `scope` 枚举去掉 `worktree` | 少一个跨仓配置面；`cross_project` 只读查询保留 |
| 死代码 | host 整段删 `src/dream.ts`（dreaming + proposals + fingerprint + dream-state）、`scanAllRecords`、`buildHealthReport`；client 整段删 `MemoryMaintenance`、`WorktreeReference` 组件 | host −16.5 KB、client −23.5 KB |

剩余的无害残留（不影响运行，保留以便回滚老数据）：

- `validUntil` / `status` / `evidence` 仍能被**读取**（老 frontmatter 不解构失败），只是不再产生、不再显示；
- 面板 i18n 里还有 `maintenance*` / `dream*` / `worktree*` / `validUntilField` / `evidenceTitle` 等词条字符串；
- `WorktreeReferences` 类还留在 host（`cross_project` 的解析路径复用它），但已没有糖面入口。

总体积：`index.js` 245.7 KB → 218.8 KB，`client.js` 220.3 KB → 208.3 KB（较上游）。

### 事故与修复：`DEFAULT_MAX_BYTES is not defined`

删 `MemoryMaintenance` 时用「模块注释」当边界：`// src/client/MemoryMaintenance.tsx` → `// src/client/MemorySettings.tsx`。
但这两个注释之间还夹着 `// src/budget.ts` 段（只有一行 `const DEFAULT_MAX_BYTES = 16384;`），
于是 `presets` 里的引用在模块加载时就抛 `ReferenceError`，表现为「插件未能完成同步」。

已把该常量补回 `MemorySettings` 之前。**教训**：按注释删块时，先列出区间内的所有顶层 `const/function`，
或在删后跑一遍「原始声明 vs 当前引用」的悬空检查（`.probe/check-dangling.mjs` 与 `.probe/check-decls.mjs`）。

---

## 五、验证方式

```powershell
cd "F:\moon\AI测试\dsh-auto-memory-fork"
node test\proactive.spec.mjs      # 9 passed
node test\settings.spec.mjs       # 7 passed
node --check lib\index.js         # OK
node --check lib\client.js        # OK
```

重启桌面端后：面板只剩 **记忆库 / 注入记录 / 设置** 三个 tab；设置页有「主动记忆」「导出记忆」两块；
`/api/auto-memory/health.report`、`/dream.proposals`、`/dream.apply` 应返回 404。
