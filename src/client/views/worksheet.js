import { getBusinessName } from '../renderer.js';
import { initWorkspaceNav, renderWorkspaceLayout } from './workspaceHeader.js';
import { fetchPostedAdjustmentLines, fetchPostedJournalLines, formatAmount, formatMessageAmounts, groupAccountLines, printReport } from './worksheets/reportData.js';

const control = {};

// page name
control.name = 'worksheet';
control.rows = [];

// render html page
control.render = () => {
	return renderWorkspaceLayout(
		control.name,
		`
			<div class="coa-header">
				<div>
					<h2>Accounting Worksheet</h2>
					<p class="coa-subtitle">${getBusinessName() || "Business"}</p>
					<p class="coa-balance-status" id="worksheetBalanceStatus"></p>
				</div>
				<div class="coa-actions">
					<button type="button" class="coa-secondary-btn" id="printWorksheetBtn">Print Worksheet</button>
					<button type="button" class="coa-secondary-btn" id="exportWorksheetBtn">Export CSV</button>
				</div>
			</div>

			<div class="coa-table-wrap worksheet-wrap">
				<table class="coa-table worksheet-table">
					<thead>
						<tr class="worksheet-group-row">
							<th rowspan="2" class="worksheet-account-col">Account Title</th>
							<th colspan="2" class="worksheet-group">Unadjusted Trial Balance</th>
							<th colspan="2" class="worksheet-group">Adjustments</th>
							<th colspan="2" class="worksheet-group">Adjusted Trial Balance</th>
							<th colspan="2" class="worksheet-group">Income Statement</th>
							<th colspan="2" class="worksheet-group">Balance Sheet</th>
						</tr>
						<tr class="worksheet-subhead-row">
							<th class="text-right">Dr</th>
							<th class="text-right">Cr</th>
							<th class="text-right">Dr</th>
							<th class="text-right">Cr</th>
							<th class="text-right">Dr</th>
							<th class="text-right">Cr</th>
							<th class="text-right">Dr</th>
							<th class="text-right">Cr</th>
							<th class="text-right">Dr</th>
							<th class="text-right">Cr</th>
						</tr>
					</thead>
					<tbody id="worksheetRows"></tbody>
				</table>
			</div>
		`,
	);
};

// events, block of code, startups
control.init = () => {
	initWorkspaceNav(control.name);
	document.getElementById("exportWorksheetBtn").addEventListener("click", () => control.exportWorksheet());
	document.getElementById("printWorksheetBtn").addEventListener("click", () => printReport());
};

control.updateSubtitle = () => {
	const subtitle = document.querySelector(`#${control.name} .coa-subtitle`);
	if (subtitle) {
		subtitle.textContent = getBusinessName() || 'Business';
	}
};

control.fetchWorksheetLines = async () => {
	const [journalLines, adjustmentLines] = await Promise.all([
		fetchPostedJournalLines(),
		fetchPostedAdjustmentLines()
	]);
	if (!journalLines || !adjustmentLines) return;

	control.buildWorksheetRows(journalLines, adjustmentLines);
	control.renderWorksheet();
};

control.buildWorksheetRows = (journalLines, adjustmentLines) => {
	const journalAccounts = groupAccountLines(journalLines);
	const adjustmentAccounts = groupAccountLines(adjustmentLines);
	const combined = new Map();

	const ensureAccount = (account) => {
		if (!combined.has(account.accountCode)) {
			combined.set(account.accountCode, {
				accountCode: account.accountCode,
				accountName: account.accountName,
				accountType: account.accountType,
				normalBalance: account.normalBalance,
				ujDr: 0,
				ujCr: 0,
				adjDr: 0,
				adjCr: 0
			});
		}
		return combined.get(account.accountCode);
	};

	for (const account of journalAccounts) {
		const row = ensureAccount(account);
		const balance = account.debit - account.credit;
		row.ujDr = balance > 0 ? balance : 0;
		row.ujCr = balance < 0 ? -balance : 0;
	}

	for (const account of adjustmentAccounts) {
		const row = ensureAccount(account);
		row.adjDr = account.debit;
		row.adjCr = account.credit;
	}

	control.rows = Array.from(combined.values()).sort((a, b) => a.accountCode.localeCompare(b.accountCode)).map((row) => {
		const adjustedBalance = (row.ujDr - row.ujCr) + (row.adjDr - row.adjCr);
		const ajDr = adjustedBalance > 0 ? adjustedBalance : 0;
		const ajCr = adjustedBalance < 0 ? -adjustedBalance : 0;
		const isIncomeStatementAccount = ['Income', 'Expenses'].includes(row.accountType);

		return {
			...row,
			ajDr,
			ajCr,
			isDr: isIncomeStatementAccount ? ajDr : 0,
			isCr: isIncomeStatementAccount ? ajCr : 0,
			bsDr: isIncomeStatementAccount ? 0 : ajDr,
			bsCr: isIncomeStatementAccount ? 0 : ajCr
		};
	});
};

