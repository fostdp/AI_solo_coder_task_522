@echo off
echo ======================================
echo    滑坡地质灾害预测系统 - 启动脚本
echo ======================================
echo.

echo [1/2] 检查并安装依赖...
if not exist "node_modules" (
    echo 正在安装依赖包...
    call npm install
) else (
    echo 依赖已安装
)

echo.
echo [2/2] 启动服务器...
echo.
echo 服务器启动后，请在浏览器中访问: http://localhost:3000
echo 按 Ctrl+C 可以停止服务器
echo.
pause

node server.js
