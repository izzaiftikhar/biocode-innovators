
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getSessionUser, isAdmin } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

const BUCKET = "research-journal-assets";

const DEFAULTS = {
  heading: "Welcome to BioCode Innovators",
  statement:
    "Explore research, innovation, computational biology, and opportunities to learn and grow.",
  button_label: "Continue to Website",
  image_url: null as string | null,
  storage_path: null as string | null,
  background_color: "#F7F9FC",
  heading_color: "#0B1F4D",
  statement_color: "#546378",
  button_color: "#0E7490",
  button_text_color: "#FFFFFF",
  heading_font_size: 42,
  statement_font_size: 18,
  heading_font_weight: "700",
  statement_font_weight: "400",
  text_alignment: "left",
};

async function authorizeAdmin() {
  const user = await getSessionUser();

  if (!user) {
    return {
      user: null,
      response: NextResponse.json(
        { error: "Please sign in as an admin." },
        { status: 401 }
      ),
    };
  }

  if (!(await isAdmin(user.id))) {
    return {
      user: null,
      response: NextResponse.json(
        { error: "Only admins can manage the welcome screen." },
        { status: 403 }
      ),
    };
  }

  return { user, response: null };
}

export async function GET() {
  try {
    const { response } = await authorizeAdmin();
    if (response) return response;

    const db = createServerSupabase();

    const { data, error } = await db
      .from("welcome_screen_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("Welcome settings fetch failed:", error);
      return NextResponse.json(
        { error: "Could not load welcome screen settings." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      settings: { ...DEFAULTS, ...(data ?? {}) },
    });
  } catch (error) {
    console.error("Welcome settings GET failed:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { user, response } = await authorizeAdmin();
    if (response) return response;

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid settings data." },
        { status: 400 }
      );
    }

    const textFields = [
      ["heading", 150],
      ["statement", 1000],
      ["button_label", 60],
    ] as const;

    for (const [field, max] of textFields) {
      if (
        typeof body[field] !== "string" ||
        !body[field].trim() ||
        body[field].trim().length > max
      ) {
        return NextResponse.json(
          { error: `Please enter a valid ${field.replace("_", " ")} (maximum ${max} characters).` },
          { status: 400 }
        );
      }
    }

    const colorFields = [
      "background_color",
      "heading_color",
      "statement_color",
      "button_color",
      "button_text_color",
    ] as const;

    for (const field of colorFields) {
      if (
        typeof body[field] !== "string" ||
        !/^#[0-9A-Fa-f]{6}$/.test(body[field])
      ) {
        return NextResponse.json(
          { error: `Invalid color value for ${field.replaceAll("_", " ")}.` },
          { status: 400 }
        );
      }
    }

    if (
      !Number.isInteger(body.heading_font_size) ||
      body.heading_font_size < 28 ||
      body.heading_font_size > 72 ||
      !Number.isInteger(body.statement_font_size) ||
      body.statement_font_size < 14 ||
      body.statement_font_size > 28
    ) {
      return NextResponse.json(
        { error: "Font sizes are outside the allowed range." },
        { status: 400 }
      );
    }

    if (
      !["500", "600", "700"].includes(body.heading_font_weight) ||
      !["400", "500", "600"].includes(body.statement_font_weight) ||
      !["left", "center"].includes(body.text_alignment)
    ) {
      return NextResponse.json(
        { error: "Invalid font weight or text alignment." },
        { status: 400 }
      );
    }

    const imageUrl =
      typeof body.image_url === "string" && body.image_url.trim()
        ? body.image_url.trim()
        : null;

    const storagePath =
      typeof body.storage_path === "string" && body.storage_path.trim()
        ? body.storage_path.trim()
        : null;

    if ((imageUrl && !storagePath) || (!imageUrl && storagePath)) {
      return NextResponse.json(
        { error: "The image URL and storage path must be provided together." },
        { status: 400 }
      );
    }

    const db = createServerSupabase();

    if (imageUrl && storagePath) {
      if (
        !storagePath.startsWith("welcome-screen/") ||
        storagePath.includes("..") ||
        storagePath.length > 500
      ) {
        return NextResponse.json(
          { error: "Invalid welcome screen image path." },
          { status: 400 }
        );
      }

      const expectedUrl = db.storage
        .from(BUCKET)
        .getPublicUrl(storagePath).data.publicUrl;

      if (imageUrl !== expectedUrl) {
        return NextResponse.json(
          { error: "The image URL does not match the uploaded storage file." },
          { status: 400 }
        );
      }
    }

    const { data: previous, error: previousError } = await db
      .from("welcome_screen_settings")
      .select("storage_path")
      .eq("id", 1)
      .maybeSingle();

    if (previousError) {
      console.error("Welcome settings lookup failed:", previousError);
      return NextResponse.json(
        { error: "Could not load existing welcome screen settings." },
        { status: 500 }
      );
    }

    const { error: saveError } = await db
      .from("welcome_screen_settings")
      .upsert(
        {
          id: 1,
          heading: body.heading.trim(),
          statement: body.statement.trim(),
          button_label: body.button_label.trim(),
          image_url: imageUrl,
          storage_path: storagePath,
          background_color: body.background_color,
          heading_color: body.heading_color,
          statement_color: body.statement_color,
          button_color: body.button_color,
          button_text_color: body.button_text_color,
          heading_font_size: body.heading_font_size,
          statement_font_size: body.statement_font_size,
          heading_font_weight: body.heading_font_weight,
          statement_font_weight: body.statement_font_weight,
          text_alignment: body.text_alignment,
          updated_at: new Date().toISOString(),
          updated_by: user!.id,
        },
        { onConflict: "id" }
      );

    if (saveError) {
      console.error("Welcome settings save failed:", saveError);
      return NextResponse.json(
        { error: "Could not save welcome screen settings." },
        { status: 500 }
      );
    }

    if (
      previous?.storage_path &&
      previous.storage_path !== storagePath
    ) {
      const { error: removeError } = await db.storage
        .from(BUCKET)
        .remove([previous.storage_path]);

      if (removeError) {
        console.error("Previous welcome image cleanup failed:", removeError);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Welcome settings POST failed:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 }
    );
  }
}
