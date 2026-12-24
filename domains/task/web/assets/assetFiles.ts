export const assetLimit = 10 * 1024 * 1024

export function readDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('无法读取 ' + file.name))
    reader.readAsDataURL(file)
  })
}
