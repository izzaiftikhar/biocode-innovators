CREATE TABLE IF NOT EXISTS public.welcome_screen_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),

  heading TEXT NOT NULL DEFAULT 'Welcome to BioCode Innovators'
    CHECK (char_length(heading) BETWEEN 1 AND 150),

  statement TEXT NOT NULL DEFAULT 'Explore research, innovation, computational biology, and opportunities to learn and grow.'
    CHECK (char_length(statement) BETWEEN 1 AND 1000),

  button_label TEXT NOT NULL DEFAULT 'Continue to Website'
    CHECK (char_length(button_label) BETWEEN 1 AND 60),

  image_url TEXT,
  storage_path TEXT,

  background_color TEXT NOT NULL DEFAULT '#F7F9FC'
    CHECK (background_color ~ '^#[0-9A-Fa-f]{6}$'),

  heading_color TEXT NOT NULL DEFAULT '#0B1F4D'
    CHECK (heading_color ~ '^#[0-9A-Fa-f]{6}$'),

  statement_color TEXT NOT NULL DEFAULT '#546378'
    CHECK (statement_color ~ '^#[0-9A-Fa-f]{6}$'),

  button_color TEXT NOT NULL DEFAULT '#0E7490'
    CHECK (button_color ~ '^#[0-9A-Fa-f]{6}$'),

  button_text_color TEXT NOT NULL DEFAULT '#FFFFFF'
    CHECK (button_text_color ~ '^#[0-9A-Fa-f]{6}$'),

  heading_font_size SMALLINT NOT NULL DEFAULT 42
    CHECK (heading_font_size BETWEEN 28 AND 72),

  statement_font_size SMALLINT NOT NULL DEFAULT 18
    CHECK (statement_font_size BETWEEN 14 AND 28),

  heading_font_weight TEXT NOT NULL DEFAULT '700'
    CHECK (heading_font_weight IN ('500', '600', '700')),

  statement_font_weight TEXT NOT NULL DEFAULT '400'
    CHECK (statement_font_weight IN ('400', '500', '600')),

  text_alignment TEXT NOT NULL DEFAULT 'left'
    CHECK (text_alignment IN ('left', 'center')),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.welcome_screen_settings ENABLE ROW LEVEL SECURITY;

-- Welcome-screen settings are accessed through the server-side
-- service-role client. No direct browser access policies are created.
