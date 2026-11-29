import os, pathlib, subprocess, json, datetime, shutil
root=pathlib.Path('/tmp/dao-pr65-remediation')
cwd=pathlib.Path('/tmp/dao-pr65-tv1-remediation-a9f9053')
env=os.environ.copy()
env['PATH']='/tmp/node-v24.15.0-linux-x64/bin:'+env['PATH']
# Prove root package opt-out, rather than inherited reviewer analytics settings.
for k in list(env):
    if k.startswith('SCARF_') or k.upper() in ('DO_NOT_TRACK','NPM_CONFIG_IGNORE_SCRIPTS','NPM_CONFIG_AUDIT','NODE_OPTIONS'):
        env.pop(k)
env['SCARF_VERBOSE']='true'
env['npm_config_cache']=str(root/'npm-cache')
def run(name,args,where=cwd,extra=None):
    e=env.copy();e.update(extra or {})
    started=datetime.datetime.now(datetime.timezone.utc).isoformat()
    with (root/(name+'.txt')).open('w') as out:
        r=subprocess.run(args,cwd=where,env=e,stdout=out,stderr=subprocess.STDOUT)
    entry={'name':name,'command':args,'cwd':str(where),'started':started,'exit':r.returncode}
    with (root/'commands.jsonl').open('a') as out: out.write(json.dumps(entry)+'\n')
    print(json.dumps(entry),flush=True)
    print((root/(name+'.txt')).read_text()[-3000:],flush=True)
    return r.returncode
if __name__=='__main__':
    assert not (cwd/'node_modules').exists()
    assert run('normal-install',['npm','ci','--foreground-scripts','--no-fund'])==0
    for name,args in [('typecheck',['npm','run','typecheck']),('build',['npm','run','build']),('api-docs',['npm','run','test:api:docs'])]:
        assert run(name,args)==0
    assert run('esbuild',['node_modules/.bin/esbuild','--version'])==0
    prod=root/'production';prod.mkdir()
    for n in ('package.json','package-lock.json'):shutil.copy2(cwd/n,prod/n)
    shutil.copytree(cwd/'dist',prod/'dist')
    assert run('production-install',['npm','ci','--omit=dev','--foreground-scripts','--no-fund'],prod)==0
    assert run('production-tree',['npm','ls','--omit=dev'],prod)==0
