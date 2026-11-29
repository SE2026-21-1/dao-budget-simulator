import pathlib,subprocess,hashlib,json,datetime
root=pathlib.Path('/tmp/dao-tv1-sc10-readiness-20261129')
repo=pathlib.Path('/tmp/dao-tv1-sc10-readiness-e17ef61')
approved='e17ef61a8a51518005c38b0808cdc06fe7a68bbf'
dev='498fcf5f15fadf38194612d89916ac519e88b59d'
def git(*args,where=repo):return subprocess.check_output(['git',*args],cwd=where)
def sha(b):return hashlib.sha256(b).hexdigest()
assert git('rev-parse','HEAD').decode().strip()==approved
assert git('rev-parse',approved+'^{tree}').decode().strip()=='ae72560970b82ba308813f2d9930765c6a9cd4f8'
modules=['governance_sepolia.mjs','governance_local.mjs','governance_operations.mjs','receipt.mjs','deploy_sepolia.mjs','check_roles_sepolia.mjs','preflight_sepolia.mjs','sepolia_cli.mjs','check_sepolia_readonly.mjs','smoke_lifecycle.mjs']
paths=git('ls-tree','-r','--name-only',approved,'contracts','shared/abi').decode().splitlines()+['foundry.toml','foundry.lock','.gitmodules','package.json','package-lock.json']+['scripts/'+x for x in modules]
rows=[]
for p in paths:
 a=git('show',approved+':'+p);d=git('show',dev+':'+p);old=git('show','b186844d1ff19ef26dfd83a060e7584bb6e0c419:'+p)
 assert a==d==old,p
 assert (repo/p).read_bytes()==a,p
 rows.append({'path':p,'sha256':sha(a),'sameAsCurrentDev':True,'sameAsAcceptedSecuritySource':True})
toolkit='01fe9d0d652d02417d87eb871cbd24d0a35eda5a'
toolkit_paths=['scripts/prepare_sepolia_accounts.mjs','scripts/sepolia_account_preparation.mjs','scripts/validate_sepolia_accounts.mjs','docs/sepolia-account-preparation.md','docs/examples/sepolia-accounts.template.json']
for p in toolkit_paths:assert git('show',toolkit+':'+p)==git('show',dev+':'+p),p
oldroot=pathlib.Path('/tmp/dao-sc10-e17ef61')
for p in paths:assert (oldroot/p).read_bytes()==git('show',approved+':'+p),p
history='ded21e314045ace8893f99817c2b83c6f0b11214'
seal=json.loads(git('show',history+':docs/evidence/sc10-authorization-20261128/checksums.json'))
files=seal['files'];print('Historical checksum entries:',len(files))
for name,expected in files.items():
 b=git('show',history+':docs/evidence/sc10-authorization-20261128/'+name)
 assert sha(b)==expected,name
data={'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'approvedSource':approved,'approvedTree':'ae72560970b82ba308813f2d9930765c6a9cd4f8','currentDev':dev,'main':git('rev-parse','origin/main').decode().strip(),'acceptedSecuritySource':'b186844d1ff19ef26dfd83a060e7584bb6e0c419','criticalFiles':rows,'toolkitSource':toolkit,'toolkitFilesUnchanged':toolkit_paths,'artifactReuseRoot':str(oldroot),'artifactRootCurrentHead':git('rev-parse','HEAD',where=oldroot).decode().strip(),'artifactRootCriticalFilesMatchApproved':True,'delta':git('diff','--name-status',approved,dev).decode().splitlines(),'submodulePins':git('ls-tree',approved,'lib/forge-std','lib/openzeppelin-contracts').decode().splitlines(),'historicalSealEntries':len(files)}
(root/'source-review.json').write_text(json.dumps(data,indent=2)+'\n')
print('Deployment-critical equivalence PASS:',len(rows),'files; toolkit compatibility PASS:',len(toolkit_paths),'files.')
