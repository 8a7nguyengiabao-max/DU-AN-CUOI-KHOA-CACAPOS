import { money, toDate } from "./format";

// Chống chèn mã HTML khi tên sản phẩm/khách hàng có ký tự đặc biệt
const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);

const PAYMENT_LABELS = { cash: "Tiền mặt", transfer: "Chuyển khoản", card: "Thẻ" };

export const paymentLabel = (method) => PAYMENT_LABELS[method] || "Tiền mặt";

// Mở cửa sổ hóa đơn khổ 80mm và gọi lệnh in của trình duyệt
export function printReceipt(order, store) {
  const win = window.open("", "_blank", "width=380,height=640");
  if (!win) {
    return false; // trình duyệt chặn popup
  }

  const date = toDate(order.createdAt) || new Date();
  const rows = (order.items || [])
    .map(
      (item) => `
        <tr>
          <td colspan="3">${escapeHtml(item.name)}</td>
        </tr>
        <tr class="sub">
          <td>${item.qty} × ${money(item.price)}</td>
          <td></td>
          <td class="r">${money(item.subtotal ?? item.price * item.qty)}</td>
        </tr>`
    )
    .join("");

  win.document.write(`<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>Hóa đơn ${escapeHtml(order.orderCode)}</title>
<style>
  *{box-sizing:border-box} body{width:72mm;margin:0 auto;padding:8px;font:12px/1.45 Arial,sans-serif;color:#000}
  h1{margin:0;font-size:16px;text-align:center} .c{text-align:center} .r{text-align:right}
  .muted{color:#444;font-size:11px} hr{border:0;border-top:1px dashed #000;margin:8px 0}
  table{width:100%;border-collapse:collapse} td{padding:1px 0;vertical-align:top} .sub td{padding-bottom:4px}
  .total td{font-size:14px;font-weight:700;padding-top:4px}
  @media print{@page{size:80mm auto;margin:0}}
</style></head><body>
  <h1>${escapeHtml(store.storeName || "CACAPOS")}</h1>
  ${store.address ? `<div class="c muted">${escapeHtml(store.address)}</div>` : ""}
  ${store.phone ? `<div class="c muted">ĐT: ${escapeHtml(store.phone)}</div>` : ""}
  <hr>
  <div class="c"><b>HÓA ĐƠN BÁN HÀNG</b></div>
  <div class="c muted">Số: ${escapeHtml(order.orderCode)}</div>
  <div class="muted">Ngày: ${date.toLocaleString("vi-VN")}</div>
  <div class="muted">Khách hàng: ${escapeHtml(order.customerName || "Khách lẻ")}</div>
  <div class="muted">Thu ngân: ${escapeHtml(order.staffName || "")}</div>
  <hr>
  <table>${rows}</table>
  <hr>
  <table>
    <tr><td>Tạm tính</td><td class="r">${money(order.subtotal ?? order.total)}</td></tr>
    ${order.discount ? `<tr><td>Giảm giá</td><td class="r">-${money(order.discount)}</td></tr>` : ""}
    <tr class="total"><td>TỔNG CỘNG</td><td class="r">${money(order.total)}</td></tr>
    <tr><td>Thanh toán</td><td class="r">${paymentLabel(order.paymentMethod)}</td></tr>
    ${order.cashGiven ? `<tr><td>Khách đưa</td><td class="r">${money(order.cashGiven)}</td></tr>
    <tr><td>Tiền thừa</td><td class="r">${money(order.change)}</td></tr>` : ""}
  </table>
  <hr>
  <div class="c">${escapeHtml(store.receiptFooter || "Cảm ơn quý khách!")}</div>
  <script>window.onload=function(){window.print();setTimeout(function(){window.close()},300)}</script>
</body></html>`);
  win.document.close();
  return true;
}
