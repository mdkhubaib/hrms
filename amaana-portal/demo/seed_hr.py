"""Create a fictional HR user and leave requests in the isolated staging site."""

import sys

import frappe
from frappe.utils import add_days, nowdate

from seed import COMPANY

HR_EMAIL = "hr.demo@example.invalid"
LEAVE_TYPE = "Amaana Demo Unpaid Leave"


def seed_hr(password):
	if not frappe.db.exists("Company", COMPANY):
		raise RuntimeError("The fictional staging company is required.")
	if not frappe.db.exists("User", HR_EMAIL):
		frappe.get_doc({
			"doctype": "User", "email": HR_EMAIL, "first_name": "Amaana", "last_name": "Demo HR",
			"send_welcome_email": 0, "roles": [{"role": "HR Manager"}, {"role": "Leave Approver"}],
			"new_password": password,
		}).insert()
	if not frappe.db.exists("User Permission", {"user": HR_EMAIL, "allow": "Company", "for_value": COMPANY}):
		frappe.get_doc({
			"doctype": "User Permission", "user": HR_EMAIL, "allow": "Company",
			"for_value": COMPANY, "apply_to_all_doctypes": 1,
		}).insert()
	if not frappe.db.exists("Leave Type", LEAVE_TYPE):
		frappe.get_doc({
			"doctype": "Leave Type", "leave_type_name": LEAVE_TYPE,
			"is_lwp": 1, "include_holiday": 1,
		}).insert()

	for first_name, offset in (("Asha Raman", 1), ("Naveen Kumar", 2)):
		employee = frappe.db.get_value("Employee", {
			"company": COMPANY, "first_name": first_name, "user_id": ["is", "not set"],
		}, "name")
		if not employee:
			raise RuntimeError(f"Missing fictional employee {first_name}.")
		date = add_days(nowdate(), offset)
		if not frappe.db.exists("Leave Application", {"employee": employee, "leave_type": LEAVE_TYPE, "from_date": date, "docstatus": ["<", 2]}):
			frappe.get_doc({
				"doctype": "Leave Application", "employee": employee, "company": COMPANY,
				"leave_type": LEAVE_TYPE, "from_date": date, "to_date": date, "status": "Open",
				"leave_approver": HR_EMAIL, "description": "Fictional HR portal walkthrough",
			}).insert()


if __name__ == "__main__":
	password = sys.stdin.readline().strip()
	if len(password) < 16:
		raise RuntimeError("Supply a generated demo password on stdin.")
	frappe.init(site="hrms.localhost", sites_path=".")
	frappe.connect()
	try:
		frappe.set_user("Administrator")
		seed_hr(password)
		frappe.db.commit()
		print("Fictional HR account and unpaid leave requests seeded.")
	finally:
		frappe.destroy()
