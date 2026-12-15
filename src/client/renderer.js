import { default as mainMenu } from './views/mainMenu.js'
import { default as notFound } from './views/notFound.js'
import { default as businessMenu, loadWorkspaceData } from './views/businessMenu.js'
import { default as settings } from './views/settings.js'
import { default as changeDateModal } from './views/changeDateModal.js'
import { default as worksheet } from './views/worksheet.js';
import { applySettings, getSetting } from './settings.js';

// Worksheets
import { default as chartOfAccounts } from './views/worksheets/chartOfAccounts.js';
import { default as journalEntries } from './views/worksheets/journalEntries.js';
import { default as ledger } from './views/worksheets/ledger.js';
import { default as ujbt } from './views/worksheets/ujbt.js';
import { default as aje } from './views/worksheets/aje.js';
import { default as ajtb } from './views/worksheets/ajtb.js';
import { default as incomeStatement } from './views/worksheets/incomeStatement.js';
import { default as balanceSheet } from './views/worksheets/balanceSheet.js';
import { default as closingEntries } from './views/worksheets/closingEntries.js';
import { default as pcbt } from './views/worksheets/pcbt.js';

const { ipcRenderer } = require('electron');

const CURRENT_BUSINESS_ID = "current_business_id";
const CURRENT_BUSINESS_NAME = "current_business_name";
const CURRENT_BUSINESS_PERIOD_START = "current_business_period_start";
const CURRENT_BUSINESS_PERIOD_END = "current_business_period_end";
const CURRENT_PAGE = "current_page";

applySettings();

const pages = [
	notFound,
	mainMenu,
	businessMenu,
	settings,
	chartOfAccounts,
	journalEntries,
	ledger,
	ujbt,
	aje,
	ajtb,
	incomeStatement,
	balanceSheet,
	closingEntries,
	pcbt,
	worksheet,
];

const app = document.getElementById("appContainer");
let sumAllDom = '';

export function loadPage (name) {
	let pageExists = false;
	let displayedPage = name;

	for (const page of pages) {
		if (page.name == name) {
			const pageElement = document.getElementById(page.name);
			pageElement.style.display = 'block';
			pageExists = true;
			continue;
		}

		const pageElement = document.getElementById(page.name);
		pageElement.style.display = 'none';
	}

	if (!pageExists) {
		const pageElement = document.getElementById('not-found');
		pageElement.style.display = 'block';
		displayedPage = 'not-found';
	}

	setCurrentPage(displayedPage);
}

export function setBusinessId (number, businessName, periodStart, periodEnd) {
	localStorage.setItem(CURRENT_BUSINESS_ID, number)
	if (businessName !== undefined) {
		localStorage.setItem(CURRENT_BUSINESS_NAME, businessName)
	}
	if (periodStart !== undefined) {
		localStorage.setItem(CURRENT_BUSINESS_PERIOD_START, periodStart)
	}
	if (periodEnd !== undefined) {
		localStorage.setItem(CURRENT_BUSINESS_PERIOD_END, periodEnd)
	}
}
export function getBusinessId () {
	return localStorage.getItem(CURRENT_BUSINESS_ID);
}
export function getBusinessName () {
	return localStorage.getItem(CURRENT_BUSINESS_NAME) || '';
}
export function getBusinessPeriodStart () {
	return localStorage.getItem(CURRENT_BUSINESS_PERIOD_START) || '';
}
export function getBusinessPeriodEnd () {
	return localStorage.getItem(CURRENT_BUSINESS_PERIOD_END) || '';
}
export function getCurrentPage () {
	return localStorage.getItem(CURRENT_PAGE) || 'main-menu';
}
export function setCurrentPage (name) {
	localStorage.setItem(CURRENT_PAGE, name);
}

// Global variables
if (localStorage.getItem(CURRENT_BUSINESS_ID) === null) {
	localStorage.setItem(CURRENT_BUSINESS_ID, -1);
}
if (localStorage.getItem(CURRENT_BUSINESS_NAME) === null) {
	localStorage.setItem(CURRENT_BUSINESS_NAME, '');
}
if (localStorage.getItem(CURRENT_BUSINESS_PERIOD_START) === null) {
	localStorage.setItem(CURRENT_BUSINESS_PERIOD_START, '');
}
if (localStorage.getItem(CURRENT_BUSINESS_PERIOD_END) === null) {
	localStorage.setItem(CURRENT_BUSINESS_PERIOD_END, '');
}

// sum app all dom elements
for (const page of pages) {
	sumAllDom = sumAllDom + `<div id=${page.name}>${page.render()}</div>`;
}
sumAllDom = sumAllDom + changeDateModal.render();

// put into the app container
app.innerHTML = sumAllDom;

// initialize hooks and code blocks
for (const page of pages) {
	page.init();
}
changeDateModal.init();

ipcRenderer.on('open-change-date-modal', () => {
	changeDateModal.openModal();
});

const isWorkspacePage = (pageName) => {
	const pageElement = document.getElementById(pageName);
	return Boolean(pageElement && pageElement.querySelector('.workspace-container'));
};

const businessId = getBusinessId();
const hasBusiness = businessId !== '' && Number(businessId) >= 0;

let restoredPage = getSetting('restoreLastPage') === 'false' ? 'main-menu' : getCurrentPage();
if (!hasBusiness && isWorkspacePage(restoredPage)) {
	restoredPage = 'business-menu';
}

loadPage(restoredPage);

if (hasBusiness && getBusinessName()) {
	ipcRenderer.invoke('set-window-title', getBusinessName());
}
if (hasBusiness && isWorkspacePage(restoredPage)) {
	loadWorkspaceData();
}
