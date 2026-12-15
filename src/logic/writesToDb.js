import db_pkg from '../data/database.cjs';
import { TransactionPayloadSchema, AdjustmentPayloadSchema, JournalEntryVoidSchema, JournalEntryDeleteSchema, BusinessSchema, BusinessDateSchema, AccountEditSchema, BusinessDeleteSchema, AccountAddSchema, AccountsDeleteSchema } from './schemas.js';

const { db } = db_pkg;

/**
 * Validates, processes, and saves a business transaction with double-entry checking.
 * Wraps the operation in an SQLite transaction to ensure ACID compliance.
 */
export function createJournalEntry(payload) {
  const validationResult = TransactionPayloadSchema.safeParse(payload);
  if (!validationResult.success) {
    const errorMessages = validationResult.error.errors.map(err => err.message).join(', ');
    throw new Error(`Validation Error: ${errorMessages}`);
  }

  const { businessID, entryDate, referenceNo, description, createdBy, status, lines } = validationResult.data;

  // Compute and verify double-entry balance rule (Total Debits == Total Credits)
  let totalDebits = 0;
  let totalCredits = 0;

  for (const line of lines) {
    totalDebits += line.debit;
    totalCredits += line.credit;
  }

  // Use a small tolerance check or strict equality (since values are stored cleanly)
  if (totalDebits !== totalCredits) {
    throw new Error(`Unbalanced Entry Error: Total debits (${totalDebits}) must equal total credits (${totalCredits}).`);
  }

  // Perform database operations inside a safe SQLite transaction
  const insertTransaction = db.transaction(() => {
    // Insert Header into JournalEntries
    const stmtHeader = db.prepare(`
      INSERT INTO JournalEntries (BusinessID, EntryDate, ReferenceNo, Description, EntryType, Status, CreatedAt, CreatedBy)
      VALUES (?, ?, ?, ?, 'REGULAR', ?, datetime('now'), ?)
    `);
    
    const headerResult = stmtHeader.run(businessID, entryDate, referenceNo, description, status, createdBy);
    const entryID = headerResult.lastInsertRowid;

    // Insert Line Items into JournalLines
    const stmtLine = db.prepare(`
      INSERT INTO JournalLines (EntryID, JournalNote, AccountID, Debit, Credit)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const line of lines) {
      stmtLine.run(entryID, line.journalNote, line.accountID, line.debit, line.credit);
    }

    // Log action to Audit Trail
    const stmtAudit = db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('JournalEntries', ?, 'INSERT', NULL, ?, datetime('now'), ?)
    `);
    stmtAudit.run(entryID, JSON.stringify({ referenceNo, description, totalDebits, status }), createdBy);

    return entryID;
  });

  try {
    const entryID = insertTransaction();
    return { success: true, entryID, message: "Transaction successfully recorded and posted." };
  } catch (error) {
    // If it's a unique constraint violation on ReferenceNo
    if (error.message.includes('UNIQUE constraint failed')) {
      throw new Error(`Reference number '${referenceNo}' already exists. Reference numbers must be unique.`);
    }
    throw error;
  }
}

/**
 * Voids a journal entry without removing it from the journal.
 * The entry stays in the list but is excluded from ledger and balance queries.
 */
export function voidJournalEntry(payload) {
  const validation = JournalEntryVoidSchema.safeParse(payload);
  if (!validation.success) {
    throw new Error(`Validation failed: ${validation.error.issues.map(i => i.message).join(', ')}`);
  }

  const { businessID, entryID, voidedBy } = validation.data;

  const voidEntryTx = db.transaction(() => {
    const existingEntry = db.prepare(`
      SELECT * FROM JournalEntries WHERE EntryID = ? AND BusinessID = ?
    `).get(entryID, businessID);

    if (!existingEntry) {
      throw new Error("Journal entry not found for this business.");
    }

    if (existingEntry.Status === 'VOIDED') {
      throw new Error("Journal entry is already voided.");
    }

    db.prepare(`
      UPDATE JournalEntries
      SET Status = 'VOIDED'
      WHERE EntryID = ? AND BusinessID = ?
    `).run(entryID, businessID);

    const stmtAudit = db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('JournalEntries', ?, 'UPDATE', ?, ?, datetime('now'), ?)
    `);
    stmtAudit.run(
      entryID,
      JSON.stringify({ status: existingEntry.Status }),
      JSON.stringify({ status: 'VOIDED' }),
      voidedBy
    );

    return entryID;
  });

  try {
    const voidedEntryID = voidEntryTx();
    return { success: true, entryID: voidedEntryID, message: "Journal entry voided successfully." };
  } catch (error) {
    throw error;
  }
}

/**
 * Permanently deletes a journal entry and its lines.
 */
export function deleteJournalEntry(payload) {
  const validation = JournalEntryDeleteSchema.safeParse(payload);
  if (!validation.success) {
    throw new Error(`Validation failed: ${validation.error.issues.map(i => i.message).join(', ')}`);
  }

  const { businessID, entryID, deletedBy } = validation.data;

  const deleteEntryTx = db.transaction(() => {
    const existingEntry = db.prepare(`
      SELECT * FROM JournalEntries WHERE EntryID = ? AND BusinessID = ?
    `).get(entryID, businessID);

    if (!existingEntry) {
      throw new Error("Journal entry not found for this business.");
    }

    db.prepare(`
      DELETE FROM JournalEntries
      WHERE EntryID = ? AND BusinessID = ?
    `).run(entryID, businessID);

    const stmtAudit = db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('JournalEntries', ?, 'DELETE', ?, NULL, datetime('now'), ?)
    `);
    stmtAudit.run(
      entryID,
      JSON.stringify({ referenceNo: existingEntry.ReferenceNo, description: existingEntry.Description, status: existingEntry.Status }),
      deletedBy
    );

    return entryID;
  });

  try {
    const deletedEntryID = deleteEntryTx();
    return { success: true, entryID: deletedEntryID, message: "Journal entry deleted successfully." };
  } catch (error) {
    throw error;
  }
}

