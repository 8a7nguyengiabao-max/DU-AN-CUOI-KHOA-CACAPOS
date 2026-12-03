import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  addDoc,
  collection,
  doc,
  increment,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/useAuth";
import Layout from "../components/Layout";
import { money } from "../utils/format";
import { printReceipt } from "../utils/receipt";
import { useStoreSettings } from "../utils/useStoreSettings";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  UserPlus,
  Banknote,
  CreditCard,
  Landmark,
  PackageX,
} from "lucide-react";
import Swal from "sweetalert2";

const PAYMENT_METHODS = [
  { id: "cash", label: "Tiền mặt", icon: Banknote },
  { id: "transfer", label: "Chuyển khoản", icon: Landmark },
  { id: "card", label: "Thẻ", icon: CreditCard },
];

// Lỗi nghiệp vụ (hết hàng, sản phẩm bị xóa) – để phân biệt với lỗi mạng/quyền
class SaleError extends Error {}

// Mã đơn dạng DH261201-AB12 (ngày + 4 ký tự cuối của id)
function makeOrderCode(id) {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `DH${ymd}-${id.slice(-4).toUpperCase()}`;
}

function Sales() {
  const { user, displayName } = useAuth();
  const store = useStoreSettings();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");

  // Giỏ hàng: [{ productId, name, price, qty, stock, unit }]
  const [cart, setCart] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [discount, setDiscount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [cashGiven, setCashGiven] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // ---------- Tải dữ liệu ----------
  useEffect(() => {
    const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""), "vi");

    const unsubProducts = onSnapshot(
      collection(db, "products"),
      (snap) => {
        setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byName));
        setLoading(false);
      },
      (error) => {
        console.error(error);
        setLoading(false);
      }
    );
    const unsubCategories = onSnapshot(collection(db, "categories"), (snap) =>
      setCategories(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byName))
    );
    const unsubCustomers = onSnapshot(collection(db, "customers"), (snap) =>
      setCustomers(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byName))
    );

    return () => {
      unsubProducts();
      unsubCategories();
      unsubCustomers();
    };
  }, []);

  // Khi tồn kho thay đổi (máy khác vừa bán), cập nhật lại giới hạn trong giỏ
  useEffect(() => {
    setCart((prev) =>
      prev.map((item) => {
        const latest = products.find((p) => p.id === item.productId);
        return latest ? { ...item, stock: Number(latest.stock || 0), price: Number(latest.price || 0) } : item;
      })
    );
  }, [products]);

  // ---------- Tính toán ----------
  const keyword = search.trim().toLowerCase();
  const visibleProducts = products.filter((p) => {
    const matchCategory = activeCategory === "all" || p.category === activeCategory;
    const matchText = `${p.name || ""} ${p.code || ""}`.toLowerCase().includes(keyword);
    return matchCategory && matchText;
  });

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountValue = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const total = subtotal - discountValue;
  const cashValue = Number(cashGiven) || 0;
  const change = paymentMethod === "cash" ? Math.max(cashValue - total, 0) : 0;
  const itemCount = cart.reduce((sum, item) => sum + item.qty, 0);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || null,
    [customers, customerId]
  );

  // Gợi ý tiền khách đưa: đúng số tiền và làm tròn lên mệnh giá phổ biến
  const cashSuggestions = useMemo(() => {
    if (!total) return [];
    const options = new Set([total]);
    [10000, 50000, 100000, 200000, 500000].forEach((step) => {
      options.add(Math.ceil(total / step) * step);
    });
    return [...options].sort((a, b) => a - b).slice(0, 4);
  }, [total]);

  // ---------- Thao tác giỏ hàng ----------
  const addToCart = (product) => {
    const stock = Number(product.stock || 0);
    if (stock <= 0) return;

    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        if (existing.qty >= stock) {
          Swal.fire({ icon: "info", title: `Chỉ còn ${stock} ${product.unit || ""}`, timer: 1200, showConfirmButton: false });
          return prev;
        }
        return prev.map((item) =>
          item.productId === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          code: product.code || "",
          name: product.name,
          unit: product.unit || "Cái",
          price: Number(product.price || 0),
          stock,
          qty: 1,
        },
      ];
    });
  };

  const changeQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId
            ? { ...item, qty: Math.min(item.qty + delta, item.stock) }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const setQty = (productId, value) => {
    const qty = Math.floor(Number(value));
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, qty: Number.isFinite(qty) ? Math.min(Math.max(qty, 1), item.stock) : 1 }
          : item
      )
    );
  };

  const removeItem = (productId) =>
    setCart((prev) => prev.filter((item) => item.productId !== productId));

  const resetSale = () => {
    setCart([]);
    setCustomerId("");
    setDiscount("");
    setCashGiven("");
    setPaymentMethod("cash");
  };

  // ---------- Thêm nhanh khách hàng ----------
  const quickAddCustomer = async () => {
    const { value } = await Swal.fire({
      title: "Thêm khách hàng",
      html: `
        <input id="qc-name" class="swal2-input" placeholder="Họ tên *">
        <input id="qc-phone" class="swal2-input" placeholder="Số điện thoại * (10 số)" maxlength="10">`,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "Thêm",
      cancelButtonText: "Hủy",
      confirmButtonColor: "#B86643",
      preConfirm: () => {
        const name = document.getElementById("qc-name").value.trim();
        const phone = document.getElementById("qc-phone").value.trim();
        if (!name) return Swal.showValidationMessage("Vui lòng nhập họ tên");
        if (!/^0\d{9}$/.test(phone)) return Swal.showValidationMessage("Số điện thoại phải có 10 số, bắt đầu bằng 0");
        if (customers.some((c) => c.phone === phone)) return Swal.showValidationMessage("Số điện thoại đã tồn tại");
        return { name, phone };
      },
    });

    if (!value) return;

    try {
      const ref = await addDoc(collection(db, "customers"), {
        ...value,
        email: "",
        address: "",
        note: "",
        orderCount: 0,
        totalSpent: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCustomerId(ref.id);
    } catch (error) {
      console.error(error);
      Swal.fire("Lỗi", "Không thể thêm khách hàng.", "error");
    }
  };

  // ---------- THANH TOÁN ----------
  const handleCheckout = async () => {
    if (!cart.length || submitting) return;

    if (paymentMethod === "cash" && cashGiven !== "" && cashValue < total) {
      Swal.fire("Chưa đủ tiền", `Khách cần trả ${money(total)}.`, "warning");
      return;
    }

    const confirm = await Swal.fire({
      title: "Xác nhận thanh toán?",
      html: `<b>${itemCount}</b> sản phẩm · Tổng <b>${money(total)}</b>`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Thanh toán",
      cancelButtonText: "Quay lại",
      confirmButtonColor: "#B86643",
    });
    if (!confirm.isConfirmed) return;

    setSubmitting(true);

    try {
      const orderRef = doc(collection(db, "orders"));
      const orderCode = makeOrderCode(orderRef.id);

      // Transaction: đọc tồn kho mới nhất -> kiểm tra -> trừ kho -> tạo đơn.
      // Tất cả thành công cùng lúc hoặc không có gì thay đổi.
      // Nếu 2 máy cùng bán món cuối cùng, Firestore chạy lại transaction và máy sau sẽ báo hết hàng.
      const order = await runTransaction(db, async (tx) => {
        // 1. ĐỌC (mọi lệnh đọc phải nằm trước mọi lệnh ghi)
        const productSnaps = await Promise.all(
          cart.map((item) => tx.get(doc(db, "products", item.productId)))
        );
        const customerSnap = selectedCustomer
          ? await tx.get(doc(db, "customers", selectedCustomer.id))
          : null;

        // 2. KIỂM TRA – lấy giá từ server, không tin giá đang lưu trong giỏ
        const items = cart.map((item, index) => {
          const snap = productSnaps[index];
          if (!snap.exists()) {
            throw new SaleError(`Sản phẩm "${item.name}" đã bị xóa khỏi hệ thống.`);
          }
          const product = snap.data();
          const stock = Number(product.stock || 0);
          if (stock < item.qty) {
            throw new SaleError(`"${product.name}" chỉ còn ${stock} ${product.unit || ""} trong kho.`);
          }
          const price = Number(product.price || 0);
          return {
            ref: snap.ref,
            newStock: stock - item.qty,
            line: {
              productId: snap.id,
              code: product.code || "",
              name: product.name,
              unit: product.unit || "Cái",
              price,
              importPrice: Number(product.importPrice || 0),
              qty: item.qty,
              subtotal: price * item.qty,
            },
          };
        });

        const orderSubtotal = items.reduce((sum, i) => sum + i.line.subtotal, 0);
        const orderDiscount = Math.min(discountValue, orderSubtotal);
        const orderTotal = orderSubtotal - orderDiscount;

        // 3. GHI
        items.forEach((i) => tx.update(i.ref, { stock: i.newStock, updatedAt: serverTimestamp() }));

        if (customerSnap?.exists()) {
          tx.update(customerSnap.ref, {
            orderCount: increment(1),
            totalSpent: increment(orderTotal),
            lastOrderAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const orderData = {
          orderCode,
          items: items.map((i) => i.line),
          subtotal: orderSubtotal,
          discount: orderDiscount,
          total: orderTotal,
          paymentMethod,
          cashGiven: paymentMethod === "cash" && cashValue ? cashValue : 0,
          change: paymentMethod === "cash" && cashValue ? Math.max(cashValue - orderTotal, 0) : 0,
          customerId: customerSnap?.exists() ? customerSnap.id : null,
          customerName: customerSnap?.exists() ? customerSnap.data().name : "Khách lẻ",
          customerPhone: customerSnap?.exists() ? customerSnap.data().phone || "" : "",
          staffId: user.uid,
          staffName: displayName,
          status: "completed",
          createdAt: serverTimestamp(),
        };

        tx.set(orderRef, orderData);
        return { ...orderData, createdAt: new Date() };
      });

      resetSale();

      const result = await Swal.fire({
        icon: "success",
        title: "Thanh toán thành công!",
        html: `Mã đơn <b>${order.orderCode}</b><br>Tổng tiền <b>${money(order.total)}</b>${
          order.change ? `<br>Tiền thừa trả khách: <b>${money(order.change)}</b>` : ""
        }`,
        showCancelButton: true,
        confirmButtonText: "In hóa đơn",
        cancelButtonText: "Đơn mới",
        confirmButtonColor: "#B86643",
      });

      if (result.isConfirmed && !printReceipt(order, store)) {
        Swal.fire("Không mở được cửa sổ in", "Hãy cho phép trình duyệt mở cửa sổ bật lên (popup).", "warning");
      }
    } catch (error) {
      console.error("Lỗi thanh toán:", error);
      Swal.fire(
        "Thanh toán thất bại",
        error instanceof SaleError
          ? error.message
          : error.code === "permission-denied"
            ? "Bạn không có quyền tạo đơn hàng."
            : "Có lỗi xảy ra, đơn hàng CHƯA được tạo. Vui lòng thử lại.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- Giao diện ----------
  return (
    <Layout>
      <div className="pos-page">
        {/* ===== Cột trái: danh sách sản phẩm ===== */}
        <section className="pos-products">
          <div className="pos-search module-search">
            <Search size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên hoặc mã sản phẩm..."
              aria-label="Tìm sản phẩm"
            />
          </div>

          <div className="pos-categories">
            <button
              type="button"
              className={activeCategory === "all" ? "active" : ""}
              onClick={() => setActiveCategory("all")}
            >
              Tất cả
            </button>
            {categories.map((c) => (
              <button
                type="button"
                key={c.id}
                className={activeCategory === c.name ? "active" : ""}
                onClick={() => setActiveCategory(c.name)}
              >
                {c.name}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="pos-empty">Đang tải sản phẩm...</div>
          ) : visibleProducts.length === 0 ? (
            <div className="pos-empty">
              <PackageX size={36} />
              <p>{products.length ? "Không tìm thấy sản phẩm phù hợp." : "Chưa có sản phẩm. Hãy thêm ở trang Sản phẩm."}</p>
            </div>
          ) : (
            <div className="pos-grid">
              {visibleProducts.map((p) => {
                const stock = Number(p.stock || 0);
                const inCart = cart.find((item) => item.productId === p.id)?.qty || 0;
                const outOfStock = stock <= 0;
                return (
                  <button
                    type="button"
                    key={p.id}
                    className={`pos-card${outOfStock ? " out" : ""}${inCart ? " in-cart" : ""}`}
                    onClick={() => addToCart(p)}
                    disabled={outOfStock}
                  >
                    {inCart > 0 && <span className="pos-card-badge">{inCart}</span>}
                    <span className="pos-card-code">{p.code}</span>
                    <strong>{p.name}</strong>
                    <span className="pos-card-price">{money(p.price)}</span>
                    <small className={stock <= Number(store.lowStockThreshold) ? "low" : ""}>
                      {outOfStock ? "Hết hàng" : `Còn ${stock} ${p.unit || ""}`}
                    </small>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* ===== Cột phải: giỏ hàng & thanh toán ===== */}
        <aside className="pos-cart" id="pos-cart">
          <div className="pos-cart-head">
            <h3>
              <ShoppingCart size={19} /> Giỏ hàng
              {itemCount > 0 && <span className="pos-count">{itemCount}</span>}
            </h3>
            {cart.length > 0 && (
              <button type="button" className="link-danger" onClick={resetSale}>
                Xóa hết
              </button>
            )}
          </div>

          <div className="pos-customer">
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} aria-label="Khách hàng">
              <option value="">Khách lẻ</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} – {c.phone}
                </option>
              ))}
            </select>
            <button type="button" className="icon-btn" title="Thêm khách hàng mới" onClick={quickAddCustomer}>
              <UserPlus size={17} />
            </button>
          </div>

          <div className="pos-cart-items">
            {cart.length === 0 ? (
              <div className="pos-empty small">
                <ShoppingCart size={30} />
                <p>Bấm vào sản phẩm để thêm vào giỏ.</p>
              </div>
            ) : (
              cart.map((item) => (
                <div className="pos-line" key={item.productId}>
                  <div className="pos-line-info">
                    <b>{item.name}</b>
                    <small>{money(item.price)}</small>
                  </div>
                  <div className="pos-qty">
                    <button type="button" onClick={() => changeQty(item.productId, -1)} aria-label="Giảm">
                      <Minus size={14} />
                    </button>
                    <input
                      type="number"
                      min="1"
                      max={item.stock}
                      value={item.qty}
                      onChange={(e) => setQty(item.productId, e.target.value)}
                      aria-label={`Số lượng ${item.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => changeQty(item.productId, 1)}
                      disabled={item.qty >= item.stock}
                      aria-label="Tăng"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <strong className="pos-line-total">{money(item.price * item.qty)}</strong>
                  <button
                    type="button"
                    className="pos-remove"
                    onClick={() => removeItem(item.productId)}
                    aria-label={`Xóa ${item.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="pos-summary">
            <div className="pos-row">
              <span>Tạm tính</span>
              <b>{money(subtotal)}</b>
            </div>
            <label className="pos-row">
              <span>Giảm giá (₫)</span>
              <input
                type="number"
                min="0"
                step="1000"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                placeholder="0"
              />
            </label>
            <div className="pos-row pos-total">
              <span>Tổng cộng</span>
              <b>{money(total)}</b>
            </div>

            <div className="pos-payments">
              {PAYMENT_METHODS.map(({ id, label, icon: Icon }) => (
                <button
                  type="button"
                  key={id}
                  className={paymentMethod === id ? "active" : ""}
                  onClick={() => setPaymentMethod(id)}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>

            {paymentMethod === "cash" && cart.length > 0 && (
              <>
                <label className="pos-row">
                  <span>Khách đưa</span>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={cashGiven}
                    onChange={(e) => setCashGiven(e.target.value)}
                    placeholder={String(total)}
                  />
                </label>
                <div className="pos-cash-suggest">
                  {cashSuggestions.map((value) => (
                    <button type="button" key={value} onClick={() => setCashGiven(String(value))}>
                      {value.toLocaleString("vi-VN")}
                    </button>
                  ))}
                </div>
                {cashGiven !== "" && (
                  <div className={`pos-row ${cashValue < total ? "pos-warn" : "pos-change"}`}>
                    <span>{cashValue < total ? "Còn thiếu" : "Tiền thừa"}</span>
                    <b>{money(cashValue < total ? total - cashValue : change)}</b>
                  </div>
                )}
              </>
            )}

            <button
              type="button"
              className="pos-checkout"
              onClick={handleCheckout}
              disabled={!cart.length || submitting}
            >
              {submitting ? "Đang xử lý..." : `Thanh toán ${cart.length ? money(total) : ""}`}
            </button>

            {selectedCustomer && (
              <p className="pos-hint">
                Khách <b>{selectedCustomer.name}</b> đã mua {selectedCustomer.orderCount || 0} đơn.{" "}
                <Link to="/customers">Xem khách hàng</Link>
              </p>
            )}
          </div>
        </aside>

        {/* Chỉ hiện trên tablet/điện thoại: bấm để cuộn xuống giỏ hàng */}
        {cart.length > 0 && (
          <button
            type="button"
            className="pos-mobile-bar"
            onClick={() => document.getElementById("pos-cart")?.scrollIntoView({ behavior: "smooth" })}
          >
            <span>
              <ShoppingCart size={18} /> {itemCount} sản phẩm
            </span>
            <b>{money(total)}</b>
          </button>
        )}
      </div>
    </Layout>
  );
}

export default Sales;
