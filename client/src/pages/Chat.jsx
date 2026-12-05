import { useParams, useSearchParams } from "react-router-dom";
import { useMessages } from "../hooks/useMessages";
import { useState, useRef, useEffect } from "react";
import { sendMessage, getUserConversations, markConversationRead } from "../services/chat.service";
import { useAuthStore } from "../store/useAuthStore";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getProfile } from "../services/profile.service";
import { getFilePreview } from "../services/listing.service";
import { useOnlineUsers, useTypingIndicator } from "../hooks/useChatPresence";

export default function Chat() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { data: messages = [] } = useMessages(id);
  const [text, setText] = useState(() => searchParams.get("prefill") || "");
  const [sending, setSending] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const scrollAreaRef = useRef(null);
  const bottomRef = useRef(null);

  const onlineUsers = useOnlineUsers(!!user);
  const { isOtherTyping, notifyTyping, stopTyping } = useTypingIndicator(id, user?.$id);

  // Fetch the conversation details to find out who we are talking to
  const { data: conversations = [] } = useQuery({
    queryKey: ["conversations", user?.$id],
    queryFn: () => getUserConversations(user.$id),
    enabled: !!user,
  });
  const conversation = conversations.find(c => c.$id === id);
  const otherUserId = conversation ? (conversation.user1Id === user.$id ? conversation.user2Id : conversation.user1Id) : null;
  const isOtherOnline = otherUserId ? onlineUsers.has(otherUserId) : false;

  // Fetch the other user's profile
  const { data: profile } = useQuery({
    queryKey: ["profile", otherUserId],
    queryFn: () => getProfile(otherUserId),
    enabled: !!otherUserId,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOtherTyping]);

  useEffect(() => {
    if (!id || !user) return;
    markConversationRead(id)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ["unread_count"] });
        queryClient.invalidateQueries({ queryKey: ["conversations", user.$id] });
      })
      .catch(() => {});
  }, [id, user, messages.length, queryClient]);

  const handleSend = async () => {
    if (!text.trim() || sending) return;
    stopTyping();
    setSending(true);
    try {
      await sendMessage(id, user.$id, text);
      setText("");
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  return (
    <div className="wrap py-3 sm:py-6" style={{ maxWidth: 720 }}>
      <div
        className="h-[calc(100dvh-136px)] sm:h-[calc(100vh-120px)]"
        style={{
          background: "var(--sur)", border: "1px solid var(--bdr)",
          borderRadius: 20, boxShadow: "var(--sh2)",
          display: "flex", flexDirection: "column",
        }}
      >
        {/* Header */}
        <div style={{
          padding: "16px 24px",
          borderBottom: "1px solid var(--bdr)",
          display: "flex", alignItems: "center", gap: 12,
        }}>
          <div style={{
            width: 40, height: 40, borderRadius: "50%",
            background: "linear-gradient(135deg, var(--p), var(--sec))",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 16, color: "#fff", fontWeight: 600,
            backgroundImage: profile?.avatarId ? `url(${getFilePreview(profile?.avatarId)})` : "none",
            backgroundSize: "cover",
            backgroundPosition: "center"
          }}>
            {!profile?.avatarId && (profile?.bio ? "U" : "💬")}
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "1rem" }}>
              {profile?.name ? profile.name : "Roommate"}
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: "0.75rem",
                color: isOtherTyping
                  ? "var(--p)"
                  : isOtherOnline
                    ? "#10b981"
                    : "var(--tx3)",
                display: "flex",
                alignItems: "center",
                gap: 5,
                fontWeight: isOtherTyping || isOtherOnline ? 600 : 400,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: isOtherTyping
                    ? "var(--p)"
                    : isOtherOnline
                      ? "#10b981"
                      : "var(--tx3)",
                  animation: isOtherTyping || isOtherOnline ? "pulse 2s infinite" : "none",
                }}
              />
              {isOtherTyping ? "typing..." : isOtherOnline ? "Online" : "Offline"}
            </p>
          </div>
        </div>

        {conversation?.listingId !== "general" && conversation?.listingIsAvailable === false && (
          <div
            className="px-5 py-2.5 text-xs sm:text-sm font-medium flex items-center gap-2 text-amber-800 dark:text-amber-300"
            style={{
              background: "rgba(245, 158, 11, 0.12)",
              borderBottom: "1px solid rgba(245, 158, 11, 0.25)",
            }}
          >
            <span>⚠️</span>
            <span>
              <strong>{conversation.listingTitle || "This room"}</strong> has been marked as rented and is no longer available.
            </span>
          </div>
        )}

        {/* Messages */}
        <div className="relative flex-1 overflow-hidden flex flex-col">
          <div
            ref={scrollAreaRef}
            onScroll={() => {
              const el = scrollAreaRef.current;
              if (!el) return;
              const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
              setShowScrollDown(distFromBottom > 120);
            }}
            style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 12 }}
          >
          {messages.length === 0 && (
            <div style={{ textAlign: "center", color: "var(--tx3)", fontSize: "0.875rem", marginTop: "auto", marginBottom: "auto" }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>👋</div>
              Start the conversation
            </div>
          )}
          {messages.map((m) => {
            const isMe = m.senderId === user.$id;
            return (
              <div key={m.$id} style={{ display: "flex", justifyContent: isMe ? "flex-end" : "flex-start" }}>
                <div style={{
                  maxWidth: "72%",
                  padding: "10px 16px",
                  borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                  background: isMe ? "linear-gradient(135deg, var(--p), var(--sec))" : "var(--sur2)",
                  color: isMe ? "#fff" : "var(--tx)",
                  fontSize: "0.9rem",
                  lineHeight: 1.5,
                  boxShadow: isMe ? "0 2px 8px var(--p-glow)" : "var(--sh1)",
                  animation: "fadeUp 0.2s ease both",
                }}>
                  {m.text}
                </div>
              </div>
            );
          })}
          {isOtherTyping && (
            <div style={{ display: "flex", justifyContent: "flex-start" }}>
              <div
                style={{
                  padding: "8px 14px",
                  borderRadius: "18px 18px 18px 4px",
                  background: "var(--sur2)",
                  color: "var(--tx2)",
                  fontSize: "0.8125rem",
                  fontStyle: "italic",
                  boxShadow: "var(--sh1)",
                }}
              >
                typing...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
          </div>
          {showScrollDown && (
            <button
              type="button"
              onClick={() => bottomRef.current?.scrollIntoView({ behavior: "smooth" })}
              className="modal-pop btn btn-p text-xs py-1.5 px-3 rounded-full shadow-md absolute bottom-3 left-1/2 -translate-x-1/2"
            >
              ↓ Latest messages
            </button>
          )}
        </div>

        {/* Quick Replies */}
        <div className="px-6 pt-2.5 pb-1 flex items-center gap-2 overflow-x-auto no-scrollbar border-t" style={{ borderColor: "var(--bdr)" }}>
          {[
            "Is this still available?",
            "When can I visit?",
            "Yes, it's available!",
            "Sure, let's schedule a visit.",
          ].map((qr) => (
            <button
              key={qr}
              type="button"
              onClick={() => setText(qr)}
              className="shrink-0 whitespace-nowrap text-[11px] font-medium px-2.5 py-1 rounded-full border cursor-pointer transition-colors"
              style={{
                background: "var(--sur2)",
                color: "var(--tx2)",
                borderColor: "var(--bdr)",
              }}
            >
              {qr}
            </button>
          ))}
        </div>

        {/* Input */}
        <div style={{
          padding: "10px 24px 16px",
          display: "flex", gap: 10, alignItems: "flex-end",
        }}>
          <textarea
            className="inp"
            placeholder="Type a message..."
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value.trim()) {
                notifyTyping();
              } else {
                stopTyping();
              }
            }}
            onKeyDown={handleKeyDown}
            rows={1}
            style={{ flex: 1, resize: "none", lineHeight: 1.5, maxHeight: 120 }}
          />
          <button
            onClick={handleSend}
            disabled={!text.trim() || sending}
            className="btn btn-p"
            style={{ padding: "10px 20px", flexShrink: 0 }}
          >
            {sending ? "..." : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}