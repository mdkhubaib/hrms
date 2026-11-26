import Link from "next/link"
import { Activity, Boxes, CalendarDays, House, LogOut, UsersRound, Wallet } from "lucide-react"
import { redirect } from "next/navigation"
import { currentUser, deskUrl, employeeFormOptions, hrOverview, ownerSession } from "../../lib/frappe"
import AddEmployeeForm from "./add-employee-form"
import { EmployeeTable } from "../owner/tables"

const menu = [
	["home", "HR Home", House],
	["employees", "Employees", UsersRound],
	["attendance", "Attendance", Activity],
	["leave", "Leave", CalendarDays],
	["payroll", "Payroll", Wallet],
]
const description = {
	home: "Review the work that needs your attention.",
	employees: "Find an employee and open their record in the operations system.",
	attendance: "Review today’s attendance and pending corrections.",
	leave: "Review employee leave and approve requests assigned to you.",
	payroll: "Generate and review draft salary slips in the operations system.",
}

const dayLabel = (value) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" })
	.format(new Date(value + "T00:00:00Z"))

function PayrollGuide({ company }) {
	return <section className="panel">
		<h2>Monthly payroll walkthrough</h2>
		<p className="empty">Operations portal opens in a new tab. Use the same HR account if it asks you to sign in.</p>
		<ol className="walkthrough">
			<li>Approve the sample unpaid leave from <Link href={`/hr/leave?${new URLSearchParams({ company })}`}>Leave</Link>.</li>
			<li>In the system, create a Salary Slip, select <strong>{company}</strong> and the employee, then set the start and end dates to the month containing the leave. Keep it in draft for the demo.</li>
			<li>Check payment days and leave without pay. Review earnings, deductions, and final net pay before previewing the payslip.</li>
		</ol>
		<div className="hr-actions">
			<a className="primary" href={deskUrl("salary-slip")} target="_blank" rel="noopener noreferrer">Open Salary Slips</a>
			<a className="secondary" href={deskUrl("payroll-entry")} target="_blank" rel="noopener noreferrer">Open Payroll Entry</a>
		</div>
	</section>
}

function LeaveTable({ rows, company, email }) {
	if (!rows.length) return <p className="empty">No leave requests recorded.</p>
	return <div className="table-scroll"><table className="data-table">
		<thead><tr><th>Employee</th><th>Leave type</th><th>Dates</th><th>Status</th><th>Action</th></tr></thead>
		<tbody>{rows.map((row) => <tr key={row.name}>
			<th scope="row">{row.employee_name}</th><td>{row.leave_type}</td>
			<td>{dayLabel(row.from_date)} – {dayLabel(row.to_date)}</td>
			<td><span className={`status ${row.status === "Open" ? "amber" : "neutral"}`}>{row.status}</span></td>
			<td>{row.docstatus === 0 && row.status === "Open" && row.leave_approver === email
				? <form method="post" action="/session/approve-leave">
					<input type="hidden" name="company" value={company} />
					<input type="hidden" name="name" value={row.name} />
					<button className="secondary" type="submit">Approve</button>
				</form>
				: <a href={deskUrl(`leave-application/${encodeURIComponent(row.name)}`)}>Open record</a>}</td>
		</tr>)}</tbody>
	</table></div>
}

