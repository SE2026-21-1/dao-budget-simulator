import pathlib,subprocess,os,json,datetime
root=pathlib.Path('/tmp/dao-tv1-sc10-readiness-20261129')
env=os.environ.copy();env['PATH']='/tmp/node-v24.15.0-linux-x64/bin:/home/nvdungmim/.foundry/bin:'+env['PATH']
env.pop('NODE_OPTIONS',None)
commands=[('source-review',['python3',str(root/'source-review.py')]),('artifact-review',['node','--test',str(root/'artifact-review.test.mjs')])]
records=[]
for label,args in commands:
 started=datetime.datetime.now(datetime.timezone.utc).isoformat()
 p=subprocess.run(args,cwd='/tmp/dao-tv1-sc10-readiness-e17ef61',env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
 records.append({'label':label,'command':args,'cwd':'/tmp/dao-tv1-sc10-readiness-e17ef61','startedAt':started,'exitCode':p.returncode,'rawOutput':p.stdout})
 (root/'fresh-execution.json').write_text(json.dumps(records,indent=2)+'\n')
 print(label,'exit',p.returncode,flush=True);print(p.stdout[-5000:],flush=True)
 if p.returncode:raise SystemExit(p.returncode)
