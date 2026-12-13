"""Archive the stamped checkout, limiting files to Git's tracked source paths."""
from pathlib import Path
import subprocess
import sys
import zipfile

targets = {
    'Android': ['android'],
    'iOS': ['ios'],
    'Web': ['VERSION','public','web','server','business.js','windows','deploy','docs/使用说明.txt','docs/DELIVERY.md']
}
target = sys.argv[1]
tracked = subprocess.check_output(['git','ls-files','-z','--',*targets[target]]).decode().split('\0')
out = Path('dist',f'Ridgefold-{target}-Source.zip')
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
    for name in filter(None,tracked):
        z.write(name, name if target=='Web' else name.split('/',1)[1])
