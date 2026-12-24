import bcrypt from 'bcryptjs';import {env,prod} from './config.js';import {mongoose,User,Coupon} from './models.js';import {loadCatalog} from './catalog-file.js';import {syncCatalog} from './catalog-sync.js';
// Products and categories come from catalog/ in Git.
const catalog=loadCatalog();
if(catalog.errors.length){console.error(catalog.errors.join('\n'));process.exit(1)}
await mongoose.connect(env.MONGO_URI);await Promise.all(Object.values(mongoose.models).map(m=>m.init()));
const synced=await syncCatalog(catalog);
// Single owner: keep the one admin account in step with ADMIN_USERNAME/ADMIN_EMAIL (password is preserved).
const owner=await User.findOne({role:'admin'});
if(owner)await User.updateOne({_id:owner._id},{$set:{username:env.ADMIN_USERNAME,email:env.ADMIN_EMAIL.toLowerCase()}});
else await User.create({email:env.ADMIN_EMAIL.toLowerCase(),username:env.ADMIN_USERNAME,name:'Bowlistry Owner',password:await bcrypt.hash(env.ADMIN_PASSWORD,12),role:'admin',verified:true});
if(!prod)await Coupon.updateOne({code:'WELCOME10'},{$setOnInsert:{code:'WELCOME10',percent:10,maxDiscount:10000,minSubtotal:49900,active:true,expires:new Date(Date.now()+90*86400000)}},{upsert:true});
console.log('Catalogue: '+synced.products.added.length+' products added, '+synced.products.changed.length+' changed.');await mongoose.disconnect();
