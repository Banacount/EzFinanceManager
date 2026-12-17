import { getBusinessName, getBusinessPeriodEnd, getBusinessPeriodStart } from '../../renderer.js';
import { initWorkspaceNav, renderWorkspaceLayout } from '../workspaceHeader.js';
import { displayBalance, fetchPostedAdjustmentLines, fetchPostedJournalLines, formatAmount, formatDate, formatMessageAmounts, groupAccountLines, signedBalance } from './reportData.js';
const { ipcRenderer } = require('electron');

const control = {};

control.name = 'ledger';
control.lines = [];
control.originalLines = [];
control.adjustmentLines = [];
control.activeClassification = '';
control.activeSearch = '';
control.activeView = 'original';
control.useTAccountView = false;

control.render = () => {
	return renderWorkspaceLayout(
		control.name,
		`
			<div class="coa-header">
				<div>
					<h2>General Ledger</h2>
					<p class="coa-subtitle">Account postings</p>
				</div>
				<div class="coa-actions">
					<input type="search" id="searchLedgerInput" placeholder="Search account title">
					<button type="button" class="coa-secondary-btn" id="exportLedgerPdfBtn">Export PDF</button>
					<button type="button" class="coa-secondary-btn" id="exportLedgerBtn">Export ledger</button>
				</div>
			</div>

			<div class="coa-filters">
				<button type="button" class="is-active" data-view="original">Original (Unadjusted)</button>
				<button type="button" data-view="adjusted">Adjusted</button>
			</div>

			<div class="coa-filters">
				<button type="button" class="is-active" data-classification="">All</button>
				<button type="button" data-classification="Asset">Assets</button>
				<button type="button" data-classification="Liability">Liabilities</button>
				<button type="button" data-classification="Equity">Equity</button>
				<button type="button" data-classification="Income">Income</button>
				<button type="button" data-classification="Expenses">Expenses</button>
				<label class="ledger-view-toggle">
					<input type="checkbox" id="tAccountViewInput">
					T-account view
				</label>
			</div>

			<div id="ledgerReport"></div>
		`,
	);
};

control.init = () => {
	initWorkspaceNav(control.name);

	const viewButtons = document.querySelectorAll(`#${control.name} .coa-filters button[data-view]`);
	viewButtons.forEach((button) => {
		button.addEventListener('click', (e) => {
			viewButtons.forEach((other) => other.classList.remove('is-active'));
			button.classList.add('is-active');
			control.activeView = button.dataset.view;
			control.load();
		});
	});

	const classificationButtons = document.querySelectorAll(`#${control.name} .coa-filters button[data-classification]`);
	classificationButtons.forEach((button) => {
		button.addEventListener('click', (e) => {
			classificationButtons.forEach((other) => other.classList.remove('is-active'));
			button.classList.add('is-active');
			control.activeClassification = button.dataset.classification;
			control.renderLedger();
		});
	});

	document.getElementById("searchLedgerInput").addEventListener("input", (e) => {
		control.activeSearch = e.target.value.trim().toLowerCase();
		control.renderLedger();
	});

	document.getElementById("tAccountViewInput").addEventListener("change", (e) => {
		control.useTAccountView = e.target.checked;
		control.renderLedger();
	});

	document.getElementById("exportLedgerPdfBtn").addEventListener("click", (e) => control.exportLedgerPdf());
	document.getElementById("exportLedgerBtn").addEventListener("click", (e) => control.exportLedger());

	control.load();
};

control.updateSubtitle = () => {
	const subtitle = document.querySelector(`#${control.name} .coa-subtitle`);
	if (subtitle) {
		const periodStart = getBusinessPeriodStart();
		const periodEnd = getBusinessPeriodEnd();
		const periodLabel = periodStart && periodEnd
			? `${formatDate(periodStart)} to ${formatDate(periodEnd)}`
			: '';
		const viewLabel = control.activeView === 'adjusted' ? 'Adjusted' : 'Original (Unadjusted)';
		subtitle.textContent = periodLabel
			? `${getBusinessName() || 'Business'} · ${viewLabel} · ${periodLabel}`
			: `${getBusinessName() || 'Business'} · ${viewLabel}`;
	}
};

control.accountMatchesFilters = (account) => {
	if (control.activeClassification) {
		const accountType = control.activeClassification === 'Equity' ? 'Owners Equity' : control.activeClassification;
		if (account.accountType !== accountType) return false;
	}

	if (control.activeSearch) {
		return account.accountCode.toLowerCase().includes(control.activeSearch) ||
			account.accountName.toLowerCase().includes(control.activeSearch);
	}

	return true;
};

