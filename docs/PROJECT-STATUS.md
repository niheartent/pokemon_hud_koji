# 项目当前状态

更新时间：2026-12-01。版本与发布状态按本地通道清单、Git 标签和 GitHub Release 核对。

## 已发布版本

| 通道 | 版本 | 弦九核心 | 发布标签 | 状态 |
| --- | --- | --- | --- | --- |
| 剑盾 | `1.7.7` | `6.0.30` | `swsh-v1.7.7` | Release、附件和主分支更新清单已核实 |
| 黑白2 | `0.4.27` | `5.9.2` | `bw2-v0.4.27` | 正式发布版本 |

剑盾发布工作流已通过全量 build、test、package、verify。Release 包含 HUD JSON 和 ZIP。主分支 `updates/swsh.json` 指向 v1.7.7，清单哈希与 Release HUD JSON 校验一致。

## 当前工作区

- 分支：`demo/swsh-interaction-no-release`
- HEAD：`e5067e9 release: align Sword and Shield with Xianjiu 6.0.30`
- 远程 `main` 已包含 v1.7.7 更新清单同步提交 `f8ed95c`。
- 工作区仍有之前的 README、黑白2 UI、交互 demo 和资料文档改动，以及本轮发布文档修改。这些改动未随 v1.7.7 混入发布提交。

## 下一步维护规则

正式发布前先同步最新 `origin/main`，检查本地与远程同名标签，使用干净 worktree 运行和 GitHub Actions 一致的全仓库验证，只暂存目标文件。发布提交和更新清单进入 `main` 后再推标签。等待 Actions 成功后，核对 Release 附件、SHA-256 和 `main/updates/<channel>.json`。

完整步骤与失败修复方式见 [PUBLISHING.md](PUBLISHING.md)。
