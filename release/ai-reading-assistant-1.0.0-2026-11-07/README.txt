AI Reading Assistant 1.0.0
=========================================

HOW TO RUN
----------
1. Install Node.js 18+  ->  https://nodejs.org
2. Windows : double-click  start-windows.bat
   macOS   : double-click  start-macos-linux.command
   Linux   : bash start-macos-linux.command
   (or just:  node serve.mjs)
3. A browser window opens at http://127.0.0.1:5178 automatically.
   Keep this server window open while using the app; closing it stops the app.

WHY NOT JUST OPEN index.html
----------------------------
The app is built as ES modules. Browsers block ES modules over file:// (CORS),
so double-clicking index.html shows a blank page. It must be served over http.

WHERE MY DATA GOES
------------------
Everything (documents, highlights, notes, chats, reading digests) is saved as
plain JSON files in the "records/" folder next to this file - created on first
run. You can open, edit, back it up, or put it in git.

AI SETTINGS
-----------
Fill in your OpenAI-compatible endpoint (base URL / API key / model) in the
gear icon at the top-left of the chat panel. The key is stored in your
browser's localStorage and never leaves your machine except to that endpoint.
No model configured? Turn on "demo mode" in the same dialog to try it offline.

TROUBLESHOOTING
---------------
Port busy      : the server tries 5178, 5179, ... automatically.
                Or set one:  PORT=6000 node serve.mjs
Nothing saves  : check that the server window is still running -
                records are written through it (/api/*).
