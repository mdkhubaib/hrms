import Link from "next/link"
import { Activity, Boxes, Building2, CalendarDays, Clock3, Wallet, House, LogOut, MapPin, UsersRound } from "lucide-react"
import { redirect } from "next/navigation"
import { currentOwner, getLocation, getOverview, getPayrollSummary, getPayslipBreakdown, ownerSession } from "../../lib/frappe"

import { dailyAttendance, EmployeeTable, PayrollTable, PayslipBreakdown, PayrollTotals, payrollMonth } from "./tables"

const decimal = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 })
const longDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "UTC" })
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })
const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
const date = (value) => new Date(value + "T00:00:00Z")

function Stat({ icon: Icon, label, value, accent }) {
	return <article className="metric"><span className={`metric-icon ${accent}`}><Icon size={20} /></span><span>{label}</span><strong>{decimal.format(value)}</strong></article>
}

function Trend({ records }) {
	const days = new Map()
	for (const record of records) {
		const entry = days.get(record.attendance_date) ?? { present: 0, other: 0 }
		if (record.status === "Present" || record.status === "Work From Home") entry.present += record.total
		else entry.other += record.total
		days.set(record.attendance_date, entry)
	}
	const values = [...days].slice(-10)
	const peak = Math.max(1, ...values.map(([, day]) => day.present + day.other))
	if (!values.length) return <p className="empty">No submitted attendance in this period.</p>
	return (
		<>
			<div className="legend"><span>Present / remote</span><span>Other attendance</span></div>
			<div className="chart" aria-label="Daily attendance chart">
				{values.map(([day, entry]) => (
					<div className="chart-day" key={day} aria-label={`${shortDate.format(date(day))}: ${entry.present} present, ${entry.other} other`}>
						<div className="chart-track">
							<span className="chart-other" style={{ height: `${entry.other / peak * 100}%` }} />
							<span className="chart-present" style={{ height: `${entry.present / peak * 100}%` }} />
						</div>
						<span>{shortDate.format(date(day))}</span>
					</div>
				))}
			</div>
		</>
	)
}

function Location({ event, employees, company, branch, month, selected, path, status }) {
	const person = employees.find(({ id }) => id === event?.employee)
	const hasCoordinates = Boolean(event?.latitude || event?.longitude)
	const timestamp = event && new Date(event.time.replace(" ", "T") + "Z")
	return (
		<section className="panel location" id="location">
			<header><span className="metric-icon teal"><MapPin size={20} /></span><h2>Last attendance location</h2></header>
			<form action={path + "#location"} className="location-filter">
				<input type="hidden" name="company" value={company} />
				<input type="hidden" name="branch" value={branch} />
				<input type="hidden" name="month" value={month} />
				{status && <input type="hidden" name="status" value={status} />}
				<label>Employee<select name="employee" defaultValue={selected}><option value="">Latest across selection</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.label}</option>)}</select></label>
				<button className="secondary" type="submit">View</button>
			</form>
			{event ? (
				<div className="location-result">
					<strong>{person?.label}</strong><span>{person?.branch}</span>
					<p>{event.log_type === "OUT" ? "Check-out" : "Check-in"} · {shortDate.format(timestamp)}, {clock.format(timestamp)} IST</p>
					{hasCoordinates ? <a target="_blank" rel="noopener noreferrer" href={`https://www.openstreetmap.org/?mlat=${event.latitude}&mlon=${event.longitude}#map=16/${event.latitude}/${event.longitude}`}>Open recorded location on map</a> : <p>No coordinates were recorded.</p>}
				</div>
			) : <p className="empty">No processed check-in or check-out has been recorded here.</p>}
		</section>
	)
}

