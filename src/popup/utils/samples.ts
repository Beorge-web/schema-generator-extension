export function createSample(name: string, text = '') {
  return { id: crypto.randomUUID(), name, text, included: true };
}
