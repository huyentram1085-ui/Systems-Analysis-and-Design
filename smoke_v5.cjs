/* Node.js smoke tests: API-independent demo checks, not a browser/render test. */
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const source=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
const store=()=>{
  const m=new Map();
  return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()};
};
const local=store(),session=store();
const elements={app:{innerHTML:''}};
const alertLog=[];
const location={pathname:'/pages/home.html',href:'http://127.0.0.1:5500/pages/home.html'};
const window={addEventListener:()=>{}};
const document={getElementById:id=>elements[id]||null,querySelectorAll:()=>[]};
const ctx=vm.createContext({localStorage:local,sessionStorage:session,document,window,location,
  URL,Date,Math,JSON,Number,String,Array,RegExp,console,crypto:globalThis.crypto,
  alert:msg=>alertLog.push(msg),confirm:()=>true,setInterval,clearInterval,
  navigator:{},BarcodeDetector:undefined});
function run(s){return vm.runInContext(s,ctx);}
vm.runInContext(source,ctx);
let n=0;function test(desc,fn){try{fn();console.log('PASS',desc);n++;}catch(e){console.error('FAIL',desc,e);process.exitCode=1;}}
function dt(offsetMs){const d=new Date(Date.now()+offsetMs),pad=x=>String(x).padStart(2,'0');return {date:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,time:`${pad(d.getHours())}:${pad(d.getMinutes())}`};}
function serialize(obj){return JSON.stringify(obj);}

test('Trang chủ render được',()=>assert.match(elements.app.innerHTML,/Hương vị Nhật Bản/));
test('Ngày không tồn tại bị từ chối',()=>assert.equal(run("parseReservationTimestamp('2026-02-30','18:00')"),NaN));
test('Ngày giờ hợp lệ +3h được chấp nhận',()=>{const {date,time}=dt(3*3600000);assert.equal(run(`validReservationTime('${date}','${time}')`),true);});
test('BR01 từ chối giờ tới dưới 2h',()=>{const {date,time}=dt(60*60000);assert.equal(run(`validReservationTime('${date}','${time}')`),false);});
test('BR01 từ chối quá 30 ngày',()=>{const {date,time}=dt(32*86400000);assert.equal(run(`validReservationTime('${date}','${time}')`),false);});
test('Staff có bộ lọc tất cả khu vực và ngày trong bảng',()=>{
 local.setItem('currentUser',serialize({role:'staff',username:'nhanvien'}));
 const html=run('staffPage()');assert.match(html,/Tất cả khu vực/);assert.match(html,/Tất cả ngày/);assert.match(html,/NGÀY HẸN/);
});
test('Danh mục khu vực mặc định đúng tên mới',()=>{
 assert.equal(JSON.stringify(run('defaultAreas.map(x=>x.name)')), JSON.stringify(['Tầng 1','Tầng 2','Sân thượng']));
});
test('Mã bàn mặc định theo khu vực 101/201/301',()=>{
 assert.equal(run('defaultTables[0].id'),'101');
 assert.equal(run('defaultTables[11].id'),'112');
 assert.equal(run('defaultTables[12].id'),'201');
 assert.equal(run('defaultTables[24].id'),'301');
 assert.equal(run('defaultTables[35].id'),'312');
});
test('Tên khu vực cũ trong dữ liệu localStorage được chuyển sang tên mới',()=>{
 local.setItem('soraAreasV3',serialize([{name:'Trong nhà',status:'ACTIVE'},{name:'Ngoài trời',status:'ACTIVE'},{name:'Phòng riêng',status:'ACTIVE'}]));
 assert.equal(JSON.stringify(run('getAreas().map(x=>x.name)')), JSON.stringify(['Tầng 1','Tầng 2','Sân thượng']));
 local.setItem('bookingSearch',serialize({area:'Ngoài trời'}));
 assert.equal(run('bookingSearch().area'),'Tầng 2');
});
test('Quản lý không thấy Tổng quan hoặc QR Check-in, vẫn có Bố trí/Ghép bàn',()=>{
 local.setItem('currentUser',serialize({role:'manager',username:'quanly'}));
 const html=run("side('staff')");
 assert.match(html,/BỐ TRÍ \/ GHÉP BÀN/);
 assert.doesNotMatch(html,/TỔNG QUAN QUẢN LÝ|QR CHECK-IN/);
 assert.match(html,/QUẢN LÝ BÀN & KHU VỰC/);
});
test('Nhân viên vẫn có QR Check-in',()=>{
 local.setItem('currentUser',serialize({role:'staff',username:'nhanvien'}));
 assert.match(run("side('staff')"),/QR CHECK-IN/);
});
test('Trang thành công không hiện phiếu cũ nếu không có session ticket',()=>{
 local.setItem('lastBooking',serialize({id:'OLD',name:'PRIVATE NAME'}));
 const html=run('successPage()');assert.match(html,/CHƯA CÓ PHIẾU/);assert.doesNotMatch(html,/PRIVATE NAME/);
});
test('BR04 từ chối phiếu còn dưới 60 phút',()=>{
 const t=dt(30*60000),b={date:t.date,time:t.time,status:'CONFIRMED'};
 assert.match(run('selfServiceError('+serialize(b)+')'),/60 phút/);
});
test('BR04 chấp nhận phiếu còn trên 60 phút',()=>{
 const t=dt(3*3600000),b={date:t.date,time:t.time,status:'CONFIRMED'};
 assert.equal(run('selfServiceError('+serialize(b)+')'),'');
});
test('BR02 120 phút: lệch 1h bị trùng, lệch 2h không trùng',()=>{
 const base=dt(4*3600000),one=dt(5*3600000),two=dt(6*3600000);
 local.setItem('demoBookings',serialize([{id:'B001',table:'104',tables:['104'],...base,status:'CONFIRMED'}]));
 assert.equal(run('isTableConflicted("104", '+serialize(one)+')'),true);
 assert.equal(run('isTableConflicted("104", '+serialize(two)+')'),false);
});
test('QR hợp lệ trong 5 phút; từ chối dùng lại',()=>{
 const near=dt(5*60000);
 local.setItem('demoBookings',serialize([{id:'QA-V5-QR',table:'QA01',tables:['QA01'],...near,status:'CONFIRMED',
  name:'QA',phone:'0900000091',guests:4,area:'Tầng 1',qrToken:'QA-V5-TOKEN-VALID'}]));
 local.setItem('currentUser',serialize({role:'staff',username:'nhanvien'}));
 Object.assign(elements,{
  'check-code':{value:'QA-V5-TOKEN-VALID'},'check-result':{innerHTML:''},'check-info':{innerHTML:''},
  'app':{innerHTML:''},'scan-frame':{innerHTML:''},'camera-status':{textContent:''}
 });
 run('checkCode()');assert.match(elements['check-result'].innerHTML,/Token hợp lệ/);
 run('confirmCheckin()');assert.equal(JSON.parse(local.getItem('demoBookings'))[0].status,'CHECKED_IN');
 run('confirmCheckin()');assert.match(alertLog.at(-1),/Cần kiểm tra token QR hợp lệ|Không thể check-in/);
});
test('BR03 NO_SHOW chỉ được sau hơn 15 phút',()=>{
 const old=dt(-20*60000),recent=dt(-10*60000);
 local.setItem('demoBookings',serialize([
  {id:'QA-V5-NOSHOW',table:'QA02',tables:['QA02'],...old,status:'CONFIRMED'},
  {id:'QA-V5-TOOEARLY',table:'QA03',tables:['QA03'],...recent,status:'CONFIRMED'}]));
 run("selectedBookingId='QA-V5-TOOEARLY';updateSelectedBooking('NO_SHOW')");
 assert.equal(JSON.parse(local.getItem('demoBookings'))[1].status,'CONFIRMED');
 run("selectedBookingId='QA-V5-NOSHOW';updateSelectedBooking('NO_SHOW')");
 assert.equal(JSON.parse(local.getItem('demoBookings'))[0].status,'NO_SHOW');
});

