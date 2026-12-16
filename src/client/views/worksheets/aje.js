import { getBusinessId, getBusinessName } from '../../renderer.js';
import { getSetting } from '../../settings.js';
import { loadWorkspaceData } from '../businessMenu.js';
import { initWorkspaceNav, renderWorkspaceLayout } from '../workspaceHeader.js';
import { bindAmountInput, fetchAccounts, formatAmount, formatAmountInput, formatDate, formatMessageAmounts, parseAmountInput } from './reportData.js';
const { ipcRenderer } = require('electron');

const control = {};

control.name = 'aje';
control.entries = null;
control.activeFilter = '';
control.activeSearch = '';
control.modalAccounts = [];
control.lineUndoStack = [];
control.lineRedoStack = [];
control.linesHeight = 16;
control.deletingAdjustmentID = null;
control.deletingAdjustmentStatus = null;
control.editingAdjustmentID = null;

const toCentavos = (value) => Math.round(Number(parseAmountInput(value) || 0) * 100);

const generateAdjustmentReferenceNumber = (entries) => {
	const prefix = `AJE-${getBusinessId()}-`;
	const highestSequence = (entries || []).reduce((highest, entry) => {
		const reference = String(entry.ReferenceNo || '');
		if (!reference.startsWith(prefix)) return highest;

		const sequence = Number(reference.slice(prefix.length));
		return Number.isFinite(sequence) ? Math.max(highest, sequence) : highest;
	}, 0);

	return `${prefix}${String(highestSequence + 1).padStart(4, '0')}`;
};

