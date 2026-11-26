"""Populate the isolated Amaana staging site. Read the demo password from stdin."""

import sys

import frappe
from frappe.utils import add_days, nowdate

from hrms.hr.page.amaana_owner.amaana_owner import OWNER_ROLE, setup_role

COMPANY = "Amaana Payroll Sandbox"
EMAIL = "owner.demo@example.invalid"
TEAMS = (
	("Chennai Office", ("Asha Raman", "Naveen Kumar", "Meera Krishnan", "Arjun Ravi"), 13.0569, 80.2425),
	("Ambattur Warehouse", ("Priya Mani", "Vijay Anand", "Kavya Selvam", "Ravi Shankar"), 13.0983, 80.1622),
	("Madhavaram Transit Hub", ("Karthik Bala", "Divya Raj", "Suresh Kumar", "Nila Devi"), 13.1485, 80.2337),
)


def seed(password):
	if not frappe.db.exists("Company", COMPANY):
		raise RuntimeError("The synthetic Amaana Payroll Sandbox company is required.")
	setup_role()
	if not frappe.db.exists("Gender", "Unspecified"):
		frappe.get_doc({"doctype": "Gender", "gender": "Unspecified"}).insert()

	if not frappe.db.exists("User", EMAIL):
		frappe.get_doc({
			"doctype": "User",
			"email": EMAIL,
			"first_name": "Amaana",
			"last_name": "Demo Owner",
			"send_welcome_email": 0,
			"roles": [{"role": OWNER_ROLE}],
			"new_password": password,
		}).insert()

	if not frappe.db.exists("User Permission", {"user": EMAIL, "allow": "Company", "for_value": COMPANY}):
		frappe.get_doc({
			"doctype": "User Permission",
			"user": EMAIL,
			"allow": "Company",
			"for_value": COMPANY,
			"apply_to_all_doctypes": 1,
		}).insert()

	today = nowdate()
	for branch_index, (branch, names, latitude, longitude) in enumerate(TEAMS):
		if not frappe.db.exists("Branch", branch):
			frappe.get_doc({"doctype": "Branch", "branch": branch}).insert()

		for index, name in enumerate(names):
			fields = {"company": COMPANY, "first_name": name, "branch": branch}
			employee = frappe.db.get_value("Employee", fields, "name")
			if not employee:
				employee = frappe.get_doc({
					"doctype": "Employee",
					**fields,
					"gender": "Unspecified",
					"date_of_joining": add_days(today, -60),
					"date_of_birth": "1993-01-01",
					"status": "Active",
				}).insert().name

			for offset in range(10):
				date = add_days(today, -offset)
				rank = (index + branch_index * 3 + offset) % 12
				status = "Present" if rank < 9 or offset == 0 and index < 2 else (
					"Half Day" if rank == 9 else "Absent"
				)
				if offset == 0 and name == "Nila Devi":
					status = "Absent"
				attendance = frappe.db.get_value(
					"Attendance", {"employee": employee, "attendance_date": date, "docstatus": 1}, "name"
				)
				if not attendance:
					attendance = frappe.get_doc({
						"doctype": "Attendance",
						"employee": employee,
						"company": COMPANY,
						"attendance_date": date,
						"status": status,
						"half_day_status": "Absent" if status == "Half Day" else None,
					}).insert().submit().name

				if offset == 0 and name == "Nila Devi":
					# Keep an absence example in existing synthetic demo snapshots too.
					frappe.db.set_value("Attendance", attendance, {"status": "Absent", "half_day_status": None})

				if offset == 0 and status == "Present":
					punch_time = f"{date} 09:{index + 7:02d}:00"
					if not frappe.db.exists("Employee Checkin", {"employee": employee, "time": punch_time}):
						event = frappe.get_doc({
							"doctype": "Employee Checkin",
							"employee": employee,
							"log_type": "IN",
							"time": punch_time,
							"latitude": latitude,
							"longitude": longitude,
							"skip_auto_attendance": 1,
						}).insert()
						event.db_set("attendance", attendance)


if __name__ == "__main__":
	password = sys.stdin.readline().strip()
	if len(password) < 16:
		raise RuntimeError("Supply a generated demo password on stdin.")
	frappe.init(site="hrms.localhost", sites_path=".")
	frappe.connect()
	try:
		frappe.set_user("Administrator")
		seed(password)
		frappe.db.commit()
		print("Seeded the isolated owner demo.")
	finally:
		frappe.destroy()
