"""Offline calibration check for a local Pano2Cloud checkout and licensed 2:1 panoramas.

No model downloads, no game data writes. Sample usage is in README.md.
"""
import argparse
import hashlib
from pathlib import Path
import runpy

import cv2
import numpy as np


def inverse(faces, width, height):
    """Project unit rays back onto the matching camera plane. North is at the top."""
    az = ((np.arange(width) + .5) / width - .5) * (2 * np.pi)
    el = (.5 - (np.arange(height)[:, None] + .5) / height) * np.pi
    x, y, z = np.broadcast_arrays(np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az))
    axis = np.argmax(np.abs([x, y, z]), axis=0)
    output = np.empty((height, width, 3), np.uint8)
    for i, face, normal, horizontal, vertical in [
        (0, 'front', x, z, -y), (0, 'back', -x, -z, -y),
        (1, 'top', y, z, x), (1, 'bottom', -y, z, -x),
        (2, 'right', z, -x, -y), (2, 'left', -z, x, -y)
    ]:
        mask = (axis == i) & (normal > 0)
        size = faces[face].shape[0]

        def idx(a):
            return np.clip(np.rint((a[mask] / normal[mask] + 1) * size / 2).astype(int), 0, size - 1)

        output[mask] = faces[face][idx(vertical), idx(horizontal)]
    return output


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('images', type=Path, nargs='+')
    parser.add_argument('--checkout', type=Path, default=Path('.local/references/Pano2Cloud'))
    args = parser.parse_args()
    module = args.checkout / 'stage1_sparse_cloud' / 'projection.py'
    if hashlib.sha256(module.read_bytes()).hexdigest() != '731c623a8a2131b9bddd4d2a7d31a5e01a942cd7dc49470b950935dabaed6928':
        raise ValueError('Unexpected projection module. Review the revision before running it.')
    code = runpy.run_path(str(module))
    for path in args.images:
        image = cv2.imread(str(path))
        if image is None or image.shape[1] != 2 * image.shape[0]:
            raise ValueError(f'{path}: expected equirectangular 2:1 RGB panorama')
        faces = code['equirectangular_to_cubemap'](image, 256)
        size = (1024, 512)
        base = cv2.resize(image, size)
        default = code['cubemap_to_equirectangular'](faces, size)
        corrected = inverse(faces, *size)
        print(f'{path.name}  PSNR: upstream {cv2.PSNR(base, default):.2f} dB, calibrated {cv2.PSNR(base, corrected):.2f} dB')


if __name__ == '__main__':
    main()
