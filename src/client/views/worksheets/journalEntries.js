import { getBusinessId, getBusinessName, getBusinessPeriodEnd, getBusinessPeriodStart } from '../../renderer.js';
import { getSetting } from '../../settings.js';
import { loadWorkspaceData } from '../businessMenu.js';
import { initWorkspaceNav, renderWorkspaceLayout } from '../workspaceHeader.js';
import { bindAmountInput, formatAmount, formatAmountInput, formatDate, formatMessageAmounts, parseAmountInput, printReport } from './reportData.js';
const { ipcRenderer } = require('electron');

const control = {};

control.name = 'journal-entries';
control.entries = null;
control.activeFilter = '';
control.activeSearch = '';
control.hideVoided = getSetting('hideVoidedEntries') !== 'false';
control.modalAccounts = [];
control.lineUndoStack = [];
control.lineRedoStack = [];
control.voidingEntryID = null;
control.deletingEntryID = null;
control.deletingEntryStatus = null;
control.editingEntryID = null;
control.linesHeight = 16;

const toCentavos = (value) => Math.round(Number(parseAmountInput(value) || 0) * 100);

const generateJournalEntryNumber = (entries) => {
	const prefix = `JE-${getBusinessId()}-`;
	const highestSequence = (entries || []).reduce((highest, entry) => {
		const reference = String(entry.ReferenceNo || '');
		if (!reference.startsWith(prefix)) return highest;

		const sequence = Number(reference.slice(prefix.length));
		return Number.isFinite(sequence) ? Math.max(highest, sequence) : highest;
	}, 0);

	return `${prefix}${String(highestSequence + 1).padStart(4, '0')}`;
};

const entryMatchesFilter = (entry) => {
	if (control.activeFilter === 'cash') {
		return entry.lines.some(line => line.AccountCode === '110' || line.AccountName.toLowerCase().includes('cash'));
	}
	if (control.activeFilter === 'on-account') {
		return entry.lines.some(line => line.AccountType === 'Liability');
	}
	if (control.activeFilter === 'expenses') {
		return entry.lines.some(line => line.AccountType === 'Expenses');
	}
	return true;
};

const entryMatchesSearch = (entry) => {
	if (!control.activeSearch) return true;

	const matchesEntry = entry.EntryDate.toLowerCase().includes(control.activeSearch) ||
		entry.Description.toLowerCase().includes(control.activeSearch) ||
		String(entry.ReferenceNo || '').toLowerCase().includes(control.activeSearch);
	const matchesLine = entry.lines.some((line) =>
		String(line.AccountCode || '').toLowerCase().includes(control.activeSearch) ||
		String(line.AccountName || '').toLowerCase().includes(control.activeSearch));

	return matchesEntry || matchesLine;
};

const entryMatchesVisibility = (entry) => !control.hideVoided || entry.Status !== 'VOIDED';

