# 星穹对决 · 同学大作战（三年级单人版）部署说明

## 构建与组装（协调者/家长在可信环境执行）

```bash
# 1) 集成正式题库（banks/ 就绪后；未就绪时 src 里是占位小样本）
python3 scripts/integrate-banks.py

# 2) 构建分包版游戏 -> dist/index.html（约3.6MB）+ dist/assets/ 素材 + dist/assets.json
node scripts/build.cjs --preview

# 3) 组装 PWA 部署产物 -> dist/（index.html、assets/、assets.json、manifest、sw.js、version.json、icon.png）
python3 scripts/assemble-dist.py
```

Actions 构建后把 `dist/` 整体发布到仓库 `nova-classmate-duel-grade3` 的
GitHub Pages。所有引用都是相对路径，适配子路径
`https://<用户名>.github.io/nova-classmate-duel-grade3/`。
首屏只下约 3.6MB 的 index.html，素材（约45MB）由 Service Worker 后台分批缓存，
封面/家长设置显示「离线缓存 x%」，缓存完成后可断网完整游玩。

## 发新版本

1. 改 `package.json` 与 `desktop/package.json` 的 `version`（两处必须一致，build 会校验）。
2. 重新执行上面第 2、3 步，推送 dist。
3. 更新在游戏「家长设置」（需输家长密码）里点「检查更新」手动比对 `version.json`，有新版点「一键更新」；首页不自动弹出；
   点击清缓存刷新。名单和战绩存在 localStorage，不受更新影响。

## 家长导入名单（每台设备一次）

模式大厅右上「家长设置」（或对局设置里）→ 选文件导入 JSON
`{"students":[{"no":1,"name":"姓名","self":true},...]}`（self 标记本人），
或粘贴名单（每行一个名字，本人行以 `*` 开头；不标也可以，导入后点选本人）。
名单只存在本机浏览器，不上传、不进游戏文件。未导入时 AI 用默认称呼，游戏照常可玩。

## iPad 离线使用

Safari 打开 Pages 地址（首屏几 MB 快速打开）→ 分享 → 添加到主屏幕 →
联网打开主屏幕图标，等封面「离线缓存」到 100% 后可断网玩。
更新在家长设置里手动检查。

## 说明

- 课堂功能（教师快开、班级/分组管理、全班轮换、星海夺旗、多人 PK、击鼓传花、
  抽奖惩罚、随机抽人等）只是隐藏入口，代码未删除。
- 英语朗读走系统 TTS（新词无预录音频）；设备需有英语语音（iPad/iPhone 一般自带）。
- 图标为 192×192（原 desktop/icon.png），如需更清晰的主屏幕图标可换 512×512 同名文件。
