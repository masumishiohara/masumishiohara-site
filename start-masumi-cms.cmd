@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Masumi Shiohara - Private Local CMS
echo [CMS] Windows launcher v2 - local editing only
echo [CMS] Keep this window open while editing.
echo.

set "STEP=Check Windows profile"
if not defined LOCALAPPDATA goto fail
set "OWNER_BRANCH=feat/issue47-unified-sanity-stage-20261214"
set "CMS_HOME=%LOCALAPPDATA%\MasumiShioharaCMS"
set "CMS_ROOT=%CMS_HOME%\site"

set "STEP=Find Git for Windows"
where.exe git.exe >nul 2>&1
if errorlevel 1 goto missing_git
set "STEP=Find Node.js LTS"
where.exe node.exe >nul 2>&1
if errorlevel 1 goto missing_node
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"
if errorlevel 1 goto missing_node
set "STEP=Find GitHub CLI"
where.exe gh.exe >nul 2>&1
if errorlevel 1 goto missing_gh

set "STEP=Sign in to GitHub"
echo [CMS] Checking GitHub sign-in...
gh.exe auth status -h github.com >nul 2>&1
if not errorlevel 1 goto signed_in
echo [CMS] Sign in using the official GitHub browser page.
gh.exe auth login -h github.com -p https -w
if errorlevel 1 goto fail

:signed_in
set "STEP=Prepare the local CMS folder"
if exist "%CMS_HOME%\." goto check_site
mkdir "%CMS_HOME%"
if errorlevel 1 goto fail

:check_site
if exist "%CMS_ROOT%\.git" goto existing_checkout
set "STEP=Download the CMS development branch"
echo [CMS] Downloading the editor...
gh.exe repo clone masumishiohara/masumishiohara-site "%CMS_ROOT%" -- --single-branch --branch "%OWNER_BRANCH%" --depth 1
if errorlevel 1 goto fail
goto checkout_ready

:existing_checkout
set "STEP=Check the existing CMS folder"
cd /d "%CMS_ROOT%"
if errorlevel 1 goto fail
git.exe status --porcelain >nul
if errorlevel 1 goto fail
for /f "delims=" %%A in ('git.exe status --porcelain') do goto changed
set "BRANCH="
for /f "delims=" %%A in ('git.exe branch --show-current') do set "BRANCH=%%A"
if not "%BRANCH%"=="%OWNER_BRANCH%" goto wrong_branch
set "STEP=Update the CMS development branch"
echo [CMS] Checking for updates...
git.exe pull --ff-only origin "%OWNER_BRANCH%"
if errorlevel 1 goto fail

:checkout_ready
set "STEP=Open the CMS folder"
cd /d "%CMS_ROOT%"
if errorlevel 1 goto fail
set "STEP=Find scripts\start-owner-cms.mjs"
if not exist "scripts\start-owner-cms.mjs" goto fail
set "STEP=Verify the owner and start the local editor"
echo [CMS] Starting the owner-only editor...
node.exe scripts\start-owner-cms.mjs
set "NODE_RESULT=%ERRORLEVEL%"
if not "%NODE_RESULT%"=="0" goto node_failed
echo [CMS] The local editor has stopped.
goto wait_close

:missing_git
echo [ERROR] Git for Windows is required. https://git-scm.com/downloads/win
goto fail

:missing_node
echo [ERROR] Node.js LTS version 20 or later is required. https://nodejs.org/en/download
goto fail

:missing_gh
echo [ERROR] GitHub CLI is required. https://cli.github.com/
goto fail

:changed
echo [ERROR] Local program changes found. No files were overwritten.
goto fail

:wrong_branch
echo [ERROR] Unexpected Git branch. No update was attempted.
goto fail

:node_failed
echo [ERROR] Node.js exit code %NODE_RESULT%. See the message above.

:fail
echo.
echo [ERROR] Failed step - %STEP%
echo [CMS] Startup stopped. No publication was requested.
echo [CMS] Press any key to close this window.
pause >nul
exit /b 1

:wait_close
echo [CMS] Press any key to close this window.
pause >nul
exit /b 0
