frappe.pages["amaana-attendance"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Amaana Attendance"),
		single_column: true,
	});
	const method = "hrms.hr.page.amaana_attendance.amaana_attendance";
	const main = $(page.main);
	const shortcuts = $("<div>").addClass("d-flex flex-wrap gap-2 mb-3").appendTo(main);
	for (const [label, route] of [
		[__("Employees"), "employee"],
		[__("Attendance entry"), "attendance"],
		[__("Attendance corrections"), "attendance-request"],
		[__("Employee check-ins"), "employee-checkin"],
	]) {
		$("<a>").addClass("btn btn-default btn-sm").attr("href", "/desk/" + route).text(label).appendTo(shortcuts);
	}
	const cards = $("<div>").css({
		display: "grid",
		gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
		gap: "12px",
		marginBottom: "24px",
	}).appendTo(main);
	const metrics = [
		["active_employees", __("Active employees"), "#10273d"],
		["check_ins", __("Check-ins today"), "#0f766e"],
		["check_outs", __("Checkouts today"), "#854d0e"],
		["open_check_ins", __("Recent open check-ins"), "#195578"],
		["overdue_checkouts", __("Overdue checkouts"), "#854d0e"],
		["pending_requests", __("Draft attendance requests"), "#753f68"],
	];
	const values = {};
	for (const [key, label, background] of metrics) {
		const card = $("<div>").css({
			background,
			color: "#fff",
			padding: "16px",
			borderRadius: "12px",
		}).appendTo(cards);
		$("<div>").text(label).appendTo(card);
		values[key] = $("<strong>").css("font-size", "24px").text("—").appendTo(card);
	}

	async function refresh_summary() {
		const { message } = await frappe.call({ method: method + ".get_summary" });
		for (const [key] of metrics) values[key].text(message[key]);
	}

	$("<h3>").text(__("Last attendance location")).appendTo(main);
	const result = $("<div>").attr("aria-live", "polite").appendTo(main);
	let request_id = 0;
	const employee = page.add_field({
		label: __("Employee"),
		fieldname: "employee",
		fieldtype: "Link",
		options: "Employee",
		onchange: async () => {
			const id = ++request_id;
			const selected = employee.get_value();
			result.empty();
			if (!selected) return;

			result.text(__("Loading attendance…"));
			try {
				const { message } = await frappe.call({
					method: method + ".get_latest_event",
					args: { employee: selected },
				});
				if (id !== request_id) return;
				result.empty();
				if (!message) {
					result.text(__("No attendance events found."));
					return;
				}

				const event_type = { IN: __("Check-in"), OUT: __("Checkout") };
				$("<p>").text(
					(event_type[message.log_type] || __("Attendance event")) +
					" · " + frappe.datetime.str_to_user(message.time)
				).appendTo(result);
				if (message.map_url) {
					$("<a>").attr({
						href: message.map_url,
						target: "_blank",
						rel: "noopener noreferrer",
					}).text(__("Open recorded location on map")).appendTo(result);
				} else {
					$("<p>").text(__("This event has no recorded location.")).appendTo(result);
				}
			} catch {
				if (id === request_id) result.text(__("Could not load attendance."));
			}
		},
	});
	page.set_primary_action(__("Refresh totals"), refresh_summary);
	refresh_summary();
};
