import pathlib,subprocess,json,hashlib,shutil,datetime
from run_checks import run,root,cwd
old='8838cfd250583d87a608dbcf44c387b37e3dad22'
head='a9f9053926f121bacaf7979e2735ab1bcb47308e'
dev='498fcf5f15fadf38194612d89916ac519e88b59d'
ci='cd4252ed47f42d166b6bce7394f95090c0b6739d'
tree='aeb930376fa0d1064292d51654e04c3ab170e575'
def git(*a):return subprocess.check_output(['git',*a],cwd=cwd,text=True).strip()
assert git('rev-parse','HEAD')==head
assert git('rev-parse','origin/Dev')==dev
assert run('ancestry',['git','merge-base','--is-ancestor',old,head])==0
assert git('merge-base',dev,head)=='f15f19252957d9ca37b424facdbb13afc8da0b05'
changed=git('diff','--name-only',old,head).splitlines()
product={'.dockerignore','package.json','docs/api.md','indexer/api/openapi.json'}
assert all(p in product or p=='.gitignore' or p.startswith('docs/evidence/tv4-pr65-review-20261129/') for p in changed)
protected=['contracts','shared','fixtures','scripts','database','tests','frontend','deploy','.github','package-lock.json','indexer/api/server.ts','indexer/api/documentation.ts']
assert run('nonregression',['git','diff','--exit-code',old,head,'--',*protected])==0
other_indexer=[p for p in git('diff','--name-only',old,head,'--','indexer').splitlines() if p!='indexer/api/openapi.json']
assert other_indexer==[]
assert run('product-whitespace',['git','diff','--check',old,head,'--','.',':!docs/evidence'])==0
# Keep raw historical evidence whitespace separate from production checks.
full_whitespace=run('complete-delta-whitespace',['git','diff','--check',old,head])
assert git('status','--porcelain')==''
merged_delta=git('diff','--name-status',ci,tree).splitlines()
assert len(merged_delta)==12 and all(x.startswith('A\t') for x in merged_delta)
assert not git('diff','--name-only',ci,tree,'--','indexer','package.json','package-lock.json','deploy','.dockerignore','database','contracts','shared','frontend')
source_files=sorted(product|{'package-lock.json','deploy/Dockerfile.backend','indexer/api/documentation.ts','indexer/api/server.ts','tests/api/documentation.test.mjs','tests/api/server.test.mjs','tests/api/contract.mjs','tsconfig.json','tsconfig.build.json'})
source_hashes={p:hashlib.sha256((cwd/p).read_bytes()).hexdigest() for p in source_files}
lock=json.loads((cwd/'package-lock.json').read_text())
deps={}
for n in ['swagger-ui-dist','@scarf/scarf','esbuild']:
 p='node_modules/'+n
 d=lock['packages'][p]
 manifest=json.loads((cwd/p/'package.json').read_text())
 assert manifest['version']==d['version']
 deps[n]={k:d.get(k) for k in ['version','resolved','integrity','license','hasInstallScript','dependencies']}
 deps[n]['actualScripts']=manifest.get('scripts',{})
for path in ['@scarf/scarf/report.js','esbuild/install.js']:
 a=(cwd/'node_modules'/path).read_bytes()
 b=(pathlib.Path('/tmp/dao-pr65-tv1-review-8838cfd/node_modules')/path).read_bytes()
 assert a==b
 deps[path]={'sha256':hashlib.sha256(a).hexdigest(),'matchesPreviouslyInspectedHook':True}
assert json.loads((cwd/'package.json').read_text())['scarfSettings']=={'enabled':False}
for n in ['normal-install','production-install']:
 log=(root/(n+'.txt')).read_text()
 assert 'Scarf has been disabled via a package.json in the dependency chain.' in log
 assert 'Scarf payload:' not in log
 assert 'found 0 vulnerabilities' in log
assert '> esbuild@0.28.2 postinstall' in (root/'normal-install.txt').read_text()
assert json.loads((root/'production/package-lock.json').read_text())==lock
# TypeScript reprints JSON with four-space indentation; compare parsed values,
# retaining distinct byte hashes. This is a compiler formatting difference.
compiled=(root/'production/dist/indexer/api/openapi.json').read_bytes()
original=(cwd/'indexer/api/openapi.json').read_bytes()
assert json.loads(compiled)==json.loads(original)
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'head':head,'originalApproval':old,'currentDev':dev,'prReportedBase':'f15f19252957d9ca37b424facdbb13afc8da0b05','ciMerge':ci,'ciMergeParents':git('show','-s','--format=%P',ci).split(),'localCurrentIntegrationTree':tree,'ciToCurrentIntegrationDelta':merged_delta,'commits':git('log','--format=%H %P %s',old+'..'+head).splitlines(),'remediationChangedFiles':changed,'unchangedScopes':protected+['all other indexer files'],'hashes':source_hashes,'dependencies':deps,'dockerExecutable':shutil.which('docker'),'fullDeltaWhitespaceExit':full_whitespace,'workingTreeClean':True}
result['compiledSpec']={'semanticEquality':True,'sourceSha256':hashlib.sha256(original).hexdigest(),'emittedSha256':hashlib.sha256(compiled).hexdigest()}
(root/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
(root/'remediation.diff').write_text(git('diff',old,head,'--','.dockerignore','package.json','docs/api.md','indexer/api/openapi.json','.gitignore')+'\n')
(root/'dev-unrelated-delta.txt').write_text(git('log','--format=%H %P %s','f15f192..'+dev)+'\n'+git('diff','--name-status','f15f192',dev)+'\n')
print(json.dumps(result,indent=2))
