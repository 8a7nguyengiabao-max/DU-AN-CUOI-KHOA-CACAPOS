import { useEffect, useState } from "react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
} from "firebase/auth";
import { doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { useAuth } from "../context/useAuth";
import Layout from "../components/Layout";
import { roleName } from "../utils/format";
import { useStoreSettings } from "../utils/useStoreSettings";
import { Store, UserRound, KeyRound } from "lucide-react";
import Swal from "sweetalert2";

const PHONE_PATTERN = /^0\d{9}$/;

function Settings() {
  const { user, profile, role, can } = useAuth();
  const store = useStoreSettings();
  const canEditStore = can("settings.store");

  // ----- Thông tin cửa hàng (chỉ Admin) -----
  const [storeForm, setStoreForm] = useState(store);
  const [savingStore, setSavingStore] = useState(false);

  // Khi dữ liệu Firestore tải xong thì đổ vào form
  useEffect(() => setStoreForm(store), [store]);

  // ----- Hồ sơ cá nhân -----
  const [profileForm, setProfileForm] = useState({ name: "", phone: "" });
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setProfileForm({ name: profile?.name || "", phone: profile?.phone || "" });
  }, [profile]);

  // ----- Đổi mật khẩu -----
  const [passwordForm, setPasswordForm] = useState({ current: "", next: "", confirm: "" });
  const [savingPassword, setSavingPassword] = useState(false);

  const handleStoreChange = (e) => {
    const { name, value } = e.target;
    setStoreForm((prev) => ({ ...prev, [name]: value }));
  };

  const saveStore = async (e) => {
    e.preventDefault();
    const threshold = Number(storeForm.lowStockThreshold);

    if (!String(storeForm.storeName).trim()) {
      Swal.fire("Thiếu thông tin", "Vui lòng nhập tên cửa hàng.", "warning");
      return;
    }
    if (!Number.isInteger(threshold) || threshold < 0) {
      Swal.fire("Không hợp lệ", "Ngưỡng cảnh báo tồn kho phải là số nguyên không âm.", "warning");
      return;
    }

    setSavingStore(true);
    try {
      await setDoc(
        doc(db, "settings", "store"),
        {
          storeName: String(storeForm.storeName).trim(),
          address: String(storeForm.address || "").trim(),
          phone: String(storeForm.phone || "").trim(),
          lowStockThreshold: threshold,
          receiptFooter: String(storeForm.receiptFooter || "").trim(),
          updatedAt: serverTimestamp(),
          updatedBy: user.uid,
        },
        { merge: true }
      );
      Swal.fire({ icon: "success", title: "Đã lưu thông tin cửa hàng", timer: 1300, showConfirmButton: false });
    } catch (error) {
      console.error(error);
      Swal.fire("Lỗi", "Không thể lưu cài đặt cửa hàng.", "error");
    } finally {
      setSavingStore(false);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    const name = profileForm.name.trim();
    const phone = profileForm.phone.trim();

    if (!name) {
      Swal.fire("Thiếu thông tin", "Vui lòng nhập họ tên.", "warning");
      return;
    }
    if (phone && !PHONE_PATTERN.test(phone)) {
      Swal.fire("Không hợp lệ", "Số điện thoại phải có 10 số, bắt đầu bằng 0.", "warning");
      return;
    }

    setSavingProfile(true);
    try {
      // Rules chỉ cho tự sửa đúng 3 trường name, phone, updatedAt (không tự đổi role được)
      await updateDoc(doc(db, "users", user.uid), { name, phone, updatedAt: serverTimestamp() });
      await updateProfile(user, { displayName: name });
      Swal.fire({ icon: "success", title: "Đã cập nhật hồ sơ", timer: 1300, showConfirmButton: false });
    } catch (error) {
      console.error(error);
      Swal.fire("Lỗi", "Không thể cập nhật hồ sơ.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    const { current, next, confirm } = passwordForm;

    if (!current || !next || !confirm) {
      Swal.fire("Thiếu thông tin", "Vui lòng nhập đủ 3 ô mật khẩu.", "warning");
      return;
    }
    if (next.length < 6) {
      Swal.fire("Mật khẩu yếu", "Mật khẩu mới phải có ít nhất 6 ký tự.", "warning");
      return;
    }
    if (next !== confirm) {
      Swal.fire("Không khớp", "Mật khẩu xác nhận không khớp.", "warning");
      return;
    }
    if (next === current) {
      Swal.fire("Không hợp lệ", "Mật khẩu mới phải khác mật khẩu hiện tại.", "warning");
      return;
    }

    setSavingPassword(true);
    try {
      // Firebase yêu cầu xác thực lại bằng mật khẩu cũ trước khi đổi mật khẩu
      const credential = EmailAuthProvider.credential(user.email, current);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, next);
      setPasswordForm({ current: "", next: "", confirm: "" });
      Swal.fire("Thành công", "Đã đổi mật khẩu. Lần đăng nhập sau hãy dùng mật khẩu mới.", "success");
    } catch (error) {
      console.error(error);
      const messages = {
        "auth/invalid-credential": "Mật khẩu hiện tại không đúng.",
        "auth/wrong-password": "Mật khẩu hiện tại không đúng.",
        "auth/too-many-requests": "Thử quá nhiều lần, vui lòng đợi một lúc.",
        "auth/weak-password": "Mật khẩu mới quá yếu.",
      };
      Swal.fire("Không thể đổi mật khẩu", messages[error.code] || "Vui lòng thử lại.", "error");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Layout>
      <section className="module-page settings-page">
        <div className="settings-grid">
          {/* ===== Thông tin cửa hàng ===== */}
          <form className="settings-card" onSubmit={saveStore}>
            <div className="settings-card-head">
              <Store size={20} />
              <div>
                <h3>Thông tin cửa hàng</h3>
                <p>{canEditStore ? "Hiển thị trên hóa đơn bán hàng" : "Chỉ Quản trị viên được chỉnh sửa"}</p>
              </div>
            </div>

            <fieldset disabled={!canEditStore || savingStore}>
              <label>
                Tên cửa hàng *
                <input name="storeName" value={storeForm.storeName} onChange={handleStoreChange} />
              </label>
              <label>
                Địa chỉ
                <input name="address" value={storeForm.address} onChange={handleStoreChange} placeholder="Số nhà, đường, quận..." />
              </label>
              <label>
                Số điện thoại
                <input name="phone" value={storeForm.phone} onChange={handleStoreChange} placeholder="0912345678" />
              </label>
              <label>
                Cảnh báo sắp hết hàng khi tồn kho ≤
                <input type="number" min="0" step="1" name="lowStockThreshold" value={storeForm.lowStockThreshold} onChange={handleStoreChange} />
              </label>
              <label>
                Lời chào cuối hóa đơn
                <input name="receiptFooter" value={storeForm.receiptFooter} onChange={handleStoreChange} />
              </label>
            </fieldset>

            {canEditStore && (
              <button type="submit" className="primary-btn" disabled={savingStore}>
                {savingStore ? "Đang lưu..." : "Lưu thông tin cửa hàng"}
              </button>
            )}
          </form>

          <div className="settings-column">
            {/* ===== Hồ sơ cá nhân ===== */}
            <form className="settings-card" onSubmit={saveProfile}>
              <div className="settings-card-head">
                <UserRound size={20} />
                <div>
                  <h3>Hồ sơ của tôi</h3>
                  <p>
                    {user?.email} · {roleName(role)}
                  </p>
                </div>
              </div>

              <fieldset disabled={savingProfile}>
                <label>
                  Họ tên *
                  <input
                    value={profileForm.name}
                    onChange={(e) => setProfileForm((prev) => ({ ...prev, name: e.target.value }))}
                  />
                </label>
                <label>
                  Số điện thoại
                  <input
                    value={profileForm.phone}
                    maxLength={10}
                    onChange={(e) => setProfileForm((prev) => ({ ...prev, phone: e.target.value }))}
                  />
                </label>
              </fieldset>

              <button type="submit" className="primary-btn" disabled={savingProfile}>
                {savingProfile ? "Đang lưu..." : "Cập nhật hồ sơ"}
              </button>
            </form>

            {/* ===== Đổi mật khẩu ===== */}
            <form className="settings-card" onSubmit={savePassword}>
              <div className="settings-card-head">
                <KeyRound size={20} />
                <div>
                  <h3>Đổi mật khẩu</h3>
                  <p>Cần nhập mật khẩu hiện tại để xác nhận</p>
                </div>
              </div>

              <fieldset disabled={savingPassword}>
                <label>
                  Mật khẩu hiện tại
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={passwordForm.current}
                    onChange={(e) => setPasswordForm((prev) => ({ ...prev, current: e.target.value }))}
                  />
                </label>
                <label>
                  Mật khẩu mới
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={passwordForm.next}
                    onChange={(e) => setPasswordForm((prev) => ({ ...prev, next: e.target.value }))}
                  />
                </label>
                <label>
                  Nhập lại mật khẩu mới
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={passwordForm.confirm}
                    onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirm: e.target.value }))}
                  />
                </label>
              </fieldset>

              <button type="submit" className="primary-btn" disabled={savingPassword}>
                {savingPassword ? "Đang đổi..." : "Đổi mật khẩu"}
              </button>
            </form>
          </div>
        </div>
      </section>
    </Layout>
  );
}

export default Settings;