control.render = () => {
	return renderWorkspaceLayout(
		control.name,
		`
			<div class="coa-header">
				<div>
					<h2>Journal Entries</h2>
					<p class="coa-subtitle" id="journalEntriesSubtitle">General Journal</p>
				</div>
				<div class="coa-actions">
					<input type="search" id="searchJournalInput" placeholder="Search date, ref, description, or account">
					<button type="button" class="coa-secondary-btn" id="printJournalBtn">Print journal</button>
					<button type="button" class="coa-primary-btn" id="addEntryBtn">Add entry +</button>
				</div>
			</div>

			<div class="coa-filters">
				<button type="button" class="is-active" data-filter="">All</button>
				<button type="button" data-filter="cash">Cash</button>
				<button type="button" data-filter="on-account">On Account</button>
				<button type="button" data-filter="expenses">Expenses</button>
				<label class="je-hide-voided-toggle">
					<input type="checkbox" id="hideVoidedEntriesInput"${control.hideVoided ? ' checked' : ''}>
					Hide voided entries
				</label>
			</div>

			<div class="coa-table-wrap">
				<table class="coa-table je-entry-table">
					<thead>
						<tr>
							<th class="col-no">Date</th>
							<th class="col-title">Particulars</th>
							<th>Ref</th>
							<th class="text-right">Debit</th>
							<th class="text-right">Credit</th>
							<th class="col-action">Action</th>
						</tr>
					</thead>
					<tbody id="journalEntriesTable">
						<tr>
							<td class="col-no mono-nums">2026-01-02</td>
							<td class="col-title">Cash</td>
							<td class="tabular-nums">110</td>
							<td class="text-right mono-nums">150,000.00</td>
							<td class="text-right mono-nums"></td>
							<td></td>
						</tr>
						<tr>
							<td class="col-no"></td>
							<td class="col-title indent-credit">Owner’s capital</td>
							<td class="tabular-nums">310</td>
							<td class="text-right mono-nums"></td>
							<td class="text-right mono-nums">150,000.00</td>
							<td></td>
						</tr>
						<tr class="entry-note">
							<td></td>
							<td colspan="5">Initial owner investment into Juan’s Bakery</td>
						</tr>
					</tbody>
				</table>
			</div>

			<div class="coa-edit-modal je-entry-modal" id="journalEntryModal">
				<div class="coa-edit-modal-backdrop" id="journalEntryBackdrop"></div>
				<div class="coa-edit-modal-panel" role="dialog" aria-modal="true" aria-labelledby="journalEntryTitle">
					<div class="coa-edit-modal-header">
						<h3 id="journalEntryTitle">Add journal entry</h3>
						<button type="button" class="coa-edit-modal-close" id="journalEntryCloseBtn">&times;</button>
					</div>

					<div class="coa-edit-modal-body">
						<div class="coa-edit-modal-field">
							<label for="entryDateInput">Date</label>
							<input type="date" id="entryDateInput">
						</div>
						<div class="coa-edit-modal-field">
							<label for="entryReferenceInput">Journal Entry Number</label>
							<div class="je-reference-field">
								<input type="text" id="entryReferenceInput">
								<button type="button" class="je-history-btn" id="autoEntryReferenceBtn">Auto</button>
							</div>
						</div>
						<div class="coa-edit-modal-field">
							<label for="entryDescriptionInput">Description</label>
							<input type="text" id="entryDescriptionInput">
						</div>
						<div class="coa-edit-modal-field">
							<label for="entryStatusInput">Status</label>
							<select id="entryStatusInput">
								<option value="DRAFT">Draft (Unposted)</option>
								<option value="POSTED">Posted</option>
							</select>
						</div>
						<div class="coa-edit-modal-field">
							<label for="entryCreatedByInput">Created by (for logging purposes)</label>
							<input type="text" id="entryCreatedByInput">
						</div>

						<div class="je-line-header">
							<span>Account</span>
							<span>Debit</span>
							<span>Credit</span>
						</div>
						<div id="journalEntryLines"></div>
						<div class="je-line-actions">
							<button type="button" class="je-add-line-btn" id="addJournalLineBtn">Add line +</button>
							<button type="button" class="je-history-btn" id="undoJournalLineBtn" disabled>Undo</button>
							<button type="button" class="je-history-btn" id="redoJournalLineBtn" disabled>Redo</button>
							<label class="je-lines-height-control" for="journalLinesHeightInput">
								<span>Lines height</span>
								<input type="range" id="journalLinesHeightInput" min="8" max="28" step="1" value="16">
								<span class="je-lines-height-value" id="journalLinesHeightValue">16rem</span>
							</label>
						</div>
					</div>

					<div class="coa-edit-modal-footer">
						<button type="button" class="coa-edit-modal-secondary-btn" id="journalEntryCancelBtn">Cancel</button>
						<button type="button" class="coa-edit-modal-primary-btn" id="journalEntrySaveBtn">Save entry</button>
					</div>
				</div>
			</div>

			<div class="coa-edit-modal coa-delete-modal je-void-modal" id="journalVoidModal">
				<div class="coa-edit-modal-backdrop" id="journalVoidBackdrop"></div>
				<div class="coa-edit-modal-panel" role="dialog" aria-modal="true" aria-labelledby="journalVoidTitle">
					<div class="coa-edit-modal-header">
						<h3 id="journalVoidTitle">Void journal entry</h3>
						<button type="button" class="coa-edit-modal-close" id="journalVoidCloseBtn">&times;</button>
					</div>

					<div class="coa-edit-modal-body">
						<p id="journalVoidMessage">Are you sure you want to void this journal entry?</p>
					</div>

					<div class="coa-edit-modal-footer">
						<button type="button" class="coa-edit-modal-secondary-btn" id="journalVoidCancelBtn">Cancel</button>
						<button type="button" class="coa-edit-modal-primary-btn" id="journalVoidConfirmBtn">Void entry</button>
					</div>
				</div>
			</div>

			<div class="coa-edit-modal coa-delete-modal je-void-modal" id="journalDeleteModal">
				<div class="coa-edit-modal-backdrop" id="journalDeleteBackdrop"></div>
				<div class="coa-edit-modal-panel" role="dialog" aria-modal="true" aria-labelledby="journalDeleteTitle">
					<div class="coa-edit-modal-header">
						<h3 id="journalDeleteTitle">Delete journal entry</h3>
						<button type="button" class="coa-edit-modal-close" id="journalDeleteCloseBtn">&times;</button>
					</div>

					<div class="coa-edit-modal-body">
						<p id="journalDeleteMessage">Are you sure you want to delete this journal entry?</p>
						<div class="coa-edit-modal-field" id="journalDeletePinField" style="display: none;">
							<label for="journalDeletePinInput">Authorization PIN</label>
							<input type="password" id="journalDeletePinInput" placeholder="Enter admin PIN">
						</div>
					</div>

					<div class="coa-edit-modal-footer">
						<button type="button" class="coa-edit-modal-secondary-btn" id="journalDeleteCancelBtn">Cancel</button>
						<button type="button" class="coa-edit-modal-primary-btn je-delete-confirm-btn" id="journalDeleteConfirmBtn">Delete entry</button>
					</div>
				</div>
			</div>
		`,
	);
};

