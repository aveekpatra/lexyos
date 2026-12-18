"use client";

import { useState, useRef, useEffect, useCallback, memo } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useVoiceChat } from "@/lib/ai/useVoiceChat";
import { motion, AnimatePresence } from "motion/react";
import {
  IoArrowUp,
  IoCheckmark,
  IoClose,
  IoCopyOutline,
  IoCreateOutline,
  IoEllipsisHorizontal,
  IoFlash,
  IoMic,
  IoSparkles,
  IoWarning,
} from "react-icons/io5";
import { PillButton, RoundIconButton } from "@/components/lx/ui";

type ChatMsg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  toolCalls?: Array<{ toolName: string; input: unknown; output: unknown; error?: boolean }>;
  reasoning?: string;
};

// Module-level cache (survives re-renders, hydrated from Convex on load)
let _persistedMessages: ChatMsg[] = [];
let _msgCounter = 0;
let _hydrated = false;

const SUGGESTIONS = [
  "What's on today?",
  "Find me an hour for deep work tomorrow",
  "Move everything overdue to Friday",
];

const FloatingPill = memo(function FloatingPill({
  open,
  onOpenChange,
  seed,
  onSeedConsumed,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** A query handed over from unified search — sent as a message when it changes. */
  seed?: string;
  onSeedConsumed?: () => void;
}) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>(_persistedMessages);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Convex persistence
  const savedChat = useQuery(api.aiChats.get);
  const saveChat = useMutation(api.aiChats.save);
  const clearSaved = useMutation(api.aiChats.clear);
  /** Blank canvas: forget the conversation here and in Convex. */
  const newChat = () => {
    _persistedMessages = [];
    _msgCounter = 0;
    setMessages([]);
    setInput("");
    void clearSaved({});
    inputRef.current?.focus();
  };

  // Hydrate from Convex once on load
  useEffect(() => {
    if (!_hydrated && savedChat?.messages && savedChat.messages.length > 0) {
      _hydrated = true;
      _persistedMessages = savedChat.messages as ChatMsg[];
      _msgCounter = _persistedMessages.length;
      setMessages(_persistedMessages);
    } else if (savedChat !== undefined) {
      _hydrated = true;
    }
  }, [savedChat]);

  // Send message (shared between manual and auto-submit). Returns assistant text.
  const sendMessage = useCallback(async (text: string): Promise<string> => {
    const userMsg: ChatMsg = { id: `msg-${++_msgCounter}`, role: "user", text };
    const updatedMessages = [..._persistedMessages, userMsg];
    setMessages(updatedMessages);
    setIsLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({
            role: m.role,
            parts: [{ type: "text", text: m.text }],
            toolCalls: m.toolCalls,
          })),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        const errText = `Error: ${err.error || res.statusText}`;
        const assistantMsg: ChatMsg = { id: `msg-${++_msgCounter}`, role: "assistant", text: errText };
        setMessages((prev) => [...prev, assistantMsg]);
        return errText;
      }

      const data = await res.json();
      const responseText = data.text || "Done.";
      const assistantMsg: ChatMsg = {
        id: `msg-${++_msgCounter}`,
        role: "assistant",
        text: responseText,
        toolCalls: data.toolCalls,
        reasoning: typeof data.reasoning === "string" ? data.reasoning : undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      return responseText;
    } catch (err) {
      const errText = `Error: ${err instanceof Error ? err.message : "Network error"}`;
      const assistantMsg: ChatMsg = { id: `msg-${++_msgCounter}`, role: "assistant", text: errText };
      setMessages((prev) => [...prev, assistantMsg]);
      return errText;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fillInput = useCallback((text: string) => { setInput(text); }, []);
  const { listening, toggleVoice } = useVoiceChat({ onTranscript: fillInput });

  // Persist messages to module + Convex (debounced)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    _persistedMessages = messages;
    if (!_hydrated) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveChat({ messages }).catch(() => {});
    }, 500);
  }, [messages, saveChat]);

  // Escape closes. Ctrl/Cmd+/ is owned by unified search, not by this panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 150);
  }, [open]);

  // Unified search hand-off: send the seeded query as soon as it arrives.
  // Reset on clear so the same query can be handed over again later.
  const seedRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!seed) {
      seedRef.current = undefined;
      return;
    }
    if (seed === seedRef.current) return;
    seedRef.current = seed;
    sendMessage(seed);
    onSeedConsumed?.();
  }, [seed, sendMessage, onSeedConsumed]);

  const handleSubmit = useCallback(() => {
    if (!input.trim() || isLoading) return;
    const text = input.trim();
    setInput("");
    sendMessage(text);
  }, [input, isLoading, sendMessage]);

  const handleChipClick = useCallback((chip: string) => {
    if (isLoading) return;
    sendMessage(chip);
  }, [isLoading, sendMessage]);

  const hasMessages = messages.length > 0;

  return (
    <>
      {/* The Mac's agent sidebar: docked where the side panel sits, flat and opaque. */}
      <AnimatePresence>
        {open && (
          <motion.div
            ref={containerRef}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="lx fixed bottom-3 right-3 top-[52px] z-50 flex w-[320px] flex-col overflow-hidden rounded-[18px] bg-lx-canvas"
          >
            {/* Header: identity on the left, New chat and close on the right */}
            <div className="flex shrink-0 items-center gap-2 pb-2 pl-[22px] pr-[14px] pt-[18px]">
              <span className="text-[22px] font-bold leading-7 text-lx-ink">Agent</span>
              <IoSparkles size={13} className={`shrink-0 text-lx-accent ${isLoading ? "animate-pulse" : ""}`} />
              <div className="flex-1" />
              {hasMessages && (
                <PillButton icon={<IoCreateOutline />} onClick={newChat}>New chat</PillButton>
              )}
              <RoundIconButton label="Close" onClick={() => onOpenChange(false)}>
                <IoClose />
              </RoundIconButton>
            </div>

            {/* Messages */}
            <div className="lx-scroll min-h-0 flex-1 overflow-y-auto px-[18px] py-3">
              <div className="flex flex-col gap-5">
                {!hasMessages && (
                  <div className="flex flex-col gap-3">
                    <p className="pt-10 text-[22px] font-medium leading-7 text-lx-ink">What should we do?</p>
                    <p className="text-[13px] text-lx-muted">Plan your day, move things around, or ask what is coming up.</p>
                    <div className="flex flex-col gap-1.5 pt-1.5">
                      {SUGGESTIONS.map((label) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => handleChipClick(label)}
                          className="w-full rounded-[10px] bg-black/[0.04] px-3 py-2 text-left text-[13px] text-lx-ink outline-none transition-colors hover:bg-black/[0.07]"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m) => <MessageRow key={m.id} message={m} />)}
                {isLoading && (
                  <div className="flex items-center gap-2 text-[12px] text-lx-muted">
                    <LoadingDots />
                    Working
                  </div>
                )}
                <div ref={messagesEndRef} className="h-px" />
              </div>
            </div>

            {/* Composer: flat card with a black send circle */}
            <div className="shrink-0 px-3 pb-3.5">
              <div className="flex items-end gap-1.5 rounded-[20px] bg-lx-card py-2 pl-4 pr-2">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder="Ask the agent"
                  className="lx-noscroll max-h-[132px] min-h-[30px] flex-1 resize-none bg-transparent py-[5px] text-[14px] leading-5 text-lx-ink outline-none [field-sizing:content] placeholder:text-lx-muted"
                />
                <button
                  type="button"
                  onClick={toggleVoice}
                  title={listening ? "Stop voice input" : "Voice input"}
                  aria-label="Voice input"
                  className={`flex size-[30px] shrink-0 items-center justify-center rounded-full outline-none transition-colors ${
                    listening ? "bg-lx-accent/15 text-lx-accent" : "text-lx-muted hover:bg-lx-pill hover:text-lx-secondary"
                  }`}
                >
                  <IoMic size={15} className={listening ? "animate-pulse" : ""} />
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!input.trim() || isLoading}
                  title="Send"
                  aria-label="Send"
                  className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-lx-ink text-white outline-none transition-transform active:scale-95 disabled:opacity-35"
                >
                  {isLoading ? <IoEllipsisHorizontal size={14} /> : <IoArrowUp size={14} />}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
});

