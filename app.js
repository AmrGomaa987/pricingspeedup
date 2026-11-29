const API_BASE = "/api";

const recordsBody = document.getElementById("recordsBody");
const emptyState = document.getElementById("emptyState");
const companiesCount = document.getElementById("companiesCount");
const totalPrice = document.getElementById("totalPrice");
const searchInput = document.getElementById("searchInput");
const modal = document.getElementById("modal");
const modalTitle = document.getElementById("modalTitle");
const recordForm = document.getElementById("recordForm");
const excelFileInput = document.getElementById("excelFileInput");

const fields = {
  id: document.getElementById("recordId"),
  company: document.getElementById("company"),
  link: document.getElementById("link"),
  phone: document.getElementById("phone"),
  service: document.getElementById("service"),
  price: document.getElementById("price"),
};

let records = [];

function formatPrice(value) {
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)} ج.م`;
}

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  if (!response.ok) {
    let message = "حصل خطأ أثناء الاتصال بقاعدة بيانات Excel";
    try {
      const data = await response.json();
      if (data.error) {
        message = data.error;
      }
    } catch (error) {
      // ignore parse errors
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

async function loadRecords() {
  records = await api("/records");
  renderRecords();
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

async function upsertRecord(event) {
  event.preventDefault();

  const payload = {
    company: fields.company.value.trim(),
    link: fields.link.value.trim(),
    phone: fields.phone.value.trim(),
    service: fields.service.value.trim(),
    price: Number(fields.price.value || 0),
  };

  try {
    if (fields.id.value) {
      records = await api(`/records/${fields.id.value}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } else {
      records = await api("/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }

    closeModal();
    renderRecords();
  } catch (error) {
    window.alert(error.message);
  }
}

async function deleteRecord(id) {
  const record = records.find((item) => String(item.id) === String(id));
  if (!record) {
    return;
  }

  const confirmed = window.confirm(`هل تريد حذف عرض "${record.company}"؟`);
  if (!confirmed) {
    return;
  }

  try {
    records = await api(`/records/${id}`, { method: "DELETE" });
    renderRecords();
  } catch (error) {
    window.alert(error.message);
  }
}

function exportToExcel() {
  window.location.href = `${API_BASE}/export`;
}

async function importFromExcel(file) {
  if (records.length > 0) {
    const confirmed = window.confirm(
      "هيتبدل بيانات ملف Excel داخل المشروع ببيانات الملف المختار. هل تريد المتابعة؟"
    );
    if (!confirmed) {
      return;
    }
  }

  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await fetch(`${API_BASE}/import`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "فشل استيراد الملف");
    }

    records = await response.json();
    searchInput.value = "";
    renderRecords();
    window.alert(`تم حفظ ${records.length} صف داخل data/quotes.xlsx`);
  } catch (error) {
    window.alert(error.message);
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
    const record = records.find((item) => String(item.id) === String(id));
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

loadRecords().catch((error) => {
  emptyState.classList.remove("hidden");
  document.querySelector(".table-wrap").classList.add("hidden");
  emptyState.querySelector("h2").textContent = "تعذر تحميل قاعدة البيانات";
  emptyState.querySelector("p").textContent =
    "شغّل السيرفر بالأمر: python3 server.py ثم افتح http://127.0.0.1:4173";
  window.alert(error.message);
});
