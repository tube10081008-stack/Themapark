from pathlib import Path
import json,hashlib,zipfile,stat
r=Path(__file__).resolve().parents[1]
m=json.loads((r/'docs/releases/r19-manifest.json').read_text(encoding='utf8'))
out=r/'bongplay-r19.zip'
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED) as z:
 for name,sha in sorted(m.items()):
  data=(r/'01_봉플레이_운영시스템'/name).read_bytes()
  assert hashlib.sha256(data).hexdigest()==sha,name
  i=zipfile.ZipInfo(name);i.create_system=3;i.external_attr=(stat.S_IFREG|0o644)<<16;i.compress_type=zipfile.ZIP_DEFLATED;z.writestr(i,data)
print(out)
