@echo off
setlocal EnableExtensions
set "MAIN_DIR=%~dp0"
if "%MAIN_DIR:~-1%"=="\" set "MAIN_DIR=%MAIN_DIR:~0,-1%"
cd /d "%MAIN_DIR%"

:: Paste your Google Drive for Desktop folder path below to auto-upload every build.
:: Example: set "GDRIVE_DIR=G:\My Drive\Wicksy Darts"
set "GDRIVE_DIR="

:: Optional: Free direct-download updates via GitHub Releases (enables in-app Update popup).
:: Example: set "GITHUB_REPO=yourname/wicksy-darts-releases"
set "GITHUB_REPO="

echo ========================================
echo   Wicksy Darts - Auto Update ^& APK Build
echo ========================================
echo.

set "ZIP_FILE=%~1"
if "%ZIP_FILE%"=="" (
    for /f "usebackq delims=" %%Z in (`powershell -NoProfile -Command "$z = Get-ChildItem -LiteralPath $env:MAIN_DIR -Filter *.zip -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if ($z) { $z.FullName }"`) do set "ZIP_FILE=%%Z"
)

if "%ZIP_FILE%"=="" (
    echo No .zip file found in this folder - rebuilding current files...
    echo ^(Tip: Drop a downloaded .zip in this folder OR drag it onto run.bat^)
    echo.
    goto :BUILD
)

echo Using zip: "%ZIP_FILE%"
set "TMP_DIR=%TEMP%\wicksy_update_tmp"
if exist "%TMP_DIR%" rmdir /s /q "%TMP_DIR%"
mkdir "%TMP_DIR%"

echo [1/7] Extracting zip...
powershell -NoProfile -Command "Expand-Archive -LiteralPath $env:ZIP_FILE -DestinationPath $env:TMP_DIR -Force"
if errorlevel 1 (
    echo ERROR: Failed to extract zip file.
    pause
    exit /b 1
)

set "SRC_ROOT="
for /f "usebackq delims=" %%R in (`powershell -NoProfile -Command "$t = $env:TMP_DIR; if (Test-Path -LiteralPath (Join-Path $t 'index.html')) { $t } else { $f = Get-ChildItem -LiteralPath $t -Filter 'index.html' -Recurse -File | Select-Object -First 1; if ($f) { $f.DirectoryName } }"`) do set "SRC_ROOT=%%R"

if "%SRC_ROOT%"=="" (
    echo ERROR: Could not find index.html inside the zip.
    rmdir /s /q "%TMP_DIR%" 2>nul
    pause
    exit /b 1
)

echo [2/7] Updating web source files ^(keeping android ^& Capacitor safe^)...
if exist "%SRC_ROOT%\src" (
    if exist "%MAIN_DIR%\src" rmdir /s /q "%MAIN_DIR%\src"
    xcopy "%SRC_ROOT%\src" "%MAIN_DIR%\src\" /e /i /y /q >nul
    if errorlevel 1 (
        echo ERROR: Failed to copy src folder.
        rmdir /s /q "%TMP_DIR%" 2>nul
        pause
        exit /b 1
    )
)

if exist "%SRC_ROOT%\public" (
    if exist "%MAIN_DIR%\public" rmdir /s /q "%MAIN_DIR%\public"
    xcopy "%SRC_ROOT%\public" "%MAIN_DIR%\public\" /e /i /y /q >nul
    if errorlevel 1 (
        echo ERROR: Failed to copy public folder.
        rmdir /s /q "%TMP_DIR%" 2>nul
        pause
        exit /b 1
    )
)

for %%F in (index.html vite.config.ts tsconfig.json firebase-applet-config.json firestore.rules metadata.json server.ts) do (
    if exist "%SRC_ROOT%\%%F" copy /y "%SRC_ROOT%\%%F" "%MAIN_DIR%\%%F" >nul
)

