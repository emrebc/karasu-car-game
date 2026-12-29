"""Assemble the offline launcher, street, gallery and separately credited survey."""
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import json

root = Path(__file__).resolve().parents[1]
play = root/'play'
work = root/'.local/coast'
copyfile(root/'coast/start.html',play/'Yali-Basla.html')
gallery = play/'Yali-Kiyi'
survey = play/'Yali-Saha'
cameras = json.loads((gallery/'kameralar.json').read_text())
assert len(cameras)==43 and all(item['width']==3840 for item in cameras.values())
sources = [root/'src/facades/BuildingGeneratorThreeJS-LICENSE.txt',root/'src/impacts/NOTICE.txt',root/'life/NOTICE.txt',root/'life/people/NOTICE.txt',gallery/'KAYNAKLAR.txt']
(play/'Yali-Yasam/Kaynaklar.txt').write_text(
    'BuildingGeneratorThreeJS · https://github.com/achrefelouafi/BuildingGeneratorThreeJS\n'
    + '\n'.join(p.read_text() for p in sources))
files = [play/'Yali-Basla.html',play/'Karasu-Kiyi.html']
files += [play/'Yali-Yasam'/name for name in [
    'Sokakta.mp4','Cepheler.mp4','Giris.jpg','Pencere.jpg','Cadde.jpg','Konut.jpg','Gece.jpg','Carpisma.wav','Bisiklet.jpg','Kosu.jpg','Aile.jpg','Tasma.jpg','Gecit.jpg','Yol-verme.jpg','Sohbet.jpg','Yagmur.jpg','Gezinti.jpg','Gunduz.jpg','Yagis.jpg','Kaynaklar.txt']]
files += [gallery/name for name in ['index.html','KAYNAKLAR.txt','kameralar.json']]
files += [gallery/size/(name+'.jpg') for size in ['4K','Render'] for name in cameras]
with ZipFile(survey/'Yali-Saha.zip') as bundle:
    files += [play/name for name in bundle.namelist()]
assert all(f.is_file() and play in f.resolve().parents for f in files)
package = work/'Yali-Kiyi.zip'
with ZipFile(package,'w',compression=ZIP_DEFLATED,compresslevel=3) as archive:
    for f in files:
        mode=ZIP_STORED if f.suffix in ('.png','.jpg','.mp4') else ZIP_DEFLATED
        archive.write(f, 'Yali-Kiyi/'+str(f.relative_to(play)), compress_type=mode)
with ZipFile(package) as archive:
    assert len(archive.namelist())==len(files) and archive.testzip() is None
package.replace(play/package.name)
print('Paket doğrulandı',len(files),'dosya')