control.getTotals = () => {
	const totals = {
		ujDr: 0, ujCr: 0,
		adjDr: 0, adjCr: 0,
		ajDr: 0, ajCr: 0,
		isDr: 0, isCr: 0,
		bsDr: 0, bsCr: 0
	};

	for (const row of control.rows) {
		for (const key of Object.keys(totals)) {
			totals[key] += row[key];
		}
	}

	return totals;
};

control.renderWorksheet = () => {
	const tableBody = document.getElementById("worksheetRows");
	tableBody.innerHTML = "";
	control.updateSubtitle();

	const balanceStatus = document.getElementById("worksheetBalanceStatus");
	if (control.rows.length === 0) {
		const tr = document.createElement('tr');
		const empty_ = document.createElement('td');
		empty_.colSpan = 11;
		empty_.textContent = "No posted journal or adjusting entries yet.";
		tr.appendChild(empty_);
		tableBody.appendChild(tr);
		if (balanceStatus) {
			balanceStatus.textContent = "";
			balanceStatus.classList.remove('is-balanced', 'is-not-balanced');
		}
		return;
	}

	const amountCell = (value) => value > 0 ? formatAmount(value) : '';

	for (const row of control.rows) {
		const tr = document.createElement('tr');
		const values = [
			`${row.accountCode} · ${row.accountName}`,
			amountCell(row.ujDr), amountCell(row.ujCr),
			amountCell(row.adjDr), amountCell(row.adjCr),
			amountCell(row.ajDr), amountCell(row.ajCr),
			amountCell(row.isDr), amountCell(row.isCr),
			amountCell(row.bsDr), amountCell(row.bsCr)
		];

		values.forEach((value, index) => {
			const td = document.createElement('td');
			td.textContent = value;
			if (index === 0) td.className = 'col-title worksheet-account-col';
			else td.className = 'text-right mono-nums';
			tr.appendChild(td);
		});

		tableBody.appendChild(tr);
	}

	const totals = control.getTotals();
	const netIncome = totals.isCr - totals.isDr;
	const bsDrTotal = totals.bsDr + (netIncome > 0 ? -netIncome : 0);
	const bsCrTotal = totals.bsCr + (netIncome < 0 ? netIncome : 0);
	const isDrTotal = totals.isDr + (netIncome > 0 ? netIncome : 0);
	const isCrTotal = totals.isCr + (netIncome < 0 ? -netIncome : 0);

	const totalRow = document.createElement('tr');
	totalRow.className = 'total-row worksheet-total-row';
	const totalValues = [
		'Totals',
		formatAmount(totals.ujDr), formatAmount(totals.ujCr),
		formatAmount(totals.adjDr), formatAmount(totals.adjCr),
		formatAmount(totals.ajDr), formatAmount(totals.ajCr),
		formatAmount(totals.isDr), formatAmount(totals.isCr),
		formatAmount(totals.bsDr), formatAmount(totals.bsCr)
	];
	totalValues.forEach((value, index) => {
		const td = document.createElement('td');
		td.textContent = value;
		td.className = index === 0 ? 'col-title worksheet-account-col' : 'text-right mono-nums';
		totalRow.appendChild(td);
	});
	tableBody.appendChild(totalRow);

	const netIncomeRow = document.createElement('tr');
	netIncomeRow.className = 'worksheet-net-income-row';
	const netIncomeLabel = netIncome >= 0 ? 'Net Income' : 'Net Loss';
	const netIncomeValues = [
		netIncomeLabel,
		'', '',
		'', '',
		'', '',
		netIncome > 0 ? formatAmount(netIncome) : '',
		netIncome < 0 ? formatAmount(-netIncome) : '',
		netIncome < 0 ? formatAmount(-netIncome) : '',
		netIncome > 0 ? formatAmount(netIncome) : ''
	];
	netIncomeValues.forEach((value, index) => {
		const td = document.createElement('td');
		td.textContent = value;
		td.className = index === 0 ? 'col-title worksheet-account-col' : 'text-right mono-nums';
		netIncomeRow.appendChild(td);
	});
	tableBody.appendChild(netIncomeRow);

	const grandTotalRow = document.createElement('tr');
	grandTotalRow.className = 'total-row worksheet-grand-total-row';
	const grandTotalValues = [
		'Totals',
		'', '',
		'', '',
		'', '',
		formatAmount(isDrTotal), formatAmount(isCrTotal),
		formatAmount(bsDrTotal), formatAmount(bsCrTotal)
	];
	grandTotalValues.forEach((value, index) => {
		const td = document.createElement('td');
		td.textContent = value;
		td.className = index === 0 ? 'col-title worksheet-account-col' : 'text-right mono-nums';
		grandTotalRow.appendChild(td);
	});
	tableBody.appendChild(grandTotalRow);

	const isBalanced =
		totals.ujDr === totals.ujCr &&
		totals.adjDr === totals.adjCr &&
		totals.ajDr === totals.ajCr &&
		isDrTotal === isCrTotal &&
		bsDrTotal === bsCrTotal &&
		isDrTotal === bsDrTotal;

	if (balanceStatus) {
		balanceStatus.textContent = isBalanced ? 'Balanced' : 'Not balanced';
		balanceStatus.classList.toggle('is-not-balanced', !isBalanced);
		balanceStatus.classList.toggle('is-balanced', isBalanced);
	}

	if (!isBalanced) {
		totalRow.classList.add('is-not-balanced');
		grandTotalRow.classList.add('is-not-balanced');
	}
};

