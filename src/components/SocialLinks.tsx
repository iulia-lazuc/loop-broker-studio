import { Instagram, Facebook, Linkedin, Globe, Music2 } from "lucide-react";

type Props = {
  instagram_url?: string | null;
  facebook_url?: string | null;
  tiktok_url?: string | null;
  linkedin_url?: string | null;
  website_url?: string | null;
};

export function SocialLinks(p: Props) {
  const items = [
    { url: p.instagram_url, Icon: Instagram, label: "Instagram" },
    { url: p.facebook_url, Icon: Facebook, label: "Facebook" },
    { url: p.tiktok_url, Icon: Music2, label: "TikTok" },
    { url: p.linkedin_url, Icon: Linkedin, label: "LinkedIn" },
    { url: p.website_url, Icon: Globe, label: "Website" },
  ].filter((i) => i.url && i.url.trim());

  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {items.map(({ url, Icon, label }) => (
        <a
          key={label}
          href={url!}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          className="h-10 w-10 rounded-full border border-hairline flex items-center justify-center hover:bg-secondary transition-colors"
        >
          <Icon className="h-4 w-4" />
        </a>
      ))}
    </div>
  );
}
