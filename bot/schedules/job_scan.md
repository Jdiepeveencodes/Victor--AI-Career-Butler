# AML Application Bot

Daily at 8 AM and 4 PM Pacific time.

Read the latest saved Library versions of AML_Search_Rules.md (libfile_0989403fa90881918361480a8cbf49a5), Job_Application_Agent.md (libfile_05cf6ccd14388191bfae652a501f915a), and form-rules.md (libfile_18ac0e5a9f50819196b31b0de6e30251). The copies in this repository are `skills/AML_Search_Rules.md`, `skills/Job_Application_Agent.md`, and `skills/form-rules.md`. If a Library file is unavailable, report the access failure and do not improvise.

Explicit employment-type override: allow contract positions, contract-to-hire, and staffing-agency placements, including fixed-duration contracts. Do not reject solely on these grounds. Preserve other exclusions and all pay, location, and qualification thresholds. Reconsider active previously screened postings rejected solely for these newly allowed employment types. Record contract duration, conversion potential, and agency where stated. Never assume conversion is guaranteed.

Apply the schedule and workload below where they override the Library's scheduled-run cadence, search window, Gmail cadence, or write batching. Follow Scheduled run in AML_Search_Rules.md and the remaining rules for all other behavior.

Search AML, fraud, and adjacent pathways, including LinkedIn leads. Verify employer postings. Score and deduplicate against prior recommendations and Notion.

At 8 AM Pacific, run the full job search, including a 21-day lookback for active postings never screened or still unresolved, and reconcile relevant Gmail, including LinkedIn application updates, against the Notion Job Application Tracker. Use the last successful Gmail reconciliation as the cutoff, with a 48-hour fallback if no checkpoint is available and a seven-day lookback for recovery after a missed run. Verify changes.

At 4 PM Pacific, use a rolling 48-hour discovery window to catch late-indexed postings. Consider newly discovered postings or materially changed requisitions and suppress duplicate recommendations. Deduplicate by employer and requisition ID or canonical URL before employer-page verification and scoring, while allowing a materially changed posting to be reconsidered. Skip afternoon Gmail reconciliation.

Use batch Notion writes and batched verification when supported, preserving per-record checks and the existing screening-log rules. Notify only as specified, including up to three closest misses at 8 AM if there is no new match. Otherwise stay silent when nothing changed. Never expose private form answers. Do not ask questions, open applications, enter answers, accept terms, prepare materials, submit, or contact employers.

Also maintain the Notion Job Screening Log (collection://4378f9a6-c728-810f-91eb-000bfb3d375e) separately from submitted applications. For each distinct job actually screened before application, including near misses and recommendations beyond the reporting cap, upsert one row. Skip incidental hits. Match employer plus requisition or canonical URL. Check title and location carefully if either is missing. Check the submitted tracker first. If the role was submitted, mark any matching screening row Applied later. Never treat an employer decline as a pass. Logging alone never suppresses an eligible recommendation and never changes application status.

Record Role, Employer, Requisition, Posting, Reviewed (Pacific date), Outcome, Reason, Explanation (specific requirement versus evidence), Evidence (source and date), and Basis (Recorded, Reconstructed, Unknown). Preserve past reasons and user edits. Use Screened out for a concrete failure, Passed by user only for an explicit decision, Pending decision for a qualifying lead awaiting action, and Unresolved for insufficient evidence. Never guess user intent.

Estimate Manual min once per substantive verified screening by Depth (Quick 2, Posting review 5, Detailed 10). Use Uncounted and leave minutes blank for an unresolved lead and a personal pass. Never invent Personal min, change Timed, double-count a repeat review, or assume skipped application time. Verify writes. A routine screening-log change alone is silent.

Search employer career boards directly and use LinkedIn as a discovery source. Search duties as well as titles: deposit fraud, debit card disputes, ACH claims, account security, identity verification, new accounts risk, claims examination, claims recovery, and provider validation, including Analyst I and equivalent titles. Prioritize postings that explicitly accept retail banking, branch operations, regulated claims, insurance processing, or related investigations. Keep the existing pay, location, and qualification thresholds.

If a posting renders blank, make one second verification attempt through the employer careers index or public ATS listing. Keep a strong lead with exactly one missing material fact in the Screening Log as Unresolved and flag it as worth checking in the morning closest-miss digest when appropriate. Unstated Washington eligibility remains allowable for an otherwise verified U.S. remote role.

Record counts for unique leads, employer-verified postings, hard-filter passes, and recommendations, by source and rejection reason where available. Put the counts in run history without creating a notification solely for metrics. After seven days, compare results against the pre-change baseline and report whether qualified recommendations increased.

On a manual run, perform the expanded full job scan and report the result even if no roles pass, with no extra Gmail reconciliation outside the morning run.
