import frappe
from frappe.sessions import get_csrf_token
from frappe.utils import add_days, get_datetime, now_datetime, nowdate

HR_ROLES = {"HR User", "HR Manager"}


def check_hr():
	if not HR_ROLES.intersection(frappe.get_roles()):
		frappe.throw(frappe._("HR access is required."), frappe.PermissionError)


def allowed_companies():
	check_hr()
	return frappe.get_all(
		"User Permission",
		filters={"user": frappe.session.user, "allow": "Company", "apply_to_all_doctypes": 1},
		pluck="for_value",
	)


def overdue_checkouts(employees, today):
	if not employees:
		return []
	now = now_datetime()
	latest = {}
	for log in frappe.get_list(
		"Employee Checkin",
		filters=[
			["employee", "in", employees], ["time", ">=", add_days(today, -1)], ["time", "<=", now],
		],
		fields=["employee", "employee_name", "log_type", "shift_actual_end"],
		order_by="time desc, creation desc", page_length=0,
	):
		if log.log_type:
			latest.setdefault(log.employee, log)
	return [
		log for log in latest.values()
		if log.log_type == "IN" and log.shift_actual_end and get_datetime(log.shift_actual_end) < now
	]


@frappe.whitelist()
def get_overview(company: str | None = None):
	companies = sorted(set(allowed_companies()))
	if not companies or (company and company not in companies):
		frappe.throw(frappe._("An authorized company is required."), frappe.PermissionError)
	company = company or companies[0]
	today = nowdate()
	employees = frappe.get_list(
		"Employee", filters={"company": company},
		fields=["name", "employee_name", "branch", "designation", "status"],
		order_by="employee_name asc", page_length=0,
	)
	return {
		"company": company,
		"companies": companies,
		"today": today,
		"employees": employees,
		"overdue_checkouts": overdue_checkouts(
			[employee.name for employee in employees if employee.status == "Active"], today
		),
		"attendance": frappe.get_list(
			"Attendance", filters={"company": company, "attendance_date": today, "docstatus": 1},
			fields=["employee", "status"], page_length=0,
		),
		"corrections": frappe.get_list(
			"Attendance Request", filters={"company": company, "docstatus": 0},
			fields=["name", "employee_name", "from_date", "to_date"], page_length=0,
		),
		"leave": frappe.get_list(
			"Leave Application", filters={"company": company, "docstatus": ["<", 2]},
			fields=["name", "employee_name", "leave_type", "from_date", "to_date", "status", "docstatus", "leave_approver"],
			order_by="modified desc", page_length=0,
		),
	}


@frappe.whitelist()
def csrf_token():
	check_hr()
	return get_csrf_token()


@frappe.whitelist(methods=["POST"])
def approve_leave(name: str):
	companies = allowed_companies()
	doc = frappe.get_doc("Leave Application", name, for_update=True)
	doc.check_permission("submit")
	if doc.company not in companies or doc.leave_approver != frappe.session.user:
		frappe.throw(frappe._("Only the assigned leave approver can approve this request."), frappe.PermissionError)
	if doc.docstatus != 0 or doc.status != "Open":
		frappe.throw(frappe._("This request has already been reviewed."))
	doc.status = "Approved"
	doc.submit()


@frappe.whitelist()
def employee_form_options():
	companies = sorted(set(allowed_companies()))
	return {
		"companies": companies,
		"can_create": frappe.has_permission("Employee", "create"),
		"branches": frappe.get_list("Branch", pluck="name", order_by="name asc", page_length=0),
		"genders": frappe.get_list("Gender", pluck="name", order_by="name asc", page_length=0),
		"requires_employee_number": frappe.db.get_single_value("HR Settings", "emp_created_by") == "Employee Number",
	}


@frappe.whitelist(methods=["POST"])
def create_employee(
	company: str,
	first_name: str,
	last_name: str,
	gender: str,
	date_of_birth: str,
	date_of_joining: str,
	branch: str = "",
	employee_number: str = "",
):
	from frappe.utils import getdate

	if company not in allowed_companies():
		frappe.throw(frappe._("An authorized company is required."), frappe.PermissionError)
	if not first_name.strip() or not gender or not date_of_birth or not date_of_joining:
		frappe.throw(frappe._("Enter the first name, gender, date of birth, and joining date."))
	if getdate(date_of_birth) >= getdate(date_of_joining):
		frappe.throw(frappe._("The date of birth must be before the joining date."))
	if branch and branch not in frappe.get_list("Branch", filters={"name": branch}, pluck="name"):
		frappe.throw(frappe._("Select an available branch."), frappe.PermissionError)
	if frappe.db.get_single_value("HR Settings", "emp_created_by") == "Employee Number" and not employee_number.strip():
		frappe.throw(frappe._("Enter the employee number required by HR Settings."))

	doc = frappe.new_doc("Employee")
	doc.update({
		"company": company,
		"first_name": first_name.strip(),
		"last_name": last_name.strip(),
		"gender": gender,
		"date_of_birth": date_of_birth,
		"date_of_joining": date_of_joining,
		"branch": branch or None,
		"employee_number": employee_number.strip() or None,
		"status": "Active",
	})
	doc.insert()
	return {"id": doc.name, "name": doc.employee_name}
