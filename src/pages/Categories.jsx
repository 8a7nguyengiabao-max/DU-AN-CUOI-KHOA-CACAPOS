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
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/useAuth";
import Layout from "../components/Layout";
import { Plus, Search, Pencil, Trash2, Tags, X } from "lucide-react";
import Swal from "sweetalert2";

const emptyCategory = { name: "", description: "" };

function Categories() {
  const { can } = useAuth();
  const canDelete = can("categories.delete");

  const [categories, setCategories] = useState([]);
  const [productCounts, setProductCounts] = useState({});
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null); // danh mục đang sửa (cần tên cũ)
  const [form, setForm] = useState(emptyCategory);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribeCategories = onSnapshot(
      collection(db, "categories"),
      (snapshot) => {
        const data = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
        data.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "vi"));
        setCategories(data);
        setLoading(false);
      },
      (error) => {
        console.error("Lỗi tải danh mục:", error.code, error.message);
        setLoading(false);
        Swal.fire("Lỗi tải danh mục", "Không thể tải danh sách danh mục.", "error");
      }
    );

    // Đếm số sản phẩm của từng danh mục (để hiển thị và chặn xóa)
    const unsubscribeProducts = onSnapshot(
      collection(db, "products"),
      (snapshot) => {
        const counts = {};
        snapshot.docs.forEach((item) => {
          const name = item.data().category;
          if (name) counts[name] = (counts[name] || 0) + 1;
        });
        setProductCounts(counts);
      },
      (error) => console.error("Lỗi đếm sản phẩm:", error.code, error.message)
    );

    return () => {
      unsubscribeCategories();
      unsubscribeProducts();
    };
  }, []);

  const keyword = search.trim().toLowerCase();
  const filteredCategories = categories.filter((item) =>
    `${item.name || ""} ${item.description || ""}`.toLowerCase().includes(keyword)
  );

  const closeForm = () => {
    setShowForm(false);
    setForm(emptyCategory);
    setEditing(null);
  };

  const openAddForm = () => {
    setEditing(null);
    setForm(emptyCategory);
    setShowForm(true);
  };

  const openEditForm = (category) => {
    setEditing(category);
    setForm({ name: category.name || "", description: category.description || "" });
    setShowForm(true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();

    const name = form.name.trim();
    const description = form.description.trim();

    if (!name) {
      Swal.fire("Thiếu thông tin", "Vui lòng nhập tên danh mục.", "warning");
      return;
    }

    const duplicate = categories.some(
      (item) =>
        String(item.name || "").trim().toLowerCase() === name.toLowerCase() &&
        item.id !== editing?.id
    );

    if (duplicate) {
      Swal.fire("Danh mục đã tồn tại", "Vui lòng nhập tên khác.", "warning");
      return;
    }

    setSaving(true);

    try {
      if (editing) {
        // Sản phẩm lưu TÊN danh mục, nên khi đổi tên phải cập nhật luôn các sản phẩm
        // trong cùng một batch để dữ liệu không bị lệch.
        const batch = writeBatch(db);
        batch.update(doc(db, "categories", editing.id), {
          name,
          description,
          updatedAt: serverTimestamp(),
        });

        let renamedProducts = 0;
        if (editing.name && editing.name !== name) {
          const productSnap = await getDocs(
            query(collection(db, "products"), where("category", "==", editing.name))
          );
          productSnap.forEach((productDoc) => {
            batch.update(productDoc.ref, { category: name, updatedAt: serverTimestamp() });
          });
          renamedProducts = productSnap.size;
        }

        await batch.commit();

        Swal.fire(
          "Thành công",
          renamedProducts
            ? `Đã cập nhật danh mục và ${renamedProducts} sản phẩm liên quan.`
            : "Đã cập nhật danh mục.",
          "success"
        );
      } else {
        await addDoc(collection(db, "categories"), {
          name,
          description,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        Swal.fire({ icon: "success", title: "Đã thêm danh mục mới", timer: 1300, showConfirmButton: false });
      }

      closeForm();
    } catch (error) {
      console.error("Lỗi lưu danh mục:", error.code, error.message);
      Swal.fire(
        "Lỗi",
        error.code === "permission-denied"
          ? "Bạn không có quyền thực hiện thao tác này."
          : "Không thể lưu danh mục. Vui lòng thử lại.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category) => {
    if (!canDelete) return;

    const used = productCounts[category.name] || 0;
    if (used > 0) {
      Swal.fire(
        "Không thể xóa",
        `Danh mục "${category.name}" đang có ${used} sản phẩm. Hãy chuyển các sản phẩm sang danh mục khác trước.`,
        "warning"
      );
      return;
    }

    const result = await Swal.fire({
      title: "Xóa danh mục?",
      text: `Bạn có chắc muốn xóa danh mục "${category.name}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Xóa",
      cancelButtonText: "Hủy",
      confirmButtonColor: "#B86643",
    });

    if (!result.isConfirmed) return;

    try {
      await deleteDoc(doc(db, "categories", category.id));
      Swal.fire({ icon: "success", title: "Đã xóa danh mục", timer: 1300, showConfirmButton: false });
    } catch (error) {
      console.error("Lỗi xóa danh mục:", error.code, error.message);
      Swal.fire("Lỗi", "Không thể xóa danh mục.", "error");
    }
  };

  return (
    <Layout>
      <div className="categories-page">
        <div className="page-toolbar">
          <div className="categories-summary">
            <div className="categories-summary-icon">
              <Tags size={24} />
            </div>
            <div>
              <span>Tổng số danh mục</span>
              <strong>{categories.length}</strong>
            </div>
          </div>

          <button className="add-category-btn" onClick={openAddForm}>
            <Plus size={18} />
            Thêm danh mục
          </button>
        </div>

        <div className="categories-content">
          <div className="categories-toolbar">
            <div className="categories-search">
              <Search size={18} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm danh mục..."
                aria-label="Tìm danh mục"
              />
            </div>
            <span>{filteredCategories.length} danh mục</span>
          </div>

          <div className="categories-table-wrap">
            <table className="mobile-cards categories-table">
              <thead>
                <tr>
                  <th>Tên danh mục</th>
                  <th>Mô tả</th>
                  <th>Số sản phẩm</th>
                  <th>Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="4" className="categories-empty">Đang tải dữ liệu...</td>
                  </tr>
                ) : filteredCategories.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="categories-empty">
                      <Tags size={36} />
                      <strong>{search ? "Không tìm thấy danh mục" : "Chưa có danh mục nào"}</strong>
                      <span>{search ? "Thử từ khóa khác." : "Nhấn Thêm danh mục để bắt đầu."}</span>
                    </td>
                  </tr>
                ) : (
                  filteredCategories.map((category) => (
                    <tr key={category.id}>
                      <td data-label="Tên" className="cell-main">
                        <div className="category-name">
                          <div className="category-icon">
                            <Tags size={17} />
                          </div>
                          <strong>{category.name}</strong>
                        </div>
                      </td>
                      <td data-label="Mô tả" className="category-description">{category.description || "Chưa có mô tả"}</td>
                      <td data-label="Số sản phẩm">{productCounts[category.name] || 0}</td>
                      <td data-label="Thao tác" className="cell-actions">
                        <div className="category-actions">
                          <button title="Sửa" aria-label="Sửa" onClick={() => openEditForm(category)}>
                            <Pencil size={16} />
                          </button>
                          {canDelete && (
                            <button title="Xóa" aria-label="Xóa" onClick={() => handleDelete(category)}>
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
          <div className="category-modal-overlay" onClick={closeForm}>
            <div className="category-modal" onClick={(e) => e.stopPropagation()}>
              <div className="category-modal-header">
                <div>
                  <h2>{editing ? "Cập nhật danh mục" : "Thêm danh mục mới"}</h2>
                  <p>Nhập thông tin danh mục bên dưới</p>
                </div>
                <button type="button" onClick={closeForm} aria-label="Đóng">
                  <X />
                </button>
              </div>

              <form onSubmit={handleSave}>
                <div className="category-form">
                  <label>
                    Tên danh mục *
                    <input
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      placeholder="VD: Trà, Cà phê, Nước ngọt..."
                      autoFocus
                    />
                  </label>

                  <label>
                    Mô tả
                    <textarea
                      name="description"
                      value={form.description}
                      onChange={handleChange}
                      placeholder="Nhập mô tả danh mục..."
                      rows="4"
                    />
                  </label>
                </div>

                <div className="category-modal-footer">
                  <button type="button" className="cancel-category-btn" onClick={closeForm}>
                    Hủy
                  </button>
                  <button type="submit" className="save-category-btn" disabled={saving}>
                    {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Thêm danh mục"}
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

export default Categories;
