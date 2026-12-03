import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/useAuth";
import Layout from "../components/Layout";
import { Search, ShieldCheck, UserRound, Users, RefreshCw, Lock, LockOpen } from "lucide-react";
import { normalizeRole, roleName } from "../utils/format";
import { ROLES } from "../utils/permissions";
import Swal from "sweetalert2";

// Route /employees đã được bọc <ProtectedRoute permission="employees.manage">,
// nên khi vào được trang này chắc chắn là Admin đã đăng nhập.
export default function Employees() {
  const { user } = useAuth();

  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        const data = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
          role: normalizeRole(item.data().role),
        }));
        // Admin lên trước, sau đó theo tên
        data.sort(
          (a, b) =>
            (a.role === "admin" ? 0 : 1) - (b.role === "admin" ? 0 : 1) ||
            String(a.name || "").localeCompare(String(b.name || ""), "vi")
        );
        setEmployees(data);
        setLoading(false);
      },
      (error) => {
        console.error(error);
        setLoading(false);
        Swal.fire("Lỗi tải dữ liệu", "Không thể tải danh sách nhân viên.", "error");
      }
    );

    return () => unsubscribe();
  }, []);

  const keyword = search.trim().toLowerCase();
  const filteredEmployees = employees.filter((employee) =>
    `${employee.name || employee.displayName || ""} ${employee.email || ""} ${employee.phone || ""}`
      .toLowerCase()
      .includes(keyword)
  );

  const adminCount = employees.filter((item) => item.role === ROLES.ADMIN).length;
  const lockedCount = employees.filter((item) => item.role === ROLES.LOCKED).length;
  const staffCount = employees.length - adminCount - lockedCount;

  // Đổi vai trò: staff <-> admin, hoặc khóa / mở khóa (locked)
  const setRole = async (employee, newRole) => {
    if (employee.id === user?.uid) {
      Swal.fire("Không thể thay đổi", "Bạn không thể tự thay đổi quyền của chính mình.", "warning");
      return;
    }

    if (employee.role === ROLES.ADMIN && newRole !== ROLES.ADMIN && adminCount <= 1) {
      Swal.fire("Không thể thay đổi", "Hệ thống phải còn ít nhất 1 Quản trị viên.", "warning");
      return;
    }

    const messages = {
      [ROLES.ADMIN]: "sẽ được nâng lên Quản trị viên (toàn quyền hệ thống).",
      [ROLES.STAFF]:
        employee.role === ROLES.LOCKED
          ? "sẽ được mở khóa và trở lại làm Nhân viên."
          : "sẽ bị hạ xuống Nhân viên.",
      [ROLES.LOCKED]: "sẽ bị khóa và đăng xuất ngay, không thể đăng nhập cho tới khi được mở khóa.",
    };

    const result = await Swal.fire({
      title: "Xác nhận thay đổi?",
      text: `Tài khoản ${employee.email} ${messages[newRole]}`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Xác nhận",
      cancelButtonText: "Hủy",
      confirmButtonColor: "#B86643",
    });

    if (!result.isConfirmed) return;

    try {
      await updateDoc(doc(db, "users", employee.id), { role: newRole });
      Swal.fire({ icon: "success", title: "Cập nhật thành công", timer: 1300, showConfirmButton: false });
    } catch (error) {
      console.error(error);
      Swal.fire("Không thể cập nhật", "Vui lòng kiểm tra quyền truy cập Firestore.", "error");
    }
  };

  return (
    <Layout>
      <section className="module-page employees-page">
        <div className="employee-summary-grid">
          <div className="employee-summary-card">
            <Users size={23} />
            <div>
              <span>Tổng tài khoản</span>
              <b>{employees.length}</b>
            </div>
          </div>
          <div className="employee-summary-card">
            <ShieldCheck size={23} />
            <div>
              <span>Quản trị viên</span>
              <b>{adminCount}</b>
            </div>
          </div>
          <div className="employee-summary-card">
            <UserRound size={23} />
            <div>
              <span>Nhân viên</span>
              <b>{staffCount}</b>
            </div>
          </div>
          <div className="employee-summary-card">
            <Lock size={23} />
            <div>
              <span>Đã khóa</span>
              <b>{lockedCount}</b>
            </div>
          </div>
        </div>

        <div className="employee-toolbar">
          <div className="module-search">
            <Search size={17} />
            <input
              placeholder="Tìm theo tên, email hoặc số điện thoại..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Tìm nhân viên"
            />
          </div>
        </div>

        <div className="table-wrap">
          <table className="mobile-cards employees-table">
            <thead>
              <tr>
                <th>Nhân viên</th>
                <th>Email</th>
                <th>Số điện thoại</th>
                <th>Vai trò</th>
                <th>Quyền hạn</th>
                <th>Thao tác</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="empty-cell">Đang tải danh sách nhân viên...</td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty-cell">Không tìm thấy tài khoản nhân viên.</td>
                </tr>
              ) : (
                filteredEmployees.map((employee) => {
                  const admin = employee.role === ROLES.ADMIN;
                  const locked = employee.role === ROLES.LOCKED;
                  const isMe = employee.id === user?.uid;
                  const displayName = employee.name || employee.displayName || "Chưa cập nhật";

                  return (
                    <tr key={employee.id} className={locked ? "row-locked" : undefined}>
                      <td data-label="Nhân viên" className="cell-main">
                        <div className="employee-name-cell">
                          <div className="employee-avatar">
                            {(employee.name || employee.email || "U").charAt(0).toUpperCase()}
                          </div>
                          <b>
                            {displayName}
                            {isMe && <small className="me-tag"> (bạn)</small>}
                          </b>
                        </div>
                      </td>
                      <td data-label="Email">{employee.email || "—"}</td>
                      <td data-label="Điện thoại">{employee.phone || "—"}</td>
                      <td data-label="Vai trò">
                        <span className={`employee-role ${employee.role || "staff"}`}>
                          {roleName(employee.role)}
                        </span>
                      </td>
                      <td data-label="Quyền hạn">
                        {admin
                          ? "Toàn quyền hệ thống"
                          : locked
                            ? "Không thể đăng nhập"
                            : "Bán hàng và nghiệp vụ"}
                      </td>
                      <td data-label="Thao tác" className="cell-actions">
                        {isMe ? (
                          <span className="muted-note-inline">Tài khoản của bạn</span>
                        ) : (
                          <div className="employee-actions">
                            {!locked && (
                              <button
                                type="button"
                                className="change-role-btn"
                                onClick={() => setRole(employee, admin ? ROLES.STAFF : ROLES.ADMIN)}
                              >
                                <RefreshCw size={15} />
                                {admin ? "Hạ quyền" : "Nâng quyền"}
                              </button>
                            )}
                            <button
                              type="button"
                              className={`change-role-btn${locked ? "" : " danger"}`}
                              onClick={() => setRole(employee, locked ? ROLES.STAFF : ROLES.LOCKED)}
                            >
                              {locked ? <LockOpen size={15} /> : <Lock size={15} />}
                              {locked ? "Mở khóa" : "Khóa"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  );
}
