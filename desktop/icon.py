"""Create the studio's multi-resolution waveform application icon."""
import math
from pathlib import Path
import struct
import zlib

def chunk(tag, body):
    return struct.pack('>I', len(body))+tag+body+struct.pack('>I', zlib.crc32(tag+body))

def icon(n):
    data=bytearray()
    heights=(.09,.18,.29,.15,.22,.105)
    for y in range(n):
        data.append(0)
        for x in range(n):
            a,b=(x+.5)/n,(y+.5)/n
            d=math.hypot(max(0,abs(a-.5)-.27),max(0,abs(b-.5)-.27))-.215
            dist=min(math.hypot(a-(.19+i*.124),max(0,abs(b-.5)-h))-.035 for i,h in enumerate(heights))
            w=max(0,min(1,.5-dist*n))
            bg=(10,62-int(b*22),57-int(b*8))
            fg=(129,239,189) if a<.64 else (252,220,136)
            data.extend([round(c*(1-w)+v*w) for c,v in zip(bg,fg)]+[round(255*max(0,min(1,.5-d*n)))])
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,6,0,0,0))+
            chunk(b'IDAT',zlib.compress(bytes(data),9))+chunk(b'IEND',b''))

sizes=(16,24,32,48,64,128,256)
header=struct.pack('<HHH',0,1,len(sizes));images=b''
for size in sizes:
    png=icon(size)
    header+=struct.pack('<BBBBHHII',size%256,size%256,0,0,1,32,len(png),6+16*len(sizes)+len(images))
    images+=png
Path(__file__).with_name('studio.ico').write_bytes(header+images)
