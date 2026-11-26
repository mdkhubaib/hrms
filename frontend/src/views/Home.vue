<template>
	<BaseLayout>
		<template #body>
			<div class="mx-auto flex w-full max-w-xl flex-col gap-5 p-4">
				<CheckInPanel />
				<QuickLinks :items="quickLinks" :title="__('Quick Links')" />
			</div>
		</template>
	</BaseLayout>
</template>

<script setup>
import { inject, markRaw } from "vue"

import BaseLayout from "@/components/BaseLayout.vue"
import CheckInPanel from "@/components/CheckInPanel.vue"
import QuickLinks from "@/components/QuickLinks.vue"
import AttendanceIcon from "@/components/icons/AttendanceIcon.vue"
import SalaryIcon from "@/components/icons/SalaryIcon.vue"

const __ = inject("$translate")

const quickLinks = [
	{
		icon: markRaw(AttendanceIcon),
		title: __("View Attendance"),
		route: "AttendanceDashboard",
	},
	{
		icon: markRaw(SalaryIcon),
		title: __("View Payslips"),
		route: "SalarySlipsDashboard",
	},
]
</script>
