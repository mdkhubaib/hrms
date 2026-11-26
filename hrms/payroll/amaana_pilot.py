"""Prepare draft structures for the Amaana Excel reconciliation in staging."""

from html import escape

import frappe

FIVEWAY_EARNED = (
	"(base if payment_days == total_working_days else "
	"min(base, floor(payment_days * floor(base / total_working_days + 0.5) + 0.5))) "
	"if total_working_days else 0"
)
EXEL_EARNED = "base * payment_days / total_working_days if total_working_days else 0"

FIVEWAY = {
	"earnings": [
		("Earned Wages Basis", "AMWB", FIVEWAY_EARNED),
		("Basic and DA", "AMBDA", "floor(AMWB * 0.7 + 0.5)"),
		("House Rent Allowance", "AMHRA", "AMWB - AMBDA"),
		("Conveyance", "AMCONV", ""),
	],
	"deductions": [
		("Employee PF", "AMEPF", "floor(min(AMBDA, 15000) * 0.12 + 0.5)"),
		("Employee ESI", "AMESI", "ceil((AMBDA + AMHRA) * 0.0075) if AMBDA + AMHRA <= 21000 else 0"),
		("Professional Tax", "AMPT", ""),
		("Advance Recovery", "AMADV", ""),
		("TDS Review", "AMTDS", ""),
		("Late Fine Review", "AMLF", ""),
	],
	"employer_contributions": [
		("Employer PF", "AMERPF", "AMEPF - floor(min(AMBDA, 15000) * 0.0833 + 0.5)"),
		("Employer EPS", "AMEPS", "floor(min(AMBDA, 15000) * 0.0833 + 0.5)"),
		("Employer EDLI", "AMEDLI", "floor(min(AMBDA, 15000) * 0.005 + 0.5)"),
	],
}
EXEL = {
	"earnings": [("Earned Salary", "AMEXG", EXEL_EARNED), ("Job Payable", "AMJOBP", "")],
	"deductions": [
		("Advance Recovery", "AMADV", ""),
		("TDS Review", "AMTDS", ""),
		("Reserve Review", "AMRES", ""),
		("Job Deduction", "AMJOBD", ""),
	],
}
COMPONENT_TYPES = {
	"earnings": "Earning",
	"deductions": "Deduction",
	"employer_contributions": "Employer Contribution",
}


def prepare_drafts(company: str):
	"""Create inactive, unsubmitted drafts. Intended for Bench execution in staging."""
	if not frappe.conf.get("amaana_payroll_pilot"):
		frappe.throw("Set amaana_payroll_pilot on an isolated staging site before preparing drafts.")

	currency = frappe.db.get_value("Company", company, "default_currency")
	if currency != "INR":
		frappe.throw("The Amaana payroll examples require an INR company.")

	letter_head = prepare_letter_head(company)
	names = []
	for group, tables in (("5WAY and HYD", FIVEWAY), ("EXEL", EXEL)):
		name = f"Amaana {group} Pilot - {company}"
		names.append(name)
		if frappe.db.exists("Salary Structure", name):
			continue

		structure = frappe.get_doc(
			{
				"doctype": "Salary Structure",
				"name": name,
				"company": company,
				"currency": currency,
				"letter_head": letter_head,
				"payroll_frequency": "Monthly",
				"is_active": "No",
			}
		)
		for table, rows in tables.items():
			for label, abbr, formula in rows:
				component = f"Amaana Pilot {label}"
				if not frappe.db.exists("Salary Component", component):
					frappe.get_doc(
						{
							"doctype": "Salary Component",
							"salary_component": component,
							"salary_component_abbr": abbr,
							"type": COMPONENT_TYPES[table],
							"statistical_component": int(abbr == "AMWB"),
							"depends_on_payment_days": 0,
							"remove_if_zero_valued": 1,
						}
					).insert()
				structure.append(
					table,
					{
						"salary_component": component,
						"amount_based_on_formula": int(bool(formula)),
						"formula": formula,
					},
				)
		structure.insert()

	return names


def prepare_letter_head(company):
	name = f"Amaana Payroll Pilot - {company}"
	if not frappe.db.exists("Letter Head", name):
		head = frappe.get_doc(
			{
				"doctype": "Letter Head",
				"letter_head_name": name,
				"source": "HTML",
				"content": (
					'<div style="border-bottom:2px solid #0f766e;padding:8px 0;color:#10273d">'
					f'<strong style="font-size:18px">{escape(company)}</strong>'
					'<div>Employee Payslip</div></div>'
				),
			}
		).insert()
		if head.is_default:
			head.db_set("is_default", 0)
			head.set_as_default()
	return name
