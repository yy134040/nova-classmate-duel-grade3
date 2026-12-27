#!/usr/bin/env python3
"""组装 GitHub Pages 部署产物 dist/（在构建之后运行）。

前置：先构建单文件游戏（协调者/家长在可信环境执行，见 DEPLOY.md）：
  node scripts/build.cjs --preview   # 产出 dist/index.html
然后运行本脚本补齐 PWA 文件：
  python3 scripts/assemble-dist.py
产物：dist/index.html（分包版约3.6MB）+ dist/assets/ 素材文件 + assets.json
      + manifest.webmanifest + sw.js（已盖版本章）+ version.json + icon.png，
      由 Actions 构建后整体发布到仓库 nova-classmate-duel-grade3
      的 GitHub Pages（子路径 /nova-classmate-duel-grade3/，全部相对路径）。
"""
import json
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def main():
    index = DIST / "index.html"
    if not index.exists():
        print("dist/index.html 不存在，请先运行构建（见 DEPLOY.md）", file=sys.stderr)
        return 2
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    shutil.copy(ROOT / "manifest.webmanifest", DIST / "manifest.webmanifest")
    shutil.copy(ROOT / "desktop/icon.png", DIST / "icon.png")
    (DIST / "version.json").write_text(json.dumps({"version": version}), encoding="utf-8")
    sw = (ROOT / "sw.js").read_text(encoding="utf-8").replace("__VERSION__", version)
    (DIST / "sw.js").write_text(sw, encoding="utf-8")
    # 根目录 version.json 与 package.json 保持同步，方便直接核对
    (ROOT / "version.json").write_text(json.dumps({"version": version}), encoding="utf-8")
    assets = DIST / "assets"
    count = len(list(assets.iterdir())) if assets.exists() else 0
    size = sum(p.stat().st_size for p in assets.iterdir()) if assets.exists() else 0
    print(f"dist 组装完成，版本 {version}:", sorted(p.name for p in DIST.iterdir()),
          f"assets {count} 文件 {size} 字节，index {(DIST/'index.html').stat().st_size} 字节")
    return 0


if __name__ == "__main__":
    sys.exit(main())
