# Cron Explainer

Paste a cron expression and read what it means in plain English, see the next eight run times, and build a schedule from simple menus. Made for GitHub Actions workflows and server crontabs, with Gulf time zones built in.

**Live demo:** https://itsmefaijas.github.io/cron-explainer/

## Features

- Standard 5-field cron: lists, ranges, steps, month and weekday names, `7` as Sunday, `@daily`, `@hourly`, `@weekly`, `@monthly`, `@yearly`
- Clear error messages for out-of-range or malformed fields
- Next runs, with the cron zone (UTC, UTC+4 Gulf, UTC+3, India, device) separate from the display zone, so you can see GitHub Actions UTC schedules in local time
- Classic day-of-month OR day-of-week rule when both are set
- Builder: every day, Sunday–Thursday, Monday–Friday, weekly, monthly, hourly, every N minutes
- Shareable link: `?cron=…`

## Use it in code

```js
const Cron = require('./cron.js');
Cron.explain('*/10 9-17 * * 1-5'); // "Every 10 minutes, between 09:00 and 17:59, on Monday to Friday."
Cron.next(Cron.parse('0 9 * * *'), Date.now(), 3, 240); // next 3 runs at 09:00 Gulf time, as UTC ms
```

## Run locally

Open `index.html`. Tests: `node --test` (Node 18+).

## License

MIT © Faijas Thacharakkal
