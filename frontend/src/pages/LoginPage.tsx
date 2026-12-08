import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Droplets, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost } from "@/lib/api";
import { formatApiError } from "@/lib/format";
import { beginSession } from "@/lib/session";
import type { User } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<User>("/auth/me"),
    retry: false,
    staleTime: 5 * 60_000,
  });

  const login = useMutation({
    mutationFn: () => apiPost<User>("/auth/login", { username: username.trim(), password }),
    onSuccess: (user) => {
      beginSession();
      toast.success(`Selamat datang, ${user.name}`);
      navigate("/", { replace: true });
    },
    onError: (error) => toast.error("Gagal masuk", { description: formatApiError(error) }),
  });

  if (me.isPending) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background" data-testid="login-splash">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
      </div>
    );
  }
  if (me.isSuccess) return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
      <div
        className="w-full max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
        data-testid="login-card"
      >
        <div className="flex items-center gap-3 bg-[#14532D] px-6 py-6 text-white">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-[#22C55E]">
            <Droplets className="h-7 w-7" />
          </div>
          <div>
            <p className="text-xl font-bold leading-tight">MONITORING OLI</p>
            <p className="text-sm text-emerald-100">Sistem Monitoring Oli Mesin Boom Sprayer</p>
          </div>
        </div>
        <form
          className="space-y-5 px-6 py-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!login.isPending) login.mutate();
          }}
          data-testid="login-form"
        >
          <div className="space-y-1.5">
            <Label htmlFor="username" className="text-base font-semibold text-slate-700">
              Username
            </Label>
            <Input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-11 text-base"
              placeholder="mis. admin"
              autoComplete="username"
              data-testid="login-input-username"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-base font-semibold text-slate-700">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-11 text-base"
              placeholder="Password Anda"
              autoComplete="current-password"
              data-testid="login-input-password"
              required
            />
          </div>
          <Button
            type="submit"
            size="lg"
            className="h-12 w-full text-base font-bold"
            disabled={login.isPending}
            data-testid="login-submit-button"
          >
            {login.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Masuk"}
          </Button>
        </form>
        <div className="border-t border-slate-100 bg-slate-50 px-6 py-4 text-sm leading-relaxed text-slate-600">
          <p className="font-semibold text-slate-700">Akun contoh:</p>
          <p>
            Admin: <span className="font-mono font-medium text-slate-800">admin / admin123</span>
          </p>
          <p>
            Supervisor: <span className="font-mono font-medium text-slate-800">supervisor / supervisor123</span>
          </p>
        </div>
      </div>
    </div>
  );
}
