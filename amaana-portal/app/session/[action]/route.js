import { NextResponse } from "next/server"
import { approveLeave, createEmployee, currentUser, portalHome, ownerSession, SESSION_COOKIE, signIn, signOut } from "../../../lib/frappe"

function redirectTo(path) {
	return new NextResponse(null, { status: 303, headers: { Location: path } })
}

export async function POST(request, { params }) {
	const scheme = process.env.PORTAL_HTTPS === "1" ? "https" : "http"
	if (request.headers.get("origin") !== `${scheme}://${request.headers.get("host")}`) {
		return new NextResponse("Forbidden", { status: 403 })
	}

	const { action } = await params
	if (action === "logout") {
		const response = redirectTo("/")
		response.cookies.delete(SESSION_COOKIE)
		try {
			await signOut(await ownerSession())
		} catch {
			// Clear the browser session even if Frappe is unreachable.
		}
		return response
	}
	if (action === "approve-leave") {
		const form = await request.formData()
		const params = new URLSearchParams({ company: String(form.get("company") ?? "") })
		try {
			await approveLeave(await ownerSession(), String(form.get("name") ?? ""))
			params.set("result", "approved")
		} catch {
			params.set("result", "failed")
		}
		return redirectTo("/hr/leave?" + params)
	}
	if (action === "create-employee") {
		const form = await request.formData()
		const fields = ["company", "first_name", "last_name", "gender", "date_of_birth", "date_of_joining", "branch", "employee_number"]
		const body = Object.fromEntries(fields.map((key) => [key, String(form.get(key) ?? "").trim()]))
		if (!body.first_name || !body.gender || !body.date_of_birth || !body.date_of_joining) {
			return NextResponse.json({ error: "Enter all required employee details." }, { status: 422 })
		}
		if (body.date_of_birth >= body.date_of_joining) {
			return NextResponse.json({ error: "The date of birth must be before the joining date." }, { status: 422 })
		}
		try {
			return NextResponse.json(await createEmployee(await ownerSession(), body), { status: 201 })
		} catch (error) {
			if ([401, 403].includes(error.status)) {
				return NextResponse.json({ error: "Your sign-in or permissions do not allow this employee to be added." }, { status: 403 })
			}
			if ([400, 409, 417, 422].includes(error.status)) {
				return NextResponse.json({ error: "Frappe rejected these details. Check the dates, employee number, and required fields." }, { status: 422 })
			}
			return NextResponse.json({ error: "Frappe could not confirm the save. Check the directory before trying again." }, { status: 502 })
		}
	}
	if (action !== "login") return new NextResponse(null, { status: 404 })

	const form = await request.formData()
	const email = String(form.get("email") ?? "").trim()
	const password = String(form.get("password") ?? "")
	try {
		const session = await signIn(email, password)
		const home = portalHome(await currentUser(session))
		if (!home) {
			await signOut(session)
			return redirectTo("/?error=role")
		}
		const response = redirectTo(home)
		response.cookies.set(SESSION_COOKIE, session, {
			httpOnly: true,
			sameSite: "lax",
			secure: process.env.PORTAL_HTTPS === "1",
			path: "/",
		})
		return response
	} catch (error) {
		return redirectTo([401, 403, 417].includes(error.status) ? "/?error=credentials" : "/?error=service")
	}
}
