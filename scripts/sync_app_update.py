#!/usr/bin/env python3
"""بيزامن app-update.json على الموقع مع إعدادات التحديث اللي في لوحة الأدمن."""
import json, base64, re, urllib.request

SB = 'https://nhwxyyqwpvpimobqpmaa.supabase.co'
ANON = 'sb_publishable_B0_HFSZiJOO9bxDJj5LBeg_qfJTHk7j'
REPO = 'Botcyber/hamsa'
PATH = 'app-update.json'
TOK = open('/workspace/hamsa/.gh_token').read().strip()

def get(url, headers):
    return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=45).read()

row = json.loads(get(SB + '/rest/v1/app_update?id=eq.1&select=enabled,min_version_code,version_code,message,apk_url,sha256',
                     {'apikey': ANON, 'Authorization': 'Bearer ' + ANON}).decode())
row = row[0] if row else {}
try:
    vcode = int(row.get('version_code') or 0)
except Exception:
    vcode = 0
apk = row.get('apk_url') or ''
vm = re.search(r'(\d+\.\d+\.\d+)', apk)
want = {'android': {
    # force مقفول بالقاعدة الثابتة (شيكو): مفيش قفل التطبيق على حد. مفتاح force بيتفتح بس بأمر صريح.
    'force': False,
    'minVersionCode': int(row.get('min_version_code') or 0),
    'apkUrl': apk,
    'version': vm.group(1) if vm else '',
    'message': row.get('message') or '',
}}
if vcode:
    want['android']['versionCode'] = vcode
if (row.get('sha256') or '').strip():
    want['android']['sha256'] = row['sha256'].strip()

cur = json.loads(get('https://api.github.com/repos/%s/contents/%s?ref=main' % (REPO, PATH),
                     {'Authorization': 'Bearer ' + TOK}).decode())
have = json.loads(base64.b64decode(cur['content']).decode())
if have == want:
    print('in sync:', json.dumps(want, ensure_ascii=False))
    raise SystemExit(0)

body = {'message': 'sync app-update.json', 'branch': 'main',
        'content': base64.b64encode(json.dumps(want, ensure_ascii=False, indent=1).encode()).decode(),
        'sha': cur['sha']}
d = json.loads(urllib.request.urlopen(urllib.request.Request(
    'https://api.github.com/repos/%s/contents/%s' % (REPO, PATH),
    data=json.dumps(body).encode(),
    headers={'Authorization': 'Bearer ' + TOK, 'Content-Type': 'application/json'}, method='PUT'), timeout=60).read().decode())
print('updated:', json.dumps(want, ensure_ascii=False), '->', d['commit']['sha'][:12])
