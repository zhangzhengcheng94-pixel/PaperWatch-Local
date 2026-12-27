"""Assemble separate, allowlisted extension and companion runtimes plus the license and local setup notes."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
import json

root = Path(__file__).resolve().parents[1]
src = root / 'src'
manifest = json.loads((src / 'manifest.json').read_text('utf8'))
assert not manifest.get('host_permissions') and not manifest.get('content_scripts')
runtime = [
    'retire.js', 'channels.js','login.js','push.js','vault.js','connection-ui.js','connections.js','profiles.js',
    'alerts-worker.js', 'dashboard.html', 'dashboard.js', 'model.js', 'service.js', 'style.css',
    'agenda.js', 'reviews.js', 'intake.js', 'intake-dialog.js', 'transfer.js', 'data-dialog.js',
    'extract.js', 'notice.js', 'portals.js', 'insights.js', 'manifest.json', 'words.js', '_locales/en/messages.json',
    '_locales/zh_CN/messages.json', *manifest['icons'].values()
]
assert set(runtime) == {str(p.relative_to(src)) for p in src.rglob('*') if p.is_file() and not p.name.startswith('.')}
assert manifest['version'] == json.loads((root / 'package.json').read_text())['version']
members = {name: src / name for name in runtime}
members.update({'LICENSE': root / 'LICENSE', 'START.txt': root / 'START.txt'})
build = root / 'dist'
build.mkdir(exist_ok=True)

def package(product, files):
    outfile = build / (product + '-' + manifest['version'] + '.zip')
    with ZipFile(outfile, 'w') as z:
        for name, path in sorted(files.items()):
            assert path.is_file() and not path.is_symlink()
            info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = (0o100755 if name.endswith('.command') else 0o100644) << 16
            z.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED)
    print(outfile.name)


companion = root / 'companion'
files = {name: companion / name for name in [
    'START.txt', 'Start-Mac.command', 'Start-Windows.cmd', 'start.mjs', 'server.mjs',
    'wechat.mjs', 'wechat.example.json', 'phone/index.html', 'phone/phone.css',
    'phone/phone.js', 'phone/icon.png'
]}
files['LICENSE'] = root / 'LICENSE'
package('PaperWatch-Local', members)
package('PaperWatch-Companion', files)
