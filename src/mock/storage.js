// 가짜 데이터 모드용 firebase/storage 대역: 사진을 올리지 않고 data URL 을 그대로 씀.
const files = new Map()
export function getStorage() { return { type: 'storage' } }
export function ref(_s, path) { return { path: String(path) } }
export async function uploadString(r, dataUrl) { files.set(r.path, dataUrl) }
export async function getDownloadURL(r) { return files.get(r.path) || r.path }
export async function listAll() { return { items: [] } }
export async function deleteObject() {}
