import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Tags,
  Users,
  ContactRound,
  ClipboardList,
  Settings,
  LogOut,
  X,
} from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import { useAuth } from "../context/useAuth";
import Swal from "sweetalert2";

function Sidebar({ open = false, onClose }) {
  const navigate = useNavigate();
  const { can } = useAuth();

  // Mỗi mục menu gắn với 1 quyền: không có quyền thì không hiện (lớp bảo vệ thứ 1)
  const menuItems = [
    { name: "Tổng quan", icon: LayoutDashboard, path: "/dashboard", permission: "dashboard.view" },
    { name: "Bán hàng", icon: ShoppingCart, path: "/sales", permission: "sales.create" },
    { name: "Sản phẩm", icon: Package, path: "/products", permission: "products.manage" },
    { name: "Danh mục", icon: Tags, path: "/categories", permission: "categories.manage" },
    { name: "Đơn hàng", icon: ClipboardList, path: "/orders", permission: "orders.view" },
    { name: "Khách hàng", icon: ContactRound, path: "/customers", permission: "customers.manage" },
    { name: "Nhân viên", icon: Users, path: "/employees", permission: "employees.manage" },
    { name: "Cài đặt", icon: Settings, path: "/settings", permission: "settings.account" },
  ].filter((item) => can(item.permission));

  const handleLogout = async () => {
    const result = await Swal.fire({
      title: "Đăng xuất?",
      text: "Bạn có chắc chắn muốn đăng xuất khỏi CACAPOS?",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Đăng xuất",
      cancelButtonText: "Hủy",
      confirmButtonColor: "#B86643",
    });

    if (!result.isConfirmed) return;

    try {
      await signOut(auth);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error(error);
      Swal.fire("Lỗi", "Không thể đăng xuất.", "error");
    }
  };

  return (
    <aside className={`sidebar${open ? " open" : ""}`}>
      <button type="button" className="sidebar-close" onClick={onClose} aria-label="Đóng menu">
        <X size={18} />
      </button>
      <div className="sidebar-logo">
        <h2>CACAPOS</h2>
        <p>Quản lý bán hàng</p>
      </div>

      <nav className="sidebar-menu">
        <p className="menu-title">MENU CHÍNH</p>

        {menuItems.map(({ name, icon: Icon, path }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) => `menu-item${isActive ? " active" : ""}`}
          >
            <Icon size={20} />
            <span>{name}</span>
          </NavLink>
        ))}
      </nav>

      <button type="button" className="sidebar-bottom" onClick={handleLogout}>
        <LogOut size={20} />
        <span>Đăng xuất</span>
      </button>
    </aside>
  );
}

export default Sidebar;
