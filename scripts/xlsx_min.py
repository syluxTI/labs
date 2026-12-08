import zipfile, re, sys, xml.etree.ElementTree as ET
NS='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
def load(path):
    z=zipfile.ZipFile(path)
    ss=[]
    if 'xl/sharedStrings.xml' in z.namelist():
        root=ET.fromstring(z.read('xl/sharedStrings.xml'))
        for si in root.findall(NS+'si'):
            ss.append(''.join(t.text or '' for t in si.iter(NS+'t')))
    root=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
    rows=[]
    for row in root.iter(NS+'row'):
        cells={}
        for c in row.findall(NS+'c'):
            ref=c.get('r'); col=re.match(r'([A-Z]+)',ref).group(1)
            t=c.get('t'); v=c.find(NS+'v'); isel=c.find(NS+'is')
            if t=='s' and v is not None: val=ss[int(v.text)]
            elif t=='inlineStr' and isel is not None: val=''.join(x.text or '' for x in isel.iter(NS+'t'))
            elif v is not None: val=v.text
            else: val=None
            cells[col]=val
        rows.append(cells)
    return rows
def colidx(c):
    n=0
    for ch in c: n=n*26+ord(ch)-64
    return n-1
def to_table(rows):
    maxc=0
    for r in rows:
        for c in r: maxc=max(maxc,colidx(c)+1)
    out=[]
    for r in rows:
        line=[None]*maxc
        for c,v in r.items(): line[colidx(c)]=v
        out.append(line)
    return out
if __name__=='__main__':
    t=to_table(load(sys.argv[1]))
    print("rows",len(t),"cols",len(t[0]) if t else 0)
    for i,h in enumerate(t[0]): print(i,repr(h))
