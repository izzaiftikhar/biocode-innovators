import { createServerSupabase } from "@/lib/supabase/server";

export async function initializeCourseProgress(
  userId: string,
  courseId: string,
) {
  const db = createServerSupabase();

  const { data: modules, error: modulesError } = await db
    .from("modules")
    .select("id, position")
    .eq("course_id", courseId)
    .order("position", { ascending: true });

  if (modulesError) {
    throw new Error("Could not load course modules.");
  }

  if (!modules?.length) return;

  const moduleIds = modules.map((module) => module.id);

  const { data: existing, error: progressError } = await db
    .from("module_progress")
    .select("module_id, status")
    .eq("user_id", userId)
    .in("module_id", moduleIds);

  if (progressError) {
    throw new Error("Could not load student progress.");
  }

  const statusByModule = new Map(
    (existing ?? []).map((item) => [
      item.module_id,
      item.status,
    ]),
  );

  // Only an explicitly completed progress record counts as completion.
  // Assignment submissions must never complete a locked module here.
  const completedModuleIds = new Set(
    modules
      .filter(
        (module) =>
          statusByModule.get(module.id) === "completed",
      )
      .map((module) => module.id),
  );

  // Create missing progress rows as locked first.
  const missingRows = modules
    .filter((module) => !statusByModule.has(module.id))
    .map((module) => ({
      user_id: userId,
      module_id: module.id,
      status: "locked",
    }));

  if (missingRows.length > 0) {
    const { error: insertError } = await db
      .from("module_progress")
      .insert(missingRows);

    if (insertError && insertError.code !== "23505") {
      throw new Error("Could not initialize student progress.");
    }
  }

  // Unlock only the first module that is not completed.
  const firstIncompleteIndex = modules.findIndex(
    (module) => !completedModuleIds.has(module.id),
  );

  for (let index = 0; index < modules.length; index++) {
    const module = modules[index];

    const desiredStatus = completedModuleIds.has(module.id)
      ? "completed"
      : index === firstIncompleteIndex
        ? "unlocked"
        : "locked";

    if (statusByModule.get(module.id) === desiredStatus) {
      continue;
    }

    const { error: updateError } = await db
      .from("module_progress")
      .update({ status: desiredStatus })
      .eq("user_id", userId)
      .eq("module_id", module.id);

    if (updateError) {
      throw new Error("Could not repair student module access.");
    }
  }
}