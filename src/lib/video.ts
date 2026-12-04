export interface VideoItem {
  title: string;
  subtitle?: string;
  poster?: string;
  sources: { src: string; type: string }[];
}

export const VIDEOS = {
  "demo": {
    title: "Keynata Interactive Preview",
    subtitle: "Explore guided lessons, Wait Mode, and our curated song library.",
    sources: [],
  },
  "lesson-basics": {
    title: "Lesson Basics",
    subtitle: "Learn how beat tracking, hand isolation, and studio accompaniment work together.",
    sources: [],
  },
} satisfies Record<string, VideoItem>;

export type VideoId = keyof typeof VIDEOS;