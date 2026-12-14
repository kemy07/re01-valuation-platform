@echo off
chcp 65001 >nul
title منظومة التقييم العقاري الذكي (RE-01) — تشغيل محلي أوفلاين
cd /d "%~dp0"
echo ============================================================
echo   منظومة التقييم العقاري الذكي (RE-01) — وضع الأوفلاين
echo   وزارة المالية · التحليل والتقييم العقاري الذكي
echo ============================================================
echo.

echo [1/3] إيقاف أي نسخة قديمة على المنفذ 4100...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":4100 " ^| findstr "LISTENING"') do (
  taskkill /PID %%a /F >nul 2>&1
)

if not exist "dist\client\index.html" (
  echo [2/3] جاري بناء نسخة الواجهة المحلية...
  call npm.cmd run build
) else (
  echo [2/3] نسخة الواجهة المحلية جاهزة.
)

echo [3/3] تشغيل الخادم المحدث على http://localhost:4100 ...
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start "" http://localhost:4100"
call npm.cmd start
pause
