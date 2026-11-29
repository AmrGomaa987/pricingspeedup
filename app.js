const STORAGE_KEY = "pricing-quotes-v1";

const recordsBody = document.getElementById("recordsBody");
const emptyState = document.getElementById("emptyState");
const companiesCount = document.getElementById("companiesCount");
const totalPrice = document.getElementById("totalPrice");
const searchInput = document.getElementById("searchInput");
const modal = document.getElementById("modal");
const modalTitle = document.getElementById("modalTitle");
const recordForm = document.getElementById("recordForm");

const fields = {
  id: document.getElementById("recordId"),
  company: document.getElementById("company"),
  link: document.getElementById("link"),
  phone: document.getElementById("phone"),
  service: document.getElementById("service"),
  price: document.getElementById("price"),
};

let records = loadRecords();

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadRecords() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (error) {
    console.error(error);
  }

  return [
    {
      id: createId(),
      company: "شركة النور للتجارة",
      link: "https://facebook.com/alnoor.trading",
      phone: "01012345678",
      service: "تصميم وإدارة صفحة سوشيال ميديا",
      price: 5000,
    },
  ];
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function formatPrice(value) {
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)} ج.م`;
}

function openModal(record = null) {
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");

  if (record) {
    modalTitle.textContent = "تعديل العرض";
    fields.id.value = record.id;
    fields.company.value = record.company;
    fields.link.value = record.link || "";
    fields.phone.value = record.phone || "";
    fields.service.value = record.service;
    fields.price.value = record.price;
  } else {
    modalTitle.textContent = "إضافة عرض جديد";
    recordForm.reset();
    fields.id.value = "";
  }

  fields.company.focus();
}

function closeModal() {
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  recordForm.reset();
  fields.id.value = "";
}

function getFilteredRecords() {
  const query = searchInput.value.trim().toLowerCase();

  if (!query) {
    return records;
  }

  return records.filter((record) => {
    return [record.company, record.link, record.phone, record.service]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });
}

function updateSummary() {
  const total = records.reduce((sum, record) => sum + Number(record.price || 0), 0);
  companiesCount.textContent = String(records.length);
  totalPrice.textContent = formatPrice(total);
}

function renderRecords() {
  const filtered = getFilteredRecords();
  const tableWrap = document.querySelector(".table-wrap");
  recordsBody.innerHTML = "";

  const hasVisibleRows = filtered.length > 0;
  tableWrap.classList.toggle("hidden", !hasVisibleRows);
  emptyState.classList.toggle("hidden", hasVisibleRows);

  if (!hasVisibleRows) {
    emptyState.querySelector("h2").textContent =
      records.length === 0 ? "لا توجد عروض بعد" : "لا توجد نتائج مطابقة";
    emptyState.querySelector("p").textContent =
      records.length === 0
        ? "ابدأ بإضافة أول عرض سعر من الزر أعلاه."
        : "جرّب تعديل نص البحث.";
  }

  filtered.forEach((record, index) => {
    const row = document.createElement("tr");
    const linkCell = record.link
      ? `<a href="${record.link}" target="_blank" rel="noopener noreferrer">${record.link}</a>`
      : "-";

    row.innerHTML = `
      <td>${index + 1}</td>
      <td>${record.company}</td>
      <td class="link-cell">${linkCell}</td>
      <td>${record.phone || "-"}</td>
      <td>${record.service}</td>
      <td class="price-cell">${formatPrice(record.price)}</td>
      <td>
        <div class="row-actions">
          <button type="button" class="edit-btn" data-action="edit" data-id="${record.id}">تعديل</button>
          <button type="button" class="delete-btn" data-action="delete" data-id="${record.id}">حذف</button>
        </div>
      </td>
    `;

    recordsBody.appendChild(row);
  });

  updateSummary();
}

function upsertRecord(event) {
  event.preventDefault();

  const payload = {
    id: fields.id.value || createId(),
    company: fields.company.value.trim(),
    link: fields.link.value.trim(),
    phone: fields.phone.value.trim(),
    service: fields.service.value.trim(),
    price: Number(fields.price.value || 0),
  };

  const existingIndex = records.findIndex((record) => record.id === payload.id);

  if (existingIndex >= 0) {
    records[existingIndex] = payload;
  } else {
    records.unshift(payload);
  }

  saveRecords();
  closeModal();
  renderRecords();
}

function deleteRecord(id) {
  const record = records.find((item) => item.id === id);
  if (!record) {
    return;
  }

  const confirmed = window.confirm(`هل تريد حذف عرض "${record.company}"؟`);
  if (!confirmed) {
    return;
  }

  records = records.filter((item) => item.id !== id);
  saveRecords();
  renderRecords();
}

const excelFileInput = document.getElementById("excelFileInput");

const COLUMN_HEADERS = {
  index: "م",
  company: "اسم الشركة",
  link: "لينك الصفحة",
  phone: "رقم التواصل",
  service: "الخدمة المطلوبة",
  price: "عرض السعر (ج.م)",
};

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function findColumnIndex(headers, aliases) {
  const normalizedHeaders = headers.map(normalizeHeader);
  const normalizedAliases = aliases.map(normalizeHeader);

  return normalizedHeaders.findIndex((header) =>
    normalizedAliases.some((alias) => header === alias || header.includes(alias))
  );
}

function exportToExcel() {
  if (typeof XLSX === "undefined") {
    window.alert("مكتبة Excel غير متاحة حاليًا. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.");
    return;
  }

  if (records.length === 0) {
    window.alert("لا توجد بيانات لتنزيلها.");
    return;
  }

  const rows = [
    [
      COLUMN_HEADERS.index,
      COLUMN_HEADERS.company,
      COLUMN_HEADERS.link,
      COLUMN_HEADERS.phone,
      COLUMN_HEADERS.service,
      COLUMN_HEADERS.price,
    ],
    ...records.map((record, index) => [
      index + 1,
      record.company,
      record.link || "",
      record.phone || "",
      record.service,
      Number(record.price) || 0,
    ]),
    [],
    ["", "", "", "", "إجمالي عروض الأسعار", records.reduce((sum, record) => sum + Number(record.price || 0), 0)],
    ["", "", "", "", "عدد الشركات", records.length],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet["!cols"] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 40 },
    { wch: 18 },
    { wch: 32 },
    { wch: 18 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "عروض الأسعار");
  XLSX.writeFile(workbook, `عروض_الأسعار_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function parseImportedRows(sheetRows) {
  if (!sheetRows.length) {
    return [];
  }

  const headerRowIndex = sheetRows.findIndex((row) =>
    row.some((cell) => {
      const value = normalizeHeader(cell);
      return value.includes("اسم الشركة") || value.includes("company");
    })
  );

  if (headerRowIndex === -1) {
    throw new Error("لم يتم العثور على أعمدة الملف المتوقعة.");
  }

  const headers = sheetRows[headerRowIndex];
  const companyIndex = findColumnIndex(headers, ["اسم الشركة", "company"]);
  const linkIndex = findColumnIndex(headers, ["لينك الصفحة", "لينك", "link"]);
  const phoneIndex = findColumnIndex(headers, ["رقم التواصل", "التواصل", "phone"]);
  const serviceIndex = findColumnIndex(headers, ["الخدمة المطلوبة", "الخدمة", "service"]);
  const priceIndex = findColumnIndex(headers, ["عرض السعر", "السعر", "price"]);

  if (companyIndex === -1 || serviceIndex === -1 || priceIndex === -1) {
    throw new Error("الملف لازم يحتوي على: اسم الشركة، الخدمة المطلوبة، وعرض السعر.");
  }

  return sheetRows
    .slice(headerRowIndex + 1)
    .map((row) => {
      const company = String(row[companyIndex] || "").trim();
      const service = String(row[serviceIndex] || "").trim();
      const priceRaw = row[priceIndex];
      const price = Number(String(priceRaw ?? "").replace(/,/g, "").trim()) || 0;

      if (!company && !service && !price) {
        return null;
      }

      if (!company) {
        return null;
      }

      return {
        id: createId(),
        company,
        link: String(row[linkIndex] || "").trim(),
        phone: String(row[phoneIndex] || "").trim(),
        service: service || "-",
        price,
      };
    })
    .filter(Boolean);
}

