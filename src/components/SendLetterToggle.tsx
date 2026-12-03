"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, Mail, Send, X } from "lucide-react";
import type { DevLetterCategory } from "@/lib/supabase";

const SUBMIT_TIMEOUT_MS = 12_000;
const MAX_NAME_LENGTH = 80;
const MIN_MESSAGE_LENGTH = 5;
const MAX_MESSAGE_LENGTH = 1000;

const CATEGORY_OPTIONS: { value: DevLetterCategory; label: string }[] = [
  { value: "REQUEST_SUBJECT", label: "Request Subject" },
  { value: "BUG", label: "Bug" },
  { value: "FEEDBACK", label: "Feedback" },
  { value: "APPRECIATION", label: "Thanks" },
];

function isOkPayload(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "ok" in data &&
    (data as { ok: unknown }).ok === true
  );
}

function extractErrorMessage(data: unknown): string | null {
  if (
    typeof data === "object" &&
    data !== null &&
    "error" in data &&
    typeof (data as { error: unknown }).error === "string"
  ) {
    const trimmed = (data as { error: string }).error.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

export default function SendLetterToggle() {
  const [isOpen, setIsOpen] = useState(false);
  const [category, setCategory] =
    useState<DevLetterCategory>("REQUEST_SUBJECT");
  const [studentName, setStudentName] = useState("");
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const panelId = useId();
  const nameInputId = useId();
  const messageInputId = useId();

  const abortActiveRequest = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortActiveRequest();
    };
  }, [abortActiveRequest]);

  function handleClose() {
    abortActiveRequest();
    setIsSubmitting(false);
    setErrorMsg(null);
    setIsSuccess(false);
    setIsOpen(false);
  }

  function handleToggle() {
    if (isOpen) {
      handleClose();
      return;
    }
    setErrorMsg(null);
    setIsOpen(true);
  }

  function handleSendAnother() {
    setIsSuccess(false);
    setErrorMsg(null);
    setMessage("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedName = studentName.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length > MAX_NAME_LENGTH) {
      setErrorMsg(`Name must be ${MAX_NAME_LENGTH} characters or fewer.`);
      return;
    }

    if (trimmedMessage.length < MIN_MESSAGE_LENGTH) {
      setErrorMsg(
        `Please write at least ${MIN_MESSAGE_LENGTH} characters in your message.`
      );
      return;
    }

    if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      setErrorMsg(`Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);

    abortActiveRequest();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    let didTimeout = false;

    timeoutRef.current = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, SUBMIT_TIMEOUT_MS);

    const rawPath =
      typeof window !== "undefined" ? window.location.pathname.trim() : "/";
    const pagePath = rawPath.length > 0 ? rawPath.slice(0, 120) : "/";

    try {
      const response = await fetch("/api/letter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          ...(trimmedName ? { student_name: trimmedName } : {}),
          category,
          message: trimmedMessage,
          page_path: pagePath,
        }),
      });

      if (!response.ok) {
        let serverError = "Could not send letter. Please try again.";
        try {
          const data: unknown = await response.json();
          const parsedError = extractErrorMessage(data);
          if (parsedError) {
            serverError = parsedError;
          }
        } catch {
          // Ignore non-JSON error responses
        }
        setErrorMsg(serverError);
        return;
      }

      let successData: unknown = null;
      try {
        successData = await response.json();
      } catch {
        setErrorMsg(
          "Unexpected server response. Please check your connection and try again."
        );
        return;
      }

      if (!isOkPayload(successData)) {
        setErrorMsg(
          "Unexpected server response. Please check your connection and try again."
        );
        return;
      }

      setMessage("");
      setErrorMsg(null);
      setIsSuccess(true);
    } catch (err) {
      if (didTimeout) {
        setErrorMsg(
          "Request timed out. Please check your mobile data or Wi-Fi and try again."
        );
      } else if (err instanceof DOMException && err.name === "AbortError") {
        // Toggle closed or component unmounted while request was in flight
      } else {
        setErrorMsg(
          "Network error while sending letter. Please check your connection and try again."
        );
      }
    } finally {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={handleToggle}
        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-2xs active:scale-[0.98] transition cursor-pointer ${
          isOpen
            ? "border-indigo-200 bg-indigo-50 text-indigo-700"
            : "border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
        }`}
      >
        <Mail
          className={`h-3.5 w-3.5 ${
            isOpen ? "text-indigo-600" : "text-slate-500"
          }`}
          aria-hidden="true"
        />
        Send Letter
      </button>

      <div
        id={panelId}
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out motion-reduce:transition-none ${
          isOpen
            ? "mt-2.5 grid-rows-[1fr] opacity-100"
            : "mt-0 grid-rows-[0fr] opacity-0 pointer-events-none"
        }`}
      >
        <div
          className={`min-h-0 overflow-hidden ${
            isOpen ? "-mx-0.5 px-0.5 pb-1" : ""
          }`}
        >
          <div className="card-elevated rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                  DIRECT TO DEV · ZERO LOGIN
                </span>
                <h2 className="mt-2 text-base font-bold tracking-tight text-slate-900">
                  Write a quick letter
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 leading-snug">
                  Request a GTU subject, report a bug, or share feedback.
                </p>
              </div>

              <button
                type="button"
                aria-label="Close letter composer"
                onClick={handleClose}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800 active:scale-[0.96] transition cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {isSuccess ? (
              <div className="mt-3.5 space-y-3">
                <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/90 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-emerald-900 leading-snug">
                      Letter sent! Thanks for writing to the dev.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleSendAnother}
                    className="flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition cursor-pointer"
                  >
                    Send Another
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="flex min-h-[44px] items-center justify-center rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 active:scale-[0.98] transition cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-3.5 space-y-3"
              >
                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    Topic
                  </span>
                  <div
                    className="mt-1.5 grid grid-cols-2 gap-2"
                    role="group"
                    aria-label="Letter category"
                  >
                    {CATEGORY_OPTIONS.map((option) => {
                      const isSelected = category === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setCategory(option.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                            isSelected
                              ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={nameInputId}
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Your Name (optional)
                  </label>
                  <input
                    id={nameInputId}
                    type="text"
                    maxLength={MAX_NAME_LENGTH}
                    value={studentName}
                    onChange={(event) => {
                      setStudentName(event.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Anonymous Student"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none transition"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={messageInputId}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Your Message
                    </label>
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        message.length >= MAX_MESSAGE_LENGTH
                          ? "text-rose-600"
                          : "text-slate-500"
                      }`}
                    >
                      {message.length}/{MAX_MESSAGE_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id={messageInputId}
                    rows={3}
                    required
                    maxLength={MAX_MESSAGE_LENGTH}
                    value={message}
                    onChange={(event) => {
                      setMessage(event.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="e.g. Please add Sem 4 Operating System (3140702) IMPs..."
                    className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none transition"
                  />
                </div>

                {errorMsg && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                  >
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 active:scale-[0.98] transition cursor-pointer"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {isSubmitting ? "Sending..." : "Send to Developer"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
