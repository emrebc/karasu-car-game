import './style.css'
export function stage(step: number, text: string) {
  document.getElementById('status')!.textContent = text
  document.getElementById('loadIndex')!.textContent = '0' + step + ' / 06'
  ;(document.getElementById('loadBar') as HTMLProgressElement).value = step
}
stage(1, 'Araçlar ve kaplamalar yükleniyor…')
import('./main')
  .then((m) => m.init(stage))
  .catch((error) => {
    document.getElementById('status')!.textContent =
      'Oyun yüklenemedi. Bağlantını ve WebGL desteğini kontrol et.'
    document.getElementById('retry')!.hidden = false
    console.error(error)
  })
