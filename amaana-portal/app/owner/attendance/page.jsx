import OwnerWorkspace from "../workspace"

export const dynamic = "force-dynamic"

export default function Page({ searchParams }) {
	return <OwnerWorkspace view="attendance" searchParams={searchParams} />
}
