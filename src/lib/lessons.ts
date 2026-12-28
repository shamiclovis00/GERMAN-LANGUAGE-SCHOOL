import { supabase } from "@/integrations/supabase/client";
import { isMissingTable } from "@/lib/classes";

export interface PublicLesson {
  id: string;
  title: string;
  topic: string;
  level: string;
  youtube_id: string;
  assessment_id: string | null;
}

/** Levels a lesson can have (stored with a hyphen, shown with an en dash). */
export const LESSON_LEVELS = ["A1", "A2", "B1", "B2", "A1-A2", "A2-B1", "B1-B2"] as const;
export const FILTER_LEVELS = ["A1", "A2", "B1", "B2"] as const;

export const levelLabel = (level: string) => level.replace("-", "–");

/** Does a lesson's level (e.g. "A1-A2") cover the filter level (e.g. "A2")? */
export function levelMatches(level: string, filter: string): boolean {
  const order = ["A1", "A2", "B1", "B2"];
  const [from, to = from] = level.split("-");
  const a = order.indexOf(from);
  const b = order.indexOf(to);
  const f = order.indexOf(filter);
  return a >= 0 && b >= 0 && f >= a && f <= b;
}

const ID = /^[A-Za-z0-9_-]{11}$/;

/** A YouTube video id from a pasted link or id; null if it isn't one. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (ID.test(s)) return s;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = url.searchParams.get("v");
    const m = url.pathname.match(/^\/(embed|shorts|live|v)\/([^/?#]+)/);
    if (!id && m) id = m[2];
  }
  return id && ID.test(id) ? id : null;
}

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const youtubeEmbed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&autoplay=1`;

/**
 * Shown only until the lessons database update has been run: the three
 * lessons whose videos are known to be correct.
 */
export const FALLBACK_LESSONS: PublicLesson[] = [
  { id: "fallback-1", title: "German Alphabet – Full Guide", topic: "Alphabet & Pronunciation", level: "A1", youtube_id: "VimJdZlhjyM", assessment_id: "lesson:German Alphabet – Full Guide" },
  { id: "fallback-2", title: "Pronunciation Practice", topic: "Alphabet & Pronunciation", level: "A1", youtube_id: "xYuPIQMvEsg", assessment_id: "lesson:Pronunciation Practice" },
  { id: "fallback-3", title: "Numbers 1–100 in German", topic: "Numbers & Counting", level: "A1", youtube_id: "HDaH9GWowcE", assessment_id: "lesson:Numbers 1–100 in German" },
];

/** Published lessons in the admin's order. Falls back to the known-good list if the feature isn't set up. */
export async function fetchPublishedLessons(): Promise<PublicLesson[]> {
  const { data, error } = await supabase
    .from("lessons")
    .select("id, title, topic, level, youtube_id, assessment_id")
    .eq("status", "published")
    .order("sort_order")
    .order("created_at");
  if (isMissingTable(error)) return FALLBACK_LESSONS;
  if (error) throw new Error(error.message);
  return ((data ?? []) as PublicLesson[]).filter((l) => !!l.youtube_id);
}
