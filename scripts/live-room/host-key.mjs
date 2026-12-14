import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const account = createHash('sha256').update(homedir()).digest('hex').slice(0,12);
const directory = join(tmpdir(), 'lucid-call-' + account);
const path = join(directory, 'host-key');
export function hostKey() {
  if (process.env.LUCID_CALL_HOST_KEY) return process.env.LUCID_CALL_HOST_KEY;
  try { return readFileSync(path, 'utf8').trim(); } catch { return ''; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!hostKey()) {
    mkdirSync(directory, {mode:0o700,recursive:true});
    writeFileSync(path, randomBytes(32).toString('base64url'), {mode:0o600,flag:'wx'});
  }
  console.log(hostKey());
}
