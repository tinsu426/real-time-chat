
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Send,
  Paperclip,
  Image,
  Video,
  Mic,
  Square,
  X,
  FileText,
  Loader2,
} from "lucide-react";

import api from "../services/api";

function MessageInput({
  conversationId,
  socket,
  socketConnected,
  onFallbackMessageSent,
}) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  // Media states
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);

  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const mediaStreamRef = useRef(null);

  // Stop typing indicator
  const emitStopTyping = useCallback(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }

    if (isTypingRef.current && socket?.connected) {
      socket.emit("stop_typing", { conversationId });
      isTypingRef.current = false;
    }
  }, [conversationId, socket]);

  useEffect(() => {
    return () => {
      emitStopTyping();

      if (mediaRecorderRef.current?.state === "recording") {
        mediaRecorderRef.current.stop();
      }

      mediaStreamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });
    };
  }, [emitStopTyping]);

  // Text input changes
  const handleChange = (e) => {
    const val = e.target.value;

    setMessage(val);

    if (error) setError("");

    if (!socket || !socket.connected) return;

    if (val.trim()) {
      if (!isTypingRef.current) {
        socket.emit("typing", { conversationId });
        isTypingRef.current = true;
      }

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      typingTimeoutRef.current = setTimeout(() => {
        if (socket?.connected && isTypingRef.current) {
          socket.emit("stop_typing", { conversationId });
          isTypingRef.current = false;
        }
      }, 1500);
    } else {
      emitStopTyping();
    }
  };

  // Send normal text message
  const handleSend = async (e) => {
    e.preventDefault();

    const trimmed = message.trim();

    if (!trimmed || sending) return;

    if (trimmed.length > 5000) {
      setError("Message cannot exceed 5000 characters.");
      return;
    }

    emitStopTyping();
    setError("");
    setSending(true);

    if (socket?.connected) {
      socket.timeout(5000).emit(
        "send_message",
        { conversationId, message: trimmed },
        (err, response) => {
          setSending(false);

          if (err) {
            setError("Message delivery timed out. Please try again.");
            return;
          }

          if (!response?.ok) {
            setError(response?.error || "Failed to send message.");
            return;
          }

          setMessage("");
        }
      );

      return;
    }

    try {
      const response = await api.post(
        `/conversations/${conversationId}/messages`,
        { message: trimmed }
      );

      if (response.data?.data && onFallbackMessageSent) {
        onFallbackMessageSent(response.data.data);
      }

      setMessage("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not send message. Check your connection."
      );
    } finally {
      setSending(false);
    }
  };

  // Select a photo, video, or document
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    setError("");

    // Maximum file size: 50 MB
    if (file.size > 50 * 1024 * 1024) {
      setError("File is too large. Maximum size is 50 MB.");
      e.target.value = "";
      return;
    }

    setSelectedFile(file);

    // Allow selecting the same file again later
    e.target.value = "";
  };

  // Upload selected media to backend
  const handleMediaUpload = async () => {
    if (!selectedFile || uploading) return;

    setError("");
    setUploading(true);
    emitStopTyping();

    try {
      const formData = new FormData();

      formData.append("file", selectedFile);

      const response = await api.post(
        `/conversations/${conversationId}/media`,
        formData
      );

      const mediaMessage = response.data?.data;

      if (mediaMessage && onFallbackMessageSent) {
        onFallbackMessageSent(mediaMessage);
      }

      setSelectedFile(null);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Media upload failed. Please try again."
      );
    } finally {
      setUploading(false);
    }
  };

  // Start voice recording
  const startRecording = async () => {
    try {
      setError("");

      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        setError("Voice recording is not supported in this browser.");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      let options = {};

      if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
        options.mimeType = "audio/webm;codecs=opus";
      }

      const recorder = new MediaRecorder(stream, options);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || "audio/webm";

        const audioBlob = new Blob(audioChunksRef.current, {
          type: mimeType,
        });

        const extension = mimeType.includes("mp4") ? "mp4" : "webm";

        const audioFile = new File(
          [audioBlob],
          `voice-message-${Date.now()}.${extension}`,
          { type: mimeType }
        );

        setSelectedFile(audioFile);

        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      };

      recorder.start();
      setRecording(true);
    } catch (err) {
      setError("Could not access your microphone. Please allow permission.");
    }
  };

  // Stop voice recording
  const stopRecording = () => {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  // Remove selected file
  const removeSelectedFile = () => {
    setSelectedFile(null);
  };

  return (
    <div className="bg-white border-t border-slate-200 px-4 py-3">

      {error && (
        <div className="mb-2 flex items-center gap-2 text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!socketConnected && (
        <p className="mb-2 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1">
          Reconnecting to real-time server... messages will still send via HTTP.
        </p>
      )}

      {/* Hidden file inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={handleFileChange}
      />

      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        hidden
        onChange={handleFileChange}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,.ppt,.pptx"
        hidden
        onChange={handleFileChange}
      />

      {/* Selected file preview */}
      {selectedFile && (
        <div className="mb-3 flex items-center justify-between gap-3 bg-indigo-50 border border-indigo-100 rounded-xl p-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-indigo-600 shrink-0" />

            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 truncate">
                {selectedFile.name}
              </p>

              <p className="text-xs text-slate-500">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={removeSelectedFile}
            disabled={uploading}
            className="text-slate-500 hover:text-red-500"
            aria-label="Remove selected file"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Media controls */}
      <div className="flex items-center gap-3 mb-3">

        <button
          type="button"
          title="Attach a document"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || recording}
          className="text-slate-500 hover:text-indigo-600 disabled:opacity-50"
        >
          <Paperclip className="w-5 h-5" />
        </button>

        <button
          type="button"
          title="Send a photo"
          onClick={() => imageInputRef.current?.click()}
          disabled={uploading || recording}
          className="text-slate-500 hover:text-indigo-600 disabled:opacity-50"
        >
          <Image className="w-5 h-5" />
        </button>

        <button
          type="button"
          title="Send a video"
          onClick={() => videoInputRef.current?.click()}
          disabled={uploading || recording}
          className="text-slate-500 hover:text-indigo-600 disabled:opacity-50"
        >
          <Video className="w-5 h-5" />
        </button>

        {!recording ? (
          <button
            type="button"
            title="Record voice message"
            onClick={startRecording}
            disabled={uploading || !!selectedFile}
            className="text-slate-500 hover:text-indigo-600 disabled:opacity-50"
          >
            <Mic className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            title="Stop recording"
            onClick={stopRecording}
            className="flex items-center gap-1 text-red-600 font-medium text-sm"
          >
            <Square className="w-4 h-4 fill-current" />
            Stop recording
          </button>
        )}

        {recording && (
          <span className="text-xs text-red-600 animate-pulse">
            Recording...
          </span>
        )}
      </div>

      {/* Upload selected media */}
      {selectedFile && (
        <button
          type="button"
          onClick={handleMediaUpload}
          disabled={uploading}
          className="mb-3 w-full h-10 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {uploading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Uploading...
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              Send attachment
            </>
          )}
        </button>
      )}

      {/* Normal text message input */}
      <form onSubmit={handleSend} className="flex items-center gap-2.5">
        <input
          type="text"
          value={message}
          onChange={handleChange}
          placeholder="Write a message..."
          maxLength={5000}
          className="flex-1 h-11 px-4 bg-slate-100 border border-transparent rounded-full text-sm outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition"
        />

        <button
          type="submit"
          disabled={!message.trim() || sending}
          aria-label="Send message"
          className="h-11 px-5 bg-indigo-600 text-white text-sm font-semibold rounded-full hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 transition shadow-xs"
        >
          <span className="hidden sm:inline">
            {sending ? "Sending" : "Send"}
          </span>

          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

export default MessageInput;
