import { useState } from "react";
import { NavLink, Navigate, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpCircle,
  BarChart3,
  Droplets,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PackagePlus,
  Settings,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import { AuthContext } from "@/lib/auth";
import { endSession } from "@/lib/session";
import type { User } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, adminOnly: false, testid: "nav-dashboard" },
  { to: "/stock", label: "Stok Oli", icon: Droplets, adminOnly: false, testid: "nav-stock" },
  { to: "/usage", label: "Input Pengeluaran", icon: ArrowUpCircle, adminOnly: true, testid: "nav-usage" },
  { to: "/additions", label: "Input Penambahan", icon: PackagePlus, adminOnly: true, testid: "nav-additions" },
  { to: "/evaluation", label: "Evaluasi Mingguan", icon: BarChart3, adminOnly: false, testid: "nav-evaluation" },
  { to: "/reports", label: "Laporan", icon: FileText, adminOnly: false, testid: "nav-reports" },
  { to: "/settings", label: "Pengaturan", icon: Settings, adminOnly: true, testid: "nav-settings" },
];

function Splash() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-background" data-testid="app-splash">
      <div className="flex flex-col items-center gap-3 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
        <p className="text-base font-medium">Memuat aplikasi…</p>
      </div>
    </div>
  );
}

function SidebarBrand() {
  return (
    <div className="flex items-center gap-3 border-b border-[#166534] px-4 py-5" data-testid="sidebar-brand">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[#22C55E] text-white">
        <Droplets className="h-6 w-6" />
      </div>
      <div>
        <p className="text-base font-bold leading-tight text-white">MONITORING OLI</p>
        <p className="text-xs text-emerald-100">Boom Sprayer</p>
      </div>
    </div>
  );
}

function SidebarNav({ user, onNavigate }: { user: User; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1 p-3" data-testid="sidebar-nav">
      {NAV.filter((item) => !item.adminOnly || user.role === "admin").map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          data-testid={item.testid}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex h-11 items-center gap-3 rounded-md px-3 text-base font-medium transition-colors ${
              isActive ? "bg-[#166534] text-white" : "text-emerald-50 hover:bg-[#15803D]"
            }`
          }
        >
          <item.icon className="h-5 w-5 shrink-0" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AppShell() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<User>("/auth/me"),
    retry: false,
    staleTime: 5 * 60_000,
  });

  if (isPending) return <Splash />;
  if (isError || !data) return <Navigate to="/login" replace />;

  return (
    <AuthContext.Provider value={data}>
      <ShellLayout user={data} />
    </AuthContext.Provider>
  );
}

function ShellLayout({ user }: { user: User }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-svh bg-background">
      {/* Sidebar desktop */}
      <aside
        className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar lg:flex print:hidden"
        data-testid="sidebar"
      >
        <SidebarBrand />
        <SidebarNav user={user} />
        <p className="mt-auto p-4 text-xs leading-relaxed text-emerald-100/70">
          Pemantauan stok &amp; penggunaan oli mesin boom sprayer.
        </p>
      </aside>

      {/* Sidebar mobile */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="w-64 bg-sidebar p-0 text-white [&>button]:text-white"
          data-testid="sidebar-mobile"
        >
          <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
          <SidebarBrand />
          <SidebarNav user={user} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="lg:pl-64 print:pl-0">
        <header
          className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-white px-4 lg:px-6 print:hidden"
          data-testid="app-header"
        >
          <Button
            variant="outline"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu"
            data-testid="menu-toggle-button"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base lg:text-lg" data-testid="header-app-name">
              SISTEM MONITORING OLI MESIN BOOM SPRAYER
            </h1>
          </div>
          <div className="hidden items-center gap-2 text-right sm:flex">
            <div>
              <p className="text-sm font-semibold leading-tight text-slate-900" data-testid="header-user-name">
                {user.name}
              </p>
              <Badge
                className={
                  user.role === "admin"
                    ? "border border-emerald-200 bg-emerald-100 text-emerald-900 text-xs font-semibold"
                    : "border border-sky-200 bg-sky-100 text-sky-900 text-xs font-semibold"
                }
                data-testid="header-user-role"
              >
                {user.role === "admin" ? "Admin" : "Supervisor"}
              </Badge>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-10 gap-2"
            onClick={() => void endSession()}
            data-testid="logout-button"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </Button>
        </header>
        <main className="p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
