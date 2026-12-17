import { getBusinessId, getBusinessPeriodEnd } from '../../renderer.js';
import { CURRENCY_SYMBOLS, getSetting } from '../../settings.js';
const { ipcRenderer } = require('electron');

export function formatAmount(amount) {
	const symbol = CURRENCY_SYMBOLS[getSetting('currencySymbol')] ?? '';
	const absoluteAmount = Math.abs(amount / 100).toLocaleString('en-US', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
	const formatted = symbol ? `${symbol}${absoluteAmount}` : absoluteAmount;

	return amount < 0 ? `(${formatted})` : formatted;
}

export function formatDate(dateString) {
	if (!dateString) return '';
	const [year, month, day] = dateString.split('-');
	if (!year || !month || !day) return dateString;

	const format = getSetting('dateFormat');
	if (format === 'MM/DD/YYYY') return `${month}/${day}/${year}`;
	if (format === 'DD/MM/YYYY') return `${day}/${month}/${year}`;
	if (format === 'MMM DD, YYYY') {
		const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
		const monthName = months[Number(month) - 1] || month;
		return `${monthName} ${day}, ${year}`;
	}
	return dateString;
}

export function formatMessageAmounts(message) {
	const text = String(message ?? '');
	return text.replace(/Total debits \((-?\d+(?:\.\d+)?)\) must equal total credits \((-?\d+(?:\.\d+)?)\)/g,
		(match, debits, credits) => `Total debits (${formatAmount(Number(debits))}) must equal total credits (${formatAmount(Number(credits))})`);
}

export function getPostingBalance(lines) {
	let totalDebit = 0;
	let totalCredit = 0;

	for (const line of lines ?? []) {
		totalDebit += Number(line.Debit) || 0;
		totalCredit += Number(line.Credit) || 0;
	}

	const difference = Math.abs(totalDebit - totalCredit);
	return {
		totalDebit,
		totalCredit,
		difference,
		isBalanced: totalDebit === totalCredit
	};
}

export function parseAmountInput(value) {
	return String(value ?? '').replace(/,/g, '').trim();
}

export function formatAmountInput(value) {
	const raw = parseAmountInput(value);
	if (raw === '') return '';
	if (raw === '.') return '0.';

	const isNegative = raw.startsWith('-');
	const unsigned = isNegative ? raw.slice(1) : raw;
	if (!/^\d*\.?\d*$/.test(unsigned)) return String(value ?? '');

	const [integerPart = '', decimalPart] = unsigned.split('.');
	const digitsOnly = integerPart.replace(/^0+(?=\d)/, '');
	const safeInteger = digitsOnly === '' ? '0' : digitsOnly;
	const formattedInteger = safeInteger.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	const sign = isNegative ? '-' : '';

	return decimalPart !== undefined ? `${sign}${formattedInteger}.${decimalPart}` : `${sign}${formattedInteger}`;
}

export function bindAmountInput(input) {
	input.addEventListener('input', () => {
		const oldValue = input.value;
		const caret = input.selectionStart ?? oldValue.length;
		const digitsBeforeCaret = oldValue.slice(0, caret).replace(/[^0-9.-]/g, '').length;

		let raw = oldValue.replace(/,/g, '').replace(/[^0-9.]/g, '');
		const parts = raw.split('.');
		if (parts.length > 2) raw = `${parts[0]}.${parts.slice(1).join('')}`;

		const formatted = formatAmountInput(raw);
		if (formatted === oldValue) return;
		input.value = formatted;

		let pos = 0;
		let digitsSeen = 0;
		while (pos < formatted.length && digitsSeen < digitsBeforeCaret) {
			if (/[0-9.]/.test(formatted[pos])) digitsSeen++;
			pos++;
		}
		input.setSelectionRange(pos, pos);
	});

	input.addEventListener('blur', () => {
		const raw = parseAmountInput(input.value);
		if (raw === '' || raw === '.' || raw === '0') {
			input.value = raw === '0' ? '0' : '';
			return;
		}

		input.value = formatAmountInput(raw);
	});
}

export async function fetchAccounts() {
	if (getBusinessId() < 0) return null;

	const getAccounts = await ipcRenderer.invoke('get-all-accounts', getBusinessId());
	if (getAccounts.didFail) return null;

	return getAccounts.message;
}

export function printReport() {
	const activePage = Array.from(document.querySelectorAll('#appContainer > div')).find((page) => page.style.display === 'block');
	if (activePage) activePage.classList.add('is-print-target');

	document.body.classList.add("printing-report");
	window.addEventListener("afterprint", () => {
		document.body.classList.remove("printing-report");
		document.querySelectorAll('.is-print-target').forEach((page) => page.classList.remove('is-print-target'));
	}, { once: true });
	window.print();
}

export async function fetchPostedJournalLines() {
	if (getBusinessId() < 0) return null;

	const getLines = await ipcRenderer.invoke('get-posted-journal-lines', getBusinessId());
	if (getLines.didFail) return null;

	return getLines.message;
}

export function groupAccountLines(lines) {
	const accounts = new Map();

	for (const line of lines) {
		if (!accounts.has(line.AccountCode)) {
			accounts.set(line.AccountCode, {
				accountCode: line.AccountCode,
				accountName: line.AccountName,
				accountType: line.AccountType,
				normalBalance: line.NormalBalance,
				lines: [],
				debit: 0,
				credit: 0
			});
		}

		const account = accounts.get(line.AccountCode);
		account.lines.push(line);
		account.debit += line.Debit;
		account.credit += line.Credit;
	}

	return Array.from(accounts.values()).sort((a, b) => a.accountCode.localeCompare(b.accountCode));
}

export function ensureCapitalAccount(accounts, allAccounts) {
	const hasCapitalAccount = accounts.some(account =>
		account.accountType === 'Owners Equity' && account.normalBalance === 'Credit'
	);
	if (hasCapitalAccount) return accounts;

	const chart = allAccounts ?? [];
	const capitalAccount = chart.find(account =>
		account.AccountType === 'Owners Equity' && account.NormalBalance === 'Credit'
	) || chart.find(account => account.AccountType === 'Owners Equity');
	if (!capitalAccount) return accounts;

	return [...accounts, {
		accountCode: capitalAccount.AccountCode,
		accountName: capitalAccount.AccountName,
		accountType: capitalAccount.AccountType,
		normalBalance: capitalAccount.NormalBalance,
		lines: [],
		debit: 0,
		credit: 0
	}].sort((a, b) => a.accountCode.localeCompare(b.accountCode));
}

const expectedNormalBalance = (account) => ['Asset', 'Expenses'].includes(account.accountType) ? 'Debit' : 'Credit';

export function balanceBySide(account) {
	return account.debit - account.credit;
}

export function displayBalance(account, sideBalance) {
	const normalSideBalance = account.normalBalance === 'Credit' ? -sideBalance : sideBalance;
	return account.normalBalance === expectedNormalBalance(account) ? normalSideBalance : -normalSideBalance;
}

export function signedBalance(account) {
	return displayBalance(account, balanceBySide(account));
}

export async function fetchPostedAdjustmentLines() {
	if (getBusinessId() < 0) return null;

	const getLines = await ipcRenderer.invoke('get-posted-adjustment-lines', getBusinessId());
	if (getLines.didFail) return null;

	return getLines.message;
}

export async function fetchAdjustmentEntries() {
	if (getBusinessId() < 0) return null;

	const getEntries = await ipcRenderer.invoke('get-adjustments', getBusinessId());
	if (getEntries.didFail) return null;

	return getEntries.message;
}

export async function fetchAdjustedLines() {
	const [journalLines, adjustmentLines] = await Promise.all([
		fetchPostedJournalLines(),
		fetchPostedAdjustmentLines()
	]);

	if (!journalLines || !adjustmentLines) return null;
	return [...journalLines, ...adjustmentLines];
}

export function buildClosingEntries(accounts) {
	const capitalAccount = accounts.find(account => account.accountType === 'Owners Equity' && account.normalBalance === 'Credit') ||
		accounts.find(account => account.accountType === 'Owners Equity');
	const revenues = accounts.filter(account => account.accountType === 'Income' && signedBalance(account) !== 0);
	const expenses = accounts.filter(account => account.accountType === 'Expenses' && signedBalance(account) !== 0);
	const drawings = accounts.filter(account => account.accountType === 'Owners Equity' && account.normalBalance === 'Debit' && balanceBySide(account) !== 0);

	const totalRevenue = revenues.reduce((total, account) => total + signedBalance(account), 0);
	const totalExpenses = expenses.reduce((total, account) => total + signedBalance(account), 0);
	const totalDrawings = drawings.reduce((total, account) => total + balanceBySide(account), 0);
	const netIncome = totalRevenue - totalExpenses;
	const date = accounts.reduce((latest, account) => {
		for (const line of account.lines) {
			const lineDate = line.EntryDate || line.AdjustmentDate;
			if (lineDate > latest) latest = lineDate;
		}
		return latest;
	}, getBusinessPeriodEnd() || '');

	const entries = [];

	if (revenues.length > 0) {
		entries.push({
			date,
			step: 'Close Revenue',
			lines: [
				...revenues.map(account => ({ accountName: account.accountName, debit: signedBalance(account), credit: 0 })),
				{ accountName: 'Income summary', debit: 0, credit: totalRevenue }
			]
		});
	}

	if (expenses.length > 0) {
		entries.push({
			date,
			step: 'Close Expenses',
			lines: [
				{ accountName: 'Income summary', debit: totalExpenses, credit: 0 },
				...expenses.map(account => ({ accountName: account.accountName, debit: 0, credit: signedBalance(account) }))
			]
		});
	}

	if (netIncome !== 0 && capitalAccount) {
		entries.push({
			date,
			step: netIncome > 0 ? 'Close Net Income' : 'Close Net Loss',
			lines: netIncome > 0 ? [
				{ accountName: 'Income summary', debit: netIncome, credit: 0 },
				{ accountName: capitalAccount.accountName, debit: 0, credit: netIncome }
			] : [
				{ accountName: capitalAccount.accountName, debit: -netIncome, credit: 0 },
				{ accountName: 'Income summary', debit: 0, credit: -netIncome }
			]
		});
	}

	if (totalDrawings > 0 && capitalAccount) {
		entries.push({
			date,
			step: 'Close Drawings',
			lines: [
				{ accountName: capitalAccount.accountName, debit: totalDrawings, credit: 0 },
				...drawings.map(account => ({ accountName: account.accountName, debit: 0, credit: balanceBySide(account) }))
			]
		});
	}

	return entries;
}

export function applyClosingEntries(accounts, closingEntries) {
	const postClosing = accounts.map(account => ({
		...account,
		lines: [...account.lines],
		debit: account.debit,
		credit: account.credit
	}));

	for (const entry of closingEntries) {
		for (const line of entry.lines) {
			const account = postClosing.find(candidate => candidate.accountName === line.accountName);
			if (!account) continue;
			account.debit += line.debit;
			account.credit += line.credit;
		}
	}

	return postClosing.filter(account => balanceBySide(account) !== 0);
}