control.exportWorksheet = async () => {
	if (control.rows.length === 0) {
		alert("No worksheet data to export.");
		return;
	}

	const totals = control.getTotals();
	const netIncome = totals.isCr - totals.isDr;
	const bsDrTotal = totals.bsDr + (netIncome > 0 ? -netIncome : 0);
	const bsCrTotal = totals.bsCr + (netIncome < 0 ? netIncome : 0);
	const isDrTotal = totals.isDr + (netIncome > 0 ? netIncome : 0);
	const isCrTotal = totals.isCr + (netIncome < 0 ? -netIncome : 0);
	const netIncomeLabel = netIncome >= 0 ? 'Net Income' : 'Net Loss';

	const headers = [
		'Account Code', 'Account Title',
		'UJTB Dr', 'UJTB Cr',
		'Adj Dr', 'Adj Cr',
		'AJTB Dr', 'AJTB Cr',
		'IS Dr', 'IS Cr',
		'BS Dr', 'BS Cr'
	];

	const rows = [headers];
	for (const row of control.rows) {
		rows.push([
			row.accountCode,
			row.accountName,
			row.ujDr / 100, row.ujCr / 100,
			row.adjDr / 100, row.adjCr / 100,
			row.ajDr / 100, row.ajCr / 100,
			row.isDr / 100, row.isCr / 100,
			row.bsDr / 100, row.bsCr / 100
		]);
	}

	rows.push(['', 'Totals', totals.ujDr / 100, totals.ujCr / 100, totals.adjDr / 100, totals.adjCr / 100, totals.ajDr / 100, totals.ajCr / 100, totals.isDr / 100, totals.isCr / 100, totals.bsDr / 100, totals.bsCr / 100]);
	rows.push(['', netIncomeLabel, '', '', '', '', '', '', netIncome > 0 ? netIncome / 100 : '', netIncome < 0 ? -netIncome / 100 : '', netIncome < 0 ? -netIncome / 100 : '', netIncome > 0 ? netIncome / 100 : '']);
	rows.push(['', 'Totals', '', '', '', '', '', '', isDrTotal / 100, isCrTotal / 100, bsDrTotal / 100, bsCrTotal / 100]);

	const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
	const businessName = (getBusinessName() || 'business').replace(/[^a-z0-9]+/gi, '-').toLowerCase();

	try {
		const result = await ipcRenderer.invoke('save-export-file', {
			title: 'Save worksheet CSV',
			defaultPath: `worksheet-${businessName}.csv`,
			filters: [{ name: 'CSV Files', extensions: ['csv'] }],
			content: csv
		});

		if (!result.didFail && result.message) {
			alert("Worksheet CSV saved successfully!");
		} else if (result.didFail) {
			alert(formatMessageAmounts(result.message));
		}
	} catch (err) {
		console.log("Client error: ", err);
	}
};

export default control;
