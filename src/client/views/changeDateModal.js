import { getBusinessId, getBusinessName, setBusinessId } from "../renderer.js";
import { getSetting } from "../settings.js";
import { loadWorkspaceData } from "./businessMenu.js";
import businessMenu from "./businessMenu.js";
import { formatMessageAmounts } from "./worksheets/reportData.js";
const { ipcRenderer } = require('electron');

const control = {};

control.name = 'change-date-modal';

control.render = () => {
	return `
		<div class="coa-edit-modal change-date-modal" id="change-date-modal">
			<div class="coa-edit-modal-backdrop" id="changeDateBackdrop"></div>
			<div class="coa-edit-modal-panel" role="dialog" aria-modal="true" aria-labelledby="changeDateTitle">
				<div class="coa-edit-modal-header">
					<h3 id="changeDateTitle">Change business date</h3>
					<button type="button" class="coa-edit-modal-close" id="changeDateCloseBtn">&times;</button>
				</div>

				<div class="coa-edit-modal-body">
					<div class="coa-edit-modal-field">
						<label for="changeDatePeriodStartInput">Period start</label>
						<input type="date" id="changeDatePeriodStartInput">
					</div>
					<div class="coa-edit-modal-field">
						<label for="changeDatePeriodEndInput">Period end</label>
						<input type="date" id="changeDatePeriodEndInput">
					</div>
					<div class="coa-edit-modal-field">
						<label for="changeDateEditedByInput">Edited by (for logging purposes)</label>
						<input type="text" id="changeDateEditedByInput">
					</div>
				</div>

				<div class="coa-edit-modal-footer">
					<button type="button" class="coa-edit-modal-secondary-btn" id="changeDateCancelBtn">Cancel</button>
					<button type="button" class="coa-edit-modal-primary-btn" id="changeDateSaveBtn">Save date</button>
				</div>
			</div>
		</div>
	`;
};

control.init = () => {
	const modal = document.getElementById(control.name);
	const saveBtn = document.getElementById("changeDateSaveBtn");

	const closeModal = () => {
		modal.classList.remove("is-active");
	};

	document.getElementById("changeDateCloseBtn").addEventListener("click", closeModal);
	document.getElementById("changeDateCancelBtn").addEventListener("click", closeModal);
	document.getElementById("changeDateBackdrop").addEventListener("click", closeModal);

	saveBtn.addEventListener("click", async (e) => {
		const business = {
			BusinessID: getBusinessId(),
			PeriodStart: document.getElementById("changeDatePeriodStartInput").value,
			PeriodEnd: document.getElementById("changeDatePeriodEndInput").value,
			EditedBy: document.getElementById("changeDateEditedByInput").value
		};

		saveBtn.disabled = true;
		try {
			const contactForChange = await ipcRenderer.invoke('change-business-date', business);

			if (!contactForChange.didFail) {
				alert("Successfully Changed Business Date!");
				setBusinessId(getBusinessId(), getBusinessName(), business.PeriodStart, business.PeriodEnd);
				closeModal();
				businessMenu.loadBusinessItems();
				loadWorkspaceData();
			} else {
				alert(formatMessageAmounts(contactForChange.message));
			}
		} catch (err) {
			console.log("Client error: ", err);
		} finally {
			saveBtn.disabled = false;
		}
	});
};

control.openModal = async () => {
	if (getBusinessId() < 0) {
		alert("Please open a business first.");
		return;
	}

	try {
		const getAllBusiness = await ipcRenderer.invoke('get-all-business');
		if (getAllBusiness.didFail) {
			alert(formatMessageAmounts(getAllBusiness.message));
			return;
		}

		const business = getAllBusiness.message.find((item) => Number(item.BusinessID) === Number(getBusinessId()));
		if (!business) {
			alert("Business not found.");
			return;
		}

		document.getElementById("changeDatePeriodStartInput").value = business.PeriodStart;
		document.getElementById("changeDatePeriodEndInput").value = business.PeriodEnd;
		document.getElementById("changeDateEditedByInput").value = getSetting('creatorName');
		document.getElementById(control.name).classList.add("is-active");
	} catch (err) {
		console.log("Client error: ", err);
	}
};

export default control;
