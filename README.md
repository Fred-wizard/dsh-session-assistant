# DSH 会话助手 · DSH Session Assistant

在 DeepSeek Harness 左侧栏添加「置顶会话」「最近会话」和「同步 Codex」，把本机 Codex 的会话导入为可以打开和继续使用的 DSH 会话，并复制 Markdown 记忆。

## 安装

不限制 DeepSeek Harness 版本号，当前在 **DeepSeek Harness 0.3.x**（0.3.0-rc.2）上验证。DSH 0.2.2-rc.5 请使用 v1.0.17。在 DSH 左侧打开「插件」→「添加插件」，粘贴：

```text
https://github.com/Fred-wizard/dsh-session-assistant/releases/latest/download/dsh-codex-sidebar.tgz
```

安装后启用插件。侧栏没有出现时，重开 DSH。

也可以通过 GitHub 标签安装。此方式需要 DSH 安装器能在本机调用 Git：

```sh
dsh plugin --profile desktop add "github:Fred-wizard/dsh-session-assistant#v1.0.19"
```

已有独立的 Codex 会话导入与侧栏插件时，建议先停用旧入口以避免同时显示两个侧栏。已导入会话仍属于原 DSH 工作区。若要沿用旧导入记录以防重复，可将 `outputDir` 指向兼容旧迁移的数据目录。

## 使用

- 启用或重开 DSH 后自动检查可导入的会话和记忆。悬停在左下角账户栏时，也可点击右侧的刷新图标。手动同步后会提示同步完成、没有更新或需要重试。
- 点击会话标题打开历史，点击图钉切换 DSH 置顶。没有置顶时，侧栏隐藏「置顶会话」分区。最近会话跳过置顶、已归档和 Codex 附属会话。主会话和附属会话都已导入时，工作区默认只列出主会话；仍可搜索附属会话。
- 最近会话随 DSH 中的聊天活动自动排序。导入会话沿用导入时记录的原始活动时间，之后在 DSH 里续聊时会排到前面。
- 「最近会话」和「置顶会话」使用 DSH 原生的「进行中」和「已完成」指示。会话在后台完成时会显示完成标记，打开该会话后标记消失。
- 在「工作区」「最近会话」或「置顶会话」里右键点击会话，或聚焦会话后按 Shift+F10，可以打开 DSH 原生菜单。「定位工作区」会展开并滚动到对应工作区。
- 在会话的右键菜单中打开「分区」，直接选择目标工作区。原会话移到该工作区，后续命令在新目录运行。聊天历史、Session ID 和置顶状态保留。
- 在会话的右键菜单中可手动标记为未读或已读。工作区、最近会话和置顶会话共用本机标记，重新打开会话时清除。
- 在右侧文档预览中选中文字，右键选择「引用到会话」，即可把选区作为 DSH 原生引用卡片插入当前输入框。原有草稿会保留，引用由你决定何时发送。
- 导入轮次在原始 Codex 记录可匹配时显示实际耗时。缺少耗时依据时仅显示完成状态。
- 在 DSH 中可用 `codex_memory_search` 查找已导入的 Markdown 记忆。

同步从 Codex 单向导入新会话和变化的 Markdown 记忆。已有会话的后续消息各自在原应用保留。目录默认使用 `CODEX_HOME`（若有）或本机 `~/.codex`，需要 Codex 的本地会话索引 `state_5.sqlite` 以及对应 `.jsonl` 或 `.jsonl.zst`。导入文件默认存到 DSH 数据目录下的 `codex-sidebar`。插件在本地处理这些文件。

高级配置可在 DSH 的 profile 补丁中覆盖 `dsh-codex-sidebar`：`codexDir` 指定 Codex 数据目录，`outputDir` 指定迁移数据目录，`autoImportOnStart: false` 关闭启动时的自动检查。

## 开发

`npm run build` 生成 DSH 可加载的客户端模块。`npm test` 运行本地测试。Git 安装直接使用已提交的构建结果。

[MIT](LICENSE) · [上游来源](NOTICE.md)
