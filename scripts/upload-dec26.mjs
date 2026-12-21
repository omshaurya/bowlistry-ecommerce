// Upload only active catalogue photos to Cloudflare R2.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { decemberCatalog } from '../server/src/december-catalog.js';
const root = new URL('../', import.meta.url);
const paths = [...new Set(decemberCatalog(18).products.flatMap(p => p.images))].sort();
const entries = [];
for (const path of paths) {
  const body = await readFile(new URL('client/public' + path, root));
  entries.push({ path, body, sha256: createHash('sha256').update(body).digest('hex') });
}
console.log(`${entries.length} gallery images, ${(entries.reduce((n,e) => n+e.body.length,0)/1024/1024).toFixed(1)} MiB`);
if (process.argv.includes('--dry-run')) {
  console.log('Preview only. No uploads or configuration changes.');
} else {
  const missing = ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET','R2_PUBLIC_URL'].filter(k => !process.env[k]);
  if (missing.length) throw Error('Set these in .env: ' + missing.join(', '));
  const publicUrl = new URL(process.env.R2_PUBLIC_URL);
  if (publicUrl.protocol !== 'https:' || publicUrl.username || publicUrl.password || publicUrl.search || publicUrl.hash || publicUrl.pathname !== '/') throw Error('R2_PUBLIC_URL must be an HTTPS origin such as https://images.example.com');
  if (!/^[a-f0-9]{32}$/i.test(process.env.R2_ACCOUNT_ID)) throw Error('Invalid R2_ACCOUNT_ID');
  const { S3Client, HeadObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const client = new S3Client({ region:'auto', endpoint:`https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials:{accessKeyId:process.env.R2_ACCESS_KEY_ID,secretAccessKey:process.env.R2_SECRET_ACCESS_KEY}, maxAttempts:3 });
  let uploaded=0, skipped=0;
  try {
    for (const entry of entries) {
      const target={Bucket:process.env.R2_BUCKET,Key:entry.path.slice(1)};
      let same=false;
      try {
        const remote=await client.send(new HeadObjectCommand(target));
        same=remote.Metadata?.sha256===entry.sha256 && remote.ContentLength===entry.body.length;
      } catch(error) { if(error.$metadata?.httpStatusCode!==404) throw error; }
      if(same) skipped++;
      else {
        await client.send(new PutObjectCommand({...target,Body:entry.body,ContentType:'image/webp',CacheControl:'public, max-age=3600',Metadata:{sha256:entry.sha256}}));
        uploaded++;
      }
      if((uploaded+skipped)%100===0) console.log(`${uploaded+skipped}/${entries.length} checked`);
    }
    const sample=entries[0];
    const response=await fetch(publicUrl.origin+sample.path,{signal:AbortSignal.timeout(20000)});
    if(!response.ok || !Buffer.from(await response.arrayBuffer()).equals(sample.body)) throw Error('Uploads finished but public delivery failed verification. Check the custom domain and rerun.');
    const configPath=new URL('vercel.json',root);
    const config=JSON.parse(await readFile(configPath,'utf8'));
    const route=config.rewrites.find(r=>r.source==='/products/dec26/:file');
    if(!route) throw Error('Missing catalogue image route');
    route.destination=publicUrl.origin+'/products/dec26/:file';
    await writeFile(new URL('server/data/december-2026/photos.json',root),JSON.stringify(paths.map(p=>p.split('/').pop()))+'\n');
    await writeFile(configPath,JSON.stringify(config,null,2)+'\n');
    console.log(`Finished. Uploaded ${uploaded}, unchanged ${skipped}. Public delivery verified.`);
    console.log('Commit the image manifest and vercel.json with your code. Keep .env private.');
  } finally { client.destroy(); }
}
