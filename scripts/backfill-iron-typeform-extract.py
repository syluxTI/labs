"""xlsx do Typeform IRON -> JSON cru (uma entrada por resposta).

Só desfaz artefatos do export (notação científica, apóstrofo de texto do Excel,
nome de arquivo em NFD mal decodificado); nenhuma regra de negócio aqui.
"""
import json, os, re, sys, unicodedata
from decimal import Decimal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from xlsx_min import load, to_table

XLSX = '/home/enz0/Downloads/responses-g8SzHshn-01KZV5T7G7DMPXXBK9WNKQ2G51-QXCMA8HH9R4KN8092WJGKGTR.xlsx'
FILES = b'/home/enz0/Documentos/clientes-ingressos-IRON'
SCI = re.compile(r'^-?\d+(\.\d+)?[eE][+-]?\d+$')

def clean(v):
    if v is None:
        return ''
    s = str(v)
    if s.startswith("'"):          # guarda de texto do Excel em telefones
        s = s[1:]
    if SCI.match(s):               # telefone exportado como número
        s = format(Decimal(s), 'f')
        if '.' in s:  # só a fração; zeros finais de inteiro são dígitos do telefone
            s = s.rstrip('0').rstrip('.')
    return s.strip()

def disk_name(name: str) -> str:
    """Nome em disco = bytes UTF-8 (NFD) decodificados como cp866."""
    try:
        return unicodedata.normalize('NFC', name.encode('cp866').decode('utf-8'))
    except (UnicodeEncodeError, UnicodeDecodeError):
        return unicodedata.normalize('NFC', name)

def uploads_for(token: str) -> dict:
    d = os.path.join(FILES, token.encode())
    if not os.path.isdir(d):
        return {}
    out = {}
    for fb in os.listdir(d):
        f = fb.decode('utf-8')
        base = f.split('-', 1)[1] if '-' in f else f
        out[disk_name(base)] = {'disk': f, 'bytes': os.path.getsize(os.path.join(d, fb))}
    return out

table = to_table(load(XLSX))
headers, rows = table[0], table[1:]
out = []
for r in rows:
    cells = [clean(r[i]) if i < len(r) else '' for i in range(len(headers))]
    token = cells[0]
    files = uploads_for(token)
    attachments = {}
    for col, kind in ((32, 'foto'), (45, 'logo'), (55, 'cartao_cnpj')):
        url = cells[col]
        if not url:
            continue
        name = unicodedata.normalize('NFC', url.rsplit('/', 1)[1])
        hit = files.get(name)
        attachments[kind] = {'url': url, 'nome': name, 'arquivo_local': hit['disk'] if hit else None,
                             'bytes': hit['bytes'] if hit else None}
    out.append({'token': token, 'cells': cells, 'attachments': attachments})

print(json.dumps({'headers': headers, 'responses': out}, ensure_ascii=False), file=open(sys.argv[1], 'w'))
sys.stderr.write(f'{len(out)} respostas, {sum(len(o["attachments"]) for o in out)} anexos\n')
