import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  signOut,
  deleteUser,
} from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import { Eye, EyeOff, Store } from "lucide-react";
import Swal from "sweetalert2";
import "./Register.css";

// Số điện thoại Việt Nam: 10 số, bắt đầu bằng 0
const PHONE_PATTERN = /^0\d{9}$/;

function Register() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();

    if (Object.values(form).some((value) => !value.trim())) {
      Swal.fire("Thông báo", "Vui lòng nhập đầy đủ thông tin!", "warning");
      return;
    }

    if (!PHONE_PATTERN.test(form.phone.trim())) {
      Swal.fire("Thông báo", "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0!", "warning");
      return;
    }

    if (form.password.length < 6) {
      Swal.fire("Thông báo", "Mật khẩu phải có ít nhất 6 ký tự!", "warning");
      return;
    }

    if (form.password !== form.confirmPassword) {
      Swal.fire("Thông báo", "Mật khẩu xác nhận không khớp!", "error");
      return;
    }

    setLoading(true);
    let createdUser = null;

    try {
      // 1. Tạo tài khoản Firebase Authentication
      const credential = await createUserWithEmailAndPassword(
        auth,
        form.email.trim().toLowerCase(),
        form.password
      );
      createdUser = credential.user;

      // 2. Cập nhật tên hiển thị
      await updateProfile(createdUser, { displayName: form.name.trim() });

      // 3. Lưu hồ sơ vào Firestore (Rules chỉ cho tự tạo với role "staff")
      await setDoc(doc(db, "users", createdUser.uid), {
        uid: createdUser.uid,
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        role: "staff",
        createdAt: serverTimestamp(),
      });

      // 4. Gửi email xác minh rồi đăng xuất
      await sendEmailVerification(createdUser);
      await signOut(auth);

      await Swal.fire({
        title: "Đăng ký thành công!",
        text: "Vui lòng kiểm tra email (kể cả thư mục Spam) để xác minh tài khoản.",
        icon: "success",
        confirmButtonColor: "#B86643",
      });

      navigate("/login");
    } catch (error) {
      console.error("Register error:", error);

      // Nếu đã tạo tài khoản Auth nhưng lưu hồ sơ thất bại -> xóa tài khoản
      // để người dùng đăng ký lại được (tránh tài khoản "treo").
      if (createdUser && error.code !== "auth/too-many-requests") {
        try {
          await deleteUser(createdUser);
        } catch (cleanupError) {
          console.error("Không thể xóa tài khoản lỗi:", cleanupError);
          await signOut(auth);
        }
      }

      const messages = {
        "auth/email-already-in-use": "Email này đã được đăng ký!",
        "auth/invalid-email": "Địa chỉ email không hợp lệ!",
        "auth/weak-password": "Mật khẩu quá yếu!",
        "auth/network-request-failed": "Không có kết nối mạng. Vui lòng kiểm tra Internet!",
        "permission-denied": "Không có quyền lưu dữ liệu vào Firestore. Hãy kiểm tra Rules.",
      };

      Swal.fire(
        "Lỗi đăng ký",
        messages[error.code] || "Đăng ký không thành công. Vui lòng thử lại.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-page">
      <div className="register-card">
        <div className="register-brand">
          <div className="register-logo">
            <Store size={28} />
          </div>
          <h1>CACAPOS</h1>
          <p>Smart Point of Sale Management</p>
        </div>

        <div className="register-heading">
          <h2>Tạo tài khoản</h2>
          <p>Đăng ký để bắt đầu sử dụng hệ thống</p>
        </div>

        <form onSubmit={handleRegister}>
          <div className="register-field">
            <label htmlFor="reg-name">Họ và tên</label>
            <input
              id="reg-name"
              type="text"
              name="name"
              placeholder="Nhập họ và tên"
              value={form.name}
              onChange={handleChange}
              autoComplete="name"
            />
          </div>

          <div className="register-field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              name="email"
              placeholder="Nhập email"
              value={form.email}
              onChange={handleChange}
              autoComplete="email"
            />
          </div>

          <div className="register-field">
            <label htmlFor="reg-phone">Số điện thoại</label>
            <input
              id="reg-phone"
              type="tel"
              name="phone"
              placeholder="VD: 0912345678"
              value={form.phone}
              onChange={handleChange}
              autoComplete="tel"
              maxLength={10}
            />
          </div>

          <div className="register-field">
            <label htmlFor="reg-password">Mật khẩu</label>
            <div className="register-password">
              <input
                id="reg-password"
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Tối thiểu 6 ký tự"
                value={form.password}
                onChange={handleChange}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          <div className="register-field">
            <label htmlFor="reg-confirm">Xác nhận mật khẩu</label>
            <div className="register-password">
              <input
                id="reg-confirm"
                type={showConfirmPassword ? "text" : "password"}
                name="confirmPassword"
                placeholder="Nhập lại mật khẩu"
                value={form.confirmPassword}
                onChange={handleChange}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              >
                {showConfirmPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          <button className="register-submit" type="submit" disabled={loading}>
            {loading ? "Đang đăng ký..." : "Đăng ký tài khoản"}
          </button>
        </form>

        <div className="register-login">
          Đã có tài khoản?
          <button type="button" onClick={() => navigate("/login")}>
            Đăng nhập
          </button>
        </div>
      </div>
    </div>
  );
}

export default Register;
