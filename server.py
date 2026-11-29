from __future__ import annotations

import re
from pathlib import Path

from flask import Flask, jsonify, request, send_file, send_from_directory
from openpyxl import Workbook, load_workbook

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
EXCEL_PATH = DATA_DIR / "quotes.xlsx"
SHEET_NAME = "عروض الأسعار"

HEADERS = [
    "م",
    "اسم الشركة",
    "لينك الصفحة",
    "رقم التواصل",
    "الخدمة المطلوبة",
    "عرض السعر (ج.م)",
]

app = Flask(__name__, static_folder=str(ROOT), static_url_path="")


def ensure_workbook() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if EXCEL_PATH.exists():
        return

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = SHEET_NAME
    sheet.append(HEADERS)
    sheet.append(
        [
            1,
            "شركة النور للتجارة",
            "https://facebook.com/alnoor.trading",
            "01012345678",
            "تصميم وإدارة صفحة سوشيال ميديا",
            5000,
        ]
    )
    sheet.append([])
    sheet.append(["", "", "", "", "إجمالي عروض الأسعار", 5000])
    sheet.append(["", "", "", "", "عدد الشركات", 1])
    workbook.save(EXCEL_PATH)


def normalize_header(value: object) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip()).lower()


def find_column(headers: list[object], aliases: list[str]) -> int:
    normalized_headers = [normalize_header(header) for header in headers]
    normalized_aliases = [normalize_header(alias) for alias in aliases]

    for index, header in enumerate(normalized_headers):
        if any(alias == header or alias in header for alias in normalized_aliases):
            return index
    return -1


def cell_value(value: object) -> str:
    if value is None:
        return ""
    return str(value).strip()


def parse_price(value: object) -> float:
    text = cell_value(value).replace(",", "")
    if not text:
        return 0.0
    try:
        return float(text)
    except ValueError:
        return 0.0


def read_records() -> list[dict]:
    ensure_workbook()
    workbook = load_workbook(EXCEL_PATH, data_only=True)
    sheet = workbook[SHEET_NAME] if SHEET_NAME in workbook.sheetnames else workbook.active
    rows = list(sheet.iter_rows(values_only=True))

    if not rows:
        return []

    header_index = next(
        (
            index
            for index, row in enumerate(rows)
            if any("اسم الشركة" in normalize_header(cell) or "company" in normalize_header(cell) for cell in row)
        ),
        -1,
    )

    if header_index == -1:
        return []

    headers = list(rows[header_index])
    company_index = find_column(headers, ["اسم الشركة", "company"])
    link_index = find_column(headers, ["لينك الصفحة", "لينك", "link"])
    phone_index = find_column(headers, ["رقم التواصل", "التواصل", "phone"])
    service_index = find_column(headers, ["الخدمة المطلوبة", "الخدمة", "service"])
    price_index = find_column(headers, ["عرض السعر", "السعر", "price"])

    if company_index == -1 or service_index == -1 or price_index == -1:
        return []

    records: list[dict] = []
    for row in rows[header_index + 1 :]:
        company = cell_value(row[company_index] if company_index < len(row) else "")
        service = cell_value(row[service_index] if service_index < len(row) else "")
        price = parse_price(row[price_index] if price_index < len(row) else 0)

        if company in {"", "إجمالي عروض الأسعار", "عدد الشركات"}:
            continue
        if not company and not service and not price:
            continue

        records.append(
            {
                "id": str(len(records)),
                "company": company,
                "link": cell_value(row[link_index] if 0 <= link_index < len(row) else ""),
                "phone": cell_value(row[phone_index] if 0 <= phone_index < len(row) else ""),
                "service": service or "-",
                "price": price,
            }
        )

    return records


def write_records(records: list[dict]) -> None:
    ensure_workbook()
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = SHEET_NAME
    sheet.append(HEADERS)

    total = 0.0
    for index, record in enumerate(records, start=1):
        price = float(record.get("price") or 0)
        total += price
        sheet.append(
            [
                index,
                cell_value(record.get("company")),
                cell_value(record.get("link")),
                cell_value(record.get("phone")),
                cell_value(record.get("service")),
                price,
            ]
        )

    sheet.append([])
    sheet.append(["", "", "", "", "إجمالي عروض الأسعار", total])
    sheet.append(["", "", "", "", "عدد الشركات", len(records)])

    sheet.column_dimensions["A"].width = 6
    sheet.column_dimensions["B"].width = 28
    sheet.column_dimensions["C"].width = 40
    sheet.column_dimensions["D"].width = 18
    sheet.column_dimensions["E"].width = 32
    sheet.column_dimensions["F"].width = 18

    workbook.save(EXCEL_PATH)


