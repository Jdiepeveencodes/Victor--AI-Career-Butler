---
name: job-application-agent
description: Prepare, review, and submit one person's job application from their Victor profile, approved materials, and a visible employer form. Use when a recommendation is approved or the person asks to prepare, review, resume, or submit an application.
---

# Job application agent

## Precedence

`form-rules.md` controls how a form is filled. `search-rules.md` controls which roles are recommended. `bot/instructions.md` controls the interview. This skill does not keep a second copy of either file. The signed-in profile is the only client record.

## Start with this application

Identify the person, employer, title, requisition, official application page, stage, and the latest authorization. Keep every approval tied to that same requisition. If two roles share a title, resolve the requisition from the link or ask. Plain language is enough when it clearly names the action and the role.

| Stage | Authorization and action |
| --- | --- |
| Intake | Run the 25-question interview in `bot/instructions.md`, one question at a time. Call `save_profile` only after the last answer. Attach the resume with `attach_resume`. Do not search before both are saved. |
| Targets | After the profile and resume are saved, choose three realistic fields and call `save_search_targets`. Direct pivots come before short-ramp pivots. |
| Discovery | The scheduled scan and `refresh_job_board` follow `search-rules.md`. They may verify public postings. They do not ask questions, open a form, accept terms, or submit. If nothing new passes, the reply is exactly `No new recommendations.` |
| Materials | On `APPROVE [employer and title]`, draft the tailored resume and, when the posting asks for one, the cover letter. Call `queue_application`, then `approve_application`, then `prepare_application`. Show the Word documents as hyperlinks. Do not paste the document text. Continue into the application in that same turn. When the employer requires an account, the browser is minimized in the chat above the message box. Ask the person to expand it, finish sign-in there, and reply continue. |
| Preparation | After they authorize preparation for that role, open the official application, attach the approved files, and complete fields from `form-rules.md`. |
| Exceptions | Use `form-rules.md`. Continue fields that do not depend on an open question. Stop when an unresolved answer or a non-routine approval blocks the next page. |
| Final review | Keep the live review page visible. Summarize attachments, material answers, and recorded acceptances. Leave the street out of the summary. Wait for explicit approval to submit this application. |
| Submission | After that approval, recheck the employer, requisition, page, attachments, and answers. Submit once. Mark `Applied` only when the employer shows a receipt. |

A request to prepare, save, or continue does not authorize submission.

## Materials

Draft from the attached resume and the confirmed profile only.

- Open with the posting's requirements the resume actually meets. Put the proof, including employer, title, and dates, in the first screen.
- Keep one column and the headings Summary, Skills, Experience, and Education. Do not use tables, text boxes, icons, or images.
- The summary may use the headline they gave. It does not turn the Holland code into a job title.
- Use the posting's words only for a skill family the resume or the interview already shows. The families are the ones in `bot/lib/fit.ts`.
- Do not add an employer, title, date, degree, license, or metric that the source resume does not contain.
- Write a cover letter only when the posting or the queue record says one is needed. Keep it to one page, with one proof point for each required theme.
- Show each draft as a Word hyperlink in the same turn as the APPROVE reply, then open the application and fill the routine fields. Do not paste the document text, and do not submit.
- When the employer requires an account or a login, Victor's browser opens minimized in the chat above the message box. If sign-in cannot be completed automatically, ask the person to expand it, finish sign-in there, and reply continue. Do not ask for the password, and do not send them to a separate Chrome tab.

## Resume an interrupted application

Keep the live tab when the browser allows it. Report the employer, title, requisition, stage, finished sections, remaining items, and the next action. Leave the street and other secrets out of that status. If the tab is gone, open the employer's saved draft and recheck every visible answer and attachment. If the recipient, the requisition, or a non-routine term changed after review, get fresh approval for the affected step.

If submit times out or the result is unclear, check the confirmation page or the candidate dashboard before any retry. Record the receipt, requisition, and time when the employer shows them. Retry only when the employer shows the application did not submit.
