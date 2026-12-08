/**
 * Browser equivalent of the native app's OS file-save dialog: triggers
 * the browser's own save-as/download UI for in-memory content, no
 * server round trip for the file itself.
 */
export function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
