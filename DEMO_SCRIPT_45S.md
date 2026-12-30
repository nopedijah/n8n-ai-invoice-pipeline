# 45-second Loom walkthrough

Open the workflow canvas, sample PDF, terminal and portfolio preview in separate tabs. Hide credentials and browser bookmarks. Keep the preview labeled as an illustration.

| Time | Screen action | Caption | Narration |
|---|---|---|---|
| 00–06 | Zoom into the mismatch PDF total. | Can you spot the $100 error? | This invoice asks for twelve thirty-four. The actual charges add up to a hundred dollars less. |
| 06–14 | Pan from PDF intake to structured extraction on the n8n canvas. | Private intake · Structured extraction | A secure webhook receives the PDF. Self-hosted n8n extracts text and sends it to OpenAI for structured fields. |
| 14–22 | Zoom into validation and the two routes. | 97% confidence · Review required | Even at ninety-seven percent confidence, this one fails. We check every cent, required fields and duplicate invoice numbers. |
| 22–30 | Run `node scripts/validator.mjs` with the terminal at 150% zoom. | Offline demo · 2 passed · 1 flagged | Here are three recorded extractions. The software and consulting invoices pass. The print invoice goes to finance. |
| 30–39 | Show the portfolio preview, then point to Record decision on the canvas. | Approval preview · PostgreSQL audit trail | Finance can approve or reject in Slack. PostgreSQL records the decision and prevents a second response from changing it. |
| 39–45 | Zoom out to the full workflow. | Bring your own approval rules | I can connect your inbox, customize approval rules and sync cleared invoices to your existing tools. |
