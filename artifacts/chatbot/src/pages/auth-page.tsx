import { useState } from "react";
import { register, login, guestLogin } from "@workspace/api-client-react";
import { useAuth } from "@/context/auth";
import { Eye, EyeOff, User, Lock, Zap, Ghost } from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = "login" | "register" | "guest";

export default function AuthPage() {
  const { refetch } = useAuth();
  const [tab, setTab] = useState<Tab>("login");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [loginForm, setLoginForm] = useState({ username: "", password: "", rememberMe: false });
  const [registerForm, setRegisterForm] = useState({ username: "", password: "", displayName: "", rememberMe: false });
  const [guestName, setGuestName] = useState("");

  const handle = async (fn: () => Promise<void>) => {
    setError("");
    setLoading(true);
    try {
      await fn();
      refetch();
    } catch (e: any) {
      setError(e?.data?.error ?? e?.message ?? "Ceva n-a mers bine 😬");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = () => handle(async () => {
    await login({ data: loginForm });
  });

  const handleRegister = () => handle(async () => {
    await register({ data: registerForm });
  });

  const handleGuest = () => handle(async () => {
    if (!guestName.trim()) throw new Error("Bagă un nume, frate 😅");
    await guestLogin({ data: { displayName: guestName.trim() } });
  });

  const tabs: { id: Tab; label: string; emoji: string }[] = [
    { id: "login", label: "Login", emoji: "🔑" },
    { id: "register", label: "Cont nou", emoji: "✨" },
    { id: "guest", label: "Guest", emoji: "👤" },
  ];

  return (
    <div className="animated-bg min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />

      <div className="relative z-10 w-full max-w-md fade-in">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-purple-500/10 border border-purple-500/30 mb-4 float-anim glow-pulse">
            <Ghost size={38} className="text-purple-400" />
          </div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-400 via-blue-400 to-cyan-400 bg-clip-text text-transparent">
            ByteGhost
          </h1>
          <p className="text-white/40 text-sm mt-2">AI personal de cartier. Fără filtre. 🔥</p>
        </div>

        {/* Card */}
        <div className="glass-dark rounded-2xl overflow-hidden">
          {/* Tabs */}
          <div className="flex border-b border-white/8">
            {tabs.map(t => (
              <button
                key={t.id}
                onClick={() => { setTab(t.id); setError(""); }}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-3.5 text-sm font-medium transition-all",
                  tab === t.id
                    ? "bg-purple-500/10 text-purple-300 border-b-2 border-purple-500"
                    : "text-white/40 hover:text-white/70 hover:bg-white/3"
                )}
              >
                <span>{t.emoji}</span> {t.label}
              </button>
            ))}
          </div>

          <div className="p-6 space-y-4">
            {/* LOGIN */}
            {tab === "login" && (
              <div className="space-y-3 fade-in">
                <InputField icon={<User size={15}/>} placeholder="Username" value={loginForm.username}
                  onChange={v => setLoginForm(p => ({...p, username: v}))} />
                <InputField icon={<Lock size={15}/>} placeholder="Parola" value={loginForm.password}
                  onChange={v => setLoginForm(p => ({...p, password: v}))} type={showPass?"text":"password"}
                  suffix={<button onClick={()=>setShowPass(!showPass)} className="text-white/30 hover:text-white/60">{showPass?<EyeOff size={14}/>:<Eye size={14}/>}</button>}
                  onEnter={handleLogin} />
                <RememberMe checked={loginForm.rememberMe} onChange={v=>setLoginForm(p=>({...p,rememberMe:v}))} />
                <AuthButton onClick={handleLogin} loading={loading} label="Intru 🔑" />
              </div>
            )}

            {/* REGISTER */}
            {tab === "register" && (
              <div className="space-y-3 fade-in">
                <p className="text-white/40 text-xs text-center">Nu trebuie date reale. Orice username merge. 👌</p>
                <InputField icon={<User size={15}/>} placeholder="Cum să te strig? (display name)" value={registerForm.displayName}
                  onChange={v => setRegisterForm(p => ({...p, displayName: v}))} />
                <InputField icon={<User size={15}/>} placeholder="Username (unic)" value={registerForm.username}
                  onChange={v => setRegisterForm(p => ({...p, username: v}))} />
                <InputField icon={<Lock size={15}/>} placeholder="Parola" value={registerForm.password}
                  onChange={v => setRegisterForm(p => ({...p, password: v}))} type={showPass?"text":"password"}
                  suffix={<button onClick={()=>setShowPass(!showPass)} className="text-white/30 hover:text-white/60">{showPass?<EyeOff size={14}/>:<Eye size={14}/>}</button>}
                  onEnter={handleRegister} />
                <RememberMe checked={registerForm.rememberMe} onChange={v=>setRegisterForm(p=>({...p,rememberMe:v}))} />
                <AuthButton onClick={handleRegister} loading={loading} label="Creez contul ✨" />
              </div>
            )}

            {/* GUEST */}
            {tab === "guest" && (
              <div className="space-y-4 fade-in">
                <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl p-3 text-xs text-amber-300/80">
                  <p className="font-medium mb-1">👤 Mod Guest — limitat</p>
                  <p className="text-amber-300/60">Câteva mesaje gratuit. Înregistrează-te pentru mai mult, fără date reale!</p>
                </div>
                <InputField icon={<User size={15}/>} placeholder="Ce nume vrei să ai?" value={guestName}
                  onChange={setGuestName} onEnter={handleGuest} />
                <AuthButton onClick={handleGuest} loading={loading} label="Continui ca guest 👤" variant="secondary" />
              </div>
            )}

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm text-center">
                {error}
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-white/20 text-xs mt-4">
          ByteGhost — AI fără filtre, cu memorie 🧠
        </p>
      </div>
    </div>
  );
}

function InputField({ icon, placeholder, value, onChange, type = "text", suffix, onEnter }: {
  icon?: React.ReactNode;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  suffix?: React.ReactNode;
  onEnter?: () => void;
}) {
  return (
    <div className="flex items-center gap-3 bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus-within:border-purple-500/40 transition-colors">
      {icon && <span className="text-white/30 flex-shrink-0">{icon}</span>}
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key === "Enter" && onEnter?.()}
        className="flex-1 bg-transparent text-white/90 text-sm placeholder:text-white/25 outline-none"
      />
      {suffix}
    </div>
  );
}

function RememberMe({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer text-sm text-white/50 hover:text-white/70 transition-colors">
      <div
        onClick={() => onChange(!checked)}
        className={cn(
          "w-4 h-4 rounded border transition-all flex-shrink-0",
          checked ? "bg-purple-500 border-purple-500" : "border-white/20 bg-transparent"
        )}
      >
        {checked && <svg viewBox="0 0 12 12" className="w-full h-full text-white p-0.5"><path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round"/></svg>}
      </div>
      Ține-mă logat 💾
    </label>
  );
}

function AuthButton({ onClick, loading, label, variant = "primary" }: {
  onClick: () => void;
  loading: boolean;
  label: string;
  variant?: "primary" | "secondary";
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={cn(
        "w-full py-3 rounded-xl font-semibold text-sm transition-all",
        variant === "primary"
          ? "bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white shadow-lg shadow-purple-500/20"
          : "bg-white/8 border border-white/15 text-white/80 hover:bg-white/12",
        loading && "opacity-60 cursor-not-allowed"
      )}
    >
      {loading ? "Se încarcă..." : label}
    </button>
  );
}
