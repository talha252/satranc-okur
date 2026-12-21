"""Rebuild the Issue 01 diagram using the pieces bundled with the offline reader.
O. İnci – A. Al-Khatib after 6... Qe8!?, Muğla 2022. Pieces by Colin M. L.
Burnett (Cburnett), here scaled and arranged. Diagram and pieces CC BY-SA 3.0.
https://creativecommons.org/licenses/by-sa/3.0/
"""
from pathlib import Path
from io import BytesIO
import re
import base64
from PIL import Image
root=Path(__file__).resolve().parent
html=(root.parent.parent/'web-export/Satranc-Okur-Web.html').read_text()
pieces=dict(re.findall(r'/pieces/([wb][KQRBNP])\.png":"data:image/png;base64,([^"]+)"',html))
board=['rnb.qrk.','ppp.ppbp','...p.np.','........','..PPP...','..N..N..','PP..BPPP','R.BQK..R']
image=Image.new('RGB',(1500,1080),'#14312e')
for row,rank in enumerate(board):
    for col,p in enumerate(rank):
        x,y=270+120*col,60+120*row
        fill='#edab41' if row==0 and col in (3,4) else ('#92795c' if (row+col)%2 else '#ffebc9')
        image.paste(fill,(x,y,x+120,y+120))
        if p!='.':
            key=('w' if p.isupper() else 'b')+p.upper()
            piece=Image.open(BytesIO(base64.b64decode(pieces[key]))).convert('RGBA').resize((116,116),Image.Resampling.LANCZOS)
            image.paste(piece,(x+2,y+2),piece)
image.save(root/'mugla.jpg',quality=93,optimize=True)