control.init = () => {
	initWorkspaceNav(control.name);

	const entryModal = document.getElementById("journalEntryModal");
	const saveBtn = document.getElementById("journalEntrySaveBtn");
	const voidModal = document.getElementById("journalVoidModal");
	const voidConfirmBtn = document.getElementById("journalVoidConfirmBtn");
	const deleteModal = document.getElementById("journalDeleteModal");
	const deleteConfirmBtn = document.getElementById("journalDeleteConfirmBtn");

	const closeEntryModal = () => {
		entryModal.classList.remove("is-active");
	};

	const closeVoidModal = () => {
		voidModal.classList.remove("is-active");
	};

	const closeDeleteModal = () => {
		deleteModal.classList.remove("is-active");
	};

	document.getElementById("journalEntryCloseBtn").addEventListener("click", closeEntryModal);
	document.getElementById("journalEntryCancelBtn").addEventListener("click", closeEntryModal);
	document.getElementById("journalEntryBackdrop").addEventListener("click", closeEntryModal);
	document.getElementById("addJournalLineBtn").addEventListener("click", (e) => {
		control.lineUndoStack.push(control.captureJournalLines());
		control.lineRedoStack = [];
		control.addJournalLine(control.modalAccounts);
		control.updateLineHistoryButtons();
	});
	document.getElementById("undoJournalLineBtn").addEventListener("click", (e) => control.undoJournalLine());
	document.getElementById("redoJournalLineBtn").addEventListener("click", (e) => control.redoJournalLine());
	document.getElementById("journalLinesHeightInput").addEventListener("input", (e) => {
		control.linesHeight = Number(e.target.value);
		control.applyLinesHeight();
	});
	document.getElementById("autoEntryReferenceBtn").addEventListener("click", (e) => {
		document.getElementById("entryReferenceInput").value = generateJournalEntryNumber(control.entries);
	});

	document.addEventListener("keydown", (e) => {
		if (!entryModal.classList.contains("is-active")) return;
		if (!e.ctrlKey || e.key.toLowerCase() !== 'z') return;
		if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

		e.preventDefault();
		if (e.shiftKey) control.redoJournalLine();
		else control.undoJournalLine();
	});

	document.getElementById("journalVoidCloseBtn").addEventListener("click", closeVoidModal);
	document.getElementById("journalVoidCancelBtn").addEventListener("click", closeVoidModal);
	document.getElementById("journalVoidBackdrop").addEventListener("click", closeVoidModal);

	voidConfirmBtn.addEventListener("click", async (e) => {
		const voidEntry = {
			BusinessID: getBusinessId(),
			EntryID: control.voidingEntryID,
			VoidedBy: getSetting('creatorName')
		};

		voidConfirmBtn.disabled = true;
		try {
			const contactForVoid = await ipcRenderer.invoke('void-journal-entry', voidEntry);
			if (!contactForVoid.didFail) {
				alert("Successfully Voided Journal Entry!");
				closeVoidModal();
				loadWorkspaceData();
			} else {
				alert(formatMessageAmounts(contactForVoid.message));
			}
		} catch (err) {
			console.log("Client error: ", err);
		} finally {
			voidConfirmBtn.disabled = false;
		}
	});

	document.getElementById("journalDeleteCloseBtn").addEventListener("click", closeDeleteModal);
	document.getElementById("journalDeleteCancelBtn").addEventListener("click", closeDeleteModal);
	document.getElementById("journalDeleteBackdrop").addEventListener("click", closeDeleteModal);

	deleteConfirmBtn.addEventListener("click", async (e) => {
		if (control.deletingEntryStatus === 'POSTED') {
			const adminPin = getSetting('adminPin');
			const enteredPin = document.getElementById("journalDeletePinInput").value;
			if (!adminPin) {
				alert("No admin PIN is set. Set a Delete authorization PIN in Settings before deleting posted records.");
				return;
			}
			if (enteredPin !== adminPin) {
				alert("Invalid authorization PIN.");
				return;
			}
		}

		const deleteEntry = {
			BusinessID: getBusinessId(),
			EntryID: control.deletingEntryID,
			DeletedBy: getSetting('creatorName')
		};

		deleteConfirmBtn.disabled = true;
		try {
			const contactForDelete = await ipcRenderer.invoke('delete-journal-entry', deleteEntry);
			if (!contactForDelete.didFail) {
				alert("Successfully Deleted Journal Entry!");
				closeDeleteModal();
				loadWorkspaceData();
			} else {
				alert(formatMessageAmounts(contactForDelete.message));
			}
		} catch (err) {
			console.log("Client error: ", err);
		} finally {
			deleteConfirmBtn.disabled = false;
		}
	});

	saveBtn.addEventListener("click", async (e) => {
		const lineRows = document.querySelectorAll("#journalEntryLines .je-line");
		const isEditing = control.editingEntryID !== null;
		const entry = {
			BusinessID: getBusinessId(),
			EntryID: control.editingEntryID,
			EntryDate: document.getElementById("entryDateInput").value,
			ReferenceNo: document.getElementById("entryReferenceInput").value,
			Description: document.getElementById("entryDescriptionInput").value,
			Status: document.getElementById("entryStatusInput").value,
			CreatedBy: document.getElementById("entryCreatedByInput").value,
			EditedBy: getSetting('creatorName'),
			Lines: Array.from(lineRows).map((row) => ({
				AccountID: row.querySelector('select').value,
				Debit: toCentavos(row.querySelector('.je-debit-input').value),
				Credit: toCentavos(row.querySelector('.je-credit-input').value)
			}))
		};

		saveBtn.disabled = true;
		try {
			const contactForEntry = await ipcRenderer.invoke(isEditing ? 'edit-journal-entry' : 'add-journal-entry', entry);
			if (!contactForEntry.didFail) {
				alert(isEditing ? "Successfully Updated Journal Entry!" : "Successfully Added Journal Entry!");
				closeEntryModal();
				loadWorkspaceData();
			} else {
				alert(formatMessageAmounts(contactForEntry.message));
			}
		} catch (err) {
			console.log("Client error: ", err);
		} finally {
			saveBtn.disabled = false;
		}
	});

	document.getElementById("addEntryBtn").addEventListener("click", (e) => control.openJournalEntryModal());
	document.getElementById("printJournalBtn").addEventListener("click", (e) => printReport());

	const filterButtons = document.querySelectorAll(`#${control.name} .coa-filters button[data-filter]`);
	filterButtons.forEach((button) => {
		button.addEventListener('click', (e) => {
			filterButtons.forEach((other) => other.classList.remove('is-active'));
			button.classList.add('is-active');
			control.activeFilter = button.dataset.filter;
			control.renderEntryRows(control.entries);
		});
	});

	document.getElementById("searchJournalInput").addEventListener("input", (e) => {
		control.activeSearch = e.target.value.trim().toLowerCase();
		control.renderEntryRows(control.entries);
	});

	document.getElementById("hideVoidedEntriesInput").addEventListener("change", (e) => {
		control.hideVoided = e.target.checked;
		control.renderEntryRows(control.entries);
	});

	control.refreshSubtitle();
};

