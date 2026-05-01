import { useState, useRef, useEffect, useCallback } from "react";
import { useListConversations, useCreateConversation, useGetConversation, useDeleteConversation } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListConversationsQueryKey, getGetConversationQueryKey } from "@workspace/api-client-react";
import { Send, Plus, Trash2, MessageSquare, Bot, User, Menu, X, Settings } from "lucide-react";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";

interface Message {
  id?: number;
  role: "user" | "assistant" | "system";
  content: string;
  streaming?: boolean;
}

export default function ChatPage() {
  const [, navigate] = useLocation();
  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [streamingMessages, setStreamingMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const queryClient = useQueryClient();

  const { data: conversations = [] } = useListConversations();
  const { data: conversation } = useGetConversation(selectedConversationId ?? 0, {
    query: { enabled: selectedConversationId !== null },
  });
  const createConversation = useCreateConversation();
  const deleteConversation = useDeleteConversation();

  const messages: Message[] = selectedConversationId
    ? streamingMessages.length > 0
      ? streamingMessages
      : (conversation?.messages ?? []).map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant" | "system",
          content: m.content,
        }))
    : streamingMessages;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const autoResize = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  };

  const handleNewChat = async () => {
    setSelectedConversationId(null);
    setStreamingMessages([]);
    setInput("");
  };

  const handleSelectConversation = (id: number) => {
    setSelectedConversationId(id);
    setStreamingMessages([]);
  };

  const handleDeleteConversation = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteConversation.mutateAsync({ id });
    queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    if (selectedConversationId === id) {
      setSelectedConversationId(null);
      setStreamingMessages([]);
    }
  };

  const handleSend = useCallback(async () => {
    if (!input.trim() || isStreaming) return;

    const userMessage: Message = { role: "user", content: input.trim() };
    const currentInput = input.trim();
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    setIsStreaming(true);

    let conversationId = selectedConversationId;

    const existingMessages = selectedConversationId && conversation?.messages
      ? conversation.messages.map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant" | "system",
          content: m.content,
        }))
      : [];

    const allMessages = [...existingMessages, userMessage];
    setStreamingMessages([...allMessages, { role: "assistant", content: "", streaming: true }]);

    try {
      if (!conversationId) {
        const title = currentInput.slice(0, 50) + (currentInput.length > 50 ? "..." : "");
        const newConvo = await createConversation.mutateAsync({ data: { title } });
        conversationId = newConvo.id;
        setSelectedConversationId(conversationId);
        queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
      }

      const response = await fetch(`/api/openai/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: currentInput }),
      });

      if (!response.ok) throw new Error("Request failed");

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let assistantContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        const lines = text.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.content) {
                assistantContent += data.content;
                setStreamingMessages([
                  ...allMessages,
                  { role: "assistant", content: assistantContent, streaming: true },
                ]);
              }
              if (data.done) {
                setStreamingMessages([
                  ...allMessages,
                  { role: "assistant", content: assistantContent },
                ]);
                queryClient.invalidateQueries({ queryKey: getGetConversationQueryKey(conversationId!) });
              }
            } catch {}
          }
        }
      }
    } catch (err) {
      setStreamingMessages([
        ...allMessages,
        { role: "assistant", content: "Sorry, something went wrong. Please try again." },
      ]);
    } finally {
      setIsStreaming(false);
    }
  }, [input, isStreaming, selectedConversationId, conversation, createConversation, queryClient]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-screen bg-[#0d0d0d] text-white overflow-hidden">
      {/* Sidebar */}
      <div
        className={cn(
          "flex flex-col bg-[#111111] border-r border-white/10 transition-all duration-300 flex-shrink-0",
          sidebarOpen ? "w-64" : "w-0 overflow-hidden"
        )}
      >
        <div className="p-4 flex items-center justify-between border-b border-white/10">
          <span className="font-semibold text-white/90 text-sm">Conversations</span>
          <button
            onClick={() => setSidebarOpen(false)}
            className="text-white/40 hover:text-white/80 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-3">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-sm text-white/70 hover:text-white"
          >
            <Plus size={15} />
            New chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
          {conversations.map((convo) => (
            <div
              key={convo.id}
              onClick={() => handleSelectConversation(convo.id)}
              className={cn(
                "group flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer transition-colors text-sm",
                selectedConversationId === convo.id
                  ? "bg-white/10 text-white"
                  : "text-white/50 hover:bg-white/5 hover:text-white/80"
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare size={13} className="flex-shrink-0" />
                <span className="truncate">{convo.title}</span>
              </div>
              <button
                onClick={(e) => handleDeleteConversation(convo.id, e)}
                className="flex-shrink-0 opacity-0 group-hover:opacity-100 text-white/30 hover:text-red-400 transition-all ml-1"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          {conversations.length === 0 && (
            <p className="text-white/25 text-xs text-center py-4">No conversations yet</p>
          )}
        </div>
      </div>

      {/* Main chat area */}
      <div className="flex flex-col flex-1 min-w-0">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 bg-[#0d0d0d]">
          {!sidebarOpen && (
            <button
              onClick={() => setSidebarOpen(true)}
              className="text-white/40 hover:text-white/80 transition-colors"
            >
              <Menu size={18} />
            </button>
          )}
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-purple-500/20 border border-purple-500/40 flex items-center justify-center">
              <Bot size={14} className="text-purple-400" />
            </div>
            <span className="font-medium text-white/80 text-sm">ByteGhost</span>
          </div>
          <div className="flex-1" />
          <button
            onClick={() => navigate("/settings")}
            className="text-white/30 hover:text-white/70 transition-colors p-1.5 rounded-lg hover:bg-white/5"
            title="Admin Panel"
          >
            <Settings size={15} />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-4 -mt-10">
              <div className="w-14 h-14 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center">
                <Bot size={26} className="text-purple-400" />
              </div>
              <div>
                <h2 className="text-white/80 font-semibold text-lg">ByteGhost</h2>
                <p className="text-white/30 text-sm mt-1">Întreabă orice. Răspund fără filtre.</p>
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={cn("flex gap-3", msg.role === "user" ? "flex-row-reverse" : "flex-row")}>
              <div
                className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                  msg.role === "user"
                    ? "bg-blue-500/20 border border-blue-500/40"
                    : "bg-purple-500/20 border border-purple-500/40"
                )}
              >
                {msg.role === "user" ? (
                  <User size={13} className="text-blue-400" />
                ) : (
                  <Bot size={13} className="text-purple-400" />
                )}
              </div>
              <div
                className={cn(
                  "max-w-[75%] px-4 py-3 rounded-2xl text-sm leading-relaxed",
                  msg.role === "user"
                    ? "bg-blue-500/15 border border-blue-500/20 text-white/90 rounded-tr-sm"
                    : "bg-white/5 border border-white/10 text-white/85 rounded-tl-sm"
                )}
              >
                <pre className="whitespace-pre-wrap font-sans">{msg.content}</pre>
                {msg.streaming && (
                  <span className="inline-block w-1.5 h-4 bg-purple-400 ml-0.5 animate-pulse rounded-sm" />
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input area */}
        <div className="p-4 border-t border-white/10 bg-[#0d0d0d]">
          <div className="flex items-end gap-3 bg-white/5 border border-white/10 rounded-2xl px-4 py-3 focus-within:border-white/20 transition-colors">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                autoResize();
              }}
              onKeyDown={handleKeyDown}
              placeholder="Message..."
              rows={1}
              disabled={isStreaming}
              className="flex-1 bg-transparent resize-none outline-none text-white/85 placeholder:text-white/25 text-sm leading-relaxed max-h-[200px] disabled:opacity-50"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || isStreaming}
              className={cn(
                "flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center transition-all",
                input.trim() && !isStreaming
                  ? "bg-purple-500 hover:bg-purple-400 text-white"
                  : "bg-white/5 text-white/20 cursor-not-allowed"
              )}
            >
              <Send size={14} />
            </button>
          </div>
          <p className="text-center text-white/20 text-xs mt-2">Enter to send · Shift+Enter for new line</p>
        </div>
      </div>
    </div>
  );
}
