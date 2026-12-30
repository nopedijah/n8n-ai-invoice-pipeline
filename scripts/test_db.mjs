import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validate} from './validator.mjs';

const db = new PGlite();
await db.exec(fs.readFileSync('init-db/01_schema.sql','utf8'));
await db.exec(fs.readFileSync('init-db/02_roles.sh','utf8').split("<<'SQL'\n")[1].split('\nSQL')[0].replaceAll(/:'\w+'/g,"'fixture'"));
await db.exec('SET ROLE intake');
const workflow = JSON.parse(fs.readFileSync('workflows/invoice-triage-pipeline.json'));
const query = (name,doc) => db.query(workflow.nodes.find(n=>n.name===name).parameters.query,[JSON.stringify(doc)]);
for(const file of fs.readdirSync('samples').filter(f=>f.endsWith('.json')).sort()){
  const {extraction,expected_status} = JSON.parse(fs.readFileSync('samples/'+file));
  const [{doc,duplicate}] = (await query('Duplicate lookup',extraction)).rows;
  assert.equal(duplicate,false);
  const result=validate(doc);
  const saved=await query('Post approved',result);
  assert.equal(saved.rows[0].invoice.status,expected_status);
  assert.equal((await query('Duplicate lookup',extraction)).rows[0].duplicate,true);
  assert.equal((await query('Queue review',result)).rows.length,0);
}
await assert.rejects(db.exec('SELECT decide(5,NULL)'),/Decision required/);
await db.exec('SELECT decide(5,false)');
await assert.rejects(db.exec('SELECT decide(5,true)'),/No pending/);
await db.exec('RESET ROLE');
assert.equal((await db.query('SELECT * FROM invoice_line_items')).rows.length,6);
assert.equal((await db.query('SELECT * FROM audit_logs')).rows.length,7);
assert.equal((await db.query('SELECT status FROM invoices WHERE id=5')).rows[0].status,'rejected');
await db.close();
console.log('PASS PostgreSQL roles, inserts, duplicates, rejection, replay and audit');
