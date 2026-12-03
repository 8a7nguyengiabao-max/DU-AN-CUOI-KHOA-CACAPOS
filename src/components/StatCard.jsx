function StatCard({ title, value, icon: Icon, unit }) {
  return (
    <div className="stat-card">
      <div className="stat-info">
        <p>{title}</p>
        <h2>
          {value}
          {unit && <span>{unit}</span>}
        </h2>
      </div>

      <div className="stat-icon">
        <Icon size={25} />
      </div>
    </div>
  );
}
export default StatCard;

