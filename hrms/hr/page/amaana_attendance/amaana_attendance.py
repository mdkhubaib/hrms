import frappe
from frappe.utils import add_days, get_datetime, now_datetime, nowdate


def check_access():
	if not {"HR User", "HR Manager", "System Manager"}.intersection(frappe.get_roles()):
		frappe.throw(frappe._("You do not have access to the attendance dashboard."), frappe.PermissionError)


@frappe.whitelist()
def get_summary():
	check_access()
	today = nowdate()
	pending_requests = frappe.get_list(
		"Attendance Request",
		filters={"docstatus": 0},
		fields=[{"COUNT": "*", "as": "total"}],
	)[0].total
	latest_by_employee = {}
	now = now_datetime()
	recent_logs = frappe.get_list(
		"Employee Checkin",
		filters=[["time", ">=", add_days(today, -1)], ["time", "<=", now]],
		fields=["employee", "log_type", "shift_actual_end"],
		order_by="time desc, creation desc",
		page_length=0,
	)
	for log in recent_logs:
		if log.log_type:
			latest_by_employee.setdefault(log.employee, log)
	open_check_ins = [log for log in latest_by_employee.values() if log.log_type == "IN"]
	events = frappe.get_list(
		"Employee Checkin",
		filters=[
			["time", ">=", today],
			["time", "<", add_days(today, 1)],
		],
		fields=[{"COUNT": "*", "as": "total"}, "log_type"],
		group_by="log_type",
		order_by="log_type",
		page_length=0,
	)
	counts = {event.log_type: event.total for event in events}
	return {
		"active_employees": frappe.get_list(
			"Employee", filters={"status": "Active"}, fields=[{"COUNT": "*", "as": "total"}]
		)[0].total,
		"check_ins": counts.get("IN", 0),
		"check_outs": counts.get("OUT", 0),
		"open_check_ins": len(open_check_ins),
		"overdue_checkouts": sum(
			bool(log.shift_actual_end and get_datetime(log.shift_actual_end) < now) for log in open_check_ins
		),
		"pending_requests": pending_requests,
	}


@frappe.whitelist()
def get_latest_event(employee: str):
	check_access()
	records = frappe.get_list(
		"Employee Checkin",
		filters={"employee": employee},
		fields=["name", "time", "log_type", "latitude", "longitude"],
		order_by="time desc, creation desc",
		page_length=1,
	)
	if not records:
		return None

	event = records[0]
	if event.latitude or event.longitude:
		event.map_url = (
			f"https://www.openstreetmap.org/?mlat={event.latitude}&mlon={event.longitude}"
			f"#map=17/{event.latitude}/{event.longitude}"
		)
	return event
