Write-Host "Starting Build Process..." -ForegroundColor Green

# --- AUTO-FIX: FIND JAVA ---
$possibleJavaPaths = @(
    "C:\Program Files\Android\Android Studio\jbr",
    "C:\Program Files\Android\Android Studio\jre",
    "C:\Program Files\Android\Android Studio1\jbr",
    "C:\Program Files\Android\Android Studio1\jre"
)

$javaFound = $false

foreach ($path in $possibleJavaPaths) {
    if (Test-Path $path) {
        $env:JAVA_HOME = $path
        $env:PATH = "$path\bin;" + $env:PATH
        Write-Host "Found Java at: $path" -ForegroundColor Gray
        $javaFound = $true
        break
    }
}

if (-not $javaFound) {
    if (-not $env:JAVA_HOME) {
        Write-Error "Could not find Java inside Android Studio paths."
        exit
    }
}

# --- Step 1: Install Dependencies ---
Write-Host "Step 1: Installing dependencies..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) { Write-Error "npm install failed"; exit }

# --- Step 2: Build Web Assets ---
Write-Host "Step 2: Building web assets..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { Write-Error "Build failed"; exit }

# --- Step 3: Sync to Native ---
Write-Host "Step 3: Syncing with Capacitor..." -ForegroundColor Cyan
npx cap sync
if ($LASTEXITCODE -ne 0) { Write-Error "Sync failed"; exit }

# --- Step 4: Check Studio & Build ---
$studioProcess = Get-Process "studio64" -ErrorAction SilentlyContinue

if (-not $studioProcess) {
    Write-Host "Step 4: Android Studio is closed. Opening it now..." -ForegroundColor Yellow
    npx cap open android
    
    # We wait a bit to let Studio start up so it doesn't fight over file locks immediately
    Write-Host "Waiting 15 seconds for Studio to initialize..." -ForegroundColor Gray
    Start-Sleep -Seconds 15
}
else {
    Write-Host "Step 4: Android Studio is already open." -ForegroundColor Gray
}

# --- Step 5: Always Build the APK ---
Write-Host "Step 5: Generating APK in background (via Gradle)..." -ForegroundColor Cyan

# Move into the android folder
Push-Location android 

# Run the build command
.\gradlew.bat assembleDebug

if ($LASTEXITCODE -ne 0) { 
    Pop-Location
    Write-Error "Gradle build failed"
    exit 
}

# Go back to main folder
Pop-Location 

Write-Host "APK Generated Successfully!" -ForegroundColor Green

Write-Host "Opening APK folder..."
Invoke-Item "android\app\build\outputs\apk\debug\"

Write-Host "DONE!" -ForegroundColor Green