control.render = () => {
	return renderWorkspaceLayout(
		control.name,
		`
			<div class="coa-header">
				<div>
					<h2>Adjusting Journal Entries (AJE)</h2>
					<p class="coa-subtitle">${getBusinessName() || 'Business'}</p>
				</div>
				<div class="coa-actions">
					<input type="search" id="searchAdjustmentsInput" placeholder="Search date, ref, description, or account">
					<button type="button" class="coa-primary-btn" id="addAdjustmentBtn">Add AJE +</button>
				</div>
			</div>

			<div class="coa-filters">
				<button type="button" class="is-active" data-filter="">All</button>
				<button type="button" data-filter="Deferral">Deferrals</button>
				<button type="button" data-filter="Accrual">Accruals</button>
				<button type="button" data-filter="Depreciation">Depreciation</button>
				<button type="button" data-filter="Other">Other</button>
			</div>

			<div class="coa-table-wrap">
				<table class="coa-table">
					<thead>
						<tr>
							<th class="col-no">Date</th>
							<th>Ref. no.</th>
							<th class="col-title">Particulars</th>
							<th>Type</th>
							<th class="text-right">Debit</th>
							<th class="text-right">Credit</th>
							<th class="col-action">Action</th>
						</tr>
					</thead>
					<tbody id="adjustmentsTable"></tbody>
				</table>
			</div>

			<div class="coa-edit-modal je-entry-modal aje-entry-modal" id="adjustmentModal">
				<div class="coa-edit-modal-backdrop" id="adjustmentBackdrop"></div>
				<div class="coa-edit-modal-panel" role="dialog" aria-modal="true" aria-labelledby="adjustmentTitle">
					<div class="coa-edit-modal-header">
						<h3 id="adjustmentTitle">Add adjusting entry</h3>
						<button type="button" class="coa-edit-modal-close" id="adjustmentCloseBtn">&times;</button>
					</div>

					<div class="coa-edit-modal-body">
						<div class="coa-edit-modal-field">
							<label for="adjustmentDateInput">Date</label>
							<input type="date" id="adjustmentDateInput">
						</div>
						<div class="coa-edit-modal-field">
							<label for="adjustmentReferenceInput">Reference no.</label>
							<div class="je-reference-field">
								<input type="text" id="adjustmentReferenceInput">
								<button type="button" class="je-history-btn" id="autoAdjustmentReferenceBtn">Auto</button>
							</div>
						</div>
						<div class="coa-edit-modal-field">
							<label for="adjustmentTypeInput">Type</label>
							<select id="adjustmentTypeInput">
								<option value="Deferral">Deferral</option>
								<option value="Accrual">Accrual</option>
								<option value="Depreciation">Depreciation</option>
								<option value="Other">Other</option>
							</select>
						</div>
						<div class="coa-edit-modal-field">
							<label for="adjustmentDescriptionInput">Description</label>
							<input type="text" id="adjustmentDescriptionInput">
						</div>
						<div class="coa-edit-modal-field">
							<label for="adjustmentStatusInput">Status</label>
							<select id="adjustmentStatusInput">
								<option value="DRAFT">Draft (Unposted)</option>
								<option value="POSTED">Posted</option>
							</select>
						</div>
						<div class="coa-edit-modal-field">
							<label for="adjustmentCreatedByInput">Created by</label>
							<input type="text" id="adjustmentCreatedByInput">
						</div>

						<div class="je-line-header">
							<span>Account</span>
							<span>Debit</span>
							<span>Credit</span>
						</div>
						<div id="adjustmentLines"></div>
						<div class="je-line-actions">
							<button type="button" class="je-add-line-btn" id="addAdjustmentLineBtn">Add line +</button>
							<button type="button" class="je-history-btn" id="undoAdjustmentLineBtn" disabled>Undo</button>
							<button type="button" class="je-history-btn" id="redoAdjustmentLineBtn" disabled>Redo</button>
							<label class="je-lines-height-control" for="adjustmentLinesHeightInput">
								<span>Lines height</span>
								<input type="range" id="adjustmentLinesHeightInput" min="8" max="28" step="1" value="16">
								<span class="je-lines-height-value" id="adjustmentLinesHeightValue">16rem</span>
							</label>
						</div>
					</div>

					<div class="coa-edit-modal-footer">
						<button type="button" class="coa-edit-modal-secondary-btn" id="adjustmentCancelBtn">Cancel</button>
						<button type="button" class="coa-edit-modal-primary-btn" id="adjustmentSaveBtn">Save adjustment</button>
					</div>
				</div>
			</div>

			<div class="coa-edit-modal coa-delete-modal je-void-modal" id="adjustmentDeleteModal">
				<div class="coa-edit-modal-backdrop" id="adjustmentDeleteBackdrop"></div>
				<div class="coa-edit-modal-panel" role="dialog" aria-modal="true" aria-labelledby="adjustmentDeleteTitle">
					<div class="coa-edit-modal-header">
						<h3 id="adjustmentDeleteTitle">Delete adjusting entry</h3>
						<button type="button" class="coa-edit-modal-close" id="adjustmentDeleteCloseBtn">&times;</button>
					</div>

					<div class="coa-edit-modal-body">
						<p id="adjustmentDeleteMessage">Are you sure you want to delete this adjusting entry?</p>
						<div class="coa-edit-modal-field" id="adjustmentDeletePinField" style="display: none;">
							<label for="adjustmentDeletePinInput">Authorization PIN</label>
							<input type="password" id="adjustmentDeletePinInput" placeholder="Enter admin PIN">
						</div>
					</div>

					<div class="coa-edit-modal-footer">
						<button type="button" class="coa-edit-modal-secondary-btn" id="adjustmentDeleteCancelBtn">Cancel</button>
						<button type="button" class="coa-edit-modal-primary-btn je-delete-confirm-btn" id="adjustmentDeleteConfirmBtn">Delete adjustment</button>
					</div>
				</div>
			</div>
		`,
	);
};

