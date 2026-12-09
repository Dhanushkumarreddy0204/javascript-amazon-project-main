import express from 'express';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { openStore, lockUser, touchCart } from './db.js';
import { catalog, cartView, addLine, issue, integer, string } from './catalog.js';
import { deliveryOptions, deliveryDate } from '../data/deliveryOptions.js';
import { registerAdminRoutes } from './management.js';

const derive = promisify(scrypt);
const root = fileURLToPath(new URL('../',import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const cookieName = 'store_session';
const lifetime = 7 * 86400000;

const storefront = resolve(root, 'dist/index.html');
const pages = ['amazon', 'product', 'checkout', 'orders', 'tracking', 'account', 'admin', 'wishlist'];

export function createApp(db, { middleware, render, apiOnly = false, secureCookies = process.env.NODE_ENV === 'production' } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req,res,next) => {
    res.set('Cache-Control','no-store');
    if (!['GET','HEAD'].includes(req.method) && (!req.is('application/json') ||
      (req.headers.origin && new URL(req.headers.origin).host !== req.get('host')))) {
      return res.status(403).json({error:'Use the storefront to submit this request.'});
    }
    next();
  },express.json({limit:'48kb'}));

  const tokenOf = req => (req.headers.cookie || '').match(/(?:^|;\s*)store_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const route = (method,path,access,fn) => app[method]('/api'+path,async (req,res,next) => {
    try {
      const token = tokenOf(req);
      const result = await db.transaction(async q => {
        const [user] = token ? await q('SELECT u.id,u.email,u.name,u.role,u.revision FROM users u JOIN sessions s ON u.id=s.uid WHERE s.token=$1 AND s.expires>$2',[hash(token),Date.now()]) : [];
        if (access && !user) issue('Sign in to continue.',401);
        if (access==='admin' && user.role!=='admin') issue('Administrator access required.',403);
        return fn({q,user,req,body:req.body || {},token});
      });
      const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: secureCookies, path: '/' };
      if (result?.sessionToken) {
        res.cookie(cookieName, result.sessionToken, { ...cookieOptions, maxAge: lifetime });
        delete result.sessionToken;
      }
      if (path==='/logout') res.clearCookie(cookieName, cookieOptions);
      res.json(result ?? {ok:true});
    } catch (err) { next(err); }
  });

  const attempts = new Map();
  app.use(['/api/login','/api/signup'],(req,res,next)=>{
    const now=Date.now();
    for(const [key,v] of attempts) if(v.until<=now) attempts.delete(key);
    const entry=attempts.get(req.ip) || {count:0,until:now+60000};
    attempts.set(req.ip,entry);
    if (++entry.count>30) return res.status(429).json({error:'Please try again in a minute.'});
    next();
  });

  async function authenticate({q,body,token},signup) {
    const email = string(body.email,254,'email').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) issue('Enter a valid email address.');
    const password = body.password;
    if (typeof password!=='string' || password.length>256 || password.length<(signup?8:1)) issue('Enter a password of 8 to 256 characters.');
    let uid;
    if (signup) {
      const name=string(body.name,80,'name');
      const salt=randomBytes(16).toString('hex');
      const digest=await derive(password,salt,64);
      uid=randomUUID();
      const inserted=await q('INSERT INTO users(id,email,name,password,role,revision) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(email) DO NOTHING RETURNING id',
        [uid,email,name,salt+':'+digest.toString('hex'),'buyer',randomUUID()]);
      if (!inserted.length) issue('An account already uses this email.',409);
    } else {
      const [record]=await q('SELECT id,password FROM users WHERE email=$1',[email]);
      const [salt,key]=(record?.password || 'empty:'+ '00'.repeat(64)).split(':');
      const check=await derive(password,salt,64);
      if (!timingSafeEqual(check,Buffer.from(key,'hex')) || !record) issue('Email or password is incorrect.',401);
      uid=record.id;
    }
    if (token) await q('DELETE FROM sessions WHERE token=$1',[hash(token)]);
    await q('DELETE FROM sessions WHERE expires<=$1',[Date.now()]);
    const sessionToken=randomBytes(32).toString('hex');
    await q('INSERT INTO sessions(token,uid,expires) VALUES($1,$2,$3)',[hash(sessionToken),uid,Date.now()+lifetime]);
    return {ok:true,sessionToken};
  }
  route('post','/signup',null,ctx=>authenticate(ctx,true));
  route('post','/login',null,ctx=>authenticate(ctx,false));
  route('post','/logout',null,async({q,token})=>{if(token) await q('DELETE FROM sessions WHERE token=$1',[hash(token)]);});
  route('get','/me',null,({user})=>({user:user ? {id:user.id,name:user.name,email:user.email,role:user.role}:null}));
  route('get','/products',null,async({q,req})=>{
    const products=await catalog(q);
    const term=String(req.query.q || '').trim().toLowerCase().slice(0,120);
    if (!term) return products;
    const matches=products.filter(p=>term.split(/\s+/).every(word=>[p.name,p.category,...p.keywords].join(' ').toLowerCase().includes(word)));
    if (!matches.length) await q('INSERT INTO misses(term,hits) VALUES($1,1) ON CONFLICT(term) DO UPDATE SET hits=misses.hits+1',[term]);
    return matches;
  });
  route('get','/products/:id/reviews',null,({q,req})=>q('SELECT u.name,r.stars,r.body FROM reviews r JOIN users u ON u.id=r.uid WHERE r.product=$1 ORDER BY u.name',[req.params.id]));
  route('get','/cart','buyer',({q,user})=>cartView(q,user));
  route('post','/cart','buyer',async({q,user,body})=>{
    await lockUser(q,user.id);
    const sku=string(body.sku,150,'variant');
    const qty=integer(body.quantity,0,999,'quantity');
    if (body.mode==='add') await addLine(q,user.id,sku,qty);
    else if (!qty) await q('DELETE FROM cart WHERE uid=$1 AND sku=$2',[user.id,sku]);
    else {
      const [v]=await q('SELECT stock FROM variants WHERE sku=$1',[sku]);
      if (!v || qty>v.stock) issue('Quantity exceeds available stock.',409);
      if (!deliveryOptions.some(o=>o.id===body.delivery)) issue('Choose a delivery option.');
      await q('INSERT INTO cart(uid,sku,quantity,delivery) VALUES($1,$2,$3,$4) ON CONFLICT(uid,sku) DO UPDATE SET quantity=excluded.quantity, delivery=excluded.delivery',[user.id,sku,qty,body.delivery]);
    }
    await touchCart(q,user.id);
    return cartView(q,await lockUser(q,user.id));
  });
  route('post','/cart/merge','buyer',async({q,user,body})=>{
    await lockUser(q,user.id);
    const id=string(body.id,100,'guest cart');
    if(!Array.isArray(body.items) || body.items.length>500) issue('Invalid guest cart.');
    const created=await q('INSERT INTO merges(uid,token) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING token',[user.id,id]);
    let adjusted=false;
    if(created.length) {
      for(const line of body.items) {
        const sku=string(line.sku || line.productId,150,'variant');
        const requested=integer(line.quantity,1,999,'quantity');
        const [v]=await q('SELECT stock FROM variants WHERE sku=$1',[sku]);
        const [existing]=await q('SELECT quantity FROM cart WHERE uid=$1 AND sku=$2',[user.id,sku]);
        const qty=Math.min(requested,Math.max(0,Math.min(999,v?.stock || 0)-(existing?.quantity || 0)));
        if(qty!==requested) adjusted=true;
        const delivery=deliveryOptions.find(o=>o.id===(line.delivery || line.deliveryOptionsId))?.id || '1';
        if(qty) await addLine(q,user.id,sku,qty,delivery);
      }
      await touchCart(q,user.id);
    }
    return {adjusted};
  });
  route('get','/addresses','buyer',({q,user})=>q('SELECT id,address FROM addresses WHERE uid=$1 ORDER BY id',[user.id]));
  route('post','/addresses','buyer',async({q,user,body})=>{
    const address=string(body.address,480,'delivery address');
    const id=randomUUID(); await q('INSERT INTO addresses(id,uid,address) VALUES($1,$2,$3)',[id,user.id,address]); return {id};
  });
  route('get','/wishlist','buyer',async({q,user})=>(await q('SELECT product FROM wishlist WHERE uid=$1',[user.id])).map(r=>r.product));
  route('post','/wishlist','buyer',async({q,user,body})=>{
    const id=string(body.product,100,'product');
    if (!(await q('SELECT id FROM products WHERE id=$1',[id])).length) issue('Product unavailable.',404);
    if (body.saved===true) await q('INSERT INTO wishlist(uid,product) VALUES($1,$2) ON CONFLICT DO NOTHING',[user.id,id]);
    else await q('DELETE FROM wishlist WHERE uid=$1 AND product=$2',[user.id,id]);
  });

  route('post','/orders','buyer',async({q,user,body})=>{
    const locked=await lockUser(q,user.id);
    const revision=string(body.revision,100,'cart revision');
    const [previous]=await q('SELECT id FROM orders WHERE uid=$1 AND revision=$2',[user.id,revision]);
    if(previous) return previous;
    if(revision!==locked.revision) issue('Your cart changed. Refresh checkout before ordering.',409);
    const [address]=await q('SELECT address FROM addresses WHERE uid=$1 AND id=$2',[user.id,string(body.addressId,100,'address')]);
    if (!address || body.payment!=='demo') issue('Select a saved address and demo payment.');
    // Take price locks in the same order across checkouts. cartView sorts stock updates by SKU.
    const productIds=await q('SELECT DISTINCT v.product FROM cart c JOIN variants v ON c.sku=v.sku WHERE c.uid=$1 ORDER BY v.product',[user.id]);
    for(const {product} of productIds) await q('UPDATE products SET price=price WHERE id=$1',[product]);
    const quote=await cartView(q,locked);
    if(!quote.items.length) issue('Your cart is empty.');
    if(body.total!==quote.total) issue('Prices changed. Refresh checkout to review your total.',409);
    const id=randomUUID(), placed=new Date();
    for(const line of quote.items) {
      const changed=await q('UPDATE variants SET stock=stock-$1 WHERE sku=$2 AND stock >= $1 RETURNING sku',[line.quantity,line.sku]);
      if(!changed.length) issue(line.name+' has insufficient stock. Update your cart.',409);
      const option=deliveryOptions.find(o=>o.id===line.delivery);
      line.arrivesAt=deliveryDate(option,placed).toISOString();
      delete line.stock;
    }
    const receipt={...quote,address:address.address,payment:'demo',history:[{status:'Confirmed',at:placed.toISOString()}]};
    await q('INSERT INTO orders(id,uid,revision,placed,status,receipt) VALUES($1,$2,$3,$4,$5,$6)',[id,user.id,revision,placed.toISOString(),'Confirmed',JSON.stringify(receipt)]);
    await q('DELETE FROM cart WHERE uid=$1',[user.id]);
    await touchCart(q,user.id);
    return {id};
  });
  registerAdminRoutes(route);
  app.use('/api',(req,res)=>res.status(404).json({error:'Unknown request.'}));
  if (!apiOnly) {
    app.use('/images', express.static(resolve(root, 'images'), { index: false }));
    if (middleware) app.use(middleware);
    else app.use(express.static(resolve(root, 'dist'), { index: false }));
    app.get('/',(req,res)=>res.redirect('/amazon.html'));
    app.get(pages.map(page => '/' + page + '.html'), render || ((req, res) => res.sendFile(storefront)));
  }
  app.use((err,req,res,next)=>{
    if (!err.status || err.status>=500) console.error(err.message);
    res.status(err.status || 500).json({error:err.status && err.status<500 ? err.message : 'The store could not complete this request.'});
  });
  return app;
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if (!existsSync(storefront)) {
    console.error('Build the React storefront with npm run build before running npm start.');
    process.exit(1);
  }
  const db=await openStore();
  const port=Number(process.env.PORT || 3000);
  createApp(db).listen(port,()=>console.log('Store running on http://localhost:'+port));
}
