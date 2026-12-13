import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LogOut, Plus, Search, Settings, Wifi, WifiOff } from "lucide-react";
import api from "../services/api";
import connectSocket from "../services/socket";
import Avatar from "./Avatar";
import ConversationList from "./ConversationList";
import ChatWindow from "./ChatWindow";
import NewConversation from "./NewConversation";
import ProfileModal from "./ProfileModal";

function ChatDashboard({
  currentUser,
  onUserUpdated,
  onLogout,
  onSessionExpired,
}) {
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showNewConversation, setShowNewConversation] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const [onlineUsers, setOnlineUsers] = useState([]);
  const [socket] = useState(() => {
    const token = localStorage.getItem("token");
    return token ? connectSocket(token) : null;
  });
  const [socketConnected, setSocketConnected] = useState(false);

  const selectedIdRef = useRef(null);
  useEffect(() => {
    selectedIdRef.current = selectedConversation?.id || null;
  }, [selectedConversation]);

  const fetchConversations = useCallback(async () => {
    try {
      const response = await api.get("/conversations");
      const list = response.data.conversations || [];
      setError("");
      setConversations(list);

      // Keep selectedConversation metadata fresh if it's open
      if (selectedIdRef.current) {
        const updated = list.find(
          (c) => Number(c.id) === Number(selectedIdRef.current)
        );
        if (updated) {
          setSelectedConversation(updated);
        }
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load conversations."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/conversations")
      .then((response) => {
        if (cancelled) return;
        const list = response.data.conversations || [];
        setError("");
        setConversations(list);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err.response?.data?.message || "Failed to load conversations."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const applyIncomingMessageToSidebar = useCallback(
    (incoming) => {
      const convId = Number(incoming.conversation_id);
      let foundInList = false;

      setConversations((prev) => {
        const index = prev.findIndex((c) => Number(c.id) === convId);
        if (index === -1) return prev;
        foundInList = true;

        const updatedConv = {
          ...prev[index],
          last_message: incoming.message,
          last_message_at: incoming.created_at,
          last_message_sender_id: incoming.sender_id,
          last_message_sender_username: incoming.sender_username,
        };

        const rest = prev.filter((c) => Number(c.id) !== convId);
        return [updatedConv, ...rest];
      });

      if (!foundInList) {
        fetchConversations();
      }

      const isCurrentlyOpen = Number(selectedIdRef.current) === convId;
      const isFromMe = Number(incoming.sender_id) === Number(currentUser?.id);

      if (!isCurrentlyOpen && !isFromMe) {
        setUnreadCounts((prev) => ({
          ...prev,
          [convId]: (prev[convId] || 0) + 1,
        }));
      }
    },
    [currentUser?.id, fetchConversations]
  );

  const onNewMessageRef = useRef(applyIncomingMessageToSidebar);
  useEffect(() => {
    onNewMessageRef.current = applyIncomingMessageToSidebar;
  }, [applyIncomingMessageToSidebar]);

  const onSessionExpiredRef = useRef(onSessionExpired);
  useEffect(() => {
    onSessionExpiredRef.current = onSessionExpired;
  }, [onSessionExpired]);

  // Single shared Socket.IO connection for online status, sidebar updates, and active chat
  useEffect(() => {
    if (!socket) return;

    const handleConnect = () => {
      setSocketConnected(true);
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const handleConnectError = (err) => {
      setSocketConnected(false);
      if (
        err?.message?.toLowerCase().includes("token") ||
        err?.message?.toLowerCase().includes("authentication")
      ) {
        onSessionExpiredRef.current?.();
      }
    };

    const handleOnlineUsers = (userIds) => {
      if (Array.isArray(userIds)) {
        setOnlineUsers(userIds.map(Number));
      }
    };

    const handleUserStatus = (data) => {
      const userId = Number(data.userId);
      if (data.status === "online") {
        setOnlineUsers((prev) =>
          prev.includes(userId) ? prev : [...prev, userId]
        );
      } else if (data.status === "offline") {
        setOnlineUsers((prev) => prev.filter((id) => id !== userId));
      }
    };

    const handleConversationCreated = (newConv) => {
      if (!newConv?.id) return;
      setConversations((prev) => {
        if (prev.some((c) => Number(c.id) === Number(newConv.id))) {
          return prev;
        }
        return [newConv, ...prev];
      });
    };

    const handleNewMessage = (incoming) => {
      onNewMessageRef.current?.(incoming);
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("online_users", handleOnlineUsers);
    socket.on("user_status", handleUserStatus);
    socket.on("conversation_created", handleConversationCreated);
    socket.on("new_message", handleNewMessage);

    socket.connect();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("online_users", handleOnlineUsers);
      socket.off("user_status", handleUserStatus);
      socket.off("conversation_created", handleConversationCreated);
      socket.off("new_message", handleNewMessage);
      socket.disconnect();
      setSocketConnected(false);
    };
  }, [socket]);

  const handleSelectConversation = (conversation) => {
    setSelectedConversation(conversation);
    setUnreadCounts((prev) => {
      if (!prev[conversation.id]) return prev;
      const next = { ...prev };
      delete next[conversation.id];
      return next;
    });
  };

  const handleConversationCreated = (conversation) => {
    if (conversation) {
      setConversations((prev) => {
        const exists = prev.some(
          (c) => Number(c.id) === Number(conversation.id)
        );
        return exists ? prev : [conversation, ...prev];
      });
      handleSelectConversation(conversation);
    } else {
      fetchConversations();
    }
    setShowNewConversation(false);
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) ||
        c.last_message?.toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

  if (loading) {
    return (
      <div className="h-dvh flex items-center justify-center bg-slate-100">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">Loading conversations...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-dvh w-full flex bg-slate-100 overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`w-full md:w-88 lg:w-96 bg-white border-r border-slate-200 flex-col h-full shrink-0 ${
          selectedConversation ? "hidden md:flex" : "flex"
        }`}
      >
        {/* Current User Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowProfileModal(true)}
            title="Edit profile"
            className="flex items-center gap-3 min-w-0 text-left hover:bg-slate-50 p-1.5 -ml-1.5 rounded-xl transition"
          >
            <Avatar
              name={currentUser?.username}
              src={currentUser?.profile_image}
              size="md"
              online={socketConnected}
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">
                {currentUser?.username}
              </p>
              <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                {socketConnected ? (
                  <>
                    <Wifi className="w-3 h-3 text-emerald-500" />
                    <span className="text-emerald-600">Connected</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3 text-amber-500" />
                    <span className="text-amber-600">Connecting...</span>
                  </>
                )}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              title="Profile settings"
              aria-label="Profile settings"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowNewConversation(true)}
              title="Start new chat"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              <span>New Chat</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              title="Log out"
              aria-label="Log out"
              className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sidebar Search & Title */}
        <div className="px-4 pt-3 pb-2 space-y-2.5 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-bold text-slate-800">Messages</h1>
            <span className="text-xs font-medium text-slate-400">
              {conversations.length}{" "}
              {conversations.length === 1 ? "chat" : "chats"}
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full h-9 pl-9 pr-3 bg-slate-100 border border-transparent rounded-xl text-xs outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition"
            />
          </div>
        </div>

        {error && (
          <div className="mx-3 mt-2 text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        <ConversationList
          conversations={filteredConversations}
          selectedConversation={selectedConversation}
          onSelectConversation={handleSelectConversation}
          onlineUsers={onlineUsers}
          currentUserId={currentUser?.id}
          unreadCounts={unreadCounts}
          searchQuery={searchQuery}
        />
      </aside>

      {/* Main Chat Pane */}
      <main
        className={`flex-1 flex-col h-full min-w-0 ${
          selectedConversation ? "flex" : "hidden md:flex"
        }`}
      >
        <ChatWindow
          key={selectedConversation?.id || "empty"}
          conversation={selectedConversation}
          socket={socket}
          socketConnected={socketConnected}
          currentUser={currentUser}
          onlineUsers={onlineUsers}
          onBack={() => setSelectedConversation(null)}
          onMessageReceived={applyIncomingMessageToSidebar}
        />
      </main>

      {/* New Conversation Modal */}
      {showNewConversation && (
        <NewConversation
          onlineUsers={onlineUsers}
          onConversationCreated={handleConversationCreated}
          onClose={() => setShowNewConversation(false)}
        />
      )}

      {/* Profile Modal */}
      {showProfileModal && (
        <ProfileModal
          user={currentUser}
          onProfileUpdated={(updatedUser) => {
            onUserUpdated(updatedUser);
            fetchConversations();
          }}
          onClose={() => setShowProfileModal(false)}
        />
      )}
    </div>
  );
}

export default ChatDashboard;
