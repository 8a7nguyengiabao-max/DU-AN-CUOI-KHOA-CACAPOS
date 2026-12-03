import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Wallet, ShoppingBag, Package, Users } from "lucide-react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/useAuth";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import SalesChart from "../components/SalesChart";
import { useStoreSettings } from "../utils/useStoreSettings";
import { money, toDate, statusLabel, isCompleted, roleName } from "../utils/format";

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function Dashboard() {
  const { displayName, role, can } = useAuth();
  const canSeeRevenue = can("revenue.view");
  const canSeeStaff = can("employees.manage");
  const { lowStockThreshold } = useStoreSettings();

  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [staffCount, setStaffCount] = useState(0);

  // Sản phẩm
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "products"),
      (snapshot) => setProducts(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (error) => console.error("Lỗi tải sản phẩm:", error)
    );
    return () => unsubscribe();
  }, []);

  // Đơn hàng: dùng chung cho số đơn, doanh thu, biểu đồ, đơn gần đây, bán chạy
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "orders"),
      (snapshot) => setOrders(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (error) => console.error("Lỗi tải đơn hàng:", error)
    );
    return () => unsubscribe();
  }, []);

  // Chỉ Admin được đọc danh sách users (theo Firestore Rules)
  useEffect(() => {
    if (!canSeeStaff) return undefined;

    const unsubscribe = onSnapshot(
      query(collection(db, "users"), where("role", "==", "staff")),
      (snapshot) => setStaffCount(snapshot.size),
      (error) => console.error("Lỗi lấy số nhân viên:", error)
    );
    return () => unsubscribe();
  }, [canSeeStaff]);

  const completedOrders = useMemo(
    () => orders.filter((order) => isCompleted(order.status)),
    [orders]
  );

  const revenue = completedOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);

  // Doanh thu 7 ngày gần nhất
  const chartData = useMemo(() => {
    const days = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 6; i >= 0; i -= 1) {
      const day = new Date(today);
      day.setDate(today.getDate() - i);
      days.push({
        key: day.toDateString(),
        label: `${WEEKDAYS[day.getDay()]} ${String(day.getDate()).padStart(2, "0")}/${String(day.getMonth() + 1).padStart(2, "0")}`,
        value: 0,
      });
    }

    completedOrders.forEach((order) => {
      const date = toDate(order.createdAt);
      if (!date) return;
      const target = days.find((d) => d.key === new Date(date).toDateString());
      if (target) target.value += Number(order.total || 0);
    });

    return days.map(({ label, value }) => ({ label, value }));
  }, [completedOrders]);

  const recentOrders = useMemo(
    () =>
      [...orders]
        .sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0))
        .slice(0, 5),
    [orders]
  );

  // Sản phẩm bán chạy: cộng số lượng trong các đơn hoàn thành
  const topProducts = useMemo(() => {
    const totals = {};
    completedOrders.forEach((order) => {
      (order.items || []).forEach((item) => {
        const key = item.productId || item.code || item.name;
        if (!key) return;
        totals[key] = totals[key] || { name: item.name || item.code || "Sản phẩm", qty: 0 };
        totals[key].qty += Number(item.qty || 0);
      });
    });
    return Object.values(totals)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [completedOrders]);

  const lowStock = products.filter((p) => Number(p.stock) <= Number(lowStockThreshold)).length;

  const statistics = [
    ...(canSeeRevenue
      ? [{ title: "Tổng doanh thu", value: revenue.toLocaleString("vi-VN"), unit: "đ", icon: Wallet }]
      : []),
    { title: "Đơn hàng", value: orders.length.toLocaleString("vi-VN"), icon: ShoppingBag },
    { title: "Sản phẩm", value: products.length.toLocaleString("vi-VN"), icon: Package },
    ...(canSeeStaff
      ? [{ title: "Nhân viên", value: staffCount.toLocaleString("vi-VN"), icon: Users }]
      : []),
  ];

  return (
    <Layout>
      <div className="dashboard-content">
        <div className="welcome-section">
          <h1>Xin chào, {displayName}!</h1>
          <p>
            Vai trò: {roleName(role)}
            {lowStock > 0 && ` · ${lowStock} sản phẩm sắp hết hàng`}
          </p>
        </div>

        <div className="stats-grid">
          {statistics.map((item) => (
            <StatCard key={item.title} {...item} />
          ))}
        </div>

        <div className="dashboard-grid">
          {canSeeRevenue ? (
            <SalesChart data={chartData} />
          ) : (
            <div className="content-card">
              <div className="card-heading">
                <div>
                  <h3>Doanh thu</h3>
                  <p>Chỉ Quản trị viên được xem doanh thu</p>
                </div>
              </div>
              <div className="empty-chart">
                <Wallet size={42} />
                <h3>Không có quyền xem</h3>
                <p>Liên hệ Quản trị viên nếu bạn cần số liệu này.</p>
              </div>
            </div>
          )}

          <div className="content-card">
            <div className="card-heading">
              <div>
                <h3>Đơn hàng gần đây</h3>
                <p>5 đơn hàng mới nhất</p>
              </div>
              <Link to="/orders" className="card-link">Xem tất cả</Link>
            </div>

            {recentOrders.length === 0 ? (
              <div className="empty-state">
                <ShoppingBag size={42} />
                <h3>Chưa có đơn hàng</h3>
                <p>Đơn hàng sẽ xuất hiện tại đây khi được tạo.</p>
              </div>
            ) : (
              <ul className="mini-list">
                {recentOrders.map((order) => (
                  <li key={order.id}>
                    <div>
                      <b>{order.orderCode || order.id.slice(0, 8).toUpperCase()}</b>
                      <small>
                        {order.customerName || "Khách lẻ"} ·{" "}
                        {toDate(order.createdAt)?.toLocaleDateString("vi-VN") || "—"}
                      </small>
                    </div>
                    <div className="mini-list-right">
                      <strong>{money(order.total)}</strong>
                      <small>{statusLabel(order.status)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="content-card inventory-card">
          <div className="card-heading">
            <div>
              <h3>Sản phẩm bán chạy</h3>
              <p>Tính theo số lượng trong các đơn hoàn thành</p>
            </div>
          </div>

          {topProducts.length === 0 ? (
            <div className="empty-state">
              <Package size={42} />
              <h3>{products.length === 0 ? "Chưa có sản phẩm" : "Chưa có dữ liệu bán hàng"}</h3>
              <p>
                {products.length === 0
                  ? "Vui lòng thêm sản phẩm để bắt đầu quản lý."
                  : `Hiện có ${products.length} sản phẩm, chưa có đơn hoàn thành.`}
              </p>
            </div>
          ) : (
            <ul className="mini-list">
              {topProducts.map((item, index) => (
                <li key={`${item.name}-${index}`}>
                  <div className="mini-rank">
                    <span>{index + 1}</span>
                    <b>{item.name}</b>
                  </div>
                  <strong>{item.qty} đã bán</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Layout>
  );
}

export default Dashboard;