/**
 * Validates, processes, and saves an adjusting entry with double-entry checking.
 */
export function createAdjustment(payload) {
  const validationResult = AdjustmentPayloadSchema.safeParse(payload);
  if (!validationResult.success) {
    const errorMessages = validationResult.error.issues.map(err => err.message).join(', ');
    throw new Error(`Validation Error: ${errorMessages}`);
  }

  const { businessID, adjustmentDate, referenceNo, adjustmentType, description, createdBy, status, lines } = validationResult.data;

  let totalDebits = 0;
  let totalCredits = 0;
  for (const line of lines) {
    totalDebits += line.debit;
    totalCredits += line.credit;
  }

  if (totalDebits !== totalCredits) {
    throw new Error(`Unbalanced Entry Error: Total debits (${totalDebits}) must equal total credits (${totalCredits}).`);
  }

  const insertTransaction = db.transaction(() => {
    const headerResult = db.prepare(`
      INSERT INTO Adjustments (BusinessID, AdjustmentDate, ReferenceNo, AdjustmentType, Description, Status, CreatedAt, CreatedBy)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'), ?)
    `).run(businessID, adjustmentDate, referenceNo, adjustmentType, description, status, createdBy);

    const adjustmentID = headerResult.lastInsertRowid;
    const stmtLine = db.prepare(`
      INSERT INTO AdjustmentLines (AdjustmentID, AccountID, Debit, Credit)
      VALUES (?, ?, ?, ?)
    `);

    for (const line of lines) {
      stmtLine.run(adjustmentID, line.accountID, line.debit, line.credit);
    }

    db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('Adjustments', ?, 'INSERT', NULL, ?, datetime('now'), ?)
    `).run(adjustmentID, JSON.stringify({ referenceNo, adjustmentType, description, totalDebits, status }), createdBy);

    return adjustmentID;
  });

  try {
    const adjustmentID = insertTransaction();
    return { success: true, adjustmentID, message: "Adjusting entry successfully recorded." };
  } catch (error) {
    if (error.message.includes('UNIQUE constraint failed')) {
      throw new Error(`Reference number '${referenceNo}' already exists. Reference numbers must be unique.`);
    }
    throw error;
  }
}

export function createBusiness(payload) {
  const validation = BusinessSchema.safeParse(payload);
  if (!validation.success) {
    throw new Error(`Validation failed: ${validation.error.issues.map(i => i.message).join(', ')}`);
  }

  const { businessName, ownerName, periodStart, periodEnd } = validation.data;

  const insertBusinessTx = db.transaction(() => {
    // Insert the business record
    const insertResult = db.prepare(`
      INSERT INTO Business (BusinessName, OwnerName, PeriodStart, PeriodEnd)
      VALUES (?, ?, ?, ?)
    `).run(businessName, ownerName, periodStart, periodEnd);

    const businessID = insertResult.lastInsertRowid;

    const defaultAccounts = [
      { code: '110', name: 'Cash', type: 'Asset', normal: 'Debit' },
      { code: '120', name: 'Accounts Receivable', type: 'Asset', normal: 'Debit' },
      { code: '150', name: 'Equipment', type: 'Asset', normal: 'Debit' },
      { code: '210', name: 'Accounts Payable', type: 'Liability', normal: 'Credit' },
      { code: '310', name: "Owner's Capital", type: 'Owners Equity', normal: 'Credit' },
      { code: '410', name: 'Service Revenue', type: 'Income', normal: 'Credit' },
      { code: '510', name: 'Salaries Expense', type: 'Expenses', normal: 'Debit' },
      { code: '525', name: 'Rent Expense', type: 'Expenses', normal: 'Debit' }
    ];

    // Seed the accounts tied to this specific BusinessID
    const insertAccount = db.prepare(`
      INSERT INTO Accounts (BusinessID, AccountCode, AccountName, AccountType, NormalBalance, IsActive)
      VALUES (?, ?, ?, ?, ?, 1)
    `);

    for (const acc of defaultAccounts) {
      insertAccount.run(businessID, acc.code, acc.name, acc.type, acc.normal);
    }

    return businessID;
  });

  // Execute the transaction
  try {
    const newBusinessID = insertBusinessTx();
    return { success: true, businessID: newBusinessID, message: "Business created and accounts seeded successfully." };
  } catch (error) {
    throw new Error(`Failed to create business: ${error.message}`);
  }
}

export function changeBusinessDate(payload) {
  const validation = BusinessDateSchema.safeParse(payload);
  if (!validation.success) {
    throw new Error(`Validation failed: ${validation.error.issues.map(i => i.message).join(', ')}`);
  }

  const { businessID, periodStart, periodEnd, editedBy } = validation.data;

  const updateBusinessDateTx = db.transaction(() => {
    const existingBusiness = db.prepare(`
      SELECT * FROM Business WHERE BusinessID = ?
    `).get(businessID);

    if (!existingBusiness) {
      throw new Error("Business not found.");
    }

    db.prepare(`
      UPDATE Business
      SET PeriodStart = ?, PeriodEnd = ?
      WHERE BusinessID = ?
    `).run(periodStart, periodEnd, businessID);

    db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('Business', ?, 'UPDATE', ?, ?, datetime('now'), ?)
    `).run(
      businessID,
      JSON.stringify({ periodStart: existingBusiness.PeriodStart, periodEnd: existingBusiness.PeriodEnd }),
      JSON.stringify({ periodStart, periodEnd }),
      editedBy
    );

    return businessID;
  });

  try {
    const updatedBusinessID = updateBusinessDateTx();
    return { success: true, businessID: updatedBusinessID, message: "Business date successfully updated." };
  } catch (error) {
    throw error;
  }
}

