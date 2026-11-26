"""Create submitted fictional payslips in the isolated staging company only."""

import frappe
from frappe.utils import add_months, get_first_day, get_last_day, getdate

from hrms.hr.page.amaana_owner.amaana_owner import PAYROLL_VIEWER_ROLE, setup_role
from hrms.payroll.amaana_pilot import prepare_drafts
from hrms.payroll.doctype.salary_structure.salary_structure import make_salary_slip

from seed import COMPANY, EMAIL, TEAMS


def seed_payroll():
	if not frappe.db.exists("Company", COMPANY) or not frappe.db.exists("User", EMAIL):
		raise RuntimeError("Run the fictional owner demo seed in the staging site first.")

	setup_role()
	user = frappe.get_doc("User", EMAIL)
	if PAYROLL_VIEWER_ROLE not in {row.role for row in user.roles}:
		user.add_roles(PAYROLL_VIEWER_ROLE)

	previous_month = add_months(getdate(), -1)
	start, end = get_first_day(previous_month), get_last_day(previous_month)
	date_from = get_first_day(start)
	frappe.conf.amaana_payroll_pilot = True
	sources = prepare_drafts(COMPANY)

	calendar = f"Amaana Demo Calendar {start.year}"
	if not frappe.db.exists("Holiday List", calendar):
		frappe.get_doc({
			"doctype": "Holiday List", "holiday_list_name": calendar, "from_date": f"{start.year}-01-01",
			"to_date": f"{start.year}-12-31",
		}).insert()
		frappe.get_doc({
			"doctype": "Holiday List Assignment", "applicable_for": "Company", "assigned_to": COMPANY,
			"holiday_list": calendar, "from_date": f"{start.year}-01-01",
		}).insert().submit()

	structures = []
	for group, source in zip(("5WAY and HYD", "EXEL"), sources, strict=True):
		name = f"Amaana Fictional Payroll {group}"
		if not frappe.db.exists("Salary Structure", name):
			structure = frappe.copy_doc(frappe.get_doc("Salary Structure", source))
			structure.name = name
			structure.is_active = "Yes"
			structure.insert().submit()
		structures.append(name)

	# Suppress payslip delivery while seeding staging. No Payroll Entry or bank transaction is created.
	frappe.flags.via_payroll_entry = True
	for branch_index, (branch, names, _, _) in enumerate(TEAMS):
		for index, first_name in enumerate(names):
			employee = frappe.db.get_value("Employee", {
				"company": COMPANY, "branch": branch, "first_name": first_name, "user_id": ["is", "not set"],
			}, ["name", "date_of_joining"], as_dict=True)
			if not employee or employee.date_of_joining > start:
				raise RuntimeError(f"Missing or out-of-period fictional employee: {first_name}")
			if frappe.db.exists("Salary Slip", {"employee": employee.name, "start_date": start, "docstatus": ["<", 2]}):
				continue

			structure = structures[int(branch_index == 2)]
			if not frappe.db.exists("Salary Structure Assignment", {"employee": employee.name, "from_date": date_from, "docstatus": 1}):
				frappe.get_doc({
					"doctype": "Salary Structure Assignment", "employee": employee.name, "company": COMPANY,
					"salary_structure": structure, "currency": "INR", "from_date": date_from,
					"base": 16900 + 2300 * branch_index + 1800 * index,
				}).insert().submit()

			slip = make_salary_slip(structure, employee=employee.name, posting_date=end)
			slip.insert().submit()


if __name__ == "__main__":
	frappe.init(site="hrms.localhost", sites_path=".")
	frappe.connect()
	try:
		frappe.set_user("Administrator")
		seed_payroll()
		frappe.db.commit()
		print("Fictional payroll and read-only owner access seeded.")
	finally:
		frappe.destroy()
