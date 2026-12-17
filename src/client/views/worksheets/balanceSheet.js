import { getBusinessName } from '../../renderer.js';
import { initWorkspaceNav, renderWorkspaceLayout } from '../workspaceHeader.js';
import { applyClosingEntries, buildClosingEntries, ensureCapitalAccount, fetchAccounts, fetchAdjustedLines, formatAmount, getPostingBalance, groupAccountLines, printReport, signedBalance } from './reportData.js';

const control = {};

control.name = 'balance-sheet';
control.lines = [];
control.chartOfAccounts = [];

control.render = () => {
	return renderWorkspaceLayout(
		control.name,
		`
			<div class="coa-header">
				<div>
					<h2>Balance Sheet</h2>
					<p class="coa-subtitle">${getBusinessName() || 'Business'}</p>
					<p class="coa-balance-status" id="balanceSheetBalanceStatus"></p>
				</div>
				<div class="coa-actions">
					<button type="button" class="coa-secondary-btn" id="printBalanceSheetBtn">Export PDF</button>
				</div>
			</div>

			<div class="coa-table-wrap">
				<table class="coa-table">
					<thead>
						<tr>
							<th class="col-title">Account title</th>
							<th class="text-right">Amount</th>
						</tr>
					</thead>
					<tbody id="balanceSheetRows"></tbody>
				</table>
			</div>
		`,
	);
};

control.init = () => {
	initWorkspaceNav(control.name);
	document.getElementById("printBalanceSheetBtn").addEventListener("click", () => printReport());
};

control.updateSubtitle = () => {
	const subtitle = document.querySelector(`#${control.name} .coa-subtitle`);
	if (subtitle) {
		subtitle.textContent = getBusinessName() || 'Business';
	}
};

control.fetchBalanceSheetLines = async () => {
	const [lines, accounts] = await Promise.all([
		fetchAdjustedLines(),
		fetchAccounts()
	]);
	if (!lines) return;

	control.lines = lines;
	control.chartOfAccounts = accounts ?? [];
	control.renderBalanceSheet();
};

control.renderBalanceSheet = () => {
	const tableBody = document.getElementById("balanceSheetRows");
	const balanceStatus = document.getElementById("balanceSheetBalanceStatus");
	tableBody.innerHTML = "";
	control.updateSubtitle();

	if (control.lines.length === 0) {
		const tr = document.createElement('tr');
		const empty_ = document.createElement('td');
		empty_.colSpan = 2;
		empty_.textContent = "No posted journal or adjusting entries yet.";
		tr.appendChild(empty_);
		tableBody.appendChild(tr);
		if (balanceStatus) {
			balanceStatus.textContent = "";
			balanceStatus.classList.remove('is-balanced', 'is-not-balanced');
		}
		return;
	}

	const postingBalance = getPostingBalance(control.lines);
	const adjustedAccounts = ensureCapitalAccount(groupAccountLines(control.lines), control.chartOfAccounts);
	const accounts = applyClosingEntries(
		adjustedAccounts,
		buildClosingEntries(adjustedAccounts)
	).map((account) => ({
		...account,
		balance: signedBalance(account)
	}));

	const assets = accounts.filter(account => account.accountType === 'Asset');
	const liabilities = accounts.filter(account => account.accountType === 'Liability');
	const ownerEquity = accounts.filter(account => account.accountType === 'Owners Equity');

	const totalAssets = assets.reduce((total, account) => total + account.balance, 0);
	const totalLiabilities = liabilities.reduce((total, account) => total + account.balance, 0);
	const totalOwnerEquity = ownerEquity.reduce((total, account) => total + account.balance, 0);

	const addSection = (label) => {
		const tr = document.createElement('tr');
		const cell = document.createElement('td');
		tr.className = 'section-row';
		cell.colSpan = 2;
		cell.textContent = label;
		tr.appendChild(cell);
		tableBody.appendChild(tr);
	};

	const addRow = (label, amount, className) => {
		const tr = document.createElement('tr');
		const title_ = document.createElement('td');
		const amount_ = document.createElement('td');
		if (className) tr.className = className;
		title_.className = 'col-title';
		amount_.className = 'text-right mono-nums';
		title_.textContent = label;
		amount_.textContent = formatAmount(amount);
		tr.append(title_, amount_);
		tableBody.appendChild(tr);
	};

	addSection('Assets');
	for (const account of assets) {
		addRow(account.accountName, account.balance);
	}
	addRow('Total Assets', totalAssets, 'total-row');

	addSection('Liabilities');
	for (const account of liabilities) {
		addRow(account.accountName, account.balance);
	}
	addRow('Total Liabilities', totalLiabilities);

	addSection("Owner's Equity");
	for (const account of ownerEquity) {
		addRow(account.accountName, account.balance);
	}
	addRow("Total Owner's Equity", totalOwnerEquity);

	const totalLiabilitiesAndEquity = totalLiabilities + totalOwnerEquity;
	const statementDifference = Math.abs(totalAssets - totalLiabilitiesAndEquity);
	const difference = Math.max(postingBalance.difference, statementDifference);
	const isBalanced = postingBalance.isBalanced && statementDifference === 0;
	if (balanceStatus) {
		balanceStatus.textContent = isBalanced
			? 'Balanced'
			: `Not balanced | Difference: ${formatAmount(difference)} (review records)`;
		balanceStatus.classList.toggle('is-not-balanced', !isBalanced);
		balanceStatus.classList.toggle('is-balanced', isBalanced);
	}

	const totalRow = document.createElement('tr');
	const title_ = document.createElement('td');
	const amount_ = document.createElement('td');
	totalRow.className = 'total-row';
	if (!isBalanced) {
		totalRow.classList.add('is-not-balanced');
	}
	title_.className = 'col-title';
	amount_.className = 'text-right mono-nums';
	title_.textContent = "Total Liabilities & Owner's Equity";
	amount_.textContent = formatAmount(totalLiabilitiesAndEquity);
	totalRow.append(title_, amount_);
	tableBody.appendChild(totalRow);

	if (!isBalanced) {
		const differenceRow = document.createElement('tr');
		const differenceTitle = document.createElement('td');
		const differenceAmount = document.createElement('td');

		differenceRow.className = 'total-row is-not-balanced';
		differenceTitle.className = 'col-title';
		differenceAmount.className = 'text-right mono-nums';
		differenceTitle.textContent = 'Difference';
		differenceAmount.textContent = formatAmount(difference);
		differenceRow.append(differenceTitle, differenceAmount);
		tableBody.appendChild(differenceRow);
	}
};

export default control;
