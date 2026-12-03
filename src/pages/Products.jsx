import { useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/useAuth";
import Layout from "../components/Layout";
import { Plus, Search, Pencil, Trash2, Package, X } from "lucide-react";
import { money } from "../utils/format";
import { useStoreSettings } from "../utils/useStoreSettings";
import Swal from "sweetalert2";

const emptyProduct = {
  name: "",
  code: "",
  category: "",
  unit: "Cái",
  importPrice: "",
  price: "",
  stock: "",
};

function Products() {
  const { can } = useAuth();
  const canDelete = can("products.delete");
  const { lowStockThreshold } = useStoreSettings();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyProduct);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ProtectedRoute đã đảm bảo đăng nhập nên chỉ cần mở listener
  useEffect(() => {
    const unsubscribeProducts = onSnapshot(
      collection(db, "products"),
      (snapshot) => {
        const data = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
        data.sort((a, b) => String(a.code || "").localeCompare(String(b.code || ""), "vi"));
        setProducts(data);
        setLoading(false);
      },
      (error) => {
        console.error("Lỗi tải sản phẩm:", error.code, error.message);
        setLoading(false);
        Swal.fire("Lỗi tải sản phẩm", "Không thể tải danh sách sản phẩm.", "error");
      }
    );

    const unsubscribeCategories = onSnapshot(
      collection(db, "categories"),
      (snapshot) => {
        const data = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
        data.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "vi"));
        setCategories(data);
      },
      (error) => console.error("Lỗi tải danh mục:", error.code, error.message)
    );

    return () => {
      unsubscribeProducts();
      unsubscribeCategories();
    };
  }, []);

  const keyword = search.trim().toLowerCase();
  const filteredProducts = products.filter((item) =>
    `${item.name || ""} ${item.code || ""} ${item.category || ""}`
      .toLowerCase()
      .includes(keyword)
  );

  const closeForm = () => {
    setShowForm(false);
    setForm(emptyProduct);
    setEditingId(null);
  };

  const openAddForm = () => {
    setEditingId(null);
    setForm(emptyProduct);
    setShowForm(true);
  };

  const openEditForm = (product) => {
    setEditingId(product.id);
    setForm({
      name: product.name || "",
      code: product.code || "",
      category: product.category || "",
      unit: product.unit || "Cái",
      importPrice: product.importPrice ?? "",
      price: product.price ?? "",
      stock: product.stock ?? "",
    });
    setShowForm(true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();

    const name = String(form.name).trim();
    const code = String(form.code).trim().toUpperCase();

    if (!name || !code || form.price === "" || form.stock === "") {
      Swal.fire("Thiếu thông tin", "Vui lòng nhập tên, mã, giá bán và số lượng tồn.", "warning");
      return;
    }

    const productData = {
      name,
      code,
      category: String(form.category).trim(),
      unit: String(form.unit).trim() || "Cái",
      importPrice: Number(form.importPrice) || 0,
      price: Number(form.price),
      stock: Number(form.stock),
      updatedAt: serverTimestamp(),
    };

    if (
      [productData.price, productData.stock, productData.importPrice].some(
        (value) => !Number.isFinite(value) || value < 0
      )
    ) {
      Swal.fire("Dữ liệu không hợp lệ", "Giá và số lượng phải là số không âm.", "warning");
      return;
    }

    if (!Number.isInteger(productData.stock)) {
      Swal.fire("Dữ liệu không hợp lệ", "Số lượng tồn kho phải là số nguyên.", "warning");
      return;
    }

    if (productData.importPrice > 0 && productData.price < productData.importPrice) {
      const confirm = await Swal.fire({
        title: "Giá bán thấp hơn giá nhập?",
        text: "Sản phẩm này sẽ bán lỗ. Bạn vẫn muốn lưu?",
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Vẫn lưu",
        cancelButtonText: "Xem lại",
        confirmButtonColor: "#B86643",
      });
      if (!confirm.isConfirmed) return;
    }

    const duplicate = products.some(
      (item) => String(item.code || "").toUpperCase() === code && item.id !== editingId
    );

    if (duplicate) {
      Swal.fire("Mã sản phẩm đã tồn tại", "Vui lòng sử dụng mã khác.", "warning");
      return;
    }

    setSaving(true);

    try {
      if (editingId) {
        await updateDoc(doc(db, "products", editingId), productData);
      } else {
        await addDoc(collection(db, "products"), {
          ...productData,
          createdAt: serverTimestamp(),
        });
      }

      Swal.fire({
        icon: "success",
        title: editingId ? "Đã cập nhật sản phẩm" : "Đã thêm sản phẩm mới",
        timer: 1300,
        showConfirmButton: false,
      });
      closeForm();
    } catch (error) {
      console.error("Lỗi lưu sản phẩm:", error.code, error.message);
      Swal.fire(
        "Lỗi",
        error.code === "permission-denied"
          ? "Bạn không có quyền thực hiện thao tác này."
          : "Không thể lưu sản phẩm. Vui lòng thử lại.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product) => {
    if (!canDelete) return;

    const result = await Swal.fire({
      title: "Xóa sản phẩm?",
      text: `Bạn có chắc muốn xóa "${product.name}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Xóa",
      cancelButtonText: "Hủy",
      confirmButtonColor: "#B86643",
    });

    if (!result.isConfirmed) return;

    try {
      await deleteDoc(doc(db, "products", product.id));
      Swal.fire({ icon: "success", title: "Đã xóa sản phẩm", timer: 1300, showConfirmButton: false });
    } catch (error) {
      console.error("Lỗi xóa sản phẩm:", error.code, error.message);
      Swal.fire("Lỗi", "Không thể xóa sản phẩm.", "error");
    }
  };

  return (
    <Layout>
      <div className="products-page">
        <div className="page-toolbar">
          <div className="products-summary">
            <div className="products-summary-icon">
              <Package size={24} />
            </div>
            <div>
              <span>Tổng số sản phẩm</span>
              <strong>{products.length}</strong>
            </div>
          </div>

          <button className="add-product-btn" onClick={openAddForm}>
            <Plus size={18} />
            Thêm sản phẩm
          </button>
        </div>

        <div className="products-content">
          <div className="products-toolbar">
            <div className="products-search">
              <Search size={18} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên, mã hoặc danh mục..."
                aria-label="Tìm sản phẩm"
              />
            </div>
            <span>{filteredProducts.length} sản phẩm</span>
          </div>

          <div className="products-table-wrap">
            <table className="mobile-cards products-table">
              <thead>
                <tr>
                  <th>Mã sản phẩm</th>
                  <th>Tên sản phẩm</th>
                  <th>Danh mục</th>
                  <th>Giá nhập</th>
                  <th>Giá bán</th>
                  <th>Tồn kho</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" className="products-empty">Đang tải dữ liệu...</td>
                  </tr>
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="products-empty">
                      <Package size={34} />
                      <strong>{search ? "Không tìm thấy sản phẩm" : "Chưa có sản phẩm nào"}</strong>
                      <span>
                        {search ? "Thử tìm kiếm bằng từ khóa khác." : "Nhấn Thêm sản phẩm để bắt đầu."}
                      </span>
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => (
                    <tr key={product.id}>
                      <td data-label="Mã" className="cell-main"><strong>{product.code}</strong></td>
                      <td data-label="Tên sản phẩm">{product.name}</td>
                      <td data-label="Danh mục">{product.category || "Chưa phân loại"}</td>
                      <td data-label="Giá nhập">{money(product.importPrice)}</td>
                      <td data-label="Giá bán" className="product-selling-price">{money(product.price)}</td>
                      <td data-label="Tồn kho">
                        <span
                          className={`stock-label${Number(product.stock) <= Number(lowStockThreshold) ? " low-stock" : ""}`}
                        >
                          {product.stock} {product.unit || "Cái"}
                        </span>
                      </td>
                      <td data-label="Thao tác" className="cell-actions">
                        <div className="product-actions">
                          <button title="Sửa" aria-label="Sửa" onClick={() => openEditForm(product)}>
                            <Pencil size={16} />
                          </button>
                          {/* Firestore Rules chỉ cho Admin xóa -> ẩn nút với nhân viên */}
                          {canDelete && (
                            <button title="Xóa" aria-label="Xóa" onClick={() => handleDelete(product)}>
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
        </div>

        {showForm && (
          <div className="product-modal-overlay" onClick={closeForm}>
            <div className="product-modal" onClick={(e) => e.stopPropagation()}>
              <div className="product-modal-header">
                <div>
                  <h2>{editingId ? "Cập nhật sản phẩm" : "Thêm sản phẩm mới"}</h2>
                  <p>Nhập thông tin sản phẩm bên dưới</p>
                </div>
                <button type="button" onClick={closeForm} aria-label="Đóng">
                  <X />
                </button>
              </div>

              <form onSubmit={handleSave}>
                <div className="product-form-grid">
                  <label>
                    Tên sản phẩm *
                    <input name="name" value={form.name} onChange={handleChange} placeholder="Nhập tên sản phẩm" autoFocus />
                  </label>

                  <label>
                    Mã sản phẩm *
                    <input name="code" value={form.code} onChange={handleChange} placeholder="VD: SP001" />
                  </label>

                  <label>
                    Danh mục
                    <select name="category" value={form.category} onChange={handleChange}>
                      <option value="">Chọn danh mục</option>
                      {form.category && !categories.some((item) => item.name === form.category) && (
                        <option value={form.category}>{form.category} (đã xóa)</option>
                      )}
                      {categories.map((category) => (
                        <option key={category.id} value={category.name}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Đơn vị tính
                    <input name="unit" value={form.unit} onChange={handleChange} placeholder="Cái, Hộp, Lon..." />
                  </label>

                  <label>
                    Giá nhập (VNĐ)
                    <input type="number" min="0" step="1" name="importPrice" value={form.importPrice} onChange={handleChange} placeholder="0" />
                  </label>

                  <label>
                    Giá bán (VNĐ) *
                    <input type="number" min="0" step="1" name="price" value={form.price} onChange={handleChange} placeholder="0" />
                  </label>

                  <label className="product-form-full">
                    Số lượng tồn kho *
                    <input type="number" min="0" step="1" name="stock" value={form.stock} onChange={handleChange} placeholder="0" />
                  </label>
                </div>

                <div className="product-modal-footer">
                  <button type="button" className="cancel-product-btn" onClick={closeForm}>
                    Hủy
                  </button>
                  <button type="submit" className="save-product-btn" disabled={saving}>
                    {saving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm sản phẩm"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

export default Products;
