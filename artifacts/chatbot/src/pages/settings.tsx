import { useState, useEffect } from "react";
import { useListUsers, useUpdateUser, useGetSettings, useUpdateSettings } from "@workspace/api-client-react";
import { getListUsersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "@/context/auth";
import {
  ArrowLeft, Shield, ShieldOff, Save, Users, Settings2,
  AlertTriangle, CheckCircle2, Edit3, X, Check, Ghost, Crown
} from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = "users" | "prompt";

export default function SettingsPage() {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("users");
  const queryClient = useQueryClient();

  const { data: users = [], isLoading: loadingUsers } = useListUsers();
  const { data: settings, isLoading: loadingSettings } = useGetSettings();
  const updateUser = useUpdateUser();
  const updateSettings = useUpdateSettings();

  const [systemPrompt, setSystemPrompt] = useState("");
  const [botName, setBotName] = useState("");
  const [guestLimit, setGuestLimit] = useState(10);
  const [savedPrompt, setSavedPrompt] = useState(false);
  const [editingLimit, setEditingLimit] = useState<string | null>(null);
  const [limitInput, setLimitInput] = useState("");
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");

  useEffect(() => {
    if (settings) {
      setSystemPrompt(settings.systemPrompt);
      setBotName(settings.botName);
      setGuestLimit(settings.guestMessageLimit);
    }
  }, [settings]);

  if (!user?.isAdmin) {
    return (
      <div className="animated-bg flex items-center justify-center h-screen">
        <div className="orb orb-1"/><div className="orb orb-2"/>
        <div className="text-center">
          <p className="text-red-400 text-lg font-bold mb-2">🚫 Acces interzis</p>
          <p className="text-white/40 text-sm mb-4">Doar adminul poate vedea asta</p>
          <button onClick={() => navigate("/")} className="text-purple-400 text-sm hover:text-purple-300">← Înapoi</button>
        </div>
      </div>
    );
  }

  const handleToggleBan = async (userId: string, current: boolean) => {
    await updateUser.mutateAsync({ userId, data: { isBanned: !current } });
    queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
  };

  const handleSaveLimit = async (userId: string) => {
    const val = parseInt(limitInput, 10);
    await updateUser.mutateAsync({ userId, data: { dailyLimit: isNaN(val) ? 0 : val } });
    queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
    setEditingLimit(null);
    setLimitInput("");
  };

  const handleSaveNote = async (userId: string) => {
    await updateUser.mutateAsync({ userId, data: { note: noteInput } });
    queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
    setEditingNote(null);
    setNoteInput("");
  };

  const handleSaveSettings = async () => {
    await updateSettings.mutateAsync({ data: { systemPrompt, botName, guestMessageLimit: guestLimit } });
    setSavedPrompt(true);
    setTimeout(() => setSavedPrompt(false), 2500);
  };

  const shortId = (id: string) => id.slice(0, 8) + "…";
  const formatDate = (d: string | Date) => {
    try { return new Date(d).toLocaleString("ro-RO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); }
    catch { return String(d); }
  };

  return (
    <div className="animated-bg flex flex-col h-screen relative">
      <div className="orb orb-1"/><div className="orb orb-2"/><div className="orb orb-3"/>

      {/* Header */}
      <div className="relative z-10 flex items-center gap-4 px-6 py-4 border-b border-white/8 glass-dark">
        <button onClick={() => navigate("/")} className="flex items-center gap-2 text-white/40 hover:text-white/80 transition-colors text-sm">
          <ArrowLeft size={15} /> Înapoi
        </button>
        <div className="flex-1" />
        <div className="flex items-center gap-2">
          <Ghost size={16} className="text-purple-400"/>
          <h1 className="font-bold text-white/90 text-sm">Admin Panel</h1>
          <Crown size={13} className="text-yellow-400"/>
        </div>
        <div className="flex-1" />
      </div>

      {/* Tabs */}
      <div className="relative z-10 flex border-b border-white/8 px-6 glass-dark">
        {[{id:"users",icon:<Users size={14}/>,label:"Utilizatori"},{id:"prompt",icon:<Settings2 size={14}/>,label:"Personalizare"}].map(t => (
          <button key={t.id} onClick={() => setTab(t.id as Tab)}
            className={cn(
              "flex items-center gap-2 px-4 py-3.5 text-sm border-b-2 transition-colors",
              tab === t.id ? "border-purple-500 text-purple-300" : "border-transparent text-white/40 hover:text-white/70"
            )}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6 relative z-10">
        {tab === "users" && (
          <div className="space-y-4">
            <p className="text-white/40 text-sm">{users.length} utilizator{users.length !== 1 ? "i" : ""} înregistrat{users.length !== 1 ? "i" : ""}</p>

            {loadingUsers && <div className="text-white/30 text-sm text-center py-12">Se încarcă...</div>}

            {!loadingUsers && users.length === 0 && (
              <div className="text-white/25 text-sm text-center py-12">Nimeni nu a folosit botul încă. 👻</div>
            )}

            {!loadingUsers && users.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-white/8">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/8 bg-white/3">
                      {["User","Tip","IP","Ultimul acces","Total","Azi","Limită/zi","Notă","Status","Acțiuni"].map(h => (
                        <th key={h} className="text-left px-3 py-3 text-white/35 font-medium text-xs whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => (
                      <tr key={u.userId} className={cn("border-b border-white/5 hover:bg-white/2 transition-colors", u.isBanned && "bg-red-500/5")}>
                        <td className="px-3 py-3">
                          <div className="font-medium text-white/80 text-xs">{u.displayName}</div>
                          <div className="text-white/30 font-mono text-xs">{u.username ? `@${u.username}` : shortId(u.userId)}</div>
                        </td>
                        <td className="px-3 py-3">
                          <span className={cn("text-xs px-2 py-0.5 rounded-full border", u.isGuest ? "border-amber-500/30 text-amber-400 bg-amber-500/10" : "border-blue-500/30 text-blue-400 bg-blue-500/10")}>
                            {u.isGuest ? "guest" : "user"}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-white/50 font-mono text-xs">{u.ip || "-"}</td>
                        <td className="px-3 py-3 text-white/45 text-xs whitespace-nowrap">{formatDate(u.lastSeen)}</td>
                        <td className="px-3 py-3 text-white/70 text-center">{u.totalMessages}</td>
                        <td className="px-3 py-3 text-center">
                          <span className={cn("font-medium", u.dailyLimit > 0 && u.todayMessages >= u.dailyLimit ? "text-red-400" : "text-white/70")}>
                            {u.todayMessages}{u.dailyLimit > 0 && <span className="text-white/30">/{u.dailyLimit}</span>}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center">
                          {editingLimit === u.userId ? (
                            <div className="flex items-center gap-1 justify-center">
                              <input type="number" value={limitInput} onChange={e => setLimitInput(e.target.value)}
                                placeholder="0=∞" className="w-14 bg-white/10 border border-white/20 rounded px-2 py-1 text-xs text-white text-center outline-none"
                                onKeyDown={e => { if(e.key==="Enter") handleSaveLimit(u.userId); if(e.key==="Escape") setEditingLimit(null); }} autoFocus />
                              <button onClick={() => handleSaveLimit(u.userId)} className="text-green-400 hover:text-green-300"><Check size={12}/></button>
                              <button onClick={() => setEditingLimit(null)} className="text-white/30"><X size={12}/></button>
                            </div>
                          ) : (
                            <button onClick={() => { setEditingLimit(u.userId); setLimitInput(String(u.dailyLimit)); }}
                              className="flex items-center gap-1 mx-auto text-xs">
                              <span className={u.dailyLimit > 0 ? "text-yellow-400" : "text-white/35"}>{u.dailyLimit > 0 ? `${u.dailyLimit}/zi` : "∞"}</span>
                              <Edit3 size={10} className="opacity-40"/>
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {editingNote === u.userId ? (
                            <div className="flex items-center gap-1">
                              <input type="text" value={noteInput} onChange={e => setNoteInput(e.target.value)} placeholder="Notă…"
                                className="w-24 bg-white/10 border border-white/20 rounded px-2 py-1 text-xs text-white outline-none"
                                onKeyDown={e => { if(e.key==="Enter") handleSaveNote(u.userId); if(e.key==="Escape") setEditingNote(null); }} autoFocus />
                              <button onClick={() => handleSaveNote(u.userId)} className="text-green-400"><Check size={12}/></button>
                              <button onClick={() => setEditingNote(null)} className="text-white/30"><X size={12}/></button>
                            </div>
                          ) : (
                            <button onClick={() => { setEditingNote(u.userId); setNoteInput(u.note ?? ""); }}
                              className="flex items-center gap-1 text-xs text-white/40 hover:text-white/70">
                              <span>{u.note || <span className="italic opacity-50">notă...</span>}</span>
                              <Edit3 size={10} className="opacity-40"/>
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {u.isBanned ? (
                            <span className="flex items-center gap-1 text-red-400 text-xs"><AlertTriangle size={11}/> Banat</span>
                          ) : (
                            <span className="flex items-center gap-1 text-green-400 text-xs"><CheckCircle2 size={11}/> Activ</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <button onClick={() => handleToggleBan(u.userId, u.isBanned)}
                            className={cn("flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors",
                              u.isBanned ? "bg-green-500/10 border border-green-500/25 text-green-400 hover:bg-green-500/20"
                                : "bg-red-500/10 border border-red-500/25 text-red-400 hover:bg-red-500/20")}>
                            {u.isBanned ? <><ShieldOff size={11}/> Debanează</> : <><Shield size={11}/> Banează</>}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "prompt" && (
          <div className="max-w-2xl space-y-6">
            <div className="glass-dark rounded-2xl p-6 space-y-5 border border-white/8">
              <h3 className="text-white/80 font-semibold text-sm flex items-center gap-2">
                <Ghost size={15} className="text-purple-400"/> Setări bot
              </h3>
              <div className="space-y-2">
                <label className="text-white/50 text-xs font-medium uppercase tracking-wide">Nume bot</label>
                <input type="text" value={botName} onChange={e => setBotName(e.target.value)} placeholder="ByteGhost"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-purple-500/40 transition-colors" />
              </div>
              <div className="space-y-2">
                <label className="text-white/50 text-xs font-medium uppercase tracking-wide">Limită mesaje guest / zi</label>
                <input type="number" value={guestLimit} onChange={e => setGuestLimit(parseInt(e.target.value,10)||10)} min={1} max={100}
                  className="w-32 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-purple-500/40 transition-colors" />
                <p className="text-white/25 text-xs">Numărul de mesaje permise per guest pe zi</p>
              </div>
            </div>

            <div className="glass-dark rounded-2xl p-6 space-y-4 border border-white/8">
              <h3 className="text-white/80 font-semibold text-sm">System Prompt</h3>
              <p className="text-white/30 text-xs">Definește personalitatea și comportamentul botului.</p>
              <textarea value={systemPrompt} onChange={e => setSystemPrompt(e.target.value)} rows={16}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-purple-500/40 transition-colors resize-none font-mono leading-relaxed" />
              <p className="text-white/25 text-xs">{systemPrompt.length} caractere</p>
            </div>

            <button onClick={handleSaveSettings} disabled={updateSettings.isPending}
              className={cn("flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-all",
                savedPrompt ? "bg-green-500/15 border border-green-500/30 text-green-400"
                  : "bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white shadow-lg shadow-purple-500/20")}>
              {savedPrompt ? <><CheckCircle2 size={15}/> Salvat! ✅</> : <><Save size={15}/> {updateSettings.isPending ? "Se salvează..." : "Salvează setările"}</>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