control.init = () => {
	initWorkspaceNav(control.name);

	const adjustmentModal = document.getElementById("adjustmentModal");
	const saveBtn = document.getElementById("adjustmentSaveBtn");
	const deleteModal = document.getElementById("adjustmentDeleteModal");
	const deleteConfirmBtn = document.getElementById("adjustmentDeleteConfirmBtn");

	const closeAdjustmentModal = () => {
		adjustmentModal.classList.remove("is-active");
	};

	const closeDeleteModal = () => {
		deleteModal.classList.remove("is-active");
	};

	document.getElementById("adjustmentCloseBtn").addEventListener("click", closeAdjustmentModal);
	document.getElementById("adjustmentCancelBtn").addEventListener("click", closeAdjustmentModal);
	document.getElementById("adjustmentBackdrop").addEventListener("click", closeAdjustmentModal);
	document.getElementById("addAdjustmentLineBtn").addEventListener("click", (e) => {
		control.lineUndoStack.push(control.captureAdjustmentLines());
		control.lineRedoStack = [];
		control.addAdjustmentLine(control.modalAccounts);
		control.updateLineHistoryButtons();
	});
	document.getElementById("undoAdjustmentLineBtn").addEventListener("click", (e) => control.undoAdjustmentLine());
	document.getElementById("redoAdjustmentLineBtn").addEventListener("click", (e) => control.redoAdjustmentLine());
	document.getElementById("adjustmentLinesHeightInput").addEventListener("input", (e) => {
		control.linesHeight = Number(e.target.value);
		control.applyLinesHeight();
	});
	document.getElementById("autoAdjustmentReferenceBtn").addEventListener("click", (e) => {
		document.getElementById("adjustmentReferenceInput").value = generateAdjustmentReferenceNumber(control.entries);
	});

	document.addEventListener("keydown", (e) => {
		if (!adjustmentModal.classList.contains("is-active")) return;
		if (!e.ctrlKey || e.key.toLowerCase() !== 'z') return;
		if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

		e.preventDefault();
		if (e.shiftKey) control.redoAdjustmentLine();
		else control.undoAdjustmentLine();
	});

	saveBtn.addEventListener("click", async (e) => {
		const lineRows = document.querySelectorAll("#adjustmentLines .je-line");
		const isEditing = control.editingAdjustmentID !== null;
		const adjustment = {
			BusinessID: getBusinessId(),
			AdjustmentID: control.editingAdjustmentID,
			AdjustmentDate: document.getElementById("adjustmentDateInput").value,
			ReferenceNo: document.getElementById("adjustmentReferenceInput").value,
			AdjustmentType: document.getElementById("adjustmentTypeInput").value,
			Description: document.getElementById("adjustmentDescriptionInput").value,
			Status: document.getElementById("adjustmentStatusInput").value,
			CreatedBy: document.getElementById("adjustmentCreatedByInput").value,
			EditedBy: getSetting('creatorName'),
			Lines: Array.from(lineRows).map((row) => ({
				AccountID: row.querySelector('select').value,
				Debit: toCentavos(row.querySelector('.je-debit-input').value),
				Credit: toCentavos(row.querySelector('.je-credit-input').value)
			}))
		};

		saveBtn.disabled = true;
		try {
			const contactForAdjustment = await ipcRenderer.invoke(isEditing ? 'edit-adjustment' : 'add-adjustment', adjustment);
			if (!contactForAdjustment.didFail) {
				alert(isEditing ? "Successfully Updated Adjusting Entry!" : "Successfully Added Adjusting Entry!");
				closeAdjustmentModal();
				loadWorkspaceData();
			} else {
				alert(formatMessageAmounts(contactForAdjustment.message));
			}
		} catch (err) {
			console.log("Client error: ", err);
		} finally {
			saveBtn.disabled = false;
		}
	});

	document.getElementById("addAdjustmentBtn").addEventListener("click", (e) => control.openAdjustmentModal());

	document.getElementById("adjustmentDeleteCloseBtn").addEventListener("click", closeDeleteModal);
	document.getElementById("adjustmentDeleteCancelBtn").addEventListener("click", closeDeleteModal);
	document.getElementById("adjustmentDeleteBackdrop").addEventListener("click", closeDeleteModal);

	deleteConfirmBtn.addEventListener("click", async (e) => {
		if (control.deletingAdjustmentStatus === 'POSTED') {
			const adminPin = getSetting('adminPin');
			const enteredPin = document.getElementById("adjustmentDeletePinInput").value;
			if (!adminPin) {
				alert("No admin PIN is set. Set a Delete authorization PIN in Settings before deleting posted records.");
				return;
			}
			if (enteredPin !== adminPin) {
				alert("Invalid authorization PIN.");
				return;
			}
		}

		const adjustment = {
			BusinessID: getBusinessId(),
			AdjustmentID: control.deletingAdjustmentID,
			DeletedBy: getSetting('creatorName')
		};

		deleteConfirmBtn.disabled = true;
		try {
			const contactForDelete = await ipcRenderer.invoke('delete-adjustment', adjustment);
			if (!contactForDelete.didFail) {
				alert("Successfully Deleted Adjusting Entry!");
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

	const filterButtons = document.querySelectorAll(`#${control.name} .coa-filters button[data-filter]`);
	filterButtons.forEach((button) => {
		button.addEventListener('click', (e) => {
			filterButtons.forEach((other) => other.classList.remove('is-active'));
			button.classList.add('is-active');
			control.activeFilter = button.dataset.filter;
			control.renderAdjustmentRows(control.entries);
		});
	});

	document.getElementById("searchAdjustmentsInput").addEventListener("input", (e) => {
		control.activeSearch = e.target.value.trim().toLowerCase();
		control.renderAdjustmentRows(control.entries);
	});
};

control.updateSubtitle = () => {
	const subtitle = document.querySelector(`#${control.name} .coa-subtitle`);
	if (subtitle) {
		subtitle.textContent = getBusinessName() || 'Business';
	}
};

control.openAdjustmentModal = async () => {
	if (getBusinessId() < 0) return;

	const [getAccounts, getEntries] = await Promise.all([
		fetchAccounts(),
		ipcRenderer.invoke('get-adjustments', getBusinessId())
	]);
	if (!getAccounts) return;
	if (getEntries.didFail) {
		alert(formatMessageAmounts(getEntries.message));
		return;
	}

	control.editingAdjustmentID = null;
	control.modalAccounts = getAccounts;
	control.entries = getEntries.message;
	control.renderAdjustmentRows(control.entries);

	document.getElementById("adjustmentTitle").textContent = "Add adjusting entry";
	document.getElementById("adjustmentSaveBtn").textContent = "Save adjustment";
	document.getElementById("adjustmentDateInput").value = new Date().toISOString().slice(0, 10);
	document.getElementById("adjustmentReferenceInput").value = generateAdjustmentReferenceNumber(control.entries);
	document.getElementById("adjustmentTypeInput").value = "Deferral";
	document.getElementById("adjustmentDescriptionInput").value = "";
	document.getElementById("adjustmentStatusInput").value = "DRAFT";
	document.getElementById("adjustmentCreatedByInput").value = getSetting('creatorName');
	document.getElementById("adjustmentLines").innerHTML = "";
	control.lineUndoStack = [];
	control.lineRedoStack = [];

	control.addAdjustmentLine(control.modalAccounts);
	control.addAdjustmentLine(control.modalAccounts);
	control.updateLineHistoryButtons();
	control.applyLinesHeight();
	document.getElementById("adjustmentModal").classList.add("is-active");
};

control.openEditAdjustmentModal = async (entry) => {
	if (getBusinessId() < 0) return;

	const [getAccounts, getEntries] = await Promise.all([
		fetchAccounts(),
		ipcRenderer.invoke('get-adjustments', getBusinessId())
	]);
	if (!getAccounts) return;
	if (getEntries.didFail) {
		alert(formatMessageAmounts(getEntries.message));
		return;
	}

	control.editingAdjustmentID = entry.AdjustmentID;
	control.modalAccounts = getAccounts;
	control.entries = getEntries.message;
	control.renderAdjustmentRows(control.entries);

	document.getElementById("adjustmentTitle").textContent = "Edit adjusting entry";
	document.getElementById("adjustmentSaveBtn").textContent = "Save changes";
	document.getElementById("adjustmentDateInput").value = String(entry.AdjustmentDate).slice(0, 10);
	document.getElementById("adjustmentReferenceInput").value = entry.ReferenceNo;
	document.getElementById("adjustmentTypeInput").value = entry.AdjustmentType;
	document.getElementById("adjustmentDescriptionInput").value = entry.Description;
	document.getElementById("adjustmentStatusInput").value = entry.Status || 'DRAFT';
	document.getElementById("adjustmentCreatedByInput").value = entry.CreatedBy || getSetting('creatorName');
	document.getElementById("adjustmentLines").innerHTML = "";
	control.lineUndoStack = [];
	control.lineRedoStack = [];

	for (const line of entry.lines) {
		control.addAdjustmentLine(control.modalAccounts, {
			accountID: line.AccountID,
			debit: line.Debit / 100,
			credit: line.Credit / 100
		});
	}
	control.updateLineHistoryButtons();
	control.applyLinesHeight();
	document.getElementById("adjustmentModal").classList.add("is-active");
};

control.openDeleteModal = (entry) => {
	control.deletingAdjustmentID = entry.AdjustmentID;
	control.deletingAdjustmentStatus = entry.Status;
	const pinField = document.getElementById("adjustmentDeletePinField");
	const pinInput = document.getElementById("adjustmentDeletePinInput");
	pinInput.value = "";

	if (entry.Status === 'POSTED') {
		document.getElementById("adjustmentDeleteMessage").textContent =
			`Authorized delete: ${entry.ReferenceNo} — ${entry.Description} is POSTED. Deleting removes it from records. Enter admin PIN to continue.`;
		pinField.style.display = 'block';
	} else {
		document.getElementById("adjustmentDeleteMessage").textContent =
			`Delete ${entry.ReferenceNo} — ${entry.Description}? This will permanently remove the adjusting entry.`;
		pinField.style.display = 'none';
	}

	document.getElementById("adjustmentDeleteModal").classList.add("is-active");
};

control.addAdjustmentLine = (accounts, line = null) => {
	const lineContainer = document.getElementById("adjustmentLines");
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

	if (line) {
		accountSelect.value = line.accountID;
		debitInput.value = formatAmountInput(line.debit);
		creditInput.value = formatAmountInput(line.credit);
	}

	lineRow.append(accountSelect, debitInput, creditInput);
	lineContainer.appendChild(lineRow);
};

control.captureAdjustmentLines = () => Array.from(document.querySelectorAll("#adjustmentLines .je-line")).map((row) => ({
	accountID: row.querySelector('select').value,
	debit: row.querySelector('.je-debit-input').value,
	credit: row.querySelector('.je-credit-input').value
}));

control.restoreAdjustmentLines = (lines) => {
	document.getElementById("adjustmentLines").innerHTML = "";
	for (const line of lines) {
		control.addAdjustmentLine(control.modalAccounts, line);
	}
	control.updateLineHistoryButtons();
};

control.undoAdjustmentLine = () => {
	if (control.lineUndoStack.length === 0) return;

	control.lineRedoStack.push(control.captureAdjustmentLines());
	control.restoreAdjustmentLines(control.lineUndoStack.pop());
};

control.redoAdjustmentLine = () => {
	if (control.lineRedoStack.length === 0) return;

	control.lineUndoStack.push(control.captureAdjustmentLines());
	control.restoreAdjustmentLines(control.lineRedoStack.pop());
};

control.updateLineHistoryButtons = () => {
	document.getElementById("undoAdjustmentLineBtn").disabled = control.lineUndoStack.length === 0;
	document.getElementById("redoAdjustmentLineBtn").disabled = control.lineRedoStack.length === 0;
};

control.applyLinesHeight = () => {
	document.getElementById("adjustmentLines").style.setProperty('--je-lines-height', `${control.linesHeight}rem`);
	document.getElementById("adjustmentLinesHeightInput").value = control.linesHeight;
	document.getElementById("adjustmentLinesHeightValue").textContent = `${control.linesHeight}rem`;
};

control.fetchAdjustments = async () => {
	if (getBusinessId() < 0) return null;

	const getEntries = await ipcRenderer.invoke('get-adjustments', getBusinessId());
	if (getEntries.didFail) return getEntries;

	control.entries = getEntries.message;
	control.renderAdjustmentRows(control.entries);
	return control.entries;
};

control.renderAdjustmentRows = (entries) => {
	const tableBody = document.getElementById("adjustmentsTable");
	tableBody.innerHTML = "";
	control.updateSubtitle();
	if (!entries) return;

	const displayedEntries = entries.filter((entry) => {
		const matchesFilter = !control.activeFilter || entry.AdjustmentType === control.activeFilter;
		const matchesSearch = !control.activeSearch ||
			entry.AdjustmentDate.toLowerCase().includes(control.activeSearch) ||
			entry.Description.toLowerCase().includes(control.activeSearch) ||
			String(entry.ReferenceNo || '').toLowerCase().includes(control.activeSearch) ||
			entry.lines.some((line) =>
				String(line.AccountCode || '').toLowerCase().includes(control.activeSearch) ||
				String(line.AccountName || '').toLowerCase().includes(control.activeSearch));
		return matchesFilter && matchesSearch;
	});

	if (displayedEntries.length === 0) {
		const tr = document.createElement('tr');
		const empty_ = document.createElement('td');
		const action_ = document.createElement('td');

		empty_.colSpan = 6;
		empty_.textContent = entries.length > 0 ? "No adjustments match the current filters." : "No adjusting entries yet.";
		action_.className = 'col-action';

		tr.append(empty_, action_);
		tableBody.appendChild(tr);
		return;
	}

	for (const entry of displayedEntries) {
		entry.lines.forEach((line, index) => {
			const tr = document.createElement('tr');
			const date_ = document.createElement('td');
			const ref_ = document.createElement('td');
			const particulars_ = document.createElement('td');
			const type_ = document.createElement('td');
			const debit_ = document.createElement('td');
			const credit_ = document.createElement('td');
			const action_ = document.createElement('td');

			date_.className = 'col-no mono-nums';
			ref_.className = 'mono-nums';
			particulars_.className = 'col-title';
			if (index > 0) particulars_.classList.add('indent-credit');
			debit_.className = 'text-right mono-nums';
			credit_.className = 'text-right mono-nums';

			date_.textContent = index === 0 ? formatDate(entry.AdjustmentDate) : "";
			ref_.textContent = index === 0 ? entry.ReferenceNo : "";
			particulars_.textContent = line.AccountName;
			type_.textContent = index === 0 ? entry.AdjustmentType : "";
			debit_.textContent = line.Debit > 0 ? formatAmount(line.Debit) : "";
			credit_.textContent = line.Credit > 0 ? formatAmount(line.Credit) : "";

			action_.className = 'col-action';
			if (index === 0) {
				const actionWrap = document.createElement('div');
				actionWrap.className = 'je-action-buttons';

				if (entry.Status === 'DRAFT') {
					const badge = document.createElement('span');
					badge.className = 'je-draft-badge';
					badge.textContent = 'DRAFT';
					actionWrap.appendChild(badge);

					const editButton = document.createElement('button');
					editButton.type = 'button';
					editButton.className = 'je-edit-btn';
					editButton.textContent = 'Edit';
					editButton.addEventListener('click', () => control.openEditAdjustmentModal(entry));
					actionWrap.appendChild(editButton);

					const deleteButton = document.createElement('button');
					deleteButton.type = 'button';
					deleteButton.className = 'je-delete-btn';
					deleteButton.textContent = 'Delete';
					deleteButton.addEventListener('click', () => control.openDeleteModal(entry));
					actionWrap.appendChild(deleteButton);
				} else {
					const badge = document.createElement('span');
					badge.className = 'je-posted-badge';
					badge.textContent = entry.Status || 'POSTED';
					actionWrap.appendChild(badge);

					const deleteButton = document.createElement('button');
					deleteButton.type = 'button';
					deleteButton.className = 'je-delete-btn';
					deleteButton.textContent = 'Delete';
					deleteButton.addEventListener('click', () => control.openDeleteModal(entry));
					actionWrap.appendChild(deleteButton);
				}

				action_.appendChild(actionWrap);
			}

			tr.append(date_, ref_, particulars_, type_, debit_, credit_, action_);
			tableBody.appendChild(tr);
		});

		const noteRow = document.createElement('tr');
		const noteSpacer = document.createElement('td');
		const note = document.createElement('td');
		const noteAction = document.createElement('td');
		noteRow.className = 'entry-note';
		note.colSpan = 5;
		note.textContent = entry.Description;
		noteAction.className = 'col-action';
		noteRow.append(noteSpacer, note, noteAction);
		tableBody.appendChild(noteRow);
	}
};

export default control;
