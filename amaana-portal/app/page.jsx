import { Boxes, Truck } from "lucide-react"
import { redirect } from "next/navigation"
import { currentUser, portalHome, ownerSession } from "../lib/frappe"

export const dynamic = "force-dynamic"

const errors = {
	credentials: "Check your email and password and try again.",
	role: "This portal requires an Amaana Owner or HR account.",
	service: "The local Frappe service could not complete sign-in. Try again shortly.",
}

export default async function Login({ searchParams }) {
	const { error } = await searchParams
	const loginError = typeof error === "string" && Object.hasOwn(errors, error) ? errors[error] : null
	let home = null
	let backendUnavailable = false
	try {
		home = portalHome(await currentUser(await ownerSession()))
	} catch {
		backendUnavailable = true
	}
	if (home) redirect(home)
	return (
		<main className="login-shell">
			<section className="login-brand">
				<div className="brand"><span className="brand-icon"><Boxes size={24} /></span><span>Amaana<span className="brand-sub">Logistics</span></span></div>
				<div className="login-message">
					<div className="login-emblem"><Truck size={46} strokeWidth={1.35} /></div>
					<h1>Amaana HR portal</h1>
					<p>Manage attendance, leave, and payroll across your branches.</p>
				</div>
			</section>
			<section className="login-content">
				<form className="login-form" method="post" action="/session/login">
					<h2>Sign in</h2>
					<p>Use your Amaana Owner or HR account.</p>
					{(loginError || backendUnavailable) && (
						<p className="alert" role="alert">{loginError ?? errors.service}</p>
					)}
					<label>Email<input type="email" name="email" autoComplete="username" placeholder="you@company.com" required /></label>
					<label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
					<button className="primary" type="submit">Sign in</button>
				</form>
			</section>
		</main>
	)
}
