import { Menu, UserCircle } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { roleName } from "../utils/format";

// Tiêu đề trang chỉ hiển thị ở Header (trước đây bị lặp lại trong từng trang).
const pageTitles = {
  "/dashboard": ["Tổng quan", "Chào mừng bạn đến với hệ thống quản lý bán hàng"],
  "/products": ["Quản lý sản phẩm", "Quản lý danh sách hàng hóa và tồn kho của cửa hàng"],
  "/categories": ["Quản lý danh mục", "Phân loại sản phẩm theo từng nhóm hàng hóa"],
  "/orders": ["Quản lý đơn hàng", "Theo dõi, tra cứu và xem chi tiết các đơn bán hàng"],
  "/employees": ["Quản lý nhân viên", "Quản lý tài khoản và phân quyền sử dụng hệ thống"],
  "/sales": ["Bán hàng", "Chọn sản phẩm, thanh toán và in hóa đơn"],
  "/customers": ["Quản lý khách hàng", "Thông tin và lịch sử mua hàng của khách"],
  "/settings": ["Cài đặt", "Thông tin cửa hàng và tài khoản cá nhân"],
};

function Header({ onMenuClick }) {
  const location = useLocation();
  const { displayName, role } = useAuth();

  const [title, subtitle] = pageTitles[location.pathname] || [
    "CACAPOS",
    "Hệ thống quản lý bán hàng",
  ];

  return (
    <header className="header">
      <div className="header-left">
        <button type="button" className="menu-toggle" onClick={onMenuClick} aria-label="Mở menu">
          <Menu size={20} />
        </button>
        <div className="header-title">
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>

      <div className="header-right">
        <div className="admin-info" title={`${displayName} · ${roleName(role)}`}>
          <UserCircle size={30} />
          <div>
            <strong>{displayName}</strong>
            <span>{roleName(role)}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
