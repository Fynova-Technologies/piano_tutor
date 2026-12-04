import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

type Feature = {
  eyebrow: string;
  title: ReactNode;
  description: string;
  cta: { label: string; href: string };
  image: { src: string; alt: string };
  imageSide: "left" | "right";
  bullets?: string[];
};

const FEATURES: Feature[] = [
  {
    eyebrow: "Practice Mode",
    title: (
      <>
        A new feature that makes learning{" "}
        <span className="italic text-[#C49A3C]">songs easier</span> than ever
        before!
      </>
    ),
    description:
      "Practice Mode waits for you to play, allowing you to work through the notes and rhythms at your own pace. No metronome pressure — just you and the music, building confidence one note at a time.",
    cta: { label: "Method Section", href: "/method" },
    image: {
      src: "/practiceimage.png",
      alt: "A pianist practicing sheet music at a grand piano",
    },
    imageSide: "right",
  },
  {
    eyebrow: "Sight Reading",
    title: (
      <>
        The Standard Assessment of{" "}
        <span className="italic text-[#C49A3C]">Sight Reading</span>
      </>
    ),
    description:
      "The SASR (Standard Assessment of Sight Reading) is a piano sight reading test that also teaches you to sight read better. Each time you take the SASR test you'll get a sight reading score and a chart showing your sight reading progress. Find out what your sight reading score is today!",
    cta: { label: "More About The SASR", href: "/sasr" },
    image: {
      src: "/SASR.png",
      alt: "SASR sight-reading progress chart and score overview",
    },
    imageSide: "left",
  },
  {
    eyebrow: "Learning Tools",
    title: (
      <>
        Learn proper piano technique with{" "}
        <span className="italic text-[#C49A3C]">powerful learning tools!</span>
      </>
    ),
    description: "",
    cta: { label: "Piano Learning Techniques", href: "/techniques" },
    image: {
      src: "/Techniques.png",
      alt: "Keynata technique units and progressive rhythm exercises",
    },
    imageSide: "right",
    bullets: [
      "Over **thousands of songs** and progressive exercises",
      "**Step-by-step lesson videos** to watch and learn from",
      "**SASR sight reading** to build musical fluency",
      "**Instant feedback** on your performance",
      "**Automatic page turning** as you play",
      "**Practice modes**, tempo control, and hand separation",
    ],
  },
];

function Bullet({ text }: { text: string }) {
  const parts = text.split("**");
  return (
    <li className="flex items-center gap-3 py-2.5 border-b border-white/[0.08] text-sm text-[#CFC8BC]">
      <Image
        src="/featurestar.svg"
        alt=""
        width={12}
        height={12}
        className="shrink-0"
      />
      <span>
        {parts.map((part, i) =>
          i % 2 === 1 ? (
            <strong key={i} className="font-semibold text-[#F2ECE0]">
              {part}
            </strong>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    </li>
  );
}

function FeatureBlock({ feature }: { feature: Feature }) {
  const imageFirst = feature.imageSide === "left";

  const Copy = (
    <div className={imageFirst ? "md:pl-4" : "md:pr-4"}>
      <span className="inline-block border bg-[#C49A3C]/10 border-[#C49A3C]/30 text-[#C49A3C] text-[10px] font-semibold tracking-[0.2em] uppercase px-4 py-1.5 rounded-full">
        {feature.eyebrow}
      </span>
      <h2 className="font-playfair mt-5 text-3xl md:text-[44px] font-bold leading-[1.12] text-[#F2ECE0]">
        {feature.title}
      </h2>
      {feature.description && (
        <p className="mt-4 max-w-md text-sm leading-relaxed text-[#9A948B]">
          {feature.description}
        </p>
      )}
      {feature.bullets && (
        <ul className="mt-5 max-w-md p-0 list-none">
          {feature.bullets.map((b) => (
            <Bullet key={b} text={b} />
          ))}
        </ul>
      )}
      <Link
        href={feature.cta.href}
        className="mt-7 inline-block no-underline rounded-full border border-[#C49A3C]/40 px-6 py-2.5 text-xs font-semibold tracking-[0.12em] uppercase text-[#C49A3C] transition-colors hover:bg-[#C49A3C] hover:text-[#151517]"
      >
        {feature.cta.label}
      </Link>
    </div>
  );

  const Media = (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#111113] border border-white/[0.12] shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
      <Image
        src={feature.image.src}
        alt={feature.image.alt}
        fill
        className="object-cover"
        sizes="(min-width: 768px) 45vw, 100vw"
      />
    </div>
  );

  return (
    <div className="grid grid-cols-1 items-center gap-10 md:grid-cols-2 md:gap-16">
      {imageFirst ? (
        <>
          {Media}
          {Copy}
        </>
      ) : (
        <>
          {Copy}
          {Media}
        </>
      )}
    </div>
  );
}

export default function FeaturesShowcase() {
  return (
    <div className="bg-[#0A0A0B] py-20 md:py-28 text-left">
      <div className="mx-auto flex max-w-6xl flex-col gap-24 px-6 md:gap-32">
        {FEATURES.map((feature) => (
          <FeatureBlock key={feature.eyebrow} feature={feature} />
        ))}
      </div>
    </div>
  );
}
