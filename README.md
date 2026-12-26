# income-app

A personal money tracker that installs on a phone's Home Screen and works offline. Log money in and out, keep a list of pre-orders and sales, forecast the year-end balance, and ask Claude about it.

- `index.html`: screens, sums and forecast
- `local.js`: storage on the device, file saving, and calls to the Claude API
- `sw.js`: offline copy. The newest files load by themselves when online
- `vendor/`, `fonts/`: SheetJS (Apache 2.0) for the Excel export, Inter and Outfit (OFL)

**This repo is public and holds no personal data.** Entries, plan and API key stay on the device. Never commit a backup file or an API key.

The Claude tab needs your own key from https://platform.claude.com. It is kept in the browser's storage on that device and sent only to `api.anthropic.com`.

To try it on a computer: `python3 -m http.server`, then open `http://localhost:8000`.