control.openJournalEntryModal = async () => {
	if (getBusinessId() < 0) return;

	const [getAccounts, getJournal] = await Promise.all([
		ipcRenderer.invoke('get-all-accounts', getBusinessId()),
		ipcRenderer.invoke('get-journal-entries', getBusinessId())
	]);
	if (getAccounts.didFail) {
		alert(formatMessageAmounts(getAccounts.message));
		return;
	}
	if (getJournal.didFail) {
		alert(formatMessageAmounts(getJournal.message));
		return;
	}

	control.editingEntryID = null;
	control.modalAccounts = getAccounts.message;
	control.entries = getJournal.message;
	control.renderEntryRows(control.entries);
	document.getElementById("journalEntryTitle").textContent = "Add journal entry";
	document.getElementById("journalEntrySaveBtn").textContent = "Save entry";
	document.getElementById("entryDateInput").value = new Date().toISOString().slice(0, 10);
	document.getElementById("entryReferenceInput").value = generateJournalEntryNumber(control.entries);
	document.getElementById("entryDescriptionInput").value = "";
	document.getElementById("entryStatusInput").value = "DRAFT";
	document.getElementById("entryCreatedByInput").value = getSetting('creatorName');
	document.getElementById("journalEntryLines").innerHTML = "";
	control.lineUndoStack = [];
	control.lineRedoStack = [];

	control.addJournalLine(control.modalAccounts);
	control.addJournalLine(control.modalAccounts);
	control.updateLineHistoryButtons();
	control.applyLinesHeight();
	document.getElementById("journalEntryModal").classList.add("is-active");
};

