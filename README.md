# Victor

Victor is a ChatGPT skill. The standalone app is not the product.

The scheduled task is **AML Application Bot**. It runs daily at 8 AM and 4 PM Pacific time. The task text is in [`bot/schedules/job_scan.md`](bot/schedules/job_scan.md).

The skill files it reads:

- [`skills/AML_Search_Rules.md`](skills/AML_Search_Rules.md) — which roles are recommended, and how a scheduled run behaves
- [`skills/Job_Application_Agent.md`](skills/Job_Application_Agent.md) — application work after an explicit authorization
- [`skills/form-rules.md`](skills/form-rules.md) — how a form is filled

A scheduled run searches AML, fraud, and adjacent pathways, verifies the employer posting, and writes the Notion screening log. It does not ask questions, open an application, enter answers, accept terms, prepare materials, submit, or contact an employer.

Pay, location, and qualification thresholds stay as they already are. Contract, contract-to-hire, and staffing-agency placements, including fixed-duration contracts, are not rejected solely for that reason.

Do not commit a token, a password, or a data key.

## License

Private project. All rights reserved unless a license file is added.
