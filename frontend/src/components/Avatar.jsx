import { useState } from "react";
import { Users } from "lucide-react";

const AVATAR_COLORS = [
  "bg-indigo-100 text-indigo-700",
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-amber-100 text-amber-700",
  "bg-rose-100 text-rose-700",
  "bg-violet-100 text-violet-700",
  "bg-teal-100 text-teal-700",
];

function getColorClass(name = "") {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function Avatar({
  name = "?",
  src = null,
  size = "md",
  isGroup = false,
  online = null,
}) {
  const [imgError, setImgError] = useState(false);

  const sizeClasses = {
    sm: "w-9 h-9 text-sm",
    md: "w-11 h-11 text-base",
    lg: "w-16 h-16 text-xl",
  }[size] || "w-11 h-11 text-base";

  const dotClasses = {
    sm: "w-2.5 h-2.5",
    md: "w-3 h-3",
    lg: "w-3.5 h-3.5",
  }[size] || "w-3 h-3";

  const initial = (name || "?").trim().charAt(0).toUpperCase() || "?";
  const showImage = Boolean(src) && !imgError && !isGroup;

  return (
    <div className="relative inline-flex shrink-0">
      {showImage ? (
        <img
          src={src}
          alt={name}
          onError={() => setImgError(true)}
          className={`${sizeClasses} rounded-full object-cover border border-slate-200 bg-slate-100`}
        />
      ) : (
        <div
          className={`${sizeClasses} rounded-full flex items-center justify-center font-semibold select-none ${
            isGroup
              ? "bg-indigo-600 text-white"
              : getColorClass(name)
          }`}
        >
          {isGroup ? <Users className="w-5 h-5" /> : initial}
        </div>
      )}

      {online !== null && !isGroup && (
        <span
          title={online ? "Online" : "Offline"}
          className={`absolute bottom-0 right-0 ${dotClasses} rounded-full border-2 border-white ${
            online ? "bg-emerald-500" : "bg-slate-400"
          }`}
        />
      )}
    </div>
  );
}

export default Avatar;
