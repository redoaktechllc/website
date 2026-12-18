// Test stand-in for Astro's `astro:env/server`. Tests set values with setSecrets().
const secrets = new Map<string, string>();

export function getSecret(name: string): string | undefined {
  return secrets.get(name);
}

export function setSecrets(values: Record<string, string | undefined>) {
  secrets.clear();
  for (const [k, v] of Object.entries(values)) if (v !== undefined) secrets.set(k, v);
}
