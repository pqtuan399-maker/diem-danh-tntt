# Excel export policy – TNTT attendance

## Data-system rule

PostgreSQL (Supabase) is the only system of record. Excel is not a database, sync target, import mechanism, or operational source of truth.

The only planned Excel use in the new architecture is an XLSX export generated on demand from the current database data.

## Sole export owner

Only the authenticated account pqtuan399@gmail.com, with an active ADMIN permission for the selected unit, may export the Web App data.

This restriction is enforced by the database function public.export_unit_data(p_unit_id):
- checks the signed-in Supabase Auth user ID;
- checks the email in the authenticated Auth JWT;
- requires the exact owner email pqtuan399@gmail.com;
- requires an active ADMIN row in staff_permissions for the same unit and user;
- rejects every other account even if it has another ADMIN role.

Hiding an export button in the user interface is not a security control by itself. The SQL check remains authoritative.

## Workbook content

The export function returns a structured JSON payload to the authorized Web App session. The Web App will convert it to a multi-sheet .xlsx workbook containing:
1. XU_DOAN – unit metadata;
2. THANH_VIEN – member list;
3. DIEM_DANH – current attendance records;
4. NHAT_KY – mark/undo audit history;
5. PHAN_QUYEN – staff permissions;
6. LOP – class list;
7. NGANH – branch list;
8. CAU_HINH – unit settings.

The workbook is a downloadable snapshot only. Editing the workbook does not change PostgreSQL.

## UI behaviour required during frontend integration

- Show the Xuất Excel dữ liệu action only when the current authenticated account is pqtuan399@gmail.com and its active role for that unit is ADMIN.
- The export button must call export_unit_data and generate the workbook from that result.
- If any other account invokes the RPC directly, PostgreSQL must reject it.
- Do not offer CSV export or a separate log export to non-owner users as an alternative bulk-export route.
- Excel/Word file import and Excel template generation are not part of the new SQL-first data workflow. Member records should be added or edited in the Web App.
- Never place the Supabase service_role key in frontend code or GitHub Pages.

## Acceptance tests

1. pqtuan399@gmail.com + active ADMIN permission: export succeeds.
2. pqtuan399@gmail.com without active ADMIN permission for the unit: export is denied.
3. Another account with ADMIN permission: export is denied.
4. A class manager or parent account: export is denied.
5. Calling the RPC manually from a logged-in non-owner session: export is denied.
6. Export workbook values match current SQL rows; editing the workbook does not write back to SQL.
