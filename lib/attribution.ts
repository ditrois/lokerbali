const sources = [
  "instagram",
  "facebook",
  "linkedin",
  "twitter",
  "threads",
  "bluesky",
  "pinterest",
  "telegram",
  "discord",
  "google",
  "bing",
  "newsletter",
  "direct",
  "other",
];
const mediums = [
  "social",
  "email",
  "search",
  "organic",
  "referral",
  "paid",
  "other",
];
const campaigns = ["job", "launch", "employer", "other"];
export function attribution(input: {
  source?: string;
  medium?: string;
  campaign?: string;
}) {
  const allowed = (value: string | undefined, list: string[]) =>
    !value
      ? ""
      : list.includes(value.toLowerCase())
        ? value.toLowerCase()
        : "other";
  return {
    source: allowed(input.source, sources),
    medium: allowed(input.medium, mediums),
    campaign: allowed(input.campaign, campaigns),
  };
}
export function attributionFromCookie(cookie: string) {
  try {
    const raw = cookie
      .split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("lb_attribution="))
      ?.slice(15);
    const parsed: unknown = JSON.parse(decodeURIComponent(raw ?? "{}"));
    if (!parsed || typeof parsed !== "object") return attribution({});
    const value = parsed as Record<string, unknown>;
    return attribution({
      source: typeof value.source === "string" ? value.source : "",
      medium: typeof value.medium === "string" ? value.medium : "",
      campaign: typeof value.campaign === "string" ? value.campaign : "",
    });
  } catch {
    return attribution({});
  }
}