def validate_payload(payload: dict) -> dict:
    company = cell_value(payload.get("company"))
    service = cell_value(payload.get("service"))
    price = parse_price(payload.get("price"))

    if not company:
        raise ValueError("اسم الشركة مطلوب")
    if not service:
        raise ValueError("الخدمة المطلوبة مطلوبة")

    return {
        "company": company,
        "link": cell_value(payload.get("link")),
        "phone": cell_value(payload.get("phone")),
        "service": service,
        "price": price,
    }


@app.get("/")
def home():
    return send_from_directory(ROOT, "index.html")


@app.get("/api/health")
def health():
    return jsonify({"ok": True, "database": str(EXCEL_PATH)})


@app.get("/api/records")
def list_records():
    return jsonify(read_records())


@app.post("/api/records")
def create_record():
    try:
        payload = validate_payload(request.get_json(force=True) or {})
    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    records = read_records()
    records.insert(0, payload)
    write_records(records)
    return jsonify(read_records()), 201


@app.put("/api/records/<record_id>")
def update_record(record_id: str):
    records = read_records()
    try:
        index = int(record_id)
    except ValueError:
        return jsonify({"error": "معرّف غير صالح"}), 400

    if index < 0 or index >= len(records):
        return jsonify({"error": "السجل غير موجود"}), 404

    try:
        payload = validate_payload(request.get_json(force=True) or {})
    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    records[index] = payload
    write_records(records)
    return jsonify(read_records())


@app.delete("/api/records/<record_id>")
def delete_record(record_id: str):
    records = read_records()
    try:
        index = int(record_id)
    except ValueError:
        return jsonify({"error": "معرّف غير صالح"}), 400

    if index < 0 or index >= len(records):
        return jsonify({"error": "السجل غير موجود"}), 404

    records.pop(index)
    write_records(records)
    return jsonify(read_records())


@app.put("/api/records")
def replace_records():
    payload = request.get_json(force=True) or []
    if not isinstance(payload, list):
        return jsonify({"error": "صيغة البيانات غير صحيحة"}), 400

    try:
        records = [validate_payload(item) for item in payload]
    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    write_records(records)
    return jsonify(read_records())


@app.get("/api/export")
def export_excel():
    ensure_workbook()
    return send_file(
        EXCEL_PATH,
        as_attachment=True,
        download_name="عروض_الأسعار.xlsx",
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@app.post("/api/import")
def import_excel():
    uploaded = request.files.get("file")
    if uploaded is None or not uploaded.filename:
        return jsonify({"error": "لم يتم اختيار ملف"}), 400

    temp_path = DATA_DIR / "_import_temp.xlsx"
    uploaded.save(temp_path)

    try:
        workbook = load_workbook(temp_path, data_only=True)
        sheet = workbook.active
        rows = [list(row) for row in sheet.iter_rows(values_only=True)]

        header_index = next(
            (
                index
                for index, row in enumerate(rows)
                if any("اسم الشركة" in normalize_header(cell) or "company" in normalize_header(cell) for cell in row)
            ),
            -1,
        )
        if header_index == -1:
            return jsonify({"error": "لم يتم العثور على أعمدة الملف المتوقعة"}), 400

        headers = rows[header_index]
        company_index = find_column(headers, ["اسم الشركة", "company"])
        link_index = find_column(headers, ["لينك الصفحة", "لينك", "link"])
        phone_index = find_column(headers, ["رقم التواصل", "التواصل", "phone"])
        service_index = find_column(headers, ["الخدمة المطلوبة", "الخدمة", "service"])
        price_index = find_column(headers, ["عرض السعر", "السعر", "price"])

        if company_index == -1 or service_index == -1 or price_index == -1:
            return jsonify({"error": "الملف لازم يحتوي على: اسم الشركة، الخدمة المطلوبة، وعرض السعر"}), 400

        imported: list[dict] = []
        for row in rows[header_index + 1 :]:
            company = cell_value(row[company_index] if company_index < len(row) else "")
            service = cell_value(row[service_index] if service_index < len(row) else "")
            price = parse_price(row[price_index] if price_index < len(row) else 0)
            if not company or company in {"إجمالي عروض الأسعار", "عدد الشركات"}:
                continue
            imported.append(
                {
                    "company": company,
                    "link": cell_value(row[link_index] if 0 <= link_index < len(row) else ""),
                    "phone": cell_value(row[phone_index] if 0 <= phone_index < len(row) else ""),
                    "service": service or "-",
                    "price": price,
                }
            )

        if not imported:
            return jsonify({"error": "الملف مفتوح، لكن مفيش بيانات صالحة داخله"}), 400

        write_records(imported)
        return jsonify(read_records())
    finally:
        if temp_path.exists():
            temp_path.unlink()


if __name__ == "__main__":
    ensure_workbook()
    app.run(host="127.0.0.1", port=4173, debug=True)
