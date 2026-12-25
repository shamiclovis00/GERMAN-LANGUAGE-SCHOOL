const fs=require('fs'),path=require('path');const {PGlite}=require('@electric-sql/pglite');
const P=process.argv[2];const mig=path.join(P,'supabase','migrations');
(async()=>{const db=new PGlite();
await db.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE PUBLICATION supabase_realtime;`);
for(const f of fs.readdirSync(mig).filter(f=>f.endsWith('.sql')).sort()){
  if(f.startsWith('20261225130000')) await db.exec(`INSERT INTO auth.users(id,email) VALUES ('bbbbbbbb-0000-4000-8000-000000000001','s@t'); INSERT INTO public.certificates(user_id,level,full_name) VALUES ('bbbbbbbb-0000-4000-8000-000000000001','A1','S');`);
  await db.exec(fs.readFileSync(path.join(mig,f),'utf8'));}
const code=(await db.query(`select verification_code from public.certificates`)).rows[0].verification_code;
await db.exec(fs.readFileSync(path.join(P,'supabase','rollback','20261225130000_academic_levels_and_certificates_undo.sql'),'utf8'));
console.log('undo ran; certificate kept with same number:',(await db.query(`select verification_code from public.certificates`)).rows[0].verification_code===code);
await db.exec(`INSERT INTO public.certificates(user_id,level,full_name,verification_code,status) VALUES ('bbbbbbbb-0000-4000-8000-000000000001','A2','S',NULL,NULL)`);
console.log('old-style insert works after undo: true');
await db.exec(fs.readFileSync(path.join(mig,'20261225130000_academic_levels_and_certificates.sql'),'utf8'));
const r=(await db.query(`select level,status,verification_code from public.certificates order by level`)).rows;
console.log('re-apply works; rows:',JSON.stringify(r));
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
