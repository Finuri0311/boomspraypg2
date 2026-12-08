import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";

// Supervisor tidak boleh membuka halaman input/pengaturan — alihkan ke dashboard.
export default function RequireAdmin({ children }: { children: ReactNode }) {
  const user = useAuth();
  if (user.role !== "admin") return <Navigate to="/" replace />;
  return <>{children}</>;
}
