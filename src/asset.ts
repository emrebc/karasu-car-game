declare global {
  interface Window {
    karasuFiles?: Record<string, string>
  }
}
export const asset = (path: string) => window.karasuFiles?.[path] ?? import.meta.env.BASE_URL + path
