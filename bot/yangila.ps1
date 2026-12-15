# Hovli 3D bot: eski botni to'xtatib, GitHub'dan yangi fayllarni yuklab, qayta ishga tushiradi.
$ErrorActionPreference = 'Continue'
$d = 'D:\User\Desktop\hovli-konstruktor'
if (!(Test-Path (Join-Path $d '.env'))) {
  $cand = Get-ChildItem -Path "$env:USERPROFILE\Desktop", 'D:\User\Desktop', 'C:\Users' -Recurse -Depth 3 -Filter 'start.bat' -ErrorAction SilentlyContinue |
    Where-Object { Test-Path (Join-Path $_.DirectoryName '.env') } | Select-Object -First 1
  if ($cand) { $d = $cand.DirectoryName }
}
if (!(Test-Path (Join-Path $d '.env'))) { Write-Host "Bot papkasi topilmadi!" -ForegroundColor Red; Start-Sleep 15; exit }
Write-Host "Bot papkasi: $d" -ForegroundColor Green

# 1) Eski botni to'xtatish
Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like '*start.bat*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-Process python, pythonw -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -like "$d*" } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep 2
Write-Host "Eski bot to'xtatildi."

# 2) Yangi fayllarni yuklash (.env va bot.db ga tegilmaydi)
$u = 'https://raw.githubusercontent.com/sunnatilla2003/hovlikonstruktor/main/bot/'
foreach ($f in 'start.bat', 'bot.py', 'config.py', 'requirements.txt') {
  try {
    Invoke-WebRequest -UseBasicParsing -Uri ($u + $f + '?t=' + (Get-Random)) -OutFile (Join-Path $d $f)
    Write-Host "  $f yangilandi"
  } catch { Write-Host "  $f yuklanmadi: $($_.Exception.Message)" -ForegroundColor Yellow }
}

# 3) Botni qayta ishga tushirish
Start-Process -FilePath (Join-Path $d 'start.bat') -WorkingDirectory $d
Write-Host "Tayyor! Bot qayta ishga tushdi. Bu oyna o'zi yopiladi." -ForegroundColor Green
Start-Sleep 6
