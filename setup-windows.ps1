# DotScan: instal·la dependències i arrenca tot a Windows (PowerShell).
# Ús, des de la carpeta dotscan:   powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
}
function Need($cmd, $wingetId) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    Write-Host "Instal·lant $wingetId ..." -ForegroundColor Yellow
    winget install --id $wingetId -e --silent --accept-package-agreements --accept-source-agreements
    Refresh-Path
  }
}

if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
  throw "No trobo winget. Actualitza 'Instal·lador d'aplicacions' des de Microsoft Store i torna-ho a provar."
}

Need "git" "Git.Git"
Need "node" "OpenJS.NodeJS.LTS"

# Python 3.10 (Angelina necessita llibreries antigues)
$py = "$env:LOCALAPPDATA\Programs\Python\Python310\python.exe"
if (-not (Test-Path $py)) {
  Write-Host "Instal·lant Python 3.10 ..." -ForegroundColor Yellow
  winget install --id Python.Python.3.10 -e --silent --accept-package-agreements --accept-source-agreements
}
if (-not (Test-Path $py)) { throw "No trobo Python 3.10 a $py" }
Refresh-Path

# --- Servei OBR ---
Set-Location "$PSScriptRoot\obr-service"
if (-not (Test-Path ".venv")) { & $py -m venv .venv }
$vpy = "$PWD\.venv\Scripts\python.exe"
& $vpy -m pip install --upgrade pip
& $vpy -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
# albumentations 0.4.5 es compila amb setuptools antic (les versions noves no tenen pkg_resources)
& $vpy -m pip install "setuptools<70" wheel
& $vpy -m pip install --no-build-isolation albumentations==0.4.5
& $vpy -m pip install -r requirements.txt

if (-not (Test-Path "AngelinaReader\.git")) {
  git clone --recursive --depth 1 https://github.com/IlyaOvodov/AngelinaReader.git AngelinaReader
}
$w = "AngelinaReader\weights\model.t7"
if (-not (Test-Path $w) -or (Get-Item $w).Length -eq 0) {
  Write-Host "Descarregant pesos del model ..." -ForegroundColor Yellow
  $urls = @(
    "http://ovdv.ru/files/retina_chars_eced60.clr.008",
    "http://angelina-reader.ovdv.ru/retina_chars_eced60.clr.008"
  )
  foreach ($u in $urls) {
    try { Invoke-WebRequest $u -OutFile $w; if ((Get-Item $w).Length -gt 1MB) { break } } catch { Write-Host "  no disponible: $u" }
    Remove-Item $w -ErrorAction SilentlyContinue
  }
}
if (-not (Test-Path $w)) {
  Write-Host "`nNO s'han pogut descarregar els pesos del model." -ForegroundColor Red
  Write-Host "Copia el fitxer del model a: $PSScriptRoot\obr-service\$w" -ForegroundColor Red
  Write-Host "(l'app s'arrencarà igualment, però el servei OBR donarà 503 fins que hi sigui)`n" -ForegroundColor Red
}

# --- App web ---
Set-Location $PSScriptRoot
if (-not (Test-Path ".env.local")) { Copy-Item .env.example .env.local }
npm install

# --- Arrencada ---
Start-Process powershell -ArgumentList "-NoExit","-Command","cd '$PSScriptRoot\obr-service'; .\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8001"
Write-Host "`nServei OBR arrencant en una altra finestra (carrega el model, pot trigar uns segons)." -ForegroundColor Green
Write-Host "Obre al mòbil la URL 'Network' que surt a continuació (mateixa Wi-Fi)." -ForegroundColor Green
npm run dev -- --host
