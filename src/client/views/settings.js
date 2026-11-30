import { loadPage } from "../renderer.js";
import { applySettings, getSettings, resetSettings, setSetting } from "../settings.js";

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
					<p>Adjust how EzFinanceManager looks and what new records use by default.</p>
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
					<h2>Defaults</h2>
					<p class="settings-card-description">Prefill new journal and adjusting entries.</p>

					<div class="settings-field">
						<div>
							<label for="settingCreatorName">Created by name</label>
							<p>Used as the default preparer on new entries.</p>
						</div>
						<input type="text" id="settingCreatorName" value="${escapeAttribute(settings.creatorName)}">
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
									<td class="text-right mono-nums">1,250.00</td>
								</tr>
							</tbody>
						</table>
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
	const creatorNameInput = document.getElementById("settingCreatorName");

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

	creatorNameInput.addEventListener('input', (e) => {
		setSetting('creatorName', e.target.value);
	});

	document.getElementById("resetSettingsBtn").addEventListener('click', () => {
		const settings = resetSettings();
		accentColorInput.value = settings.accentColor;
		interfaceSizeInput.value = settings.interfaceSize;
		tableDensityInput.value = settings.tableDensity;
		creatorNameInput.value = settings.creatorName;
		alert("Settings restored to defaults.");
	});
};

export default control;
