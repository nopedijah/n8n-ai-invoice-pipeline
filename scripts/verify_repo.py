"""Run from any directory with Python 3.10+, PyYAML, pglast and Node 20+."""
import json
import os
import shutil
import struct
import subprocess
from pathlib import Path

import yaml
from pglast import parse_sql

os.chdir(Path(__file__).resolve().parents[1])
services = yaml.safe_load(Path('docker-compose.yml').read_text())['services']
for service in ('postgres','n8n'):
    assert all(services[service][key] for key in ('healthcheck','restart','volumes','image'))
assert {'N8N_ENCRYPTION_KEY','WEBHOOK_URL','GENERIC_TIMEZONE','DB_POSTGRESDB_PASSWORD'} <= services['n8n']['environment'].keys()
assert {'POSTGRES_PASSWORD','POSTGRES_USER','POSTGRES_DB'} <= services['postgres']['environment'].keys()
if shutil.which('docker'):
    subprocess.run(['docker','compose','--env-file','.env.example','config','--quiet'],check=True)
    print('PASS docker compose config')
print('PASS Compose YAML and service settings')
flow=json.loads(Path('workflows/invoice-triage-pipeline.json').read_text())
nodes={n['name']:n for n in flow['nodes']}
assert len(nodes)==len(flow['nodes'])
seen=set()
edges={}
for source,outputs in flow['connections'].items():
    assert source in nodes
    edges[source]=[e['node'] for port in outputs['main'] for e in port]
    assert set(edges[source]) <= nodes.keys()
queue=['Invoice PDF','Workflow error']
while queue:
    name=queue.pop()
    if name not in seen:
        seen.add(name)
        queue.extend(edges.get(name,[]))
assert seen==nodes.keys()
assert len(flow['connections']['Auto approve?']['main'])==2
print('PASS workflow JSON and reachability of',len(nodes),'nodes')
sql=Path('init-db/01_schema.sql').read_text()
assert parse_sql(sql)
for table in ('invoices','invoice_line_items','audit_logs'):
    assert 'CREATE TABLE '+table+' (' in sql
print('PASS PostgreSQL syntax')
report=json.loads(subprocess.check_output(['node','scripts/validator.mjs']))
expected=['auto_approved','auto_approved','needs_review']
assert [i['status'] for i in report['invoices']]==expected
assert report['summary']=={'auto_approved':2,'needs_review':1}
code=nodes['Validate invoice']['parameters']['jsCode']
test="""
import assert from 'node:assert/strict';
import {validate} from './scripts/validator.mjs';
import fs from 'node:fs';
const run=new Function('$input','$',JSON.parse(fs.readFileSync(0,'utf8')));
for(const file of fs.readdirSync('samples').filter(f=>f.endsWith('.json'))){
 const {extraction:doc,expected_status}=JSON.parse(fs.readFileSync('samples/'+file));
 const check=(d,duplicate=false,len=100)=>run({first:()=>({json:{doc:d,duplicate}})},()=>({first:()=>({json:{text:'x'.repeat(len)}})}))[0].json;
 assert.deepEqual(check(doc),validate(doc));
 assert.equal(check(doc).status,expected_status);
 assert.equal(check(doc,true).status,'needs_review');
 assert.equal(check(doc,false,40001).status,'needs_review');
 for(const patch of [{confidence:.89},{vendor:null},{tax:null},{due_date:'2026-02-30'},{total:1.001}]){
   assert.equal(check({...doc,...patch}).status,'needs_review');
 }
 assert.equal(check({...doc,confidence:.90}).status,expected_status);
}
"""
subprocess.run(['node','--input-type=module','-e',test],input=json.dumps(code),text=True,check=True)
print('PASS CLI and embedded Code node',report['summary'])
images=list(Path('assets').glob('*.png'))
assert len(images)==4
for file in images:
    header=file.read_bytes()[:24]
    assert header.startswith(b'\x89PNG')
    assert struct.unpack('>II',header[16:])==((1600,1200) if file.name.startswith('portfolio') else (1000,750))
    assert Path('assets/src',file.stem+'.html').exists()
print('PASS four PNG dimensions and sources')
