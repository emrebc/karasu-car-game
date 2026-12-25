import * as T from 'three'
import { asset } from './asset'

const loader = new T.TextureLoader()
async function load(name: string, data = false) {
  const tex = await loader.loadAsync(asset('materials/' + name + '.jpg'))
  tex.name = name
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  if (!data) tex.colorSpace = T.SRGBColorSpace
  return tex
}
export const [bark, leaf, mask, asphalt, normal, grass, pavers] = await Promise.all([
  load('bark_platanus_Diffuse'),
  load('jacaranda_tree_leaves_diff'),
  load('jacaranda_tree_leaves_alpha', true),
  load('worn_asphalt_Diffuse'),
  load('worn_asphalt_nor_gl', true),
  load('grass_ground_Diffuse'),
  load('concrete_pavers_02_Diffuse'),
])
