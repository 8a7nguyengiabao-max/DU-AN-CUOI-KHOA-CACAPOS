import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";

// Khung chung cho mọi trang sau đăng nhập.
// Màn hình ≤ 1024px: sidebar ẩn đi, bấm nút ☰ trên Header để mở dạng ngăn kéo.
function Layout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Chuyển trang thì tự đóng menu
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Phím Esc đóng menu; khóa cuộn trang phía sau khi menu đang mở
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <div className="dashboard">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div
        className={`sidebar-backdrop${menuOpen ? " show" : ""}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />
      <main className="main-content">
        <Header onMenuClick={() => setMenuOpen(true)} />
        {children}
      </main>
    </div>
  );
}

export default Layout;
