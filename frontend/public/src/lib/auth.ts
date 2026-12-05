// Auth context — diisi AppShell setelah /auth/me sukses; halaman membaca lewat useAuth().
import { createContext, useContext } from "react";
import type { User } from "./types";

export const AuthContext = createContext<User | null>(null);

export function useAuth(): User {
  const user = useContext(AuthContext);
  if (!user) throw new Error("useAuth harus dipakai di dalam AppShell.");
  return user;
}
