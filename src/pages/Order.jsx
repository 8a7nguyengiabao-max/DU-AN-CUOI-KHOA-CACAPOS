import { useEffect, useMemo, useState } from "react";
import { collection, doc, increment, onSnapshot, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/useAuth";
import Layout from "../components/Layout";
import { Search, ClipboardList, Eye, X, CalendarDays, Package, UserRound, Clock3, Printer, Ban, BadgeCheck, Wallet } from "lucide-react";
import { money, toDate, statusLabel, isCompleted } from "../utils/format";
import { printReceipt, paymentLabel } from "../utils/receipt";
import { useStoreSettings } from "../utils/useStoreSettings";
import Swal from "sweetalert2";

const statusClass = (status) => {
  const label = statusLabel(status);
  if (label === "Hoàn thành") return "order-status completed";
  if (label === "Đã hủy") return "order-status cancelled";
  return "order-status pending";
};

const orderCode = (order) => order.orderCode || order.id.slice(0, 8).toUpperCase();

const itemCount = (order) =>
  (order.items || []).reduce((sum, item) => sum + Number(item.qty || 0), 0);

export default function Orders() {
  const { user, displayName, can } = useAuth();
  const canSeeRevenue = can("revenue.view");
  const canCancel = can("orders.cancel");
  const store = useStoreSettings();
  const [cancelling, setCancelling] = useState(false);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDateValue, setToDateValue] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "orders"),
      (snapshot) => {
        const data = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
        data.sort(
          (a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0)
        );
        setRows(data);
        setLoading(false);
      },
      (error) => {
        console.error("Lỗi tải đơn hàng:", error);
        setLoading(false);
        Swal.fire("Không tải được đơn hàng", "Vui lòng kiểm tra kết nối hoặc quyền truy cập.", "error");
      }
    );

    return () => unsubscribe();
  }, []);

  // Đóng modal bằng phím Esc
  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const filtered = useMemo(() => {
    const text = keyword.trim().toLowerCase();
    const from = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const to = toDateValue ? new Date(`${toDateValue}T23:59:59`) : null;

    return rows.filter((order) => {
      const date = toDate(order.createdAt);
      const matchText =
        orderCode(order).toLowerCase().includes(text) ||
        String(order.customerName || "Khách lẻ").toLowerCase().includes(text);
      const matchStatus = status === "all" || statusLabel(order.status) === status;
      const matchFrom = !from || (date && date >= from);
      const matchTo = !to || (date && date <= to);
      return matchText && matchStatus && matchFrom && matchTo;
    });
  }, [rows, keyword, status, fromDate, toDateValue]);

  // Đơn đang mở trong modal luôn lấy bản mới nhất (vd: vừa bị hủy)
  const selectedOrder = selected ? rows.find((o) => o.id === selected.id) || selected : null;

  // HỦY ĐƠN + HOÀN KHO (chỉ Admin) – dùng transaction như lúc bán
  const cancelOrder = async (order) => {
    const { value: reason, isConfirmed } = await Swal.fire({
      title: `Hủy đơn ${orderCode(order)}?`,
      text: "Số lượng sản phẩm sẽ được cộng trả lại kho. Thao tác này không thể hoàn tác.",
      input: "text",
      inputPlaceholder: "Lý do hủy (bắt buộc)",
      inputValidator: (value) => (!value?.trim() ? "Vui lòng nhập lý do hủy" : undefined),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Hủy đơn",
      cancelButtonText: "Không",
      confirmButtonColor: "#c0392b",
    });
    if (!isConfirmed) return;

    setCancelling(true);
    try {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, "orders", order.id);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error("Đơn hàng không còn tồn tại.");
        const data = orderSnap.data();
        if (statusLabel(data.status) === "Đã hủy") throw new Error("Đơn này đã được hủy trước đó.");

        const items = (data.items || []).filter((item) => item.productId);
        const productSnaps = await Promise.all(items.map((item) => tx.get(doc(db, "products", item.productId))));
        const customerSnap = data.customerId ? await tx.get(doc(db, "customers", data.customerId)) : null;

        productSnaps.forEach((snap, index) => {
          if (snap.exists()) {
            tx.update(snap.ref, { stock: increment(Number(items[index].qty || 0)), updatedAt: serverTimestamp() });
          }
        });

        if (customerSnap?.exists() && isCompleted(data.status)) {
          tx.update(customerSnap.ref, {
            orderCount: increment(-1),
            totalSpent: increment(-Number(data.total || 0)),
            updatedAt: serverTimestamp(),
          });
        }

        tx.update(orderRef, {
          status: "cancelled",
          cancelReason: reason.trim(),
          cancelledAt: serverTimestamp(),
          cancelledBy: user.uid,
          cancelledByName: displayName,
        });
      });

      Swal.fire({ icon: "success", title: "Đã hủy đơn và hoàn kho", timer: 1500, showConfirmButton: false });
    } catch (error) {
      console.error("Lỗi hủy đơn:", error);
      Swal.fire("Không thể hủy đơn", error.code === "permission-denied" ? "Bạn không có quyền hủy đơn." : error.message, "error");
    } finally {
      setCancelling(false);
    }
  };

  const handlePrint = (order) => {
    if (!printReceipt(order, store)) {
      Swal.fire("Không mở được cửa sổ in", "Hãy cho phép trình duyệt mở cửa sổ bật lên (popup).", "warning");
    }
  };

  const completed = filtered.filter((order) => isCompleted(order.status));
  const totalRevenue = completed.reduce((sum, order) => sum + Number(order.total || 0), 0);

  const clearFilters = () => {
    setKeyword("");
    setStatus("all");
    setFromDate("");
    setToDateValue("");
  };

  return (
    <Layout>
      <section className="module-page orders-page">
        <div className="order-summary-grid">
          <div className="order-summary-card">
            <span>Tổng đơn hàng</span>
            <b>{filtered.length}</b>
            <small>Theo bộ lọc hiện tại (tất cả: {rows.length})</small>
          </div>

          <div className="order-summary-card">
            <span>Đơn hoàn thành</span>
            <b>{completed.length}</b>
            <small>Đã thanh toán thành công</small>
          </div>

          {canSeeRevenue && (
            <div className="order-summary-card">
              <span>Doanh thu đơn hoàn thành</span>
              <b>{money(totalRevenue)}</b>
              <small>Không tính đơn đang xử lý / đã hủy</small>
            </div>
          )}
        </div>

        <div className="order-filter-panel">
          <div className="module-search order-search">
            <Search size={17} />
            <input
              placeholder="Tìm mã đơn hoặc tên khách hàng..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              aria-label="Tìm đơn hàng"
            />
          </div>

          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái">
            <option value="all">Tất cả trạng thái</option>
            <option value="Hoàn thành">Hoàn thành</option>
            <option value="Đang xử lý">Đang xử lý</option>
            <option value="Đã hủy">Đã hủy</option>
          </select>

          <label>
            <CalendarDays size={15} />
            <input
              aria-label="Từ ngày"
              type="date"
              value={fromDate}
              max={toDateValue || undefined}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>

          <label>
            <CalendarDays size={15} />
            <input
              aria-label="Đến ngày"
              type="date"
              value={toDateValue}
              min={fromDate || undefined}
              onChange={(e) => setToDateValue(e.target.value)}
            />
          </label>

          <button type="button" className="clear-filter-btn" onClick={clearFilters}>
            Xóa lọc
          </button>
        </div>

        <div className="table-wrap">
          <table className="mobile-cards orders-table">
            <thead>
              <tr>
                <th>Mã đơn hàng</th>
                <th>Ngày tạo</th>
                <th>Khách hàng</th>
                <th>Sản phẩm</th>
                <th>Tổng thanh toán</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="empty-cell">Đang tải dữ liệu...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="7" className="empty-cell">
                    <ClipboardList size={30} />
                    <b>{rows.length ? "Không tìm thấy đơn hàng" : "Chưa có đơn hàng nào"}</b>
                    <div>{rows.length ? "Thử thay đổi từ khóa hoặc bộ lọc." : "Đơn hàng sẽ xuất hiện khi được tạo."}</div>
                  </td>
                </tr>
              ) : (
                filtered.map((order) => (
                  <tr key={order.id}>
                    <td data-label="Mã đơn" className="cell-main"><b>{orderCode(order)}</b></td>
                    <td data-label="Ngày tạo">{toDate(order.createdAt)?.toLocaleString("vi-VN") || "—"}</td>
                    <td data-label="Khách hàng">{order.customerName || "Khách lẻ"}</td>
                    <td data-label="Sản phẩm">{itemCount(order)} sản phẩm</td>
                    <td data-label="Tổng tiền" className="price-text">{money(order.total)}</td>
                    <td data-label="Trạng thái">
                      <span className={statusClass(order.status)}>{statusLabel(order.status)}</span>
                    </td>
                    <td data-label="Thao tác" className="cell-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        title="Xem chi tiết"
                        aria-label="Xem chi tiết"
                        onClick={() => setSelected(order)}
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedOrder && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div
            className="modal-card order-detail-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="order-detail-heading">
              <div>
                <h2>Chi tiết đơn hàng</h2>
                <p>{orderCode(selectedOrder)}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelected(null)} aria-label="Đóng">
                <X size={18} />
              </button>
            </div>

            <div className="order-detail-meta">
              <div>
                <UserRound size={17} />
                <span>
                  <small>Khách hàng</small>
                  <b>{selectedOrder.customerName || "Khách lẻ"}</b>
                </span>
              </div>
              <div>
                <Clock3 size={17} />
                <span>
                  <small>Thời gian tạo</small>
                  <b>{toDate(selectedOrder.createdAt)?.toLocaleString("vi-VN") || "—"}</b>
                </span>
              </div>
              <div>
                <ClipboardList size={17} />
                <span>
                  <small>Trạng thái</small>
                  <b>{statusLabel(selectedOrder.status)}</b>
                </span>
              </div>
              <div>
                <BadgeCheck size={17} />
                <span>
                  <small>Nhân viên bán</small>
                  <b>{selectedOrder.staffName || "—"}</b>
                </span>
              </div>
              <div>
                <Wallet size={17} />
                <span>
                  <small>Thanh toán</small>
                  <b>{paymentLabel(selectedOrder.paymentMethod)}</b>
                </span>
              </div>
            </div>

            {statusLabel(selectedOrder.status) === "Đã hủy" && (
              <div className="cancel-note">
                Đã hủy bởi <b>{selectedOrder.cancelledByName || "Quản trị viên"}</b>
                {selectedOrder.cancelReason ? ` – Lý do: ${selectedOrder.cancelReason}` : ""}
              </div>
            )}

            <h3 className="order-items-title">
              <Package size={17} />
              Sản phẩm trong đơn
            </h3>

            <div className="order-detail-items">
              {(selectedOrder.items || []).map((item, index) => (
                <div className="order-detail-item" key={`${item.productId || item.code || item.name}-${index}`}>
                  <div>
                    <b>{item.name || "Sản phẩm"}</b>
                    <small>
                      {item.code ? `${item.code} · ` : ""}
                      {money(item.price)} × {item.qty || 0}
                    </small>
                  </div>
                  <strong>
                    {money(item.subtotal ?? Number(item.price || 0) * Number(item.qty || 0))}
                  </strong>
                </div>
              ))}

              {!selectedOrder.items?.length && (
                <p className="muted-note">Đơn hàng không có thông tin sản phẩm.</p>
              )}
            </div>

            {selectedOrder.discount > 0 && (
              <div className="order-detail-line">
                <span>Tạm tính {money(selectedOrder.subtotal)} · Giảm giá</span>
                <b>-{money(selectedOrder.discount)}</b>
              </div>
            )}

            <div className="order-detail-total">
              <span>Tổng thanh toán</span>
              <b>{money(selectedOrder.total)}</b>
            </div>

            <div className="modal-actions">
              {canCancel && statusLabel(selectedOrder.status) !== "Đã hủy" && (
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => cancelOrder(selectedOrder)}
                  disabled={cancelling}
                >
                  <Ban size={16} />
                  {cancelling ? "Đang hủy..." : "Hủy đơn"}
                </button>
              )}
              <button type="button" className="secondary-btn" onClick={() => handlePrint(selectedOrder)}>
                <Printer size={16} />
                In hóa đơn
              </button>
              <button type="button" className="primary-btn" onClick={() => setSelected(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
