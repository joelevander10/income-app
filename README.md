# income-app

A personal money tracker that installs on a phone's Home Screen and works offline. Log money in and out, keep a list of pre-orders and sales, forecast the year-end balance, and ask Claude about it.

- `index.html`: screens, sums and forecast
- `local.js`: storage on the device, and file saving
- `sw.js`: offline copy. The newest files load by themselves when online
- `vendor/`, `fonts/`: SheetJS (Apache 2.0) for the Excel export, Inter and Outfit (OFL)

**This repo is public and holds no personal data.** Entries and plan stay on the device. Never commit a backup file.

The Claude tab needs no API key: it copies your question and data for you to paste into the Claude app, and reads back the changes Claude suggests, which you approve one by one.

To try it on a computer: `python3 -m http.server`, then open `http://localhost:8000`.
