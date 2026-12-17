import { getBusinessName, getBusinessPeriodEnd, getBusinessPeriodStart } from '../../renderer.js';
import { initWorkspaceNav, renderWorkspaceLayout } from '../workspaceHeader.js';
import { fetchAdjustedLines, formatAmount, formatDate, getPostingBalance, groupAccountLines, printReport, signedBalance } from './reportData.js';

const control = {};

control.name = 'income-statement';
control.lines = [];

control.render = () => {
	return renderWorkspaceLayout(
		control.name,
		`
			<div class="coa-header">
				<div>
					<h2>Income Statement</h2>
					<p class="coa-subtitle">${getBusinessName() || 'Business'}</p>
					<p class="coa-balance-status" id="incomeStatementBalanceStatus"></p>
				</div>
				<div class="coa-actions">
					<button type="button" class="coa-secondary-btn" id="printIncomeStatementBtn">Export PDF</button>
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
					<tbody id="incomeStatementRows"></tbody>
				</table>
			</div>
		`,
	);
};

control.init = () => {
	initWorkspaceNav(control.name);
	document.getElementById("printIncomeStatementBtn").addEventListener("click", () => printReport());
};

control.updateSubtitle = () => {
	const subtitle = document.querySelector(`#${control.name} .coa-subtitle`);
	if (subtitle) {
		const periodStart = getBusinessPeriodStart();
		const periodEnd = getBusinessPeriodEnd();
		const periodLabel = periodStart && periodEnd
			? `For the period ${formatDate(periodStart)} to ${formatDate(periodEnd)}`
			: '';
		subtitle.textContent = periodLabel
			? `${getBusinessName() || 'Business'} · ${periodLabel}`
			: `${getBusinessName() || 'Business'}`;
	}
};

control.fetchIncomeStatementLines = async () => {
	const lines = await fetchAdjustedLines();
	if (!lines) return;

	control.lines = lines;
	control.renderIncomeStatement();
};

control.renderIncomeStatement = () => {
	const tableBody = document.getElementById("incomeStatementRows");
	const balanceStatus = document.getElementById("incomeStatementBalanceStatus");
	tableBody.innerHTML = "";
	control.updateSubtitle();

	const accounts = groupAccountLines(control.lines).map((account) => ({
		...account,
		balance: signedBalance(account)
	}));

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
	const incomeAccounts = accounts.filter(account => account.accountType === 'Income');
	const expenses = accounts.filter(account => account.accountType === 'Expenses');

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
		amount_.className = `text-right mono-nums`;
		title_.textContent = label;
		amount_.textContent = formatAmount(amount);

		if (label == 'Net Loss') amount_.style.color = 'var(--danger-color)';

		tr.append(title_, amount_);
		tableBody.appendChild(tr);

	};

	const totalIncome = incomeAccounts.reduce((total, account) => total + account.balance, 0);
	const totalExpenses = expenses.reduce((total, account) => total + account.balance, 0);
	const netIncome = totalIncome - totalExpenses;

	if (balanceStatus) {
		balanceStatus.textContent = postingBalance.isBalanced
			? 'Balanced'
			: `Not balanced | Difference: ${formatAmount(postingBalance.difference)} (review records)`;
		balanceStatus.classList.toggle('is-not-balanced', !postingBalance.isBalanced);
		balanceStatus.classList.toggle('is-balanced', postingBalance.isBalanced);
	}

	addSection('Income');
	for (const account of incomeAccounts) {
		addRow(account.accountName, account.balance);
	}
	addRow('Total income', totalIncome);

	addSection('Expenses');
	for (const account of expenses) {
		addRow(account.accountName, account.balance);
	}
	addRow('Total expenses', totalExpenses);

	addRow(
		netIncome >= 0 ? 'Net Income' : 'Net Loss',
		Math.abs(netIncome),
		'total-row',
	);
};

export default control;
