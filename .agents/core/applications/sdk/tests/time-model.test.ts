import test from 'node:test';import assert from 'node:assert/strict';import {dragMinutes,timeSeconds,timeText,isTimeAllowed,timeChoices} from '../src/date/time-model.ts';
test('time values use explicit 24-hour fields without local timezone or Date parsing',()=>{assert.equal(timeSeconds('07:05:09'),25509);assert.equal(timeSeconds('23:59:59'),86399);for(const invalid of ['24:00','09:60','09:00:60','9:00','2026-11-20','12:30:00.5',''])assert.equal(timeSeconds(invalid),null);assert.equal(timeText(25509,true),'07:05:09');assert.equal(timeText(25509,false),'07:05');});
test('time bounds support overnight ranges and step origins at the lower bound',()=>{const min=timeSeconds('23:30'),max=timeSeconds('01:00'),bounds={min,max,step:900};for(const value of ['23:30','23:45','00:00','00:15','01:00'])assert.equal(isTimeAllowed(timeSeconds(value),bounds),true,value);for(const value of ['12:00','23:29','01:01','00:07'])assert.equal(isTimeAllowed(timeSeconds(value),bounds),false,value);assert.equal(isTimeAllowed(null,bounds),false);assert.equal(isTimeAllowed(NaN),false);assert.equal(isTimeAllowed(86400),false);assert.equal(isTimeAllowed(3600.5),false);assert.equal(isTimeAllowed(timeSeconds('09:15'),{min:timeSeconds('09:00'),max:timeSeconds('10:00'),step:900}),true);assert.equal(isTimeAllowed(timeSeconds('09:14'),{min:timeSeconds('09:00'),max:timeSeconds('10:00'),step:900}),false);});

test('time columns filter step units while keeping bounded hours available as disabled choices',()=>{const q=timeChoices(false,{min:9*3600,max:10*3600,step:900});assert.deepEqual(q.unitOptions[0],Array.from({length:24},(_,i)=>i));assert.deepEqual(q.unitOptions[1],[0,15,30,45]);assert.equal(q.hours.has(8),false);assert.deepEqual(q.hours.get(10),[36000]);const precision=timeChoices(true,{min:34200,max:34260,step:15});assert.deepEqual(precision.unitOptions[2],[0,15,30,45]);assert.deepEqual(precision.minutes.get(571),[34260]);const offset=timeChoices(true,{min:34213,max:34300,step:60});assert.deepEqual(offset.unitOptions[2],[13]);assert.deepEqual(offset.values,[34213,34273]);});

test('minute drag takes valid detents across the hour in both directions, clamped to bounds',()=>{
 const q=timeChoices(false,{min:14*3600,max:15*3600+300,step:300});
 assert.equal(dragMinutes(15*3600-300,1,q.minutes),15*3600);
 assert.equal(dragMinutes(15*3600,-1,q.minutes),15*3600-300);
 assert.equal(dragMinutes(15*3600,30,q.minutes),15*3600+300);
 assert.equal(dragMinutes(14*3600,-2,q.minutes),14*3600);
 const fine=timeChoices(true,{step:15});
 assert.equal(dragMinutes(35985,1,fine.minutes),36045);
 assert.equal(dragMinutes(86385,1,fine.minutes),86385);
});
