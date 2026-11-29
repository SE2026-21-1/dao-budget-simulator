import os,pathlib,socket,pwd
from run_checks import run,env,root,cwd
pg=pathlib.Path('/tmp/dao-what-if-pg-root/usr/lib/postgresql/16/bin')
for k in list(env):
 if k.startswith('PG') or k in ('DATABASE_URL','BE05_TEST_DATABASE_URL'):env.pop(k)
env['LD_LIBRARY_PATH']='/tmp/dao-what-if-pg-root/usr/lib/x86_64-linux-gnu'
data=root/'pg-data';sock=root/'pg-socket';sock.mkdir(mode=0o700)
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
assert port not in (28545,3300,55432,5173,18545,13300,55442,5432)
started=False
try:
 assert run('pg-init',[str(pg/'initdb'),'-D',str(data),'-L','/tmp/dao-what-if-pg-root/usr/share/postgresql/16','-A','trust','--no-sync','--no-locale','-E','UTF8'])==0
 assert data.stat().st_uid==os.getuid()
 assert run('pg-start',[str(pg/'pg_ctl'),'-D',str(data),'-l',str(root/'pg-server.txt'),'-o',f'-h 127.0.0.1 -p {port} -k {sock} -c shared_buffers=16MB -c max_connections=20 -c fsync=off -c synchronous_commit=off -c full_page_writes=off','-w','start'])==0
 started=True
 name='tv4_be05_pr65_remediation'
 assert run('pg-createdb',[str(pg/'createdb'),'-h','127.0.0.1','-p',str(port),name])==0
 url=f'postgresql://{pwd.getpwuid(os.getuid()).pw_name}@127.0.0.1:{port}/{name}'
 assert run('targeted-postgres',['node','--import','tsx','--test','--test-name-pattern=six endpoints|numeric keyset pages|BE07 gates|TV1 remediation',str(root/'database-extra.test.mjs')],extra={'BE05_TEST_ISOLATED':'1','BE05_TEST_DATABASE_URL':url})==0
finally:
 if started:assert run('pg-stop',[str(pg/'pg_ctl'),'-D',str(data),'-m','fast','-w','stop'])==0