export default FloatingPill;

/** One message: who, the tool steps it took, and the text. */
function MessageRow({ message: m }: { message: ChatMsg }) {
  const [copied, setCopied] = useState(false);
  const isUser = m.role === "user";
  const copy = () => {
    navigator.clipboard.writeText(m.text).then(() => setCopied(true), () => {});
  };
  return (
    <div className="group flex flex-col gap-[7px]" onMouseLeave={() => setCopied(false)}>
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] font-medium text-lx-muted">{isUser ? "You" : "Agent"}</span>
        {!isUser && m.text && (
          <button
            type="button"
            onClick={copy}
            title="Copy"
            aria-label="Copy"
            className={`flex h-3.5 w-[18px] items-center justify-center text-lx-muted outline-none transition-opacity hover:text-lx-secondary ${
              copied ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`}
          >
            {copied ? <IoCheckmark size={11} /> : <IoCopyOutline size={10} />}
          </button>
        )}
      </div>
      {m.reasoning && (
        <details className="rounded-[10px] bg-black/[0.04] px-3 py-2 text-[12px] text-lx-muted">
          <summary className="cursor-pointer select-none font-medium text-lx-secondary">Thinking</summary>
          <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{m.reasoning}</p>
        </details>
      )}
      {m.toolCalls && m.toolCalls.length > 0 && (
        <div className="flex flex-wrap gap-[5px]">
          {m.toolCalls.map((tc, i) => (
            <span
              key={i}
              className={`inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2 py-[3px] text-[11px] font-medium ${
                tc.error ? "text-[#E7A42B]" : "text-[#2F6FDB]"
              }`}
            >
              {tc.error ? <IoWarning size={9} /> : <IoFlash size={9} />}
              {toolLabel(tc.toolName)}
            </span>
          ))}
        </div>
      )}
      {m.text && (
        <div className={`select-text text-[14px] leading-[22px] ${isUser ? "text-lx-ink/[0.86]" : "text-lx-ink/95"}`}>
          <MiniMarkdown text={m.text} />
        </div>
      )}
    </div>
  );
}