control.openEditJournalEntryModal = async (entry) => {
	if (getBusinessId() < 0) return;

	const [getAccounts, getJournal] = await Promise.all([
		ipcRenderer.invoke('get-all-accounts', getBusinessId()),
		ipcRenderer.invoke('get-journal-entries', getBusinessId())
	]);
	if (getAccounts.didFail) {
		alert(formatMessageAmounts(getAccounts.message));
		return;
	}
	if (getJournal.didFail) {
		alert(formatMessageAmounts(getJournal.message));
		return;
	}

	control.editingEntryID = entry.EntryID;
	control.modalAccounts = getAccounts.message;
	control.entries = getJournal.message;
	control.renderEntryRows(control.entries);
	document.getElementById("journalEntryTitle").textContent = "Edit journal entry";
	document.getElementById("journalEntrySaveBtn").textContent = "Save changes";
	document.getElementById("entryDateInput").value = String(entry.EntryDate).slice(0, 10);
	document.getElementById("entryReferenceInput").value = entry.ReferenceNo;
	document.getElementById("entryDescriptionInput").value = entry.Description;
	document.getElementById("entryStatusInput").value = entry.Status || 'DRAFT';
	document.getElementById("entryCreatedByInput").value = entry.CreatedBy || getSetting('creatorName');
	document.getElementById("journalEntryLines").innerHTML = "";
	control.lineUndoStack = [];
	control.lineRedoStack = [];

	for (const line of entry.lines) {
		control.addJournalLine(control.modalAccounts, {
			accountID: line.AccountID,
			debit: line.Debit / 100,
			credit: line.Credit / 100
		});
	}
	control.updateLineHistoryButtons();
	control.applyLinesHeight();
	document.getElementById("journalEntryModal").classList.add("is-active");
};

control.openVoidModal = (entry) => {
	control.voidingEntryID = entry.EntryID;
	document.getElementById("journalVoidMessage").textContent =
		`Void ${entry.ReferenceNo} — ${entry.Description}? Voided entries stay in the journal but no longer affect balances.`;
	document.getElementById("journalVoidModal").classList.add("is-active");
};

