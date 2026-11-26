# Amaana Owner Home

The standalone Next.js portal uses the signed-in user's Frappe session. It requires the Amaana Owner role and uses the company permissions already checked by the Frappe owner endpoints. Credentials and Frappe sessions are handled on the server.

## Local preview

Keep the isolated Frappe staging project running on port 8100. From the repository root, install and start the portal.

```sh
npm --prefix amaana-portal ci
npm --prefix amaana-portal run dev
```

Open [the Owner portal](http://127.0.0.1:3000). The default Frappe origin is `http://hrms.localhost:8100`. Set `FRAPPE_URL` if your staging origin is different. The portal listener is bound to the local computer.

The local demo uses the isolated staging company **Amaana Payroll Sandbox** and fictional employees. The local login file is `.demo-login.txt` in this directory and is ignored by Git. The staging-only seed at `demo/seed.py` reads its password from standard input and requires the synthetic staging company.

## Owner walkthrough

1. Sign in with the owner demo account and confirm **Owner Home** opens.
2. Choose **Chennai Office** and apply the filter. Expect four active employees and a change in the attendance chart.
3. Open **Attendance** or click **Absent today** to see the matching names. **Employees** opens the directory.
4. Select an employee and click **View** in **Last attendance location**, or use the latest event across the branch. Open the timestamped location on the map.
5. Use **Owner Home** to reset filters, then sign out. Opening `/owner` again should return to sign-in.

Payroll requires both **Amaana Owner** and **Amaana Owner Payroll Viewer**. The read-only portal endpoints also check the owner’s Company User Permissions. The latest submitted month opens by default and shows net pay totals, employee amounts, and individual earnings and deductions. The staging-only `demo/seed_payroll.py` gives the fictional owner this viewer role and creates the previous month’s submitted sample slips without sending payslips or creating bank transactions.

## HR demo

Sign out of the owner account first. Use the separate local `.hr-demo-login.txt` credentials to land on **HR Home**. Open **Leave**, approve the pending fictional request for Asha Raman, and open **Payroll** for links to Frappe's standard Salary Slip and Payroll Entry screens. Use the same HR credentials if Frappe asks you to sign in. Open a new Salary Slip for the fictional employee in the leave month and leave it in draft. Attendance corrections and employee maintenance also have shortcuts to their standard Frappe forms.

The staging-only `demo/seed_hr.py` creates the restricted fictional HR login and its sample unpaid leave requests. It reads the generated password from standard input. Leave approval in the portal uses the signed-in HR user's Frappe permissions, authorized company, and assigned approver.
