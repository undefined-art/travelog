/** Save or share a file: native share sheet inside Capacitor, save dialog inside Tauri, Web Share where files are supported, plain download otherwise. */
export async function saveFile(blob: Blob, name: string) {
  const cap = (window as any).Capacitor
  if (cap?.isNativePlatform?.()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const data = await new Promise<string>((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(String(fr.result).split(',')[1])
      fr.onerror = () => rej(fr.error)
      fr.readAsDataURL(blob)
    })
    const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache })
    return void (await Share.share({ url: uri }))
  }
  if ((window as any).__TAURI_INTERNALS__) { // desktop shell: webviews ignore <a download>, so use the native save dialog
    const [{ save }, { writeFile }] = await Promise.all([import('@tauri-apps/plugin-dialog'), import('@tauri-apps/plugin-fs')])
    const path = await save({ defaultPath: name })
    if (path) await writeFile(path, new Uint8Array(await blob.arrayBuffer()))
    return
  }
  const file = new File([blob], name, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) {
    try { return void (await navigator.share({ files: [file] })) } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000) // revoking at once can cancel the download
}