control.openDeleteModal = (entry) => {
	control.deletingEntryID = entry.EntryID;
	control.deletingEntryStatus = entry.Status;
	const pinField = document.getElementById("journalDeletePinField");
	const pinInput = document.getElementById("journalDeletePinInput");
	pinInput.value = "";

	if (entry.Status === 'POSTED') {
		document.getElementById("journalDeleteMessage").textContent =
			`Authorized delete: ${entry.ReferenceNo} — ${entry.Description} is POSTED. Deleting removes it from records. Enter admin PIN to continue.`;
		pinField.style.display = 'block';
	} else {
		document.getElementById("journalDeleteMessage").textContent =
			`Delete ${entry.ReferenceNo} — ${entry.Description}? This will permanently remove the journal entry.`;
		pinField.style.display = 'none';
	}

	document.getElementById("journalDeleteModal").classList.add("is-active");
};

control.addJournalLine = (accounts, lineValues) => {
	const lineContainer = document.getElementById("journalEntryLines");
	if (!accounts) return;

	const lineRow = document.createElement('div');
	const accountSelect = document.createElement('select');
	const debitInput = document.createElement('input');
	const creditInput = document.createElement('input');

	lineRow.className = 'je-line';
	accountSelect.className = 'je-account-select';
	debitInput.className = 'je-debit-input';
	creditInput.className = 'je-credit-input';

	debitInput.type = 'text';
	creditInput.type = 'text';
	debitInput.inputMode = 'decimal';
	creditInput.inputMode = 'decimal';
	debitInput.placeholder = 'Debit';
	creditInput.placeholder = 'Credit';
	bindAmountInput(debitInput);
	bindAmountInput(creditInput);

	for (const account of accounts) {
		const option = document.createElement('option');
		option.value = account.AccountID;
		option.textContent = `${account.AccountCode} - ${account.AccountName}`;
		accountSelect.appendChild(option);
	}

	if (lineValues) {
		accountSelect.value = lineValues.accountID;
		debitInput.value = formatAmountInput(lineValues.debit);
		creditInput.value = formatAmountInput(lineValues.credit);
	}

	lineRow.append(accountSelect, debitInput, creditInput);
	lineContainer.appendChild(lineRow);
};

control.captureJournalLines = () => Array.from(document.querySelectorAll("#journalEntryLines .je-line")).map((row) => ({
	accountID: row.querySelector('.je-account-select').value,
	debit: row.querySelector('.je-debit-input').value,
	credit: row.querySelector('.je-credit-input').value
}));

control.restoreJournalLines = (lines) => {
	document.getElementById("journalEntryLines").innerHTML = "";
	for (const line of lines) {
		control.addJournalLine(control.modalAccounts, line);
	}
	control.updateLineHistoryButtons();
};

control.undoJournalLine = () => {
	if (control.lineUndoStack.length === 0) return;

	control.lineRedoStack.push(control.captureJournalLines());
	control.restoreJournalLines(control.lineUndoStack.pop());
};

control.redoJournalLine = () => {
	if (control.lineRedoStack.length === 0) return;

	control.lineUndoStack.push(control.captureJournalLines());
	control.restoreJournalLines(control.lineRedoStack.pop());
};

control.updateLineHistoryButtons = () => {
	document.getElementById("undoJournalLineBtn").disabled = control.lineUndoStack.length === 0;
	document.getElementById("redoJournalLineBtn").disabled = control.lineRedoStack.length === 0;
};

control.applyLinesHeight = () => {
	document.getElementById("journalEntryLines").style.setProperty('--je-lines-height', `${control.linesHeight}rem`);
	document.getElementById("journalLinesHeightInput").value = control.linesHeight;
	document.getElementById("journalLinesHeightValue").textContent = `${control.linesHeight}rem`;
};