export default async function OwnerWorkspace({ searchParams, view = "home" }) {
	const filters = Object.fromEntries(
		Object.entries(await searchParams).filter(([, value]) => typeof value === "string"),
	)
	const session = await ownerSession()
	const owner = await currentOwner(session)
	if (!owner) redirect("/")

	let overview
	try {
		const month = typeof filters.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(filters.month) ? `${filters.month}-01` : undefined
		overview = await getOverview(session, { company: filters.company, branch: filters.branch, month })
	} catch (error) {
		if (![401, 403].includes(error.status)) throw error
		return <main className="notice"><h1>Owner Home</h1><p>This account does not have access to the selected company.</p><Link href="/owner">Return to Owner Home</Link><form method="post" action="/session/logout"><button className="secondary">Sign out</button></form></main>
	}

	const branch = overview.branches.includes(filters.branch) ? filters.branch : ""
	const month = filters.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(filters.month) ? filters.month : overview.today.slice(0, 7)
	const path = view === "home" ? "/owner" : `/owner/${view}`
	const active = overview.employees.filter((employee) => employee.status === "Active")
	const search = (filters.q ?? "").trim().toLowerCase()
	const directory = overview.employees.filter(({ label, branch, designation }) =>
		[label, branch, designation].some((value) => value?.toLowerCase().includes(search)),
	)
	const absentees = active.filter((employee) => employee.attendance_status === "Absent")
	const present = active.filter((employee) => ["Present", "Work From Home"].includes(employee.attendance_status)).length
	const status = filters.status || ""
	const attendanceRows = status ? active.filter((employee) => dailyAttendance(employee) === status) : active
	const query = new URLSearchParams({ company: overview.company, branch })
	const absentLink = `/owner/attendance?${query}&status=Absent`
	const selected = overview.employees.some(({ id }) => id === filters.employee) ? filters.employee : ""
	const event = selected ? await getLocation(session, overview.company, selected) : overview.latest_location
	const payroll = ["home", "payroll"].includes(view) && overview.can_view_payroll
		? await getPayrollSummary(session, {
			company: overview.company,
			branch,
			month: view === "payroll" && filters.month === month ? `${month}-01` : undefined,
		})
		: null
	const payslip = view === "payroll" && payroll?.rows.some((row) => row.name === filters.slip)
		? await getPayslipBreakdown(session, { company: overview.company, branch, slip: filters.slip })
		: null
	const heading = {
		home: ["Operations overview", "Attendance and workforce across your branches."],
		attendance: ["Attendance", "Review what’s been marked for each employee today."],
		employees: ["Employees", "Browse employees across your branches."],
		payroll: ["Payroll", "Review submitted payslips for the selected month."],
	}[view]
	const navigation = [
		["home", "/owner", House, "Owner Home"],
		["attendance", "/owner/attendance", Activity, "Attendance"],
		["employees", "/owner/employees", UsersRound, "Employees"],
	]
	if (overview.can_view_payroll) navigation.push(["payroll", "/owner/payroll", Wallet, "Payroll"])

	return (
		<div className="portal">
			<aside className="sidebar">
				<Link className="brand" href="/owner"><span className="brand-icon"><Boxes size={24} /></span><span>Amaana<span className="brand-sub">Logistics</span></span></Link>
				<nav aria-label="Owner navigation">
					{navigation.map(([key, url, Icon, label]) => <Link key={key} href={key === "home" ? url : `${url}?${query}`} className={view === key ? "nav-current" : undefined} aria-current={view === key ? "page" : undefined}><Icon size={18} /> {label}</Link>)}
				</nav>
				<div className="account">
					<div><strong>{owner.first_name || "Owner"}</strong><span>Owner account</span></div>
					<form method="post" action="/session/logout"><button className="signout" type="submit" title="Sign out" aria-label="Sign out"><LogOut size={18} /></button></form>
				</div>
			</aside>
			<main className="workspace">
				<header className="topbar"><span>{view === "home" ? "Owner Home" : heading[0]}</span><span><CalendarDays size={17} /> {longDate.format(date(overview.today))}</span></header>
				<div className="content">
					<div className="page-heading"><div><h1>{heading[0]}</h1><p>{heading[1]}</p></div>
						{overview.company === "Amaana Payroll Sandbox" && <span className="demo-label">Fictional demo data</span>}
					</div>
					<form className="filters" action={path}>
						{overview.companies.length > 1 ? <label>Company<select name="company" defaultValue={overview.company}>{overview.companies.map((company) => <option key={company}>{company}</option>)}</select></label> : <input name="company" type="hidden" value={overview.company} />}
						<label>Branch<select name="branch" defaultValue={branch}><option value="">All branches</option>{overview.branches.map((name) => <option key={name}>{name}</option>)}</select></label>
						{["home", "payroll"].includes(view) && <label>{view === "payroll" ? "Payroll month" : "Attendance month"}<input type="month" name="month" defaultValue={view === "payroll" ? payroll?.month ?? month : month} /></label>}
						{view === "employees" && <label>Search employees<input type="search" name="q" defaultValue={filters.q} placeholder="Name, branch or designation" /></label>}
						{view === "attendance" && <label>Attendance status<select name="status" defaultValue={status}><option value="">All statuses</option>{["Present", "Work From Home", "Absent", "Half Day", "On Leave", "Unmarked"].map((entry) => <option key={entry}>{entry}</option>)}</select></label>}
						<button className="primary" type="submit">Apply filters</button>
					</form>
					{view === "home" && <>
						<div className="metrics">
							<Stat icon={UsersRound} label="Active employees" value={overview.headcount} accent="blue" />
							<Stat icon={Activity} label="Present / remote today" value={present} accent="teal" />
							<Link href={absentLink} className="metric-link"><Stat icon={Clock3} label="Absent today · View list" value={absentees.length} accent="amber" /></Link>
							<Stat icon={Building2} label="Branches in company" value={overview.branches.length} accent="violet" />
						</div>
						{payroll && <section className="panel absent-panel">
							<header className="panel-heading"><div><h2>Latest submitted payroll</h2>
								{payroll.month && <p>{payrollMonth(payroll.month)}</p>}</div>
								<Link href={`/owner/payroll?${query}`}>View payroll</Link>
							</header>
							<PayrollTotals rows={payroll.rows} />
						</section>}
						<section className="panel absent-panel">
							<header className="panel-heading"><h2>Absent today</h2><Link href={absentLink}>View absence list</Link></header>
							{absentees.length ? <EmployeeTable employees={absentees} /> : <p className="empty">No employees are marked absent today for this selection.</p>}
						</section>
						<div className="panel-grid">
							<section className="panel"><header><h2>Attendance trend</h2><p>Up to 10 most recent recorded days in the selected month.</p></header><Trend records={overview.attendance} /></section>
							<Location event={event} employees={overview.employees} company={overview.company} branch={branch} month={month} selected={selected} path={path} status={status} />
						</div>
					</>}
					{view === "attendance" && <div className="panel-grid">
						<section className="panel">
							<header><h2>{status === "Absent" ? "Absent today" : "Today’s attendance"}</h2><p>Unmarked means no submitted attendance has been recorded for that employee today.</p></header>
							{attendanceRows.length ? <EmployeeTable employees={attendanceRows} /> : <p className="empty">No employees match these filters.</p>}
						</section>
						<Location event={event} employees={overview.employees} company={overview.company} branch={branch} month={month} selected={selected} path={path} status={status} />
					</div>}
					{view === "employees" && <section className="panel">
						<header><h2>Employee directory</h2><p>{directory.length} employees in this selection.</p></header>
						{directory.length ? <EmployeeTable employees={directory} includeStatus /> : <p className="empty">No employees in this selection.</p>}
					</section>}
					{view === "payroll" && <section className="panel">
						<header><h2>Employee payroll summary</h2></header>
						{payroll ? <>
							{payroll.month && <p className="cell-note">{payrollMonth(payroll.month)}</p>}
							<PayrollTotals rows={payroll.rows} />
							<PayrollTable rows={payroll.rows} query={query} month={payroll.month} />
							{payslip && <PayslipBreakdown slip={payslip} />}
						</> : <p className="empty">This account requires read-only owner payroll access.</p>}
					</section>}
				</div>
			</main>
		</div>
	)
}
