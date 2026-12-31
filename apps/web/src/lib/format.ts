export const megabytes = (bytes: number) => `${Math.round(bytes / 1e6)} MB`

export function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60]
  const end = `${hours > 0 ? String(minutes).padStart(2, "0") : minutes}:${String(rest).padStart(2, "0")}`
  return hours > 0 ? `${hours}:${end}` : end
}
