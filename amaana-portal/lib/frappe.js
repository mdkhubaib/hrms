import "server-only"
import { cookies } from "next/headers"

export const SESSION_COOKIE = "amaana_owner_session"
const upstream = process.env.FRAPPE_URL || "http://hrms.localhost:8100"
const ownerApi = "hrms.hr.page.amaana_owner.amaana_owner"

export class FrappeError extends Error {
	constructor(status) {
		super(`Frappe returned HTTP ${status}`)
		this.status = status
	}
}

async function request(path, { session, body, csrf } = {}) {
	const headers = { Accept: "application/json" }
	if (csrf) headers["X-Frappe-CSRF-Token"] = csrf
	if (session) headers.Cookie = `sid=${session}`
	if (body) headers["Content-Type"] = "application/json"

	const response = await fetch(new URL(path, upstream), {
		method: body ? "POST" : "GET",
		cache: "no-store",
		redirect: "manual",
		headers,
		body: body ? JSON.stringify(body) : undefined,
	})
	if (!response.ok) throw new FrappeError(response.status)
	return response
}

async function call(method, session, args = {}) {
	const query = new URLSearchParams(Object.entries(args).filter(([, value]) => value))
	const response = await request(`/api/method/${method}?${query}`, { session })
	return (await response.json()).message
}

export async function signIn(email, password) {
	const response = await request("/api/method/login", { body: { usr: email, pwd: password } })
	const cookie = response.headers.getSetCookie().find((entry) => entry.startsWith("sid="))
	const session = cookie?.match(/^sid=([a-zA-Z0-9_-]+)(?:;|$)/)?.[1]
	if (!session || session === "Guest") throw new FrappeError(401)
	return session
}

export async function signOut(session) {
	if (session) await request("/api/method/logout", { session })
}

export async function currentOwner(session) {
	const user = await currentUser(session)
	return user?.roles?.includes("Amaana Owner") ? user : null
}

export async function ownerSession() {
	return (await cookies()).get(SESSION_COOKIE)?.value
}

export function getOverview(session, args) {
	return call(`${ownerApi}.get_overview`, session, args)
}

export function getLocation(session, company, employee) {
	return call(`${ownerApi}.get_employee_location`, session, { company, employee })
}

export function getPayrollSummary(session, args) {
	return call(`${ownerApi}.get_payroll_summary`, session, args)
}

export function getPayslipBreakdown(session, args) {
	return call(`${ownerApi}.get_payslip_breakdown`, session, args)
}

export function portalHome(user) {
	if (user?.roles?.includes("Amaana Owner")) return "/owner"
	if (user?.roles?.some((role) => ["HR User", "HR Manager"].includes(role))) return "/hr"
	return null
}

export async function currentUser(session) {
	if (!session) return null
	try {
		return await call("hrms.api.get_current_user_info", session)
	} catch (error) {
		if ([401, 403].includes(error.status)) return null
		throw error
	}
}

export function hrOverview(session, company) {
	return call("hrms.api.amaana_hr.get_overview", session, { company })
}

export async function approveLeave(session, name) {
	const token = await call("hrms.api.amaana_hr.csrf_token", session)
	await request("/api/method/hrms.api.amaana_hr.approve_leave", { session, body: { name }, csrf: token })
}

export function deskUrl(path) {
	return new URL("/desk/" + path, process.env.FRAPPE_DESK_URL || upstream).href
}

export function employeeFormOptions(session) {
	return call("hrms.api.amaana_hr.employee_form_options", session)
}

export async function createEmployee(session, body) {
	const csrf = await call("hrms.api.amaana_hr.csrf_token", session)
	const response = await request("/api/method/hrms.api.amaana_hr.create_employee", { session, body, csrf })
	return (await response.json()).message
}
