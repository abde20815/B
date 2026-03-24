# ANCFCC PRO — منصة الإنهاء الطبوغرافي

## Project Overview
A Python Eel-based web application for Moroccan topographic engineers to audit, stamp, convert, and manage survey project files. The UI is in Arabic (RTL) and the backend is in Python.

## Architecture
- **Frontend**: HTML/CSS/JS served by Eel from the `web/` directory
- **Backend**: Python with Eel WebSocket server on port 5000
- **Engine**: `ancfcc_engine.py` — core business logic for file operations
- **Tools**: `tools/` — individual tool modules (audit, stamper, PV, KGO, converter, splitter, DXF, support)

## Tech Stack
- Python 3.12
- [Eel](https://github.com/python-eel/Eel) — Python/JS bridge serving web UI
- PyMuPDF (fitz) — PDF rendering and manipulation
- Vanilla HTML/CSS/JS frontend with Cairo/Tajawal Arabic fonts
- RTL layout (Arabic interface)

## Key Files
| File | Purpose |
|------|---------|
| `main.py` | App entry point, Eel server on 0.0.0.0:5000, all `@eel.expose` functions |
| `ancfcc_engine.py` | Core engine: file audit, PDF stamping, PV processing, office conversion |
| `web/index.html` | Main SPA UI (RTL Arabic) with all tool pages, modals |
| `web/css/main.css` | CSS entry point importing all modules |
| `web/css/enhancements.css` | v2.5 — comprehensive UI/UX improvements |
| `web/js/core.js` | Frontend state, logging, Eel connection |
| `web/js/engine.js` | Folder picking, localStorage path persistence, tool execution |
| `web/js/ui-enhancements.js` | Progress bar, session stats, modals, animated counters |
| `web/js/init.js` | DOM init: tilt, ripple, scroll-to-top, log empty state, tool intros |
| `web/js/navigation.js` | SPA navigation + backToMissingReport |
| `tools/` | Individual tool modules called from main.py |
| `core/` | History and config modules |

## UI/UX Enhancements (v2.5)
- **Top progress bar** — shows during any tool run, gradient animation
- **Session stats bar** — tracks runs/success/error count per session
- **Keyboard shortcuts modal** — ? key, lists all shortcuts
- **Coming Soon modal** — TBC/AUTOCAD nav links show rich modal with description
- **Quick access chips** — hero section fast-navigate to top 4 tools
- **Animated counters** — hero stats count up on scroll into view (24/7 is static)
- **localStorage persistence** — project path saved and restored on next launch
- **Log copy button** — copies log to clipboard with "✓ تم" feedback
- **Card watermark numbers** — 01..07 injected via JS, colored on hover
- **Card accent lines** — always visible at 22% opacity, 100% on hover
- **Per-card hover glow** — each card has its unique color glow
- **RTL log animation** — fixed direction (translateX+6px)
- **backToMissingReport()** — fixed missing function, redirects to audit tool
- **futureToolNotice** — modal version in ui-enhancements.js; removed duplicate from init.js

## Windows-Specific Features
The following features require Windows and are gracefully disabled on Linux:
- Office document conversion (Word/Excel to PDF via COM automation)
- Acme CAD launcher
- KGO ToRinex integration (Windows executable)
- Folder dialog via tkinter (file picking is unsupported in browser mode)

## Running the App
The app runs via the "Start application" workflow:
```
python3 main.py
```
Eel starts a web server on `0.0.0.0:5000`. Open the browser to see the dashboard.

## JS Loading Order (important)
`core.js` → `engine.js` → `missing.js` → `stamper.js` → `splitter.js` → `navigation.js` → `sequential.js` → **`ui-enhancements.js`** → `init.js`

ui-enhancements.js defines `futureToolNotice` (modal version) which runs at module eval time.
init.js must NOT redefine `futureToolNotice` (it was removed).

## Deployment
- Target: VM (always-running, WebSocket connections required)
- Run: `python3 main.py`
