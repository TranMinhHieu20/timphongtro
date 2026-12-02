import {test} from 'node:test';
import assert from 'node:assert/strict';
import {filterCatalog,cityOf,districtOf} from '../src/services/catalog.js';
const base={city:'',roomType:'',district:'',min:0,max:1000000000,query:'',amenities:[],availableOnly:true};
const rooms=[{_id:'a',city:'Hà Nội',district:'Cầu Giấy',roomType:'studio',status:'available',price:3000000,area:25,description:'Có nội thất',publicationStatus:'approved'},{_id:'b',city:'Hồ Chí Minh',roomType:'room',status:'coming-soon',availableFrom:'2099-01-01',price:3500000,area:30},{_id:'c',city:'Hà Nội',status:'rented',price:2500000},{_id:'d',city:'Hà Nội',status:'available',price:2000000,publicationStatus:'pending'}];
test('city/type/area filters compose and pending listings never appear',()=>{assert.deepEqual(filterCatalog(rooms,{...base,city:'Hà Nội',roomType:'studio',minArea:20,maxArea:30}).map(r=>r._id),['a']);assert.equal(filterCatalog(rooms,base).length,2);});
test('legacy rooms remain searchable with inferred locality and default room type',()=>{assert.equal(cityOf({address:'Cầu Giấy, Hà Nội'}),'Hà Nội');assert.equal(cityOf({address:'Quận 7, TP HCM'}),'Hồ Chí Minh');assert.equal(districtOf({address:'Ngõ 1 Cầu Giấy, Hà Nội'}),'Cầu Giấy');assert.equal(filterCatalog([{address:'Cầu Giấy',price:2500000,status:'available'}],{...base,roomType:'room'}).length,1);});
test('move-in cutoff and video filters never invent room availability',()=>{assert.deepEqual(filterCatalog(rooms,{...base,moveIn:'2098-01-01'}).map(r=>r._id),['a']);assert.equal(filterCatalog(rooms,{...base,videoOnly:true}).length,0);});
