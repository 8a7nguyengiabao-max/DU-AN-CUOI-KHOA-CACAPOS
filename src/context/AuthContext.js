import { createContext } from "react";

// Chứa: user (Firebase Auth), profile (document users/{uid}), role, isAdmin, loading
export const AuthContext = createContext(null);
