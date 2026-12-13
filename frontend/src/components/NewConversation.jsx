import { useEffect, useState } from "react";
import { Check, Search, Users, X } from "lucide-react";
import api from "../services/api";
import Avatar from "./Avatar";

function NewConversation({ onlineUsers = [], onConversationCreated, onClose }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [groupMode, setGroupMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [groupName, setGroupName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        setError("");
        const response = await api.get("/users", {
          params: search.trim() ? { search: search.trim() } : {},
        });
        if (cancelled) return;
        const allUsers = Array.isArray(response.data)
          ? response.data
          : response.data.users || [];
        setUsers(allUsers);
      } catch (err) {
        if (cancelled) return;
        setError(err.response?.data?.message || "Failed to load users.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  const toggleUserSelection = (userId) => {
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const createConversation = async (userIds, name = "") => {
    if (creating) return;
    try {
      setCreating(true);
      setError("");
      const payload = { userIds: userIds.map(Number) };
      if (name.trim()) {
        payload.name = name.trim();
      }
      const response = await api.post("/conversations", payload);
      onConversationCreated(response.data.conversation);
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to create conversation."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleGroupSubmit = (e) => {
    e.preventDefault();
    if (selectedIds.length < 2) {
      setError("Select at least 2 users to create a group chat.");
      return;
    }
    createConversation(selectedIds, groupName);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {groupMode ? "New Group Chat" : "New Conversation"}
            </h2>
            <p className="text-xs text-slate-500">
              {groupMode
                ? "Select 2 or more people to start a group"
                : "Search for a user by username"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4 space-y-3">
          <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setGroupMode(false);
                setSelectedIds([]);
                setError("");
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                !groupMode
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Direct Message
            </button>
            <button
              type="button"
              onClick={() => {
                setGroupMode(true);
                setError("");
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition ${
                groupMode
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Group Chat
            </button>
          </div>

          {groupMode && (
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (optional)"
              maxLength={100}
              className="w-full h-10 px-3.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users by username..."
              autoFocus
              className="w-full h-10 pl-9 pr-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition"
            />
          </div>
        </div>

        {error && (
          <p className="mx-6 mt-3 text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1 min-h-24">
          {loading ? (
            <p className="text-center text-sm text-slate-400 py-8">
              Searching users...
            </p>
          ) : users.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-8">
              {search.trim()
                ? `No users matching "${search.trim()}"`
                : "No other users found."}
            </p>
          ) : (
            users.map((user) => {
              const isOnline = onlineUsers.includes(Number(user.id));
              const isSelected = selectedIds.includes(Number(user.id));

              return (
                <button
                  key={user.id}
                  type="button"
                  disabled={creating}
                  onClick={() =>
                    groupMode
                      ? toggleUserSelection(Number(user.id))
                      : createConversation([user.id])
                  }
                  className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl transition text-left ${
                    isSelected
                      ? "bg-indigo-50 border border-indigo-200"
                      : "hover:bg-slate-50 border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={user.username}
                      src={user.profile_image}
                      size="sm"
                      online={isOnline}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {user.username}
                      </p>
                      <p className="text-xs text-slate-500">
                        {isOnline ? "Online" : "Offline"}
                      </p>
                    </div>
                  </div>

                  {groupMode && (
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                        isSelected
                          ? "bg-indigo-600 border-indigo-600 text-white"
                          : "border-slate-300"
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {groupMode && (
          <form
            onSubmit={handleGroupSubmit}
            className="shrink-0 px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3"
          >
            <span className="text-xs font-medium text-slate-600">
              {selectedIds.length} selected
            </span>
            <button
              type="submit"
              disabled={creating || selectedIds.length < 2}
              className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {creating ? "Creating..." : "Create Group"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default NewConversation;
