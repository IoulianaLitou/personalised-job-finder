import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | undefined;

export function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic();
  }
  return client;
}

// Credential resolution happens per-request, not at client construction, so
// a missing/invalid key surfaces here (either as an AuthenticationError from
// a rejected request, or as a plain Error thrown before the request is sent).
export async function withFriendlyAuthError<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (
      err instanceof Anthropic.AuthenticationError ||
      /authentication|api.?key/i.test(message)
    ) {
      throw new Error(
        "ANTHROPIC_API_KEY is not configured (or is invalid). Set it in your environment to enable CV matching and resume tailoring.",
      );
    }
    throw err;
  }
}

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
