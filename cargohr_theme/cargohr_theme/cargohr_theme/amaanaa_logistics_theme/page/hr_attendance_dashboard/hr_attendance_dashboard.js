
frappe.pages["hr-attendance-dashboard"].on_page_load = function(wrapper) {
    console.log("Loading Attendance Live Dashboard...");
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: __("Attendance Live Dashboard"),
        single_column: true
    });

    wrapper.attendance_dashboard = new window.AttendanceDashboard(page);
};

window.AttendanceDashboard = class AttendanceDashboard {
    constructor(page) {
        this.page = page;
        this.selectedEmployee = null;
        this.init();
    }

    init() {
        this.setup_filters();
        this.render_layout();
        this.refresh_data();
        this.setup_auto_refresh();
    }

    setup_filters() {
        let me = this;
        this.branch_field = this.page.add_field({
            fieldname: "branch",
            label: __("Branch"),
            fieldtype: "Link",
            options: "Branch",
            change: () => me.refresh_data()
        });

        this.dept_field = this.page.add_field({
            fieldname: "department",
            label: __("Department"),
            fieldtype: "Link",
            options: "Department",
            change: () => me.refresh_data()
        });

        this.date_field = this.page.add_field({
            fieldname: "date",
            label: __("Date"),
            fieldtype: "Date",
            default: frappe.datetime.get_today(),
            change: () => me.refresh_data()
        });

        this.page.set_primary_action(__("Refresh"), () => me.refresh_data(), "refresh");
    }

    render_layout() {
        this.page.main.html(`
            <div class="amaanaa-dashboard" style="padding: 15px;">
                <!-- TOP STAT CARDS -->
                <div class="row g-3 mb-4" id="stat-cards-container">
                    <div class="col-md-2 col-6"><div class="stat-card stat-total"><div class="stat-title">Total Staff</div><div class="stat-value" id="val-total">0</div></div></div>
                    <div class="col-md-2 col-6"><div class="stat-card stat-present"><div class="stat-title">Present</div><div class="stat-value" id="val-present">0</div></div></div>
                    <div class="col-md-2 col-6"><div class="stat-card stat-absent"><div class="stat-title">Absent</div><div class="stat-value" id="val-absent">0</div></div></div>
                    <div class="col-md-2 col-6"><div class="stat-card stat-late"><div class="stat-title">Late Entry</div><div class="stat-value" id="val-late">0</div></div></div>
                    <div class="col-md-2 col-6"><div class="stat-card stat-leave"><div class="stat-title">On Leave</div><div class="stat-value" id="val-leave">0</div></div></div>
                    <div class="col-md-2 col-6"><div class="stat-card stat-pending"><div class="stat-title">Not Checked In</div><div class="stat-value" id="val-not-checked">0</div></div></div>
                </div>

                <!-- MAIN WORKSPACE: TIMELINE & DETAIL PANEL -->
                <div class="row g-4">
                    <div class="col-lg-8">
                        <div class="amaanaa-card p-3 mb-4">
                            <div class="d-flex justify-content-between align-items-center mb-3">
                                <h5 class="m-0 fw-bold">Employee Attendance Timeline</h5>
                                <input type="text" id="emp-search-input" class="form-control form-control-sm w-auto" placeholder="Search employee...">
                            </div>
                            <div id="timeline-list-container" class="timeline-list">
                                <div class="text-center text-muted p-4">Loading attendance records...</div>
                            </div>
                        </div>

                        <!-- BRANCH OVERVIEW -->
                        <div class="amaanaa-card p-3">
                            <h5 class="fw-bold mb-3">Branch-wise Breakdown</h5>
                            <div class="row g-3" id="branch-cards-container"></div>
                        </div>
                    </div>

                    <!-- RIGHT PANEL: DETAILS -->
                    <div class="col-lg-4">
                        <div class="amaanaa-card p-4" id="employee-detail-panel">
                            <h5 class="fw-bold mb-3">Employee Details</h5>
                            <div id="detail-panel-content" class="text-center text-muted py-5">
                                <svg width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"></path></svg>
                                <div class="mt-2">Select an employee from the timeline to inspect active live status & logistics details</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `);

        let me = this;
        $("#emp-search-input").on("input", function() {
            let q = $(this).val().toLowerCase();
            $(".timeline-row").each(function() {
                let name = $(this).data("name").toLowerCase();
                $(this).toggle(name.includes(q));
            });
        });
    }

    refresh_data() {
        let me = this;
        let branch = this.branch_field ? this.branch_field.get_value() : null;
        let department = this.dept_field ? this.dept_field.get_value() : null;
        let date = this.date_field ? this.date_field.get_value() : frappe.datetime.get_today();

        frappe.call({
            method: "cargohr_theme.amaanaa_logistics_theme.page.hr_attendance_dashboard.hr_attendance_dashboard.get_attendance_overview",
            args: {
                to_date: date,
                branch: branch,
                department: department
            },
            callback: function(r) {
                if (r.message) {
                    me.render_stats(r.message.summary);
                    me.render_timeline(r.message.timeline);
                    me.render_branches(r.message.branch_summary);
                }
            }
        });
    }

    render_stats(s) {
        $("#val-total").text(s.total);
        $("#val-present").text(s.present);
        $("#val-absent").text(s.absent);
        $("#val-late").text(s.late);
        $("#val-leave").text(s.on_leave);
        $("#val-not-checked").text(s.not_checked_in);
    }

    render_timeline(list) {
        let $c = $("#timeline-list-container");
        $c.empty();

        if (!list || list.length === 0) {
            $c.html("<div class="text-center text-muted p-4">No active employees found. Add employees in HR &gt; Employee.</div>");
            return;
        }

        let me = this;
        list.forEach(emp => {
            let badgeClass = "badge-pending";
            if (emp.status === "Present") badgeClass = "badge-present";
            if (emp.status === "Absent") badgeClass = "badge-absent";
            if (emp.status === "On Leave") badgeClass = "badge-leave";

            let initial = emp.name.charAt(0).toUpperCase();
            let avatar = emp.image ? `<img src="${emp.image}" class="emp-avatar">` : `<div class="emp-avatar-placeholder">${initial}</div>`;

            let row = $(`
                <div class="timeline-row d-flex align-items-center justify-content-between p-3 mb-2" data-name="${emp.name}" data-id="${emp.employee_id}">
                    <div class="d-flex align-items-center gap-3">
                        ${avatar}
                        <div>
                            <div class="fw-bold">${emp.name}</div>
                            <div class="text-muted small">${emp.designation} • ${emp.branch}</div>
                        </div>
                    </div>
                    <div class="d-flex align-items-center gap-4">
                        <div class="text-center">
                            <div class="small text-muted">In / Out</div>
                            <div class="fw-semibold small">${emp.in_time} - ${emp.out_time}</div>
                        </div>
                        <span class="status-badge ${badgeClass}">${emp.status}</span>
                    </div>
                </div>
            `);

            row.on("click", function() {
                $(".timeline-row").removeClass("active-row");
                $(this).addClass("active-row");
                me.render_detail_panel(emp);
            });

            $c.append(row);
        });
    }

    render_branches(branches) {
        let $b = $("#branch-cards-container");
        $b.empty();
        for (let branch in branches) {
            let item = branches[branch];
            $b.append(`
                <div class="col-md-4">
                    <div class="p-3 border rounded-3 bg-light">
                        <div class="fw-bold text-dark">${branch}</div>
                        <div class="d-flex justify-content-between mt-2 small">
                            <span class="text-success">Present: ${item.present}</span>
                            <span class="text-danger">Absent: ${item.absent}</span>
                            <span class="text-muted">Total: ${item.total}</span>
                        </div>
                    </div>
                </div>
            `);
        }
    }

    render_detail_panel(emp) {
        let initial = emp.name.charAt(0).toUpperCase();
        let avatar = emp.image ? `<img src="${emp.image}" class="emp-avatar-lg mb-2">` : `<div class="emp-avatar-placeholder-lg mb-2">${initial}</div>`;
        
        let locText = (emp.latitude && emp.longitude) 
            ? `<a href="https://maps.google.com/?q=${emp.latitude},${emp.longitude}" target="_blank" class="text-primary small">📍 ${emp.latitude.toFixed(4)}, ${emp.longitude.toFixed(4)} (Open Map)</a>`
            : `<span class="text-muted small">No GPS coordinates recorded</span>`;

        $("#employee-detail-panel").html(`
            <h5 class="fw-bold mb-3">Employee Details</h5>
            <div class="text-center">
                ${avatar}
                <h6 class="fw-bold m-0">${emp.name}</h6>
                <div class="text-muted small mb-3">${emp.designation}</div>
                <div class="badge bg-light text-dark px-3 py-2 border mb-4">${emp.branch} • ${emp.department}</div>
            </div>

            <div class="list-group list-group-flush mb-4">
                <div class="list-group-item d-flex justify-content-between px-0">
                    <span class="text-muted">Current Status:</span>
                    <span class="fw-bold">${emp.status}</span>
                </div>
                <div class="list-group-item d-flex justify-content-between px-0">
                    <span class="text-muted">Check In:</span>
                    <span>${emp.in_time}</span>
                </div>
                <div class="list-group-item d-flex justify-content-between px-0">
                    <span class="text-muted">Check Out:</span>
                    <span>${emp.out_time}</span>
                </div>
                <div class="list-group-item d-flex justify-content-between px-0">
                    <span class="text-muted">Last Location:</span>
                    <span>${locText}</span>
                </div>
            </div>

            <a href="/desk/employee/${emp.employee_id}" class="btn btn-primary w-100">View Full Profile</a>
        `);
    }

    setup_auto_refresh() {
        let me = this;
        this.timer = setInterval(() => {
            if ($("#timeline-list-container").length > 0) {
                me.refresh_data();
            } else {
                clearInterval(me.timer);
            }
        }, 60000);
    }
};
