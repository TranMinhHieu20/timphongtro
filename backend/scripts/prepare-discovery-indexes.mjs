import 'dotenv/config';
import mongoose from 'mongoose';
import Lead from '../src/modules/Lead.js';
// Read-only by default. Run with --apply after inspecting the report and backing up DB.
const apply=process.argv.includes('--apply');
await mongoose.connect(process.env.MONGO_URI,{autoIndex:false});
try {
 const groups=await Lead.aggregate([{$group:{_id:{userId:'$userId',roomId:'$roomId'},count:{$sum:1}}},{$match:{count:{$gt:1}}}]);
 const collisions=await Lead.aggregate([{$match:{type:'viewing',status:'confirmed'}},{$group:{_id:{roomId:'$roomId',viewingDate:'$viewingDate',timeSlot:'$timeSlot'},count:{$sum:1}}},{$match:{count:{$gt:1}}}]);
 const indexes=await Lead.collection.indexes();
 console.log(JSON.stringify({mode:apply?'apply':'read-only',duplicateCustomerRoomGroups:groups.length,conflictingViewingGroups:collisions.length,legacyTtlIndexes:indexes.filter(i=>i.expireAfterSeconds!==undefined).map(i=>i.name)},null,2));
 if(apply){
  if(groups.length||collisions.length)throw new Error('Resolve duplicates through admin before applying unique indexes. No records have been deleted.');
  for(const index of indexes.filter(i=>i.expireAfterSeconds!==undefined&&i.key.createdAt===1))await Lead.collection.dropIndex(index.name);
  await Lead.collection.createIndex({userId:1,roomId:1},{unique:true,name:'one_request_per_customer_room'});
  await Lead.collection.createIndex({roomId:1,viewingDate:1,timeSlot:1},{unique:true,name:'one_confirmed_viewing_slot',partialFilterExpression:{type:'viewing',status:'confirmed'}});
  console.log('Indexes applied. No booking records deleted.');
 }
}finally{await mongoose.disconnect();}
