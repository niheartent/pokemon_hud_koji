# 发布流程

黑白2和剑盾是两个独立发布通道。每次正式发布只处理一个通道，另一个通道的未提交修改、版本文件和历史产物都不能混入本次提交。

## 发布前检查

1. 查看分支和工作区。

```sh
git branch --show-current
git status --short
git fetch origin main --tags
git merge-base --is-ancestor origin/main HEAD
```

若最后一条命令返回非零，当前提交基于落后的主分支；先合并或变基到最新 `origin/main`，再继续发布。

不要使用 `git add .`。当前工作区同时存在 demo、黑白2和剑盾文件时，只暂存本次通道需要的文件。

2. 确认通道、当前版本和上游核心。

```sh
node -e "for (const c of ['swsh','bw2']) console.log(c, require('./src/'+c+'/package.json').version)"
```

3. 检查目标标签是否已经存在。

```sh
git ls-remote --tags origin refs/tags/swsh-v1.7.7
git ls-remote --tags origin refs/tags/bw2-v0.4.28
```

如果标签已存在，读取它对应的发布内容并递增版本号。禁止移动、覆盖或强推旧标签。

## 修改版本

使用版本工具递增目标通道版本。

```sh
node tools/set-version.cjs swsh 1.7.8
# 或
node tools/set-version.cjs bw2 0.4.28
```

同步修改对应的 `docs/swsh-release.md` 或 `docs/bw2-release.md`。发布说明必须写清楚通道、UI 版本、内置核心、验证结果和用户可见变化。

## 按通道构建和验证

剑盾和黑白2的 GitHub Release 工作流固定执行全仓库构建和测试，不提供只验证单通道的发布门禁。因此正式打标签前必须在干净的发布工作区运行与 CI 相同的命令。工作区若含其他通道的未提交内容，先使用干净 worktree 或提交已审阅的目标改动，不能让无关内容影响打包结果。

```sh
npm ci
npx playwright install chromium
npm run build
npm test
npm run package
npm run verify
```

本地只生成一个通道的临时包时可以使用 `node tools/package-release.cjs swsh` 或 `bw2`，但这不是正式发布门禁；`tools/verify-release.cjs` 和 GitHub Actions 会检查两个通道。

`package-release.cjs` 会生成三类内容。

- `versions/<channel>/<version>/` 中的固定发布文件
- `updates/<channel>.json` 中供更新器读取的清单
- `artifacts/<tag>.*` 中供 GitHub Release 上传的附件

已存在版本目录的内容发生变化时，打包器会停止。此时提高版本号，不要覆盖旧版本目录。

## 提交顺序

更新清单必须进入 `main`，因为 HUD 更新器读取的是 `main/updates/<channel>.json`。发布提交必须基于最新 `origin/main`，避免从落后分支打标签造成旧功能回退。

1. 只暂存目标通道的源码、版本文件、发布说明、`updates/<channel>.json`、`versions/<channel>/<version>/` 和必要的测试或工具修改。
2. 提交并推送主分支。

```sh
git add src/swsh/package.json src/swsh/build_swsh_hud.cjs docs/SWSH-README.md docs/swsh-release.md updates/swsh.json versions/swsh/1.7.8
# 只添加本次实际修改的适配器、测试或工具文件
git diff --cached --check
git diff --cached --stat
git diff --cached --name-only
git commit -m "release: publish Sword and Shield v1.7.8"
git push origin main
```

3. 确认发布提交已经位于 `main`，再在该提交上创建标签并推送标签。

```sh
git tag swsh-v1.7.8
git push origin swsh-v1.7.8
```

黑白2使用 `bw2-v<版本>` 标签。通道标签必须和 `src/<channel>/package.json`、`updates/<channel>.json`、`versions/<channel>/<version>/` 的版本完全一致。

如果工作在功能分支上，先将发布提交合并到 `main`，并核实 `main/updates/<channel>.json` 已更新，再推送该主分支提交上的标签。不能只把标签推到功能分支后期待 `main/updates` 自动变化。

## GitHub Actions 和 Release 检查

标签推送后，工作流会重新执行构建、全量测试、打包、发布校验和附件上传。必须等待工作流最终状态。

检查项目如下。

1. Actions 的 `Publish HUD release` 结论为 `success`。
2. Release 已创建且不是 draft。
3. 剑盾有 `swsh-v<版本>-hud.json` 和 `swsh-v<版本>.zip`。
4. 黑白2额外有 independent JSON。
5. `main/updates/<channel>.json` 的 `ui`、`core`、`script`、`import`、`release` 和 `sha256` 与该 Release 一致。
6. Release HUD JSON 的 SHA-256 与更新清单一致。
7. 实际安装或隔离浏览器升级测试能够读到新版本。

GitHub Raw 可能短时间缓存旧清单。遇到这种情况先用 GitHub Contents API 或网页文件内容确认 `main` 已更新，再等待缓存刷新。不要重复创建同一个标签。

## 失败处理

- 构建、测试或校验失败时，不创建或推送新标签。修复后递增补丁版本重新发布。
- 标签已推送但工作流失败时，保留标签并读取失败步骤。代码或清单需要变化时使用新版本和新标签；同一标签只用于重跑未完成的上传，且必须从该标签检出相同源码。
- Release 已生成但附件缺失时，可在 Actions 中对同一标签重新运行发布工作流，工作流会使用 `--clobber` 补齐附件。
- Release 已生成但更新器仍看不到版本时，检查 `main/updates/<channel>.json`。先同步主分支清单，再等待 CDN 缓存刷新。
- SHA-256 不一致时，停止安装，检查标签文件、Release 附件和清单中的字节，不要手动修改清单里的哈希。
- 需要撤回更新提示时，把主分支清单改回已验证版本并提交。不要降低已安装脚本的版本号，也不要重指向旧标签。

## 这次 v1.7.7 的正确流程

剑盾 v1.7.7 的验证结论是：主分支更新清单必须单独核对。该版本标签工作流已成功完成全量构建、测试、打包、校验和附件上传；随后将 `updates/swsh.json` 同步到 `main`，GitHub Contents API 返回 v1.7.7，Release 附件 digest 与本地 JSON 一致。今后先确保发布提交及更新清单进入 `main`，再推送标签。

今后每次发布都按上述顺序执行，并在最终回复中报告提交、标签、Actions、Release、清单和哈希核对结果。
