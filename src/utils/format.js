// Các hàm dùng chung cho nhiều trang (trước đây mỗi trang tự viết lại).

export const money = (value) =>
  Number(value || 0).toLocaleString("vi-VN") + " ₫";

// Firestore Timestamp, chuỗi ngày hoặc Date -> Date (hoặc null)
export const toDate = (value) => {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// Chuẩn hóa trạng thái đơn hàng: chấp nhận cả tiếng Anh lẫn tiếng Việt.
// Đơn không có trạng thái được coi là "Hoàn thành".
const STATUS_LABELS = {
  completed: "Hoàn thành",
  pending: "Đang xử lý",
  cancelled: "Đã hủy",
  "Hoàn thành": "Hoàn thành",
  "Đang xử lý": "Đang xử lý",
  "Đã hủy": "Đã hủy",
};

export const statusLabel = (status) =>
  STATUS_LABELS[status] || status || "Hoàn thành";

export const isCompleted = (status) => statusLabel(status) === "Hoàn thành";

export const normalizeRole = (role) =>
  String(role || "").trim().toLowerCase();

export const roleName = (role) =>
  ({ admin: "Quản trị viên", staff: "Nhân viên", locked: "Đã khóa" }[role] || "Người dùng");