/** "create_task" reads as "Create task". */
function toolLabel(name: string) {
  const words = name.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function LoadingDots() {
  return (
    <span className="flex items-center gap-[3px]">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="size-[5px] rounded-full bg-lx-muted"
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
    </span>
  );
}

/** Lightweight inline markdown: **bold**, *italic*, `code`, and bullet lists */
function MiniMarkdown({ text }: { text: string }) {
  if (!text) return null;
  const lines = text.split("\n");
  return (
    <span>
      {lines.map((line, li) => {
        const isBullet = /^[-•]\s+/.test(line);
        const content = isBullet ? line.replace(/^[-•]\s+/, "") : line;
        const rendered = renderInline(content);
        return (
          <span key={li}>
            {li > 0 && <br />}
            {isBullet && <span className="mr-1.5 text-lx-muted">•</span>}
            {rendered}
          </span>
        );
      })}
    </span>
  );
}

function renderInline(text: string) {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`)/g;
  let lastIndex = 0;
  let match;
  let key = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    if (match[2]) {
      parts.push(<strong key={key++} className="font-semibold">{match[2]}</strong>);
    } else if (match[3]) {
      parts.push(<em key={key++}>{match[3]}</em>);
    } else if (match[4]) {
      parts.push(<code key={key++} className="rounded-[5px] bg-black/[0.05] px-1 py-px text-[12.5px]">{match[4]}</code>);
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}
