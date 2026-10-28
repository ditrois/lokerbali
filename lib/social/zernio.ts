import { z } from "zod";
import { DomainError, webUrl } from "../security";

export const imagePlatforms = [
  "instagram",
  "facebook",
  "linkedin",
  "twitter",
  "threads",
  "bluesky",
  "pinterest",
  "telegram",
  "discord",
] as const;
const id = z.union([
  z.string(),
  z.object({ _id: z.string() }).transform((v) => v._id),
]);
const platformResult = z.object({
  accountId: id,
  status: z.string().optional(),
  platformPostUrl: z.string().nullish(),
  errorMessage: z.string().nullish(),
});
const postSchema = z.object({
  _id: z.string().optional(),
  id: z.string().optional(),
  status: z.string().optional(),
  content: z.string().optional(),
  platforms: z.array(platformResult).default([]),
});
export type SocialPost = {
  id: string;
  status: string;
  content?: string;
  results: { accountId: string; status: string; url: string | null }[];
};
export interface SocialProvider {
  create(input: {
    accountId: string;
    platform: string;
    content: string;
    imageUrl: string;
    altText: string;
    idempotencyKey: string;
  }): Promise<SocialPost>;
  get(postId: string): Promise<SocialPost>;
  retry(postId: string, idempotencyKey: string): Promise<SocialPost>;
  accounts(): Promise<{ id: string; platform: string; name: string }[]>;
}
export class SocialProviderError extends Error {
  constructor(
    public code: string,
    public retryAfterSeconds = 60,
  ) {
    super(code);
  }
}

export function parseSocialPost(body: unknown): SocialPost {
  const envelope = z.object({ post: postSchema }).safeParse(body);
  const post = envelope.success ? envelope.data.post : postSchema.parse(body);
  const postId = post._id ?? post.id;
  if (!postId) throw new SocialProviderError("INVALID_PROVIDER_RESPONSE");
  return {
    id: postId,
    status: post.status ?? "pending",
    content: post.content,
    results: post.platforms.map((p) => ({
      accountId: p.accountId,
      status: p.status ?? "pending",
      url:
        p.platformPostUrl && webUrl.safeParse(p.platformPostUrl).success
          ? p.platformPostUrl
          : null,
    })),
  };
}

export function zernioProvider(
  options: { apiKey?: string; fetcher?: typeof fetch } = {},
): SocialProvider {
  const apiKey = options.apiKey ?? process.env.ZERNIO_API_KEY;
  if (!apiKey)
    throw new DomainError("Zernio belum dikonfigurasi.", "CONFIGURATION");
  const fetcher = options.fetcher ?? fetch;
  async function request(
    path: string,
    method = "GET",
    body?: unknown,
    key?: string,
  ) {
    let response: Response;
    try {
      response = await fetcher(`https://zernio.com/api/v1${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          ...(key ? { "Idempotency-Key": key } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      });
    } catch {
      throw new SocialProviderError("PROVIDER_UNREACHABLE");
    }
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      // Recover the documented content-dedup response without creating another post.
      const duplicate = z
        .object({ details: z.object({ existingPostId: z.string() }) })
        .safeParse(payload);
      if (response.status === 409 && duplicate.success)
        return request(
          `/posts/${encodeURIComponent(duplicate.data.details.existingPostId)}`,
        );
      throw new SocialProviderError(
        `PROVIDER_HTTP_${response.status}`,
        Math.min(
          3600,
          Math.max(5, Number(response.headers.get("retry-after")) || 60),
        ),
      );
    }
    return payload;
  }
  return {
    async create(input) {
      if (!(imagePlatforms as readonly string[]).includes(input.platform))
        throw new SocialProviderError("UNSUPPORTED_IMAGE_PLATFORM");
      const limits: Record<string, number> = {
        twitter: 280,
        bluesky: 280,
        threads: 500,
      };
      const limit = limits[input.platform] ?? 2000;
      const link = input.content.match(/https:\/\/\S+/)?.[0] ?? "";
      const content =
        input.content.length <= limit
          ? input.content
          : `${input.content.slice(0, Math.max(0, limit - link.length - 4))}…\n${link}`;
      return parseSocialPost(
        await request(
          "/posts",
          "POST",
          {
            content,
            platforms: [
              { platform: input.platform, accountId: input.accountId },
            ],
            mediaItems: [
              { type: "image", url: input.imageUrl, altText: input.altText },
            ],
            publishNow: true,
          },
          input.idempotencyKey,
        ),
      );
    },
    async get(postId) {
      return parseSocialPost(
        await request(`/posts/${encodeURIComponent(postId)}`),
      );
    },
    async retry(postId, key) {
      return parseSocialPost(
        await request(
          `/posts/${encodeURIComponent(postId)}/retry`,
          "POST",
          {},
          key,
        ),
      );
    },
    async accounts() {
      const body = await request("/accounts");
      return z
        .object({
          accounts: z.array(
            z.object({
              _id: z.string(),
              platform: z.string(),
              displayName: z.string().optional(),
              username: z.string().optional(),
            }),
          ),
        })
        .parse(body)
        .accounts.map((account) => ({
          id: account._id,
          platform: account.platform,
          name: account.displayName ?? account.username ?? account.platform,
        }));
    },
  };
}