control.visibleAccounts = () => {
	return groupAccountLines(control.lines).filter(account => control.accountMatchesFilters(account));
};

control.sideAmountText = (value) => {
	if (value === 0) return formatAmount(0);
	return `${formatAmount(Math.abs(value))} ${value > 0 ? 'Dr' : 'Cr'}`;
};

control.adjustmentImpactAccounts = () => {
	const originalTotals = new Map();

	for (const line of control.originalLines) {
		if (!originalTotals.has(line.AccountCode)) {
			originalTotals.set(line.AccountCode, {
				accountCode: line.AccountCode,
				debit: 0,
				credit: 0
			});
		}

		const total = originalTotals.get(line.AccountCode);
		total.debit += line.Debit;
		total.credit += line.Credit;
	}

	return groupAccountLines(control.adjustmentLines)
		.filter(account => control.accountMatchesFilters(account))
		.map((account) => {
			const original = originalTotals.get(account.accountCode) || { debit: 0, credit: 0 };
			const originalSide = original.debit - original.credit;
			const adjustmentSide = account.debit - account.credit;
			const adjustedSide = originalSide + adjustmentSide;
			let effect = 'No change';

			if (adjustmentSide !== 0) {
				if (account.normalBalance === 'Debit') {
					effect = adjustmentSide > 0 ? 'Increase' : 'Deduction';
				} else {
					effect = adjustmentSide < 0 ? 'Increase' : 'Deduction';
				}
			}

			return {
				...account,
				originalSide,
				adjustmentSide,
				adjustedSide,
				effect
			};
		});
};

control.renderAdjustmentImpact = (report) => {
	const accounts = control.adjustmentImpactAccounts();
	const block = document.createElement('div');
	const title = document.createElement('h3');
	const note = document.createElement('p');
	const tableWrap = document.createElement('div');
	const table = document.createElement('table');
	const thead = document.createElement('thead');
	const headRow = document.createElement('tr');
	const tbody = document.createElement('tbody');

	block.className = 'ledger-block adjustment-impact-block';
	title.textContent = 'Adjustment impact (original vs adjusted)';
	note.className = 'coa-subtitle';
	note.textContent = 'Shows how posted adjusting entries change the original account balances.';
	tableWrap.className = 'coa-table-wrap';
	table.className = 'coa-table adjustment-impact-table';

	for (const label of ['Account', 'Original balance', 'Adjustment debit', 'Adjustment credit', 'Effect', 'Adjusted balance']) {
		const th = document.createElement('th');
		if (label === 'Account') th.className = 'col-title';
		if (label !== 'Account' && label !== 'Effect') th.className = 'text-right';
		th.textContent = label;
		headRow.appendChild(th);
	}

	if (accounts.length === 0) {
		const tr = document.createElement('tr');
		const empty_ = document.createElement('td');
		empty_.colSpan = 6;
		empty_.textContent = "No posted adjusting entries match the current filters.";
		tr.appendChild(empty_);
		tbody.appendChild(tr);
	}

	for (const account of accounts) {
		const tr = document.createElement('tr');
		const account_ = document.createElement('td');
		const original_ = document.createElement('td');
		const debit_ = document.createElement('td');
		const credit_ = document.createElement('td');
		const effect_ = document.createElement('td');
		const adjusted_ = document.createElement('td');

		account_.className = 'col-title';
		original_.className = 'text-right mono-nums';
		debit_.className = 'text-right mono-nums';
		credit_.className = 'text-right mono-nums';
		effect_.className = 'adjustment-effect';
		adjusted_.className = 'text-right mono-nums';

		if (account.effect === 'Deduction') {
			effect_.classList.add('is-deduction');
		} else if (account.effect === 'Increase') {
			effect_.classList.add('is-increase');
		}

		account_.textContent = `${account.accountCode} — ${account.accountName}`;
		original_.textContent = control.sideAmountText(account.originalSide);
		debit_.textContent = account.debit > 0 ? formatAmount(account.debit) : "";
		credit_.textContent = account.credit > 0 ? formatAmount(account.credit) : "";
		effect_.textContent = account.effect;
		adjusted_.textContent = control.sideAmountText(account.adjustedSide);

		tr.append(account_, original_, debit_, credit_, effect_, adjusted_);
		tbody.appendChild(tr);
	}

	thead.appendChild(headRow);
	table.append(thead, tbody);
	tableWrap.appendChild(table);
	block.append(title, note, tableWrap);
	report.appendChild(block);
};

