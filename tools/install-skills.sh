#!/usr/bin/env bash
# Only for a fresh local checkout. The game has no runtime dependency on skills.
set -eu
cd "$(dirname "$0")/.."
install_skill() {
  local repo="$1"
  shift
  python3 ~/.codex/skills/.system/skill-installer/scripts/install-skill-from-github.py --repo "$repo" --dest "$PWD/.agents/skills" --method download "$@"
}
install_skill Leonxlnx/cook --ref 5e321f1b03a1154ea7a09576ee654ed05514bbe2 --path . --name cook
install_skill CloudAI-X/threejs-skills --ref 9dd1234d3a3bbc23be6d0d46bce63c2962b940c6 --path skills/threejs-{fundamentals,geometry,materials,lighting,textures,shaders,postprocessing,performance,physics,asset-pipeline,audio}
install_skill EL4CTEO/blender-skills --ref 04fbfe6f4e93a9c9df623144e4ba64e43645a58b --path skills/blender-{pbr-materials,environment-kits,game-optimization,export-pipelines,asset-qa}
install_skill jaakla/openmapstack-skills --ref 0bd2179395c4913c2b81cb89f2faf9b835279e94 --path skills/{open-map-stack,reproducible-gis-project,geospatial-data-discovery,spatial-sql}
install_skill duckdb/duckdb-skills --ref 44dfbbb414e54187964a2212eae28495f6ae21d9 --path skills/spatial
install_skill gamedev-skills/awesome-gamedev-agent-skills --ref 2edd54a2af7234030770e862b155057df79988be --path skills/disciplines/game-feel
install_skill majidmanzarpour/threejs-game-skills --ref def2d5b2525bde4cfc1a4f4be33049f7a09c60c9 --path skills/threejs-{gameplay-systems,debug-profiler,qa-release}
install_skill arjun988/blender-skills --ref 7b6c2b12b00c9774d4e504f785db32ce9761f250 --path .claude/skills/{collision-proxy,archviz}
