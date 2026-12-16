import { loadPage } from "../renderer.js";
import { applySettings, getSettings, resetSettings, setSetting } from "../settings.js";
import { formatAmount } from "./worksheets/reportData.js";

const control = {};

// page name
control.name = "settings";

const escapeAttribute = (value) => String(value)
	.replace(/&/g, '&amp;')
	.replace(/"/g, '&quot;')
	.replace(/</g, '&lt;');

const selected = (value, expected) => value === expected ? ' selected' : '';

// render html page
control.render = () => {
	const settings = getSettings();

	return `
		<div class="settings-container">
			<div class="settings-header">
				<div>
					<button id="settingsBackBtn">Back</button>
					<h1>Settings</h1>
					<p>Adjust how EzFinanceManager looks, behaves, and formats your work.</p>
				</div>
			</div>

			<div class="settings-layout">
				<div class="settings-card">
					<h2>Appearance</h2>
					<p class="settings-card-description">Changes apply immediately and stay saved on this device.</p>

					<div class="settings-field">
						<div>
							<label for="settingAccentColor">Accent color</label>
							<p>Used for primary actions and highlighted table headings.</p>
						</div>
						<select id="settingAccentColor">
							<option value="teal"${selected(settings.accentColor, 'teal')}>Teal</option>
							<option value="ocean"${selected(settings.accentColor, 'ocean')}>Ocean</option>
							<option value="violet"${selected(settings.accentColor, 'violet')}>Violet</option>
							<option value="ember"${selected(settings.accentColor, 'ember')}>Ember</option>
						</select>
					</div>

					<div class="settings-field">
						<div>
							<label for="settingInterfaceSize">Interface size</label>
							<p>Scale labels, buttons, and tables together.</p>
						</div>
						<select id="settingInterfaceSize">
							<option value="compact"${selected(settings.interfaceSize, 'compact')}>Compact</option>
							<option value="default"${selected(settings.interfaceSize, 'default')}>Default</option>
							<option value="comfortable"${selected(settings.interfaceSize, 'comfortable')}>Comfortable</option>
						</select>
					</div>

					<div class="settings-field">
						<div>
							<label for="settingTableDensity">Table density</label>
							<p>Control how much space worksheet rows use.</p>
						</div>
						<select id="settingTableDensity">
							<option value="compact"${selected(settings.tableDensity, 'compact')}>Compact</option>
							<option value="default"${selected(settings.tableDensity, 'default')}>Default</option>
							<option value="relaxed"${selected(settings.tableDensity, 'relaxed')}>Relaxed</option>
						</select>
					</div>
				</div>

				<div class="settings-card">
					<h2>Workspace</h2>
					<p class="settings-card-description">Control how the app behaves when you open and work.</p>

					<div class="settings-field">
						<div>
							<label for="settingRestoreLastPage">Restore last page on startup</label>
							<p>Open where you left off after restarting or refreshing the app.</p>
						</div>
						<select id="settingRestoreLastPage">
							<option value="true"${selected(settings.restoreLastPage, 'true')}>On</option>
							<option value="false"${selected(settings.restoreLastPage, 'false')}>Off</option>
						</select>
					</div>

					<div class="settings-field">
						<div>
							<label for="settingHideVoidedEntries">Hide voided journal entries by default</label>
							<p>Keep voided entries out of the way when opening the journal.</p>
						</div>
						<select id="settingHideVoidedEntries">
							<option value="true"${selected(settings.hideVoidedEntries, 'true')}>On</option>
							<option value="false"${selected(settings.hideVoidedEntries, 'false')}>Off</option>
						</select>
					</div>
				</div>

				<div class="settings-card">
					<h2>Entries & Formatting</h2>
					<p class="settings-card-description">Set defaults for new records and how values are displayed.</p>

					<div class="settings-field">
						<div>
							<label for="settingCreatorName">Created by name</label>
							<p>Used as the default preparer on new entries.</p>
						</div>
						<input type="text" id="settingCreatorName" value="${escapeAttribute(settings.creatorName)}">
					</div>

					<div class="settings-field">
						<div>
							<label for="settingCurrencySymbol">Currency symbol</label>
							<p>Shown before amounts in worksheets and reports.</p>
						</div>
						<select id="settingCurrencySymbol">
							<option value="none"${selected(settings.currencySymbol, 'none')}>None</option>
							<option value="php"${selected(settings.currencySymbol, 'php')}>PHP (₱)</option>
							<option value="usd"${selected(settings.currencySymbol, 'usd')}>USD ($)</option>
							<option value="eur"${selected(settings.currencySymbol, 'eur')}>EUR (€)</option>
							<option value="gbp"${selected(settings.currencySymbol, 'gbp')}>GBP (£)</option>
						</select>
					</div>

					<div class="settings-field">
						<div>
							<label for="settingDateFormat">Date format</label>
							<p>Used when displaying dates in journal, ledger, and adjustments.</p>
						</div>
						<select id="settingDateFormat">
							<option value="YYYY-MM-DD"${selected(settings.dateFormat, 'YYYY-MM-DD')}>YYYY-MM-DD</option>
							<option value="MM/DD/YYYY"${selected(settings.dateFormat, 'MM/DD/YYYY')}>MM/DD/YYYY</option>
							<option value="DD/MM/YYYY"${selected(settings.dateFormat, 'DD/MM/YYYY')}>DD/MM/YYYY</option>
							<option value="MMM DD, YYYY"${selected(settings.dateFormat, 'MMM DD, YYYY')}>MMM DD, YYYY</option>
						</select>
					</div>

					<div class="settings-preview">
						<span>Preview</span>
						<button type="button" class="settings-preview-btn">Primary action</button>
						<table class="coa-table">
							<thead>
								<tr>
									<th>No.</th>
									<th>Account title</th>
									<th class="text-right">Amount</th>
								</tr>
							</thead>
							<tbody>
								<tr>
									<td class="col-no tabular-nums">110</td>
									<td class="col-title">Cash</td>
									<td class="text-right mono-nums" id="settingsPreviewAmount">${formatAmount(125000)}</td>
								</tr>
							</tbody>
						</table>
					</div>
				</div>

				<div class="settings-card">
					<h2>Security</h2>
					<p class="settings-card-description">Control authorization for sensitive actions.</p>

					<div class="settings-field">
						<div>
							<label for="settingAdminPin">Delete authorization PIN</label>
							<p>Required when deleting posted/official records. Leave blank to disable authorized posted deletion.</p>
						</div>
						<input type="password" id="settingAdminPin" value="${escapeAttribute(settings.adminPin)}" placeholder="Set PIN">
					</div>
				</div>
			</div>

			<div class="settings-footer">
				<button type="button" class="settings-reset-btn" id="resetSettingsBtn">Reset to defaults</button>
			</div>
		</div>
	`;
};

// events, block of code, startups
control.init = () => {
	const accentColorInput = document.getElementById("settingAccentColor");
	const interfaceSizeInput = document.getElementById("settingInterfaceSize");
	const tableDensityInput = document.getElementById("settingTableDensity");
	const restoreLastPageInput = document.getElementById("settingRestoreLastPage");
	const hideVoidedEntriesInput = document.getElementById("settingHideVoidedEntries");
	const creatorNameInput = document.getElementById("settingCreatorName");
	const currencySymbolInput = document.getElementById("settingCurrencySymbol");
	const dateFormatInput = document.getElementById("settingDateFormat");
	const adminPinInput = document.getElementById("settingAdminPin");

	document.getElementById("settingsBackBtn").addEventListener('click', () => loadPage('main-menu'));

	accentColorInput.addEventListener('change', (e) => {
		setSetting('accentColor', e.target.value);
		applySettings();
	});

	interfaceSizeInput.addEventListener('change', (e) => {
		setSetting('interfaceSize', e.target.value);
		applySettings();
	});

	tableDensityInput.addEventListener('change', (e) => {
		setSetting('tableDensity', e.target.value);
		applySettings();
	});

	restoreLastPageInput.addEventListener('change', (e) => setSetting('restoreLastPage', e.target.value));
	hideVoidedEntriesInput.addEventListener('change', (e) => setSetting('hideVoidedEntries', e.target.value));
	creatorNameInput.addEventListener('input', (e) => setSetting('creatorName', e.target.value));
	currencySymbolInput.addEventListener('change', (e) => {
		setSetting('currencySymbol', e.target.value);
		document.getElementById("settingsPreviewAmount").textContent = formatAmount(125000);
	});
	dateFormatInput.addEventListener('change', (e) => setSetting('dateFormat', e.target.value));
	adminPinInput.addEventListener('input', (e) => setSetting('adminPin', e.target.value));

	document.getElementById("resetSettingsBtn").addEventListener('click', () => {
		const settings = resetSettings();
		accentColorInput.value = settings.accentColor;
		interfaceSizeInput.value = settings.interfaceSize;
		tableDensityInput.value = settings.tableDensity;
		restoreLastPageInput.value = settings.restoreLastPage;
		hideVoidedEntriesInput.value = settings.hideVoidedEntries;
		creatorNameInput.value = settings.creatorName;
		currencySymbolInput.value = settings.currencySymbol;
		dateFormatInput.value = settings.dateFormat;
		adminPinInput.value = settings.adminPin;
		document.getElementById("settingsPreviewAmount").textContent = formatAmount(125000);
		alert("Settings restored to defaults.");
	});
};

export default control;
