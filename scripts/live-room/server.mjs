import { createServer } from 'node:http';
import { attachCallRoom } from './signaling.mjs';

// A same-origin HTTPS reverse proxy can forward /live-room/socket here.
const server = createServer();
server.on('request',attachCallRoom(server));
server.listen(Number(process.env.LUCID_CALL_PORT || 3091),'127.0.0.1');
