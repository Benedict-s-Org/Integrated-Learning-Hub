import { importPKCS8, SignJWT } from "npm:jose@5.9.6";
import type { TicketClaims } from "./access.ts";

const keyCache = new Map<string, CryptoKey>();

/** Accept PEM with real newlines or a one-line secret that uses `\n`. */
export function normalizePrivateKey(raw: string): string {
  let pem = raw.trim();
  if (
    (pem.startsWith('"') && pem.endsWith('"')) ||
    (pem.startsWith("'") && pem.endsWith("'"))
  ) {
    pem = pem.slice(1, -1);
  }
  return pem.replace(/\\n/g, "\n");
}

export async function signTicket(
  claims: TicketClaims,
  privateKeyPem: string,
  kid: string,
): Promise<string> {
  const pem = normalizePrivateKey(privateKeyPem);
  let key = keyCache.get(pem);
  if (!key) {
    key = await importPKCS8(pem, "EdDSA");
    keyCache.set(pem, key);
  }

  return await new SignJWT({
    name: claims.name,
    role: claims.role,
    world: claims.world,
  })
    .setProtectedHeader({ alg: "EdDSA", kid, typ: "JWT" })
    .setIssuer(claims.iss)
    .setAudience(claims.aud)
    .setSubject(claims.sub)
    .setIssuedAt(claims.iat)
    .setNotBefore(claims.nbf)
    .setExpirationTime(claims.exp)
    .setJti(claims.jti)
    .sign(key);
}
