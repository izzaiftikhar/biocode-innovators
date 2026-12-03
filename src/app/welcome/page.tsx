import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import WelcomeContinue from "@/components/welcome/WelcomeContinue";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Welcome | BioCode Innovators",
  description: "Welcome to BioCode Innovators.",
  robots: {
    index: false,
    follow: false,
  },
};

const defaults = {
  heading: "Welcome to BioCode Innovators",
  statement:
    "Explore research, innovation, computational biology, and opportunities to learn and grow.",
  button_label: "Continue to Website",
  image_url: null as string | null,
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

export default async function WelcomePage() {
  let settings = { ...defaults };

  try {
    const db = createServerSupabase();

    const { data } = await db
      .from("welcome_screen_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (data) {
      settings = {
        ...defaults,
        ...data,
      };
    }
  } catch (error) {
    console.error("Welcome screen settings could not be loaded:", error);
  }

  const headingStyle: CSSProperties = {
    color: settings.heading_color,
    fontSize: `${settings.heading_font_size}px`,
    fontWeight: settings.heading_font_weight as CSSProperties["fontWeight"],
  };

  const statementStyle: CSSProperties = {
    color: settings.statement_color,
    fontSize: `${settings.statement_font_size}px`,
    fontWeight:
      settings.statement_font_weight as CSSProperties["fontWeight"],
    whiteSpace: "pre-line",
  };

  const alignment =
    settings.text_alignment === "center" ? "center" : "left";

  return (
    <section
      className="flex min-h-screen items-center px-5 py-12 sm:px-10 lg:px-16"
      style={{ backgroundColor: settings.background_color }}
    >
      <div className="mx-auto grid w-full max-w-7xl items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div
          className="order-2 lg:order-1"
          style={{ textAlign: alignment }}
        >
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.24em] text-primary sm:text-sm">
            Bioinformatics · AI · Data Analytics
          </p>

          <h1
            className="font-heading leading-tight tracking-tight"
            style={headingStyle}
          >
            {settings.heading}
          </h1>

          <p className="mt-6 max-w-xl leading-relaxed" style={statementStyle}>
            {settings.statement}
          </p>

          <div
            className={alignment === "center" ? "flex justify-center" : ""}
          >
            <WelcomeContinue
              label={settings.button_label}
              backgroundColor={settings.button_color}
              textColor={settings.button_text_color}
            />
          </div>

          <p className="mt-8 text-xs font-medium tracking-wide text-muted">
            CODE YOUR FUTURE. DECODE BIOLOGY.
          </p>
        </div>

        <div className="order-1 lg:order-2">
          <div className="relative mx-auto flex aspect-square w-full max-w-[560px] items-center justify-center overflow-hidden rounded-[28px] border border-line bg-white shadow-2xl shadow-[#0B1F4D]/10">
            {settings.image_url ? (
              <img
                src={settings.image_url}
                alt="Welcome to BioCode Innovators"
                className="h-full w-full object-contain"
                decoding="async"
              />
            ) : (
              <div className="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden bg-[#0B1F4D] p-8 text-center text-white">
                <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#22D3EE]/20 blur-3xl" />
                <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-[#0E7490]/40 blur-3xl" />
                <div className="relative">
                  <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#22D3EE]">
                    BioCode
                  </p>
                  <p className="mt-4 font-heading text-4xl font-bold sm:text-5xl">
                    Innovators
                  </p>
                  <div className="mx-auto mt-6 h-1 w-20 rounded-full bg-[#22D3EE]" />
                  <p className="mt-6 text-sm tracking-wide text-white/75">
                    CODE YOUR FUTURE. DECODE BIOLOGY.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