control.exportLedgerPdf = async () => {
	const exportBtn = document.getElementById("exportLedgerPdfBtn");

	document.body.classList.add("printing-ledger");
	exportBtn.disabled = true;

	try {
		const result = await ipcRenderer.invoke('print-ledger-to-pdf');
		if (!result.didFail && result.message) {
			alert("Ledger PDF saved successfully!");
		} else if (result.didFail) {
			alert(formatMessageAmounts(result.message));
		}
	} catch (err) {
		console.log("Client error: ", err);
	} finally {
		document.body.classList.remove("printing-ledger");
		exportBtn.disabled = false;
	}
};

control.exportLedger = async () => {
	const accounts = control.visibleAccounts();
	if (accounts.length === 0) {
		alert("No ledger entries to export.");
		return;
	}

	const rows = [['Date', 'Account code', 'Account title', 'Description', 'Debit', 'Credit', 'Balance']];

	for (const account of accounts) {
		let running = 0;
		for (const line of account.lines) {
			running += line.Debit - line.Credit;
			rows.push([
				line.EntryDate || line.AdjustmentDate,
				account.accountCode,
				account.accountName,
				line.Description,
				(line.Debit / 100).toFixed(2),
				line.Credit > 0 ? (line.Credit / 100).toFixed(2) : "",
				(displayBalance(account, running) / 100).toFixed(2)
			]);
		}
	}

	const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
	const businessName = (getBusinessName() || 'business').replace(/[^a-z0-9]+/gi, '-').toLowerCase();

	try {
		const result = await ipcRenderer.invoke('save-export-file', {
			title: 'Save ledger CSV',
			defaultPath: `ledger-${control.activeView}-${businessName}.csv`,
			filters: [{ name: 'CSV Files', extensions: ['csv'] }],
			content: csv
		});

		if (!result.didFail && result.message) {
			alert("Ledger CSV saved successfully!");
		} else if (result.didFail) {
			alert(formatMessageAmounts(result.message));
		}
	} catch (err) {
		console.log("Client error: ", err);
	}
};

control.fetchLedgerLines = async () => {
	const [originalLines, adjustmentLines] = await Promise.all([
		fetchPostedJournalLines(),
		fetchPostedAdjustmentLines()
	]);
	if (!originalLines || !adjustmentLines) return;

	control.originalLines = originalLines;
	control.adjustmentLines = adjustmentLines;
	control.lines = control.activeView === 'adjusted'
		? [...originalLines, ...adjustmentLines]
		: originalLines;
	control.renderLedger();
};

control.load = async () => {
	await control.fetchLedgerLines();
};

control.renderLedger = () => {
	const report = document.getElementById('ledgerReport');
	report.innerHTML = "";
	control.updateSubtitle();

	if (control.activeView === 'adjusted') {
		control.renderAdjustmentImpact(report);
	}

	const accounts = control.visibleAccounts();
	if (accounts.length === 0) {
		const empty_ = document.createElement('p');
		empty_.className = 'coa-subtitle';
		empty_.textContent = control.lines.length > 0
			? "No accounts match the current filters."
			: (control.activeView === 'adjusted' ? "No posted journal/adjusting entries yet." : "No posted journal entries yet.");
		report.appendChild(empty_);
		return;
	}

	if (control.useTAccountView) {
		control.renderTAccounts(accounts, report);
		return;
	}

	for (const account of accounts) {
		const block = document.createElement('div');
		const title = document.createElement('h3');
		const tableWrap = document.createElement('div');
		const table = document.createElement('table');
		const thead = document.createElement('thead');
		const headRow = document.createElement('tr');
		const tbody = document.createElement('tbody');

		block.className = 'ledger-block';
		tableWrap.className = 'coa-table-wrap';
		table.className = 'coa-table';
		title.textContent = `${account.accountCode} — ${account.accountName} (${account.accountType})`;

		for (const label of ['Date', 'Description', 'Debit', 'Credit', 'Balance']) {
			const th = document.createElement('th');
			if (label === 'Date') th.className = 'col-no';
			if (label === 'Description') th.className = 'col-title';
			if (label === 'Debit' || label === 'Credit' || label === 'Balance') th.className = 'text-right';
			th.textContent = label;
			headRow.appendChild(th);
		}

		let running = 0;
		for (const line of account.lines) {
			const tr = document.createElement('tr');
			const date_ = document.createElement('td');
			const description_ = document.createElement('td');
			const debit_ = document.createElement('td');
			const credit_ = document.createElement('td');
			const balance_ = document.createElement('td');

			running += line.Debit - line.Credit;
			const displayedBalance = displayBalance(account, running);

			date_.className = 'col-no mono-nums';
			description_.className = 'col-title';
			debit_.className = 'text-right mono-nums';
			credit_.className = 'text-right mono-nums';
			balance_.className = 'text-right mono-nums';

			if (account.normalBalance === 'Debit' ? running < 0 : running > 0) {
				balance_.classList.add('is-credit-over-debit');
			}

			date_.textContent = formatDate(line.EntryDate || line.AdjustmentDate);
			description_.textContent = line.Description;
			debit_.textContent = line.Debit > 0 ? formatAmount(line.Debit) : "";
			credit_.textContent = line.Credit > 0 ? formatAmount(line.Credit) : "";
			balance_.textContent = formatAmount(displayedBalance);

			tr.append(date_, description_, debit_, credit_, balance_);
			tbody.appendChild(tr);
		}

		const footing = document.createElement('tr');
		const footingLabel = document.createElement('td');
		const footingBalance = document.createElement('td');

		footingLabel.className = 'col-title';
		footingLabel.textContent = 'Ending balance';
		footingLabel.colSpan = 5;
		footingBalance.className = 'text-right mono-nums';
		if (account.normalBalance === 'Debit' ? account.credit > account.debit : account.debit > account.credit) {
			footingBalance.classList.add('is-credit-over-debit');
		}
		footingBalance.textContent = formatAmount(signedBalance(account));
		footing.append(footingLabel, footingBalance);
		tbody.appendChild(footing);

		thead.appendChild(headRow);
		table.append(thead, tbody);
		tableWrap.appendChild(table);
		block.append(title, tableWrap);
		report.appendChild(block);
	}
};

