# GitHub 发布说明

建议仓库名：`yanami-desktop-theme`。

建议简介：`八奈见 · 白 / 墨：ChatGPT / Codex Windows 开屏动画与主题（实验性）`。

当前版本为 `v0.3.0`，保留 `v0.3.0-alpha.1`、`v0.3.0-alpha.2` 和 `v0.3.0-alpha.3` 三个独立回退点。

## 发布前检查

```text
npm test
npm run test:preview
npm run test:drawing
npm run test:greeting
node scripts/package.cjs
```

上传仓库源码及 `dist/yanami-desktop-theme-source.zip`，不要上传 `state/`、`bin/`、开发日志、真实聊天截图、个人路径配置、用户数据目录或官方安装包。

人物插图与第三方库的许可不等于代码的 MIT 许可。发布者应检查 [素材说明](../assets/NOTICE.md) 和 [第三方说明](../THIRD_PARTY_NOTICES.md)，不要宣称拥有原作人物或插画版权。

## 建议 Release 文案

包含白 / 墨开屏、七张本地人物素材、原生聊天区右侧布局、用量气泡、本地演示及 Windows 安装/卸载脚本。

本版加入七幅原画的漫画描线和分区上色。冷启动时，杏菜探头确认输入框就绪，再挥手两次。首次画面未能显示时最多补播一次。启动图标能唤起停止的已有后台任务，后台会查找当前运行库并接收启动前的有效请求。开屏保留七张原画，聊天时默认显示高清 Q 版杏菜。长按头部、右键喂零食或打招呼，上下拖动能记住位置。点按时举牌显示本机 Codex 共享额度，预览气泡明确标注模拟值。从主题入口冷启动及后台唤回各播放一次，在前台、切窗或普通断线时不重播。保留旧版的官方更新单次接续策略，未来客户端变化仍可能需要适配。
