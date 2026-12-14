@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title Masumi Shiohara - Private Local CMS

echo.
echo ===============================================================
echo  Masumi Shiohara  /  作品管理室
echo  ご本人のWindowsで起動・Sanity無料・公開サイト変更なし
echo ===============================================================
echo.

where git >nul 2>&1
if errorlevel 1 (
  echo [必要] Git for Windows がありません。
  echo ブラウザで無料の公式インストーラーを開きます。
  start "" "https://git-scm.com/downloads/win"
  goto missing
)
where node >nul 2>&1
if errorlevel 1 (
  echo [必要] Node.js LTS がありません。
  echo ブラウザで無料の公式インストーラーを開きます。
  start "" "https://nodejs.org/en/download"
  goto missing
)
where gh >nul 2>&1
if errorlevel 1 (
  echo [必要] GitHub CLI がありません。
  echo ブラウザで無料の公式インストーラーを開きます。
  start "" "https://cli.github.com/"
  goto missing
)

echo GitHubの本人認証を確認します。
gh auth status -h github.com >nul 2>&1
if errorlevel 1 (
  echo GitHubの正規ログイン画面を開きます。
  gh auth login -h github.com -p https -w
  if errorlevel 1 goto fail
)

set "OWNER_BRANCH=feat/issue47-unified-sanity-stage-20261214"
set "CMS_ROOT=%LOCALAPPDATA%\MasumiShioharaCMS\site"
if not exist "%LOCALAPPDATA%\MasumiShioharaCMS" mkdir "%LOCALAPPDATA%\MasumiShioharaCMS"
if errorlevel 1 goto fail
if exist "%CMS_ROOT%\.git" goto existing_checkout

echo 管理画面の開発版を本人のPCに取得しています。
gh repo clone masumishiohara/masumishiohara-site "%CMS_ROOT%" -- --single-branch --branch "%OWNER_BRANCH%" --depth 1
if errorlevel 1 goto fail
goto checkout_ready

:existing_checkout
set "HAS_CHANGES="
for /f "delims=" %%A in ('git -C "%CMS_ROOT%" status --porcelain 2^>nul') do set "HAS_CHANGES=1"
if defined HAS_CHANGES (
  echo 安全のため、前回のローカルプログラム変更を上書きしません。
  echo 保存先: %CMS_ROOT%
  echo 作業ブランチはそのまま維持しました。
  goto fail
)
set "BRANCH="
for /f "delims=" %%A in ('git -C "%CMS_ROOT%" branch --show-current') do set "BRANCH=%%A"
if not "%BRANCH%"=="%OWNER_BRANCH%" (
  echo 管理用フォルダーが予定外のGitHubブランチです。
  goto fail
)
echo 管理画面の更新を安全に確認しています。
git -C "%CMS_ROOT%" pull --ff-only origin "%OWNER_BRANCH%"
if errorlevel 1 goto fail

:checkout_ready
if not exist "%CMS_ROOT%\scripts\start-owner-cms.mjs" (
  echo 管理画面の起動ファイルがありません。
  goto fail
)
cd /d "%CMS_ROOT%"
if errorlevel 1 goto fail
node scripts\start-owner-cms.mjs
if errorlevel 1 goto fail
exit /b 0

:missing
echo.
echo 無料の公式ソフトのインストール後に、このcmdをもう一度開いてください。
goto fail

:fail
echo.
echo 管理画面の起動を中断しました。公開サイトに変更はありません。
pause
exit /b 1
