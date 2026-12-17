# Version 1.1.0

## What's New

### Adjustment Impact View
- Added an **Adjustment impact (original vs adjusted)** table to the **Adjusted Ledger** view.
- Shows each affected account’s **original balance**, **adjustment debit**, **adjustment credit**, **effect** (`Increase` / `Deduction`), and **adjusted balance**.
- Uses posted journal entries and posted adjusting entries, so original records remain unchanged.
- Search and classification filters apply to the adjustment impact view.

### Balance Detection
- **Income Statement** and **Balance Sheet** now show **Balanced / Not balanced** status using the raw posted journal and adjusting lines.
- Unbalanced reports now show the exact difference: `Not balanced — Difference: ₱x.xx (review records)`.
- Added a red **Difference** row to the Balance Sheet when it is not balanced.
- Balance status now checks both raw debit/credit equality and the post-closing accounting equation, so closing entries can no longer hide an imbalance.

### Closing Entries
- Closing entries, PCBT, and Balance Sheet now include the capital account from the chart of accounts even when it has no posted line.
- This keeps net income / net loss closing correctly when only revenue, expense, or drawing accounts were posted.

### Ledger
- Adjusted ledger rows now use the adjusting entry date for AJE lines.

# Version 1.0.4

## What's New

### Journal Entries
- Added auto-generation for **Journal Entry Number** in the Add Journal Entry modal (format: `JE-{businessID}-{sequence}`), with an **Auto** button to regenerate.
- Added an adjustable **Lines height** control in the Add Journal Entry modal to resize the journal lines area.
- Added **Print journal** (General Journal print/export via the print dialog).

### General Ledger
- Added a **Ref. no.** column (beside Date) in the ledger table view, T-account view, and Ledger CSV export.
- Ledger balances now turn red when **credit exceeds debit** (running balance / ending balance) as an imbalance indicator.

### Balance Sheet
- Balance Sheet is now presented as a **post-closing** report (closing entries applied to owner’s equity accounts).
- Removed the separate **Net Income / Net Loss** line from the Balance Sheet to match post-closing presentation.

### Validation
- Added **Balanced / Not balanced** status indicators on UJTB, AJTB, PCBT, Balance Sheet, and Worksheet.
- Totals turn red when a report is not balanced (double-entry save validation for journal/adjusting entries was already in place).

### Export / File Handling
- Fixed CSV exports opening with garbled characters in Excel (e.g. `Ownerâ€™s Capital`) by saving CSV files with UTF-8 BOM encoding.
- Applies to **Ledger CSV** and **Worksheet CSV** exports.
