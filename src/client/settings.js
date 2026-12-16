const SETTING_PREFIX = 'ezfm_setting_';

export const ACCENT_COLORS = {
	teal: '#0B6E6E',
	ocean: '#2563EB',
	violet: '#7C3AED',
	ember: '#EA580C'
};

const INTERFACE_SIZES = {
	compact: '14px',
	default: '16px',
	comfortable: '17px'
};

const DENSITY_CLASSES = {
	default: '',
	compact: 'density-compact',
	relaxed: 'density-relaxed'
};

export const CURRENCY_SYMBOLS = {
	none: '',
	php: '₱',
	usd: '$',
	eur: '€',
	gbp: '£'
};

export const DEFAULT_SETTINGS = {
	accentColor: 'teal',
	interfaceSize: 'default',
	tableDensity: 'default',
	restoreLastPage: 'true',
	hideVoidedEntries: 'true',
	currencySymbol: 'none',
	dateFormat: 'YYYY-MM-DD',
	creatorName: 'System',
	adminPin: ''
};

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

export function getSetting(key) {
	return localStorage.getItem(`${SETTING_PREFIX}${key}`) ?? DEFAULT_SETTINGS[key];
}

export function setSetting(key, value) {
	localStorage.setItem(`${SETTING_PREFIX}${key}`, value);
}

export function getSettings() {
	const settings = {};
	for (const key of SETTING_KEYS) {
		settings[key] = getSetting(key);
	}
	return settings;
}

export function applySettings() {
	const settings = getSettings();
	const accentColor = ACCENT_COLORS[settings.accentColor] || ACCENT_COLORS[DEFAULT_SETTINGS.accentColor];
	const fontSize = INTERFACE_SIZES[settings.interfaceSize] || INTERFACE_SIZES[DEFAULT_SETTINGS.interfaceSize];

	document.documentElement.style.setProperty('--fg-color-2', accentColor);
	document.documentElement.style.fontSize = fontSize;

	document.body.classList.remove(...Object.values(DENSITY_CLASSES).filter(Boolean));
	const densityClass = DENSITY_CLASSES[settings.tableDensity];
	if (densityClass) document.body.classList.add(densityClass);
}

export function resetSettings() {
	for (const key of SETTING_KEYS) {
		setSetting(key, DEFAULT_SETTINGS[key]);
	}
	applySettings();
	return getSettings();
}
