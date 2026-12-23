# 版本说明（基于 dsh-auto-memory 1.13.0 的独立构建）

> 包名保持 `dsh-auto-memory`（插件 ID `auto-memory` 不变），当前版本 `1.14.0`。
> 这样它仍然是**同一个插件**，面板、注入段、工具名都不变，只是多了下面三处改动。

## 改了什么

### 1. 新增主动记忆通道（核心）

旧行为：只有一段系统提示文字让模型自觉调 `memory_write`；"自动固化"挂在 `agent/disposed`，
在桌面端只在退出时触发，紧接着被插件卸载 `abort()` —— 本机审计里 **40 次运行 0 次写入**。

新行为（`lib/proactive.js` + `lib/index.js` 的 `registerProactive`）：

```
session/event 累积 user/assistant 文本（含污染标记）
agent/turn-stopping（一轮将结束，非阻塞调度）
  → ctx.llm.stream 判定（不带 sessionId，不绑会话生命周期）
  → proactiveDecision() 分流：
       ask    → ctx.userQuestions.ask「记住／不用／我要改一下」
       hybrid → 高置信 user/project/reference 静默写，feedback 与低置信询问
       auto   → 一律静默写
  → store.write(..., status: candidate) + store.refreshIndex(...)
  → audit.jsonl 追加 kind:"proactive" 记录
```

要点：

- **写入走内部 `store`**，不是走工具调用，所以索引、锁、frontmatter、注入守卫全复用；
- `createUserMessage` 生成判定请求，`maxTokens` 默认 500；
- 污染会话（用过 web/搜索/MCP 工具）**禁止静默写**，强制降级为询问；
- 类型→作用域：`user` 且 `enableUserScope` 开 → 用户级，其余 → 项目级；
- 类型→重要度：user 8 / feedback 7 / project 6 / reference 5，且不低于 `minImportance`。

配置（profile `cordis.patch.yml` 整表覆盖，或在设置面板看不到——它们是新增字段）：

```yaml
- id: auto-memory
  config:
    proactive: true              # 总开关；false 时退回上游行为
    proactiveMode: hybrid        # ask | auto | hybrid
    proactiveMinConfidence: 0.8  # hybrid 静默写的置信度门槛
    proactiveMinNewLines: 2      # 累积几条新消息才判定一次（省 token）
    proactiveMaxTokens: 1200     # 判定模型输出上限（500 会被 reasoning 挤到 max-tokens）
    proactiveProvider: ""        # 空 = 复用会话路由；填 deepseek 等即可换便宜模型
    proactiveModel: ""           # 空 = 复用会话模型；如 deepseek-chat
```

> 判定用的是**会话同款 provider/model**，但**不在主会话上下文里**：独立一次请求、独立 system prompt、
> 只喂最近 24 条转写。想省钱就把 `proactiveProvider`/`proactiveModel` 指到便宜模型。

**这些字段现在都在记忆面板「设置 → 主动记忆」里可调**（2026-12-22 加入），
改完点保存即时生效（写入 `~/.dsh/memory/settings.json` 覆盖层，不需要重启）：

| 面板控件 | 字段 | 范围 |
|---|---|---|
| 开关 | `proactive` | 布尔 |
| 下拉（智能/总是询问/总是静默写入） | `proactiveMode` | `hybrid` / `ask` / `auto` |
| 滑块 | `proactiveMinNewLines` | 1–20 |
| 滑块 | `proactiveMaxTokens` | 200–8192（步进 100） |
| 滑块（显示为百分比） | `proactiveMinConfidence` | 0.1–1.0（步进 0.05） |
| 文本框 | `proactiveProvider` | ≤64 字符，空=跟随会话 |
| 文本框 | `proactiveModel` | ≤128 字符，空=跟随会话 |

> 2026-12-22 二次打磨：`proactiveProvider` / `proactiveModel` 改成**下拉**，选项来自
> `GET /api/auto-memory/llm.routes`（宿主 `llm.listProviders()` + `listModels()`，60s 缓存）；
> 首项「跟随当前会话」= 空值。当前已保存但不在目录里的值会保留成一个选项，不会被悄悄清掉。
> 导出区换成独立 `.dam-export-surface`（grid gap 10px + 内边距）与 `.dam-export-actions`
> （flex gap 10px），按钮不再贴边。

