import { useState, useEffect } from "react";
import { useListUsers, useUpdateUser, useGetSettings, useUpdateSettings } from "@workspace/api-client-react";
import { getListUsersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  ArrowLeft, Shield, ShieldOff, Save, Users, Settings2,
  AlertTriangle, CheckCircle2, Edit3, X, Check
} from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = "users" | "prompt";

export default function SettingsPage() {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<Tab>("users");
  const queryClient = useQueryClient();

  const { data: users = [], isLoading: loadingUsers } = useListUsers();
  const { data: settings, isLoading: loadingSettings } = useGetSettings();
  const updateUser = useUpdateUser();
  const updateSettings = useUpdateSettings();

  const [systemPrompt, setSystemPrompt] = useState("");
  const [botName, setBotName] = useState("");
  const [savedPrompt, setSavedPrompt] = useState(false);
  const [editingLimit, setEditingLimit] = useState<string | null>(null);
  const [limitInput, setLimitInput] = useState("");
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");

  useEffect(() => {
    if (settings) {
      setSystemPrompt(settings.systemPrompt);
      setBotName(settings.botName);
    }
  }, [settings]);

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
    await updateSettings.mutateAsync({ data: { systemPrompt, botName } });
    setSavedPrompt(true);
    setTimeout(() => setSavedPrompt(false), 2000);
  };

  const shortId = (id: string) => id.slice(0, 8) + "...";

  const formatDate = (d: string) => {
    try {
      return new Date(d).toLocaleString("ro-RO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch {
      return d;
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#0d0d0d] text-white">
      {/* Header */}
      <div className="flex items-center gap-4 px-6 py-4 border-b border-white/10 bg-[#111111]">
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2 text-white/40 hover:text-white/80 transition-colors text-sm"
        >
          <ArrowLeft size={16} />
          Înapoi la chat
        </button>
        <div className="flex-1" />
        <h1 className="font-bold text-white/90 text-base">Admin Panel</h1>
        <div className="flex-1" />
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10 px-6">
        <button
          onClick={() => setTab("users")}
          className={cn(
            "flex items-center gap-2 px-4 py-3 text-sm border-b-2 transition-colors",
            tab === "users"
              ? "border-purple-500 text-purple-400"
              : "border-transparent text-white/40 hover:text-white/70"
          )}
        >
          <Users size={15} />
          Utilizatori
        </button>
        <button
          onClick={() => setTab("prompt")}
          className={cn(
            "flex items-center gap-2 px-4 py-3 text-sm border-b-2 transition-colors",
            tab === "prompt"
              ? "border-purple-500 text-purple-400"
              : "border-transparent text-white/40 hover:text-white/70"
          )}
        >
          <Settings2 size={15} />
          Personalizare bot
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {tab === "users" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-white/40 text-sm">{users.length} utilizator{users.length !== 1 ? "i" : ""} înregistrat{users.length !== 1 ? "i" : ""}</p>
            </div>

            {loadingUsers && (
              <div className="text-white/30 text-sm text-center py-12">Se încarcă...</div>
            )}

            {!loadingUsers && users.length === 0 && (
              <div className="text-white/25 text-sm text-center py-12">
                Nimeni nu a folosit botul încă.
              </div>
            )}

            {!loadingUsers && users.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/3">
                      <th className="text-left px-4 py-3 text-white/40 font-medium">User ID</th>
                      <th className="text-left px-4 py-3 text-white/40 font-medium">IP</th>
                      <th className="text-left px-4 py-3 text-white/40 font-medium">Ultimul acces</th>
                      <th className="text-right px-4 py-3 text-white/40 font-medium">Total msg</th>
                      <th className="text-right px-4 py-3 text-white/40 font-medium">Azi</th>
                      <th className="text-center px-4 py-3 text-white/40 font-medium">Limită/zi</th>
                      <th className="text-left px-4 py-3 text-white/40 font-medium">Notă</th>
                      <th className="text-center px-4 py-3 text-white/40 font-medium">Status</th>
                      <th className="text-center px-4 py-3 text-white/40 font-medium">Acțiuni</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user, i) => (
                      <tr
                        key={user.userId}
                        className={cn(
                          "border-b border-white/5 transition-colors hover:bg-white/3",
                          user.isBanned && "bg-red-500/5"
                        )}
                      >
                        <td className="px-4 py-3 font-mono text-white/50 text-xs">
                          {shortId(user.userId)}
                        </td>
                        <td className="px-4 py-3 text-white/60 font-mono text-xs">
                          {user.ip || "-"}
                        </td>
                        <td className="px-4 py-3 text-white/50 text-xs">
                          {formatDate(user.lastSeen)}
                        </td>
                        <td className="px-4 py-3 text-right text-white/70">
                          {user.totalMessages}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className={cn(
                            "font-medium",
                            user.dailyLimit > 0 && user.todayMessages >= user.dailyLimit
                              ? "text-red-400"
                              : "text-white/70"
                          )}>
                            {user.todayMessages}
                            {user.dailyLimit > 0 && <span className="text-white/30">/{user.dailyLimit}</span>}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {editingLimit === user.userId ? (
                            <div className="flex items-center gap-1 justify-center">
                              <input
                                type="number"
                                value={limitInput}
                                onChange={(e) => setLimitInput(e.target.value)}
                                placeholder="0=∞"
                                className="w-16 bg-white/10 border border-white/20 rounded px-2 py-1 text-xs text-white text-center outline-none"
                                onKeyDown={(e) => { if (e.key === "Enter") handleSaveLimit(user.userId); if (e.key === "Escape") setEditingLimit(null); }}
                                autoFocus
                              />
                              <button onClick={() => handleSaveLimit(user.userId)} className="text-green-400 hover:text-green-300"><Check size={13} /></button>
                              <button onClick={() => setEditingLimit(null)} className="text-white/30 hover:text-white/60"><X size={13} /></button>
                            </div>
                          ) : (
                            <button
                              onClick={() => { setEditingLimit(user.userId); setLimitInput(String(user.dailyLimit)); }}
                              className="text-white/40 hover:text-white/80 transition-colors flex items-center gap-1 mx-auto"
                            >
                              <span className={user.dailyLimit > 0 ? "text-yellow-400" : "text-white/40"}>
                                {user.dailyLimit > 0 ? user.dailyLimit + "/zi" : "∞"}
                              </span>
                              <Edit3 size={11} className="opacity-50" />
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {editingNote === user.userId ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={noteInput}
                                onChange={(e) => setNoteInput(e.target.value)}
                                placeholder="Notă..."
                                className="w-28 bg-white/10 border border-white/20 rounded px-2 py-1 text-xs text-white outline-none"
                                onKeyDown={(e) => { if (e.key === "Enter") handleSaveNote(user.userId); if (e.key === "Escape") setEditingNote(null); }}
                                autoFocus
                              />
                              <button onClick={() => handleSaveNote(user.userId)} className="text-green-400 hover:text-green-300"><Check size={13} /></button>
                              <button onClick={() => setEditingNote(null)} className="text-white/30 hover:text-white/60"><X size={13} /></button>
                            </div>
                          ) : (
                            <button
                              onClick={() => { setEditingNote(user.userId); setNoteInput(user.note ?? ""); }}
                              className="text-white/40 hover:text-white/70 text-xs flex items-center gap-1"
                            >
                              <span>{user.note || <span className="opacity-40 italic">adaugă notă</span>}</span>
                              <Edit3 size={11} className="opacity-40 flex-shrink-0" />
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {user.isBanned ? (
                            <span className="inline-flex items-center gap-1 text-red-400 text-xs font-medium">
                              <AlertTriangle size={11} />
                              Banat
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-green-400 text-xs">
                              <CheckCircle2 size={11} />
                              Activ
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => handleToggleBan(user.userId, user.isBanned)}
                            className={cn(
                              "flex items-center gap-1.5 mx-auto px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                              user.isBanned
                                ? "bg-green-500/10 border border-green-500/30 text-green-400 hover:bg-green-500/20"
                                : "bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20"
                            )}
                          >
                            {user.isBanned ? (
                              <><ShieldOff size={12} /> Debanează</>
                            ) : (
                              <><Shield size={12} /> Banează</>
                            )}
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
            <div className="space-y-2">
              <label className="text-white/60 text-sm font-medium">Nume bot</label>
              <input
                type="text"
                value={botName}
                onChange={(e) => setBotName(e.target.value)}
                placeholder="ByteGhost"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-purple-500/50 transition-colors"
              />
            </div>

            <div className="space-y-2">
              <label className="text-white/60 text-sm font-medium">System prompt</label>
              <p className="text-white/30 text-xs">Asta definește cum se comportă botul. Fii explicit.</p>
              <textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={14}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-purple-500/50 transition-colors resize-none font-mono leading-relaxed"
                placeholder="Ești un bot..."
              />
              <p className="text-white/25 text-xs">{systemPrompt.length} caractere</p>
            </div>

            <button
              onClick={handleSaveSettings}
              disabled={updateSettings.isPending}
              className={cn(
                "flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all",
                savedPrompt
                  ? "bg-green-500/20 border border-green-500/40 text-green-400"
                  : "bg-purple-500 hover:bg-purple-400 text-white"
              )}
            >
              {savedPrompt ? (
                <><CheckCircle2 size={15} /> Salvat!</>
              ) : (
                <><Save size={15} /> {updateSettings.isPending ? "Se salvează..." : "Salvează setările"}</>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
