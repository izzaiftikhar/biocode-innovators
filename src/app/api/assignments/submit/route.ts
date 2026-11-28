
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/server";
import { getWatchStatus } from "@/lib/courses/watch";
import { completeModule } from "@/lib/courses/unlock";

export const runtime = "nodejs";

const BUCKET = "course-assignments";
const MAX_FILE_SIZE = 50 * 1024 * 1024;

/**
 * Deadlines are saved by the admin form as a "datetime-local" string
 * with no timezone. Interpret them in the academy's timezone.
 */
function parseDeadline(value: unknown): number | null {
  if (typeof value !== "string" || !value.trim()) return null;

  const v = value.trim();

  if (/([zZ]|[+-]\d{2}:?\d{2})$/.test(v)) {
    const ms = new Date(v).getTime();
    return Number.isNaN(ms) ? null : ms;
  }

  const offset = process.env.DEADLINE_UTC_OFFSET ?? "+05:00";

  const base =
    v.length === 10
      ? `${v}T23:59:59`
      : v.length === 16
        ? `${v}:00`
        : v;

  const ms = new Date(`${base}${offset}`).getTime();

  return Number.isNaN(ms) ? null : ms;
}

type Eligibility =
  | { ok: false; status: number; error: string }
  | { ok: true; moduleId: string; courseId: string };

/** Checks whether the student may submit this assignment right now. */
async function checkEligibility(
  db: SupabaseClient,
  userId: string,
  assignmentId: string,
): Promise<Eligibility> {
  const { data: assignment, error: assignmentError } = await db
    .from("assignments")
    .select("id, module_id, config")
    .eq("id", assignmentId)
    .maybeSingle();

  if (assignmentError) {
    console.error("Assignment lookup failed:", assignmentError);

    return {
      ok: false,
      status: 500,
      error: "Could not load this assignment.",
    };
  }

  if (!assignment) {
    return {
      ok: false,
      status: 404,
      error: "Assignment not found.",
    };
  }

  const { data: module, error: moduleError } = await db
    .from("modules")
    .select("id, course_id, youtube_id")
    .eq("id", assignment.module_id)
    .maybeSingle();

  if (moduleError || !module) {
    return {
      ok: false,
      status: 404,
      error: "Module not found.",
    };
  }

  const { data: course, error: courseError } = await db
    .from("courses")
    .select("published")
    .eq("id", module.course_id)
    .maybeSingle();

  if (courseError || !course?.published) {
    return {
      ok: false,
      status: 404,
      error: "This course is not available.",
    };
  }

  // 1. The module must be unlocked for this student.
  const { data: access, error: accessError } = await db
    .from("module_progress")
    .select("status")
    .eq("user_id", userId)
    .eq("module_id", module.id)
    .maybeSingle();

  if (accessError) {
    console.error("Module access lookup failed:", accessError);

    return {
      ok: false,
      status: 500,
      error: "Could not verify your module access.",
    };
  }

  if (!access || access.status === "locked") {
    return {
      ok: false,
      status: 403,
      error: "This module is locked. Complete the previous module first.",
    };
  }

  // 2. The lecture must meet the server-measured 90% watch threshold.
  const watch = await getWatchStatus(
    db,
    userId,
    module.id,
    module.youtube_id,
  );

  if (!watch.met) {
    return {
      ok: false,
      status: 403,
      error:
        "Watch at least 90% of the lecture before submitting this assignment. Your progress is saved automatically.",
    };
  }

  // 3. Approved work is final.
  const { data: latest, error: latestError } = await db
    .from("submissions")
    .select("review_status")
    .eq("user_id", userId)
    .eq("assignment_id", assignmentId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) {
    console.error("Latest submission lookup failed:", latestError);

    return {
      ok: false,
      status: 500,
      error: "Could not verify your previous submission.",
    };
  }

  if (latest?.review_status === "approved") {
    return {
      ok: false,
      status: 409,
      error: "This assignment is already approved.",
    };
  }

  // 4. Check the deadline.
  const config = (assignment.config ?? {}) as {
    deadline?: string;
  };

  const deadline = parseDeadline(config.deadline);

  // An admin who requests changes explicitly reopens the assignment.
  if (
    deadline !== null &&
    Date.now() > deadline &&
    latest?.review_status !== "changes_requested"
  ) {
    return {
      ok: false,
      status: 403,
      error: "The deadline for this assignment has passed.",
    };
  }

  return {
    ok: true,
    moduleId: module.id,
    courseId: module.course_id,
  };
}

