/* DevTools Sources > Snippets: gỡ CHỈ dữ liệu QA-V5, không xoá đặt bàn thường. */
(() => {
  const get=(key,def)=>{try{return JSON.parse(localStorage.getItem(key))||def;}catch{return def;}};
  localStorage.setItem('demoBookings',JSON.stringify(get('demoBookings',[]).filter(x=>!String(x.id||'').startsWith('QA-V5-'))));
  const tables=get('soraTablesV3',[]);
  localStorage.setItem('soraTablesV3',JSON.stringify(tables.filter(x=>!['QA01','QA02'].includes(x.id))));
  console.log('Đã dọn hai phiếu QA-V5 và hai bàn QA. Phiếu đặt thường được giữ nguyên.');
})();
