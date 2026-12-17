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

`npm run check` typechecks the project. `npm test` runs the profile gates: income floor, work mode, location, years, title level, starting pay, required credentials, and non-negotiables from the questionnaire.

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

## Measured search

These are synthetic profiles, not customers. Ten fixed interviews, 25 answers each, were scored on 17 December 2026 at 8:12 AM Pacific with the same path Victor uses for a real search (`scoreListing` and `profileGates`). Search words come from that person's interview. A posting is offered only when the composite is at least 70, the title level and starting pay fit the paid years, and the source page is still open and under 45 days old.

The composite weights transferable-skill coverage 35%, cross-functional overlap 10%, seniority 15%, recency 10%, domain 10%, and interest 20%. Interview probability is 0.50 when the composite is 70. A title that usually takes more than a year beyond the paid years, or a starting salary above the ceiling for those years, caps the composite at 55 (interview probability 0.22) and is not offered.

Starting-pay ceiling by paid years:

| Paid years | Highest starting pay still offered |
| --- | --- |
| 0 | $90,000 |
| 1–2 | $120,000 |
| 3–5 | $170,000 |
| 6–9 | $230,000 |
| 10–14 | $320,000 |
| 15 or more | $500,000 |

Title levels used in that gate: lead about 4 years, manager about 5, senior about 6, staff or principal about 8, director about 10, chief or VP about 12. One year short of the title is still considered.

The run considered 153 postings. Eight cleared the bar inside a top three. Zero senior, manager, or director titles were offered to the three profiles with no paid work. Nursing, electrical, and kitchen queries returned no postings from the boards Victor reads. The full text is `bot/lib/intake-search.snapshot.txt`. Recreate it with `npm run intake-search`, and copy the snapshot first if you want to compare a later day. Live URLs change. The unit tests lock the rules, not the URLs.

| Profile | Paid years | Floor | Considered | Offered in the top 3 | Closest result |
| --- | --- | --- | --- | --- | --- |
| Maya Chen, first customer-service job | 0 | $33,000 | 35 | 0 | Customer Care Tax Expert, Toast, composite 74, $25–$31/hour. Held: clearance. |
| Andre Williams, office administration after staying home | 0 | $42,000 | 6 | 1 | Content Reviewer, TELUS Digital, composite 72. Offered. |
| Priya Shah, bootcamp, junior software | 0 | $55,000 | 30 | 0 | NetSuite Developer, Cologix, composite 73, $90,000–$115,000. Held: asks for 4 years. |
| Luis Ortega, software | 3 | $120,000 | 30 | 1 | Software Engineer, Mission Systems, Reliable Robotics, composite 91, $160,000–$200,000. Offered. |
| Helen Okonkwo, bedside nursing | 14 | $85,000 | 0 | 0 | No posting returned. |
| Darren Holt, licensed electrician | 11 | $78,000 | 0 | 0 | No posting returned. |
| Naomi Brooks, accounting | 8 | $70,000 | 4 | 2 | Senior Accountant, Supabase, composite 94, and Serve Robotics, composite 92, $90,000–$110,000. Both offered. |
| Marco Diaz, kitchen | 6 | $52,000 | 0 | 0 | No posting returned. |
| Grace Nguyen, high school science | 17 | $68,000 | 5 | 2 | Data Science Manager, Mercury, composite 80, $200,700–$250,900, and Senior Data Analyst, Keyfactor, composite 78. Both offered. The word "science" carried a classroom profile into those titles. |
| Ruth Callahan, farm equipment sales | 22 | $90,000 | 43 | 2 | Mid-Market Regional Sales Director, Keyfactor, composite 91, and Director, Enterprise Sales, Ironclad, composite 89, $370,000–$440,000. Both offered. |

### Case studies

**No paid work.** Maya is an 18-year-old high school graduate who wants a first on-site counter or clinic job. Victor looked at 35 customer-service postings and offered none. The closest three were hourly or mid-$40,000 roles, held for a clearance, a score of 69, and a 2-year requirement. Andre is moving into office work after twelve years at home, with school hours as a constraint. Of 6 postings, Victor offered one: a US content reviewer at composite 72 and interview probability 0.54. Priya finished a coding bootcamp and has projects but no paid job. Of 30 software postings, the senior and high-start roles were left off. The closest remaining role starts at $90,000 and asks for 4 years, so it was held at composite 73.

**Years that match the title.** Naomi has 8 years closing the books. Senior accountant is treated as a 6-year title, so both Supabase (composite 94, interview probability 0.88) and Serve Robotics ($90,000–$110,000, composite 92) were offered. A third senior accountant role scored 90 and was held because it requires a bachelor's degree her resume does not show. Ruth has 22 years of equipment sales. Director is treated as a 10-year title, and her ceiling is $500,000, so the Ironclad director role at $370,000–$440,000 was offered at composite 89. A lead sales-operations role scored 91 and was held for a bachelor's degree.

**Where the board was empty, and where the match is still loose.** Helen, Darren, and Marco had the right years and floors, and the feeds returned nothing for bedside nurse, electrician, and cook. Grace has 17 classroom years. Her years clear a manager title and a $200,700 start, so Victor offered a data science manager role and a senior data analyst role. That is a vocabulary overlap, not a career match, and it is the gap this run still shows.

### LinkedIn post

Copy from the block below. The names are test profiles.

```text
I have been building Victor, a career assistant that interviews someone one question at a time, keeps a private profile, and only then looks at live jobs.

Before it recommends anything, the posting has to clear a fit score of 70, the title has to match the years of paid work, and the starting pay has to sit inside a ceiling for those years. A page that is closed, older than 45 days, or behind a login is left out. Victor does not scrape LinkedIn, Indeed, or Monster. He reads public feeds and opens the source page.

I ran 10 synthetic profiles through that path on 17 December 2026. Same 25 questions. Careers from a first job to 22 years in farm-equipment sales. 153 postings considered. 8 offers inside a top three.

The rule that mattered: zero paid years cannot be offered a senior, manager, or director title, and cannot be offered a job whose posted pay starts above $90,000. When that rule trips, the score caps at 55 and the interview probability drops to 0.22.

Three profiles had no paid work.

Maya, 18, wants a first customer-service job at a $33,000 floor. Victor read 35 postings and offered none. The closest were hourly customer-care roles, held for a clearance, a score of 69, and a 2-year requirement.

Andre is moving into office work after 12 years at home, floor $42,000. Of 6 postings, one cleared: a US content-reviewer role, score 72, interview probability 0.54.

Priya finished a coding bootcamp and wants junior software, floor $55,000. Of 30 postings, the senior engineering roles were dropped. The closest job that remained starts at $90,000 and asks for 4 years, so it was held at 73.

Where the years matched the title, the offers stayed.

Naomi, 8 years in accounting, was offered two Senior Accountant roles, scores 94 and 92. One of those is posted at $90,000–$110,000. A third scored 90 and was held because it requires a bachelor's degree.

Ruth, 22 years selling equipment to farms, was offered a regional sales director role (score 91) and an enterprise sales director role posted at $370,000–$440,000 (score 89). A lead role that scored 91 was held for a bachelor's degree.

The empty boards are part of the result. Bedside nursing, licensed electrical work, and kitchen jobs returned no postings from the feeds Victor can read.

One miss is still in the numbers. A high school science teacher with 17 years was offered a data science manager role at $200,700–$250,900 because the word "science" overlapped and her years cleared a manager title. Years and pay are gated. Domain overlap is the next gap.

Victor drafts an application only after the person approves it, and nothing counts as submitted until the employer says so.
```

## License

Private project. All rights reserved unless a license file is added.
