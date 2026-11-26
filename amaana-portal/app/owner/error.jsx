"use client"

export default function OwnerError({ reset }) {
	return (
		<main className="notice">
			<h1>Owner Home</h1>
			<p>The dashboard could not load. Check that the local staging site is running and try again.</p>
			<button className="primary" onClick={reset}>Try again</button>
		</main>
	)
}
