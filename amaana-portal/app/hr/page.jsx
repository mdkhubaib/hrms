import HRWorkspace from "./workspace"

export const dynamic = "force-dynamic"

export default function Page({ searchParams }) {
	return <HRWorkspace searchParams={searchParams} />
}
