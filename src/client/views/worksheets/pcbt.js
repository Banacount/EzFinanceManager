import { getBusinessName } from '../../renderer.js';
import { initWorkspaceNav, renderWorkspaceLayout } from '../workspaceHeader.js';
import { applyClosingEntries, balanceBySide, buildClosingEntries, ensureCapitalAccount, fetchAccounts, fetchAdjustedLines, formatAmount, groupAccountLines, printReport } from './reportData.js';

const control = {};

control.name = 'pcbt';
control.accounts = [];
control.chartOfAccounts = [];

control.render = () => {
	return renderWorkspaceLayout(
		control.name,
		`
			<div class="coa-header">
				<div>
					<h2>Post-Closing Trial Balance (PCBT)</h2>
					<p class="coa-subtitle">${getBusinessName() || 'Business'}</p>
					<p class="coa-balance-status" id="pcbtBalanceStatus"></p>
				</div>
				<div class="coa-actions">
					<button type="button" class="coa-secondary-btn" id="printPcbtBtn">Print PCBT</button>
				</div>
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
					<tbody id="postClosingTrialBalanceRows"></tbody>
				</table>
			</div>
		`,
	);
};

control.init = () => {
	initWorkspaceNav(control.name);
	document.getElementById("printPcbtBtn").addEventListener("click", () => printReport());
};

control.updateSubtitle = () => {
	const subtitle = document.querySelector(`#${control.name} .coa-subtitle`);
	if (subtitle) {
		subtitle.textContent = getBusinessName() || 'Business';
	}
};

control.fetchPostClosingLines = async () => {
	const [lines, accounts] = await Promise.all([
		fetchAdjustedLines(),
		fetchAccounts()
	]);
	if (!lines) return;

	control.chartOfAccounts = accounts ?? [];
	const adjustedAccounts = ensureCapitalAccount(groupAccountLines(lines), control.chartOfAccounts);
	control.accounts = applyClosingEntries(adjustedAccounts, buildClosingEntries(adjustedAccounts));
	control.renderPostClosingTrialBalance();
};

control.renderPostClosingTrialBalance = () => {
	const tableBody = document.getElementById("postClosingTrialBalanceRows");
	tableBody.innerHTML = "";
	control.updateSubtitle();

	const balanceStatus = document.getElementById("pcbtBalanceStatus");
	if (control.accounts.length === 0) {
		const tr = document.createElement('tr');
		const empty_ = document.createElement('td');
		empty_.colSpan = 4;
		empty_.textContent = "No post-closing balances yet.";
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

	for (const account of control.accounts) {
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
		balanceStatus.textContent = isBalanced ? 'Balanced' : 'Not balanced';
		balanceStatus.classList.toggle('is-not-balanced', !isBalanced);
		balanceStatus.classList.toggle('is-balanced', isBalanced);
	}

	totalRow.append(totalSpacer, totalTitle, totalDebit_, totalCredit_);
	tableBody.appendChild(totalRow);
};

export default control;