control.renderEntryRows = (entries) => {
	const journalEntriesTable = document.getElementById("journalEntriesTable");
	journalEntriesTable.innerHTML = "";
	if (!entries) return;

	const displayedEntries = entries.filter(entry =>
		entryMatchesVisibility(entry) && entryMatchesFilter(entry) && entryMatchesSearch(entry));

	if (displayedEntries.length === 0) {
		const tr = document.createElement('tr');
		const empty_ = document.createElement('td');
		const action_ = document.createElement('td');

		empty_.colSpan = 5;
		empty_.textContent = "No journal entries match the current filters.";
		action_.className = 'col-action';

		tr.append(empty_, action_);
		journalEntriesTable.appendChild(tr);
		return;
	}

	for (const entry of displayedEntries) {
		const isVoided = entry.Status === 'VOIDED';

		entry.lines.forEach((line, index) => {
			const tr = document.createElement('tr');
			const date_ = document.createElement('td');
			const particulars_ = document.createElement('td');
			const ref_ = document.createElement('td');
			const debit_ = document.createElement('td');
			const credit_ = document.createElement('td');
			const action_ = document.createElement('td');

			date_.className = 'col-no mono-nums';
			particulars_.className = 'col-title';
			if (index > 0) {
				particulars_.classList.add('indent-credit');
			}
			ref_.className = 'tabular-nums';
			debit_.className = 'text-right mono-nums';
			credit_.className = 'text-right mono-nums';

			date_.textContent = index === 0 ? formatDate(entry.EntryDate) : "";
			particulars_.textContent = line.AccountName;
			ref_.textContent = index === 0 ? entry.ReferenceNo : "";
			debit_.textContent = line.Debit > 0 ? formatAmount(line.Debit) : "";
			credit_.textContent = line.Credit > 0 ? formatAmount(line.Credit) : "";

			if (isVoided) {
				tr.classList.add('is-voided');
			}

			action_.className = 'col-action';
			if (index === 0) {
				const actionWrap = document.createElement('div');
				actionWrap.className = 'je-action-buttons';

				if (entry.Status === 'VOIDED') {
					const badge = document.createElement('span');
					badge.className = 'je-voided-badge';
					badge.textContent = 'VOIDED';
					actionWrap.appendChild(badge);
				} else if (entry.Status === 'DRAFT') {
					const badge = document.createElement('span');
					badge.className = 'je-draft-badge';
					badge.textContent = 'DRAFT';
					actionWrap.appendChild(badge);

					const editButton = document.createElement('button');
					editButton.type = 'button';
					editButton.className = 'je-edit-btn';
					editButton.textContent = 'Edit';
					editButton.addEventListener('click', () => control.openEditJournalEntryModal(entry));
					actionWrap.appendChild(editButton);

					const deleteButton = document.createElement('button');
					deleteButton.type = 'button';
					deleteButton.className = 'je-delete-btn';
					deleteButton.textContent = 'Delete';
					deleteButton.addEventListener('click', () => control.openDeleteModal(entry));
					actionWrap.appendChild(deleteButton);
				} else {
					const voidButton = document.createElement('button');
					voidButton.type = 'button';
					voidButton.className = 'je-void-btn';
					voidButton.textContent = 'Void';
					voidButton.addEventListener('click', () => control.openVoidModal(entry));
					actionWrap.appendChild(voidButton);

					const deleteButton = document.createElement('button');
					deleteButton.type = 'button';
					deleteButton.className = 'je-delete-btn';
					deleteButton.textContent = 'Delete';
					deleteButton.addEventListener('click', () => control.openDeleteModal(entry));
					actionWrap.appendChild(deleteButton);
				}

				action_.appendChild(actionWrap);
			}

			tr.append(date_, particulars_, ref_, debit_, credit_, action_);
			journalEntriesTable.appendChild(tr);
		});

		const noteRow = document.createElement('tr');
		const noteSpacer = document.createElement('td');
		const note = document.createElement('td');
		const noteAction = document.createElement('td');

		noteRow.className = 'entry-note';
		if (isVoided) {
			noteRow.classList.add('is-voided');
		}
		note.colSpan = 4;
		note.textContent = entry.Description;
		noteAction.className = 'col-action';

		noteRow.append(noteSpacer, note, noteAction);
		journalEntriesTable.appendChild(noteRow);
	}
};

control.refreshSubtitle = () => {
	const subtitle = document.getElementById("journalEntriesSubtitle");
	if (!subtitle) return;

	const periodStart = getBusinessPeriodStart();
	const periodEnd = getBusinessPeriodEnd();
	const periodLabel = periodStart && periodEnd
		? `${formatDate(periodStart)} to ${formatDate(periodEnd)}`
		: (getBusinessName() || 'Business');

	subtitle.textContent = `General Journal · ${periodLabel}`;
};

control.fetchJournalEntries = async () => {
	if (getBusinessId() < 0) return;

	control.refreshSubtitle();

	const getJournal = await ipcRenderer.invoke('get-journal-entries', getBusinessId());
	if (getJournal.didFail) return getJournal;

	control.entries = getJournal.message;
	control.renderEntryRows(control.entries);
};

export default control;
