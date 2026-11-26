frappe.pages["amaana-owner"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Amaana Owner Overview"),
		single_column: true,
	});
	const month = page.add_field({
		label: __("Month"),
		fieldname: "month",
		fieldtype: "Date",
		default: frappe.datetime.get_today(),
	});
	const company = page.add_field({ label: __("Company"), fieldname: "company", fieldtype: "Select" });
	const branch = page.add_field({ label: __("Branch"), fieldname: "branch", fieldtype: "Select" });
	const headcount = $("<h3>").addClass("mb-4").css("color", "#0f766e").appendTo(page.main);
	const trend = $("<div>").appendTo(page.main);
	let loaded_company;
	const method = "hrms.hr.page.amaana_owner.amaana_owner";
	const location = $("<section>").addClass("my-4").appendTo(page.main);
	$("<h4>").text(__("Last processed attendance location")).appendTo(location);
	const employee = $("<select>").addClass("form-control").attr({
		"aria-label": __("Employee"),
	}).appendTo(location);
	const result = $("<div>").addClass("mt-2").attr("aria-live", "polite").appendTo(location);
	let location_request = 0;
	employee.on("change", async () => {
		const request = ++location_request;
		const selected = employee.val();
		result.empty();
		if (!selected) return;
		const { message } = await frappe.call({
			method: method + ".get_employee_location",
			args: { employee: selected, company: loaded_company },
		});
		if (request !== location_request) return;
		if (!message) {
			result.text(__("No processed attendance events found."));
			return;
		}
		$("<div>").text(frappe.datetime.str_to_user(message.time)).appendTo(result);
		if (message.latitude || message.longitude) {
			const { latitude, longitude } = message;
			const url = "https://www.openstreetmap.org/?mlat=" + latitude + "&mlon=" + longitude +
				"#map=17/" + latitude + "/" + longitude;
			$("<a>").attr({ href: url, target: "_blank", rel: "noopener noreferrer" })
				.text(__("Open recorded location on map")).appendTo(result);
		} else {
			$("<div>").text(__("This event has no recorded location.")).appendTo(result);
		}
	});

	async function refresh() {
		const selected_company = company.get_value();
		const selected_branch = selected_company === loaded_company ? branch.get_value() : null;
		const { message } = await frappe.call({
			method: method + ".get_overview",
			args: { month: month.get_value(), company: selected_company, branch: selected_branch },
			freeze: true,
		});
		loaded_company = message.company;
		location_request++;
		result.empty();
		employee.empty();
		$("<option>").val("").text(__("Select employee")).appendTo(employee);
		for (const entry of message.employees) {
			$("<option>").val(entry.id).text(entry.label + " · " + entry.id).appendTo(employee);
		}
		company.df.options = message.companies.join("\n");
		company.refresh();
		company.set_value(message.company);
		branch.df.options = ["", ...message.branches].join("\n");
		branch.refresh();
		branch.set_value(selected_branch || "");
		headcount.text(__("Current active employees") + " · " + message.headcount);
		trend.empty();
		if (!message.attendance.length) {
			trend.text(__("No submitted attendance for this month."));
			return;
		}
		const days = [...new Set(message.attendance.map((row) => row.attendance_date))];
		const statuses = [...new Set(message.attendance.map((row) => row.status))];
		const counts = new Map(
			message.attendance.map((row) => [row.attendance_date + "/" + row.status, row.total])
		);
		new frappe.Chart(trend.get(0), {
			title: __("Submitted attendance by day"),
			type: "bar",
			colors: ["#0f766e", "#10273d", "#b45309", "#7e3e69"],
			data: {
				labels: days.map((day) => frappe.datetime.str_to_user(day)),
				datasets: statuses.map((status) => ({
					name: __(status),
					values: days.map((day) => counts.get(day + "/" + status) || 0),
				})),
			},
		});
	}
	page.set_primary_action(__("Apply filters"), refresh);
	refresh();
};