export default async function HRWorkspace({ section = "home", searchParams }) {
	const filters = await searchParams
	const session = await ownerSession()
	const user = await currentUser(session)
	if (!user?.roles?.some((role) => ["HR User", "HR Manager"].includes(role))) redirect("/")
	let data
	try {
		data = await hrOverview(session, typeof filters.company === "string" ? filters.company : undefined)
	} catch (error) {
		if (error.status !== 403) throw error
		return <main className="notice"><h1>HR Home</h1><p>Your account needs access to this company.</p><Link href="/hr">Return to HR Home</Link></main>
	}
	const employeeOptions = section === "employees" ? await employeeFormOptions(session) : null
	const attendance = new Map(data.attendance.map((row) => [row.employee, row.status]))
	const employees = data.employees.map((row) => ({
		id: row.name, label: row.employee_name, branch: row.branch, designation: row.designation,
		status: row.status, attendance_status: attendance.get(row.name),
	}))
	const active = employees.filter((row) => row.status === "Active")
	const pendingLeave = data.leave.filter((row) => row.docstatus === 0 && row.status === "Open")
	const companyQuery = new URLSearchParams({ company: data.company })
	const pageTitle = menu.find(([key]) => section === key)[1]
	const search = typeof filters.q === "string" ? filters.q.trim().toLowerCase() : ""
	const directory = employees.filter((row) => [row.label, row.branch, row.designation].some((value) => value?.toLowerCase().includes(search)))

	return <div className="portal">
		<aside className="sidebar">
			<Link className="brand" href="/hr"><span className="brand-icon"><Boxes size={24} /></span><span>Amaana<span className="brand-sub">Logistics</span></span></Link>
			<nav aria-label="HR navigation">{menu.map(([key, label, Icon]) =>
				<Link key={key} href={key === "home" ? "/hr" : `/hr/${key}?${companyQuery}`} className={section === key ? "nav-current" : undefined} aria-current={section === key ? "page" : undefined}><Icon size={18} /> {label}</Link>,
			)}</nav>
			<div className="account">
				<div><strong>{user.first_name || "HR"}</strong><span>HR account</span></div>
				<form method="post" action="/session/logout"><button className="signout" type="submit" aria-label="Sign out"><LogOut size={18} /></button></form>
			</div>
		</aside>
		<main className="workspace">
			<header className="topbar"><span>{pageTitle}</span><span><CalendarDays size={17} /> {dayLabel(data.today)}</span></header>
			<div className="content">
				<div className="page-heading"><div><h1>{pageTitle}</h1><p>{description[section]}</p></div>
					{data.company === "Amaana Payroll Sandbox" && <span className="demo-label">Fictional demo data</span>}
				</div>
				{(data.companies.length > 1 || section === "employees") && <form className="filters">
					{data.companies.length > 1 ? <label>Company<select name="company" defaultValue={data.company}>{data.companies.map((company) => <option key={company}>{company}</option>)}</select></label> : <input type="hidden" name="company" value={data.company} />}
					{section === "employees" && <label>Search employees<input type="search" name="q" defaultValue={search} placeholder="Name, branch or designation" /></label>}
					<button className="primary" type="submit">Apply filters</button>
				</form>}
				{section === "home" && <div className="metrics">{[
					["employees", "Active employees", active.length, UsersRound, "blue"],
					["attendance", "Unmarked today", active.filter((row) => !row.attendance_status).length, Activity, "teal"],
					["attendance", "Overdue checkouts", data.overdue_checkouts.length, Activity, "amber"],
					["leave", "Pending leave", pendingLeave.length, CalendarDays, "violet"],
				].map(([target, label, count, Icon, color]) => <Link className="metric-link" key={label} href={`/hr/${target}?${companyQuery}`}>
					<div className="metric"><span className={`metric-icon ${color}`}><Icon size={20} /></span><span>{label}</span><strong>{count}</strong></div>
				</Link>)}</div>}
				{section === "employees" && <section className="panel">
					<header className="panel-heading"><h2>Employee directory</h2><a href={deskUrl("employee")}>Manage employee master records</a></header>
					{employeeOptions?.can_create && <AddEmployeeForm key={data.company} company={data.company} options={employeeOptions} />}
					{directory.length ? <EmployeeTable employees={directory} includeStatus /> : <p className="empty">No employees match this search.</p>}
				</section>}
				{section === "attendance" && <div className="panel-grid">
					<section className="panel"><header className="panel-heading"><h2>Today’s attendance</h2><a href={deskUrl("attendance")}>Open attendance records</a></header>
						{active.length ? <EmployeeTable employees={active} /> : <p className="empty">No active employees.</p>}
					</section>
					<section className="panel"><h2>Overdue checkouts</h2>
						{data.overdue_checkouts.length ? <ul className="walkthrough">{data.overdue_checkouts.map((row) => <li key={row.employee}>{row.employee_name}</li>)}</ul> : <p className="empty">No overdue checkouts.</p>}
						<h2 className="hr-subheading">Attendance corrections</h2>
						{data.corrections.length ? <ul className="walkthrough">{data.corrections.map((row) => <li key={row.name}><a href={deskUrl(`attendance-request/${encodeURIComponent(row.name)}`)}>{row.employee_name}</a> · {dayLabel(row.from_date)}</li>)}</ul> : <p className="empty">No draft corrections.</p>}
					</section>
				</div>}
				{section === "leave" && <section className="panel">
					<header className="panel-heading"><h2>Leave requests</h2><a href={deskUrl("leave-application")}>Open Leave Console</a></header>
					{filters.result === "approved" && <p className="empty" role="status">Leave request approved.</p>}
					{filters.result === "failed" && <p className="alert" role="alert">Approval could not be completed. Open the request for details.</p>}
					<LeaveTable rows={data.leave} company={data.company} email={user.name} />
				</section>}
				{section === "payroll" && <PayrollGuide company={data.company} />}
			</div>
		</main>
	</div>
}
