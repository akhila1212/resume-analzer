import io
import os
import secrets

import requests
from fastapi import Header, HTTPException
from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

HEADERS = [
    "timestamp",
    "full_name",
    "email",
    "phone",
    "passout_year",
    "target_track",
    "wants_internship",
    "consent_given",
    "match_score",
    "verdict",
    "matched_skills",
    "missing_skills",
    "ai_summary",
    "resume_file",
    "email_sent",
]


def sheet_call(payload: dict) -> dict:
    webhook_url = os.environ.get("SHEET_WEBHOOK_URL", "").strip()
    secret = os.environ.get("SHEET_SECRET", "").strip()
    if not webhook_url or not secret:
        raise RuntimeError("Google Sheet webhook is not configured")

    body = dict(payload)
    body["secret"] = secret
    r = requests.post(webhook_url, json=body, timeout=20)
    r.raise_for_status()
    data = r.json()
    if not data.get("ok"):
        raise RuntimeError("Google Sheet rejected the request")
    return data


def save_row(row: list) -> None:
    sheet_call({"action": "append", "row": row})


def _safe_set_text_cells(ws, row_idx: int) -> None:
    for cell in ws[row_idx]:
        if isinstance(cell.value, str):
            cell.data_type = "s"  # never run user text as a formula


def export_excel(x_admin_key: str = Header(default="")) -> Response:
    key = os.environ.get("ADMIN_KEY", "").strip()
    if not key or not x_admin_key or not secrets.compare_digest(x_admin_key.encode(), key.encode()):
        raise HTTPException(status_code=401, detail="Admin key required")

    try:
        rows = sheet_call({"action": "list"}).get("rows", [])
    except RuntimeError as err:
        raise HTTPException(status_code=503, detail=str(err))
    except Exception:
        raise HTTPException(status_code=502, detail="Could not read submissions from Google Sheet")

    wb = Workbook()
    ws = wb.active
    ws.title = "Submissions"

    if not rows:
        ws.append(HEADERS)
        _safe_set_text_cells(ws, 1)
    else:
        for idx, row in enumerate(rows, start=1):
            ws.append(row)
            _safe_set_text_cells(ws, idx)

    header_fill = PatternFill(start_color="0F766E", end_color="0F766E", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font

    # Bonus Summary sheet using Excel formulas
    summary = wb.create_sheet(title="Summary")
    summary.append(["Metric", "Value"])
    summary.append(["Total Submissions", "=COUNTA(Submissions!B2:B1000)"])
    summary.append(["Average Match Score", "=IFERROR(AVERAGE(Submissions!I2:I1000), 0)"])
    summary.append(["Strong Match (75-100)", '=COUNTIF(Submissions!J2:J1000, "Strong Match")'])
    summary.append(["Partial Match (45-74)", '=COUNTIF(Submissions!J2:J1000, "Partial Match")'])
    summary.append(["Needs Upskilling (0-44)", '=COUNTIF(Submissions!J2:J1000, "Needs Upskilling")'])
    summary.append(["Interested in Internships", '=COUNTIF(Submissions!G2:G1000, "Yes")'])
    summary.append(["Emails Sent", '=COUNTIF(Submissions!O2:O1000, "Yes")'])
    summary.append(["Data Analytics Track", '=COUNTIF(Submissions!F2:F1000, "*Data Analytics*")'])
    summary.append(["FDE Intern Track", '=COUNTIF(Submissions!F2:F1000, "*Forward Deployed*")'])

    for cell in summary[1]:
        cell.fill = header_fill
        cell.font = header_font
    summary.column_dimensions["A"].width = 30
    summary.column_dimensions["B"].width = 16
    summary["B3"].number_format = "0.0"

    buf = io.BytesIO()
    wb.save(buf)
    return Response(
        buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="applicants.xlsx"'},
    )
