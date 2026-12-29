"""Run Intel Open Image Denoise on the offline RT pass, in sRGB space."""
import ctypes as c
from pathlib import Path
import os
import sys
import numpy as np
from PIL import Image

oidn=c.CDLL(os.getenv('OIDN_LIB','/Applications/Blender.app/Contents/Resources/lib/libOpenImageDenoise.dylib'))
ptr=c.c_void_p
string=c.c_char_p
size=c.c_size_t

def bind(name, ret, *args):
    f=getattr(oidn,'oidn'+name)
    f.restype=ret
    f.argtypes=args
    return f

dev=bind('NewDevice',ptr,c.c_int)(1) # CPU
bind('CommitDevice',None,ptr)(dev)

def check():
    msg=string()
    if bind('GetDeviceError',c.c_int,ptr,c.POINTER(string))(dev,c.byref(msg)):
        raise RuntimeError(msg.value)

check()
for arg in sys.argv[1:]:
    path=Path(arg)
    img=np.ascontiguousarray(np.asarray(Image.open(path).convert('RGB'),dtype=np.float32)/255)
    out=np.empty_like(img)
    height,width,_=img.shape
    f=bind('NewFilter',ptr,ptr,string)(dev,b'RT')
    for name,data in [(b'color',img),(b'output',out)]:
        bind('SetSharedFilterImage',None,ptr,string,ptr,c.c_int,size,size,size,size,size)(
            f,name,data.ctypes.data,3,width,height,0,0,0)
    bind('SetFilterBool',None,ptr,string,c.c_bool)(f,b'srgb',True)
    bind('CommitFilter',None,ptr)(f)
    check()
    bind('ExecuteFilter',None,ptr)(f)
    check()
    bind('ReleaseFilter',None,ptr)(f)
    if not np.isfinite(out).all() or np.std(out)<.04:
        raise ValueError(path)
    Image.fromarray(np.clip(out*255+.5,0,255).astype('uint8')).save(path.with_suffix('.jpg'),quality=97,subsampling=0)
    print(path,width,height)
bind('ReleaseDevice',None,ptr)(dev)
