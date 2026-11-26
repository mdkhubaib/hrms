"""Employee record access for self-service views."""

import frappe

HR_ROLES = {"HR Manager", "HR User"}


def employee_user(user, doctype):
	user = user or frappe.session.user
	if user == "Administrator":
		return None
	roles = set(frappe.get_roles(user))
	managers = HR_ROLES | {"System Manager"} if doctype != "Salary Slip" else HR_ROLES
	return user if "Employee" in roles and not managers.intersection(roles) else None


def employee_for(user):
	return frappe.db.get_value("Employee", {"user_id": user, "status": "Active"}, "name")


def employee_filter(doctype, user, submitted_only=False):
	user = employee_user(user, doctype)
	if not user:
		return None
	employee = employee_for(user)
	if not employee:
		return "1 = 0"
	condition = f"`tab{doctype}`.`employee` = {frappe.db.escape(employee)}"
	if submitted_only:
		condition += f" and `tab{doctype}`.`docstatus` = 1"
	return condition


def salary_slip_query(user=None):
	return employee_filter("Salary Slip", user, submitted_only=True)


def attendance_query(user=None):
	return employee_filter("Attendance", user)


def checkin_query(user=None):
	return employee_filter("Employee Checkin", user)


def has_self_service_permission(doc, user=None):
	# Frappe v17 treats a falsy result as a veto. Standard permissions still apply.
	if not doc:
		return True
	user = employee_user(user, doc.doctype)
	if not user:
		return True
	employee = employee_for(user)
	if not employee or doc.employee != employee:
		return False
	if doc.doctype == "Salary Slip" and doc.docstatus != 1:
		return False
	return True
