import {matchesMediaCode} from '../src/lib/importMedia.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roomDetails} from '../src/lib/roomDetails.js';
import {resolveRoomUpdate} from '../src/lib/roomFinancials.js';
import {validateLead,validateViewing,canTransition,validDate,slotsOverlap} from '../src/lib/bookingRules.js';
test('unknown fees remain null while explicit zero is free',()=>{assert.deepEqual(roomDetails({fees:{parking:'0',services:'',depositMonths:'1.5'}}).fees,{parking:0,services:null,depositMonths:1.5});});
test('invalid costs and coordinates are rejected before database writes',()=>{for(const fees of [{services:-1},{depositMonths:25},{waterRate:true}])assert.throws(()=>roomDetails({fees}));assert.throws(()=>roomDetails({locationVerified:true,location:{coordinates:[181,21]}}));assert.throws(()=>roomDetails({area:0}));});
test('changing address invalidates old verified coordinates',()=>{const result=resolveRoomUpdate({address:'Địa chỉ mới'},{price:3000000,address:'Địa chỉ cũ',locationVerified:true});assert.equal(result.locationVerified,false);});
test('date validation rejects impossible and past viewing dates',()=>{assert.equal(validDate('2026-02-30'),false);assert.throws(()=>validateViewing('2000-01-01','morning'));assert.throws(()=>validateViewing('2099-01-01','25:00'));assert.doesNotThrow(()=>validateViewing('2099-01-01','14:30'));});
test('reservation validates payment amount and does not accept zero or negative deposit',()=>{const input={type:'reservation',customerPhone:'0398935034',moveInDate:'2099-01-01',paymentMethod:'vietqr',depositAmount:500000};assert.doesNotThrow(()=>validateLead(input));for(const depositAmount of [0,-1,'abc'])assert.throws(()=>validateLead({...input,depositAmount}));assert.throws(()=>validateLead({...input,customerPhone:'123'}));});
test('completed or cancelled bookings cannot be silently reopened',()=>{assert.equal(canTransition('completed','pending'),false);assert.equal(canTransition('cancelled','confirmed'),false);assert.equal(canTransition('pending','completed'),false);assert.equal(canTransition('confirmed','viewed'),true);assert.equal(canTransition('viewed','contracted'),true);});

test('custom appointments conflict with intersecting half-hour or broad legacy slots',()=>{assert.equal(slotsOverlap('afternoon','14:30'),true);assert.equal(slotsOverlap('Chiều (14:00 - 17:30)','14:15'),true);assert.equal(slotsOverlap('14:00','14:15'),true);assert.equal(slotsOverlap('14:00','14:30'),false);assert.equal(slotsOverlap('morning','afternoon'),false);});

test('media matching never attaches P10 images to room P1',()=>{assert.equal(matchesMediaCode('P1_1.jpg','P1'),true);assert.equal(matchesMediaCode('P10_1.jpg','P1'),false);assert.equal(matchesMediaCode('abc-P1.jpg','P1'),true);assert.equal(matchesMediaCode('P[1]_1.jpg','P[1]'),true);});
