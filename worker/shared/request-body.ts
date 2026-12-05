export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readBoundedRequestText(
  request: Request,
  maxBytes: number,
  onTooLarge: () => never
): Promise<string> {
  if (!request.body) {
    return "";
  }

  // Cap the stream ourselves because Content-Length is untrusted
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > maxBytes) {
        await reader.cancel("Request body is too large.");
        onTooLarge();
      }

      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  return text;
}