export function editAccount(payload) {
  const validation = AccountEditSchema.safeParse(payload);
  if (!validation.success) {
    throw new Error(`Validation failed: ${validation.error.issues.map(i => i.message).join(', ')}`);
  }

  const { accountID, businessID, accountCode, accountName, accountType, normalBalance, editedBy } = validation.data;

  const updateAccountTx = db.transaction(() => {
    const existingAccount = db.prepare(`
      SELECT * FROM Accounts WHERE AccountID = ? AND BusinessID = ?
    `).get(accountID, businessID);

    if (!existingAccount) {
      throw new Error("Account not found for this business.");
    }

    db.prepare(`
      UPDATE Accounts
      SET AccountCode = ?, AccountName = ?, AccountType = ?, NormalBalance = ?
      WHERE AccountID = ? AND BusinessID = ?
    `).run(accountCode, accountName, accountType, normalBalance, accountID, businessID);

    // Log action to Audit Trail
    const stmtAudit = db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('Accounts', ?, 'UPDATE', ?, ?, datetime('now'), ?)
    `);
    stmtAudit.run(
      accountID,
      JSON.stringify(existingAccount),
      JSON.stringify({ accountCode, accountName, accountType, normalBalance }),
      editedBy
    );

    return accountID;
  });

  // Execute the transaction
  try {
    const updatedAccountID = updateAccountTx();
    return { success: true, accountID: updatedAccountID, message: "Account updated successfully." };
  } catch (error) {
    // If it's a unique constraint violation on AccountCode
    if (error.message.includes('UNIQUE constraint failed')) {
      throw new Error(`Account code '${accountCode}' already exists for this business.`);
    }
    throw error;
  }
}

export function deleteBusiness(payload) {
  const validation = BusinessDeleteSchema.safeParse(payload);
  if (!validation.success) {
    throw new Error(`Validation failed: ${validation.error.issues.map(i => i.message).join(', ')}`);
  }

  const { businessID, deletedBy } = validation.data;

  const deleteBusinessTx = db.transaction(() => {
    const existingBusiness = db.prepare(`
      SELECT * FROM Business WHERE BusinessID = ?
    `).get(businessID);

    if (!existingBusiness) {
      throw new Error("Business not found.");
    }

    // Remove dependent records first to satisfy the foreign key constraints
    db.prepare(`
      DELETE FROM JournalLines
      WHERE EntryID IN (SELECT EntryID FROM JournalEntries WHERE BusinessID = ?)
    `).run(businessID);

    db.prepare(`
      DELETE FROM AdjustmentLines
      WHERE AdjustmentID IN (SELECT AdjustmentID FROM Adjustments WHERE BusinessID = ?)
    `).run(businessID);

    db.prepare(`DELETE FROM JournalEntries WHERE BusinessID = ?`).run(businessID);
    db.prepare(`DELETE FROM Adjustments WHERE BusinessID = ?`).run(businessID);
    db.prepare(`DELETE FROM Accounts WHERE BusinessID = ?`).run(businessID);
    db.prepare(`DELETE FROM Business WHERE BusinessID = ?`).run(businessID);

    // Log action to Audit Trail
    const stmtAudit = db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('Business', ?, 'DELETE', ?, NULL, datetime('now'), ?)
    `);
    stmtAudit.run(businessID, JSON.stringify(existingBusiness), deletedBy);

    return businessID;
  });

  // Execute the transaction
  try {
    const deletedBusinessID = deleteBusinessTx();
    return { success: true, businessID: deletedBusinessID, message: "Business deleted successfully." };
  } catch (error) {
    throw new Error(`Failed to delete business: ${error.message}`);
  }
}

