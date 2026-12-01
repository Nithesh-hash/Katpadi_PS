import io
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

NOT_AVAILABLE = "Not Available in Records"

NAVY = colors.HexColor("#0F2744")
SLATE = colors.HexColor("#334155")
BORDER = colors.HexColor("#CBD5E1")
LIGHT_BG = colors.HexColor("#F8FAFC")
WARN_BG = colors.HexColor("#FEF3C7")
WARN_BORDER = colors.HexColor("#D97706")
RED_MARK = colors.HexColor("#991B1B")


def _val(v: Any, field_name: Optional[str] = None, missing: Optional[List[str]] = None) -> str:
    if v is None or (isinstance(v, str) and not v.strip()):
        if field_name and missing is not None and field_name not in missing:
            missing.append(field_name)
        return NOT_AVAILABLE
    if isinstance(v, (list, dict)) and len(v) == 0:
        if field_name and missing is not None and field_name not in missing:
            missing.append(field_name)
        return NOT_AVAILABLE
    return str(v)


def _format_dt(v: Any, field_name: Optional[str] = None, missing: Optional[List[str]] = None) -> str:
    s = _val(v, field_name, missing)
    if s == NOT_AVAILABLE:
        return s
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        return dt.strftime("%Y-%m-%d %H:%M UTC")
    except Exception:
        return s[:19]


class NumberedCanvasDocTemplate(SimpleDocTemplate):
    pass


def _make_header_footer(report_ref: str, generated_ts: str, total_pages_hint: int = 5):
    def _draw(canvas, doc):
        canvas.saveState()
        w, h = A4
        # Top confidentiality bar
        canvas.setFillColor(NAVY)
        canvas.rect(15 * mm, h - 14 * mm, w - 30 * mm, 6 * mm, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont("Helvetica-Bold", 7.5)
        canvas.drawString(
            18 * mm,
            h - 12 * mm,
            "CONFIDENTIAL – RESTRICTED OFFICIAL POLICE RECORD SUMMARY",
        )
        canvas.drawRightString(w - 18 * mm, h - 12 * mm, f"REF: {report_ref}")

        # Bottom footer
        canvas.setStrokeColor(BORDER)
        canvas.line(15 * mm, 14 * mm, w - 15 * mm, 14 * mm)
        canvas.setFillColor(SLATE)
        canvas.setFont("Helvetica", 7.5)
        canvas.drawString(
            15 * mm,
            9.5 * mm,
            f"Source: Centralized Supabase Police Database | Generated: {generated_ts}",
        )
        canvas.drawRightString(
            w - 15 * mm,
            9.5 * mm,
            f"Page {doc.page} of {total_pages_hint}",
        )
        canvas.restoreState()

    return _draw


def _kv_table(rows: List[Tuple[str, str]], styles) -> Table:
    data = [
        [
            Paragraph(f"<b>{k}</b>", styles["CellLabel"]),
            Paragraph(v.replace("\n", "<br/>"), styles["CellValue"]),
        ]
        for k, v in rows
    ]
    tbl = Table(data, colWidths=[56 * mm, 124 * mm], repeatRows=0)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), LIGHT_BG),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return tbl


def _build_styles():
    base = getSampleStyleSheet()
    base.add(
        ParagraphStyle(
            name="ReportTitle",
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=19,
            textColor=NAVY,
            spaceAfter=4,
        )
    )
    base.add(
        ParagraphStyle(
            name="SectionHeading",
            fontName="Helvetica-Bold",
            fontSize=11.5,
            leading=15,
            textColor=NAVY,
            spaceBefore=6,
            spaceAfter=6,
        )
    )
    base.add(
        ParagraphStyle(
            name="SubHeading",
            fontName="Helvetica-Bold",
            fontSize=9.5,
            leading=13,
            textColor=SLATE,
            spaceBefore=4,
            spaceAfter=3,
        )
    )
    base.add(
        ParagraphStyle(
            name="CellLabel",
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11.5,
            textColor=NAVY,
        )
    )
    base.add(
        ParagraphStyle(
            name="CellValue",
            fontName="Helvetica",
            fontSize=8.5,
            leading=11.5,
            textColor=colors.black,
        )
    )
    base.add(
        ParagraphStyle(
            name="DisclaimerBox",
            fontName="Helvetica",
            fontSize=8.5,
            leading=12,
            textColor=colors.HexColor("#78350F"),
        )
    )
    return base


