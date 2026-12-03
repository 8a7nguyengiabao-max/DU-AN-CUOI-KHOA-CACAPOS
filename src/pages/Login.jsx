import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { useAuth } from "../context/useAuth";
import { normalizeRole } from "../utils/format";
import { ACTIVE_ROLES, ROLES } from "../utils/permissions";
import { Eye, EyeOff, Store } from "lucide-react";
import Swal from "sweetalert2";
import "./Login.css";

function Login() {
  const navigate = useNavigate();
  const { user, hasValidRole, loading: authLoading } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);

  // Đã đăng nhập hợp lệ mà vào /login -> chuyển thẳng vào Dashboard
  if (!authLoading && !loading && user && hasValidRole) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogin = async (e) => {
    e.preventDefault();

    const loginEmail = email.trim().toLowerCase();

    if (!loginEmail || !password) {
      Swal.fire("Thông báo", "Vui lòng nhập email và mật khẩu!", "warning");
      return;
    }

    try {
      setLoading(true);

      // "Ghi nhớ đăng nhập": bỏ chọn thì đóng trình duyệt là phải đăng nhập lại
      await setPersistence(
        auth,
        remember ? browserLocalPersistence : browserSessionPersistence
      );

      const result = await signInWithEmailAndPassword(auth, loginEmail, password);
      const firebaseUser = result.user;

      if (!firebaseUser.emailVerified) {
        await signOut(auth);
        Swal.fire(
          "Chưa xác minh email",
          "Vui lòng kiểm tra email và xác minh tài khoản trước khi đăng nhập.",
          "warning"
        );
        return;
      }

      const userSnapshot = await getDoc(doc(db, "users", firebaseUser.uid));

      if (!userSnapshot.exists()) {
        await signOut(auth);
        Swal.fire("Lỗi tài khoản", "Không tìm thấy thông tin tài khoản trong hệ thống!", "error");
        return;
      }

      const userData = userSnapshot.data();
      const role = normalizeRole(userData.role);

      if (role === ROLES.LOCKED) {
        await signOut(auth);
        Swal.fire(
          "Tài khoản đã bị khóa",
          "Vui lòng liên hệ Quản trị viên để được mở khóa.",
          "error"
        );
        return;
      }

      if (!ACTIVE_ROLES.includes(role)) {
        await signOut(auth);
        Swal.fire("Lỗi tài khoản", "Tài khoản chưa được thiết lập vai trò hợp lệ!", "error");
        return;
      }

      await Swal.fire({
        title: "Đăng nhập thành công!",
        text: `Xin chào ${userData.name || firebaseUser.displayName || "bạn"}!`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });

      navigate("/dashboard", { replace: true });
    } catch (error) {
      console.error("Lỗi đăng nhập:", error);

      if (auth.currentUser) {
        await signOut(auth);
      }

      // Firebase mới gộp user-not-found / wrong-password thành invalid-credential
      const messages = {
        "auth/invalid-credential": "Email hoặc mật khẩu không chính xác!",
        "auth/user-not-found": "Tài khoản không tồn tại!",
        "auth/wrong-password": "Mật khẩu không chính xác!",
        "auth/invalid-email": "Địa chỉ email không hợp lệ!",
        "auth/too-many-requests": "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau!",
        "auth/network-request-failed": "Không có kết nối mạng. Vui lòng kiểm tra Internet!",
        "permission-denied": "Không có quyền truy cập dữ liệu tài khoản!",
      };

      Swal.fire(
        "Đăng nhập thất bại",
        messages[error.code] || "Email hoặc mật khẩu không chính xác!",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const { value: resetEmail } = await Swal.fire({
      title: "Quên mật khẩu?",
      text: "Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.",
      input: "email",
      inputValue: email.trim(),
      inputPlaceholder: "Nhập email của bạn",
      showCancelButton: true,
      confirmButtonText: "Gửi email",
      cancelButtonText: "Hủy",
      confirmButtonColor: "#B86643",
      validationMessage: "Địa chỉ email không hợp lệ!",
      inputValidator: (value) => (!value ? "Vui lòng nhập email!" : undefined),
    });

    if (!resetEmail) return;

    try {
      await sendPasswordResetEmail(auth, resetEmail.trim());
      // Thông báo chung: không tiết lộ email có tồn tại hay không
      Swal.fire(
        "Đã gửi yêu cầu!",
        "Nếu email đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu. Hãy kiểm tra cả thư mục Spam.",
        "success"
      );
    } catch (error) {
      console.error("Lỗi gửi email:", error);
      Swal.fire(
        "Thông báo",
        error.code === "auth/invalid-email"
          ? "Địa chỉ email không hợp lệ!"
          : "Không thể gửi email. Vui lòng thử lại!",
        "error"
      );
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-logo">
            <Store size={30} />
          </div>
          <h1>CACAPOS</h1>
          <p>Smart Point of Sale Management</p>
        </div>

        <div className="login-heading">
          <h2>Đăng nhập</h2>
          <p>Chào mừng bạn quay trở lại!</p>
        </div>

        <form onSubmit={handleLogin}>
          <div className="login-field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              placeholder="Nhập email của bạn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
            />
          </div>

          <div className="login-field">
            <label htmlFor="login-password">Mật khẩu</label>
            <div className="password-input">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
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

          <div className="login-options">
            <label>
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Ghi nhớ đăng nhập
            </label>

            <button type="button" className="link-button" onClick={handleForgotPassword}>
              Quên mật khẩu?
            </button>
          </div>

          <button className="login-submit" type="submit" disabled={loading}>
            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>

        <div className="login-register">
          Chưa có tài khoản?
          <button type="button" onClick={() => navigate("/register")}>
            Đăng ký
          </button>
        </div>
      </div>
    </div>
  );
}

export default Login;