export function createAccount(payload) {
  const validation = AccountAddSchema.safeParse(payload);
  if (!validation.success) {
    throw new Error(`Validation failed: ${validation.error.issues.map(i => i.message).join(', ')}`);
  }

  const { businessID, accountCode, accountName, accountType, normalBalance, addedBy } = validation.data;

  const insertAccountTx = db.transaction(() => {
    const existingBusiness = db.prepare(`
      SELECT BusinessID FROM Business WHERE BusinessID = ?
    `).get(businessID);

    if (!existingBusiness) {
      throw new Error("Business not found.");
    }

    const insertResult = db.prepare(`
      INSERT INTO Accounts (BusinessID, AccountCode, AccountName, AccountType, NormalBalance, IsActive)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(businessID, accountCode, accountName, accountType, normalBalance);

    const accountID = insertResult.lastInsertRowid;

    // Log action to Audit Trail
    const stmtAudit = db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('Accounts', ?, 'INSERT', NULL, ?, datetime('now'), ?)
    `);
    stmtAudit.run(accountID, JSON.stringify({ accountCode, accountName, accountType, normalBalance }), addedBy);

    return accountID;
  });

  // Execute the transaction
  try {
    const newAccountID = insertAccountTx();
    return { success: true, accountID: newAccountID, message: "Account added successfully." };
  } catch (error) {
    // If it's a unique constraint violation on AccountCode
    if (error.message.includes('UNIQUE constraint failed')) {
      throw new Error(`Account code '${accountCode}' already exists for this business.`);
    }
    throw error;
  }
}

export function deleteAccounts(payload) {
  const validation = AccountsDeleteSchema.safeParse(payload);
  if (!validation.success) {
    throw new Error(`Validation failed: ${validation.error.issues.map(i => i.message).join(', ')}`);
  }

  const { businessID, accountIDs, deletedBy } = validation.data;

  const deleteAccountsTx = db.transaction(() => {
    const stmtGetAccount = db.prepare(`
      SELECT * FROM Accounts WHERE AccountID = ? AND BusinessID = ?
    `);
    const stmtDeleteJournalLines = db.prepare(`
      DELETE FROM JournalLines WHERE AccountID = ?
    `);
    const stmtDeleteAdjustmentLines = db.prepare(`
      DELETE FROM AdjustmentLines WHERE AccountID = ?
    `);
    const stmtDeleteAccount = db.prepare(`
      DELETE FROM Accounts WHERE AccountID = ? AND BusinessID = ?
    `);
    const stmtAudit = db.prepare(`
      INSERT INTO AuditTrail (TableName, RecordID, Action, OldValue, NewValue, ActionDate, UserName)
      VALUES ('Accounts', ?, 'DELETE', ?, NULL, datetime('now'), ?)
    `);

    for (const accountID of accountIDs) {
      const existingAccount = stmtGetAccount.get(accountID, businessID);
      if (!existingAccount) {
        throw new Error("One or more accounts were not found for this business.");
      }

      // Remove dependent lines first to satisfy the foreign key constraints
      stmtDeleteJournalLines.run(accountID);
      stmtDeleteAdjustmentLines.run(accountID);
      stmtDeleteAccount.run(accountID, businessID);
      stmtAudit.run(accountID, JSON.stringify(existingAccount), deletedBy);
    }

    return accountIDs;
  });

  // Execute the transaction
  try {
    const deletedAccountIDs = deleteAccountsTx();
    return { success: true, accountIDs: deletedAccountIDs, message: `${deletedAccountIDs.length} account(s) deleted successfully.` };
  } catch (error) {
    throw new Error(`Failed to delete accounts: ${error.message}`);
  }
}

/**
 * Computes the Trial Balance for a given business ID.
 * Returns account balances, categorizing them into Debit or Credit columns.
 */
