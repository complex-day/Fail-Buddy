import { NextResponse } from "next/server";
import {
  validateTrimmedString,
  type ValidationResult,
} from "@/lib/contributionValidation";
import {
  isSupabaseConfigured,
  supabase,
  type DevLetterCategory,
  type DevLetterInsert,
} from "@/lib/supabase";

const MAX_BODY_BYTES = 4096;
const DEFAULT_STUDENT_NAME = "Anonymous Student";
const DEFAULT_PAGE_PATH = "/";
const VALID_CATEGORIES = [
  "REQUEST_SUBJECT",
  "BUG",
  "FEEDBACK",
  "APPRECIATION",
] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidCategory(value: unknown): value is DevLetterCategory {
  return (
    typeof value === "string" &&
    (VALID_CATEGORIES as readonly string[]).includes(value)
  );
}

function validateOptionalStudentName(value: unknown): ValidationResult<string> {
  if (value === undefined || value === null) {
    return { ok: true, data: DEFAULT_STUDENT_NAME };
  }

  if (typeof value !== "string") {
    return { ok: false, error: "student_name must be a string." };
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { ok: true, data: DEFAULT_STUDENT_NAME };
  }

  if (trimmed.length > 80) {
    return {
      ok: false,
      error: "student_name must be between 1 and 80 characters.",
    };
  }

  return { ok: true, data: trimmed };
}

function validateOptionalPagePath(value: unknown): ValidationResult<string> {
  if (value === undefined || value === null) {
    return { ok: true, data: DEFAULT_PAGE_PATH };
  }

  if (typeof value !== "string") {
    return { ok: false, error: "page_path must be a string." };
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { ok: true, data: DEFAULT_PAGE_PATH };
  }

  if (trimmed.length > 120) {
    return {
      ok: false,
      error: "page_path must be between 1 and 120 characters.",
    };
  }

  return { ok: true, data: trimmed };
}

function validateLetterBody(body: unknown): ValidationResult<{
  student_name: string;
  category: DevLetterCategory;
  message: string;
  page_path: string;
}> {
  if (!isPlainObject(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const studentName = validateOptionalStudentName(body.student_name);
  if (!studentName.ok) return studentName;

  if (!isValidCategory(body.category)) {
    return {
      ok: false,
      error:
        "category must be one of REQUEST_SUBJECT, BUG, FEEDBACK, or APPRECIATION.",
    };
  }

  const message = validateTrimmedString(body.message, "message", 5, 1000);
  if (!message.ok) return message;

  const pagePath = validateOptionalPagePath(body.page_path);
  if (!pagePath.ok) return pagePath;

  return {
    ok: true,
    data: {
      student_name: studentName.data,
      category: body.category,
      message: message.data,
      page_path: pagePath.data,
    },
  };
}

/** Handles student-to-developer letter submissions without requiring login. */
export async function POST(request: Request) {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Letter payload is too large. Please keep it under 4 KB." },
        { status: 413 }
      );
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Unable to read request body." },
      { status: 400 }
    );
  }

  const byteLength = new TextEncoder().encode(rawText).byteLength;
  if (byteLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Letter payload is too large. Please keep it under 4 KB." },
      { status: 413 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = JSON.parse(rawText) as unknown;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const validation = validateLetterBody(rawBody);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const payload: DevLetterInsert = {
    student_name: validation.data.student_name,
    category: validation.data.category,
    message: validation.data.message,
    page_path: validation.data.page_path,
    is_read: false,
  };

  if (isSupabaseConfigured) {
    try {
      const { error } = await supabase.from("dev_letters").insert([payload]);

      if (error) {
        console.error("[/api/letter] Supabase insert error:", error);
        return NextResponse.json(
          { error: "Could not send letter right now. Please try again." },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true, mode: "supabase" }, { status: 201 });
    } catch (err) {
      console.error("[/api/letter] Unexpected error:", err);
      return NextResponse.json(
        { error: "Could not send letter right now. Please try again." },
        { status: 500 }
      );
    }
  }

  console.info("[/api/letter] Mock letter logged:", {
    category: validation.data.category,
    page_path: validation.data.page_path,
    message_length: validation.data.message.length,
  });

  return NextResponse.json({ ok: true, mode: "mock" }, { status: 201 });
}
