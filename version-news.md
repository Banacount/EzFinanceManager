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
