import Avatar from "./Avatar";

function formatShortTime(timestamp) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  if (isToday) {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function ConversationList({
  conversations,
  selectedConversation,
  onSelectConversation,
  onlineUsers = [],
  currentUserId,
  unreadCounts = {},
  searchQuery = "",
}) {
  if (conversations.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center text-slate-400">
        <p className="text-sm font-medium text-slate-500">
          {searchQuery.trim()
            ? "No matching conversations"
            : "No conversations yet"}
        </p>
        <p className="text-xs mt-1">
          {searchQuery.trim()
            ? "Try searching with another name."
            : 'Click "+ New Chat" to start messaging.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
      {conversations.map((conversation) => {
        const isSelected =
          Number(selectedConversation?.id) === Number(conversation.id);
        const isOnline = conversation.user_ids?.some((id) =>
          onlineUsers.includes(Number(id))
        );
        const unread = unreadCounts[conversation.id] || 0;
        const primaryMember = conversation.members?.[0] || null;
        const avatarSrc = !conversation.is_group
          ? primaryMember?.profile_image || null
          : null;

        let preview = "No messages yet";
        if (conversation.last_message) {
          const isMine =
            Number(conversation.last_message_sender_id) ===
            Number(currentUserId);
          if (isMine) {
            preview = `You: ${conversation.last_message}`;
          } else if (
            conversation.is_group &&
            conversation.last_message_sender_username
          ) {
            preview = `${conversation.last_message_sender_username}: ${conversation.last_message}`;
          } else {
            preview = conversation.last_message;
          }
        }

        const timeLabel = formatShortTime(
          conversation.last_message_at || conversation.created_at
        );

        return (
          <button
            key={conversation.id}
            type="button"
            onClick={() => onSelectConversation(conversation)}
            className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition border ${
              isSelected
                ? "bg-indigo-50 border-indigo-200 shadow-2xs"
                : "bg-transparent border-transparent hover:bg-slate-50"
            }`}
          >
            <Avatar
              name={conversation.name}
              src={avatarSrc}
              size="md"
              isGroup={Boolean(conversation.is_group)}
              online={conversation.is_group ? null : isOnline}
            />

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className={`text-sm font-semibold truncate ${
                    isSelected ? "text-indigo-950" : "text-slate-900"
                  }`}
                >
                  {conversation.name}
                </h2>
                {timeLabel && (
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {timeLabel}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 mt-0.5">
                <p
                  className={`text-xs truncate ${
                    unread > 0
                      ? "font-semibold text-slate-800"
                      : "text-slate-500"
                  }`}
                >
                  {preview}
                </p>

                {unread > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export default ConversationList;
