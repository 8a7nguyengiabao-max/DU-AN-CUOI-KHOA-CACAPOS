import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";

// Giá trị mặc định khi Admin chưa lưu cài đặt lần nào
export const DEFAULT_STORE = {
  storeName: "CACAPOS",
  address: "",
  phone: "",
  lowStockThreshold: 5,
  receiptFooter: "Cảm ơn quý khách, hẹn gặp lại!",
};

// Đọc document settings/store theo thời gian thực (dùng cho hóa đơn, cảnh báo tồn kho)
export function useStoreSettings() {
  const [settings, setSettings] = useState(DEFAULT_STORE);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, "settings", "store"),
      (snapshot) => {
        setSettings({ ...DEFAULT_STORE, ...(snapshot.exists() ? snapshot.data() : {}) });
      },
      (error) => console.error("Lỗi tải cài đặt cửa hàng:", error)
    );
    return () => unsubscribe();
  }, []);

  return settings;
}