校验器也扩展了：原来只认整数与布尔，现在支持 `enum`、`string`、浮点（`integer: false`），
未知字段一律拒绝（`Object.hasOwn` 白名单），单测见 `test/settings.spec.mjs`。

### 2. 旧的退出时批量固化：主动通道开启时跳过

`agent/disposed` 那条 40/40 被 abort 的路径保留代码（便于 `proactive: false` 时回落），
但主动通道开启时直接 `return`，避免退出时白烧一次模型 + 往审计里堆 `aborted`。

### 3. 记忆设置页新增「导出记忆」

上游只有「复制 AGENTS.md 片段」（而且只导 verified/未标记状态的记忆，你的记忆都是 candidate
时等于什么都导不出来），没有任何归档手段。

现在「设置」页多了一个 **导出记忆** 区块：

- **导出 Markdown**：把 `~/.dsh/memory` 下全部 `.md`（用户级 + 每个项目目录 + 索引）串成一个 `.md` 下载；
- **导出 JSON 备份**：同样的内容以结构化 JSON 下载，便于迁移/重建。

实现：host 新增 `GET /api/auto-memory/export.bundle`（`registerMemoryApi` 内），
client 在 `MemorySettings` 里加两个按钮 + 下载逻辑（Blob + `<a download>`），i18n 中英各补齐。

## 测试

```powershell
cd <repo>
node test\proactive.spec.mjs
```

9 项纯函数断言（分流规则、阈值、JSON 容错、name 归一化）。

## 与上游的关系

- **安装形态**：`dsh plugin --profile desktop add github:caprimoon/dsh-auto-memory#v1.14.0`
  → profile `dependencies` 里变成 `"dsh-auto-memory": "github:caprimoon/dsh-auto-memory#v1.14.0"`，
  当前版本 `1.14.0`（从 GitHub tag 安装，重启桌面端后生效）。
  > 不要用 `link:` 安装：pnpm 会警告 linked 依赖无法解析 peerDependencies。
- 上游 npm 更新时：把新版 `lib/index.js`、`lib/client.js` 取来，按本文件的三个锚点重新打补丁
  （`.probe/patch-index.mjs`、`.probe/patch-client.mjs` 是本次用的可重放脚本，锚点不匹配会直接抛错）。
- 回滚到官方版：

```powershell
dsh plugin --profile desktop add dsh-auto-memory@1.13.0
# 重启桌面端
```

- 原始文件备份在 `.probe/backup/`（`index.js.orig`、`client.js.orig`）。

## 已知取舍

1. 判定每 `proactiveMinNewLines` 条新消息烧一次模型调用；嫌贵就调大或设 `proactiveMode: ask`。
2. `ask` 分支会让会话多一轮（答案是真实 user message）。
3. 写入是 `candidate` 状态 —— 与上游一致，需要你在面板点「验证」才会变成 `verified` 并出现在
   AGENTS.md 导出里。
4. 本会话写入的记忆仍然要**下个会话**才进注入索引（1.9+ 的会话快照语义，未改动）。

## 1.15.0（2026-12-23）：判定收紧，不再为代码细节打扰你

反馈：像 `dhzc-device-web: keep UNIT_ID as '10000'` 这种项目内实现细节也会弹卡片。

两处改动：

1. **判定 prompt 重写**：加入 "Durability test" —— 想象一个没有本次对话记忆的新会话，
   如果读代码 / git log / AGENTS.md 就能知道答案，就 `remember=false`。
   明确列出不记清单：常量与配置取值、文件/函数/模块路径、diff 与迁移步骤、bug 症状与一次性调试结论。
   并规定这类内容的置信度必须给到 0.3 以下。
2. **代码细节兜底 `looksLikeCodeDetail()`**：命中两个以上信号（全大写常量或 camelCase 标识符、`key = value`、
   路径/扩展名）即跳过；只有一个信号时，置信度低于 0.7 也跳过。命中的候选既不会静默写入，也不会弹卡片，
   审计里记 `outcome: "code-detail"`。用户明确写成长久规则的句子（以后/始终/一律/from now on/always…）不受此限。
