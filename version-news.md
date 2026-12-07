# Version 1.0.3

## What's New

### Worksheet
- Rebuilt the Accounting Worksheet into a full columnar format: **Account Title, Unadjusted Trial Balance (Dr/Cr), Adjustments (Dr/Cr), Adjusted Trial Balance (Dr/Cr), Income Statement (Dr/Cr), Balance Sheet (Dr/Cr)**.
- Worksheet is now DB-backed using posted journal entries and posted adjusting entries.
- Added totals, net income/net loss balancing rows, and final balancing totals.
- Added **Print Worksheet** and CSV export for the worksheet.

### Income Statement / Balance Sheet / Closing / PCBT / AJE
- Changed **Revenue** to **Income** in the Income Statement (per feedback).
- Added **Total Income** and net income/net loss handling in the Income Statement.
- Added **Total Liabilities**, **Total Owner's Equity**, and net income/net loss handling in the Balance Sheet.
- Added a **Ref. no.** column to Adjusting Journal Entries (AJE) for easier reference/numbering.
- Added **Export PDF** (print) action to Closing Entries and improved closing date formatting.
- Added contra labels to Post-Closing Trial Balance (PCBT) for consistency.
- Closing entry labels now show **Close Net Loss** when applicable.
- Removed hardcoded sample period/date subtitles from report headers (shows business name).

### Journal Entries
- Added a **Delete entry** feature for journal entries, with confirmation modal and audit trail logging.
- Delete actions use the existing danger styling and shake animation.

### General Ledger
- Improved T-account view layout: credit-side amount/date/description placement adjusted and heading separator line added for readability.

### Export / File Handling
- After saving an export, the app now opens the file explorer and selects the exported file.
- Applied to **Ledger PDF**, **Ledger CSV**, and **Worksheet CSV** exports.
- Uses Electron’s cross-platform file reveal behavior (Windows Explorer / default Linux file manager).
