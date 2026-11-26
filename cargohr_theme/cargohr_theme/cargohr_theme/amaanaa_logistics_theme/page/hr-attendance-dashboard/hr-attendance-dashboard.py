import frappe
from frappe.utils import today, add_days, getdate

@frappe.whitelist()
def get_attendance_overview(from_date=None, to_date=None, branch=None, department=None, employment_type=None):
    """
    Whitelisted API for Amaanaa Logistics Attendance Dashboard.
    READ ONLY, respects permissions and branch manager scopes.
    """
    if not from_date:
        from_date = today()
    if not to_date:
        to_date = today()

    # Base filters for active employees
    emp_filters = {"status": "Active"}
    if branch:
        emp_filters["branch"] = branch
    if department:
        emp_filters["department"] = department
    if employment_type:
        emp_filters["employment_type"] = employment_type

    # Get employees respecting permissions
    employees = frappe.get_list(
        "Employee",
        fields=["name", "employee_name", "designation", "branch", "department", "image", "user_id", "employment_type"],
        filters=emp_filters,
        order_by="employee_name asc",
        limit_page_length=500
    )

    emp_ids = [e.name for e in employees]
    emp_map = {e.name: e for e in employees}

    total_employees = len(employees)
    if total_employees == 0:
        return {
            "summary": {
                "total": 0, "present": 0, "absent": 0, "on_leave": 0,
                "late": 0, "not_checked_in": 0
            },
            "timeline": [],
            "branch_summary": {},
            "weekly_trend": []
        }

    # Fetch Attendance for today (or selected date)
    attendance_records = frappe.get_all(
        "Attendance",
        fields=["employee", "status", "in_time", "out_time", "late_entry", "early_exit"],
        filters={"attendance_date": to_date, "employee": ["in", emp_ids], "docstatus": 1}
    )
    att_by_emp = {a.employee: a for a in attendance_records}

    # Fetch latest Checkins for today
    checkins = frappe.get_all(
        "Employee Checkin",
        fields=["employee", "time", "log_type", "latitude", "longitude", "geolocation"],
        filters={"time": [">=", f"{to_date} 00:00:00"], "employee": ["in", emp_ids]},
        order_by="time desc"
    )
    latest_checkin = {}
    for c in checkins:
        if c.employee not in latest_checkin:
            latest_checkin[c.employee] = c

    # Calculate status counts
    present_cnt = 0
    absent_cnt = 0
    leave_cnt = 0
    late_cnt = 0
    not_checked_in_cnt = 0

    timeline = []
    branch_summary = {}

    for e in employees:
        emp_id = e.name
        branch_name = e.branch or "Head Office"
        if branch_name not in branch_summary:
            branch_summary[branch_name] = {"total": 0, "present": 0, "absent": 0, "late": 0}
        branch_summary[branch_name]["total"] += 1

        att = att_by_emp.get(emp_id)
        chk = latest_checkin.get(emp_id)

        status = "Not Checked In"
        in_time = None
        out_time = None
        is_late = False

        if att:
            status = att.status
            in_time = str(att.in_time).split(" ")[-1][:5] if att.in_time else None
            out_time = str(att.out_time).split(" ")[-1][:5] if att.out_time else None
            is_late = bool(att.late_entry)
        elif chk:
            status = "Present"
            in_time = str(chk.time).split(" ")[-1][:5]
        
        # Categorize
        if status in ["Present", "Work From Home"]:
            present_cnt += 1
            branch_summary[branch_name]["present"] += 1
            if is_late:
                late_cnt += 1
                branch_summary[branch_name]["late"] += 1
        elif status in ["On Leave", "Half Day"]:
            leave_cnt += 1
        elif status == "Absent":
            absent_cnt += 1
            branch_summary[branch_name]["absent"] += 1
        else:
            not_checked_in_cnt += 1

        lat = chk.latitude if chk else None
        lng = chk.longitude if chk else None

        timeline.append({
            "employee_id": emp_id,
            "name": e.employee_name,
            "designation": e.designation or "Logistics Associate",
            "branch": branch_name,
            "department": e.department or "Operations",
            "image": e.image,
            "status": status,
            "in_time": in_time or "--:--",
            "out_time": out_time or "--:--",
            "is_late": is_late,
            "latitude": lat,
            "longitude": lng,
            "last_active": str(chk.time).split(" ")[-1][:5] if chk else None
        })

    # Weekly chart data (last 7 days)
    weekly_trend = []
    base_date = getdate(to_date)
    for i in range(6, -1, -1):
        day = add_days(base_date, -i)
        day_str = str(day)
        p_count = frappe.db.count("Attendance", {"attendance_date": day_str, "status": "Present", "docstatus": 1})
        a_count = frappe.db.count("Attendance", {"attendance_date": day_str, "status": "Absent", "docstatus": 1})
        weekly_trend.append({
            "date": day_str,
            "day": day.strftime("%a"),
            "present": p_count,
            "absent": a_count
        })

    return {
        "summary": {
            "total": total_employees,
            "present": present_cnt,
            "absent": absent_cnt,
            "on_leave": leave_cnt,
            "late": late_cnt,
            "not_checked_in": not_checked_in_cnt
        },
        "timeline": timeline,
        "branch_summary": branch_summary,
        "weekly_trend": weekly_trend
    }
