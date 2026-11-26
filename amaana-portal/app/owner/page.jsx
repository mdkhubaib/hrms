import OwnerWorkspace from "./workspace"

export const dynamic = "force-dynamic"

export default function OwnerHome({ searchParams }) {
	return <OwnerWorkspace searchParams={searchParams} />
}
