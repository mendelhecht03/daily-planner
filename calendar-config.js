// Calendar settings.
//
// Calendar links (.ics / webcal://) are read straight from the browser when the calendar's server allows it.
// Most big ones (Google, Outlook, iCloud) don't let web pages read them directly, so those links need a small
// proxy: a free Cloudflare Worker that only fetches calendar files for this site (calendar-proxy/worker.js,
// setup in README.md under "Calendars"). While proxy is null, those links show a message suggesting the
// proxy or importing the .ics file instead; imported files and Google Calendar work without it.
//
// window.PLANNER_CAL = { proxy: "https://planner-calendars.YOUR-NAME.workers.dev/" };
window.PLANNER_CAL = { proxy: null };
