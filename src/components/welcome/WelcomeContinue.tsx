"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type WelcomeContinueProps = {
  label: string;
  backgroundColor: string;
  textColor: string;
};

export default function WelcomeContinue({
  label,
  backgroundColor,
  textColor,
}: WelcomeContinueProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleContinue() {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/welcome/continue", {
        method: "POST",
        credentials: "same-origin",
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Could not continue. Please try again."
        );
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
      setLoading(false);
    }
  }

  return (
    <div className="mt-8">
      <button
        type="button"
        onClick={handleContinue}
        disabled={loading}
        style={{ backgroundColor, color: textColor }}
        className="inline-flex min-h-12 items-center justify-center gap-3 rounded-xl px-7 py-3 font-semibold shadow-lg transition duration-200 hover:-translate-y-0.5 hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
      >
        {loading ? "Opening website..." : label}
        {!loading && <span aria-hidden="true">→</span>}
      </button>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
