import frappe
from frappe.utils import get_first_day, get_last_day, getdate, nowdate

OWNER_ROLE = "Amaana Owner"
PAYROLL_VIEWER_ROLE = "Amaana Owner Payroll Viewer"


def setup_role():
	for role, desk_access in ((OWNER_ROLE, 1), (PAYROLL_VIEWER_ROLE, 0)):
		if not frappe.db.exists("Role", role):
			frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": desk_access}).insert(
				ignore_permissions=True
			)


def can_view_payroll():
	return {OWNER_ROLE, PAYROLL_VIEWER_ROLE}.issubset(frappe.get_roles())


def permitted_companies():
	if frappe.session.user == "Administrator":
		return frappe.get_all("Company", pluck="name")

	if OWNER_ROLE not in frappe.get_roles():
		frappe.throw(frappe._("Owner access is required."), frappe.PermissionError)

	return frappe.get_all(
		"User Permission",
		filters={"user": frappe.session.user, "allow": "Company", "apply_to_all_doctypes": 1},
		pluck="for_value",
	)


@frappe.whitelist()
def get_overview(month: str | None = None, company: str | None = None, branch: str | None = None):
	companies = permitted_companies()
	if not companies or (company and company not in companies):
		frappe.throw(frappe._("A permitted company is required."), frappe.PermissionError)

	company = company or sorted(companies)[0]
	period = getdate(month)
	employees = frappe.get_all(
		"Employee",
		filters={"company": company},
		fields=["name", "employee_name", "branch", "status", "designation"],
		order_by="employee_name asc, name asc",
	)
	branches = sorted({employee.branch for employee in employees if employee.branch})
	selected = [employee for employee in employees if not branch or employee.branch == branch]
	attendance = []
	today = nowdate()
	daily_status = {}
	if selected:
		attendance = frappe.get_all(
			"Attendance",
			filters={
				"company": company,
				"employee": ["in", [employee.name for employee in selected]],
				"attendance_date": ["between", [get_first_day(period), get_last_day(period)]],
				"docstatus": 1,
			},
			fields=["attendance_date", "status", {"COUNT": "*", "as": "total"}],
			group_by="attendance_date, status",
			order_by="attendance_date asc, status asc",
		)
		daily_status = {
			row.employee: row.status
			for row in frappe.get_all(
				"Attendance",
				filters={
					"company": company,
					"employee": ["in", [employee.name for employee in selected]],
					"attendance_date": today,
					"docstatus": 1,
				},
				fields=["employee", "status"],
				order_by="modified asc, name asc",
			)
		}
	return {
		"today": today,
		"companies": sorted(companies),
		"company": company,
		"branches": branches,
		"headcount": sum(employee.status == "Active" for employee in selected),
		"attendance": attendance,
		"can_view_payroll": can_view_payroll(),
		"latest_location": get_latest_location(company, [employee.name for employee in selected]),
		"employees": [
			{
				"id": employee.name,
				"label": employee.employee_name,
				"branch": employee.branch,
				"status": employee.status,
				"designation": employee.designation,
				"attendance_status": daily_status.get(employee.name),
			}
			for employee in selected
		],
	}


@frappe.whitelist()
def get_employee_location(employee: str, company: str):
	if company not in permitted_companies() or not frappe.db.exists(
		"Employee", {"name": employee, "company": company}
	):
		frappe.throw(frappe._("This employee is outside your company access."), frappe.PermissionError)

	return get_latest_location(company, [employee])


def get_latest_location(company, employees):
	if not employees:
		return None
	records = frappe.get_all(
		"Employee Checkin",
		filters={"employee": ["in", employees], "attendance.company": company},
		fields=["employee", "time", "log_type", "latitude", "longitude"],
		order_by="time desc, creation desc",
		page_length=1,
	)
	return records[0] if records else None


def submitted_payroll_filters(company, branch=None):
	if not can_view_payroll() or company not in permitted_companies():
		frappe.throw(frappe._("Read-only owner payroll access is required."), frappe.PermissionError)

	filters = {"company": company, "docstatus": 1}
	if branch:
		filters["branch"] = branch
	return filters


@frappe.whitelist()
def get_payroll_summary(company: str, branch: str | None = None, month: str | None = None):
	filters = submitted_payroll_filters(company, branch)
	latest = frappe.db.get_value("Salary Slip", filters, "start_date", order_by="start_date desc")
	if not month and not latest:
		return {"month": None, "latest_month": None, "rows": []}

	period = getdate(month or latest)
	filters["start_date"] = ["between", [get_first_day(period), get_last_day(period)]]
	rows = frappe.get_all(
		"Salary Slip",
		filters=filters,
		fields=["name", "employee", "employee_name", "branch", "currency", "gross_pay", "total_deduction", "net_pay"],
		order_by="employee_name asc, name asc",
	)
	return {"month": period.strftime("%Y-%m"), "latest_month": latest.strftime("%Y-%m") if latest else None, "rows": rows}


@frappe.whitelist()
def get_payslip_breakdown(company: str, slip: str, branch: str | None = None):
	filters = submitted_payroll_filters(company, branch)
	if not frappe.db.exists("Salary Slip", {"name": slip, **filters}):
		frappe.throw(frappe._("Submitted payslip not available."), frappe.DoesNotExistError)

	doc = frappe.get_doc("Salary Slip", slip)
	return {
		"employee_name": doc.employee_name,
		"start_date": doc.start_date,
		"end_date": doc.end_date,
		"payment_days": doc.payment_days,
		"currency": doc.currency,
		"gross_pay": doc.gross_pay,
		"total_deduction": doc.total_deduction,
		"net_pay": doc.net_pay,
		"earnings": [{"label": row.salary_component, "amount": row.amount} for row in doc.earnings],
		"deductions": [{"label": row.salary_component, "amount": row.amount} for row in doc.deductions],
	}
