export const studioTracks = [
  { id: 'film', radius: .72, tilt: -.52, node: .32, phase: 3.4, speed: .075 },
  { id: 'photography', radius: 1, tilt: .68, node: -.4, phase: .42, speed: .041 },
  { id: 'audio', radius: .87, tilt: -.85, node: -1.08, phase: .42, speed: .056 },
] as const;

export function projectTrack(track: typeof studioTracks[number], angle: number, camera: {yaw:number; pitch:number; distance:number}) {
  const x = track.radius * Math.cos(angle), z = track.radius * Math.sin(angle);
  const y = z * Math.sin(track.tilt), flat = z * Math.cos(track.tilt);
  const bearing = track.node + camera.yaw;
  const side = x * Math.cos(bearing) - flat * Math.sin(bearing);
  const far = x * Math.sin(bearing) + flat * Math.cos(bearing);
  const depth = y * Math.sin(camera.pitch) - far * Math.cos(camera.pitch);
  const scale = 1 / (camera.distance - .16 * depth);
  return {x: 50 + 36 * side * scale, y: 50 - 42 * (y * Math.cos(camera.pitch) + far * Math.sin(camera.pitch)) * scale, depth, scale};
}

// Retain the orbit configuration while visiting one of its galleries.
export const studioView = { yaw: -.12, pitch: .44, distance: 1, time: 0 };
