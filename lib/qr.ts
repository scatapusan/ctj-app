import QRCode from "qrcode"

/**
 * A QR code as one drawing path, one unit per square, and how many squares it is
 * across. The same path goes on the page, on paper and into a saved picture.
 */
export function qrPath(text: string): { path: string; size: number } {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" })
  const { size } = modules
  let path = ""
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (!modules.get(row, column)) continue
      // Neighbours are drawn as one bar: separate squares print with hairlines between them.
      let run = 1
      while (column + run < size && modules.get(row, column + run)) run++
      path += `M${column} ${row}h${run}v1h${-run}z`
      column += run
    }
  }
  return { path, size }
}
