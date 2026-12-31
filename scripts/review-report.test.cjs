const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {parseReviewReport,restoreArchives,readOriginals}=runInNewContext(
  readFileSync(require.resolve('../assets/review-report.js'),'utf8')+
  '\n;({parseReviewReport,restoreArchives,readOriginals})',{URL}
);

const received='2026-12-31T02:00:00Z';
const group={hotel:'MLN',platform:'booking',source_url:'https://www.booking.com/hotel/bg/test.html'};
const review={text:'Short',score:9,date:'2026-12-29',author:'A'};
const report=(reviews,format='sv-original-reviews-v1')=>parseReviewReport({
  received,format,reports:[{...group,reviews}]
});

test('long originals and translations survive shuffled storage rows',()=>{
  const text='a'.repeat(3890)+'😀\n'+'\u0410'.repeat(8000);
  const translation='\u0411'.repeat(6700)+'\n"end"';
  const rows=report([{...review,text,translation},review]);
  assert.ok(rows.length>1);
  for(const row of rows){
    assert.ok(row.summary.length<=4000);
    assert.doesNotMatch(row.summary,/[\uD800-\uDBFF]$/);
  }
  const [restored]=restoreArchives(rows.reverse());
  assert.equal(restored.reported_at,new Date(received).toISOString());
  assert.equal(restored.archive,false);
  const items=readOriginals(restored);
  assert.equal(items.length,2);
  assert.equal(items[0].text,text);
  assert.equal(items[0].translation,translation);
  assert.equal(items[1].text,review.text);
  assert.throws(()=>restoreArchives(rows.slice(1)),/Непълен/);
  assert.throws(()=>restoreArchives([...rows,rows[0]]),/Невалиден/);
});

test('short reports and existing Booking archive rows remain readable',()=>{
  const [short]=report([review]);
  assert.ok(short.summary.startsWith('sv-original-reviews-v1:'));
  const archive=report([{...review,date:'2026-12-29T08:30:00',text:'a'.repeat(4500)}],'sv-booking-archive-v1');
  const rows=restoreArchives([...archive,short]);
  assert.equal(rows.length,2);
  assert.equal(rows.find(row=>row.archive).summary.length>4000,true);
  assert.equal(readOriginals(rows.find(row=>!row.archive))[0].text,review.text);
});
