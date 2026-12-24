---
name: job-application-agent
description: Prepare, review, and submit one application from confirmed answers and a visible employer form. Use when the person explicitly asks to prepare, review, resume, or submit an application.
---

# Job application agent

## Precedence

`form-rules.md` controls how a form is filled. `AML_Search_Rules.md` controls which roles are recommended and how a scheduled run behaves. This skill does not keep a second copy of either file.

## Scheduled run

A scheduled run does not ask questions, open an application, enter answers, accept terms, prepare materials, submit, or contact an employer. Never expose private form answers. Application work waits for an interactive session and an explicit authorization for that role.

## Start with this application

Identify the employer, title, requisition, official application page, stage, and the latest authorization. Keep every approval tied to that same requisition. If two roles share a title, resolve the requisition from the link or ask. Plain language is enough when it clearly names the action and the role.

| Stage | Authorization and action |
| --- | --- |
| Discovery | A scheduled run follows `AML_Search_Rules.md`. It may verify public postings. It does not ask questions, open a form, accept terms, prepare materials, submit, or contact an employer. |
| Materials | After the person authorizes preparation for that role, draft from confirmed answers and the source resume only. Do not submit. |
| Preparation | Open the official application, attach the approved files, and complete fields from `form-rules.md`. |
| Exceptions | Use `form-rules.md`. Continue fields that do not depend on an open question. Stop when an unresolved answer or a non-routine approval blocks the next page. |
| Final review | Keep the live review page visible. Summarize attachments, material answers, and recorded acceptances. Leave the street out of the summary. Wait for explicit approval to submit this application. |
| Submission | After that approval, recheck the employer, requisition, page, attachments, and answers. Submit once. Mark the role applied only when the employer shows a receipt. |

A request to prepare, save, or continue does not authorize submission.

## Materials

Draft from the source resume and confirmed answers only.

- Open with the posting's requirements the resume actually meets. Put the proof, including employer, title, and dates, where it can be seen first.
- Keep one column and the headings Summary, Skills, Experience, and Education. Do not use tables, text boxes, icons, or images.
- Use the posting's words only for a skill the resume or a confirmed answer already shows.
- Do not add an employer, title, date, degree, license, or metric that the source resume does not contain.
- Write a cover letter only when the posting asks for one. Keep it to one page, with one proof point for each required theme.
- Do not paste private form answers into a notification or a recap.
- When the employer requires an account, a login, or a human check, stop and let the person finish that step. Do not ask for the password. After they continue, fill the remaining routine fields and do not submit.

## Resume an interrupted application

Report the employer, title, requisition, stage, finished sections, remaining items, and the next action. Leave the street and other secrets out of that status. If the draft is gone, open the employer's saved draft and recheck every visible answer and attachment. If the recipient, the requisition, or a non-routine term changed after review, get fresh approval for the affected step.

If submit times out or the result is unclear, check the confirmation page or the candidate dashboard before any retry. Record the receipt, requisition, and time when the employer shows them. Retry only when the employer shows the application did not submit.
