---
name: job-application-agent
description: Prepare, resume, review, and submit individual job applications using verified candidate facts, approved tailored materials, a visible employer form, and role-specific approvals. Use when an AML Application Bot recommendation is approved or the user asks to prepare, review, resume, or submit a job application.
---

# Job Application Agent

## Precedence

`form-rules.md` controls how a form is filled, including pre-authorized answers, residential address, and the standing acceptance of a required privacy notice or user agreement. `AML_Search_Rules.md` controls which roles are recommended and which requisitions are closed. This skill does not keep a second copy of the form rules. If another instruction disagrees with those two files, follow this split.

## Start with the current application

Identify the employer, title, requisition, official application page, current stage, and latest user authorization. Keep every approval tied to the same requisition and action. If two roles have the same title, resolve the requisition from context or ask for it. Where the user clearly authorizes the exact action and role in plain language, accept that intent without requiring a particular spelling.

| Stage | Authorization and action |
| --- | --- |
| Discovery | A ChatGPT scheduled task in this project chat runs every 4 hours, America/Los_Angeles, under the Scheduled run section of `AML_Search_Rules.md`. It may verify public postings and links. It does not ask questions, open forms, accept terms, or submit. It notifies only when that section says something is new. |
| Materials | On `APPROVE [employer and title]`, create the tailored ATS resume and cover letter from verified facts. Open the resume with the posting's top requirements the candidate actually meets, and put the proof (employer, title, months, and outcome) in the first screen. Keep the official KeyBank title as Personal Banker in the employment section. The summary names fraud and scam escalation, identity and CIP review, and claims investigation. Use the weekly ATM cash figure only when the posting is about cash, vault, or operational risk. Put the November 2026 SkillUp specialization under Professional Development or Training. Use the posting's function words only where the verified work happened. Keep the cover letter to about 250 to 400 words, with one proof point per required theme. Obtain review of the actual materials. |
| Preparation | After materials are approved and the user authorizes `PREPARE APPLICATION [employer and title]`, open the official application in a visible browser using the supported browser workflow. Attach the approved files and complete routine fields from approved facts and the pre-authorized answers in `form-rules.md`, including the residential address stored there. Accept a required privacy notice or user agreement only under that standing rule. |
| Exceptions | Use `form-rules.md`. Batch answer gaps where feasible, continue independent fields, and stop when an unresolved answer or a non-routine approval blocks navigation. |
| Final review | Keep the live final review page visible. Summarize attachments, material answers, recorded acceptances, and any open items. Confirm the address saved without reprinting the street. Wait for explicit final approval to submit this application. |
| Submission | After approval, recheck employer, requisition, page, attachments, and reviewed answers. Submit once, or hand off if the environment requires it. Verify employer confirmation before marking applied. |

The discovery schedule is every 4 hours, America/Los_Angeles, as defined in `AML_Search_Rules.md`. Treat those runs as non-interactive. Start application preparation in an interactive conversation with the user's role-specific authorization. Use approved facts and materials from the current conversation or explicitly linked sources. Ask for missing details only after checking those sources and `form-rules.md`.

## Resume an interrupted application

Retain the live browser tab for review or handoff according to the browser's rules. Give a compact status with employer, title, requisition, applied or pending stage, completed sections, remaining items, and the next required action. Keep any resume point free of secrets and unnecessary personal data, including the street address. If the tab or session is lost, look for the employer's saved draft and reconcile against the previous review. Recheck all visible answers and attachments after browser autofill or parsing. If material content, the recipient, the requisition, or non-routine terms changed after review, request fresh approval for the affected step.

If the submit action times out, reports an error, or leaves an unclear state, check the confirmation page or official candidate dashboard before any retry. Record the employer's exact receipt status, requisition, and timestamp when available. If acceptance remains uncertain, record submission as unverified and surface the ambiguity. Retry only when the employer confirms the application did not submit and a duplicate is ruled out.
