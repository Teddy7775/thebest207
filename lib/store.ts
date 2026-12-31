// MySQL/MariaDB storage. Server only.
import {createPool,type Pool,type PoolConnection,type ResultSetHeader,type RowDataPacket} from 'mysql2/promise';
import {ledgerBatches,ledgerRow} from './ledger-store.ts';
import type {State} from './domain.ts';

// Binary collation: identifiers stay case-sensitive, as they were in SQLite.
const table='ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin';
export const schema=[
 `CREATE TABLE IF NOT EXISTS communities(
  id VARCHAR(64) NOT NULL PRIMARY KEY, owner VARCHAR(255) NOT NULL, state LONGTEXT NOT NULL,
  version INT NOT NULL DEFAULT 0, updated_at VARCHAR(40) NOT NULL) ${table}`,
 `CREATE TABLE IF NOT EXISTS archives(
  id VARCHAR(191) NOT NULL PRIMARY KEY, cycle VARCHAR(255) NOT NULL, content LONGTEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL) ${table}`,
 `CREATE TABLE IF NOT EXISTS ledger_entries(
  seq BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, id VARCHAR(191) NOT NULL, cycle VARCHAR(255) NOT NULL,
  session VARCHAR(255), member VARCHAR(255), kind VARCHAR(64) NOT NULL, account VARCHAR(64) NOT NULL,
  cents BIGINT NOT NULL, day VARCHAR(40) NOT NULL, revision INT NOT NULL, source VARCHAR(255),
  data LONGTEXT NOT NULL, UNIQUE KEY ledger_id(id)) ${table}`,
 `CREATE TABLE IF NOT EXISTS users(
  id CHAR(36) NOT NULL PRIMARY KEY, email VARCHAR(191) NOT NULL, created_at BIGINT NOT NULL,
  UNIQUE KEY users_email(email)) ${table}`,
 `CREATE TABLE IF NOT EXISTS login_codes(
  id CHAR(64) NOT NULL PRIMARY KEY, email VARCHAR(191) NOT NULL, code_hash CHAR(64) NOT NULL,
  attempts INT NOT NULL DEFAULT 0, used TINYINT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL, KEY login_recent(email,created_at), KEY login_created(created_at)) ${table}`,
 `CREATE TABLE IF NOT EXISTS login_sessions(
  token_hash CHAR(64) NOT NULL PRIMARY KEY, user_id CHAR(36) NOT NULL, created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL, KEY session_expiry(expires_at)) ${table}`,
];
type Env=Record<string,string|undefined>;
export const storeConfigured=(e:Env)=>!!(e.DB_NAME&&e.DB_USER);
export async function openStore(e:Env):Promise<Pool>{
 // Node may resolve localhost to IPv6 (::1), which the database user is not always granted.
 const host=!e.DB_HOST||e.DB_HOST==='localhost'?'127.0.0.1':e.DB_HOST;
 const pool=createPool({host,port:Number(e.DB_PORT||3306),user:e.DB_USER,password:e.DB_PASSWORD,
  database:e.DB_NAME,charset:'utf8mb4',connectionLimit:5,connectTimeout:10000,enableKeepAlive:true});
 // Without strict mode MySQL may silently shorten a value that does not fit.
 pool.on('connection',c=>{c.query("SET SESSION sql_mode='STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION'");});
 try{for(const sql of schema)await pool.query(sql);}catch(error){await pool.end().catch(()=>{});throw error;}
 return pool;
}
export async function first<T>(db:Pool|PoolConnection,sql:string,params:unknown[]=[]):Promise<T|null>{
 const [rows]=await db.query<RowDataPacket[]>(sql,params);return (rows[0] as T)??null;
}
export async function run(db:Pool|PoolConnection,sql:string,params:unknown[]=[]):Promise<number>{
 const [result]=await db.query<ResultSetHeader>(sql,params);return result.affectedRows;
}
export type Commit={id:string;version:number;encoded:string;journal:State;archive?:{id:string;cycle:string;content:string}};
// One transaction: the row lock serializes writers, then journal, archive and
// snapshot are saved together or not at all. Returns false for a stale version.
export async function commitState(pool:Pool,x:Commit):Promise<boolean>{
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const current=await first<{version:number}>(c,'SELECT version FROM communities WHERE id=? FOR UPDATE',[x.id]);
  if(current?.version!==x.version){await c.rollback();return false;}
  const [prior]=await c.query<RowDataPacket[]>('SELECT data FROM ledger_entries ORDER BY seq');
  for(const group of ledgerBatches(x.journal,prior.map(r=>r.data as string)))
   await c.query('INSERT INTO ledger_entries(id,cycle,session,member,kind,account,cents,day,revision,source,data) VALUES ?',[group.map(line=>ledgerRow(line,x.version+1))]);
  const now=new Date().toISOString();
  if(x.archive)await c.query('INSERT INTO archives(id,cycle,content,created_at) VALUES (?,?,?,?)',[x.archive.id,x.archive.cycle,x.archive.content,now]);
  await c.query('UPDATE communities SET state=?,version=version+1,updated_at=? WHERE id=?',[x.encoded,now,x.id]);
  await c.commit();return true;
 }catch(error){await c.rollback().catch(()=>{});throw error;}
 finally{c.release();}
}
