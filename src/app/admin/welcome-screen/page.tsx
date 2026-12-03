
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createBrowserSupabase } from "@/lib/supabase/client";

const BUCKET = "research-journal-assets";
const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Settings = {
  heading: string;
  statement: string;
  button_label: string;
  image_url: string | null;
  storage_path: string | null;
  background_color: string;
  heading_color: string;
  statement_color: string;
  button_color: string;
  button_text_color: string;
  heading_font_size: number;
  statement_font_size: number;
  heading_font_weight: string;
  statement_font_weight: string;
  text_alignment: string;
};

const DEFAULTS: Settings = {
  heading: "Welcome to BioCode Innovators",
  statement:
    "Explore research, innovation, computational biology, and opportunities to learn and grow.",
  button_label: "Continue to Website",
  image_url: null,
  storage_path: null,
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

const colorFields: {
  key: keyof Settings;
  label: string;
}[] = [
  { key: "background_color", label: "Background color" },
  { key: "heading_color", label: "Heading color" },
  { key: "statement_color", label: "Statement color" },
  { key: "button_color", label: "Button background" },
  { key: "button_text_color", label: "Button text color" },
];

export default function AdminWelcomeScreenPage() {
  const supabase = useMemo(() => createBrowserSupabase(), []);

  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      try {
        const response = await fetch("/api/admin/welcome-settings", {
          cache: "no-store",
        });
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error ?? "Could not load welcome settings.");
        }

        if (active) {
          setSettings({ ...DEFAULTS, ...result.settings });
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load welcome screen settings."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSettings();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl("");
      return;
    }

    const objectUrl = URL.createObjectURL(imageFile);
    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setMessage("");
    setError("");
  }

  function handleFileChange(file: File | null) {
    setMessage("");
    setError("");

    if (!file) {
      setImageFile(null);
      return;
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Choose a JPG, PNG, or WebP image.");
      setImageFile(null);
      return;
    }

    if (file.size > MAX_SIZE) {
      setError("The image must be no larger than 5 MB.");
      setImageFile(null);
      return;
    }

    setImageFile(file);
  }

  async function handleSave() {
    if (saving) return;

    setSaving(true);
    setMessage("");
    setError("");

    let uploadedPath = "";

    try {
      let imageUrl = settings.image_url;
      let storagePath = settings.storage_path;

      if (imageFile) {
        const safeName = imageFile.name.replace(/[^a-zA-Z0-9.-]/g, "-");
        uploadedPath = `welcome-screen/${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(uploadedPath, imageFile, {
            upsert: false,
            contentType: imageFile.type,
          });

        if (uploadError) {
          throw new Error(`Image upload failed: ${uploadError.message}`);
        }

        imageUrl = supabase.storage
          .from(BUCKET)
          .getPublicUrl(uploadedPath).data.publicUrl;

        storagePath = uploadedPath;
      }

      const response = await fetch("/api/admin/welcome-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...settings,
          image_url: imageUrl,
          storage_path: storagePath,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error ?? "Could not save welcome settings.");
      }

      setSettings((current) => ({
        ...current,
        image_url: imageUrl,
        storage_path: storagePath,
      }));
      setImageFile(null);
      setMessage("Welcome screen settings saved successfully.");
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from(BUCKET).remove([uploadedPath]);
      }

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while saving."
      );
    } finally {
      setSaving(false);
    }
  }

  const displayedImage = previewUrl || settings.image_url;

  if (loading) {
    return (
      <main className="container-page py-12">
        <p className="text-muted">Loading welcome screen settings...</p>
      </main>
    );
  }

  return (
    <main className="container-page py-12">
      <header className="mb-8">
        <Link
          href="/admin"
          className="text-sm text-muted underline underline-offset-4 hover:text-primary"
        >
          ← Back to admin dashboard
        </Link>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">
          Welcome Screen Settings
        </h1>
        <p className="mt-3 max-w-2xl text-muted">
          Customize the first screen visitors see before entering the BioCode
          Innovators website. These settings do not change the homepage hero.
        </p>
      </header>

      {error && (
        <p role="alert" className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="mb-5 rounded-lg bg-green-50 p-4 text-sm text-green-700">
          {message}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="space-y-6 rounded-2xl border border-line bg-surface p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Text content</h2>

          <label className="block">
            <span className="mb-2 block text-sm font-medium">Heading</span>
            <input
              value={settings.heading}
              maxLength={150}
              onChange={(e) => update("heading", e.target.value)}
              className="w-full rounded-lg border border-line bg-background px-3 py-2"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium">Statement</span>
            <textarea
              value={settings.statement}
              maxLength={1000}
              rows={5}
              onChange={(e) => update("statement", e.target.value)}
              className="w-full rounded-lg border border-line bg-background px-3 py-2"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium">Button label</span>
            <input
              value={settings.button_label}
              maxLength={60}
              onChange={(e) => update("button_label", e.target.value)}
              className="w-full rounded-lg border border-line bg-background px-3 py-2"
            />
          </label>

          <div className="border-t border-line pt-5">
            <h2 className="mb-4 text-xl font-semibold">Typography</h2>

            <label className="mb-5 block">
              <span className="mb-2 flex justify-between text-sm font-medium">
                Heading size <span>{settings.heading_font_size}px</span>
              </span>
              <input
                type="range"
                min={28}
                max={72}
                value={settings.heading_font_size}
                onChange={(e) =>
                  update("heading_font_size", Number(e.target.value))
                }
                className="w-full"
              />
            </label>

            <label className="mb-5 block">
              <span className="mb-2 flex justify-between text-sm font-medium">
                Statement size <span>{settings.statement_font_size}px</span>
              </span>
              <input
                type="range"
                min={14}
                max={28}
                value={settings.statement_font_size}
                onChange={(e) =>
                  update("statement_font_size", Number(e.target.value))
                }
                className="w-full"
              />
            </label>

            <label className="mb-4 block">
              <span className="mb-2 block text-sm font-medium">Heading weight</span>
              <select
                value={settings.heading_font_weight}
                onChange={(e) => update("heading_font_weight", e.target.value)}
                className="w-full rounded-lg border border-line bg-background px-3 py-2"
              >
                <option value="500">Medium</option>
                <option value="600">Semibold</option>
                <option value="700">Bold</option>
              </select>
            </label>

            <label className="mb-4 block">
              <span className="mb-2 block text-sm font-medium">Statement weight</span>
              <select
                value={settings.statement_font_weight}
                onChange={(e) => update("statement_font_weight", e.target.value)}
                className="w-full rounded-lg border border-line bg-background px-3 py-2"
              >
                <option value="400">Regular</option>
                <option value="500">Medium</option>
                <option value="600">Semibold</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium">Text alignment</span>
              <select
                value={settings.text_alignment}
                onChange={(e) => update("text_alignment", e.target.value)}
                className="w-full rounded-lg border border-line bg-background px-3 py-2"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
              </select>
            </label>
          </div>

          <div className="border-t border-line pt-5">
            <h2 className="mb-4 text-xl font-semibold">Colors</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              {colorFields.map(({ key, label }) => (
                <label key={key} className="block">
                  <span className="mb-2 block text-sm font-medium">{label}</span>
                  <div className="flex items-center gap-3 rounded-lg border border-line p-2">
                    <input
                      type="color"
                      value={settings[key] as string}
                      onChange={(e) => update(key, e.target.value)}
                      className="h-9 w-12 cursor-pointer"
                    />
                    <span className="text-sm uppercase">{settings[key]}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-line pt-5">
            <h2 className="mb-3 text-xl font-semibold">Welcome image</h2>
            <p className="mb-3 text-sm text-muted">
              JPG, PNG, or WebP. Maximum size: 5 MB. The image displays in a
              square frame.
            </p>

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) =>
                handleFileChange(e.target.files?.[0] ?? null)
              }
              className="block w-full text-sm"
            />

            {imageFile && (
              <p className="mt-2 text-sm text-muted">
                Selected: {imageFile.name}
              </p>
            )}

            {displayedImage && (
              <div className="mt-4 max-w-sm overflow-hidden rounded-xl border border-line">
                <img
                  src={displayedImage}
                  alt="Welcome screen preview"
                  className="aspect-square w-full object-cover"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full rounded-lg bg-primary px-5 py-3 font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Welcome Screen"}
          </button>
        </section>

        <section className="h-fit overflow-hidden rounded-2xl border border-line">
          <div className="border-b border-line p-4">
            <h2 className="font-semibold">Live preview</h2>
            <p className="mt-1 text-sm text-muted">
              Approximate preview of the welcome screen.
            </p>
          </div>

          <div
            className="p-5 sm:p-8"
            style={{ backgroundColor: settings.background_color }}
          >
            <div className="grid items-center gap-6">
              <div style={{ textAlign: settings.text_alignment as "left" | "center" }}>
                <p className="mb-4 text-xs font-bold uppercase tracking-widest text-primary">
                  Bioinformatics · AI · Data Analytics
                </p>
                <h3
                  className="break-words leading-tight"
                  style={{
                    color: settings.heading_color,
                    fontSize: `${Math.min(settings.heading_font_size, 48)}px`,
                    fontWeight: Number(settings.heading_font_weight),
                  }}
                >
                  {settings.heading}
                </h3>
                <p
                  className="mt-4 leading-relaxed"
                  style={{
                    color: settings.statement_color,
                    fontSize: `${settings.statement_font_size}px`,
                    fontWeight: Number(settings.statement_font_weight),
                  }}
                >
                  {settings.statement}
                </p>
                <span
                  className="mt-5 inline-flex rounded-lg px-5 py-3 text-sm font-semibold"
                  style={{
                    backgroundColor: settings.button_color,
                    color: settings.button_text_color,
                  }}
                >
                  {settings.button_label}
                </span>
              </div>

              {displayedImage ? (
                <img
                  src={displayedImage}
                  alt="Welcome image preview"
                  className="aspect-square w-full rounded-xl object-cover"
                />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-[#0B1F4D] text-3xl font-bold text-white">
                  BioCode Innovators
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