control.renderTAccounts = (accounts, report) => {
	for (const account of accounts) {
		const block = document.createElement('div');
		const title = document.createElement('h3');
		const body = document.createElement('div');
		const debitColumn = document.createElement('div');
		const creditColumn = document.createElement('div');
		const debitHeading = document.createElement('div');
		const creditHeading = document.createElement('div');

		block.className = 't-account-block';
		body.className = 't-account-body';
		debitColumn.className = 't-account-column debit';
		creditColumn.className = 't-account-column credit';
		debitHeading.className = 't-account-heading';
		creditHeading.className = 't-account-heading';

		title.textContent = `${account.accountCode} — ${account.accountName} (${account.accountType})`;
		debitHeading.textContent = 'Debit';
		creditHeading.textContent = 'Credit';
		debitColumn.appendChild(debitHeading);
		creditColumn.appendChild(creditHeading);

		const addEntry = (column, line, amount, side) => {
			const entry = document.createElement('div');
			const date_ = document.createElement('span');
			const description_ = document.createElement('span');
			const amount_ = document.createElement('span');

			entry.className = 't-account-entry';
			date_.className = 't-account-date mono-nums';
			description_.className = 't-account-description';
			amount_.className = 't-account-amount mono-nums';

			date_.textContent = formatDate(line.EntryDate || line.AdjustmentDate);
			description_.textContent = line.Description;
			amount_.textContent = formatAmount(amount);

			if (side === 'credit') {
				entry.append(amount_, description_, date_);
			} else {
				entry.append(date_, description_, amount_);
			}
			column.appendChild(entry);
		};

		let totalCreditEntries = 0, totalDebitEntries = 0;
		for (const line of account.lines) {
			if (line.Debit > 0) {
				addEntry(debitColumn, line, line.Debit, 'debit');
				totalDebitEntries++;
			}

			if (line.Credit > 0) {
				addEntry(creditColumn, line, line.Credit, 'credit');
				totalCreditEntries++;
			}
			
		}

		const ending = document.createElement('div');
		const endingLabel = document.createElement('span');
		const endingAmount = document.createElement('span');

		const line = document.createElement('div');
		line.className = 't-account-ending';

		ending.className = 't-account-ending';
		endingLabel.className = 't-account-ending-label';
		endingAmount.className = 't-account-ending-amount mono-nums';
		if (account.normalBalance === 'Debit' ? account.credit > account.debit : account.debit > account.credit) {
			endingAmount.classList.add('is-credit-over-debit');
		}
		endingLabel.textContent = 'Ending balance';
		endingAmount.textContent = formatAmount(Math.abs(signedBalance(account)));
		ending.append(endingLabel, endingAmount);

		if (account.normalBalance === 'Debit') { 
			debitColumn.appendChild(ending);

			if (totalCreditEntries > 0) 
				creditColumn.appendChild(line);
		}
		else {
			creditColumn.appendChild(ending);

			if (totalDebitEntries > 0) 
				debitColumn.appendChild(line);
		}

		body.append(debitColumn, creditColumn);
		block.append(title, body);
		report.appendChild(block);
	}
};

export default control;
