# Amaana HR staging and handover

## Rebuild preview

Start the isolated development project from the repository root. This uses separate Bench and database volumes and leaves the original Docker project on port 8000 available.

```sh
docker compose -p amaana-staging -f docker/docker-compose.amaana.yml up -d
docker compose -p amaana-staging -f docker/docker-compose.amaana.yml logs -f frappe
```

Open [the staging employee portal](http://hrms.localhost:8100/hrms). Initialize the empty site using Frappe's setup wizard. The Compose credentials are local development defaults. Use a separately provisioned HTTPS site and private database credentials for the client.

The container copies this checkout's HRMS source, builds the assets, and migrates the staging site on restart. The existing Docker project may still hold its Bench in the original container. Back up its site and restore into a verified staging environment before switching its Compose configuration.

## Access and attendance

- Link each enabled employee User to an active Employee. Use a dedicated test account for browser and mobile checks.
- Give HR staff the appropriate HR role. Open **Amaana Attendance** from Shift & Attendance. Draft attendance requests and open check-ins are review queues. The overdue counter includes recent open check-ins once their scheduled checkout window has passed.
- Assign the **Amaana Owner** role to authorized users and add an explicit **Company** User Permission with **Apply To All Document Types** for each approved company. Open **Amaana Owner Overview** in Desk. The location view uses check-ins linked to processed Attendance for the selected company.
- Enable mobile check-in and geolocation in HR Settings where approved. Configure Shift Locations for fixed depots. Use verified attendance entry or approved corrections for exceptions. Verify driver and overnight policies before enforcing geofences.
- On Android and iPhone, open the HTTPS employee portal, add it to the home screen, and try sign-in, location allowed and denied, check-in and checkout, correction requests, and payslip downloads. Check employee and cross-company access with separate accounts.

## Payroll pilot

Enable the pilot only on the isolated site. Replace the site and company arguments with the staging values and use an INR company.

```sh
bench --site hrms.localhost set-config amaana_payroll_pilot 1
bench --site hrms.localhost execute hrms.payroll.amaana_pilot.prepare_drafts --args '["Amana"]'
```

The two inactive drafts mirror the recurring workbook formulas. They do not create assignments, posts, payments, or payslips. Validate calendar days and approved payable days, employee-level PF and ESI exceptions, employer contributions, and rounding. Enter approved adjustments separately through Additional Salary or the applicable standard Frappe workflow. Confirm the EXEL reserve opening balance, deductions and releases before configuring any carry-forward. Map expense and liability accounts with accounts staff before approval. The setup adds a pilot payslip letterhead. Replace the provisional text branding with the approved client assets during design sign-off.

Use August 2026 as the approved reference month. The formula comparison covered 32 workbook rows across the three groups. The 31 rows with a populated net pay matched the sample calculations. Accounts approved excluding the 5WAY row with a blank net salary in cell AA7 from August payroll. Keep the exclusion in the pilot review record. Build a company and employee ID mapping, import approved staged inputs, and compare each payable day, earning, deduction, employer contribution, and net payment. Obtain HR and accounts sign-off before enabling structures or publishing slips on the client site.

## Handover checklist

Have HR review check-ins and corrections, prepare draft payroll, and verify the Salary Register before payroll approval. Confirm that the owner can see authorized attendance, employees can download their own published payslips, and signed-out or unauthorized users cannot access either view. Rehearse backup and restore on an isolated site and record the app versions, database backup location, and recovery owner before launch.
