@echo off
setlocal
cd /d "%~dp0"
echo Starting OMR Exam Studio at http://127.0.0.1:8502
echo App source: %CD%\app.py
echo Keep this window open while using the app. Press Ctrl+C to stop.
echo.
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -m streamlit run app.py --server.address 127.0.0.1 --server.port 8502 --server.headless true
) else if exist "omr-grader\.venv\Scripts\python.exe" (
    "omr-grader\.venv\Scripts\python.exe" -m streamlit run app.py --server.address 127.0.0.1 --server.port 8502 --server.headless true
) else (
    py -3 -m streamlit run app.py --server.address 127.0.0.1 --server.port 8502 --server.headless true
)
echo.
echo The app has stopped. If an error appeared above, copy it when reporting the issue.
pause
