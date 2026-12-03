import { useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/useAuth";
import Layout from "../components/Layout";
import { money, toDate, statusLabel } from "../utils/format";
import { ContactRound, Plus, Search, Pencil, Trash2, History, X, Crown } from "lucide-react";
import Swal from "sweetalert2";

const PHONE_PATTERN = /^0\d{9}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VIP_SPENT = 2000000; // khách đã chi từ 2 triệu trở lên được gắn nhãn VIP

const emptyCustomer = { name: "", phone: "", email: "", address: "", note: "" };

function Customers() {
  const { can } = useAuth();
  const canDelete = can("customers.delete");

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyCustomer);
  const [saving, setSaving] = useState(false);

  // Lịch sử mua hàng
  const [historyFor, setHistoryFor] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "customers"),
      (snapshot) => {
        const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        data.sort((a, b) => Number(b.totalSpent || 0) - Number(a.totalSpent || 0));
        setCustomers(data);
        setLoading(false);
      },
      (error) => {
        console.error(error);
        setLoading(false);
        Swal.fire("Lỗi tải dữ liệu", "Không thể tải danh sách khách hàng.", "error");
      }
    );
    return () => unsubscribe();
  }, []);

  const keyword = search.trim().toLowerCase();
  const filtered = customers.filter((c) =>
    `${c.name || ""} ${c.phone || ""} ${c.email || ""}`.toLowerCase().includes(keyword)
  );

  const totalSpentAll = customers.reduce((sum, c) => sum + Number(c.totalSpent || 0), 0);
  const vipCount = customers.filter((c) => Number(c.totalSpent || 0) >= VIP_SPENT).length;

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyCustomer);
  };

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyCustomer);
    setShowForm(true);
  };

  const openEdit = (customer) => {
    setEditingId(customer.id);
    setForm({
      name: customer.name || "",
      phone: customer.phone || "",
      email: customer.email || "",
      address: customer.address || "",
      note: customer.note || "",
    });
    setShowForm(true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();

    const data = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim().toLowerCase(),
      address: form.address.trim(),
      note: form.note.trim(),
    };

    if (!data.name) {
      Swal.fire("Thiếu thông tin", "Vui lòng nhập họ tên khách hàng.", "warning");
      return;
    }
    if (!PHONE_PATTERN.test(data.phone)) {
      Swal.fire("Số điện thoại không hợp lệ", "Số điện thoại phải có 10 số và bắt đầu bằng 0.", "warning");
      return;
    }
    if (data.email && !EMAIL_PATTERN.test(data.email)) {
      Swal.fire("Email không hợp lệ", "Vui lòng kiểm tra lại địa chỉ email.", "warning");
      return;
    }
    if (customers.some((c) => c.phone === data.phone && c.id !== editingId)) {
      Swal.fire("Trùng số điện thoại", "Đã có khách hàng dùng số điện thoại này.", "warning");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateDoc(doc(db, "customers", editingId), { ...data, updatedAt: serverTimestamp() });
      } else {
        await addDoc(collection(db, "customers"), {
          ...data,
          orderCount: 0,
          totalSpent: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      Swal.fire({
        icon: "success",
        title: editingId ? "Đã cập nhật khách hàng" : "Đã thêm khách hàng",
        timer: 1300,
        showConfirmButton: false,
      });
      closeForm();
    } catch (error) {
      console.error(error);
      Swal.fire("Lỗi", "Không thể lưu khách hàng.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (customer) => {
    if (!canDelete) return;

    const result = await Swal.fire({
      title: "Xóa khách hàng?",
      text:
        customer.orderCount > 0
          ? `"${customer.name}" đã có ${customer.orderCount} đơn. Các đơn cũ vẫn được giữ (lưu sẵn tên khách), nhưng sẽ không xem lịch sử theo khách được nữa.`
          : `Bạn có chắc muốn xóa "${customer.name}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Xóa",
      cancelButtonText: "Hủy",
      confirmButtonColor: "#B86643",
    });
    if (!result.isConfirmed) return;

    try {
      await deleteDoc(doc(db, "customers", customer.id));
      Swal.fire({ icon: "success", title: "Đã xóa khách hàng", timer: 1300, showConfirmButton: false });
    } catch (error) {
      console.error(error);
      Swal.fire("Lỗi", "Không thể xóa khách hàng.", "error");
    }
  };

  const openHistory = async (customer) => {
    setHistoryFor(customer);
    setHistory([]);
    setHistoryLoading(true);
    try {
      // Không dùng orderBy ở đây để khỏi phải tạo Composite Index; sắp xếp phía trình duyệt
      const snap = await getDocs(query(collection(db, "orders"), where("customerId", "==", customer.id)));
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      data.sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0));
      setHistory(data);
    } catch (error) {
      console.error(error);
      Swal.fire("Lỗi", "Không thể tải lịch sử mua hàng.", "error");
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <Layout>
      <section className="module-page customers-page">
        <div className="page-toolbar">
          <div className="employee-summary-grid compact">
            <div className="employee-summary-card">
              <ContactRound size={23} />
              <div>
                <span>Tổng khách hàng</span>
                <b>{customers.length}</b>
              </div>
            </div>
            <div className="employee-summary-card">
              <Crown size={23} />
              <div>
                <span>Khách VIP</span>
                <b>{vipCount}</b>
              </div>
            </div>
            {can("revenue.view") && (
              <div className="employee-summary-card">
                <History size={23} />
                <div>
                  <span>Tổng chi tiêu</span>
                  <b>{money(totalSpentAll)}</b>
                </div>
              </div>
            )}
          </div>

          <button type="button" className="add-product-btn" onClick={openAdd}>
            <Plus size={18} />
            Thêm khách hàng
          </button>
        </div>

        <div className="employee-toolbar">
          <div className="module-search">
            <Search size={17} />
            <input
              placeholder="Tìm theo tên, số điện thoại hoặc email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Tìm khách hàng"
            />
          </div>
        </div>

        <div className="table-wrap">
          <table className="mobile-cards employees-table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Số điện thoại</th>
                <th>Email</th>
                <th>Số đơn</th>
                <th>Đã chi tiêu</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="empty-cell">Đang tải dữ liệu...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty-cell">
                    <ContactRound size={30} />
                    <b>{search ? "Không tìm thấy khách hàng" : "Chưa có khách hàng nào"}</b>
                    <div>{search ? "Thử từ khóa khác." : "Nhấn Thêm khách hàng, hoặc thêm nhanh ở trang Bán hàng."}</div>
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Khách hàng" className="cell-main">
                      <div className="employee-name-cell">
                        <div className="employee-avatar">{(c.name || "K").charAt(0).toUpperCase()}</div>
                        <div>
                          <b>{c.name}</b>
                          {Number(c.totalSpent || 0) >= VIP_SPENT && <span className="vip-tag">VIP</span>}
                          {c.address && <small className="cell-sub">{c.address}</small>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Điện thoại">{c.phone}</td>
                    <td data-label="Email">{c.email || "—"}</td>
                    <td data-label="Số đơn">{c.orderCount || 0}</td>
                    <td data-label="Đã chi tiêu" className="price-text">{money(c.totalSpent)}</td>
                    <td data-label="Thao tác" className="cell-actions">
                      <div className="product-actions">
                        <button type="button" title="Lịch sử mua hàng" aria-label="Lịch sử" onClick={() => openHistory(c)}>
                          <History size={16} />
                        </button>
                        <button type="button" title="Sửa" aria-label="Sửa" onClick={() => openEdit(c)}>
                          <Pencil size={16} />
                        </button>
                        {canDelete && (
                          <button type="button" title="Xóa" aria-label="Xóa" onClick={() => handleDelete(c)}>
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ===== Form thêm / sửa ===== */}
      {showForm && (
        <div className="product-modal-overlay" onClick={closeForm}>
          <div className="product-modal" onClick={(e) => e.stopPropagation()}>
            <div className="product-modal-header">
              <div>
                <h2>{editingId ? "Cập nhật khách hàng" : "Thêm khách hàng"}</h2>
                <p>Thông tin liên hệ của khách</p>
              </div>
              <button type="button" onClick={closeForm} aria-label="Đóng">
                <X />
              </button>
            </div>
            <form onSubmit={handleSave}>
              <div className="product-form-grid">
                <label>
                  Họ tên *
                  <input name="name" value={form.name} onChange={handleChange} placeholder="Nguyễn Văn A" autoFocus />
                </label>
                <label>
                  Số điện thoại *
                  <input name="phone" value={form.phone} onChange={handleChange} placeholder="0912345678" maxLength={10} />
                </label>
                <label>
                  Email
                  <input name="email" type="email" value={form.email} onChange={handleChange} placeholder="email@vidu.com" />
                </label>
                <label>
                  Địa chỉ
                  <input name="address" value={form.address} onChange={handleChange} placeholder="Số nhà, đường, phường..." />
                </label>
                <label className="product-form-full">
                  Ghi chú
                  <input name="note" value={form.note} onChange={handleChange} placeholder="VD: thích trà ít đường" />
                </label>
              </div>
              <div className="product-modal-footer">
                <button type="button" className="cancel-product-btn" onClick={closeForm}>Hủy</button>
                <button type="submit" className="save-product-btn" disabled={saving}>
                  {saving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm khách hàng"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== Lịch sử mua hàng ===== */}
      {historyFor && (
        <div className="modal-backdrop" onClick={() => setHistoryFor(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="order-detail-heading">
              <div>
                <h2>Lịch sử mua hàng</h2>
                <p>{historyFor.name} · {historyFor.phone}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setHistoryFor(null)} aria-label="Đóng">
                <X size={18} />
              </button>
            </div>

            <div className="order-detail-items history-list">
              {historyLoading ? (
                <p className="muted-note">Đang tải...</p>
              ) : history.length === 0 ? (
                <p className="muted-note">Khách hàng chưa có đơn hàng nào.</p>
              ) : (
                history.map((order) => (
                  <div className="order-detail-item" key={order.id}>
                    <div>
                      <b>{order.orderCode || order.id.slice(0, 8).toUpperCase()}</b>
                      <small>
                        {toDate(order.createdAt)?.toLocaleString("vi-VN") || "—"} · {statusLabel(order.status)}
                      </small>
                    </div>
                    <strong>{money(order.total)}</strong>
                  </div>
                ))
              )}
            </div>

            {historyFor.note && <div className="cancel-note neutral">Ghi chú: {historyFor.note}</div>}

            <div className="modal-actions">
              <button type="button" className="primary-btn" onClick={() => setHistoryFor(null)}>Đóng</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

export default Customers;
