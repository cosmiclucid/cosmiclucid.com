// The compressed Blob is shared with the page. Return ownership of the
// uncompressed GLB to the loader without copying its 24 MB back across.
self.onmessage = async ({ data }) => {
  try {
    const stream = data.stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes = await new Response(stream).arrayBuffer();
    self.postMessage(bytes, [bytes]);
  } catch {
    self.postMessage(null);
  }
};
