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

# --- Servei OBR (YOLOv8 per detectar cel·les Braille) ---
Set-Location "$PSScriptRoot\obr-service"
if (-not (Test-Path ".venv")) { & $py -m venv .venv }
$vpy = "$PWD\.venv\Scripts\python.exe"
& $vpy -m pip install --upgrade pip
& $vpy -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
& $vpy -m pip install -r requirements.txt

$w = "weights\yolov8_braille.pt"
$sha = "AEB1FE31F75DD9E3860434D4067C7537B1159A407EBC2848156AAD8CDA4ED842"
New-Item -ItemType Directory -Force weights | Out-Null
if (-not (Test-Path $w) -or (Get-FileHash $w -Algorithm SHA256).Hash -ne $sha) {
  Write-Host "Descarregant pesos del model (DotNeuralNet, MIT) ..." -ForegroundColor Yellow
  Invoke-WebRequest "https://raw.githubusercontent.com/snoop2head/DotNeuralNet/main/weights/yolov8_braille.pt" -OutFile $w
}
if ((Get-FileHash $w -Algorithm SHA256).Hash -ne $sha) { throw "Els pesos descarregats no coincideixen amb el hash esperat." }

# --- App web ---
Set-Location $PSScriptRoot
if (-not (Test-Path ".env.local")) { Copy-Item .env.example .env.local }
npm install

# --- Arrencada ---
Start-Process powershell -ArgumentList "-NoExit","-Command","cd '$PSScriptRoot\obr-service'; .\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8001"
Write-Host "`nServei OBR arrencant en una altra finestra (carrega el model, pot trigar uns segons)." -ForegroundColor Green
Write-Host "Obre al mòbil la URL 'Network' que surt a continuació (mateixa Wi-Fi)." -ForegroundColor Green
npm run dev -- --host
