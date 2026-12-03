import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AuthProvider from "./context/AuthProvider";
import ProtectedRoute from "./routes/ProtectedRoute";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Sales from "./pages/Sales";
import Products from "./pages/Products";
import Categories from "./pages/Categories";
import Orders from "./pages/Order";
import Customers from "./pages/Customers";
import Employees from "./pages/Employees";
import Settings from "./pages/Settings";
import "./App.css";
import "./Modules.css";

// Mỗi route khai báo quyền cần có (xem bảng trong utils/permissions.js)
const privateRoutes = [
  { path: "/dashboard", element: <Dashboard />, permission: "dashboard.view" },
  { path: "/sales", element: <Sales />, permission: "sales.create" },
  { path: "/products", element: <Products />, permission: "products.manage" },
  { path: "/categories", element: <Categories />, permission: "categories.manage" },
  { path: "/orders", element: <Orders />, permission: "orders.view" },
  { path: "/customers", element: <Customers />, permission: "customers.manage" },
  { path: "/employees", element: <Employees />, permission: "employees.manage" },
  { path: "/settings", element: <Settings />, permission: "settings.account" },
];

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {privateRoutes.map(({ path, element, permission }) => (
            <Route
              key={path}
              path={path}
              element={<ProtectedRoute permission={permission}>{element}</ProtectedRoute>}
            />
          ))}

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