def generate_person_case_history_pdf(
    *,
    report_reference_id: str,
    person: Dict[str, Any],
    original_station: Optional[Dict[str, Any]],
    associated_stations: List[Dict[str, Any]],
    csr_records: List[Dict[str, Any]],
    fir_records: List[Dict[str, Any]],
    case_records: List[Dict[str, Any]],
    documents: List[Dict[str, Any]],
    stations_by_id: Dict[str, Dict[str, Any]],
    verification_status: Optional[str],
    generated_by_name: str,
    photo_bytes: Optional[bytes] = None,
) -> Tuple[bytes, List[str]]:
    """
    Generates the standardized 5-page Official Case History PDF using ReportLab.
    Returns (pdf_bytes, missing_fields_noted).
    """
    missing_fields: List[str] = []
    styles = _build_styles()
    generated_dt = datetime.now(timezone.utc)
    generated_ts = generated_dt.strftime("%Y-%m-%d %H:%M:%S UTC")

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=20 * mm,
        bottomMargin=19 * mm,
        title=f"Case History Report - {person.get('person_code', 'UNKNOWN')}",
        author="Centralized Police Record Management System",
    )

    story: List[Any] = []

    # =========================================================================
    # PAGE 1: PERSON RECORD SUMMARY
    # =========================================================================
    story.append(
        Paragraph(
            "CENTRALIZED POLICE RECORD MANAGEMENT &amp; VISITOR VERIFICATION SYSTEM",
            styles["ReportTitle"],
        )
    )
    story.append(
        Paragraph("PAGE 1: PERSON RECORD SUMMARY", styles["SectionHeading"])
    )

    if person.get("is_demo"):
        story.append(
            Paragraph(
                "<b>NOTICE: FICTIONAL DEMO RECORD</b> – All information below is simulated for system verification.",
                styles["DisclaimerBox"],
            )
        )
        story.append(Spacer(1, 4))

    identifiers_list = person.get("known_identifiers") or []
    identifiers_text = (
        ", ".join(
            f"{i.get('type', 'ID')}: {i.get('value', '')}" for i in identifiers_list
        )
        if identifiers_list
        else _val(None, "Known Identifiers", missing_fields)
    )

    p1_rows = [
        ("Application Title", "Centralized Police Record Management and Visitor Verification System"),
        ("Report Reference ID", report_reference_id),
        ("Person ID", _val(person.get("person_code"), "Person Code", missing_fields)),
        ("Full Name", _val(person.get("full_name"), "Full Name", missing_fields)),
        ("Record Classification", _val(person.get("record_category"), "Record Category", missing_fields)),
        ("Current Record Status", _val(person.get("current_status"), "Current Status", missing_fields)),
        ("Verification Status", _val(verification_status, "Verification Status", missing_fields)),
        ("Date of Birth", _val(person.get("date_of_birth"), "Date of Birth", missing_fields)),
        ("Address", _val(person.get("address"), "Address", missing_fields)),
        ("Known Identifiers", identifiers_text),
        ("Contact Information", _val(person.get("contact_phone") or person.get("contact_email"), "Contact Information", missing_fields)),
        ("Date of Report Generation", generated_ts),
        ("Record Last Updated Date", _format_dt(person.get("updated_at"), "Last Updated Date", missing_fields)),
    ]
    story.append(_kv_table(p1_rows, styles))
    story.append(Spacer(1, 8))

    story.append(Paragraph("Authorized Photograph (If Lawfully Collected)", styles["SubHeading"]))
    if photo_bytes and person.get("photo_lawfully_collected"):
        try:
            img = Image(io.BytesIO(photo_bytes), width=35 * mm, height=42 * mm)
            story.append(img)
        except Exception:
            missing_fields.append("Authorized Photograph")
            story.append(Paragraph(NOT_AVAILABLE, styles["CellValue"]))
    else:
        missing_fields.append("Authorized Photograph")
        story.append(
            Paragraph(
                f"{NOT_AVAILABLE} (No lawfully collected photograph stored for this record)",
                styles["CellValue"],
            )
        )

    story.append(PageBreak())

    # =========================================================================
    # PAGE 2: POLICE STATION INFORMATION
    # =========================================================================
    story.append(Paragraph("PAGE 2: POLICE STATION INFORMATION", styles["SectionHeading"]))

    orig_name = (
        f"{original_station.get('station_name')} ({original_station.get('station_code')})"
        if original_station
        else _val(None, "Original Station", missing_fields)
    )
    orig_district = (
        original_station.get("district")
        if original_station
        else _val(None, "District", missing_fields)
    )

    assoc_names = (
        "\n".join(
            f"- {s.get('station_name')} ({s.get('station_code')}) | District: {s.get('district', NOT_AVAILABLE)}"
            for s in associated_stations
        )
        if associated_stations
        else NOT_AVAILABLE
    )
    station_refs = (
        "\n".join(
            f"{s.get('station_code')}: Tel {_val(s.get('contact_phone'))}, Email {_val(s.get('contact_email'))}"
            for s in associated_stations
        )
        if associated_stations
        else NOT_AVAILABLE
    )

    p2_rows = [
        ("Original Registered Police Station", orig_name),
        ("District", _val(orig_district, "District", missing_fields)),
        ("Associated Police Stations", assoc_names),
        ("Station References", station_refs),
        ("Record Source", _val(person.get("source_of_information"), "Source of Information", missing_fields)),
        ("Legal Basis for Inclusion", _val(person.get("legal_basis"), "Legal Basis", missing_fields)),
    ]
    story.append(_kv_table(p2_rows, styles))
    story.append(PageBreak())

    # =========================================================================
    # PAGE 3: CSR HISTORY
    # =========================================================================
    story.append(Paragraph("PAGE 3: CSR HISTORY", styles["SectionHeading"]))
    story.append(
        Paragraph(
            "Note: A Community Service Register (CSR) entry represents an administrative complaint or inquiry log and does NOT constitute proof of criminal guilt or conviction.",
            styles["DisclaimerBox"],
        )
    )
    story.append(Spacer(1, 6))

    if not csr_records:
        missing_fields.append("CSR History")
        story.append(Paragraph(NOT_AVAILABLE, styles["CellValue"]))
    else:
        for idx, csr in enumerate(csr_records, start=1):
            st = stations_by_id.get(csr.get("station_id", ""), {})
            csr_docs = [
                d.get("title") or d.get("file_name")
                for d in documents
                if d.get("csr_id") == csr.get("id")
            ]
            doc_ref_str = ", ".join(csr_docs) if csr_docs else NOT_AVAILABLE
            story.append(Paragraph(f"CSR Entry #{idx}", styles["SubHeading"]))
            story.append(
                _kv_table(
                    [
                        ("CSR ID", _val(csr.get("csr_number"))),
                        ("Registration Date", _val(csr.get("registration_date"))),
                        (
                            "Police Station",
                            f"{st.get('station_name', NOT_AVAILABLE)} ({st.get('station_code', '-')})"
                            if st
                            else NOT_AVAILABLE,
                        ),
                        ("Complaint Category", _val(csr.get("complaint_category"))),
                        ("Complaint Description", _val(csr.get("description"))),
                        ("Current Status", _val(csr.get("status"))),
                        ("Assigned Officer", _val(csr.get("assigned_officer_name"), f"CSR {csr.get('csr_number')} Assigned Officer", missing_fields)),
                        ("Supporting Document References", doc_ref_str),
                    ],
                    styles,
                )
            )
            story.append(Spacer(1, 6))

    story.append(PageBreak())

    # =========================================================================
    # PAGE 4: FIR AND CASE HISTORY
    # =========================================================================
    story.append(Paragraph("PAGE 4: FIR AND CASE HISTORY", styles["SectionHeading"]))
    story.append(
        Paragraph(
            "Note: An FIR or pending criminal investigation is an allegation/procedural record only. Presumption of innocence applies unless a competent court records a final conviction.",
            styles["DisclaimerBox"],
        )
    )
    story.append(Spacer(1, 6))

    firs_by_id = {f["id"]: f for f in fir_records if f.get("id")}
    linked_fir_ids = set()

    if not case_records and not fir_records:
        missing_fields.append("FIR and Case History")
        story.append(Paragraph(NOT_AVAILABLE, styles["CellValue"]))
    else:
        idx_counter = 1
        for case in case_records:
            fir = firs_by_id.get(case.get("fir_id", ""), {})
            if fir.get("id"):
                linked_fir_ids.add(fir["id"])
            st = stations_by_id.get(case.get("station_id", ""), {})
            story.append(Paragraph(f"Case Record #{idx_counter} ({_val(case.get('case_number'))})", styles["SubHeading"]))
            story.append(
                _kv_table(
                    [
                        ("FIR Number", _val(fir.get("fir_number"), f"Case {case.get('case_number')} FIR Number", missing_fields)),
                        ("Registration Date", _val(case.get("registration_date"))),
                        (
                            "Police Station",
                            f"{st.get('station_name', NOT_AVAILABLE)} ({st.get('station_code', '-')})"
                            if st
                            else NOT_AVAILABLE,
                        ),
                        ("Applicable Legal Sections", _val(case.get("legal_sections"))),
                        ("Case Description", _val(case.get("case_description"))),
                        ("Current Case Status", _val(case.get("case_status"))),
                        ("Court Reference", _val(case.get("court_reference"), f"Case {case.get('case_number')} Court Reference", missing_fields)),
                        ("Final Disposition", _val(case.get("final_disposition"), f"Case {case.get('case_number')} Final Disposition", missing_fields)),
                    ],
                    styles,
                )
            )
            story.append(Spacer(1, 6))
            idx_counter += 1

        # Include any FIR records that don't yet have a corresponding case_records entry
        for fir in fir_records:
            if fir.get("id") in linked_fir_ids:
                continue
            st = stations_by_id.get(fir.get("station_id", ""), {})
            story.append(Paragraph(f"FIR Record #{idx_counter} (No Linked Case Entry)", styles["SubHeading"]))
            story.append(
                _kv_table(
                    [
                        ("FIR Number", _val(fir.get("fir_number"))),
                        ("Registration Date", _val(fir.get("registration_date"))),
                        (
                            "Police Station",
                            f"{st.get('station_name', NOT_AVAILABLE)} ({st.get('station_code', '-')})"
                            if st
                            else NOT_AVAILABLE,
                        ),
                        ("Applicable Legal Sections", _val(fir.get("legal_sections"))),
                        ("Case Description", _val(fir.get("description"))),
                        ("Current Case Status", _val(fir.get("status"))),
                        ("Court Reference", NOT_AVAILABLE),
                        ("Final Disposition", NOT_AVAILABLE),
                    ],
                    styles,
                )
            )
            story.append(Spacer(1, 6))
            idx_counter += 1

    story.append(PageBreak())

    # =========================================================================
    # PAGE 5: ADDITIONAL INFORMATION & VERIFICATION DISCLAIMER
    # =========================================================================
    story.append(Paragraph("PAGE 5: ADDITIONAL INFORMATION", styles["SectionHeading"]))

    corr_history = person.get("correction_history") or []
    corr_text = (
        "\n".join(
            f"- [{c.get('timestamp', 'Unknown')}] {c.get('officer', 'Admin')}: {c.get('reason', 'Correction recorded')}"
            for c in corr_history
        )
        if corr_history
        else _val(None, "Record Correction History", missing_fields)
    )

    doc_refs = (
        "\n".join(
            f"- {d.get('title', 'Document')} ({d.get('document_type', 'DOC')}) — {d.get('file_name', '')}"
            for d in documents
        )
        if documents
        else _val(None, "Relevant Document References", missing_fields)
    )

    p5_rows = [
        ("Authorized Remarks", _val(person.get("authorized_remarks"), "Authorized Remarks", missing_fields)),
        ("Record Correction History", corr_text),
        ("Relevant Document References", doc_refs),
        ("Reviewing Officer", _val(person.get("reviewing_officer_name"), "Reviewing Officer", missing_fields)),
        ("Review Date", _val(person.get("review_date"), "Review Date", missing_fields)),
        ("Generated By", generated_by_name),
        ("Report Generation Timestamp", generated_ts),
        (
            "Missing / Unavailable Fields Noted",
            ", ".join(missing_fields) if missing_fields else "None",
        ),
    ]
    story.append(_kv_table(p5_rows, styles))
    story.append(Spacer(1, 10))

    disclaimer_table = Table(
        [
            [
                Paragraph(
                    "<b>MANDATORY VERIFICATION &amp; LEGAL DISCLAIMER</b><br/><br/>"
                    "1. This document is a system-generated summary compiled strictly from records currently stored in the centralized Supabase police database. "
                    "Where fields are absent, the report explicitly states 'Not Available in Records'.<br/>"
                    "2. This summary does <b>NOT</b> independently establish guilt, culpability, or criminal conviction. "
                    "A CSR entry, FIR registration, suspect listing, or pending investigation must never be equated with a conviction.<br/>"
                    "3. All retrieved records must be independently verified by an authorized police officer against primary identity documents and court records before taking any action.<br/>"
                    "4. Unauthorized duplication, distribution, or external sharing of this confidential document is strictly prohibited.",
                    styles["DisclaimerBox"],
                )
            ]
        ],
        colWidths=[180 * mm],
    )
    disclaimer_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), WARN_BG),
                ("BOX", (0, 0), (-1, -1), 1.0, WARN_BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(disclaimer_table)

    # First pass / exact 5-page template callback
    draw_fn = _make_header_footer(report_reference_id, generated_ts, total_pages_hint=5)
    doc.build(story, onFirstPage=draw_fn, onLaterPages=draw_fn)
    return buffer.getvalue(), missing_fields


def generate_csr_pdf(
    *,
    report_reference_id: str,
    csr: Dict[str, Any],
    person: Dict[str, Any],
    station: Optional[Dict[str, Any]],
    documents: List[Dict[str, Any]],
    generated_by_name: str,
) -> bytes:
    styles = _build_styles()
    generated_ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=20 * mm,
        bottomMargin=19 * mm,
        title=f"CSR Report - {csr.get('csr_number', 'CSR')}",
    )
    doc_refs = (
        ", ".join(d.get("file_name", "") for d in documents)
        if documents
        else NOT_AVAILABLE
    )
    story = [
        Paragraph("OFFICIAL CSR SUMMARY REPORT", styles["ReportTitle"]),
        Spacer(1, 6),
        _kv_table(
            [
                ("Report Reference ID", report_reference_id),
                ("CSR Number", _val(csr.get("csr_number"))),
                ("Person ID", _val(person.get("person_code"))),
                ("Person Full Name", _val(person.get("full_name"))),
                ("Record Category", _val(person.get("record_category"))),
                (
                    "Police Station",
                    f"{station.get('station_name')} ({station.get('station_code')})"
                    if station
                    else NOT_AVAILABLE,
                ),
                ("CSR Registration Date", _val(csr.get("registration_date"))),
                ("Complaint Category", _val(csr.get("complaint_category"))),
                ("CSR Description", _val(csr.get("description"))),
                ("Current Status", _val(csr.get("status"))),
                ("Assigned Officer", _val(csr.get("assigned_officer_name"))),
                ("Related Documents", doc_refs),
                ("Generated By", generated_by_name),
                ("Generated Timestamp", generated_ts),
            ],
            styles,
        ),
        Spacer(1, 10),
        Paragraph(
            "<b>LEGAL NOTICE:</b> CSR registration is an administrative complaint/inquiry log only and is not proof of criminal conviction.",
            styles["DisclaimerBox"],
        ),
    ]
    draw_fn = _make_header_footer(report_reference_id, generated_ts, total_pages_hint=1)
    doc.build(story, onFirstPage=draw_fn, onLaterPages=draw_fn)
    return buffer.getvalue()
