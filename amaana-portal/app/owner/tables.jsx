import Link from "next/link"

const inOffice = new Set(["Present", "Work From Home"])

export function dailyAttendance(employee) {
	return employee.attendance_status ?? (employee.status === "Active" ? "Unmarked" : "—")
}

export function EmployeeTable({ employees, includeStatus = false }) {
	return <div className="table-scroll"><table className="data-table">
		<thead><tr><th scope="col">Employee</th><th scope="col">Branch</th><th scope="col">{includeStatus ? "Employee status" : "Today’s attendance"}</th></tr></thead>
		<tbody>{employees.map((employee) => <tr key={employee.id}>
			<th scope="row">{employee.label}<span className="cell-note">{employee.designation || employee.id}</span></th>
			<td>{employee.branch || "Unassigned"}</td>
			<td><span className={`status ${includeStatus ? (employee.status === "Active" ? "teal" : "neutral") : employee.attendance_status === "Absent" ? "amber" : inOffice.has(employee.attendance_status) ? "teal" : "neutral"}`}>{includeStatus ? employee.status : dailyAttendance(employee)}</span></td>
		</tr>)}</tbody>
	</table></div>
}

export function PayrollTable({ rows, query, month }) {
	if (!rows.length) return <p className="empty">No submitted payslips for the selected month and branch.</p>
	return <div className="table-scroll"><table className="data-table">
		<thead><tr><th scope="col">Employee</th><th scope="col">Branch</th><th scope="col">Gross pay</th><th scope="col">Deductions</th><th scope="col">Net pay</th><th scope="col">Payslip</th></tr></thead>
		<tbody>{rows.map((row) => {
			const format = new Intl.NumberFormat("en-IN", { style: "currency", currency: row.currency })
			return <tr key={row.name}><th scope="row">{row.employee_name}</th><td>{row.branch || "Unassigned"}</td><td>{format.format(row.gross_pay)}</td><td>{format.format(row.total_deduction)}</td><td>{format.format(row.net_pay)}</td><td><Link href={`/owner/payroll?${new URLSearchParams({ ...Object.fromEntries(query), month, slip: row.name })}#payslip`} aria-label={`View payslip for ${row.employee_name}`}>View breakdown</Link></td></tr>
		})}</tbody>
	</table></div>
}

export function payrollMonth(month) {
	return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })
		.format(new Date(month + "-01T00:00:00Z"))
}

export function PayrollTotals({ rows }) {
	if (!rows.length) return <p className="empty">No submitted payroll for this selection.</p>
	const totals = new Map()
	for (const row of rows) totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.net_pay)
	return <div className="payroll-totals">
		<div><span>Employees on payroll</span><strong>{new Set(rows.map((row) => row.employee)).size}</strong></div>
		{[...totals].map(([currency, total]) => <div key={currency}><span>Total net pay · {currency}</span><strong>{new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(total)}</strong></div>)}
	</div>
}

export function PayslipBreakdown({ slip }) {
	const amount = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: slip.currency }).format(value)
	return <section id="payslip" className="payslip">
		<h3>{slip.employee_name} · Payslip breakdown</h3>
		<p className="cell-note">{payrollMonth(slip.start_date.slice(0, 7))} · {slip.payment_days} payable days</p>
		<div className="payslip-items">
			{[["Earnings", slip.earnings], ["Deductions", slip.deductions]].map(([label, rows]) => <div key={label}>
				<h4>{label}</h4>
				{rows.length ? <dl>{rows.map((row, index) => <div key={index}><dt>{row.label}</dt><dd>{amount(row.amount)}</dd></div>)}</dl> : <p className="cell-note">None recorded.</p>}
			</div>)}
		</div>
		<div className="payroll-totals">
			<div><span>Gross pay</span><strong>{amount(slip.gross_pay)}</strong></div>
			<div><span>Deductions</span><strong>{amount(slip.total_deduction)}</strong></div>
			<div><span>Net pay</span><strong>{amount(slip.net_pay)}</strong></div>
		</div>
	</section>
}
