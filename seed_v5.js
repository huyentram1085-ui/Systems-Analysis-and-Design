/* CHỈ CHO QA TRÊN MÁY LOCAL. KHÔNG NHÚNG TRONG TRANG WEB.
   Chạy bằng DevTools > Sources > Snippets sau khi mở website demo.
   Tạo 2 phiếu có giờ hẹn gần HIỆN TẠI để thử BR03/BR05 ngay, không qua form BR01.
   Chạy lại sẽ xoá các phiếu QA-V5-* cũ, giữ nguyên phiếu thường. */
(() => {
  const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
  const now=Date.now(), stamp=t=>{
    const d=new Date(t), pad=n=>String(n).padStart(2,'0');
    return {date:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,time:`${pad(d.getHours())}:${pad(d.getMinutes())}`};
  };
  const existing=load('demoBookings',[]).filter(x=>!String(x.id||'').startsWith('QA-V5-'));
  const qaTables=['QA01','QA02'];
  const stored=load('soraTablesV3',null);
  const defaults=stored && stored.length ? stored : ['1','2','3'].flatMap((prefix,k)=>
    [2,2,2,4,4,4,6,6,6,8,8,8].map((capacity,i)=>({id:`${prefix}${String(i+1).padStart(2,'0')}`,capacity,area:['Tầng 1','Tầng 2','Sân thượng'][k],status:'ACTIVE'})));
  localStorage.setItem('soraTablesV3',JSON.stringify([
    ...defaults.filter(x=>!qaTables.includes(x.id)),
    ...qaTables.map(id=>({id,capacity:4,area:'Tầng 1',status:'ACTIVE'}))
  ]));
  const make=(id,table,deltaMin,token)=>({id,table,tables:[table],...stamp(now+deltaMin*60000),
    name:'QA V5 (GIẢ LẬP)',phone:table==='QA01'?'0900000091':'0900000092',email:'',note:'QA ONLY',
    guests:4,area:'Tầng 1',status:'CONFIRMED',qrToken:token});
  const rows=[make('QA-V5-QR','QA01',5,'QA-V5-TOKEN-VALID'),make('QA-V5-NOSHOW','QA02',-20,'QA-V5-TOKEN-NOSHOW')];
  localStorage.setItem('demoBookings',JSON.stringify([...existing,...rows]));
  console.table(rows.map(x=>({id:x.id,when:x.date+' '+x.time,token:x.qrToken,table:x.table})));
  console.log('QA seed xong. Tải lại tab để thử QR (QA01) và NO_SHOW (QA02). Không coi là đặt bàn hợp lệ qua UI.');
})();
