import { useState, useRef, useEffect, useCallback } from "react";
import { useListConversations, useCreateConversation, useGetConversation, useDeleteConversation, logout } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListConversationsQueryKey, getGetConversationQueryKey } from "@workspace/api-client-react";
import {
  Send, Plus, Trash2, MessageSquare, Bot, User, Menu, X, Settings,
  LogOut, EyeOff, Eye, Zap, ChevronRight, Ghost, Crown, Info
} from "lucide-react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/auth";
import { cn } from "@/lib/utils";

interface Message {
  id?: number;
  role: "user" | "assistant" | "system";
  content: string;
  streaming?: boolean;
}

function formatContent(text: string) {
  return text
    .replace(/```(\w*)\n([\s\S]*?)```/g, (_: string, lang: string, code: string) =>
      `<pre><code class="lang-${lang}">${code.replace(/</g,"&lt;").replace(/>/g,"&gt;")}</code></pre>`)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>[\s\S]+?<\/li>)/g, "<ul>$1</ul>")
    .replace(/\n\n/g, "</p><p>")
    .replace(/\n/g, "<br/>")
    .replace(/^(?!<[huplb])(.+)$/gm, "<p>$1</p>");
}

export default function ChatPage() {
  const [, navigate] = useLocation();
  const { user, refetch: refetchUser } = useAuth();
  const [selectedConvoId, setSelectedConvoId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [streamingMessages, setStreamingMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [incognitoMode, setIncognitoMode] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const queryClient = useQueryClient();

  const { data: conversations = [] } = useListConversations({ query: { retry: false } });
  const { data: conversation } = useGetConversation(selectedConvoId ?? 0, {
    query: { enabled: selectedConvoId !== null },
  });
  const createConversation = useCreateConversation();
  const deleteConversation = useDeleteConversation();

  const messages: Message[] = selectedConvoId
    ? streamingMessages.length > 0
      ? streamingMessages
      : (conversation?.messages ?? []).map(m => ({ id: m.id, role: m.role as any, content: m.content }))
    : streamingMessages;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const autoResize = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 180) + "px";
    }
  };

  const handleNewChat = () => {
    setSelectedConvoId(null);
    setStreamingMessages([]);
    setInput("");
    setLimitError(null);
    if (window.innerWidth < 640) setSidebarOpen(false);
  };

  const handleSelectConvo = (id: number) => {
    setSelectedConvoId(id);
    setStreamingMessages([]);
    setLimitError(null);
    if (window.innerWidth < 640) setSidebarOpen(false);
  };

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteConversation.mutateAsync({ id });
    queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    if (selectedConvoId === id) { setSelectedConvoId(null); setStreamingMessages([]); }
  };

  const handleLogout = async () => {
    await logout();
    refetchUser();
  };

  const handleSend = useCallback(async () => {
    if (!input.trim() || isStreaming) return;
    const userMessage: Message = { role: "user", content: input.trim() };
    const currentInput = input.trim();
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setIsStreaming(true);
    setLimitError(null);

    let convoId = selectedConvoId;
    const existingMessages = selectedConvoId && conversation?.messages
      ? conversation.messages.map(m => ({ id: m.id, role: m.role as any, content: m.content }))
      : [];
    const allMessages = [...existingMessages, userMessage];
    setStreamingMessages([...allMessages, { role: "assistant", content: "", streaming: true }]);

    try {
      if (!convoId) {
        const title = currentInput.slice(0, 50) + (currentInput.length > 50 ? "..." : "");
        const newConvo = await createConversation.mutateAsync({ data: { title, isIncognito: incognitoMode } });
        convoId = newConvo.id;
        setSelectedConvoId(convoId);
        if (!incognitoMode) queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
      }

      const response = await fetch(`/api/openai/conversations/${convoId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: currentInput }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (response.status === 429) {
          setLimitError(data.message ?? "Ai atins limita. 😬");
          setStreamingMessages(allMessages);
          return;
        }
        if (response.status === 403) {
          setLimitError(data.message ?? "Ai fost banat. 🚫");
          setStreamingMessages(allMessages);
          return;
        }
        throw new Error("Request failed");
      }

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let assistantContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        for (const line of text.split("\n")) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.content) {
                assistantContent += data.content;
                setStreamingMessages([...allMessages, { role: "assistant", content: assistantContent, streaming: true }]);
              }
              if (data.done) {
                setStreamingMessages([...allMessages, { role: "assistant", content: assistantContent }]);
                if (!incognitoMode) queryClient.invalidateQueries({ queryKey: getGetConversationQueryKey(convoId!) });
                refetchUser();
              }
            } catch {}
          }
        }
      }
    } catch (err) {
      setStreamingMessages([...allMessages, { role: "assistant", content: "Ceva n-a mers bine, mai încearcă 😬" }]);
    } finally {
      setIsStreaming(false);
    }
  }, [input, isStreaming, selectedConvoId, conversation, createConversation, incognitoMode, queryClient, refetchUser]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const today = new Date().toISOString().split("T")[0];
  const todayMsgs = user?.todayMessages ?? 0;
  const limit = user?.isGuest ? (user?.guestDailyLimit ?? 10) : (user?.dailyLimit ?? 0);
  const remaining = limit > 0 ? Math.max(0, limit - todayMsgs) : null;
  const usagePercent = limit > 0 ? Math.min(100, (todayMsgs / limit) * 100) : 0;

  return (
    <div className="animated-bg flex h-screen overflow-hidden relative">
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />

      {/* Mobile overlay */}
      {sidebarOpen && window.innerWidth < 640 && (
        <div className="fixed inset-0 bg-black/60 z-40 sm:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <div className={cn(
        "flex flex-col glass-dark border-r border-white/8 transition-all duration-300 flex-shrink-0 relative z-50",
        sidebarOpen ? "w-72 sm:w-64" : "w-0 overflow-hidden",
        "sm:relative fixed h-full"
      )}>
        {/* Sidebar header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/8">
          <div className="flex items-center gap-2">
            <Ghost size={18} className="text-purple-400" />
            <span className="font-bold text-white/90 text-sm bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">ByteGhost</span>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="text-white/30 hover:text-white/70 transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* New chat button */}
        <div className="p-3">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 hover:bg-purple-500/20 transition-all text-sm text-purple-300 hover:text-purple-200 font-medium"
          >
            <Plus size={15} />
            Chat nou
            {incognitoMode && <EyeOff size={13} className="ml-auto text-amber-400" />}
          </button>
        </div>

        {/* Incognito toggle */}
        <div className="px-3 pb-2">
          <button
            onClick={() => setIncognitoMode(!incognitoMode)}
            className={cn(
              "w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs transition-all",
              incognitoMode
                ? "bg-amber-500/10 border border-amber-500/20 text-amber-300"
                : "bg-white/3 border border-white/8 text-white/40 hover:text-white/60"
            )}
          >
            {incognitoMode ? <EyeOff size={13} /> : <Eye size={13} />}
            {incognitoMode ? "Mod Incognito activ 🕵️" : "Activează incognito"}
          </button>
        </div>

        {/* Conversations */}
        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-0.5">
          {conversations.map(convo => (
            <div
              key={convo.id}
              onClick={() => handleSelectConvo(convo.id)}
              className={cn(
                "group flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-all text-sm",
                selectedConvoId === convo.id
                  ? "bg-purple-500/15 border border-purple-500/20 text-white"
                  : "text-white/50 hover:bg-white/5 hover:text-white/80 border border-transparent"
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare size={12} className="flex-shrink-0 opacity-60" />
                <span className="truncate text-xs">{convo.title}</span>
              </div>
              <button
                onClick={e => handleDelete(convo.id, e)}
                className="flex-shrink-0 opacity-0 group-hover:opacity-100 text-white/20 hover:text-red-400 transition-all ml-1"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {conversations.length === 0 && (
            <p className="text-white/20 text-xs text-center py-6">Niciun chat salvat 👻</p>
          )}
        </div>

        {/* User panel */}
        <div className="p-3 border-t border-white/8">
          {/* Usage bar */}
          {limit > 0 && (
            <div className="mb-3 px-1">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-white/40">Mesaje azi</span>
                <span className={cn(remaining === 0 ? "text-red-400" : "text-white/60")}>
                  {todayMsgs}/{limit}
                </span>
              </div>
              <div className="h-1.5 bg-white/8 rounded-full overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    usagePercent >= 90 ? "bg-red-500" : usagePercent >= 70 ? "bg-amber-500" : "bg-purple-500"
                  )}
                  style={{ width: `${usagePercent}%` }}
                />
              </div>
              {user?.isGuest && (
                <p className="text-white/30 text-xs mt-1.5 text-center">
                  Înregistrează-te pentru mai mult 🔓
                </p>
              )}
            </div>
          )}

          {/* User info */}
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors"
            >
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0",
                user?.isAdmin ? "bg-gradient-to-br from-yellow-500 to-orange-500 text-white"
                  : user?.isGuest ? "bg-white/10 text-white/60"
                  : "bg-gradient-to-br from-purple-600 to-blue-600 text-white"
              )}>
                {user?.isAdmin ? "👑" : user?.displayName?.[0]?.toUpperCase() ?? "?"}
              </div>
              <div className="flex-1 min-w-0 text-left">
                <div className="text-sm font-medium text-white/80 truncate flex items-center gap-1">
                  {user?.displayName}
                  {user?.isAdmin && <Crown size={11} className="text-yellow-400 flex-shrink-0" />}
                </div>
                <div className="text-xs text-white/30">
                  {user?.isGuest ? "Guest 👤" : user?.isAdmin ? "Admin 👑" : `@${user?.username}`}
                </div>
              </div>
              <ChevronRight size={14} className="text-white/20" />
            </button>

            {showUserMenu && (
              <div className="absolute bottom-full left-0 right-0 mb-2 glass-dark rounded-xl overflow-hidden border border-white/10 z-50">
                {user?.isAdmin && (
                  <button
                    onClick={() => { navigate("/settings"); setShowUserMenu(false); }}
                    className="w-full flex items-center gap-2.5 px-4 py-3 text-sm text-yellow-400 hover:bg-yellow-500/10 transition-colors"
                  >
                    <Settings size={14} />
                    Admin Panel
                  </button>
                )}
                <button
                  onClick={() => { handleLogout(); setShowUserMenu(false); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-sm text-white/50 hover:bg-white/5 hover:text-white/80 transition-colors"
                >
                  <LogOut size={14} />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main chat */}
      <div className="flex flex-col flex-1 min-w-0 relative z-10">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/8 glass-dark flex-shrink-0">
          {!sidebarOpen && (
            <button onClick={() => setSidebarOpen(true)} className="text-white/40 hover:text-white/80 transition-colors">
              <Menu size={18} />
            </button>
          )}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center glow-pulse">
              <Ghost size={16} className="text-purple-400" />
            </div>
            <div>
              <span className="font-bold text-white/90 text-sm bg-gradient-to-r from-purple-300 to-blue-300 bg-clip-text text-transparent">
                ByteGhost
              </span>
              {incognitoMode && (
                <span className="ml-2 text-xs text-amber-400/80 bg-amber-500/10 px-1.5 py-0.5 rounded-md border border-amber-500/20">
                  🕵️ incognito
                </span>
              )}
            </div>
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-1 text-xs text-green-400/60">
            <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
            online
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6 space-y-5">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-5 -mt-8 fade-in">
              <div className="w-20 h-20 rounded-3xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center float-anim glow-pulse">
                <Ghost size={36} className="text-purple-400" />
              </div>
              <div>
                <h2 className="text-2xl font-bold bg-gradient-to-r from-purple-300 via-blue-300 to-cyan-300 bg-clip-text text-transparent mb-2">
                  Salut{user?.displayName ? `, ${user.displayName}` : ""}! 👋
                </h2>
                <p className="text-white/40 text-sm max-w-xs mx-auto">
                  Sunt ByteGhost — AI-ul tău personal fără filtre. Întreabă orice, oricând. 🔥
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 max-w-xs w-full">
                {[
                  { emoji: "💡", text: "Idei de afaceri" },
                  { emoji: "🔧", text: "Ajutor cu coding" },
                  { emoji: "😂", text: "Memes și glume" },
                  { emoji: "🧠", text: "Orice altceva" },
                ].map(s => (
                  <button
                    key={s.text}
                    onClick={() => { setInput(s.text); textareaRef.current?.focus(); }}
                    className="glass border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white/50 hover:text-white/80 hover:border-purple-500/30 transition-all text-left"
                  >
                    {s.emoji} {s.text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={cn("flex gap-3 msg-in", msg.role === "user" ? "flex-row-reverse" : "flex-row")}>
              <div className={cn(
                "w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 text-xs font-bold",
                msg.role === "user"
                  ? "bg-gradient-to-br from-blue-600/40 to-purple-600/40 border border-blue-500/30 text-blue-300"
                  : "bg-gradient-to-br from-purple-600/30 to-pink-600/30 border border-purple-500/30 text-purple-300"
              )}>
                {msg.role === "user"
                  ? (user?.displayName?.[0]?.toUpperCase() ?? <User size={14}/>)
                  : <Ghost size={14}/>}
              </div>
              <div className={cn(
                "max-w-[80%] sm:max-w-[72%] px-4 py-3 rounded-2xl text-sm leading-relaxed",
                msg.role === "user"
                  ? "bg-gradient-to-br from-blue-600/20 to-purple-600/20 border border-blue-500/20 text-white/90 rounded-tr-sm"
                  : "glass border border-white/8 text-white/85 rounded-tl-sm"
              )}>
                {msg.streaming && msg.content === "" ? (
                  <div className="flex items-center gap-1.5 py-1">
                    <div className="typing-dot" />
                    <div className="typing-dot" />
                    <div className="typing-dot" />
                  </div>
                ) : (
                  <>
                    <div
                      className="msg-content"
                      dangerouslySetInnerHTML={{ __html: formatContent(msg.content) }}
                    />
                    {msg.streaming && (
                      <span className="inline-block w-2 h-4 bg-purple-400/80 ml-0.5 rounded-sm cursor-blink align-middle" />
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Limit error banner */}
        {limitError && (
          <div className="mx-4 mb-2 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 text-sm text-amber-300 flex items-center justify-between">
            <span>{limitError}</span>
            <button onClick={() => setLimitError(null)} className="text-amber-400/50 hover:text-amber-300 ml-2">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Guest limit warning */}
        {user?.isGuest && remaining !== null && remaining <= 3 && remaining > 0 && (
          <div className="mx-4 mb-2 bg-purple-500/8 border border-purple-500/20 rounded-xl px-4 py-2.5 text-xs text-purple-300 flex items-center gap-2">
            <Info size={13} />
            <span>Îți mai rămân {remaining} mesaje. <strong>Înregistrează-te gratuit</strong> pentru mai mult! 🔓</span>
          </div>
        )}

        {/* Input */}
        <div className="p-4 border-t border-white/8 glass-dark flex-shrink-0">
          <div className={cn(
            "flex items-end gap-3 rounded-2xl px-4 py-3 transition-all",
            incognitoMode
              ? "bg-amber-500/5 border border-amber-500/15 focus-within:border-amber-500/30"
              : "bg-white/4 border border-white/10 focus-within:border-purple-500/30"
          )}>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={e => { setInput(e.target.value); autoResize(); }}
              onKeyDown={handleKeyDown}
              placeholder={incognitoMode ? "Mod incognito — nu se salvează 🕵️" : "Scrie ceva, frate... 💬"}
              rows={1}
              disabled={isStreaming || (remaining !== null && remaining <= 0)}
              className="flex-1 bg-transparent resize-none outline-none text-white/85 placeholder:text-white/25 text-sm leading-relaxed max-h-[180px] disabled:opacity-50"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || isStreaming || (remaining !== null && remaining <= 0)}
              className={cn(
                "flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all",
                input.trim() && !isStreaming && !(remaining !== null && remaining <= 0)
                  ? incognitoMode
                    ? "bg-amber-500 hover:bg-amber-400 text-white shadow-lg shadow-amber-500/25"
                    : "bg-gradient-to-br from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white shadow-lg shadow-purple-500/25"
                  : "bg-white/5 text-white/20 cursor-not-allowed"
              )}
            >
              <Send size={15} />
            </button>
          </div>
          <p className="text-center text-white/20 text-xs mt-2">
            Enter to send · Shift+Enter for new line
            {limit > 0 && <span className="ml-2">· {remaining ?? (limit - todayMsgs)}/{limit} mesaje rămase</span>}
          </p>
        </div>
      </div>
    </div>
  );
}
