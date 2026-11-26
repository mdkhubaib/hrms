"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

export default function AddEmployeeForm({ company, options }) {
	const router = useRouter()
	const [busy, setBusy] = useState(false)
	const [feedback, setFeedback] = useState(null)

	async function save(event) {
		event.preventDefault()
		if (busy) return
		const form = event.currentTarget
		setBusy(true)
		setFeedback(null)
		try {
			const response = await fetch("/session/create-employee", { method: "POST", body: new FormData(form) })
			const result = await response.json()
			if (!response.ok) {
				setFeedback({ error: result.error })
				return
			}
			form.reset()
			setFeedback({ employee: result })
			router.replace("/hr/employees?" + new URLSearchParams({ company }))
			router.refresh()
		} catch {
			setFeedback({ error: "The save could not be confirmed. Check the directory before trying again." })
		} finally {
			setBusy(false)
		}
	}

	return <details className="employee-create">
		<summary className="primary">Add Employee</summary>
		<form className="employee-fields" onSubmit={save}>
			<input type="hidden" name="company" value={company} />
			<p className="employee-wide">Company: <strong>{company}</strong></p>
			<label>First name<input name="first_name" required maxLength={140} autoComplete="off" /></label>
			<label>Last name (optional)<input name="last_name" maxLength={140} autoComplete="off" /></label>
			<label>Gender<select name="gender" required defaultValue=""><option value="">Select gender</option>{options.genders.map((gender) => <option key={gender}>{gender}</option>)}</select></label>
			<label>Date of birth<input type="date" name="date_of_birth" required /></label>
			<label>Joining date<input type="date" name="date_of_joining" required /></label>
			<label>Branch (optional)<select name="branch" defaultValue=""><option value="">Unassigned</option>{options.branches.map((branch) => <option key={branch}>{branch}</option>)}</select></label>
			{options.requires_employee_number && <label>Employee number<input name="employee_number" required maxLength={140} /></label>}
			{feedback?.error && <p className="alert employee-wide" role="alert">{feedback.error}</p>}
			{feedback?.employee && <p className="status teal employee-wide" role="status">Added {feedback.employee.name} ({feedback.employee.id}).</p>}
			<div className="employee-wide"><button className="primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save Employee"}</button></div>
		</form>
	</details>
}
