import { getBusinessName, getBusinessPeriodEnd } from '../../renderer.js';
import { initWorkspaceNav, renderWorkspaceLayout } from '../workspaceHeader.js';
import { balanceBySide, fetchPostedAdjustmentLines, fetchPostedJournalLines, formatAmount, formatDate, groupAccountLines, printReport } from './reportData.js';

const control = {};

control.name = 'ajtb';
control.lines = [];
control.adjustedAccountCodes = new Set();
control.showAdjustingEntries = false;

control.render = () => {
	return renderWorkspaceLayout(
		control.name,
		`
			<div class="coa-header">
				<div>
					<h2>Adjusted Trial Balance (AJTB)</h2>
					<p class="coa-subtitle">Adjusted trial balance</p>
					<p class="coa-balance-status" id="ajtbBalanceStatus"></p>
				</div>
				<div class="coa-actions">
					<button type="button" class="coa-secondary-btn" id="printAjtbBtn">Print AJTB</button>
				</div>
			</div>

			<div class="coa-filters">
				<label class="ledger-view-toggle">
					<input type="checkbox" id="showAdjustingEntriesInput">
					Show adjusting entries
				</label>
			</div>

			<div class="coa-table-wrap">
				<table class="coa-table">
					<thead>
						<tr>
							<th class="col-no">No.</th>
							<th class="col-title">Account title</th>
							<th class="text-right">Debit</th>
							<th class="text-right">Credit</th>
						</tr>
					</thead>
					<tbody id="adjustedTrialBalanceRows"></tbody>
				</table>
			</div>
		`,
	);
};

control.init = () => {
	initWorkspaceNav(control.name);
	document.getElementById("printAjtbBtn").addEventListener("click", () => printReport());
	document.getElementById("showAdjustingEntriesInput").addEventListener("change", (e) => {
		control.showAdjustingEntries = e.target.checked;
		control.renderAdjustedTrialBalance();
	});
};

control.updateSubtitle = () => {
	const subtitle = document.querySelector(`#${control.name} .coa-subtitle`);
	if (subtitle) {
		const periodEnd = getBusinessPeriodEnd();
		const periodLabel = periodEnd ? `As of ${formatDate(periodEnd)}` : '';
		subtitle.textContent = periodLabel
			? `${getBusinessName() || 'Business'} · ${periodLabel}`
			: `${getBusinessName() || 'Business'}`;
	}
};

control.fetchAdjustedTrialBalanceLines = async () => {
	const [journalLines, adjustmentLines] = await Promise.all([
		fetchPostedJournalLines(),
		fetchPostedAdjustmentLines()
	]);
	if (!journalLines || !adjustmentLines) return;

	control.lines = [...journalLines, ...adjustmentLines];
	control.adjustedAccountCodes = new Set(adjustmentLines.map(line => line.AccountCode));
	control.renderAdjustedTrialBalance();
};

control.renderAdjustedTrialBalance = () => {
	const tableBody = document.getElementById("adjustedTrialBalanceRows");
	tableBody.innerHTML = "";
	control.updateSubtitle();

	const accounts = groupAccountLines(control.lines);
	const balanceStatus = document.getElementById("ajtbBalanceStatus");
	if (accounts.length === 0) {
		const tr = document.createElement('tr');
		const empty_ = document.createElement('td');
		empty_.colSpan = 4;
		empty_.textContent = "No posted journal or adjusting entries yet.";
		tr.appendChild(empty_);
		tableBody.appendChild(tr);
		if (balanceStatus) {
			balanceStatus.textContent = "";
			balanceStatus.classList.remove('is-balanced', 'is-not-balanced');
		}
		return;
	}

	let totalDebit = 0;
	let totalCredit = 0;

	for (const account of accounts) {
		const tr = document.createElement('tr');
		const no_ = document.createElement('td');
		const title_ = document.createElement('td');
		const debit_ = document.createElement('td');
		const credit_ = document.createElement('td');

		const balance = balanceBySide(account);
		const debitBalance = balance >= 0 ? balance : 0;
		const creditBalance = balance < 0 ? -balance : 0;

		totalDebit += debitBalance;
		totalCredit += creditBalance;

		no_.className = 'col-no tabular-nums';
		title_.className = 'col-title';
		debit_.className = 'text-right mono-nums';
		credit_.className = 'text-right mono-nums';

		no_.textContent = account.accountCode;
		const expectedNormal = ['Asset', 'Expenses'].includes(account.accountType) ? 'Debit' : 'Credit';
		const isContra = account.normalBalance !== expectedNormal;
		const nameSpan = document.createElement('span');
		nameSpan.textContent = account.accountName;
		title_.appendChild(nameSpan);
		if (isContra) {
			const contraTag = document.createElement('span');
			contraTag.className = 'contra-tag';
			contraTag.textContent = 'contra';
			title_.appendChild(contraTag);
		}
		if (control.showAdjustingEntries && control.adjustedAccountCodes.has(account.accountCode)) {
			const ajeTag = document.createElement('span');
			ajeTag.className = 'aje-tag';
			ajeTag.textContent = 'AJE';
			title_.appendChild(ajeTag);
			tr.classList.add('has-adjustment');
		}
		debit_.textContent = debitBalance > 0 ? formatAmount(debitBalance) : "";
		credit_.textContent = creditBalance > 0 ? formatAmount(creditBalance) : "";

		tr.append(no_, title_, debit_, credit_);
		tableBody.appendChild(tr);
	}

	const totalRow = document.createElement('tr');
	const totalSpacer = document.createElement('td');
	const totalTitle = document.createElement('td');
	const totalDebit_ = document.createElement('td');
	const totalCredit_ = document.createElement('td');
	const isBalanced = totalDebit === totalCredit;
	const difference = Math.abs(totalDebit - totalCredit);

	totalRow.className = 'total-row';
	if (!isBalanced) {
		totalRow.classList.add('is-not-balanced');
	}
	totalTitle.className = 'col-title';
	totalDebit_.className = 'text-right mono-nums';
	totalCredit_.className = 'text-right mono-nums';
	totalTitle.textContent = 'Total';
	totalDebit_.textContent = formatAmount(totalDebit);
	totalCredit_.textContent = formatAmount(totalCredit);

	if (balanceStatus) {
		balanceStatus.textContent = isBalanced
			? 'Balanced'
			: `Not balanced — Difference: ${formatAmount(difference)} (review records)`;
		balanceStatus.classList.toggle('is-not-balanced', !isBalanced);
		balanceStatus.classList.toggle('is-balanced', isBalanced);
	}

	totalRow.append(totalSpacer, totalTitle, totalDebit_, totalCredit_);
	tableBody.appendChild(totalRow);

	if (!isBalanced) {
		const differenceRow = document.createElement('tr');
		const differenceSpacer = document.createElement('td');
		const differenceTitle = document.createElement('td');
		const differenceDebit = document.createElement('td');
		const differenceCredit = document.createElement('td');

		differenceRow.className = 'total-row is-not-balanced';
		differenceTitle.className = 'col-title';
		differenceDebit.className = 'text-right mono-nums';
		differenceCredit.className = 'text-right mono-nums';
		differenceTitle.textContent = 'Difference';
		differenceDebit.textContent = totalDebit > totalCredit ? formatAmount(difference) : '';
		differenceCredit.textContent = totalCredit > totalDebit ? formatAmount(difference) : '';

		differenceRow.append(differenceSpacer, differenceTitle, differenceDebit, differenceCredit);
		tableBody.appendChild(differenceRow);
	}
};

export default control;
