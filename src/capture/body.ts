export function decodeBody(body: string, base64Encoded: boolean) {
  const text = base64Encoded ? new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(body), char => char.charCodeAt(0))) : body;
  return text.trim().replace(/^\)\]\}',?\s*/, '');
}

export function isJsonResponse(mimeType: string, headers: Record<string, string> = {}) {
  const contentType = Object.entries(headers).find(([key]) => key.toLowerCase() === 'content-type')?.[1] ?? '';
  return /(?:\bjson\b|\+json\b)/i.test(`${mimeType} ${contentType}`);
}
