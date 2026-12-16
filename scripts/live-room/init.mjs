import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const dir=process.env.LUCID_CALL_DATA_DIR;
if (!dir) throw Error('Missing private data directory');
if (!existsSync(join(dir,'admin.json'))) execFileSync(process.execPath,['admin.mjs']);
