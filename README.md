# Victor — AI Career Butler

Victor is a local career assistant. He interviews you one question at a time, keeps a private profile, searches live job listings, and prepares an application only after you approve it.

The playground address is the project folder name, printed when Victor starts. For this checkout it is [http://127.0.0.1:3000/Victor--AI-Career-Butler/playground](http://127.0.0.1:3000/Victor--AI-Career-Butler/playground). The home page at [http://127.0.0.1:3000/](http://127.0.0.1:3000/) links to it.

## What Victor does

1. **Interview.** Twenty-five questions, one at a time, covering interests, work style, values, strengths, energy, environment, income, and non-negotiables.
2. **Profile.** After the last answer he synthesizes a career profile and waits. Use Upload resume on the playground for a PDF, Word, or text file. Pasting the text still works.
3. **Paths.** He suggests direct pivots and short-ramp pivots, with search titles and a labeled US market band.
4. **Search.** On a schedule, and when you ask, he looks for listings, opens the posting page, and keeps a job only when that page still looks active.
5. **Applications.** He can draft a tailored resume and cover letter. Nothing is treated as authorized until you confirm it, and nothing is treated as submitted until the employer confirms it.

## Job sources

Configured feeds and boards:

- Jobicy, Remotive, Remote OK, We Work Remotely, and Himalayas
- USAJobs, when `USAJOBS_API_KEY` and `USAJOBS_EMAIL` are set

A lead from an aggregator is kept only when Victor can open the employer’s own application page. Indeed, LinkedIn, Monster, and the other large consumer boards do not offer a public listing feed, so they are logged as unavailable rather than scraped.

Which roles are searched comes from the signed-in person's questionnaire and the three fields they saved. The rules are in [`skills/`](skills/): [`search-rules.md`](skills/search-rules.md), [`form-rules.md`](skills/form-rules.md), and [`job-application-agent.md`](skills/job-application-agent.md). Scoring lives in [`bot/lib/fit.ts`](bot/lib/fit.ts). Profile gates live in [`bot/lib/screen.ts`](bot/lib/screen.ts).

## Sign-in and privacy

Testing does not ask for Google or Microsoft. The questionnaire is stored on the local test record. The sign-in routes remain in the project. Set `SIGN_IN_REQUIRED` in `bot/lib/records.ts` to `true` when a verified email should be required again. Only addresses in `VICTOR_USERS` can store a profile once that flag is on.

Resumes, interview answers, and saved matches are encrypted in local storage with `VICTOR_DATA_KEY`. Notion receives job rows and the owner email, not the resume. Session files stay on this machine under `%LOCALAPPDATA%\Victor`.

## Schedule

While the Victor window is open, a scan runs every four hours. The scheduler stores cron in UTC (`0 */4 * * *`). In Pacific standard time that is 12:00am, 4:00am, 8:00am, 12:00pm, 4:00pm, and 8:00pm. Pacific daylight time shifts those clock hours by one.

If nothing new qualifies, the scan says `No new recommendations.` A scheduled scan does not draft or authorize an application.

## Requirements

- Node.js 22.13 or newer
- A Cursor credential for model turns (`agent-sdk login` on this machine)
- Windows, if you use the desktop shortcut

## Setup

```bash
cd victor
npm install
copy .env.example .env.local
```

Fill in `.env.local`. Do not commit it.

| Variable | Purpose |
| --- | --- |
| `VICTOR_DATA_KEY` | 32-byte base64 key. Victor creates one in `.env.local` the first time it stores an interview or a resume. |
| `VICTOR_USERS` | Comma-separated emails allowed to sign in. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google sign-in. |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` | Microsoft sign-in. |
| `NOTION_TOKEN` | Optional. Notion integration used to record matching jobs. |
| `NOTION_DATABASE_ID` | Optional. Existing database. Victor can create one on first connect. |
| `USAJOBS_API_KEY` / `USAJOBS_EMAIL` | Optional. Free federal job search. The email is the one registered on the key. |

Google and Microsoft need this redirect URI on the OAuth client:

```text
http://127.0.0.1:3000/<project-folder>/v1/channels/account/callback
```

Use a **Web application** client. Leave JavaScript origins empty.

Start Victor:

```bash
npm run dev
```

Place Victor on the desktop once, from the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File "Victor - Career Butler\Install-Desktop-Shortcut.ps1"
```

That creates a Victor shortcut on the desktop, with `Victor - Career Butler/victor.ico`. Opening it runs `Victor - Career Butler/Victor.cmd` and then the playground. Leave that window open. Closing it stops the assistant and the scheduled scan.

Open the playground, say you’re ready, and answer the questions one at a time. Sign-in is not required during this test.

## Checks

```bash
npm run check
npm test
```

`npm run check` typechecks the project. `npm test` runs the profile gates: income floor, work mode, location, years, required credentials, and non-negotiables from the questionnaire.

## Layout

```text
bot/agent.ts            Agent definition
bot/instructions.md     How Victor behaves
bot/tools/              Profile, search, Notion, and application tools
bot/lib/fit.ts         Composite score from the questionnaire
bot/lib/screen.ts       Profile gates: pay, location, years, credentials, non-negotiables
bot/lib/scan.ts         Scheduled search across the saved titles
skills/                 search-rules.md, form-rules.md, job-application-agent.md
bot/schedules/          Four-hour job scan
bot/channels/           Sign-in routes
evals/                  Smoke eval
Victor - Career Butler/ Windows launcher
```

## License

Private project. All rights reserved unless a license file is added.
