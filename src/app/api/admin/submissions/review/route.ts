
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getSessionUser, isAdmin } from "@/lib/auth/server";

export const runtime = "nodejs";

const MAX_MARKS = 20;

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in." },
        { status: 401 }
      );
    }

    if (!(await isAdmin(user.id))) {
      return NextResponse.json(
        { error: "Only an admin can review submissions." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      submissionId?: unknown;
      decision?: unknown;
      score?: unknown;
      feedback?: unknown;
    } | null;

    if (
      !body ||
      typeof body.submissionId !== "string" ||
      !body.submissionId.trim() ||
      (body.decision !== "approved" &&
        body.decision !== "changes_requested") ||
      typeof body.score !== "number" ||
      !Number.isInteger(body.score) ||
      body.score < 0 ||
      body.score > MAX_MARKS ||
      typeof body.feedback !== "string" ||
      !body.feedback.trim()
    ) {
      return NextResponse.json(
        {
          error: `Provide a whole-number score from 0 to ${MAX_MARKS} and written feedback.`,
        },
        { status: 400 }
      );
    }

    const db = createServerSupabase();

    const { data: submission, error: submissionError } = await db
      .from("submissions")
      .select("id, user_id, assignment_id")
      .eq("id", body.submissionId)
      .maybeSingle();

    if (submissionError) {
      console.error("Submission lookup failed:", submissionError);

      return NextResponse.json(
        { error: "Could not load the submission." },
        { status: 500 }
      );
    }

    if (!submission) {
      return NextResponse.json(
        { error: "Submission not found." },
        { status: 404 }
      );
    }

    // Only the student's newest submission can be reviewed.
    const { data: latest, error: latestError } = await db
      .from("submissions")
      .select("id")
      .eq("user_id", submission.user_id)
      .eq("assignment_id", submission.assignment_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestError) {
      console.error("Latest submission lookup failed:", latestError);

      return NextResponse.json(
        { error: "Could not verify the latest submission." },
        { status: 500 }
      );
    }

    if (!latest || latest.id !== submission.id) {
      return NextResponse.json(
        {
          error:
            "The student has uploaded a newer version. Review the newest submission instead.",
        },
        { status: 409 }
      );
    }

    // Save grading information only.
    // Module progression is handled separately when the student submits
    // all required assignments in the module.
    const { data: updated, error: updateError } = await db
      .from("submissions")
      .update({
        score: body.score,
        mentor_comment: body.feedback.trim(),
        review_status: body.decision,
      })
      .eq("id", submission.id)
      .select(
        "id, user_id, assignment_id, file_path, score, review_status, mentor_comment, created_at"
      )
      .single();

    if (updateError || !updated) {
      console.error("Review save failed:", updateError);

      return NextResponse.json(
        { error: "Could not save the review." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      submission: updated,
      moduleCompleted: false,
      courseComplete: false,
    });
  } catch (error) {
    console.error("Submission review failed:", error);

    return NextResponse.json(
      {
        error: "An unexpected error occurred while saving the review.",
      },
      { status: 500 }
    );
  }
}