test('FR02 tạo phiếu demo, cấp vé phiên thành công, không tạo 2 mã trùng',()=>{
  const future=dt(4*3600000);
  local.setItem('bookingSearch',serialize({...future,guests:4,area:'Tầng 1'}));
  local.setItem('selectedTable',serialize('104'));
  Object.assign(elements,{
    'customer':{value:'Khách kiểm thử V5'},'phone':{value:'0900000001'},
    'email':{value:'demo@example.com'},'note':{value:''},
    'form-error':{textContent:''}
  });
  run('confirmBooking()');
  const booking=JSON.parse(local.getItem('demoBookings')).find(x=>x.table==='104'&&x.phone==='0900000001');
  assert(booking && booking.id.startsWith('DB') && booking.id.length===7 && booking.qrToken.startsWith('SORA-QR-'));
  assert.equal(JSON.parse(session.getItem('soraSuccessTicket')).id,booking.id);
  assert.match(run('successPage()'),/Khách kiểm thử V5/);
});
test('FR03 phải tra cứu lại mã + SĐT trước thao tác đổi/hủy',()=>{
  const booking=JSON.parse(local.getItem('demoBookings')).find(x=>x.phone==='0900000001');
  elements['lookup-id']={value:booking.id};elements['lookup-phone']={value:'0900000002'};
  elements['lookup-status']={textContent:''};elements['lookup-result']={innerHTML:''};
  run('lookupBooking()');assert.equal(run('getLookupBooking()'),null);
  elements['lookup-phone'].value='0900000001';run('lookupBooking()');
  assert.equal(run('getLookupBooking().id'),booking.id);
  run('lookupPage()');assert.equal(run('getLookupBooking()'),null);
});
test('FR07 vai trò Staff không phải Admin',()=>{
  assert.equal(run('isManager()'),false);assert.equal(run('isInternal()'),true);
  local.setItem('currentUser',serialize({role:'manager',username:'quanly'}));
  assert.equal(run('isManager()'),true);
});
test('Tất cả trang đều nạp CSS V5',()=>{
  const pages=fs.readdirSync(path.join(__dirname,'../pages')).filter(s=>s.endsWith('.html'));
  assert(pages.length>=11);
  for(const name of pages){
    const html=fs.readFileSync(path.join(__dirname,'../pages',name),'utf8');
    assert.match(html,/finish-v5\.css/);
    assert.match(html,/js\/app\.js/);
  }
});
console.log(`Total PASS: ${n}`);if(process.exitCode)process.exit(process.exitCode);
