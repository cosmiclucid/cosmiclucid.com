import {createRemoteJWKSet, jwtVerify} from 'jose';

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
export async function googleIdentity(credential, key = keys) {
  const audience = process.env.LUCID_GOOGLE_CLIENT_ID;
  if (!audience || typeof credential !== 'string' || credential.length > 8192) return;
  const {payload} = await jwtVerify(credential, key, {
    algorithms:['RS256'], issuer:['accounts.google.com','https://accounts.google.com'],
    audience, requiredClaims:['exp','iat','sub'], maxTokenAge:'5m'
  });
  if (payload.email_verified !== true || typeof payload.email !== 'string' ||
      typeof payload.sub !== 'string' || !payload.sub || (payload.azp && payload.azp !== audience)) return;
  return {subject:payload.sub,email:payload.email.trim().toLowerCase()};
}
