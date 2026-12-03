import { ChartNoAxesCombined } from "lucide-react";
import { money } from "../utils/format";

// data: [{ label: "T2 01/12", value: 120000 }, ...] — doanh thu 7 ngày gần nhất
function SalesChart({ data = [] }) {
  const max = Math.max(0, ...data.map((item) => item.value));
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="content-card">
      <div className="card-heading">
        <div>
          <h3>Doanh thu</h3>
          <p>Đơn hoàn thành trong 7 ngày gần nhất</p>
        </div>
        <span className="card-badge">{money(total)}</span>
      </div>

      {max === 0 ? (
        <div className="empty-chart">
          <ChartNoAxesCombined size={45} />
          <h3>Chưa có dữ liệu</h3>
          <p>Doanh thu sẽ được hiển thị khi có đơn hàng hoàn thành.</p>
        </div>
      ) : (
        <div className="bar-chart" role="img" aria-label="Biểu đồ doanh thu 7 ngày">
          {data.map((item) => (
            <div className="bar-col" key={item.label} title={`${item.label}: ${money(item.value)}`}>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ height: `${Math.max((item.value / max) * 100, item.value ? 4 : 0)}%` }}
                />
              </div>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default SalesChart;