function safeName(name: string) {
  return (
    name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-180) || "file"
  );
}

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in before submitting your assignment." },
        { status: 401 },
      );
    }

    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      assignmentId?: unknown;
      fileName?: unknown;
      fileSize?: unknown;
      filePath?: unknown;
    } | null;

    if (
      !body ||
      typeof body.assignmentId !== "string" ||
      !body.assignmentId ||
      (body.action !== "prepare" && body.action !== "finalize")
    ) {
      return NextResponse.json(
        { error: "Invalid request." },
        { status: 400 },
      );
    }

    const db = createServerSupabase();
    const assignmentId = body.assignmentId;

    // ---------------------------------------------------------
    // STEP 1: Validate and create a signed upload URL.
    // ---------------------------------------------------------
    if (body.action === "prepare") {
      if (
        typeof body.fileName !== "string" ||
        !body.fileName.trim() ||
        typeof body.fileSize !== "number" ||
        !Number.isFinite(body.fileSize) ||
        body.fileSize <= 0
      ) {
        return NextResponse.json(
          { error: "A file is required." },
          { status: 400 },
        );
      }

      if (body.fileSize > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: "The file must be 50 MB or smaller." },
          { status: 400 },
        );
      }

      const eligibility = await checkEligibility(
        db,
        user.id,
        assignmentId,
      );

      if (!eligibility.ok) {
        return NextResponse.json(
          { error: eligibility.error },
          { status: eligibility.status },
        );
      }

      const path = `submissions/${user.id}/${assignmentId}/${Date.now()}-${safeName(
        body.fileName,
      )}`;

      const { data, error } = await db.storage
        .from(BUCKET)
        .createSignedUploadUrl(path);

      if (error || !data?.token) {
        console.error("Signed upload URL failed:", error);

        return NextResponse.json(
          { error: "Could not prepare the upload. Please try again." },
          { status: 500 },
        );
      }

      return NextResponse.json({
        path,
        token: data.token,
      });
    }

    // ---------------------------------------------------------
    // STEP 2: Confirm and save the uploaded submission.
    // ---------------------------------------------------------
    if (
      typeof body.filePath !== "string" ||
      !body.filePath
    ) {
      return NextResponse.json(
        { error: "Invalid request." },
        { status: 400 },
      );
    }

    const filePath = body.filePath;
    const folder = `submissions/${user.id}/${assignmentId}`;

    // The path must belong to this student and assignment.
    if (
      !filePath.startsWith(`${folder}/`) ||
      filePath.includes("..")
    ) {
      return NextResponse.json(
        { error: "Invalid file path." },
        { status: 400 },
      );
    }

    const removeUpload = async () => {
      const { error } = await db.storage
        .from(BUCKET)
        .remove([filePath]);

      if (error) {
        console.error("Could not remove rejected upload:", error);
      }
    };

    // Re-check eligibility at finalization time.
    const eligibility = await checkEligibility(
      db,
      user.id,
      assignmentId,
    );

    if (!eligibility.ok) {
      await removeUpload();

      return NextResponse.json(
        { error: eligibility.error },
        { status: eligibility.status },
      );
    }

    const fileName = filePath.slice(folder.length + 1);

    const { data: found, error: listError } = await db.storage
      .from(BUCKET)
      .list(folder, {
        search: fileName,
        limit: 5,
      });

    if (
      listError ||
      !found?.some((file) => file.name === fileName)
    ) {
      return NextResponse.json(
        {
          error:
            "The uploaded file could not be found. Please upload again.",
        },
        { status: 400 },
      );
    }

    // Avoid inserting the same uploaded file twice if finalize is retried.
    const { data: existing, error: existingError } = await db
      .from("submissions")
      .select("id")
      .eq("user_id", user.id)
      .eq("file_path", filePath)
      .maybeSingle();

    if (existingError) {
      console.error("Existing submission lookup failed:", existingError);

      return NextResponse.json(
        { error: "Could not verify your uploaded submission." },
        { status: 500 },
      );
    }

    if (!existing) {
      const { error: insertError } = await db
        .from("submissions")
        .insert({
          user_id: user.id,
          assignment_id: assignmentId,
          file_path: filePath,
          score: null,
          mentor_comment: null,
          review_status: "pending",
        });

      if (insertError) {
        console.error("Submission insert failed:", insertError);

        await removeUpload();

        return NextResponse.json(
          {
            error: "Could not save your submission. Please try again.",
          },
          { status: 500 },
        );
      }
    }

    // ---------------------------------------------------------
    // STEP 3: Check whether every assignment in this module
    // has at least one submission from this student.
    //
    // Review status is deliberately NOT considered.
    // ---------------------------------------------------------
    const { data: moduleAssignments, error: assignmentsError } =
      await db
        .from("assignments")
        .select("id")
        .eq("module_id", eligibility.moduleId);

    if (assignmentsError || !moduleAssignments?.length) {
      console.error(
        "Could not verify module assignments:",
        assignmentsError,
      );

      return NextResponse.json(
        {
          error:
            "Your submission was saved, but module progression could not be verified. Please try again.",
        },
        { status: 500 },
      );
    }

    const assignmentIds = moduleAssignments.map(
      (assignment) => assignment.id,
    );

    const {
      data: studentSubmissions,
      error: studentSubmissionsError,
    } = await db
      .from("submissions")
      .select("assignment_id")
      .eq("user_id", user.id)
      .in("assignment_id", assignmentIds);

    if (studentSubmissionsError) {
      console.error(
        "Could not verify module submissions:",
        studentSubmissionsError,
      );

      return NextResponse.json(
        {
          error:
            "Your submission was saved, but progression could not be verified. Please try again.",
        },
        { status: 500 },
      );
    }

    const submittedIds = new Set(
      (studentSubmissions ?? []).map(
        (submission) => submission.assignment_id,
      ),
    );

    const allAssignmentsSubmitted = assignmentIds.every(
      (id) => submittedIds.has(id),
    );

    let moduleCompleted = false;
    let courseComplete = false;

    if (allAssignmentsSubmitted) {
      const result = await completeModule(
        user.id,
        eligibility.courseId,
        eligibility.moduleId,
      );

      moduleCompleted = true;
      courseComplete = result === "course_complete";
    }

    return NextResponse.json({
      ok: true,
      filePath,
      moduleCompleted,
      courseComplete,
    });
  } catch (error) {
    console.error("Assignment submission route failed:", error);

    return NextResponse.json(
      {
        error: "An unexpected error occurred. Please try again.",
      },
      { status: 500 },
    );
  }
}
