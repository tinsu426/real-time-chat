import { useEffect, useRef, useState } from "react";
import { ArrowLeft, MessageSquareDashed } from "lucide-react";
import api from "../services/api";
import Avatar from "./Avatar";
import MessageInput from "./MessageInput";

function formatDateLabel(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);

  if (date.toDateString() === now.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

function ChatWindow({
  conversation,
  socket,
  socketConnected,
  currentUser,
  onlineUsers = [],
  onBack,
  onMessageReceived,
}) {
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(conversation?.id));
  const [typingUsers, setTypingUsers] = useState([]);
  const messagesEndRef = useRef(null);

  const appendUniqueMessage = (incoming) => {
    setMessages((prev) => {
      if (prev.some((m) => Number(m.id) === Number(incoming.id))) {
        return prev;
      }
      return [...prev, incoming];
    });
  };

  // Load message history when selected conversation changes
  useEffect(() => {
    if (!conversation?.id) return;

    let cancelled = false;

    const fetchMessages = async () => {
      try {
        const response = await api.get(
          `/conversations/${conversation.id}/messages`
        );
        if (cancelled) return;
        const allMessages = Array.isArray(response.data)
          ? response.data
          : response.data.messages || [];
        setError("");
        setMessages(allMessages);
      } catch (err) {
        if (cancelled) return;
        setError(err.response?.data?.message || "Failed to load messages.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchMessages();
    return () => {
      cancelled = true;
    };
  }, [conversation?.id]);

  // Join conversation room & listen for messages / typing on the shared socket
  useEffect(() => {
    if (!conversation?.id || !socket) return;

    const joinRoom = () => {
      socket.emit("join_conversation", Number(conversation.id));
    };

    if (socket.connected) {
      joinRoom();
    }

    const handleNewMessage = (newMessage) => {
      if (Number(newMessage.conversation_id) !== Number(conversation.id)) {
        return;
      }
      appendUniqueMessage(newMessage);
      setTypingUsers((prev) =>
        prev.filter((u) => Number(u.userId) !== Number(newMessage.sender_id))
      );
    };

    const handleUserTyping = (data) => {
      if (
        Number(data.conversationId) !== Number(conversation.id) ||
        Number(data.userId) === Number(currentUser?.id)
      ) {
        return;
      }
      setTypingUsers((prev) =>
        prev.some((u) => Number(u.userId) === Number(data.userId))
          ? prev
          : [...prev, { userId: data.userId, username: data.username }]
      );
    };

    const handleUserStopTyping = (data) => {
      if (Number(data.conversationId) !== Number(conversation.id)) return;
      setTypingUsers((prev) =>
        prev.filter((u) => Number(u.userId) !== Number(data.userId))
      );
    };

    const handleChatError = (data) => {
      if (data?.message) {
        setError(data.message);
      }
    };

    socket.on("connect", joinRoom);
    socket.on("new_message", handleNewMessage);
    socket.on("user_typing", handleUserTyping);
    socket.on("user_stop_typing", handleUserStopTyping);
    socket.on("chat_error", handleChatError);

    return () => {
      socket.off("connect", joinRoom);
      socket.off("new_message", handleNewMessage);
      socket.off("user_typing", handleUserTyping);
      socket.off("user_stop_typing", handleUserStopTyping);
      socket.off("chat_error", handleChatError);
    };
  }, [conversation?.id, socket, currentUser?.id]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, typingUsers.length, conversation?.id]);

  if (!conversation) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 px-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
          <MessageSquareDashed className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-bold text-slate-800">
          Select a conversation
        </h2>
        <p className="text-sm text-slate-500 max-w-xs mt-1">
          Choose an existing chat from the sidebar or start a new conversation to begin messaging.
        </p>
      </div>
    );
  }

  const isOnline = conversation.user_ids?.some((id) =>
    onlineUsers.includes(Number(id))
  );
  const primaryMember = conversation.members?.[0] || null;
  const headerAvatarSrc = !conversation.is_group
    ? primaryMember?.profile_image || null
    : null;

  let statusText = isOnline ? "Online" : "Offline";
  if (typingUsers.length > 0) {
    statusText =
      typingUsers.length === 1
        ? `${typingUsers[0].username} is typing...`
        : "Several people are typing...";
  } else if (conversation.is_group) {
    const memberCount = (conversation.members?.length || 0) + 1;
    statusText = `${memberCount} members`;
  }

  let lastDateLabel = "";

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 min-w-0">
      {/* Chat Header */}
      <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-slate-200 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="md:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <Avatar
          name={conversation.name}
          src={headerAvatarSrc}
          size="md"
          isGroup={Boolean(conversation.is_group)}
          online={conversation.is_group ? null : isOnline}
        />

        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-slate-900 truncate">
            {conversation.name}
          </h2>
          <p
            className={`text-xs font-medium truncate ${
              typingUsers.length > 0
                ? "text-indigo-600"
                : isOnline && !conversation.is_group
                  ? "text-emerald-600"
                  : "text-slate-500"
            }`}
          >
            {statusText}
          </p>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
        {loading && (
          <div className="flex justify-center py-8">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              Loading messages...
            </div>
          </div>
        )}

        {error && (
          <div className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
            {error}
          </div>
        )}

        {!loading && messages.length === 0 && !error && (
          <div className="flex flex-col items-center justify-center h-full text-center text-slate-400 py-12">
            <p className="text-sm font-medium text-slate-500">
              No messages yet
            </p>
            <p className="text-xs mt-1">
              Say hello to start the conversation!
            </p>
          </div>
        )}

        {!loading &&
          messages.map((msg) => {
            const isMine =
              Number(msg.sender_id) === Number(currentUser?.id);
            const dateLabel = msg.created_at
              ? formatDateLabel(msg.created_at)
              : "";
            const showDateDivider =
              dateLabel && dateLabel !== lastDateLabel;
            if (dateLabel) lastDateLabel = dateLabel;

            return (
              <div key={msg.id}>
                {showDateDivider && (
                  <div className="flex items-center justify-center my-4">
                    <span className="px-3 py-1 rounded-full bg-slate-200/80 text-slate-600 text-[11px] font-medium">
                      {dateLabel}
                    </span>
                  </div>
                )}

                <div
                  className={`flex items-end gap-2 ${
                    isMine ? "justify-end" : "justify-start"
                  }`}
                >
                  {!isMine && (
                    <Avatar
                      name={msg.sender_username}
                      src={msg.sender_profile_image}
                      size="sm"
                    />
                  )}

                  <div
                    className={`max-w-[78%] sm:max-w-[68%] px-4 py-2.5 rounded-2xl shadow-2xs ${
                      isMine
                        ? "bg-indigo-600 text-white rounded-br-xs"
                        : "bg-white text-slate-800 border border-slate-200/80 rounded-bl-xs"
                    }`}
                  >
                    {!isMine && (
                      <p className="text-[11px] font-semibold text-indigo-600 mb-0.5">
                        {msg.sender_username}
                      </p>
                    )}

                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-normal">
                      {msg.message}
                    </p>

                    <p
                      className={`text-[10px] mt-1 text-right ${
                        isMine ? "text-indigo-100" : "text-slate-400"
                      }`}
                    >
                      {msg.created_at &&
                        new Date(msg.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}

        {typingUsers.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-slate-500 pl-11">
            <span className="inline-flex gap-1">
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" />
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.15s]" />
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.3s]" />
            </span>
            <span>
              {typingUsers.map((u) => u.username).join(", ")} typing...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Message Input */}
      <MessageInput
        conversationId={conversation.id}
        socket={socket}
        socketConnected={socketConnected}
        onFallbackMessageSent={(savedMsg) => {
          appendUniqueMessage(savedMsg);
          onMessageReceived?.(savedMsg);
        }}
      />
    </div>
  );
}

export default ChatWindow;
