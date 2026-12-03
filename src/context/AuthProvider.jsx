import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase";
import { normalizeRole } from "../utils/format";
import { ACTIVE_ROLES, ROLES, hasPermission } from "../utils/permissions";
import { AuthContext } from "./AuthContext";

// Một nơi duy nhất theo dõi đăng nhập + hồ sơ người dùng.
// Trước đây Header, Dashboard, Employees, Orders mỗi trang tự đọc lại users/{uid}
// hoặc đọc role từ localStorage (dễ bị cũ khi Admin đổi quyền).
function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      unsubscribeProfile?.();
      unsubscribeProfile = null;

      // Chưa đăng nhập hoặc chưa xác minh email -> coi như chưa đăng nhập
      if (!firebaseUser || !firebaseUser.emailVerified) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setUser(firebaseUser);
      setLoading(true);

      // Theo dõi hồ sơ theo thời gian thực: Admin đổi quyền là giao diện đổi ngay
      let firstSnapshot = true;
      unsubscribeProfile = onSnapshot(
        doc(db, "users", firebaseUser.uid),
        (snapshot) => {
          const data = snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;

          // Đang dùng mà bị Admin khóa -> đăng xuất ngay lập tức.
          // (Lần đọc đầu tiên để trang Login tự xử lý và báo "Tài khoản đã bị khóa".)
          if (!firstSnapshot && normalizeRole(data?.role) === ROLES.LOCKED) {
            signOut(auth);
            return;
          }
          firstSnapshot = false;

          setProfile(data);
          setLoading(false);
        },
        (error) => {
          console.error("Lỗi tải hồ sơ người dùng:", error);
          setProfile(null);
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      unsubscribeProfile?.();
    };
  }, []);

  const value = useMemo(() => {
    const role = normalizeRole(profile?.role);
    return {
      user,
      profile,
      role,
      isAdmin: role === ROLES.ADMIN,
      isLocked: role === ROLES.LOCKED,
      hasValidRole: ACTIVE_ROLES.includes(role),
      // can("products.delete") -> true/false, dựa trên bảng utils/permissions.js
      can: (permission) => hasPermission(role, permission),
      displayName: profile?.name || user?.displayName || user?.email || "Người dùng",
      loading,
    };
  }, [user, profile, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
