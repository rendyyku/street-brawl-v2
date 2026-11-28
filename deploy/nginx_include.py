"""Adds `include snippets/street-brawl.conf;` to every nginx server block that serves a domain.

Changed files are backed up to $NGINX_ROOT/street-brawl-backup/ first (never next to the
originals: nginx would load a copy left in sites-enabled/); if `nginx -t` fails afterwards, all of them are restored and
nothing is reloaded. Usage (root): python3 nginx_include.py fight.renderixstudio.com
NGINX_ROOT / NGINX_TEST / NGINX_RELOAD override the paths and commands (used by the tests).
"""
import glob, os, re, shlex, shutil, subprocess, sys, time

INCLUDE = 'include snippets/street-brawl.conf;'
ROOT = os.environ.get('NGINX_ROOT', '/etc/nginx')
TEST = shlex.split(os.environ.get('NGINX_TEST', 'nginx -t'))
RELOAD = shlex.split(os.environ.get('NGINX_RELOAD', 'systemctl reload nginx'))


def blocks(text):
    """(start, end) of every top-level-ish `server {` block, by brace matching."""
    for m in re.finditer(r'\bserver\s*\{', text):
        depth, i = 0, m.end() - 1
        while i < len(text):
            depth += {'{': 1, '}': -1}.get(text[i], 0)
            if depth == 0:
                yield m.start(), i + 1
                break
            i += 1


def add_include(text, domain):
    """Returns (new_text, number_of_blocks_changed)."""
    edits = []
    for start, end in blocks(text):
        body = text[start:end]
        name = re.search(r'^([ \t]*)server_name\b[^;]*?(?<![\w.-])' + re.escape(domain) + r'(?![\w.-])[^;]*;[^\n]*\n', body, re.M)
        if not name or INCLUDE in body:
            continue
        edits.append((start + name.end(), f'{name.group(1)}{INCLUDE}\n'))
    for pos, line in reversed(edits):
        text = text[:pos] + line + text[pos:]
    return text, len(edits)


def main(domain):
    files = sorted(set(glob.glob(f'{ROOT}/sites-enabled/*') + glob.glob(f'{ROOT}/conf.d/*.conf') + [f'{ROOT}/nginx.conf']))
    files = [f for f in files if '.bak' not in os.path.basename(f)]
    backups = os.path.join(ROOT, 'street-brawl-backup')
    changed, present = {}, False
    for path in files:
        try:
            text = open(path, encoding='utf8').read()
        except (OSError, UnicodeDecodeError):
            continue
        present = present or INCLUDE in text
        new, hits = add_include(text, domain)
        if hits:
            os.makedirs(backups, exist_ok=True)
            backup = os.path.join(backups, f'{os.path.basename(path)}.{int(time.time())}')
            shutil.copy2(path, backup)
            changed[path] = backup
            open(path, 'w', encoding='utf8').write(new)
            print(f'  + {path}: {hits} server block, backup {backup}')
    if not changed:
        if present:
            print('  nginx sudah memuat street-brawl.conf')
            return 0
        print(f'  Tidak menemukan server block nginx untuk {domain}.')
        print(f'  Tambahkan manual di dalam server {{ }} domain itu:  {INCLUDE}')
        print('  lalu: sudo nginx -t && sudo systemctl reload nginx')
        return 0
    test = subprocess.run(TEST, capture_output=True, text=True)
    if test.returncode != 0:
        for path, backup in changed.items():
            shutil.copy2(backup, path)
        print(test.stderr)
        print('  nginx -t GAGAL: konfigurasi dikembalikan seperti semula, nginx tidak di-reload.')
        return 1
    subprocess.run(RELOAD, check=True)
    print('  nginx -t OK, nginx di-reload')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))
