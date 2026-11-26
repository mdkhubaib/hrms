import { notFound } from "next/navigation"
import HRWorkspace from "../workspace"

export const dynamic = "force-dynamic"

export default async function Page({ params, searchParams }) {
	const { section } = await params
	if (!["employees", "attendance", "leave", "payroll"].includes(section)) notFound()
	return <HRWorkspace section={section} searchParams={searchParams} />
}
