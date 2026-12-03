import { Navigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";

// Lớp bảo vệ thứ 2 (chặn ĐƯỜNG DẪN):
//   <ProtectedRoute permission="employees.manage"> ... </ProtectedRoute>
// Không truyền permission = chỉ cần đăng nhập hợp lệ.
function ProtectedRoute({ children, permission }) {
  const { user, hasValidRole, can, loading } = useAuth();

  if (loading) {
    return <div className="page-loading">Đang kiểm tra tài khoản...</div>;
  }

  // Chưa đăng nhập, chưa xác minh email, không có hồ sơ hoặc bị khóa
  if (!user || !hasValidRole) {
    return <Navigate to="/login" replace />;
  }

  // Đăng nhập rồi nhưng không đủ quyền vào trang này
  if (permission && !can(permission)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default ProtectedRoute;
