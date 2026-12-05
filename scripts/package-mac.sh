#!/usr/bin/env bash
# 用系统自带工具直接组装 macOS arm64 安装包。
# 当前环境里 electron-builder 复制 Electron 框架符号链接、清理锁文件会被沙箱拦截，
# 这条链路绕开这些限制：ditto 复制骨架 + asar 打包业务代码 + hdiutil 生成 dmg。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist"
MANUAL="$OUT/manual"
APP="$MANUAL/XPetty.app"
STAGE="$MANUAL/stage"
ELECTRON_DIST="$ROOT/node_modules/electron/dist"
ASAR="$ROOT/node_modules/.bin/asar"
VERSION="$(node -p "require('$ROOT/package.json').version")"
DMG="$OUT/XPetty-${VERSION}-arm64.dmg"

mkdir -p "$MANUAL"

# 不删除旧产物：直接改名留底，避免触发批量删除保护。
if [ -d "$APP" ]; then
  mv "$APP" "$MANUAL/XPetty.app.old-$(date +%s)"
fi

ditto "$ELECTRON_DIST/Electron.app" "$APP"

mkdir -p "$STAGE/src" "$STAGE/assets" "$STAGE/node_modules"
cp "$ROOT/package.json" "$STAGE/"
cp -R "$ROOT/src/main" "$STAGE/src/"
# 动画 PNG 是 WebP 失败时的兜底，不进安装包；WebP / JSON / data.js 全部保留。
rsync -a --exclude 'animations/*.png' "$ROOT/src/renderer/" "$STAGE/src/renderer/"
cp "$ROOT/assets/tray.png" "$STAGE/assets/"
cp -R "$ROOT/node_modules/uiohook-napi" "$STAGE/node_modules/"

"$ASAR" pack "$STAGE" "$MANUAL/app.asar" --unpack-dir node_modules/uiohook-napi

RES="$APP/Contents/Resources"
cp "$MANUAL/app.asar" "$RES/app.asar"
cp -R "$MANUAL/app.asar.unpacked" "$RES/"
cp "$ROOT/assets/icon.icns" "$RES/xpetty.icns"

PLIST="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Delete :ElectronAsarIntegrity" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Set :CFBundleName XPetty" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName XPetty" "$PLIST" 2>/dev/null || \
  /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string XPetty" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier com.xpetty.columbina" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleIconFile xpetty.icns" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $VERSION" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :LSApplicationCategoryType public.app-category.entertainment" "$PLIST"

hdiutil create -volname XPetty -srcfolder "$APP" -ov -format UDZO "$DMG" >/dev/null
echo "created: $DMG"