async function importFromExcel(file) {
  if (typeof XLSX === "undefined") {
    window.alert("مكتبة Excel غير متاحة حاليًا. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.");
    return;
  }

  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    const sheetRows = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      defval: "",
      raw: false,
    });

    const importedRecords = parseImportedRows(sheetRows);

    if (!importedRecords.length) {
      window.alert("الملف مفتوح، لكن مفيش بيانات صالحة داخله.");
      return;
    }

    if (records.length > 0) {
      const confirmed = window.confirm(
        `هيتبدل البيانات الحالية ببيانات الملف (${importedRecords.length} صف). هل تريد المتابعة؟`
      );
      if (!confirmed) {
        return;
      }
    }

    records = importedRecords;
    saveRecords();
    searchInput.value = "";
    renderRecords();
    window.alert(`تم استيراد ${importedRecords.length} صف بنجاح.`);
  } catch (error) {
    console.error(error);
    window.alert(error.message || "حصل خطأ أثناء قراءة ملف Excel.");
  }
}

document.getElementById("addBtn").addEventListener("click", () => openModal());
document.getElementById("exportBtn").addEventListener("click", exportToExcel);
document.getElementById("importBtn").addEventListener("click", () => excelFileInput.click());

excelFileInput.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) {
    return;
  }

  await importFromExcel(file);
  excelFileInput.value = "";
});

recordForm.addEventListener("submit", upsertRecord);

searchInput.addEventListener("input", renderRecords);

modal.addEventListener("click", (event) => {
  if (event.target.dataset.close === "true") {
    closeModal();
  }
});

recordsBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const { action, id } = button.dataset;

  if (action === "edit") {
    const record = records.find((item) => item.id === id);
    openModal(record);
  }

  if (action === "delete") {
    deleteRecord(id);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modal.classList.contains("hidden")) {
    closeModal();
  }
});

renderRecords();
