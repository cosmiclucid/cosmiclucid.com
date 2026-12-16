// Retain only compressed blobs. GLTF parsers can transfer and detach their input.
const downloads = new Map();
export function modelBlob(file) {
  if (!downloads.has(file)) {
    const request = fetch('/louis/' + file).then(async response => {
      if (!response.ok) throw Error('Missing model');
      const blob = await response.blob();
      const magic = new Uint8Array(await blob.slice(0,2).arrayBuffer());
      if (magic[0] !== 31 || magic[1] !== 139) throw Error('Invalid compressed model');
      return blob;
    });
    downloads.set(file,request);
    void request.catch(()=>downloads.delete(file));
  }
  return downloads.get(file);
}
export function warmIsland() {
  if (typeof DecompressionStream === 'function') void modelBlob('island-v1.bin').catch(()=>{});
}
