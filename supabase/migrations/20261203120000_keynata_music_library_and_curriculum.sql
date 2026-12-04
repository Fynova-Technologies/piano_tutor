-- Keynata Dedicated Music Library Catalog DB, Lesson Scoring & Practice Goals
-- Designed to run identically on a standalone external Library Supabase DB
-- (configured via LIBRARY_SUPABASE_URL) or directly in the main Supabase project.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Music Library Collections / Books / Bundles
CREATE TABLE IF NOT EXISTS public.library_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'classical',
  access_tier text NOT NULL DEFAULT 'free' CHECK (access_tier IN ('free', 'paid')),
  level_min int NOT NULL DEFAULT 1,
  level_max int NOT NULL DEFAULT 18,
  cover_image text NOT NULL DEFAULT '/songs/s1.jpg',
  is_featured boolean NOT NULL DEFAULT false,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Music Library Songs (Third-Party / Admin Controlled Catalog + Public Domain MusicXML)
CREATE TABLE IF NOT EXISTS public.library_songs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  composer text NOT NULL DEFAULT 'Traditional',
  arranger text NOT NULL DEFAULT '',
  genre text NOT NULL DEFAULT 'classical',
  difficulty_level int NOT NULL DEFAULT 1 CHECK (difficulty_level BETWEEN 1 AND 18),
  difficulty_tier text NOT NULL DEFAULT 'beginner' CHECK (difficulty_tier IN ('beginner', 'intermediate', 'advanced', 'professional')),
  access_tier text NOT NULL DEFAULT 'free' CHECK (access_tier IN ('free', 'paid')),
  license_type text NOT NULL DEFAULT 'public_domain' CHECK (license_type IN ('public_domain', 'original', 'licensed')),
  public_domain_source text NOT NULL DEFAULT 'Public Domain',
  musicxml_url text NOT NULL DEFAULT '',
  musicxml_content text,
  tempo_bpm int NOT NULL DEFAULT 100,
  time_signature text NOT NULL DEFAULT '4/4',
  key_signature text NOT NULL DEFAULT 'C Major',
  measures_count int NOT NULL DEFAULT 16,
  duration_sec int NOT NULL DEFAULT 60,
  video_url text,
  backing_style text NOT NULL DEFAULT 'classical',
  cover_image text NOT NULL DEFAULT '/songs/s1.jpg',
  collection_slugs text[] NOT NULL DEFAULT '{}',
  tags text[] NOT NULL DEFAULT '{}',
  external_source_id text,
  rating numeric(2,1) NOT NULL DEFAULT 4.5,
  is_new boolean NOT NULL DEFAULT false,
  is_featured boolean NOT NULL DEFAULT false,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS library_songs_genre_idx ON public.library_songs (genre);
CREATE INDEX IF NOT EXISTS library_songs_access_tier_idx ON public.library_songs (access_tier);
CREATE INDEX IF NOT EXISTS library_songs_difficulty_idx ON public.library_songs (difficulty_level);
CREATE INDEX IF NOT EXISTS library_songs_published_idx ON public.library_songs (published);

-- 3. Third-Party Sync Sources Registry
CREATE TABLE IF NOT EXISTS public.library_sync_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  source_type text NOT NULL DEFAULT 'public_domain_feed' CHECK (source_type IN ('public_domain_feed', 'external_supabase', 'custom_cms', 'builtin_seed')),
  feed_url text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  songs_synced int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Per-User, Per-Lesson Scores & Trophies (Fixes global localStorage score bug)
CREATE TABLE IF NOT EXISTS public.lesson_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lesson_uid text NOT NULL,
  fkid text NOT NULL DEFAULT '1',
  lesson_id text NOT NULL DEFAULT '1',
  category text NOT NULL DEFAULT 'method_lesson',
  high_score int NOT NULL DEFAULT 0,
  last_score int NOT NULL DEFAULT 0,
  play_count int NOT NULL DEFAULT 0,
  trophy text NOT NULL DEFAULT 'none' CHECK (trophy IN ('none', 'bronze', 'silver', 'gold')),
  completed boolean NOT NULL DEFAULT false,
  best_tempo_bpm int NOT NULL DEFAULT 100,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, lesson_uid)
);

CREATE INDEX IF NOT EXISTS lesson_scores_user_cat_idx ON public.lesson_scores (user_id, category);

-- 5. Daily Practice Goals, Streaks & Challenge Tickets
CREATE TABLE IF NOT EXISTS public.daily_practice_goals (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_goal_minutes int NOT NULL DEFAULT 15,
  current_streak_days int NOT NULL DEFAULT 0,
  best_streak_days int NOT NULL DEFAULT 0,
  last_practice_date date,
  challenge_tickets int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS Policies
ALTER TABLE public.library_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_sync_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_practice_goals ENABLE ROW LEVEL SECURITY;

-- Public read access for published catalog items
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'library_collections' AND policyname = 'library_collections_public_read') THEN
    CREATE POLICY library_collections_public_read ON public.library_collections FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'library_songs' AND policyname = 'library_songs_public_read') THEN
    CREATE POLICY library_songs_public_read ON public.library_songs FOR SELECT USING (published = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'library_sync_sources' AND policyname = 'library_sync_sources_public_read') THEN
    CREATE POLICY library_sync_sources_public_read ON public.library_sync_sources FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lesson_scores' AND policyname = 'lesson_scores_owner_all') THEN
    CREATE POLICY lesson_scores_owner_all ON public.lesson_scores FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'daily_practice_goals' AND policyname = 'daily_practice_goals_owner_all') THEN
    CREATE POLICY daily_practice_goals_owner_all ON public.daily_practice_goals FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
