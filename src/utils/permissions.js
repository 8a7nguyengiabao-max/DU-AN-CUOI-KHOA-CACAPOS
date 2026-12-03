// ============================================================
//  BẢNG PHÂN QUYỀN – NƠI DUY NHẤT quyết định ai được làm gì
// ============================================================
// Muốn đổi quyền: chỉ sửa ở đây (giao diện) + firestore.rules (server).
// Hai nơi phải khớp nhau: file này để ẨN/HIỆN nút, Rules để CHẶN THẬT.

export const ROLES = {
  ADMIN: "admin",
  STAFF: "staff",
  LOCKED: "locked", // tài khoản bị Admin khóa
};

// Vai trò được phép đăng nhập vào hệ thống
export const ACTIVE_ROLES = [ROLES.ADMIN, ROLES.STAFF];

export const PERMISSIONS = {
  // Tổng quan
  "dashboard.view": [ROLES.ADMIN, ROLES.STAFF],
  "revenue.view": [ROLES.ADMIN], // doanh thu, lợi nhuận

  // Bán hàng
  "sales.create": [ROLES.ADMIN, ROLES.STAFF],

  // Sản phẩm & danh mục
  "products.manage": [ROLES.ADMIN, ROLES.STAFF], // thêm, sửa
  "products.delete": [ROLES.ADMIN],
  "categories.manage": [ROLES.ADMIN, ROLES.STAFF],
  "categories.delete": [ROLES.ADMIN],

  // Đơn hàng
  "orders.view": [ROLES.ADMIN, ROLES.STAFF],
  "orders.cancel": [ROLES.ADMIN], // hủy đơn + hoàn kho

  // Khách hàng
  "customers.manage": [ROLES.ADMIN, ROLES.STAFF],
  "customers.delete": [ROLES.ADMIN],

  // Nhân viên & cài đặt
  "employees.manage": [ROLES.ADMIN],
  "settings.store": [ROLES.ADMIN], // thông tin cửa hàng
  "settings.account": [ROLES.ADMIN, ROLES.STAFF], // hồ sơ & mật khẩu của chính mình
};

export function hasPermission(role, permission) {
  return (PERMISSIONS[permission] || []).includes(role);
}