echo [3/7] Checking dependencies ^(preserving @capacitor/* packages^)...
set "NEED_INSTALL=0"
if exist "%SRC_ROOT%\package.json" (
    for /f "usebackq delims=" %%M in (`powershell -NoProfile -Command "$src = Get-Content -LiteralPath (Join-Path $env:SRC_ROOT 'package.json') -Raw | ConvertFrom-Json; $dstPath = Join-Path $env:MAIN_DIR 'package.json'; $dst = Get-Content -LiteralPath $dstPath -Raw | ConvertFrom-Json; $changed = $false; foreach ($sec in @('dependencies','devDependencies')) { if ($src.$sec) { if (-not $dst.$sec) { $dst | Add-Member -NotePropertyName $sec -NotePropertyValue ([PSCustomObject]@{}) }; foreach ($p in $src.$sec.PSObject.Properties) { $name = $p.Name; $val = $p.Value; if ($name -like '@capacitor/*' -and $dst.$sec.$name) { continue }; $cur = $dst.$sec.PSObject.Properties[$name]; if (-not $cur -or $cur.Value -ne $val) { $dst.$sec | Add-Member -NotePropertyName $name -NotePropertyValue $val -Force; $changed = $true } } } }; if ($changed) { $utf8 = New-Object System.Text.UTF8Encoding($false); [System.IO.File]::WriteAllText($dstPath, ($dst | ConvertTo-Json -Depth 10), $utf8); '1' } else { '0' }"`) do set "NEED_INSTALL=%%M"
)

rmdir /s /q "%TMP_DIR%" 2>nul
if exist "%ZIP_FILE%" (
    del /f /q "%ZIP_FILE%" >nul 2>nul
    if exist "%ZIP_FILE%" (
        echo WARNING: Could not delete zip file: "%ZIP_FILE%"
    ) else (
        echo Deleted zip file: "%ZIP_FILE%"
    )
)

if "%NEED_INSTALL%"=="1" (
    echo New dependencies detected - running npm install...
    call npm install
    if errorlevel 1 (
        echo ERROR: npm install failed.
        pause
        exit /b 1
    )
)

:BUILD
set "NEXT_VER_NAME=0.14"
set "NEXT_CODE=14"
set "GRADLE_FILE="
if exist "%MAIN_DIR%\android\app\build.gradle" set "GRADLE_FILE=%MAIN_DIR%\android\app\build.gradle"
if "%GRADLE_FILE%"=="" if exist "%MAIN_DIR%\android\app\build.gradle.kts" set "GRADLE_FILE=%MAIN_DIR%\android\app\build.gradle.kts"

if "%GRADLE_FILE%"=="" (
    echo Using default version v%NEXT_VER_NAME% ^(build %NEXT_CODE%^)
    goto :WRITE_APP_VERSION
)

for /f "usebackq tokens=1,2 delims=," %%A in (`powershell -NoProfile -Command "$p = $env:GRADLE_FILE; $c = Get-Content -LiteralPath $p -Raw; $code = 14; $name = '0.14'; $wasBroken = $false; if ($c -match 'versionName\d+(\s*=\s*|\s*)') { $fixSep = $Matches[1]; if (-not $fixSep) { $fixSep = ' ' }; $c = ([regex]'versionName\d+(\s*=\s*|\s*)').Replace($c, ('versionName' + $fixSep), 1); $wasBroken = $true }; if ($c -match 'versionCode(\s*=\s*|\s+)(\d+)') { $codeSep = $Matches[1]; $code = [int]$Matches[2] + 1; $rep = 'versionCode' + $codeSep + $code; $c = ([regex]'versionCode(\s*=\s*|\s+)\d+').Replace($c, $rep, 1) }; if ($c -match 'versionName(\s*=\s*|\s+)[\x22\x27]([^\x22\x27]+)[\x22\x27]') { $sep = $Matches[1]; $cur = $Matches[2]; if ($wasBroken) { $name = $cur } elseif ($cur -match '^0\.(\d+)$' -and [int]$Matches[1] -ge 14) { $name = '0.' + ([int]$Matches[1] + 1) } else { $name = '0.14' }; $q = [char]34; $repName = 'versionName' + $sep + $q + $name + $q; $c = ([regex]'versionName(\s*=\s*|\s+)[\x22\x27][^\x22\x27]+[\x22\x27]').Replace($c, $repName, 1) }; $utf8 = New-Object System.Text.UTF8Encoding($false); [System.IO.File]::WriteAllText($p, $c, $utf8); $name + ',' + $code"`) do (
    set "NEXT_VER_NAME=%%A"
    set "NEXT_CODE=%%B"
)
echo Bumped app version to v%NEXT_VER_NAME% ^(Android versionCode %NEXT_CODE%^)

:WRITE_APP_VERSION
powershell -NoProfile -Command "$vp = Join-Path $env:MAIN_DIR 'src\appVersion.ts'; $repo = ($env:GITHUB_REPO + '').Trim().Replace('\','/'); $txt = \"// Auto-updated by run.bat before each Android APK build.`nexport const APP_VERSION = '$env:NEXT_VER_NAME';`nexport const APP_BUILD_VERSION = $env:NEXT_CODE;`nexport const DEFAULT_GITHUB_REPO = '$repo';`n\"; $utf8 = New-Object System.Text.UTF8Encoding($false); [System.IO.File]::WriteAllText($vp, $txt, $utf8)"

echo [4/7] Building web app...
call npm run build
if errorlevel 1 (
    echo ERROR: Web build failed.
    pause
    exit /b 1
)

echo [5/7] Syncing to Android...
call npx cap sync android
if errorlevel 1 (
    echo ERROR: Capacitor sync failed.
    pause
    exit /b 1
)

echo [6/7] Compiling APK...
cd /d "%MAIN_DIR%\android"
call gradlew.bat assembleDebug
if errorlevel 1 (
    echo ERROR: Gradle build failed.
    pause
    exit /b 1
)

echo [7/7] Preparing "Wicksy Darts.apk"...
set "APK_DIR=%MAIN_DIR%\android\app\build\outputs\apk\debug"
set "APK_SRC=%APK_DIR%\app-debug.apk"
set "APK_NAMED=%APK_DIR%\Wicksy Darts.apk"

if not exist "%APK_SRC%" (
    echo ERROR: Could not find app-debug.apk after build.
    pause
    exit /b 1
)

copy /y "%APK_SRC%" "%APK_NAMED%" >nul

if "%GDRIVE_DIR%"=="" (
    echo ^(Tip: Set GDRIVE_DIR at the top of run.bat to auto-copy to Google Drive^)
) else (
    if not exist "%GDRIVE_DIR%" mkdir "%GDRIVE_DIR%" 2>nul
    if exist "%GDRIVE_DIR%" (
        copy /y "%APK_NAMED%" "%GDRIVE_DIR%\Wicksy Darts.apk" >nul
        if errorlevel 1 (
            echo WARNING: Failed to copy APK to Google Drive folder: "%GDRIVE_DIR%"
        ) else (
            echo Uploaded to Google Drive folder: "%GDRIVE_DIR%\Wicksy Darts.apk"
        )
    ) else (
        echo WARNING: Google Drive folder not reachable: "%GDRIVE_DIR%"
        echo Make sure Google Drive for Desktop is running.
    )
)

if not "%GITHUB_REPO%"=="" (
    if "%NEXT_VER_NAME%"=="" set "NEXT_VER_NAME=0.14"
    where gh >nul 2>nul
    if errorlevel 1 (
        echo WARNING: GitHub CLI ^(gh^) not found. Install once with: winget install GitHub.cli
        echo Then run: gh auth login
    ) else (
        echo Publishing v%NEXT_VER_NAME% to GitHub Releases ^(%GITHUB_REPO%^)...
        gh release create "v%NEXT_VER_NAME%" "%APK_NAMED%" --repo "%GITHUB_REPO%" --title "Wicksy Darts v%NEXT_VER_NAME%" --notes "New Wicksy Darts APK update (v%NEXT_VER_NAME%)." --latest
        if errorlevel 1 (
            echo WARNING: GitHub Release upload failed. Check that gh auth login succeeded and %GITHUB_REPO% exists.
        ) else (
            echo Published direct-download update v%NEXT_VER_NAME% to GitHub Releases!
        )
    )
)

echo.
echo Done! APK saved to "%APK_NAMED%"
pause
