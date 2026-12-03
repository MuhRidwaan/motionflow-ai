const fileSizeFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
})

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "—"
  }

  if (bytes < 1024) {
    return `${Math.round(bytes)} B`
  }

  const units = ["KB", "MB", "GB", "TB"]
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length
  )
  const value = bytes / 1024 ** exponent

  return `${fileSizeFormatter.format(value)} ${units[exponent - 1]}`
}

export function formatMediaDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return "—"
  }

  const totalSeconds = Math.round(seconds)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const remainder = totalSeconds % 60

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${remainder
      .toString()
      .padStart(2, "0")}`
  }

  return `${minutes}:${remainder.toString().padStart(2, "0")}`
}

export function formatDimensions(
  width: number | null,
  height: number | null
): string {
  if (!width || !height) {
    return "—"
  }

  return `${width} × ${height}`
}

export function getFileExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".")

  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return ""
  }

  return fileName.slice(lastDot + 1).toLowerCase()
}

export function stripFileExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".")

  if (lastDot <= 0) {
    return fileName
  }

  return fileName.slice(0, lastDot)
}
